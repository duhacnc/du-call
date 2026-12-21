package com.duhacnc.dumsg

import java.io.ByteArrayOutputStream
import java.nio.charset.Charset

class MmsPartData(
    val contentType: String,
    val name: String,
    val data: ByteArray,
    val charset: Int = 0
)

class MmsNotification(
    val transactionId: String?,
    val contentLocation: String,
    val from: String?,
    val subject: String?,
    val size: Long
)

class MmsRetrieved(
    val transactionId: String?,
    val messageId: String?,
    val from: String?,
    val subject: String?,
    val dateSec: Long,
    val parts: List<MmsPartData>
)

/**
 * Mã hóa và giải mã tin MMS theo đặc tả OMA MMS Encapsulation / WSP.
 * Chỉ hỗ trợ phần cần thiết: M-Send.req, M-Notification.ind, M-Retrieve.conf.
 */
object MmsPdu {

    private const val CHARSET_UTF8 = 106

    private val WELL_KNOWN = arrayOf(
        "*/*", "text/*", "text/html", "text/plain", "text/x-hdml", "text/x-ttml",
        "text/x-vCalendar", "text/x-vCard", "text/vnd.wap.wml", "text/vnd.wap.wmlscript",
        "text/vnd.wap.wta-event", "multipart/*", "multipart/mixed", "multipart/form-data",
        "multipart/byteranges", "multipart/alternative", "application/*", "application/java-vm",
        "application/x-www-form-urlencoded", "application/x-hdmlc", "application/vnd.wap.wmlc",
        "application/vnd.wap.wmlscriptc", "application/vnd.wap.wta-eventc", "application/vnd.wap.uaprof",
        "application/vnd.wap.wtls-ca-certificate", "application/vnd.wap.wtls-user-certificate",
        "application/x-x509-ca-cert", "application/x-x509-user-cert", "image/*", "image/gif",
        "image/jpeg", "image/tiff", "image/png", "image/vnd.wap.wbmp", "application/vnd.wap.multipart.*",
        "application/vnd.wap.multipart.mixed", "application/vnd.wap.multipart.form-data",
        "application/vnd.wap.multipart.byteranges", "application/vnd.wap.multipart.alternative",
        "application/xml", "text/xml", "application/vnd.wap.wbxml", "application/x-x968-cross-cert",
        "application/x-x968-ca-cert", "application/x-x968-user-cert", "text/vnd.wap.si",
        "application/vnd.wap.sic", "text/vnd.wap.sl", "application/vnd.wap.slc", "text/vnd.wap.co",
        "application/vnd.wap.coc", "application/vnd.wap.multipart.related"
    )

    // ------------------------------------------------------------------------------------------
    // Đọc
    // ------------------------------------------------------------------------------------------

    private class Reader(val b: ByteArray, var pos: Int = 0) {
        fun hasMore(): Boolean = pos < b.size

        fun peek(): Int = if (pos in b.indices) b[pos].toInt() and 0xFF else -1

        fun byte(): Int {
            val v = peek()
            pos++
            return v
        }

        fun uintvar(): Long {
            var v = 0L
            var count = 0
            while (true) {
                val x = byte()
                if (x < 0) return v
                v = (v shl 7) or (x and 0x7F).toLong()
                count++
                if ((x and 0x80) == 0 || count > 5) return v
            }
        }

        fun valueLength(): Int {
            val x = byte()
            return if (x == 31) uintvar().toInt() else x
        }

        /** Đọc chuỗi kết thúc bằng byte 0, bỏ ký tự trích dẫn đầu (0x7F hoặc 0x22) nếu có. */
        fun textBytes(): ByteArray {
            if (pos >= b.size) {
                pos++
                return ByteArray(0)
            }
            var s = pos
            if (peek() == 0x7F || peek() == 0x22) s++
            var e = s
            while (e < b.size && b[e].toInt() != 0) e++
            val out = if (s <= e) b.copyOfRange(s, e) else ByteArray(0)
            pos = e + 1
            return out
        }

