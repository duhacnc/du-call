package com.duhacnc.dumsg

import android.app.PendingIntent
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.content.FileProvider
import java.io.File

object MmsRepo {

    private val MMS_URI: Uri = Uri.parse("content://mms")
    const val M_SEND = 128
    const val M_NOTIFICATION = 130
    const val M_RETRIEVE = 132

    @Volatile
    var lastError: String = ""

    class ThreadInfo(
        val threadId: Long,
        val address: String,
        val snippet: String,
        val date: Long,
        val lastType: Int,
        val count: Int,
        val unread: Int
    )

    // ---------- Đọc ----------

    private fun addressFor(context: Context, id: Long, incoming: Boolean): String {
        val wanted = if (incoming) 137 else 151
        var result = ""
        try {
            context.contentResolver.query(
                Uri.parse("content://mms/$id/addr"),
                arrayOf("address", "type"),
                null, null, null
            )?.use { c ->
                while (c.moveToNext()) {
                    val a = c.getString(0).orEmpty()
                    if (a.isBlank() || a.contains("insert-address-token")) continue
                    if (c.getInt(1) == wanted) return a
                    if (result.isEmpty() && c.getInt(1) != 137) result = a
                }
            }
        } catch (_: Exception) {
        }
        return result
    }

    private fun readText(context: Context, partId: Long, text: String?, hasData: Boolean): String? {
        if (!text.isNullOrEmpty()) return text
        if (!hasData) return text
        return try {
            context.contentResolver.openInputStream(Uri.parse("content://mms/part/$partId"))
                ?.use { String(it.readBytes(), Charsets.UTF_8) }
        } catch (_: Exception) {
            null
        }
    }

    fun loadParts(context: Context, mmsId: Long): List<MmsPart> {
        val list = mutableListOf<MmsPart>()
        try {
            context.contentResolver.query(
                Uri.parse("content://mms/part"),
                arrayOf("_id", "ct", "text", "name", "_data"),
                "mid=?", arrayOf(mmsId.toString()), "seq ASC"
            )?.use { c ->
                while (c.moveToNext()) {
                    val ct = c.getString(1).orEmpty()
                    if (ct == "application/smil") continue
                    val id = c.getLong(0)
                    val text = if (ct.startsWith("text/")) {
                        readText(context, id, c.getString(2), !c.isNull(4))
                    } else null
                    list.add(MmsPart(id, ct, text, c.getString(3)))
                }
            }
        } catch (_: Exception) {
        }
        return list
    }

    private fun snippetOf(parts: List<MmsPart>, mType: Int): String {
        if (mType == M_NOTIFICATION) return "Tin nhắn MMS (chạm để tải)"
        val text = parts.mapNotNull { it.text }.joinToString(" ").trim()
        if (text.isNotEmpty()) return if (parts.any { it.mime.startsWith("image/") }) "[Ảnh] $text" else text
        return if (parts.any { it.mime.startsWith("image/") }) "[Ảnh]" else "Tin nhắn MMS"
    }

    fun loadThreadInfos(context: Context): List<ThreadInfo> {
        val map = LinkedHashMap<Long, Array<Any>>() // 0 latestId, 1 date, 2 box, 3 mType, 4 count, 5 unread
        try {
            context.contentResolver.query(
                MMS_URI,
                arrayOf("_id", "thread_id", "date", "msg_box", "read", "m_type"),
                null, null, "date DESC"
            )?.use { c ->
                while (c.moveToNext()) {
                    val tid = c.getLong(1)
                    if (tid <= 0L) continue
                    val box = c.getInt(3)
                    if (box == 3) continue
                    val e = map.getOrPut(tid) {
                        arrayOf(c.getLong(0), c.getLong(2) * 1000L, box, c.getInt(5), 0, 0)
                    }
                    e[4] = (e[4] as Int) + 1
                    if (box == 1 && c.getInt(4) == 0) e[5] = (e[5] as Int) + 1
                }
            }
        } catch (_: Exception) {
        }
        return map.map { (tid, e) ->
            val id = e[0] as Long
            val box = e[2] as Int
            val mType = e[3] as Int
            ThreadInfo(
                threadId = tid,
                address = addressFor(context, id, box == 1),
                snippet = snippetOf(loadParts(context, id), mType),
                date = e[1] as Long,
                lastType = box,
                count = e[4] as Int,
                unread = e[5] as Int
            )
        }
    }

