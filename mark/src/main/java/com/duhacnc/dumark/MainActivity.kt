package com.duhacnc.dumark

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.util.Size
import android.view.OrientationEventListener
import android.view.Surface
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.Image
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

private val Blue = Color(0xFF1565C0)

class MainActivity : ComponentActivity() {
    private lateinit var where: Where

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        where = Where(this)
        val settings = Settings(this)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Blue)) {
                Surface(Modifier.fillMaxSize()) { Root(settings, where) }
            }
        }
    }

    override fun onStart() { super.onStart(); if (hasLoc(this)) where.start() }
    override fun onStop() { super.onStop(); where.stop() }
}

private fun hasLoc(c: Context) =
    ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
        ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
private fun hasCam(c: Context) =
    ContextCompat.checkSelfPermission(c, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

@Composable
private fun Root(s: Settings, where: Where) {
    val ctx = LocalContext.current
    var tab by remember { mutableIntStateOf(0) }
    var camOk by remember { mutableStateOf(hasCam(ctx)) }
    var locOk by remember { mutableStateOf(hasLoc(ctx)) }
    var galleryVersion by remember { mutableIntStateOf(0) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        camOk = hasCam(ctx); locOk = hasLoc(ctx)
        if (locOk) where.start()
    }
    LaunchedEffect(Unit) {
        if (!camOk || !locOk) ask.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
    }

    Scaffold(
        bottomBar = {
            NavigationBar(containerColor = Color.White) {
                listOf("Chụp" to Icons.Filled.CameraAlt, "Ảnh" to Icons.Filled.PhotoLibrary, "Cài đặt" to Icons.Filled.Settings)
                    .forEachIndexed { i, (t, ic) ->
                        NavigationBarItem(selected = tab == i, onClick = { tab = i }, icon = { Icon(ic, t) }, label = { Text(t) })
                    }
            }
        }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when (tab) {
                0 -> if (camOk) CameraScreen(s, where, locOk, onSaved = { galleryVersion++ }, openGallery = { tab = 1 })
                else NeedPermission("Cần quyền máy ảnh để chụp ảnh.") {
                    ask.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                }
                1 -> GalleryScreen(galleryVersion)
                else -> SettingsScreen(s)
            }
        }
    }
}

@Composable
private fun NeedPermission(msg: String, onAsk: () -> Unit) {
    val ctx = LocalContext.current
    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(msg, fontSize = 16.sp)
        Spacer(Modifier.height(12.dp))
        Button(onClick = onAsk) { Text("Cấp quyền") }
        TextButton(onClick = {
            ctx.startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}")))
        }) { Text("Mở cài đặt ứng dụng") }
    }
}

