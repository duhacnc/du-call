package com.duhacnc.duphone

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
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
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

private val NUM = "(-?\\d{1,3}\\.\\d+)"

/** Đọc tọa độ từ "10.77,106.69", link Google Maps (@lat,lng / q=lat,lng / !3d..!4d..). */
fun parseLatLng(text: String): Pair<Double, Double>? {
    val t = try { java.net.URLDecoder.decode(text, "UTF-8") } catch (_: Exception) { text }
    val pats = listOf(
        "!3d$NUM!4d$NUM", "@$NUM,$NUM", "[?&](?:q|ll|query|destination|daddr)=\\+?$NUM[, ]\\s*$NUM", "$NUM\\s*[,; ]\\s*$NUM"
    )
    for (p in pats) {
        val m = Regex(p).find(t) ?: continue
        val a = m.groupValues[1].toDoubleOrNull() ?: continue
        val b = m.groupValues[2].toDoubleOrNull() ?: continue
        if (a in -90.0..90.0 && b in -180.0..180.0) return a to b
    }
    return null
}

/** Có thể là link rút gọn (maps.app.goo.gl…): đi theo chuyển hướng để lấy tọa độ. Chạy ở luồng nền. */
fun resolveLatLng(input: String): Pair<Double, Double>? {
    parseLatLng(input)?.let { return it }
    var url = Regex("https?://\\S+").find(input)?.value ?: return null
    repeat(6) {
        try {
            val c = URL(url).openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 7000
            c.readTimeout = 7000
            c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) DuCall")
            val code = c.responseCode
            val loc = c.getHeaderField("Location")
            if (code in 300..399 && loc != null) {
                url = if (loc.startsWith("http")) loc else URL(URL(url), loc).toString()
                parseLatLng(url)?.let { return it }
            } else {
                return parseLatLng(c.inputStream.bufferedReader().readText().take(200000))
            }
        } catch (_: Exception) { return null }
    }
    return null
}

@SuppressLint("MissingPermission")
fun currentLocation(ctx: Context, cb: (Double, Double) -> Unit, fail: () -> Unit) {
    val lm = ctx.getSystemService(LocationManager::class.java)
    val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
        .filter { try { lm.isProviderEnabled(it) } catch (_: Exception) { false } }
    if (providers.isEmpty()) { fail(); return }
    var done = false
    fun finish(l: Location?) {
        if (done) return
        done = true
        if (l != null) cb(l.latitude, l.longitude) else fail()
    }
    Handler(Looper.getMainLooper()).postDelayed({ finish(null) }, 20000)
    providers.forEach { p ->
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                lm.getCurrentLocation(p, null, ctx.mainExecutor) { l -> if (l != null) finish(l) }
            } else {
                @Suppress("DEPRECATION")
                lm.requestSingleUpdate(p, { l -> finish(l) }, Looper.getMainLooper())
            }
        } catch (_: Exception) { }
    }
}