    fun loadMessages(context: Context, threadId: Long): List<SmsItem> {
        val list = mutableListOf<SmsItem>()
        try {
            context.contentResolver.query(
                MMS_URI,
                arrayOf("_id", "date", "msg_box", "read", "m_type", "sub_id"),
                "thread_id=?", arrayOf(threadId.toString()), "date ASC"
            )?.use { c ->
                while (c.moveToNext()) {
                    val id = c.getLong(0)
                    val box = c.getInt(2)
                    if (box == 3) continue
                    val mType = c.getInt(4)
                    val parts = loadParts(context, id)
                    val body = if (mType == M_NOTIFICATION) {
                        "Tin nhắn MMS chưa tải. Chạm để tải về."
                    } else {
                        parts.mapNotNull { it.text }.joinToString("\n").trim()
                    }
                    list.add(
                        SmsItem(
                            id = id,
                            threadId = threadId,
                            address = addressFor(context, id, box == 1),
                            body = body,
                            date = c.getLong(1) * 1000L,
                            type = box,
                            read = c.getInt(3) != 0,
                            subId = if (c.isNull(5)) -1 else c.getInt(5),
                            isMms = true,
                            mmsType = mType,
                            parts = parts.filter { it.mime.startsWith("image/") }
                        )
                    )
                }
            }
        } catch (_: Exception) {
        }
        return list
    }

    // ---------- Ghi ----------

    fun markRead(context: Context, threadId: Long) {
        try {
            val v = ContentValues().apply { put("read", 1); put("seen", 1) }
            context.contentResolver.update(MMS_URI, v, "thread_id=? AND read=0", arrayOf(threadId.toString()))
        } catch (_: Exception) {
        }
    }

    fun deleteThread(context: Context, threadId: Long) {
        try {
            context.contentResolver.delete(MMS_URI, "thread_id=?", arrayOf(threadId.toString()))
        } catch (_: Exception) {
        }
    }

    fun delete(context: Context, id: Long) {
        try {
            context.contentResolver.delete(Uri.parse("content://mms/$id"), null, null)
        } catch (_: Exception) {
        }
    }

    private fun insertAddr(context: Context, mmsId: Long, address: String, type: Int) {
        try {
            val v = ContentValues().apply {
                put("address", address)
                put("type", type)
                put("charset", 106)
                put("msg_id", mmsId)
            }
            context.contentResolver.insert(Uri.parse("content://mms/$mmsId/addr"), v)
        } catch (_: Exception) {
        }
    }

    private fun insertPart(context: Context, mmsId: Long, seq: Int, p: MmsPartData) {
        try {
            val isText = p.contentType.startsWith("text/")
            val v = ContentValues().apply {
                put("mid", mmsId)
                put("seq", seq)
                put("ct", p.contentType)
                put("name", p.name)
                put("cid", "<${p.name}>")
                put("cl", p.name)
                if (isText) {
                    put("chset", 106)
                    put("text", String(p.data, Charsets.UTF_8))
                }
            }
            val uri = context.contentResolver.insert(Uri.parse("content://mms/$mmsId/part"), v) ?: return
            if (!isText) {
                context.contentResolver.openOutputStream(uri)?.use { it.write(p.data) }
            }
        } catch (_: Exception) {
        }
    }

    private fun providerAuthority(context: Context) = "${context.packageName}.mmsfiles"

    private fun mmsDir(context: Context): File = File(context.cacheDir, "mms").apply { mkdirs() }

    private fun shareFile(context: Context, file: File): Uri {
        val uri = FileProvider.getUriForFile(context, providerAuthority(context), file)
        try {
            context.grantUriPermission(
                "com.android.phone", uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            )
        } catch (_: Exception) {
        }
        return uri
    }

    private fun pendingFlags(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        } else PendingIntent.FLAG_UPDATE_CURRENT

