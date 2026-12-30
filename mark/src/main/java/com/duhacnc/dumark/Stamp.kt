package com.duhacnc.dumark

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Thông tin đóng dấu của một tấm ảnh. */
data class StampInfo(
    val time: Long,
    val lat: Double?,
    val lng: Double?,
    val acc: Float?,
    val address: String?,
    val note: String,
)

object Stamp {
    private val vi = Locale("vi", "VN")
    fun clock(t: Long, h24: Boolean): String = SimpleDateFormat(if (h24) "HH:mm" else "hh:mm a", vi).format(Date(t))
    fun date(t: Long): String = SimpleDateFormat("dd/MM/yyyy", vi).format(Date(t))
    fun weekday(t: Long): String = SimpleDateFormat("EEEE", vi).format(Date(t)).replaceFirstChar { it.uppercase() }
    fun coords(i: StampInfo): String? {
        val la = i.lat ?: return null
        val ln = i.lng ?: return null
        val acc = i.acc?.let { " (±${it.toInt()}m)" } ?: ""
        return String.format(Locale.US, "%.5f°, %.5f°%s", la, ln, acc)
    }

    /** Vẽ khối thông tin ở đáy ảnh, logo nằm ngay phía trên. bmp phải là bản có thể sửa (mutable). */
    fun draw(bmp: Bitmap, info: StampInfo, s: Settings, logo: Bitmap? = null) {
        val top = drawText(bmp, info, s)
        drawLogo(bmp, s, logo, top)
    }

    /** Logo nằm ngay trên khối vị trí, cùng phía với chữ; to nhỏ theo s.logoSize. */
    private fun drawLogo(bmp: Bitmap, s: Settings, logo: Bitmap?, textTop: Float) {
        if (logo == null) return
        val w = bmp.width.toFloat()
        val box = w * s.logoSize
        val k = minOf(box / logo.width, box / logo.height)
        val lw = logo.width * k; val lh = logo.height * k
        val pad = 36f * w / 1080f * s.scale
        val x = if (s.right) w - pad - lw else pad
        val gap = 14f * w / 1080f
        val y = textTop - gap - lh
        Canvas(bmp).drawBitmap(logo, null, android.graphics.RectF(x, y, x + lw, y + lh), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
    }

    private fun drawText(bmp: Bitmap, info: StampInfo, s: Settings): Float {
        val w = bmp.width.toFloat()
        val u = w / 1080f * s.scale // đơn vị co giãn theo bề rộng ảnh
        val pad = 36f * u
        val textW = (w - 2 * pad).toInt()
        val right = s.right

        fun tp(size: Float, bold: Boolean = false) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = 0xFFFFFFFF.toInt(); textSize = size * u; isFakeBoldText = bold
            setShadowLayer(4f * u, 0f, 1.5f * u, 0xAA000000.toInt())
        }
        fun layout(text: String, p: TextPaint, width: Int) = StaticLayout.Builder
            .obtain(text, 0, text.length, p, width)
            .setAlignment(if (right) Layout.Alignment.ALIGN_OPPOSITE else Layout.Alignment.ALIGN_NORMAL)
            .setMaxLines(3).setEllipsize(android.text.TextUtils.TruncateAt.END).build()

        val bigP = tp(76f, true); val midP = tp(32f, true); val smallP = tp(30f)
        val noteP = tp(34f, true)
        val timeText = if (s.showTime) clock(info.time, s.h24) else null
        val dateLine = if (s.showDate) "${date(info.time)}  ${weekday(info.time)}" else null

        val lines = mutableListOf<StaticLayout>()
        if (s.showNote && info.note.isNotBlank()) lines += layout(info.note, noteP, textW)
        if (s.showAddress && !info.address.isNullOrBlank()) lines += layout(info.address, smallP, textW)
        if (s.showCoords) coords(info)?.let { lines += layout(it, smallP, textW) }
        if (lines.isEmpty() && timeText == null && dateLine == null) return bmp.height - 36f * u

        var h = 0f
        val gap = 8f * u
        val bigH = if (timeText != null) bigP.fontMetrics.let { it.descent - it.ascent } else 0f
        val dateH = if (dateLine != null && timeText == null) midP.fontMetrics.let { it.descent - it.ascent } else 0f
        h += bigH + dateH
        if (bigH + dateH > 0) h += gap
        for (l in lines) h += l.height + gap
        val top = bmp.height - pad - h

        val c = Canvas(bmp)
        // nền mờ dần để chữ rõ trên mọi ảnh
        val bgTop = top - 90f * u
        val shader = LinearGradient(0f, bgTop, 0f, bmp.height.toFloat(), 0x00000000, 0xB3000000.toInt(), Shader.TileMode.CLAMP)
        c.drawRect(0f, bgTop, w, bmp.height.toFloat(), Paint().apply { this.shader = shader })

        var y = top
        if (timeText != null) {
            val tw = bigP.measureText(timeText)
            val x0 = if (right) w - pad - tw else pad
            c.drawText(timeText, x0, y - bigP.fontMetrics.ascent, bigP)
            if (dateLine != null) {
                // ngày và thứ xếp cạnh giờ
                val d = date(info.time); val wd = weekday(info.time)
                val colX = if (right) w - pad - tw - 22f * u else pad + tw + 22f * u
                val align = if (right) Paint.Align.RIGHT else Paint.Align.LEFT
                midP.textAlign = align; smallP.textAlign = align
                c.drawText(d, colX, y + 34f * u, midP)
                c.drawText(wd, colX, y + 70f * u, smallP)
                midP.textAlign = Paint.Align.LEFT; smallP.textAlign = Paint.Align.LEFT
            }
            y += bigH + gap
        } else if (dateLine != null) {
            midP.textAlign = if (right) Paint.Align.RIGHT else Paint.Align.LEFT
            c.drawText(dateLine, if (right) w - pad else pad, y - midP.fontMetrics.ascent, midP)
            y += dateH + gap
        }
        for (l in lines) {
            c.save(); c.translate(pad, y); l.draw(c); c.restore()
            y += l.height + gap
        }
        return top
    }
}
