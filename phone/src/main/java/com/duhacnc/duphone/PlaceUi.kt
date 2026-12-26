package com.duhacnc.duphone

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color as AColor
import android.graphics.Paint
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.tan

/** Ảnh bản đồ OpenStreetMap quanh một điểm (ghép 3x3 ô, có ghim đỏ). Lưu cache nên lần sau không cần mạng. */
object MapTile {
    private const val Z = 17

    fun load(ctx: Context, lat: Double, lng: Double): Bitmap? {
        return try {
            val cacheDir = File(ctx.cacheDir, "maptiles").also { it.mkdirs() }
            val out = File(cacheDir, "pin_${"%.5f".format(lat)}_${"%.5f".format(lng)}.png")
            if (out.exists()) BitmapFactory.decodeFile(out.path)?.let { return it }
            val n = 1 shl Z
            val xf = (lng + 180.0) / 360.0 * n
            val latRad = Math.toRadians(lat)
            val yf = (1.0 - ln(tan(latRad) + 1.0 / cos(latRad)) / PI) / 2.0 * n
            val tx = floor(xf).toInt()
            val ty = floor(yf).toInt()
            val big = Bitmap.createBitmap(768, 768, Bitmap.Config.ARGB_8888)
            val cv = Canvas(big)
            cv.drawColor(AColor.rgb(235, 235, 235))
            var centerOk = false
            for (dx in -1..1) for (dy in -1..1) {
                val b = tile(cacheDir, tx + dx, ty + dy) ?: continue
                cv.drawBitmap(b, ((dx + 1) * 256).toFloat(), ((dy + 1) * 256).toFloat(), null)
                if (dx == 0 && dy == 0) centerOk = true
            }
            if (!centerOk) return null
            val cx = ((xf - (tx - 1)) * 256).toFloat()
            val cy = ((yf - (ty - 1)) * 256).toFloat()
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            p.color = AColor.WHITE
            cv.drawCircle(cx, cy, 17f, p)
            p.color = AColor.rgb(229, 72, 77)
            cv.drawCircle(cx, cy, 12f, p)
            p.color = AColor.WHITE
            cv.drawCircle(cx, cy, 4f, p)
            val w = 640
            val h = 380
            val left = (cx - w / 2).toInt().coerceIn(0, 768 - w)
            val top = (cy - h / 2).toInt().coerceIn(0, 768 - h)
            val crop = Bitmap.createBitmap(big, left, top, w, h)
            out.outputStream().use { crop.compress(Bitmap.CompressFormat.PNG, 100, it) }
            crop
        } catch (_: Exception) { null }
    }

    private fun tile(dir: File, x: Int, y: Int): Bitmap? {
        val f = File(dir, "t_${Z}_${x}_$y.png")
        if (f.exists()) BitmapFactory.decodeFile(f.path)?.let { return it }
        return try {
            val c = URL("https://tile.openstreetmap.org/$Z/$x/$y.png").openConnection() as HttpURLConnection
            c.connectTimeout = 6000
            c.readTimeout = 8000
            c.setRequestProperty("User-Agent", "DuCall/1.0 (Android; duhacnc)")
            if (c.responseCode != 200) return null
            val bytes = c.inputStream.use { it.readBytes() }
            f.writeBytes(bytes)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        } catch (_: Exception) { null }
    }
}

fun openPlaceOnMap(ctx: Context, lat: Double, lng: Double, navigate: Boolean) {
    val intents = mutableListOf<Intent>()
    if (navigate) intents += Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=$lat,$lng"))
    intents += Intent(Intent.ACTION_VIEW, Uri.parse("geo:$lat,$lng?q=$lat,$lng(Nhà khách)"))
    intents += Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/search/?api=1&query=$lat,$lng"))
    for (i in intents) {
        try {
            ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            return
        } catch (_: Exception) { }
    }
}

/** Ghi chú địa chỉ + bản đồ + ảnh nhà. Dùng ở màn hình cuộc gọi, hộp thoại, đầu cuộc trò chuyện. */
@Composable
fun PlacePanel(place: Place, loadPhoto: (String) -> Bitmap?, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    var map by remember(place.lat, place.lng) { mutableStateOf<Bitmap?>(null) }
    var mapFailed by remember(place.lat, place.lng) { mutableStateOf(false) }
    LaunchedEffect(place.lat, place.lng) {
        if (place.lat != null && place.lng != null) {
            val b = withContext(Dispatchers.IO) { MapTile.load(ctx, place.lat, place.lng) }
            map = b
            mapFailed = b == null
        }
    }
    var photos by remember(place.photos) { mutableStateOf<List<Bitmap>>(emptyList()) }
    LaunchedEffect(place.photos) {
        photos = withContext(Dispatchers.IO) { place.photos.mapNotNull { loadPhoto(it) } }
    }
    var big by remember { mutableStateOf<Bitmap?>(null) }
    val green = Color(0xFF12B76A)
    Column(modifier) {
        if (place.note.isNotBlank()) {
            Text(place.note, fontSize = 16.sp, fontWeight = FontWeight.Medium, color = Color(0xFF1B1D22))
            Spacer(Modifier.height(8.dp))
        }
        val lat = place.lat
        val lng = place.lng
        if (lat != null && lng != null) {
            val m = map
            if (m != null) {
                Image(
                    bitmap = m.asImageBitmap(),
                    contentDescription = "Bản đồ",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxWidth().height(170.dp).clip(RoundedCornerShape(14.dp))
                        .clickable { openPlaceOnMap(ctx, lat, lng, false) }
                )
            } else {
                Text(
                    if (mapFailed) "Chưa tải được bản đồ (cần mạng lần đầu). Tọa độ: %.5f, %.5f".format(lat, lng) else "Đang tải bản đồ…",
                    fontSize = 13.sp, color = Color(0xFF6B7280)
                )
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = { openPlaceOnMap(ctx, lat, lng, true) },
                    colors = ButtonDefaults.buttonColors(containerColor = green),
                    modifier = Modifier.weight(1f)
                ) { Text("Chỉ đường") }
                OutlinedButton(onClick = { openPlaceOnMap(ctx, lat, lng, false) }, modifier = Modifier.weight(1f)) { Text("Mở bản đồ") }
            }
        }
        if (photos.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                photos.forEach { b ->
                    Image(
                        bitmap = b.asImageBitmap(),
                        contentDescription = "Ảnh nhà",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.weight(1f).height(140.dp).clip(RoundedCornerShape(12.dp)).clickable { big = b }
                    )
                }
                if (photos.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
    big?.let { b ->
        Dialog(onDismissRequest = { big = null }) {
            Image(
                bitmap = b.asImageBitmap(),
                contentDescription = "Ảnh nhà",
                contentScale = ContentScale.Fit,
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable { big = null }
            )
        }
    }
}
