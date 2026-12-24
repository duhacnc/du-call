package com.duhacnc.duphone

import android.annotation.SuppressLint
import android.app.role.RoleManager
import android.content.ContentProviderOperation
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.CallLog
import android.provider.ContactsContract
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager
import java.text.Normalizer

data class SimInfo(
    val slotNumber: Int,
    val label: String,
    val handle: PhoneAccountHandle
)

data class ContactItem(
    val id: Long,
    val name: String,
    val number: String
)

data class CallLogItem(
    val id: Long,
    val number: String,
    val displayName: String?,
    val simSlot: Int?,
    val type: Int,
    val date: Long,
    val duration: Long
)

object TelecomHelper {

    fun isDefaultDialer(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = context.getSystemService(RoleManager::class.java)
            roleManager.isRoleHeld(RoleManager.ROLE_DIALER)
        } else {
            val tm = context.getSystemService(TelecomManager::class.java)
            tm.defaultDialerPackage == context.packageName
        }
    }

    fun createDefaultDialerIntent(context: Context): Intent {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = context.getSystemService(RoleManager::class.java)
            roleManager.createRequestRoleIntent(RoleManager.ROLE_DIALER)
        } else {
            Intent(TelecomManager.ACTION_CHANGE_DEFAULT_DIALER).apply {
                putExtra(TelecomManager.EXTRA_CHANGE_DEFAULT_DIALER_PACKAGE_NAME, context.packageName)
            }
        }
    }

    @SuppressLint("MissingPermission")
    fun getSimList(context: Context): List<SimInfo> {
        return try {
            val tm = context.getSystemService(TelecomManager::class.java)
            val accounts = tm.callCapablePhoneAccounts
            accounts.mapIndexed { index, handle ->
                val account = tm.getPhoneAccount(handle)
                val fallback = if (index == 0) "Viettel" else "Vinaphone"
                val label = account?.label?.toString()?.takeIf { it.isNotBlank() } ?: fallback
                SimInfo(slotNumber = index + 1, label = label, handle = handle)
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    @SuppressLint("MissingPermission")
    fun getSimLabelForHandle(context: Context, handle: PhoneAccountHandle?): String {
        if (handle == null) return ""
        val sims = getSimList(context)
        val matched = sims.firstOrNull { it.handle == handle }
        return if (matched != null) "SIM ${matched.slotNumber} · ${matched.label}" else ""
    }

    @SuppressLint("MissingPermission")
    fun placeCall(context: Context, rawNumber: String, simHandle: PhoneAccountHandle?) {
        val cleaned = rawNumber.trim()
        if (cleaned.isEmpty()) return
        // Chế độ gọi ảo: không đặt cuộc gọi thật, chỉ mô phỏng màn hình cuộc gọi.
        if (SettingsManager.load(context).fakeCalls) {
            CallManager.startFakeCall(context, cleaned)
            return
        }
        val tm = context.getSystemService(TelecomManager::class.java)
        val uri = Uri.fromParts("tel", cleaned, null)
        val extras = Bundle().apply {
            if (simHandle != null) {
                putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, simHandle)
            }
        }
        tm.placeCall(uri, extras)
    }

    fun normalizeNumber(number: String): String {
        return number.replace(Regex("[^0-9+]"), "")
    }

    /** Chuyển tiếng Việt có dấu thành không dấu để tìm kiếm nhanh. */
    fun foldVietnamese(input: String): String {
        val normalized = Normalizer.normalize(input, Normalizer.Form.NFD)
        return normalized
            .replace(Regex("\\p{InCombiningDiacriticalMarks}+"), "")
            .replace('đ', 'd')
            .replace('Đ', 'D')
            .lowercase()
    }

    fun loadContacts(context: Context): List<ContactItem> {
        val result = mutableListOf<ContactItem>()
        val seen = HashSet<String>()
        val projection = arrayOf(
            ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER
        )
        try {
            context.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                projection,
                null,
                null,
                "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} ASC"
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.CONTACT_ID)
                val nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
                val numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
                while (cursor.moveToNext()) {
                    val id = cursor.getLong(idIdx)
                    val name = cursor.getString(nameIdx) ?: continue
                    val number = cursor.getString(numIdx) ?: continue
                    val key = "$id|${normalizeNumber(number)}"
                    if (seen.add(key)) {
                        result.add(ContactItem(id, name, number))
                    }
                }
            }
        } catch (_: Exception) {
        }
        return result
    }

    fun lookupContactName(context: Context, number: String): String? {
        if (number.isBlank()) return null
        val uri = Uri.withAppendedPath(
            ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
            Uri.encode(number)
        )
        return try {
            context.contentResolver.query(
                uri,
                arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME),
                null,
                null,
                null
            )?.use { cursor ->
                if (cursor.moveToFirst()) cursor.getString(0) else null
            }
        } catch (_: Exception) {
            null
        }
    }

    fun loadCallLogs(
        context: Context,
        contacts: List<ContactItem>,
        simList: List<SimInfo>
    ): List<CallLogItem> {
        val contactMap = HashMap<String, String>()
        for (c in contacts) {
            val norm = normalizeNumber(c.number)
            if (norm.length >= 7) {
                contactMap[norm.takeLast(9)] = c.name
            } else {
                contactMap[norm] = c.name
            }
        }

        val simSlotMap = simList.associate { it.handle.id to it.slotNumber }

        val logs = mutableListOf<CallLogItem>()
        val projection = arrayOf(
            CallLog.Calls._ID,
            CallLog.Calls.NUMBER,
            CallLog.Calls.CACHED_NAME,
            CallLog.Calls.PHONE_ACCOUNT_ID,
            CallLog.Calls.TYPE,
            CallLog.Calls.DATE,
            CallLog.Calls.DURATION
        )
        try {
            // Đã sửa lỗi Android 11+: không dùng "LIMIT 150" trực tiếp trong sortOrder
            context.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                projection,
                null,
                null,
                "${CallLog.Calls.DATE} DESC"
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndex(CallLog.Calls._ID)
                val numIdx = cursor.getColumnIndex(CallLog.Calls.NUMBER)
                val nameIdx = cursor.getColumnIndex(CallLog.Calls.CACHED_NAME)
                val accIdx = cursor.getColumnIndex(CallLog.Calls.PHONE_ACCOUNT_ID)
                val typeIdx = cursor.getColumnIndex(CallLog.Calls.TYPE)
                val dateIdx = cursor.getColumnIndex(CallLog.Calls.DATE)
                val durIdx = cursor.getColumnIndex(CallLog.Calls.DURATION)

                var count = 0
                while (cursor.moveToNext() && count < 150) {
                    val number = cursor.getString(numIdx) ?: ""
                    val norm = normalizeNumber(number)
                    val matchedFullName = if (norm.length >= 7) {
                        contactMap[norm.takeLast(9)]
                    } else {
                        contactMap[norm]
                    }
                    val displayName = matchedFullName ?: cursor.getString(nameIdx)
                    val accId = if (accIdx >= 0) cursor.getString(accIdx) else null
                    val simSlot = accId?.let { simSlotMap[it] }

                    logs.add(
                        CallLogItem(
                            id = cursor.getLong(idIdx),
                            number = number,
                            displayName = displayName?.takeIf { it.isNotBlank() },
                            simSlot = simSlot,
                            type = cursor.getInt(typeIdx),
                            date = cursor.getLong(dateIdx),
                            duration = cursor.getLong(durIdx)
                        )
                    )
                    count++
                }
            }
        } catch (_: Exception) {
        }
        return logs
    }

    /** Viết hoa chữ cái đầu mỗi từ: "anh phong ở 124" -> "Anh Phong Ở 124". Giữ nguyên các chữ còn lại. */
    fun capitalizeWords(raw: String): String =
        raw.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ") { w ->
            val i = w.indexOfFirst { it.isLetter() }
            if (i < 0) w else w.substring(0, i) + w[i].uppercaseChar() + w.substring(i + 1)
        }

    fun saveContact(context: Context, rawName: String, phoneNumber: String): Boolean {
        val fullName = capitalizeWords(rawName)
        if (fullName.isBlank() || phoneNumber.isBlank()) return false
        val ops = ArrayList<ContentProviderOperation>()
        ops.add(
            ContentProviderOperation.newInsert(ContactsContract.RawContacts.CONTENT_URI)
                .withValue(ContactsContract.RawContacts.ACCOUNT_TYPE, null)
                .withValue(ContactsContract.RawContacts.ACCOUNT_NAME, null)
                .build()
        )
        ops.add(
            ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                .withValue(
                    ContactsContract.Data.MIMETYPE,
                    ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE
                )
                .withValue(ContactsContract.CommonDataKinds.StructuredName.DISPLAY_NAME, fullName.trim())
                .build()
        )
        ops.add(
            ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                .withValue(
                    ContactsContract.Data.MIMETYPE,
                    ContactsContract.CommonDataKinds.Phone.CONTENT_ITEM_TYPE
                )
                .withValue(ContactsContract.CommonDataKinds.Phone.NUMBER, phoneNumber.trim())
                .withValue(
                    ContactsContract.CommonDataKinds.Phone.TYPE,
                    ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE
                )
                .build()
        )
        return try {
            context.contentResolver.applyBatch(ContactsContract.AUTHORITY, ops)
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun numberKey(number: String): String {
        val n = normalizeNumber(number)
        return if (n.length >= 7) n.takeLast(9) else n
    }

    /** Toàn bộ lịch sử cuộc gọi với một số (mới nhất trước). */
    fun loadHistoryForNumber(
        context: Context,
        number: String,
        simList: List<SimInfo>,
        max: Int = 500
    ): List<CallLogItem> {
        val key = numberKey(number)
        if (key.isEmpty()) return emptyList()
        val simSlotMap = simList.associate { it.handle.id to it.slotNumber }
        val result = mutableListOf<CallLogItem>()
        val projection = arrayOf(
            CallLog.Calls._ID,
            CallLog.Calls.NUMBER,
            CallLog.Calls.CACHED_NAME,
            CallLog.Calls.PHONE_ACCOUNT_ID,
            CallLog.Calls.TYPE,
            CallLog.Calls.DATE,
            CallLog.Calls.DURATION
        )
        try {
            context.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                projection,
                null,
                null,
                "${CallLog.Calls.DATE} DESC"
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndex(CallLog.Calls._ID)
                val numIdx = cursor.getColumnIndex(CallLog.Calls.NUMBER)
                val nameIdx = cursor.getColumnIndex(CallLog.Calls.CACHED_NAME)
                val accIdx = cursor.getColumnIndex(CallLog.Calls.PHONE_ACCOUNT_ID)
                val typeIdx = cursor.getColumnIndex(CallLog.Calls.TYPE)
                val dateIdx = cursor.getColumnIndex(CallLog.Calls.DATE)
                val durIdx = cursor.getColumnIndex(CallLog.Calls.DURATION)
                while (cursor.moveToNext() && result.size < max) {
                    val num = cursor.getString(numIdx) ?: ""
                    if (numberKey(num) != key) continue
                    val accId = if (accIdx >= 0) cursor.getString(accIdx) else null
                    result.add(
                        CallLogItem(
                            id = cursor.getLong(idIdx),
                            number = num,
                            displayName = cursor.getString(nameIdx)?.takeIf { it.isNotBlank() },
                            simSlot = accId?.let { simSlotMap[it] },
                            type = cursor.getInt(typeIdx),
                            date = cursor.getLong(dateIdx),
                            duration = cursor.getLong(durIdx)
                        )
                    )
                }
            }
        } catch (_: Exception) {
        }
        return result
    }

    /**
     * Đổi tên liên hệ đang có theo số điện thoại.
     * Nếu số chưa có trong danh bạ thì tạo liên hệ mới.
     */
    fun updateContactName(context: Context, number: String, newName: String): Boolean {
        val name = capitalizeWords(newName)
        if (name.isEmpty() || number.isBlank()) return false
        val resolver = context.contentResolver

        val contactId: Long? = try {
            resolver.query(
                Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number)),
                arrayOf(ContactsContract.PhoneLookup._ID),
                null,
                null,
                null
            )?.use { if (it.moveToFirst()) it.getLong(0) else null }
        } catch (_: Exception) {
            null
        }
        if (contactId == null) return saveContact(context, name, number)

        return try {
            val nameMime = ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE
            val dataId: Long? = resolver.query(
                ContactsContract.Data.CONTENT_URI,
                arrayOf(ContactsContract.Data._ID),
                "${ContactsContract.Data.CONTACT_ID}=? AND ${ContactsContract.Data.MIMETYPE}=?",
                arrayOf(contactId.toString(), nameMime),
                null
            )?.use { if (it.moveToFirst()) it.getLong(0) else null }

            if (dataId != null) {
                val values = ContentValues().apply {
                    put(ContactsContract.CommonDataKinds.StructuredName.DISPLAY_NAME, name)
                }
                resolver.update(
                    ContactsContract.Data.CONTENT_URI,
                    values,
                    "${ContactsContract.Data._ID}=?",
                    arrayOf(dataId.toString())
                ) > 0
            } else {
                val rawId: Long = resolver.query(
                    ContactsContract.RawContacts.CONTENT_URI,
                    arrayOf(ContactsContract.RawContacts._ID),
                    "${ContactsContract.RawContacts.CONTACT_ID}=?",
                    arrayOf(contactId.toString()),
                    null
                )?.use { if (it.moveToFirst()) it.getLong(0) else null } ?: return false
                val values = ContentValues().apply {
                    put(ContactsContract.Data.RAW_CONTACT_ID, rawId)
                    put(ContactsContract.Data.MIMETYPE, nameMime)
                    put(ContactsContract.CommonDataKinds.StructuredName.DISPLAY_NAME, name)
                }
                resolver.insert(ContactsContract.Data.CONTENT_URI, values) != null
            }
        } catch (_: Exception) {
            false
        }
    }
}
