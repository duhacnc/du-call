package com.duhacnc.dumark

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.PorterDuff
import android.os.Handler
import android.os.HandlerThread
import androidx.camera.core.CameraEffect
import androidx.camera.effects.OverlayEffect

/**
 * In giờ, địa chỉ, toạ độ và logo trực tiếp lên từng khung hình video (OverlayEffect của CameraX).
 * Chữ được vẽ thẳng đứng theo chiều máy, rồi xoay về hệ toạ độ cảm biến.
 */
class VideoStamper(private val settings: Settings, private val logo: () -> Bitmap?) {
    @Volatile var info: StampInfo = StampInfo(System.currentTimeMillis(), null, null, null, null, "")
    /** Số độ cần xoay hình cảm biến để thẳng đứng (0/90/180/270), do màn hình camera cập nhật */
    @Volatile var rotation: Int = 90

    private val thread = HandlerThread("dumark-overlay").apply { start() }
    val effect: OverlayEffect = OverlayEffect(CameraEffect.VIDEO_CAPTURE, 0, Handler(thread.looper)) { }

    private var cached: Bitmap? = null
    private var cachedKey = ""

    init {
        effect.setOnDrawListener { frame ->
            val canvas = frame.overlayCanvas
            canvas.drawColor(0, PorterDuff.Mode.CLEAR)
            val bw = frame.size.width; val bh = frame.size.height
            val r = rotation
            val uw = if (r == 90 || r == 270) bh else bw
            val uh = if (r == 90 || r == 270) bw else bh
            val i = info
            // vẽ lại mỗi giây (giờ đổi) hoặc khi nội dung đổi
            val key = "${i.time / 1000}|${i.address}|${i.lat}|${i.lng}|${i.note}|$uw|$uh|${settings.scale}|${settings.right}|${settings.logoVersion}|${settings.logoRight}|${settings.showTime}|${settings.showDate}|${settings.showAddress}|${settings.showCoords}|${settings.showNote}|${settings.h24}"
            if (key != cachedKey || cached == null) {
                cached?.recycle()
                cached = Bitmap.createBitmap(uw, uh, Bitmap.Config.ARGB_8888).also { Stamp.draw(it, i, settings, logo()) }
                cachedKey = key
            }
            canvas.save()
            when (r) {
                90 -> { canvas.translate(0f, bh.toFloat()); canvas.rotate(-90f) }
                270 -> { canvas.translate(bw.toFloat(), 0f); canvas.rotate(90f) }
                180 -> { canvas.translate(bw.toFloat(), bh.toFloat()); canvas.rotate(180f) }
            }
            cached?.let { canvas.drawBitmap(it, 0f, 0f, null) }
            canvas.restore()
            true
        }
    }

    fun release() {
        effect.clearOnDrawListener()
        effect.close()
        thread.quitSafely()
        cached?.recycle(); cached = null
    }
}
