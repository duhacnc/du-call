package com.duhacnc.dumsg

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.ContactsContract
import android.provider.Telephony
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import android.os.Build
import java.text.Normalizer

object SmsRepo {

    const val ACTION_SENT = "com.duhacnc.dumsg.SMS_SENT"

    const val TYPE_INBOX = 1
    const val TYPE_SENT = 2
    const val TYPE_DRAFT = 3
    const val TYPE_OUTBOX = 4
    const val TYPE_FAILED = 5
    const val TYPE_QUEUED = 6

    // ---------- Trạng thái ứng dụng mặc định ----------

    fun isDefaultSmsApp(context: Context): Boolean {
        if (Telephony.Sms.getDefaultSmsPackage(context) == context.packageName) return true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                val rm = context.getSystemService(android.app.role.RoleManager::class.java)
                if (rm.isRoleHeld(android.app.role.RoleManager.ROLE_SMS)) return true
            } catch (_: Exception) {
            }
        }
        return false
    }

    /** Lý do lỗi của lần gửi gần nhất (để hiện cho người dùng). */
    @Volatile
    var lastError: String = ""

    // ---------- SIM ----------

    @SuppressLint("MissingPermission")
    fun getSims(context: Context): List<SimItem> {
        return try {
            val sm = context.getSystemService(SubscriptionManager::class.java)
            val list = sm.activeSubscriptionInfoList.orEmpty().sortedBy { it.simSlotIndex }
            list.map { info ->
                val label = info.displayName?.toString()?.takeIf { it.isNotBlank() }
                    ?: info.carrierName?.toString()?.takeIf { it.isNotBlank() }
                    ?: "SIM ${info.simSlotIndex + 1}"
                SimItem(info.simSlotIndex + 1, info.subscriptionId, label)
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun defaultSubId(): Int = try {
        SubscriptionManager.getDefaultSmsSubscriptionId()
    } catch (_: Exception) {
        -1
    }

    // ---------- Chuẩn hóa / tìm kiếm ----------

    fun normalizeNumber(number: String): String = number.replace(Regex("[^0-9+]"), "")

    /** Khóa so khớp số điện thoại: 9 chữ số cuối. Rỗng với người gửi dạng chữ (ví dụ "MoMo"). */
    fun numberKey(number: String): String {
        val n = normalizeNumber(number).replace("+", "")
        return if (n.length >= 7) n.takeLast(9) else n
    }

    fun foldVietnamese(input: String): String {
        val normalized = Normalizer.normalize(input, Normalizer.Form.NFD)
        return normalized
            .replace(Regex("\\p{InCombiningDiacriticalMarks}+"), "")
            .replace('đ', 'd')
            .replace('Đ', 'D')
            .lowercase()
    }

    // ---------- Danh bạ ----------

    fun loadContacts(context: Context): List<ContactItem> {
        val result = mutableListOf<ContactItem>()
        val seen = HashSet<String>()
        try {
            context.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER
                ),
                null,
                null,
                "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} ASC"
            )?.use { c ->
                val nameIdx = c.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
                val numIdx = c.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
                while (c.moveToNext()) {
                    val name = c.getString(nameIdx) ?: continue
                    val number = c.getString(numIdx) ?: continue
                    if (seen.add(name + "|" + normalizeNumber(number))) {
                        result.add(ContactItem(name, number))
                    }
                }
            }
        } catch (_: Exception) {
        }
        return result
    }

    fun contactMap(contacts: List<ContactItem>): Map<String, String> {
        val map = HashMap<String, String>()
        for (c in contacts) {
            val key = numberKey(c.number)
            if (key.isNotEmpty() && !map.containsKey(key)) map[key] = c.name
        }
        return map
    }

    fun nameFor(map: Map<String, String>, address: String): String? {
        val key = numberKey(address)
        return if (key.isEmpty()) null else map[key]
    }

    /** Tra tên liên hệ trực tiếp (dùng khi nhận tin, lúc chưa có danh sách sẵn). */
    fun lookupName(context: Context, address: String): String? {
        if (numberKey(address).isEmpty()) return null
        val uri = Uri.withAppendedPath(
            ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
            Uri.encode(address)
        )
        return try {
            context.contentResolver.query(
                uri,
                arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME),
                null,
                null,
                null
            )?.use { if (it.moveToFirst()) it.getString(0) else null }
        } catch (_: Exception) {
            null
        }
    }

    // ---------- Đọc tin nhắn ----------

    private class Acc(var address: String, var snippet: String, var date: Long, var lastType: Int) {
        var unread = 0
        var count = 0
        var firstId = -1L
    }

    fun loadThreads(context: Context, contactMap: Map<String, String>): List<ThreadItem> {
        val map = LinkedHashMap<Long, Acc>()
        try {
            context.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                arrayOf(
                    Telephony.Sms._ID,
                    Telephony.Sms.THREAD_ID,
                    Telephony.Sms.ADDRESS,
                    Telephony.Sms.DATE,
                    Telephony.Sms.TYPE,
                    Telephony.Sms.READ
                ),
                null,
                null,
                "${Telephony.Sms.DATE} DESC"
            )?.use { c ->
                val idIdx = c.getColumnIndexOrThrow(Telephony.Sms._ID)
                val tIdx = c.getColumnIndexOrThrow(Telephony.Sms.THREAD_ID)
                val aIdx = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
                val dIdx = c.getColumnIndexOrThrow(Telephony.Sms.DATE)
                val yIdx = c.getColumnIndexOrThrow(Telephony.Sms.TYPE)
                val rIdx = c.getColumnIndexOrThrow(Telephony.Sms.READ)
                var rows = 0
                while (c.moveToNext() && rows < 30000) {
                    rows++
                    val type = c.getInt(yIdx)
                    if (type == TYPE_DRAFT) continue
                    val tid = c.getLong(tIdx)
                    if (tid <= 0L) continue
                    val acc = map.getOrPut(tid) {
                        Acc(
                            c.getString(aIdx).orEmpty(),
                            "",
                            c.getLong(dIdx),
                            type
                        ).also { it.firstId = c.getLong(idIdx) }
                    }
                    acc.count++
                    if (type == TYPE_INBOX && c.getInt(rIdx) == 0) acc.unread++
                }
            }
        } catch (_: Exception) {
        }
        // Chỉ đọc nội dung (body) của tin mới nhất mỗi cuộc trò chuyện, nhanh hơn nhiều so với đọc cả hộp thư.
        try {
            val byId = HashMap<Long, Acc>()
            for (a in map.values) if (a.firstId > 0) byId[a.firstId] = a
            for (chunk in byId.keys.chunked(400)) {
                context.contentResolver.query(
                    Telephony.Sms.CONTENT_URI,
                    arrayOf(Telephony.Sms._ID, Telephony.Sms.BODY),
                    "${Telephony.Sms._ID} IN (${chunk.joinToString(",")})",
                    null,
                    null
                )?.use { bc ->
                    while (bc.moveToNext()) {
                        byId[bc.getLong(0)]?.snippet = bc.getString(1).orEmpty()
                    }
                }
            }
        } catch (_: Exception) {
        }
        try {
            for (m in MmsRepo.loadThreadInfos(context)) {
                val acc = map[m.threadId]
                if (acc == null) {
                    map[m.threadId] = Acc(m.address, m.snippet, m.date, m.lastType).also {
                        it.count = m.count
                        it.unread = m.unread
                    }
                } else {
                    acc.count += m.count
                    acc.unread += m.unread
                    if (m.date > acc.date) {
                        acc.snippet = m.snippet
                        acc.date = m.date
                        acc.lastType = m.lastType
                    }
                }
            }
        } catch (_: Exception) {
        }
        return map.entries.map { (tid, a) ->
            ThreadItem(
                threadId = tid,
                address = a.address,
                name = nameFor(contactMap, a.address),
                snippet = a.snippet,
                date = a.date,
                unread = a.unread,
                lastType = a.lastType,
                count = a.count
            )
        }.sortedByDescending { it.date }
    }

    fun loadMessages(context: Context, threadId: Long): List<SmsItem> {
        if (threadId <= 0L) return emptyList()
        val list = mutableListOf<SmsItem>()
        try {
            context.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                arrayOf(
                    Telephony.Sms._ID,
                    Telephony.Sms.THREAD_ID,
                    Telephony.Sms.ADDRESS,
                    Telephony.Sms.BODY,
                    Telephony.Sms.DATE,
                    Telephony.Sms.TYPE,
                    Telephony.Sms.READ,
                    Telephony.Sms.SUBSCRIPTION_ID
                ),
                "${Telephony.Sms.THREAD_ID}=?",
                arrayOf(threadId.toString()),
                "${Telephony.Sms.DATE} ASC"
            )?.use { c ->
                val idIdx = c.getColumnIndexOrThrow(Telephony.Sms._ID)
                val tIdx = c.getColumnIndexOrThrow(Telephony.Sms.THREAD_ID)
                val aIdx = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
                val bIdx = c.getColumnIndexOrThrow(Telephony.Sms.BODY)
                val dIdx = c.getColumnIndexOrThrow(Telephony.Sms.DATE)
                val yIdx = c.getColumnIndexOrThrow(Telephony.Sms.TYPE)
                val rIdx = c.getColumnIndexOrThrow(Telephony.Sms.READ)
                val sIdx = c.getColumnIndex(Telephony.Sms.SUBSCRIPTION_ID)
                while (c.moveToNext()) {
                    val type = c.getInt(yIdx)
                    if (type == TYPE_DRAFT) continue
                    val sub = if (sIdx >= 0 && !c.isNull(sIdx)) c.getInt(sIdx) else -1
                    list.add(
                        SmsItem(
                            id = c.getLong(idIdx),
                            threadId = c.getLong(tIdx),
                            address = c.getString(aIdx).orEmpty(),
                            body = c.getString(bIdx).orEmpty(),
                            date = c.getLong(dIdx),
                            type = type,
                            read = c.getInt(rIdx) != 0,
                            subId = sub
                        )
                    )
                }
            }
        } catch (_: Exception) {
        }
        return (list + MmsRepo.loadMessages(context, threadId)).sortedBy { it.date }
    }

    fun getThreadId(context: Context, address: String): Long = try {
        Telephony.Threads.getOrCreateThreadId(context, address)
    } catch (_: Exception) {
        0L
    }

    // ---------- Ghi / xóa ----------

    fun markThreadRead(context: Context, threadId: Long) {
        MmsRepo.markRead(context, threadId)
        try {
            val values = ContentValues().apply {
                put(Telephony.Sms.READ, 1)
                put(Telephony.Sms.SEEN, 1)
            }
            context.contentResolver.update(
                Telephony.Sms.CONTENT_URI,
                values,
                "${Telephony.Sms.THREAD_ID}=? AND ${Telephony.Sms.READ}=0",
                arrayOf(threadId.toString())
            )
        } catch (_: Exception) {
        }
    }

    fun deleteThread(context: Context, threadId: Long): Boolean = try {
        MmsRepo.deleteThread(context, threadId)
        context.contentResolver.delete(
            Telephony.Sms.CONTENT_URI,
            "${Telephony.Sms.THREAD_ID}=?",
            arrayOf(threadId.toString())
        )
        true
    } catch (_: Exception) {
        false
    }

    fun deleteMessage(context: Context, msg: SmsItem): Boolean {
        if (msg.isMms) {
            MmsRepo.delete(context, msg.id)
            return true
        }
        return deleteMessage(context, msg.id)
    }

    fun deleteMessage(context: Context, id: Long): Boolean = try {
        context.contentResolver.delete(ContentUris.withAppendedId(Telephony.Sms.CONTENT_URI, id), null, null)
        true
    } catch (_: Exception) {
        false
    }

    fun setType(context: Context, uri: Uri, type: Int) {
        try {
            val values = ContentValues().apply { put(Telephony.Sms.TYPE, type) }
            context.contentResolver.update(uri, values, null, null)
        } catch (_: Exception) {
        }
    }

    fun updateTypeIf(context: Context, uri: Uri, from: Int, to: Int) {
        try {
            val values = ContentValues().apply { put(Telephony.Sms.TYPE, to) }
            context.contentResolver.update(uri, values, "${Telephony.Sms.TYPE}=?", arrayOf(from.toString()))
        } catch (_: Exception) {
        }
    }

    /** Lưu tin nhận được vào hộp thư hệ thống (ứng dụng nhắn tin mặc định có trách nhiệm này). */
    fun insertIncoming(
        context: Context,
        address: String,
        body: String,
        dateSent: Long,
        subId: Int,
        read: Boolean
    ): Long {
        val threadId = getThreadId(context, address)
        val values = ContentValues().apply {
            put(Telephony.Sms.ADDRESS, address)
            put(Telephony.Sms.BODY, body)
            put(Telephony.Sms.DATE, System.currentTimeMillis())
            put(Telephony.Sms.DATE_SENT, dateSent)
            put(Telephony.Sms.READ, if (read) 1 else 0)
            put(Telephony.Sms.SEEN, if (read) 1 else 0)
            put(Telephony.Sms.TYPE, TYPE_INBOX)
            if (threadId > 0L) put(Telephony.Sms.THREAD_ID, threadId)
            if (subId >= 0) put(Telephony.Sms.SUBSCRIPTION_ID, subId)
        }
        return try {
            context.contentResolver.insert(Telephony.Sms.CONTENT_URI, values)
            threadId
        } catch (_: Exception) {
            0L
        }
    }

    // ---------- Gửi theo SIM ----------

    @Suppress("DEPRECATION")
    fun smsManagerFor(context: Context, subId: Int): SmsManager {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val base = context.getSystemService(SmsManager::class.java)
            if (subId >= 0) base.createForSubscriptionId(subId) else base
        } else {
            if (subId >= 0) SmsManager.getSmsManagerForSubscriptionId(subId) else SmsManager.getDefault()
        }
    }

    private fun sentIntent(context: Context, uri: Uri, part: Int): PendingIntent {
        val intent = Intent(context, SmsSentReceiver::class.java).apply {
            action = ACTION_SENT
            data = uri
        }
        return PendingIntent.getBroadcast(
            context,
            part,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    /**
     * Gửi SMS bằng SIM có mã [subId] (-1 = SIM mặc định của máy).
     * Lưu tin vào hộp Đang gửi, sau đó chuyển thành Đã gửi hoặc Lỗi khi có kết quả.
     */
    fun sendSms(context: Context, address: String, body: String, subId: Int): Boolean {
        val to = address.trim()
        lastError = ""
        if (to.isEmpty() || body.isEmpty()) {
            lastError = "Thiếu số nhận hoặc nội dung"
            return false
        }
        if (context.checkSelfPermission(android.Manifest.permission.SEND_SMS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            lastError = "Chưa cấp quyền gửi SMS cho Du Message (Cài đặt > Ứng dụng > Quyền)"
            return false
        }

        // Lưu vào hộp thư hệ thống (chỉ được nếu là ứng dụng mặc định); lỗi thì vẫn gửi bình thường
        var uri: Uri? = null
        try {
            val threadId = getThreadId(context, to)
            val values = ContentValues().apply {
                put(Telephony.Sms.ADDRESS, to)
                put(Telephony.Sms.BODY, body)
                put(Telephony.Sms.DATE, System.currentTimeMillis())
                put(Telephony.Sms.READ, 1)
                put(Telephony.Sms.SEEN, 1)
                put(Telephony.Sms.TYPE, TYPE_OUTBOX)
                if (threadId > 0L) put(Telephony.Sms.THREAD_ID, threadId)
                if (subId >= 0) put(Telephony.Sms.SUBSCRIPTION_ID, subId)
            }
            uri = context.contentResolver.insert(Telephony.Sms.CONTENT_URI, values)
        } catch (_: Exception) {
        }

        return try {
            val sm = smsManagerFor(context, subId)
            val parts = sm.divideMessage(body)
            if (parts.size > 1) {
                val intents = ArrayList<PendingIntent?>()
                for (i in parts.indices) intents.add(if (uri != null) sentIntent(context, uri, i) else null)
                @Suppress("UNCHECKED_CAST")
                sm.sendMultipartTextMessage(to, null, parts, ArrayList(intents) as ArrayList<PendingIntent>, null)
            } else {
                sm.sendTextMessage(to, null, body, if (uri != null) sentIntent(context, uri, 0) else null, null)
            }
            if (uri == null) lastError = "Tin đã gửi đi nhưng chưa lưu được vì Du Message chưa là ứng dụng nhắn tin mặc định"
            true
        } catch (e: Exception) {
            if (uri != null) setType(context, uri, TYPE_FAILED)
            lastError = "Lỗi gửi: ${e.message ?: e.javaClass.simpleName}"
            false
        }
    }

    /** Gửi lại tin bị lỗi: xóa bản cũ rồi gửi bản mới. */
    fun resend(context: Context, msg: SmsItem, subId: Int): Boolean {
        deleteMessage(context, msg.id)
        return sendSms(context, msg.address, msg.body, subId)
    }
}
