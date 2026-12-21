package com.duhacnc.ducall

import android.annotation.SuppressLint
import android.app.role.RoleManager
import android.content.ContentProviderOperation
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

    fun saveContact(context: Context, fullName: String, phoneNumber: String): Boolean {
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
}
