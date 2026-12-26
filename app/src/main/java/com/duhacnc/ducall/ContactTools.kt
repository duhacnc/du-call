package com.duhacnc.ducall

import android.content.ContentProviderOperation
import android.content.Context
import android.net.Uri
import android.provider.ContactsContract

/** Nhập / xuất danh bạ .vcf và chọn nơi lưu liên hệ mới. */
object ContactTools {
    private const val PREFS = "du_call_contacts"

    data class Source(val name: String?, val type: String?) {
        val label: String
            get() = when {
                name == null && type == null -> "Điện thoại (không đồng bộ)"
                type == "com.google" -> "Google · $name"
                else -> "${type?.substringAfterLast('.') ?: "Tài khoản"} · $name"
            }
    }

    fun savedSource(context: Context): Source {
        val sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        return Source(sp.getString("acc_name", null), sp.getString("acc_type", null))
    }

    fun saveSource(context: Context, s: Source) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("acc_name", s.name).putString("acc_type", s.type).apply()
    }

    /** Các nơi lưu có trên máy: điện thoại + mọi tài khoản đang có liên hệ (Google, SIM...). */
    fun availableSources(context: Context): List<Source> {
        val out = LinkedHashSet<Source>()
        out.add(Source(null, null))
        try {
            context.contentResolver.query(
                ContactsContract.RawContacts.CONTENT_URI,
                arrayOf(ContactsContract.RawContacts.ACCOUNT_NAME, ContactsContract.RawContacts.ACCOUNT_TYPE),
                null, null, null
            )?.use { c ->
                while (c.moveToNext()) {
                    val n = c.getString(0)
                    val t = c.getString(1)
                    if (n != null && t != null) out.add(Source(n, t))
                }
            }
        } catch (_: Exception) {
        }
        return out.toList()
    }

    /** Gộp nhiều liên hệ thành một (giống chức năng "Liên kết" của danh bạ hệ thống). */
    fun mergeContacts(context: Context, contactIds: List<Long>): Boolean {
        if (contactIds.size < 2) return false
        return try {
            val raws = ArrayList<Long>()
            context.contentResolver.query(
                ContactsContract.RawContacts.CONTENT_URI,
                arrayOf(ContactsContract.RawContacts._ID),
                "${ContactsContract.RawContacts.CONTACT_ID} IN (${contactIds.joinToString(",")})",
                null, null
            )?.use { c -> while (c.moveToNext()) raws.add(c.getLong(0)) }
            if (raws.size < 2) return false
            val ops = ArrayList<ContentProviderOperation>()
            for (i in 1 until raws.size) {
                ops.add(
                    ContentProviderOperation.newUpdate(ContactsContract.AggregationExceptions.CONTENT_URI)
                        .withValue(ContactsContract.AggregationExceptions.TYPE, ContactsContract.AggregationExceptions.TYPE_KEEP_TOGETHER)
                        .withValue(ContactsContract.AggregationExceptions.RAW_CONTACT_ID1, raws[0])
                        .withValue(ContactsContract.AggregationExceptions.RAW_CONTACT_ID2, raws[i])
                        .build()
                )
            }
            context.contentResolver.applyBatch(ContactsContract.AUTHORITY, ops)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun contactCount(contacts: List<ContactItem>): Int = contacts.map { it.id }.distinct().size

    // ---------- Xuất ----------
    fun exportVcf(context: Context, uri: Uri, contacts: List<ContactItem>): Int {
        val grouped = LinkedHashMap<Long, Pair<String, MutableList<String>>>()
        for (c in contacts) grouped.getOrPut(c.id) { c.name to mutableListOf() }.second.add(c.number)
        val sb = StringBuilder()
        for ((_, v) in grouped) {
            sb.append("BEGIN:VCARD\r\nVERSION:3.0\r\n")
            sb.append("FN:").append(esc(v.first)).append("\r\n")
            sb.append("N:").append(esc(v.first)).append(";;;;\r\n")
            for (n in v.second.distinct()) sb.append("TEL;TYPE=CELL:").append(n.replace("\r", "").replace("\n", "")).append("\r\n")
            sb.append("END:VCARD\r\n")
        }
        context.contentResolver.openOutputStream(uri, "wt")?.use { it.write(sb.toString().toByteArray(Charsets.UTF_8)) }
        return grouped.size
    }

    private fun esc(s: String) = s.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", " ")

    // ---------- Nhập ----------
    data class Parsed(val name: String, val numbers: List<String>)

    fun parseVcf(text: String): List<Parsed> {
        // Gộp dòng bị ngắt (dòng tiếp theo bắt đầu bằng khoảng trắng) và dòng QP kết thúc bằng "="
        val lines = ArrayList<String>()
        for (raw in text.replace("\r\n", "\n").replace('\r', '\n').split('\n')) {
            if ((raw.startsWith(" ") || raw.startsWith("\t")) && lines.isNotEmpty()) {
                lines[lines.size - 1] = lines.last() + raw.substring(1)
            } else if (lines.isNotEmpty() && lines.last().contains("QUOTED-PRINTABLE", true) && lines.last().endsWith("=")) {
                lines[lines.size - 1] = lines.last().dropLast(1) + raw
            } else lines.add(raw)
        }
        val out = ArrayList<Parsed>()
        var fn: String? = null
        var nField: String? = null
        var tels = ArrayList<String>()
        var inCard = false
        for (l in lines) {
            val up = l.uppercase()
            if (up.startsWith("BEGIN:VCARD")) { inCard = true; fn = null; nField = null; tels = ArrayList(); continue }
            if (up.startsWith("END:VCARD")) {
                val name = (fn ?: nField)?.trim().orEmpty()
                if (inCard && tels.isNotEmpty()) out.add(Parsed(name.ifBlank { tels.first() }, tels.distinct()))
                inCard = false
                continue
            }
            if (!inCard) continue
            val idx = l.indexOf(':')
            if (idx < 0) continue
            val head = l.substring(0, idx)
            var value = l.substring(idx + 1)
            val key = head.substringBefore(';').uppercase().substringAfterLast('.')
            if (head.contains("QUOTED-PRINTABLE", true)) value = decodeQp(value)
            when (key) {
                "FN" -> fn = unesc(value)
                "N" -> {
                    val p = value.split(';')
                    nField = listOf(p.getOrNull(3), p.getOrNull(1), p.getOrNull(2), p.getOrNull(0))
                        .filter { !it.isNullOrBlank() }.joinToString(" ") { unesc(it!!) }
                }
                "TEL" -> value.trim().takeIf { it.isNotEmpty() }?.let { tels.add(it) }
            }
        }
        return out
    }

    private fun unesc(s: String) = s.replace("\\,", ",").replace("\\;", ";").replace("\\n", " ").replace("\\\\", "\\")

    private fun decodeQp(s: String): String {
        val bytes = java.io.ByteArrayOutputStream()
        var i = 0
        while (i < s.length) {
            val ch = s[i]
            if (ch == '=' && i + 2 < s.length) {
                val h = s.substring(i + 1, minOf(i + 3, s.length)).toIntOrNull(16)
                if (h != null) { bytes.write(h); i += 3; continue }
            }
            bytes.write(ch.toString().toByteArray(Charsets.UTF_8))
            i++
        }
        return String(bytes.toByteArray(), Charsets.UTF_8)
    }

    /** Trả về (số liên hệ đã thêm, số liên hệ bỏ qua vì trùng số). */
    fun importVcf(context: Context, uri: Uri, existing: List<ContactItem>): Pair<Int, Int> {
        val text = context.contentResolver.openInputStream(uri)?.use { it.readBytes().toString(Charsets.UTF_8) } ?: return 0 to 0
        val parsed = parseVcf(text)
        val have = HashSet<String>()
        for (c in existing) have.add(canonicalPhone(c.number))
        val src = savedSource(context)
        var added = 0
        var skipped = 0
        val fresh = parsed.filter { p ->
            val dup = p.numbers.all { canonicalPhone(it) in have }
            if (dup) skipped++
            !dup
        }
        for (chunk in fresh.chunked(40)) {
            val ops = ArrayList<ContentProviderOperation>()
            for (p in chunk) {
                val back = ops.size
                ops.add(
                    ContentProviderOperation.newInsert(ContactsContract.RawContacts.CONTENT_URI)
                        .withValue(ContactsContract.RawContacts.ACCOUNT_TYPE, src.type)
                        .withValue(ContactsContract.RawContacts.ACCOUNT_NAME, src.name)
                        .build()
                )
                ops.add(
                    ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                        .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, back)
                        .withValue(ContactsContract.Data.MIMETYPE, ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE)
                        .withValue(ContactsContract.CommonDataKinds.StructuredName.DISPLAY_NAME, p.name)
                        .build()
                )
                for (n in p.numbers) {
                    ops.add(
                        ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                            .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, back)
                            .withValue(ContactsContract.Data.MIMETYPE, ContactsContract.CommonDataKinds.Phone.CONTENT_ITEM_TYPE)
                            .withValue(ContactsContract.CommonDataKinds.Phone.NUMBER, n)
                            .withValue(ContactsContract.CommonDataKinds.Phone.TYPE, ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE)
                            .build()
                    )
                }
            }
            try {
                context.contentResolver.applyBatch(ContactsContract.AUTHORITY, ops)
                added += chunk.size
            } catch (_: Exception) {
            }
        }
        return added to skipped
    }
}