    /** Gửi MMS gồm chữ và/hoặc ảnh tới một số. */
    fun sendMms(context: Context, address: String, text: String, images: List<Uri>, subId: Int): Boolean {
        lastError = ""
        val to = address.trim()
        if (to.isEmpty()) { lastError = "Thiếu số nhận"; return false }
        if (!SmsRepo.isDefaultSmsApp(context)) {
            lastError = "Cần đặt Du Message làm ứng dụng nhắn tin mặc định để gửi MMS"
            return false
        }
        val parts = mutableListOf<MmsPartData>()
        val budget = 280 * 1024
        images.forEachIndexed { i, uri ->
            val data = ImageUtil.compress(context, uri, budget / images.size)
            if (data == null) { lastError = "Không đọc được ảnh ${i + 1}"; return false }
            parts.add(MmsPartData("image/jpeg", "image${i + 1}.jpg", data))
        }
        if (text.isNotBlank()) {
            parts.add(MmsPartData("text/plain", "text.txt", text.toByteArray(Charsets.UTF_8), 106))
        }
        if (parts.isEmpty()) { lastError = "Chưa có nội dung"; return false }

        val pdu = MmsPdu.buildSendReq(to, null, parts)
        val threadId = SmsRepo.getThreadId(context, to)
        val values = ContentValues().apply {
            put("thread_id", threadId)
            put("date", System.currentTimeMillis() / 1000L)
            put("msg_box", 4)
            put("read", 1)
            put("seen", 1)
            put("sub_cs", 106)
            put("ct_t", "application/vnd.wap.multipart.related")
            put("m_type", M_SEND)
            put("v", 18)
            put("pri", 129)
            put("rr", 129)
            put("tr_id", "T" + System.currentTimeMillis().toString(16))
            put("m_size", pdu.size)
            if (subId >= 0) put("sub_id", subId)
        }
        val rowUri = try {
            context.contentResolver.insert(MMS_URI, values)
        } catch (e: Exception) {
            null
        }
        val rowId = rowUri?.lastPathSegment?.toLongOrNull()
        if (rowId == null) {
            lastError = "Không lưu được MMS vào hộp thư của máy"
            return false
        }
        insertAddr(context, rowId, "insert-address-token", 137)
        insertAddr(context, rowId, to, 151)
        parts.forEachIndexed { i, p -> insertPart(context, rowId, i, p) }

        return try {
            val file = File(mmsDir(context), "send_$rowId.dat")
            file.writeBytes(pdu)
            val contentUri = shareFile(context, file)
            val intent = Intent(context, MmsSentReceiver::class.java).apply {
                action = "com.duhacnc.dumsg.MMS_SENT"
                data = Uri.parse("content://mms/$rowId")
                putExtra("file", file.absolutePath)
            }
            val pi = PendingIntent.getBroadcast(context, rowId.toInt(), intent, pendingFlags())
            SmsRepo.smsManagerFor(context, subId).sendMultimediaMessage(context, contentUri, null, null, pi)
            true
        } catch (e: Exception) {
            setBox(context, rowId, 5)
            lastError = "Lỗi gửi MMS: ${e.message ?: e.javaClass.simpleName}"
            false
        }
    }

    fun setBox(context: Context, rowId: Long, box: Int) {
        try {
            val v = ContentValues().apply { put("msg_box", box) }
            context.contentResolver.update(Uri.parse("content://mms/$rowId"), v, null, null)
        } catch (_: Exception) {
        }
    }

    // ---------- Nhận ----------

    /** Xử lý gói WAP push báo có MMS mới: lưu thông báo rồi tải nội dung. */
    fun handlePush(context: Context, data: ByteArray, subId: Int) {
        val n = MmsPdu.parseNotification(MmsPdu.extractFromPush(data)) ?: return
        // Tránh xử lý trùng cùng một mã giao dịch
        if (!n.transactionId.isNullOrEmpty()) {
            try {
                context.contentResolver.query(
                    MMS_URI, arrayOf("_id"), "tr_id=?", arrayOf(n.transactionId), null
                )?.use { if (it.moveToFirst()) return }
            } catch (_: Exception) {
            }
        }
        val from = n.from?.substringBefore("/TYPE").orEmpty()
        val threadId = if (from.isNotEmpty()) SmsRepo.getThreadId(context, from) else 0L
        val values = ContentValues().apply {
            put("thread_id", threadId)
            put("date", System.currentTimeMillis() / 1000L)
            put("msg_box", 1)
            put("read", 0)
            put("seen", 0)
            put("m_type", M_NOTIFICATION)
            put("v", 18)
            put("ct_l", n.contentLocation)
            put("tr_id", n.transactionId)
            put("m_size", n.size)
            put("exp", 604800)
            if (n.subject != null) { put("sub", n.subject); put("sub_cs", 106) }
            if (subId >= 0) put("sub_id", subId)
        }
        val rowId = try {
            context.contentResolver.insert(MMS_URI, values)?.lastPathSegment?.toLongOrNull()
        } catch (_: Exception) {
            null
        } ?: return
        if (from.isNotEmpty()) insertAddr(context, rowId, from, 137)
        download(context, rowId, n.contentLocation, subId)
    }