@Composable
private fun CameraScreen(s: Settings, where: Where, locOk: Boolean, onSaved: () -> Unit, openGallery: () -> Unit) {
    val ctx = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val scope = rememberCoroutineScope()
    val loc by where.loc.collectAsState()
    var address by remember { mutableStateOf<String?>(null) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var front by remember { mutableStateOf(false) }
    var flash by remember { mutableIntStateOf(ImageCapture.FLASH_MODE_OFF) }
    var busy by remember { mutableStateOf(false) }
    var camera by remember { mutableStateOf<Camera?>(null) }
    var zoom by remember { mutableFloatStateOf(1f) }
    var last by remember { mutableStateOf<Uri?>(null) }
    val preview = remember { PreviewView(ctx).apply { scaleType = PreviewView.ScaleType.FIT_CENTER } }
    val capture = remember { ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY).build() }

    LaunchedEffect(Unit) { while (true) { now = System.currentTimeMillis(); delay(1000) } }
    LaunchedEffect(loc) { loc?.let { address = where.address(it) ?: address } }
    LaunchedEffect(flash) { capture.flashMode = flash }

    // giữ ảnh đúng chiều khi xoay máy
    DisposableEffect(Unit) {
        val l = object : OrientationEventListener(ctx) {
            override fun onOrientationChanged(o: Int) {
                if (o == ORIENTATION_UNKNOWN) return
                capture.targetRotation = when (o) {
                    in 45..134 -> Surface.ROTATION_270
                    in 135..224 -> Surface.ROTATION_180
                    in 225..314 -> Surface.ROTATION_90
                    else -> Surface.ROTATION_0
                }
            }
        }
        l.enable(); onDispose { l.disable() }
    }

    LaunchedEffect(front) {
        val provider = ProcessCameraProvider.getInstance(ctx).get()
        val pv = Preview.Builder().build().also { it.setSurfaceProvider(preview.surfaceProvider) }
        provider.unbindAll()
        camera = try {
            provider.bindToLifecycle(owner, if (front) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA, pv, capture)
        } catch (e: Exception) { null }
        zoom = 1f
    }

    fun shoot() {
        if (busy) return
        busy = true
        val t = System.currentTimeMillis()
        val l = loc
        val info = StampInfo(t, l?.latitude, l?.longitude, l?.takeIf { it.hasAccuracy() }?.accuracy, address, s.note)
        val tmp = File(ctx.cacheDir, "shot_$t.jpg")
        capture.takePicture(ImageCapture.OutputFileOptions.Builder(tmp).build(), ContextCompat.getMainExecutor(ctx),
            object : ImageCapture.OnImageSavedCallback {
                override fun onImageSaved(r: ImageCapture.OutputFileResults) {
                    scope.launch {
                        val uri = withContext(Dispatchers.Default) {
                            try { Capture.process(ctx, tmp, info, s, mirror = false) } catch (e: Throwable) { null } finally { tmp.delete() }
                        }
                        busy = false
                        if (uri != null) { last = uri; onSaved(); Toast.makeText(ctx, "Đã lưu ảnh", Toast.LENGTH_SHORT).show() }
                        else Toast.makeText(ctx, "Không lưu được ảnh", Toast.LENGTH_LONG).show()
                    }
                }
                override fun onError(e: ImageCaptureException) {
                    busy = false; tmp.delete()
                    Toast.makeText(ctx, "Lỗi chụp: ${e.message}", Toast.LENGTH_LONG).show()
                }
            })
    }

    Column(Modifier.fillMaxSize().background(Color.Black)) {
        Box(Modifier.weight(1f).fillMaxWidth().pointerInput(Unit) {
            detectTransformGestures { _, _, z, _ ->
                camera?.let { c ->
                    val st = c.cameraInfo.zoomState.value
                    zoom = (zoom * z).coerceIn(st?.minZoomRatio ?: 1f, st?.maxZoomRatio ?: 1f)
                    c.cameraControl.setZoomRatio(zoom)
                }
            }
        }) {
            AndroidView(factory = { preview }, modifier = Modifier.fillMaxSize())
            // xem trước nội dung sẽ in lên ảnh
            Column(
                Modifier.align(if (s.right) Alignment.BottomEnd else Alignment.BottomStart).padding(12.dp).fillMaxWidth(0.9f),
                horizontalAlignment = if (s.right) Alignment.End else Alignment.Start
            ) {
                if (s.showNote && s.note.isNotBlank()) Text(s.note, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                if (s.showAddress) Text(address ?: if (!locOk) "Chưa cấp quyền vị trí" else if (!where.gpsOn()) "Hãy bật định vị (GPS)" else "Đang xác định địa chỉ…", color = Color.White, fontSize = 13.sp, maxLines = 3)
                if (s.showCoords) Text(Stamp.coords(StampInfo(now, loc?.latitude, loc?.longitude, loc?.takeIf { it.hasAccuracy() }?.accuracy, null, "")) ?: "Đang lấy toạ độ…", color = Color.White, fontSize = 13.sp)
                Row(verticalAlignment = Alignment.Bottom) {
                    if (s.showTime) Text(Stamp.clock(now, s.h24), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 34.sp)
                    if (s.showDate) Column(Modifier.padding(start = 8.dp, bottom = 4.dp)) {
                        Text(Stamp.date(now), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Text(Stamp.weekday(now), color = Color.White, fontSize = 12.sp)
                    }
                }
            }
            Row(Modifier.align(Alignment.TopEnd).padding(8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RoundBtn(when (flash) { ImageCapture.FLASH_MODE_ON -> Icons.Filled.FlashOn; ImageCapture.FLASH_MODE_AUTO -> Icons.Filled.FlashAuto; else -> Icons.Filled.FlashOff }, "Đèn flash") {
                    flash = when (flash) { ImageCapture.FLASH_MODE_OFF -> ImageCapture.FLASH_MODE_AUTO; ImageCapture.FLASH_MODE_AUTO -> ImageCapture.FLASH_MODE_ON; else -> ImageCapture.FLASH_MODE_OFF }
                }
                RoundBtn(Icons.Filled.FlipCameraAndroid, "Đổi camera") { front = !front }
            }
        }
        Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(52.dp).clip(CircleShape).background(Color(0xFF333333)).clickable { openGallery() }, contentAlignment = Alignment.Center) {
                Icon(Icons.Filled.PhotoLibrary, "Ảnh đã chụp", tint = Color.White)
            }
            Box(Modifier.size(78.dp).clip(CircleShape).border(4.dp, Color.White, CircleShape).padding(7.dp).clip(CircleShape)
                .background(if (busy) Color.Gray else Color.White).clickable(enabled = !busy) { shoot() })
            Spacer(Modifier.size(52.dp))
        }
    }
}

@Composable
private fun RoundBtn(icon: androidx.compose.ui.graphics.vector.ImageVector, desc: String, onClick: () -> Unit) {
    Box(Modifier.size(44.dp).clip(CircleShape).background(Color(0x66000000)).clickable { onClick() }, contentAlignment = Alignment.Center) {
        Icon(icon, desc, tint = Color.White)
    }
}

private data class Pic(val uri: Uri, val name: String)

private fun listPics(ctx: Context): List<Pic> {
    val out = mutableListOf<Pic>()
    val proj = arrayOf(MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME)
    ctx.contentResolver.query(
        MediaStore.Images.Media.EXTERNAL_CONTENT_URI, proj,
        "${MediaStore.Images.Media.RELATIVE_PATH} LIKE ?", arrayOf("Pictures/DuMark%"),
        "${MediaStore.Images.Media.DATE_ADDED} DESC"
    )?.use { c ->
        while (c.moveToNext()) {
            val id = c.getLong(0)
            out += Pic(ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id), c.getString(1) ?: "")
        }
    }
    return out
}