        fun longInt(): Long {
            val x = byte()
            if (x < 0) return 0L
            if (x >= 0x80) return (x and 0x7F).toLong()
            var v = 0L
            repeat(x) { v = (v shl 8) or (byte() and 0xFF).toLong() }
            return v
        }

        fun bytes(n: Int): ByteArray {
            val start = pos.coerceIn(0, b.size)
            val end = (pos + n).coerceIn(start, b.size)
            pos += n
            return b.copyOfRange(start, end)
        }

        /** Bỏ qua một giá trị header chưa biết. */
        fun skipValue() {
            val x = peek()
            when {
                x < 0 -> pos++
                x <= 30 -> pos += 1 + x
                x == 31 -> {
                    pos++
                    pos += uintvar().toInt()
                }
                x >= 0x80 -> pos++
                else -> textBytes()
            }
        }
    }

    private fun charsetFor(mib: Int): Charset = when (mib) {
        4 -> Charsets.ISO_8859_1
        1015 -> Charsets.UTF_16
        1013, 1000 -> Charsets.UTF_16BE
        1014 -> Charsets.UTF_16LE
        else -> Charsets.UTF_8
    }

    private fun readText(r: Reader): String = String(r.textBytes(), Charsets.UTF_8)

    private fun readEncoded(r: Reader): String {
        val b = r.peek()
        if (b in 0..31) {
            val len = r.valueLength()
            val end = r.pos + len
            val mib = r.longInt().toInt()
            val bytes = r.textBytes()
            r.pos = end
            return String(bytes, charsetFor(mib))
        }
        return String(r.textBytes(), Charsets.UTF_8)
    }

    private fun readFrom(r: Reader): String? {
        val len = r.valueLength()
        val end = r.pos + len
        val token = r.byte()
        val address = if (token == 0x80) readEncoded(r).substringBefore("/TYPE=") else null
        r.pos = end
        return address
    }

    private class ContentType(val mime: String, val charset: Int)

    private fun readContentType(r: Reader): ContentType {
        val b = r.peek()
        if (b >= 0x80) {
            r.byte()
            return ContentType(WELL_KNOWN.getOrNull(b and 0x7F) ?: "application/octet-stream", 0)
        }
        if (b > 31) {
            return ContentType(readText(r), 0)
        }
        val len = r.valueLength()
        val end = r.pos + len
        val mb = r.peek()
        val mime = if (mb >= 0x80) {
            r.byte()
            WELL_KNOWN.getOrNull(mb and 0x7F) ?: "application/octet-stream"
        } else {
            readText(r)
        }
        var charset = 0
        while (r.pos < end && r.hasMore()) {
            val p = r.byte()
            if (p == 0x81) {
                charset = r.longInt().toInt()
            } else if (p >= 0x80) {
                r.skipValue()
            } else {
                r.pos--
                r.textBytes()
                r.skipValue()
            }
        }
        r.pos = end
        return ContentType(mime, charset)
    }

    /** Lấy PDU MMS ra khỏi gói WAP push (bỏ phần header WSP nếu có). */
    fun extractFromPush(data: ByteArray): ByteArray {
        if (data.size > 4) {
            val type = data[1].toInt() and 0xFF
            if (type == 0x06 || type == 0x07) {
                val r = Reader(data, 2)
                val headersLen = r.uintvar().toInt()
                val start = r.pos + headersLen
                if (start in 0..data.size) return data.copyOfRange(start, data.size)
            }
        }
        return data
    }

    fun parseNotification(pdu: ByteArray): MmsNotification? {
        val r = Reader(pdu)
        var type = -1
        var tid: String? = null
        var location: String? = null
        var from: String? = null
        var subject: String? = null
        var size = 0L
        while (r.hasMore()) {
            val f = r.peek()
            if (f < 0x80) break
            r.byte()
            when (f) {
                0x8C -> type = r.byte()
                0x98 -> tid = readText(r)
                0x83 -> location = readText(r)
                0x89 -> from = readFrom(r)
                0x96 -> subject = readEncoded(r)
                0x8E -> size = r.longInt()
                else -> r.skipValue()
            }
        }
        if (type != 0x82 || location.isNullOrBlank()) return null
        return MmsNotification(tid, location, from, subject, size)
    }

