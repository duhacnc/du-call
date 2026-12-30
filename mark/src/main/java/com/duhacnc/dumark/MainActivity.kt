package com.duhacnc.dumark

import android.Manifest
import android.app.Activity
import android.content.ContentUris
import android.content.ContentValues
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
import androidx.camera.core.UseCaseGroup
import androidx.camera.video.FallbackStrategy
import androidx.camera.video.MediaStoreOutputOptions
import androidx.camera.video.Quality
import androidx.camera.video.QualitySelector
import androidx.camera.video.Recorder
import androidx.camera.video.Recording
import androidx.camera.video.VideoCapture
import androidx.camera.video.VideoRecordEvent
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
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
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

private fun hasAudio(c: Context) =
    ContextCompat.checkSelfPermission(c, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

@Composable
private fun Root(s: Settings, where: Where) {
    val ctx = LocalContext.current
    val view = LocalView.current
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
    val fullNow = tab == 0 && s.full && camOk
    // chế độ full: ẩn thanh trạng thái và thanh điều hướng của hệ thống
    DisposableEffect(fullNow) {
        val w = (view.context as? Activity)?.window
        if (w != null) {
            val c = WindowCompat.getInsetsController(w, view)
            if (fullNow) {
                c.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                c.hide(WindowInsetsCompat.Type.systemBars())
            } else c.show(WindowInsetsCompat.Type.systemBars())
        }
        onDispose { }
    }

    Scaffold(
        bottomBar = {
            if (!fullNow) NavigationBar(containerColor = Color.White) {
                listOf("Chụp" to Icons.Filled.CameraAlt, "Thư viện" to Icons.Filled.PhotoLibrary, "Cài đặt" to Icons.Filled.Settings)
                    .forEachIndexed { i, (t, ic) ->
                        NavigationBarItem(selected = tab == i, onClick = { tab = i }, icon = { Icon(ic, t) }, label = { Text(t) })
                    }
            }
        }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when (tab) {
                0 -> if (camOk) CameraScreen(s, where, locOk, onSaved = { galleryVersion++ }, openGallery = { tab = 1 }, openSettings = { tab = 2 })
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
private fun CameraScreen(
    s: Settings, where: Where, locOk: Boolean,
    onSaved: () -> Unit, openGallery: () -> Unit, openSettings: () -> Unit,
) {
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
    var mode by remember { mutableIntStateOf(0) } // 0 = ảnh, 1 = video
    var rec by remember { mutableStateOf<Recording?>(null) }
    var recSecs by remember { mutableIntStateOf(0) }
    var askedAudio by remember { mutableStateOf(false) }

    val preview = remember(s.full) {
        PreviewView(ctx).apply { scaleType = if (s.full) PreviewView.ScaleType.FILL_CENTER else PreviewView.ScaleType.FIT_CENTER }
    }
    val capture = remember { ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY).build() }
    val video = remember {
        VideoCapture.withOutput(
            Recorder.Builder().setQualitySelector(
                QualitySelector.from(Quality.HD, FallbackStrategy.lowerQualityOrHigherThan(Quality.SD))
            ).build()
        )
    }
    val stamper = remember { VideoStamper(s) { Logo.get(ctx) } }
    DisposableEffect(Unit) { onDispose { rec?.stop(); stamper.release() } }

    val recRef by rememberUpdatedState(rec)
    val camRef by rememberUpdatedState(camera)

    LaunchedEffect(Unit) { while (true) { now = System.currentTimeMillis(); delay(1000) } }
    LaunchedEffect(loc) { loc?.let { address = where.address(it) ?: address } }
    LaunchedEffect(flash) { capture.flashMode = flash }
    // cập nhật nội dung đóng dấu cho video mỗi giây
    LaunchedEffect(now, loc, address, s.note) {
        val l = loc
        stamper.info = StampInfo(now, l?.latitude, l?.longitude, l?.takeIf { it.hasAccuracy() }?.accuracy, address, s.note)
    }
    LaunchedEffect(rec != null) {
        recSecs = 0
        while (rec != null) { delay(1000); recSecs++ }
    }

    // giữ ảnh và video đúng chiều khi xoay máy
    DisposableEffect(Unit) {
        val l = object : OrientationEventListener(ctx) {
            override fun onOrientationChanged(o: Int) {
                if (o == ORIENTATION_UNKNOWN) return
                val r = when (o) {
                    in 45..134 -> Surface.ROTATION_270
                    in 135..224 -> Surface.ROTATION_180
                    in 225..314 -> Surface.ROTATION_90
                    else -> Surface.ROTATION_0
                }
                capture.targetRotation = r
                if (recRef == null) {
                    video.targetRotation = r
                    camRef?.let { stamper.rotation = it.cameraInfo.getSensorRotationDegrees(r) }
                }
            }
        }
        l.enable(); onDispose { l.disable() }
    }

    LaunchedEffect(front, mode, preview) {
        val provider = ProcessCameraProvider.getInstance(ctx).get()
        val pv = Preview.Builder().build().also { it.setSurfaceProvider(preview.surfaceProvider) }
        provider.unbindAll()
        camera = try {
            val g = UseCaseGroup.Builder().addUseCase(pv)
            if (mode == 0) {
                g.addUseCase(capture)
                if (s.full) {
                    // cắt ảnh đúng vùng đang thấy trên màn hình
                    var vp = preview.viewPort
                    var n = 0
                    while (vp == null && n < 20) { delay(100); vp = preview.viewPort; n++ }
                    vp?.let { g.setViewPort(it) }
                }
            } else {
                g.addUseCase(video)
                g.addEffect(stamper.effect)
            }
            val c = provider.bindToLifecycle(owner, if (front) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA, g.build())
            stamper.rotation = c.cameraInfo.getSensorRotationDegrees(video.targetRotation)
            c
        } catch (e: Exception) {
            Toast.makeText(ctx, "Không mở được camera: ${e.message}", Toast.LENGTH_LONG).show()
            null
        }
        zoom = 1f
    }

    fun shoot() {
        if (busy) return
        busy = true
        val t = System.currentTimeMillis()
        val l = loc
        val info = StampInfo(t, l?.latitude, l?.longitude, l?.takeIf { it.hasAccuracy() }?.accuracy, address, s.note)
        val tmp = File(ctx.cacheDir, "shot_$t.jpg")
        val logo = Logo.get(ctx)
        capture.takePicture(ImageCapture.OutputFileOptions.Builder(tmp).build(), ContextCompat.getMainExecutor(ctx),
            object : ImageCapture.OnImageSavedCallback {
                override fun onImageSaved(r: ImageCapture.OutputFileResults) {
                    scope.launch {
                        val uri = withContext(Dispatchers.Default) {
                            try { Capture.process(ctx, tmp, info, s, mirror = false, logo = logo) } catch (e: Throwable) { null } finally { tmp.delete() }
                        }
                        busy = false
                        if (uri != null) { onSaved(); Toast.makeText(ctx, "Đã lưu ảnh", Toast.LENGTH_SHORT).show() }
                        else Toast.makeText(ctx, "Không lưu được ảnh", Toast.LENGTH_LONG).show()
                    }
                }
                override fun onError(e: ImageCaptureException) {
                    busy = false; tmp.delete()
                    Toast.makeText(ctx, "Lỗi chụp: ${e.message}", Toast.LENGTH_LONG).show()
                }
            })
    }

    @android.annotation.SuppressLint("MissingPermission")
    fun startRec() {
        if (rec != null) return
        val name = "DuMark_" + SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        val cv = ContentValues().apply {
            put(MediaStore.Video.Media.DISPLAY_NAME, name)
            put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
            put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/DuMark")
        }
        val ob = MediaStoreOutputOptions.Builder(ctx.contentResolver, MediaStore.Video.Media.EXTERNAL_CONTENT_URI).setContentValues(cv)
        loc?.let { ob.setLocation(it) }
        try {
            var p = video.output.prepareRecording(ctx, ob.build())
            if (hasAudio(ctx)) p = p.withAudioEnabled()
            rec = p.start(ContextCompat.getMainExecutor(ctx)) { ev ->
                if (ev is VideoRecordEvent.Finalize) {
                    rec = null
                    if (ev.hasError()) Toast.makeText(ctx, "Lỗi quay video (mã ${ev.error})", Toast.LENGTH_LONG).show()
                    else { onSaved(); Toast.makeText(ctx, "Đã lưu video", Toast.LENGTH_SHORT).show() }
                }
            }
        } catch (e: Exception) {
            Toast.makeText(ctx, "Không quay được: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }
    val audioAsk = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { startRec() }

    fun onShutter() {
        if (mode == 0) { shoot(); return }
        val r = rec
        if (r != null) { r.stop(); return }
        if (!hasAudio(ctx) && !askedAudio) { askedAudio = true; audioAsk.launch(Manifest.permission.RECORD_AUDIO) } else startRec()
    }

    val gestures = Modifier.pointerInput(Unit) {
        detectTransformGestures { _, _, z, _ ->
            camera?.let { c ->
                val st = c.cameraInfo.zoomState.value
                zoom = (zoom * z).coerceIn(st?.minZoomRatio ?: 1f, st?.maxZoomRatio ?: 1f)
                c.cameraControl.setZoomRatio(zoom)
            }
        }
    }

    @Composable fun PreviewBox(mod: Modifier) {
        Box(mod.then(gestures)) {
            AndroidView(factory = { preview }, modifier = Modifier.fillMaxSize())
            val logo = remember(s.logoVersion) { Logo.get(ctx) }
            if (logo != null) {
                Image(
                    logo.asImageBitmap(), "Logo",
                    Modifier.align(if (s.logoRight) Alignment.TopEnd else Alignment.TopStart)
                        .padding(top = 64.dp, start = 12.dp, end = 12.dp)
                        .fillMaxWidth((0.22f * s.scale).coerceAtMost(0.5f)),
                    contentScale = ContentScale.Fit
                )
            }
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
            if (rec != null) {
                Row(Modifier.align(Alignment.TopCenter).padding(top = 14.dp).clip(CircleShape).background(Color(0x99000000)).padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(10.dp).clip(CircleShape).background(Color.Red))
                    Spacer(Modifier.width(6.dp))
                    Text(String.format(Locale.US, "%02d:%02d", recSecs / 60, recSecs % 60), color = Color.White, fontWeight = FontWeight.Bold)
                }
            }
            Row(Modifier.align(Alignment.TopEnd).padding(8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (mode == 0) RoundBtn(when (flash) { ImageCapture.FLASH_MODE_ON -> Icons.Filled.FlashOn; ImageCapture.FLASH_MODE_AUTO -> Icons.Filled.FlashAuto; else -> Icons.Filled.FlashOff }, "Đèn flash") {
                    flash = when (flash) { ImageCapture.FLASH_MODE_OFF -> ImageCapture.FLASH_MODE_AUTO; ImageCapture.FLASH_MODE_AUTO -> ImageCapture.FLASH_MODE_ON; else -> ImageCapture.FLASH_MODE_OFF }
                }
                if (rec == null) RoundBtn(Icons.Filled.FlipCameraAndroid, "Đổi camera") { front = !front }
            }
            Row(Modifier.align(Alignment.TopStart).padding(8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RoundBtn(if (s.full) Icons.Filled.FullscreenExit else Icons.Filled.Fullscreen, "Toàn màn hình") { if (rec == null) s.full(!s.full) }
                if (s.full) RoundBtn(Icons.Filled.Settings, "Cài đặt") { if (rec == null) openSettings() }
            }
        }
    }

    @Composable fun Controls(modifier: Modifier) {
        Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("ẢNH", "VIDEO").forEachIndexed { i, t ->
                    Text(t, color = if (mode == i) Color(0xFFFFC107) else Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp,
                        modifier = Modifier.clip(CircleShape).background(if (mode == i) Color(0x55000000) else Color.Transparent)
                            .clickable(enabled = rec == null) { mode = i }.padding(horizontal = 14.dp, vertical = 6.dp))
                }
            }
            Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(52.dp).clip(CircleShape).background(Color(0xFF333333)).clickable { if (rec == null) openGallery() }, contentAlignment = Alignment.Center) {
                    Icon(Icons.Filled.PhotoLibrary, "Thư viện", tint = Color.White)
                }
                val isRec = rec != null
                Box(Modifier.size(78.dp).clip(CircleShape).border(4.dp, Color.White, CircleShape).padding(7.dp).clip(CircleShape)
                    .background(if (busy) Color.Gray else if (mode == 1) Color(0xFFE53935) else Color.White)
                    .clickable(enabled = !busy) { onShutter() }, contentAlignment = Alignment.Center) {
                    if (isRec) Box(Modifier.size(26.dp).background(Color.White))
                }
                Spacer(Modifier.size(52.dp))
            }
        }
    }

    if (s.full) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            PreviewBox(Modifier.fillMaxSize())
            Controls(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Color(0x55000000)))
        }
    } else {
        Column(Modifier.fillMaxSize().background(Color.Black)) {
            PreviewBox(Modifier.weight(1f).fillMaxWidth())
            Controls(Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun RoundBtn(icon: androidx.compose.ui.graphics.vector.ImageVector, desc: String, onClick: () -> Unit) {
    Box(Modifier.size(44.dp).clip(CircleShape).background(Color(0x66000000)).clickable { onClick() }, contentAlignment = Alignment.Center) {
        Icon(icon, desc, tint = Color.White)
    }
}

private data class Pic(val uri: Uri, val name: String, val video: Boolean, val date: Long)

private fun listMedia(ctx: Context): List<Pic> {
    val out = mutableListOf<Pic>()
    fun q(base: Uri, idCol: String, nameCol: String, pathCol: String, dateCol: String, path: String, video: Boolean) {
        ctx.contentResolver.query(base, arrayOf(idCol, nameCol, dateCol), "$pathCol LIKE ?", arrayOf(path), "$dateCol DESC")?.use { c ->
            while (c.moveToNext()) out += Pic(ContentUris.withAppendedId(base, c.getLong(0)), c.getString(1) ?: "", video, c.getLong(2))
        }
    }
    q(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME,
        MediaStore.Images.Media.RELATIVE_PATH, MediaStore.Images.Media.DATE_ADDED, "Pictures/DuMark%", false)
    q(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, MediaStore.Video.Media._ID, MediaStore.Video.Media.DISPLAY_NAME,
        MediaStore.Video.Media.RELATIVE_PATH, MediaStore.Video.Media.DATE_ADDED, "Movies/DuMark%", true)
    return out.sortedByDescending { it.date }
}

@Composable
private fun GalleryScreen(version: Int) {
    val ctx = LocalContext.current
    var pics by remember { mutableStateOf<List<Pic>>(emptyList()) }
    var bump by remember { mutableIntStateOf(0) }
    var sel by remember { mutableStateOf<Pic?>(null) }
    LaunchedEffect(version, bump) { pics = withContext(Dispatchers.IO) { listMedia(ctx) } }

    if (pics.isEmpty()) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text("Chưa có ảnh hay video nào. Ảnh lưu trong Ảnh/DuMark, video trong Phim/DuMark.", Modifier.padding(24.dp)) }
    } else LazyVerticalGrid(GridCells.Fixed(3), Modifier.fillMaxSize(), contentPadding = PaddingValues(2.dp),
        horizontalArrangement = Arrangement.spacedBy(2.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        items(pics, key = { it.uri.toString() }) { p ->
            val thumb by produceState<Bitmap?>(null, p.uri) {
                value = withContext(Dispatchers.IO) { try { ctx.contentResolver.loadThumbnail(p.uri, Size(320, 320), null) } catch (e: Exception) { null } }
            }
            Box(Modifier.aspectRatio(1f).background(Color(0xFFEEEEEE)).clickable { sel = p }) {
                thumb?.let { Image(it.asImageBitmap(), p.name, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
                if (p.video) Icon(Icons.Filled.PlayCircle, "Video", Modifier.align(Alignment.Center).size(36.dp), tint = Color.White)
            }
        }
    }

    sel?.let { p ->
        val mime = if (p.video) "video/mp4" else "image/jpeg"
        AlertDialog(
            onDismissRequest = { sel = null },
            title = { Text(p.name, fontSize = 15.sp) },
            text = { Text(if (p.video) "Mở xem, chia sẻ hoặc xóa video này." else "Mở xem, chia sẻ hoặc xóa ảnh này.") },
            confirmButton = {
                Row {
                    TextButton(onClick = {
                        ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(p.uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                        sel = null
                    }) { Text("Mở") }
                    TextButton(onClick = {
                        ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(mime)
                            .putExtra(Intent.EXTRA_STREAM, p.uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Chia sẻ"))
                        sel = null
                    }) { Text("Chia sẻ") }
                }
            },
            dismissButton = {
                TextButton(onClick = {
                    try { ctx.contentResolver.delete(p.uri, null, null); bump++ }
                    catch (e: Exception) { Toast.makeText(ctx, "Không xóa được tệp này", Toast.LENGTH_SHORT).show() }
                    sel = null
                }) { Text("Xóa", color = Color(0xFFD32F2F)) }
            }
        )
    }
}

@Composable
private fun SettingsScreen(s: Settings) {
    val ctx = LocalContext.current
    val pickLogo = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            if (Logo.set(ctx, uri)) s.logoChanged() else Toast.makeText(ctx, "Không đọc được ảnh logo", Toast.LENGTH_SHORT).show()
        }
    }
    @Composable fun Sw(label: String, v: Boolean, on: (Boolean) -> Unit) =
        Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(label, Modifier.weight(1f), fontSize = 16.sp); Switch(v, on)
        }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        Text("Nội dung in lên ảnh và video", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Sw("Giờ", s.showTime, s::time)
        Sw("Ngày và thứ", s.showDate, s::date)
        Sw("Địa chỉ", s.showAddress, s::address)
        Sw("Toạ độ GPS", s.showCoords, s::coords)
        Sw("Ghi chú", s.showNote, s::showNote)
        OutlinedTextField(s.note, s::note, Modifier.fillMaxWidth(), label = { Text("Ghi chú (tên công trình, khách hàng…)") }, maxLines = 3)
        Spacer(Modifier.height(16.dp))
        Text("Logo", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        val logo = remember(s.logoVersion) { Logo.get(ctx) }
        Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(72.dp).background(Color(0xFFDDDDDD)), contentAlignment = Alignment.Center) {
                if (logo != null) Image(logo.asImageBitmap(), "Logo", Modifier.fillMaxSize().padding(4.dp), contentScale = ContentScale.Fit)
                else Text("Chưa có", fontSize = 12.sp)
            }
            Spacer(Modifier.width(12.dp))
            Column {
                Button(onClick = { pickLogo.launch("image/*") }) { Text(if (logo == null) "Chọn logo" else "Đổi logo") }
                if (logo != null) TextButton(onClick = { Logo.clear(ctx); s.logoChanged() }) { Text("Xóa logo", color = Color(0xFFD32F2F)) }
            }
        }
        Sw("Logo ở góc phải", s.logoRight, s::logoRight)
        Spacer(Modifier.height(16.dp))
        Text("Hiển thị", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Sw("Chụp toàn màn hình", s.full, s::full)
        Sw("Giờ 24 tiếng", s.h24, s::h24)
        Sw("Căn lề phải", s.right, s::right)
        Text("Cỡ chữ và logo: ${(s.scale * 100).toInt()}%", Modifier.padding(top = 8.dp))
        Slider(s.scale, s::scale, valueRange = 0.7f..1.5f)
        Spacer(Modifier.height(12.dp))
        Text(
            "Giờ lấy từ đồng hồ máy, vị trí từ GPS. Địa chỉ tra bằng dịch vụ của máy hoặc OpenStreetMap, cần có mạng. Ảnh lưu trong Ảnh/DuMark, video trong Phim/DuMark, có kèm toạ độ trong thông tin tệp.",
            fontSize = 13.sp, color = Color(0xFF666666)
        )
    }
}
