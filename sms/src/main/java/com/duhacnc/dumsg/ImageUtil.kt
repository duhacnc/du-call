package com.duhacnc.dumsg

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.util.LruCache
import java.io.ByteArrayOutputStream

object ImageUtil {

    private val cache = object : LruCache<String, Bitmap>(24 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap): Int = value.byteCount
    }

    private fun readOrientation(context: Context, uri: Uri): Int = try {
        context.contentResolver.openInputStream(uri)?.use {
            ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        } ?: ExifInterface.ORIENTATION_NORMAL
    } catch (_: Exception) {
        ExifInterface.ORIENTATION_NORMAL
    }

    private fun rotate(bmp: Bitmap, orientation: Int): Bitmap {
        val m = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> m.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> m.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> m.postRotate(270f)
            else -> return bmp
        }
        return Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
    }

    /** Đọc ảnh, thu nhỏ để cạnh dài tối đa [maxDim] px. */
    fun decode(context: Context, uri: Uri, maxDim: Int, fixRotation: Boolean): Bitmap? {
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
            var sample = 1
            while (bounds.outWidth / sample > maxDim * 2 || bounds.outHeight / sample > maxDim * 2) sample *= 2
            val opts = BitmapFactory.Options().apply { inSampleSize = sample }
            var bmp = context.contentResolver.openInputStream(uri)?.use {
                BitmapFactory.decodeStream(it, null, opts)
            } ?: return null
            val longest = maxOf(bmp.width, bmp.height)
            if (longest > maxDim) {
                val f = maxDim.toFloat() / longest
                bmp = Bitmap.createScaledBitmap(bmp, (bmp.width * f).toInt().coerceAtLeast(1), (bmp.height * f).toInt().coerceAtLeast(1), true)
            }
            if (fixRotation) bmp = rotate(bmp, readOrientation(context, uri))
            bmp
        } catch (_: Throwable) {
            null
        }
    }

    /** Nén ảnh thành JPEG không quá [maxBytes] byte. */
    fun compress(context: Context, uri: Uri, maxBytes: Int): ByteArray? {
        var dim = 1280
        while (dim >= 320) {
            val bmp = decode(context, uri, dim, true) ?: return null
            var q = 85
            while (q >= 40) {
                val out = ByteArrayOutputStream()
                bmp.compress(Bitmap.CompressFormat.JPEG, q, out)
                if (out.size() <= maxBytes) return out.toByteArray()
                q -= 15
            }
            dim = (dim * 0.75).toInt()
        }
        return null
    }

    /** Ảnh hiển thị trong khung chat (có bộ nhớ đệm). */
    fun load(context: Context, uri: Uri, maxDim: Int): Bitmap? {
        val key = "$uri@$maxDim"
        cache.get(key)?.let { return it }
        val bmp = decode(context, uri, maxDim, false) ?: return null
        cache.put(key, bmp)
        return bmp
    }
}
