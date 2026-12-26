package com.duhacnc.duphone

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri

/** Đọc vị trí + ảnh nhà khách từ Du Call / Du Phone (nếu đã cài) qua PlaceProvider. */
object PlaceClient {
    private val AUTHORITIES = listOf("com.duhacnc.ducall.places", "com.duhacnc.duphone.places")

    class Found(val authority: String, val place: Place)

    fun get(ctx: Context, number: String): Found? {
        val k = number.filter { it.isDigit() }.let { if (it.length > 9) it.takeLast(9) else it }
        if (k.length < 6) return null
        for (a in AUTHORITIES) {
            try {
                ctx.contentResolver.query(Uri.parse("content://$a/place/$k"), null, null, null, null)?.use { c ->
                    if (c.moveToFirst()) {
                        val lat = c.getString(0).toDoubleOrNull()
                        val lng = c.getString(1).toDoubleOrNull()
                        val note = c.getString(2) ?: ""
                        val photos = (c.getString(3) ?: "").split("|").filter { it.isNotBlank() }
                        val p = Place(lat, lng, note, photos)
                        if (!p.isEmpty) return Found(a, p)
                    }
                }
            } catch (_: Exception) { }
        }
        return null
    }

    fun photo(ctx: Context, authority: String, name: String): Bitmap? =
        try {
            ctx.contentResolver.openInputStream(Uri.parse("content://$authority/photo/$name"))?.use { BitmapFactory.decodeStream(it) }
        } catch (_: Exception) { null }
}