    fun parseRetrieveConf(pdu: ByteArray): MmsRetrieved? {
        val r = Reader(pdu)
        var type = -1
        var tid: String? = null
        var mid: String? = null
        var from: String? = null
        var subject: String? = null
        var date = 0L
        var ct: ContentType? = null
        loop@ while (r.hasMore()) {
            val f = r.peek()
            if (f < 0x80) break
            r.byte()
            when (f) {
                0x8C -> type = r.byte()
                0x98 -> tid = readText(r)
                0x8B -> mid = readText(r)
                0x85 -> date = r.longInt()
                0x89 -> from = readFrom(r)
                0x96 -> subject = readEncoded(r)
                0x84 -> {
                    ct = readContentType(r)
                    break@loop
                }
                else -> r.skipValue()
            }
        }
        if (type != 0x84 || ct == null) return null

        val parts = ArrayList<MmsPartData>()
        if (ct.mime.startsWith("application/vnd.wap.multipart") || ct.mime.startsWith("multipart/")) {
            val count = r.uintvar().toInt()
            for (i in 0 until count) {
                if (!r.hasMore()) break
                val headersLen = r.uintvar().toInt()
                val dataLen = r.uintvar().toInt()
                val headersEnd = r.pos + headersLen
                val pct = readContentType(r)
                var name: String? = null
                var cid: String? = null
                while (r.pos < headersEnd && r.hasMore()) {
                    val h = r.byte()
                    when (h) {
                        0x8E -> name = readText(r)
                        0xC0 -> cid = readText(r)
                        else -> {
                            if (h >= 0x80) {
                                r.skipValue()
                            } else {
                                r.pos--
                                r.textBytes()
                                r.skipValue()
                            }
                        }
                    }
                }
                r.pos = headersEnd
                val data = r.bytes(dataLen)
                val label = (name ?: cid ?: "part${i + 1}").trim('<', '>')
                parts.add(MmsPartData(pct.mime, label, data, pct.charset))
            }
        } else {
            val data = r.bytes(pdu.size - r.pos)
            parts.add(MmsPartData(ct.mime, "part1", data, ct.charset))
        }
        return MmsRetrieved(tid, mid, from, subject, date, parts)
    }

    // ------------------------------------------------------------------------------------------
    // Ghi
    // ------------------------------------------------------------------------------------------

    private fun writeUintvar(out: ByteArrayOutputStream, value: Long) {
        var v = value
        val tmp = ArrayList<Int>()
        tmp.add((v and 0x7F).toInt())
        v = v shr 7
        while (v > 0) {
            tmp.add(((v and 0x7F) or 0x80).toInt())
            v = v shr 7
        }
        for (i in tmp.indices.reversed()) out.write(tmp[i])
    }

    private fun writeText(out: ByteArrayOutputStream, s: String) {
        out.write(s.toByteArray(Charsets.UTF_8))
        out.write(0)
    }

    private fun writeValueLength(out: ByteArrayOutputStream, len: Int) {
        if (len <= 30) {
            out.write(len)
        } else {
            out.write(31)
            writeUintvar(out, len.toLong())
        }
    }

    private fun encodeContentType(mime: String, charset: Int): ByteArray {
        val o = ByteArrayOutputStream()
        val idx = WELL_KNOWN.indexOf(mime)
        if (mime.startsWith("text/") && charset in 1..127 && idx >= 0) {
            o.write(3)
            o.write(0x80 or idx)
            o.write(0x81)
            o.write(0x80 or charset)
        } else if (idx in 0..127) {
            o.write(0x80 or idx)
        } else {
            writeText(o, mime)
        }
        return o.toByteArray()
    }

