package com.duhacnc.dumark

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import java.io.File

/** Logo của người dùng, lưu trong bộ nhớ riêng của app. */
object Logo {
    private var cache: Bitmap? = null
    private var loaded = false
    private fun file(ctx: Context) = File(ctx.filesDir, "logo.png")

    fun get(ctx: Context): Bitmap? {
        if (!loaded) {
            cache = try { BitmapFactory.decodeFile(file(ctx).path) } catch (_: Exception) { null }
            loaded = true
        }
        return cache
    }

    fun set(ctx: Context, uri: Uri): Boolean = try {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        ctx.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 1200) sample *= 2
        val bmp = ctx.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        }
        if (bmp == null) false else {
            file(ctx).outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
            cache = bmp; loaded = true; true
        }
    } catch (_: Exception) { false }

    fun clear(ctx: Context) { file(ctx).delete(); cache = null; loaded = true }
}
