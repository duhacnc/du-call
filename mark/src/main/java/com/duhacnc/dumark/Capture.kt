package com.duhacnc.dumark

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object Capture {
    /** Đọc ảnh vừa chụp, xoay đúng chiều, đóng dấu và lưu vào Ảnh/DuMark. Trả về Uri ảnh đã lưu. */
    fun process(ctx: Context, src: File, info: StampInfo, s: Settings, mirror: Boolean, logo: Bitmap? = null): Uri? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(src.path, bounds)
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 3600) sample *= 2
        val raw = BitmapFactory.decodeFile(src.path, BitmapFactory.Options().apply { inSampleSize = sample }) ?: return null

        val exif = ExifInterface(src.path)
        val m = Matrix()
        when (exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
            ExifInterface.ORIENTATION_ROTATE_90 -> m.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> m.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> m.postRotate(270f)
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> m.postScale(-1f, 1f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> m.postScale(1f, -1f)
        }
        if (mirror) m.postScale(-1f, 1f) // ảnh tự sướng: lật như xem trước
        val bmp = if (m.isIdentity) raw.copy(Bitmap.Config.ARGB_8888, true)
        else Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, m, true).let {
            if (it.isMutable) it else it.copy(Bitmap.Config.ARGB_8888, true)
        }
        if (bmp !== raw) raw.recycle()

        Stamp.draw(bmp, info, s, logo)

        val name = "DuMark_" + SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date(info.time)) + ".jpg"
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, name)
            put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
            put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/DuMark")
            put(MediaStore.Images.Media.DATE_TAKEN, info.time)
            put(MediaStore.Images.Media.IS_PENDING, 1)
        }
        val cr = ctx.contentResolver
        val uri = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return null
        try {
            cr.openOutputStream(uri)!!.use { bmp.compress(Bitmap.CompressFormat.JPEG, 92, it) }
            // ghi toạ độ và giờ chụp vào EXIF để thư viện ảnh khác đọc được
            cr.openFileDescriptor(uri, "rw")?.use { pfd ->
                val e = ExifInterface(pfd.fileDescriptor)
                e.setAttribute(ExifInterface.TAG_DATETIME_ORIGINAL, SimpleDateFormat("yyyy:MM:dd HH:mm:ss", Locale.US).format(Date(info.time)))
                if (info.lat != null && info.lng != null) e.setLatLong(info.lat, info.lng)
                e.saveAttributes()
            }
            values.clear(); values.put(MediaStore.Images.Media.IS_PENDING, 0)
            cr.update(uri, values, null, null)
        } catch (t: Throwable) {
            cr.delete(uri, null, null)
            return null
        } finally {
            bmp.recycle()
        }
        return uri
    }
}
