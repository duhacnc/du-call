package com.duhacnc.duphone

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.media.ExifInterface
import org.json.JSONObject
import java.io.File

/** Vị trí + ảnh nhà của một số điện thoại (khách giao hàng). Khóa theo 9 số cuối để 0912… và +84912… là một. */
data class Place(val lat: Double?, val lng: Double?, val note: String, val photos: List<String>) {
    val hasLocation get() = lat != null && lng != null
    val isEmpty get() = !hasLocation && note.isBlank() && photos.isEmpty()
}

object PlaceStore {
    fun key(number: String): String {
        val d = number.filter { it.isDigit() }
        return if (d.length > 9) d.takeLast(9) else d
    }

    private fun dir(ctx: Context) = File(ctx.filesDir, "places").also { it.mkdirs() }
    private fun json(ctx: Context, k: String) = File(dir(ctx), "$k.json")

    fun get(ctx: Context, number: String): Place? {
        val k = key(number)
        if (k.length < 6) return null
        return try {
            val f = json(ctx, k)
            if (!f.exists()) return null
            val o = JSONObject(f.readText())
            val photos = mutableListOf<String>()
            val arr = o.optJSONArray("photos")
            if (arr != null) for (i in 0 until arr.length()) {
                val n = arr.getString(i)
                if (File(dir(ctx), n).exists()) photos.add(n)
            }
            Place(
                if (o.has("lat")) o.getDouble("lat") else null,
                if (o.has("lng")) o.getDouble("lng") else null,
                o.optString("note", ""),
                photos
            ).takeIf { !it.isEmpty }
        } catch (_: Exception) { null }
    }

    fun has(ctx: Context, number: String) = get(ctx, number) != null

    fun save(ctx: Context, number: String, p: Place) {
        val k = key(number)
        if (k.length < 6) return
        if (p.isEmpty) { delete(ctx, number); return }
        val o = JSONObject()
        if (p.lat != null && p.lng != null) { o.put("lat", p.lat); o.put("lng", p.lng) }
        o.put("note", p.note)
        o.put("photos", org.json.JSONArray(p.photos))
        json(ctx, k).writeText(o.toString())
    }

    fun delete(ctx: Context, number: String) {
        val k = key(number)
        dir(ctx).listFiles()?.filter { it.name == "$k.json" || it.name.startsWith(k + "_") }?.forEach { it.delete() }
    }

    fun deleteFile(ctx: Context, name: String) {
        if (!name.contains("/") && !name.contains("..")) File(dir(ctx), name).delete()
    }

    /** Nén ảnh (tối đa 1280px, JPEG 80%) rồi lưu; trả về tên file, null nếu lỗi. */
    fun addPhoto(ctx: Context, number: String, src: Uri, cur: Place?): String? {
        val k = key(number)
        if (k.length < 6) return null
        return try {
            val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            ctx.contentResolver.openInputStream(src)?.use { BitmapFactory.decodeStream(it, null, opts) }
            var sample = 1
            while (opts.outWidth / sample > 2000 || opts.outHeight / sample > 2000) sample *= 2
            var bmp = ctx.contentResolver.openInputStream(src)?.use {
                BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
            } ?: return null
            val rot = try {
                ctx.contentResolver.openInputStream(src)?.use {
                    when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) {
                        ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                        ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                        ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                        else -> 0f
                    }
                } ?: 0f
            } catch (_: Exception) { 0f }
            val scale = 1280f / maxOf(bmp.width, bmp.height)
            val m = Matrix().apply {
                if (scale < 1f) postScale(scale, scale)
                if (rot != 0f) postRotate(rot)
            }
            if (!m.isIdentity) bmp = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
            val name = "${k}_${System.currentTimeMillis()}.jpg"
            File(dir(ctx), name).outputStream().use { bmp.compress(Bitmap.CompressFormat.JPEG, 80, it) }
            name
        } catch (_: Exception) { null }
    }

    fun loadPhoto(ctx: Context, name: String): Bitmap? =
        try {
            val f = File(dir(ctx), name)
            val o = BitmapFactory.Options().apply { inSampleSize = 1 }
            BitmapFactory.decodeFile(f.path, o)
        } catch (_: Exception) { null }
}
