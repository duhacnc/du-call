package com.duhacnc.duphone

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import java.io.File

/**
 * Cho các app Du khác (cùng khóa ký) đọc vị trí + ảnh nhà khách.
 *   content://<authority>/place/<số>        -> lat, lng, note, photos (tên file, cách nhau bằng |)
 *   content://<authority>/photo/<tên file>  -> nội dung ảnh
 * Chỉ đọc; quyền chữ ký nên app ngoài không truy cập được.
 */
class PlaceProvider : ContentProvider() {
    override fun onCreate() = true

    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? {
        val ctx = context ?: return null
        val seg = uri.pathSegments
        if (seg.size < 2 || seg[0] != "place") return null
        val c = MatrixCursor(arrayOf("lat", "lng", "note", "photos"))
        val p = PlaceStore.get(ctx, seg[1]) ?: return c
        c.addRow(arrayOf(p.lat?.toString() ?: "", p.lng?.toString() ?: "", p.note, p.photos.joinToString("|")))
        return c
    }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor? {
        val ctx = context ?: return null
        val seg = uri.pathSegments
        if (seg.size < 2 || seg[0] != "photo") throw java.io.FileNotFoundException()
        val name = seg[1]
        if (name.contains("/") || name.contains("..")) throw java.io.FileNotFoundException()
        val f = File(File(ctx.filesDir, "places"), name)
        if (!f.exists()) throw java.io.FileNotFoundException()
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun getType(uri: Uri): String? = null
    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?) = 0
    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?) = 0
}