/** Thêm / sửa vị trí + ảnh nhà của một số điện thoại (tối đa 2 ảnh). */
@Composable
fun PlaceDialog(number: String, name: String, onDismiss: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val initial = remember { PlaceStore.get(ctx, number) }
    var lat by remember { mutableStateOf(initial?.lat) }
    var lng by remember { mutableStateOf(initial?.lng) }
    var note by remember { mutableStateOf(initial?.note ?: "") }
    var photos by remember { mutableStateOf(initial?.photos ?: emptyList()) }
    var link by remember { mutableStateOf("") }
    var status by remember { mutableStateOf("") }
    val green = Color(0xFF12B76A)

    fun addPhotoFrom(uri: Uri) {
        scope.launch {
            val n = withContext(Dispatchers.IO) { PlaceStore.addPhoto(ctx, number, uri, null) }
            if (n == null) { status = "Không đọc được ảnh"; return@launch }
            var list = photos + n
            while (list.size > 2) { PlaceStore.deleteFile(ctx, list.first()); list = list.drop(1) }
            photos = list
            PlaceStore.save(ctx, number, Place(lat, lng, note.trim(), photos))
            status = "Đã thêm ảnh"
        }
    }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri -> if (uri != null) addPhotoFrom(uri) }
    var camUri by remember { mutableStateOf<Uri?>(null) }
    val cam = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if (ok) camUri?.let { addPhotoFrom(it) } }

    fun fetchLoc() {
        status = "Đang lấy vị trí hiện tại… (đứng ngoài trời sẽ nhanh hơn)"
        currentLocation(ctx, { a, b -> lat = a; lng = b; status = "Đã lấy vị trí hiện tại" }, { status = "Không lấy được vị trí. Bật định vị (GPS) rồi thử lại" })
    }
    val locPerm = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        if (r.values.any { it }) fetchLoc() else status = "Chưa cấp quyền vị trí"
    }
    val thumbs by produceState(emptyList<Pair<String, android.graphics.Bitmap?>>(), photos) {
        value = withContext(Dispatchers.IO) { photos.map { it to PlaceStore.loadPhoto(ctx, it) } }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Column {
            Text("Nhà khách: vị trí & ảnh", fontWeight = FontWeight.Bold)
            Text(if (name.isNotBlank()) "$name · $number" else number, fontSize = 13.sp, color = Color(0xFF6B7280))
        } },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                OutlinedTextField(
                    value = note, onValueChange = { note = it },
                    label = { Text("Ghi chú nhà (số nhà, hẻm, đặc điểm…)") },
                    modifier = Modifier.fillMaxWidth(), minLines = 2, maxLines = 5
                )
                Spacer(Modifier.height(10.dp))
                Text("Vị trí", fontWeight = FontWeight.Bold)
                val la = lat; val lo = lng
                if (la != null && lo != null) {
                    PlacePanel(Place(la, lo, "", emptyList()), { null })
                } else Text("Chưa có vị trí", fontSize = 13.sp, color = Color(0xFF6B7280))
                Spacer(Modifier.height(6.dp))
                Button(
                    onClick = {
                        val ok = ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                            ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        if (ok) fetchLoc() else locPerm.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = green),
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Lấy vị trí hiện tại (đang đứng trước nhà)") }
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(
                    value = link, onValueChange = { link = it },
                    label = { Text("Hoặc dán link Google Maps / tọa độ") },
                    modifier = Modifier.fillMaxWidth(), maxLines = 3
                )
                TextButton(onClick = {
                    scope.launch {
                        status = "Đang đọc…"
                        val r = withContext(Dispatchers.IO) { resolveLatLng(link) }
                        if (r != null) { lat = r.first; lng = r.second; link = ""; status = "Đã lấy tọa độ từ link" }
                        else status = "Không đọc được tọa độ. Thử mở link trong Google Maps rồi chia sẻ lại, hoặc dán dạng 10.77123, 106.69123"
                    }
                }, enabled = link.isNotBlank()) { Text("Dùng link này") }
                if (lat != null) TextButton(onClick = { lat = null; lng = null }) { Text("Xóa vị trí", color = Color(0xFFE5484D)) }

                Spacer(Modifier.height(8.dp))
                Text("Ảnh nhà (tối đa 2)", fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
                    thumbs.forEach { (n, b) ->
                        Column(Modifier.weight(1f)) {
                            if (b != null) Image(b.asImageBitmap(), null, contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxWidth().height(110.dp).clip(RoundedCornerShape(10.dp)))
                            TextButton(onClick = {
                                PlaceStore.deleteFile(ctx, n)
                                photos = photos - n
                                PlaceStore.save(ctx, number, Place(lat, lng, note.trim(), photos))
                            }) { Text("Xóa ảnh", color = Color(0xFFE5484D), fontSize = 12.sp) }
                        }
                    }
                    if (thumbs.size == 1) Spacer(Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = {
                        val f = File(ctx.cacheDir, "cam/nha.jpg").also { it.parentFile?.mkdirs() }
                        val u = FileProvider.getUriForFile(ctx, ctx.packageName + ".update", f)
                        camUri = u
                        try { cam.launch(u) } catch (_: Exception) { status = "Không mở được camera" }
                    }, modifier = Modifier.weight(1f)) { Text("Chụp ảnh") }
                    OutlinedButton(onClick = { pick.launch("image/*") }, modifier = Modifier.weight(1f)) { Text("Chọn từ máy") }
                }
                if (status.isNotBlank()) {
                    Spacer(Modifier.height(8.dp))
                    Text(status, fontSize = 13.sp, color = Color(0xFF0B6B3A))
                }
            }
        },
        confirmButton = {
            Row {
                if (initial != null) TextButton(onClick = {
                    PlaceStore.delete(ctx, number); onDismiss()
                }) { Text("Xóa hết", color = Color(0xFFE5484D)) }
                TextButton(onClick = {
                    PlaceStore.save(ctx, number, Place(lat, lng, note.trim(), photos)); onDismiss()
                }) { Text("Lưu", fontWeight = FontWeight.Bold) }
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Đóng") } }
    )
}