    private fun buildSmil(parts: List<MmsPartData>): String {
        val images = parts.filter { it.contentType.startsWith("image/") }
        val text = parts.firstOrNull { it.contentType.startsWith("text/") }
        val sb = StringBuilder()
        sb.append("<smil><head><layout><root-layout width=\"320px\" height=\"480px\"/>")
        sb.append("<region id=\"Image\" fit=\"meet\" top=\"0\" left=\"0\" height=\"80%\" width=\"100%\"/>")
        sb.append("<region id=\"Text\" fit=\"meet\" top=\"80%\" left=\"0\" height=\"20%\" width=\"100%\"/>")
        sb.append("</layout></head><body>")
        val pages = maxOf(images.size, 1)
        for (i in 0 until pages) {
            sb.append("<par dur=\"5000ms\">")
            if (i < images.size) sb.append("<img src=\"").append(images[i].name).append("\" region=\"Image\"/>")
            if (i == pages - 1 && text != null) {
                sb.append("<text src=\"").append(text.name).append("\" region=\"Text\"/>")
            }
            sb.append("</par>")
        }
        sb.append("</body></smil>")
        return sb.toString()
    }

    private fun writePart(out: ByteArrayOutputStream, p: MmsPartData) {
        val headers = ByteArrayOutputStream()
        headers.write(encodeContentType(p.contentType, p.charset))
        headers.write(0x8E)
        writeText(headers, p.name)
        headers.write(0xC0)
        writeText(headers, "<" + p.name + ">")
        val hb = headers.toByteArray()
        writeUintvar(out, hb.size.toLong())
        writeUintvar(out, p.data.size.toLong())
        out.write(hb)
        out.write(p.data)
    }

    /** Dựng PDU M-Send.req (có phần SMIL để tương thích nhiều nhà mạng). */
    fun buildSendReq(to: String, subject: String?, parts: List<MmsPartData>): ByteArray {
        val out = ByteArrayOutputStream()
        out.write(0x8C); out.write(0x80) // m-send-req
        out.write(0x98); writeText(out, "T" + java.lang.Long.toHexString(System.currentTimeMillis()))
        out.write(0x8D); out.write(0x90) // MMS 1.0
        out.write(0x89); out.write(0x01); out.write(0x81) // From: insert-address-token

        val address = if (to.contains('@')) "$to/TYPE=EMAIL" else SmsRepo.normalizeNumber(to) + "/TYPE=PLMN"
        out.write(0x97); writeText(out, address)

        out.write(0x86); out.write(0x81) // không yêu cầu báo đã nhận
        out.write(0x90); out.write(0x81) // không yêu cầu báo đã đọc
        out.write(0x8F); out.write(0x81) // ưu tiên thường

        if (!subject.isNullOrBlank()) {
            val sb = subject.toByteArray(Charsets.UTF_8)
            out.write(0x96)
            writeValueLength(out, 1 + sb.size + 1)
            out.write(0x80 or CHARSET_UTF8)
            out.write(sb)
            out.write(0)
        }

        // Content-Type: multipart.related; type="application/smil"; start="<smil>"
        val ct = ByteArrayOutputStream()
        ct.write(0xB3)
        ct.write(0x89); writeText(ct, "application/smil")
        ct.write(0x8A); writeText(ct, "<smil>")
        val ctb = ct.toByteArray()
        out.write(0x84)
        writeValueLength(out, ctb.size)
        out.write(ctb)

        writeUintvar(out, (parts.size + 1).toLong())
        writePart(out, MmsPartData("application/smil", "smil.xml", buildSmil(parts).toByteArray(Charsets.UTF_8), CHARSET_UTF8).let {
            // SMIL dùng Content-ID cố định <smil> để khớp tham số start
            MmsPartData(it.contentType, "smil", it.data, 0)
        })
        for (p in parts) writePart(out, p)
        return out.toByteArray()
    }
}