    /** Tải lại MMS đã có thông báo nhưng chưa tải được. */
    fun downloadByRow(context: Context, rowId: Long): Boolean {
        var loc: String? = null
        var sub = -1
        try {
            context.contentResolver.query(
                Uri.parse("content://mms/$rowId"), arrayOf("ct_l", "sub_id"), null, null, null
            )?.use { c ->
                if (c.moveToFirst()) {
                    loc = c.getString(0)
                    if (!c.isNull(1)) sub = c.getInt(1)
                }
            }
        } catch (_: Exception) {
        }
        val l = loc ?: return false
        return download(context, rowId, l, sub)
    }

    fun download(context: Context, rowId: Long, location: String, subId: Int): Boolean {
        return try {
            val file = File(mmsDir(context), "dl_$rowId.dat")
            file.writeBytes(ByteArray(0))
            val uri = shareFile(context, file)
            val intent = Intent(context, MmsDownloadedReceiver::class.java).apply {
                action = "com.duhacnc.dumsg.MMS_DOWNLOADED"
                data = Uri.parse("content://mms/$rowId")
                putExtra("file", file.absolutePath)
                putExtra("row", rowId)
                putExtra("sub", subId)
            }
            val pi = PendingIntent.getBroadcast(context, rowId.toInt() + 7919, intent, pendingFlags())
            SmsRepo.smsManagerFor(context, subId).downloadMultimediaMessage(context, location, uri, null, pi)
            true
        } catch (e: Exception) {
            lastError = "Không tải được MMS: ${e.message ?: e.javaClass.simpleName}"
            false
        }
    }

    /** Lưu MMS đã tải về, thay cho dòng thông báo. */
    fun finishDownload(context: Context, rowId: Long, filePath: String, ok: Boolean, subId: Int) {
        val file = File(filePath)
        var stored = false
        if (ok && file.exists() && file.length() > 0) {
            val r = try { MmsPdu.parseRetrieveConf(file.readBytes()) } catch (_: Exception) { null }
            if (r != null) stored = store(context, rowId, r, subId)
        }
        try { file.delete() } catch (_: Exception) {}
        if (!stored) {
            val addr = addressFor(context, rowId, true)
            val tid = if (addr.isNotEmpty()) SmsRepo.getThreadId(context, addr) else 0L
            if (AppState.openThreadId != tid || tid <= 0L) {
                Notifier.showIncoming(context, addr, SmsRepo.lookupName(context, addr), "Có MMS mới nhưng chưa tải được. Mở Du Message và chạm vào tin để tải lại (cần bật dữ liệu di động).", tid)
            }
        }
    }

    private fun store(context: Context, notifRow: Long, r: MmsRetrieved, subId: Int): Boolean {
        val from = r.from?.substringBefore("/TYPE").orEmpty()
        val threadId = if (from.isNotEmpty()) SmsRepo.getThreadId(context, from) else 0L
        val viewing = threadId > 0L && AppState.openThreadId == threadId
        val values = ContentValues().apply {
            put("thread_id", threadId)
            put("date", if (r.dateSec > 0) r.dateSec else System.currentTimeMillis() / 1000L)
            put("msg_box", 1)
            put("read", if (viewing) 1 else 0)
            put("seen", if (viewing) 1 else 0)
            put("m_type", M_RETRIEVE)
            put("v", 18)
            put("ct_t", "application/vnd.wap.multipart.related")
            put("tr_id", r.transactionId)
            put("m_id", r.messageId)
            if (r.subject != null) { put("sub", r.subject); put("sub_cs", 106) }
            if (subId >= 0) put("sub_id", subId)
        }
        val newId = try {
            context.contentResolver.insert(MMS_URI, values)?.lastPathSegment?.toLongOrNull()
        } catch (_: Exception) {
            null
        } ?: return false
        if (from.isNotEmpty()) insertAddr(context, newId, from, 137)
        var seq = 0
        for (p in r.parts) {
            if (p.contentType == "application/smil") continue
            insertPart(context, newId, seq++, p)
        }
        delete(context, notifRow)
        if (!viewing) {
            val parts = loadParts(context, newId)
            Notifier.showIncoming(
                context, from, SmsRepo.lookupName(context, from),
                snippetOf(parts, M_RETRIEVE), threadId
            )
        }
        return true
    }
}