@Composable
private fun GalleryScreen(version: Int) {
    val ctx = LocalContext.current
    var pics by remember { mutableStateOf<List<Pic>>(emptyList()) }
    var bump by remember { mutableIntStateOf(0) }
    var sel by remember { mutableStateOf<Pic?>(null) }
    LaunchedEffect(version, bump) { pics = withContext(Dispatchers.IO) { listPics(ctx) } }

    if (pics.isEmpty()) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text("Chưa có ảnh nào. Ảnh chụp lưu trong thư mục Ảnh/DuMark.", Modifier.padding(24.dp)) }
    } else LazyVerticalGrid(GridCells.Fixed(3), Modifier.fillMaxSize(), contentPadding = PaddingValues(2.dp),
        horizontalArrangement = Arrangement.spacedBy(2.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        items(pics, key = { it.uri.toString() }) { p ->
            val thumb by produceState<Bitmap?>(null, p.uri) {
                value = withContext(Dispatchers.IO) { try { ctx.contentResolver.loadThumbnail(p.uri, Size(320, 320), null) } catch (e: Exception) { null } }
            }
            Box(Modifier.aspectRatio(1f).background(Color(0xFFEEEEEE)).clickable { sel = p }) {
                thumb?.let { Image(it.asImageBitmap(), p.name, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
            }
        }
    }

    sel?.let { p ->
        AlertDialog(
            onDismissRequest = { sel = null },
            title = { Text(p.name, fontSize = 15.sp) },
            text = { Text("Mở xem, chia sẻ hoặc xóa ảnh này.") },
            confirmButton = {
                Row {
                    TextButton(onClick = {
                        ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(p.uri, "image/jpeg").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                        sel = null
                    }) { Text("Mở") }
                    TextButton(onClick = {
                        ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("image/jpeg")
                            .putExtra(Intent.EXTRA_STREAM, p.uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Chia sẻ ảnh"))
                        sel = null
                    }) { Text("Chia sẻ") }
                }
            },
            dismissButton = {
                TextButton(onClick = {
                    try { ctx.contentResolver.delete(p.uri, null, null); bump++ }
                    catch (e: Exception) { Toast.makeText(ctx, "Không xóa được ảnh này", Toast.LENGTH_SHORT).show() }
                    sel = null
                }) { Text("Xóa", color = Color(0xFFD32F2F)) }
            }
        )
    }
}

@Composable
private fun SettingsScreen(s: Settings) {
    @Composable fun Sw(label: String, v: Boolean, on: (Boolean) -> Unit) =
        Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(label, Modifier.weight(1f), fontSize = 16.sp); Switch(v, on)
        }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        Text("Nội dung in lên ảnh", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Sw("Giờ", s.showTime, s::time)
        Sw("Ngày và thứ", s.showDate, s::date)
        Sw("Địa chỉ", s.showAddress, s::address)
        Sw("Toạ độ GPS", s.showCoords, s::coords)
        Sw("Ghi chú", s.showNote, s::showNote)
        OutlinedTextField(s.note, s::note, Modifier.fillMaxWidth(), label = { Text("Ghi chú (tên công trình, khách hàng…)") }, maxLines = 3)
        Spacer(Modifier.height(16.dp))
        Text("Hiển thị", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Sw("Giờ 24 tiếng", s.h24, s::h24)
        Sw("Căn lề phải", s.right, s::right)
        Text("Cỡ chữ: ${(s.scale * 100).toInt()}%", Modifier.padding(top = 8.dp))
        Slider(s.scale, s::scale, valueRange = 0.7f..1.5f)
        Spacer(Modifier.height(12.dp))
        Text(
            "Giờ lấy từ đồng hồ máy, vị trí từ GPS. Địa chỉ tra bằng dịch vụ của máy hoặc OpenStreetMap, cần có mạng. Ảnh lưu trong Ảnh/DuMark, có kèm toạ độ trong thông tin ảnh (EXIF).",
            fontSize = 13.sp, color = Color(0xFF666666)
        )
    }
}
