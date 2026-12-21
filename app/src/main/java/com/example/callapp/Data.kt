package com.example.callapp

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.CallLog
import android.provider.ContactsContract
import android.telecom.TelecomManager
import android.widget.Toast
import androidx.core.content.ContextCompat

data class Contact(val name: String, val number: String)

data class CallEntry(
    val number: String,
    val name: String?,
    val type: Int,
    val date: Long,
    val durationSec: Long,
)

fun hasPermission(context: Context, permission: String): Boolean =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

/** Gọi trực tiếp nếu đã có quyền CALL_PHONE, ngược lại mở trình quay số với số đã điền sẵn. */
fun placeCall(context: Context, number: String) {
    val clean = number.trim()
    if (clean.isEmpty()) return
    val uri = Uri.fromParts("tel", clean, null)
    val action = if (hasPermission(context, Manifest.permission.CALL_PHONE)) {
        Intent.ACTION_CALL
    } else {
        Intent.ACTION_DIAL
    }
    try {
        context.startActivity(Intent(action, uri))
    } catch (e: SecurityException) {
        context.startActivity(Intent(Intent.ACTION_DIAL, uri))
    } catch (e: Exception) {
        Toast.makeText(context, "Thiết bị này không hỗ trợ gọi điện", Toast.LENGTH_SHORT).show()
    }
}

fun loadContacts(context: Context): List<Contact> {
    if (!hasPermission(context, Manifest.permission.READ_CONTACTS)) return emptyList()
    val result = mutableListOf<Contact>()
    context.contentResolver.query(
        ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
        arrayOf(
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER,
        ),
        null,
        null,
        ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " COLLATE LOCALIZED ASC",
    )?.use { c ->
        val nameIdx = c.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
        val numIdx = c.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.NUMBER)
        while (c.moveToNext()) {
            val name = c.getString(nameIdx) ?: continue
            val number = c.getString(numIdx) ?: continue
            result += Contact(name, number)
        }
    }
    return result.distinctBy { it.name to it.number.filter { ch -> ch.isDigit() } }
}

fun loadCallLog(context: Context, limit: Int = 100): List<CallEntry> {
    if (!hasPermission(context, Manifest.permission.READ_CALL_LOG)) return emptyList()
    val result = mutableListOf<CallEntry>()
    context.contentResolver.query(
        CallLog.Calls.CONTENT_URI,
        arrayOf(
            CallLog.Calls.NUMBER,
            CallLog.Calls.CACHED_NAME,
            CallLog.Calls.TYPE,
            CallLog.Calls.DATE,
            CallLog.Calls.DURATION,
        ),
        null,
        null,
        CallLog.Calls.DATE + " DESC",
    )?.use { c ->
        val numIdx = c.getColumnIndexOrThrow(CallLog.Calls.NUMBER)
        val nameIdx = c.getColumnIndexOrThrow(CallLog.Calls.CACHED_NAME)
        val typeIdx = c.getColumnIndexOrThrow(CallLog.Calls.TYPE)
        val dateIdx = c.getColumnIndexOrThrow(CallLog.Calls.DATE)
        val durIdx = c.getColumnIndexOrThrow(CallLog.Calls.DURATION)
        while (c.moveToNext() && result.size < limit) {
            result += CallEntry(
                number = c.getString(numIdx).orEmpty(),
                name = c.getString(nameIdx),
                type = c.getInt(typeIdx),
                date = c.getLong(dateIdx),
                durationSec = c.getLong(durIdx),
            )
        }
    }
    return result
}

fun isDefaultDialer(context: Context): Boolean =
    context.getSystemService(TelecomManager::class.java)?.defaultDialerPackage == context.packageName

/** Tra tên liên hệ theo số điện thoại; trả về null nếu không có hoặc thiếu quyền. */
fun lookupName(context: Context, number: String): String? {
    if (number.isBlank() || !hasPermission(context, Manifest.permission.READ_CONTACTS)) return null
    val uri = Uri.withAppendedPath(
        ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
        Uri.encode(number),
    )
    return try {
        context.contentResolver.query(
            uri, arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME), null, null, null,
        )?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
    } catch (_: Exception) {
        null
    }
}
