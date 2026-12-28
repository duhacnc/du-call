package com.duhacnc.duvideo

import android.Manifest
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.URL

private val Green = Color(0xFF0BC15C)
private val Ink = Color(0xFF1B1D22)
private val InkSoft = Color(0xFF6B7280)
private val Bg = Color(0xFFF4F5F7)
private val Red = Color(0xFFE5484D)

private val QUALITIES = listOf(
    "Tốt nhất" to "best", "1080p" to "1080", "720p" to "720", "480p" to "480", "360p" to "360", "Chỉ âm thanh MP3" to "mp3"
)

class MainActivity : ComponentActivity() {
    private val incoming = MutableStateFlow<String?>(null)
    private val tab = mutableStateOf(0)
    private val ytUrl = mutableStateOf("")
    private val ytFull = mutableStateOf<android.view.View?>(null)
    private var ytCallback: android.webkit.WebChromeClient.CustomViewCallback? = null
    private val tvFull = mutableStateOf(false)

    private val player by lazy { androidx.media3.exoplayer.ExoPlayer.Builder(this).build() }
    private val web by lazy {
        createYoutubeWebView(this, { ytUrl.value = it }) { v, cb ->
            ytFull.value = v; ytCallback = cb
            setFullscreen(this, v != null)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handle(intent)
        setContent {
            MaterialTheme {
                Surface(color = Bg, modifier = Modifier.fillMaxSize()) {
                    val full = ytFull.value != null || (tab.value == 2 && tvFull.value)
                    Scaffold(
                        containerColor = Bg,
                        bottomBar = {
                            if (!full) NavigationBar(containerColor = Color.White) {
                                listOf("Tải video", "YouTube", "Tivi").forEachIndexed { i, t ->
                                    NavigationBarItem(
                                        selected = tab.value == i,
                                        onClick = { tab.value = i },
                                        icon = { Text(listOf("⬇", "▶", "📺")[i], fontSize = 18.sp) },
                                        label = { Text(t) }
                                    )
                                }
                            }
                        }
                    ) { pad ->
                        val m = if (full) Modifier.fillMaxSize() else Modifier.fillMaxSize().padding(pad).statusBarsPadding()
                        when (tab.value) {
                            0 -> Box(Modifier.fillMaxSize().padding(bottom = pad.calculateBottomPadding())) { AppScreen(incoming) }
                            1 -> YoutubeTab(web, ytUrl.value, ytFull.value, {
                                ytCallback?.onCustomViewHidden(); ytFull.value = null; setFullscreen(this@MainActivity, false)
                            }, { url -> incoming.value = url; tab.value = 0 }, m)
                            else -> TvTab(player, tvFull.value, { on ->
                                tvFull.value = on; setFullscreen(this@MainActivity, on)
                            }, m)
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    override fun onStop() {
        super.onStop()
        player.pause()
    }

    override fun onDestroy() {
        super.onDestroy()
        player.release()
        web.destroy()
    }

    private fun handle(i: Intent?) {
        if (i?.action == Intent.ACTION_SEND) {
            val t = i.getStringExtra(Intent.EXTRA_TEXT) ?: return
            val url = Regex("https?://\\S+").find(t)?.value ?: return
            incoming.value = url
            tab.value = 0
        }
    }
}

private fun fmtDur(sec: Int): String {
    if (sec <= 0) return ""
    val h = sec / 3600; val m = sec % 3600 / 60; val s = sec % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%d:%02d".format(m, s)
}

@Composable
private fun Thumb(url: String?, modifier: Modifier) {
    val bmp by produceState<Bitmap?>(null, url) {
        value = if (url.isNullOrBlank()) null else withContext(Dispatchers.IO) {
            try { URL(url).openStream().use { BitmapFactory.decodeStream(it) } } catch (_: Exception) { null }
        }
    }
    Box(modifier.clip(RoundedCornerShape(12.dp)).background(Color(0xFFE5E7EB)), contentAlignment = Alignment.Center) {
        bmp?.let { Image(it.asImageBitmap(), null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
    }
}

@Composable
internal fun AppScreen(incoming: MutableStateFlow<String?>) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var link by rememberSaveable { mutableStateOf("") }
    var meta by remember { mutableStateOf<Meta?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var quality by rememberSaveable { mutableStateOf("best") }
    val engineStatus by Engine.status.collectAsStateWithLifecycle()
    val jobs by Downloads.jobs.collectAsStateWithLifecycle()
    val shared by incoming.collectAsStateWithLifecycle()

    val notifPerm = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= 33) notifPerm.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    fun analyze(url: String) {
        val u = Regex("https?://\\S+").find(url)?.value ?: url.trim()
        if (u.isBlank()) { error = "Hãy dán link video"; return }
        link = u
        busy = true; error = ""; meta = null
        scope.launch {
            try {
                meta = Engine.info(u)
            } catch (e: Throwable) {
                error = "Không đọc được video: " + (e.message ?: e.javaClass.simpleName).take(220)
            }
            busy = false
        }
    }
    LaunchedEffect(shared) {
        shared?.let { analyze(it); incoming.value = null }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Text("Du Tải Video", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = Ink)
            Text(engineStatus, fontSize = 12.sp, color = InkSoft)
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp), modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp)) {
                    OutlinedTextField(
                        value = link, onValueChange = { link = it },
                        label = { Text("Dán link YouTube / TikTok / Facebook") },
                        modifier = Modifier.fillMaxWidth(), maxLines = 3
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = {
                            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                            val t = cm.primaryClip?.getItemAt(0)?.coerceToText(ctx)?.toString().orEmpty()
                            if (t.isNotBlank()) analyze(t)
                        }, modifier = Modifier.weight(1f)) { Text("Dán & phân tích") }
                        Button(
                            onClick = { analyze(link) },
                            enabled = !busy && link.isNotBlank(),
                            colors = ButtonDefaults.buttonColors(containerColor = Green),
                            modifier = Modifier.weight(1f)
                        ) { Text(if (busy) "Đang đọc…" else "Phân tích") }
                    }
                    if (error.isNotBlank()) {
                        Spacer(Modifier.height(8.dp))
                        Text(error, color = Red, fontSize = 13.sp)
                    }
                }
            }
        }
        meta?.let { m ->
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp), modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp)) {
                        Thumb(m.thumb, Modifier.fillMaxWidth().height(180.dp))
                        Spacer(Modifier.height(8.dp))
                        Text(m.title, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Ink, maxLines = 3, overflow = TextOverflow.Ellipsis)
                        Text(listOf(m.uploader, fmtDur(m.duration)).filter { it.isNotBlank() }.joinToString(" · "), fontSize = 13.sp, color = InkSoft)
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            QUALITIES.forEach { (label, key) ->
                                FilterChip(selected = quality == key, onClick = { quality = key }, label = { Text(label) })
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Button(
                            onClick = { Downloads.start(ctx, m, quality); meta = null; link = "" },
                            colors = ButtonDefaults.buttonColors(containerColor = Green),
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Tải xuống", fontSize = 16.sp) }
                    }
                }
            }
        }
        if (jobs.isNotEmpty()) {
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Danh sách tải", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Ink, modifier = Modifier.weight(1f))
                    TextButton(onClick = { Downloads.clearFinished(ctx) }) { Text("Xóa danh sách", color = InkSoft) }
                }
            }
            items(jobs, key = { it.id }) { j -> JobRow(j) }
        }
        item {
            Spacer(Modifier.height(6.dp))
            TextButton(onClick = {
                scope.launch {
                    val r = Engine.update(ctx)
                    android.widget.Toast.makeText(ctx, r, android.widget.Toast.LENGTH_LONG).show()
                }
            }) { Text("Cập nhật bộ tải (nếu tải bị lỗi)", color = Green) }
            Text(
                "Chỉ tải video của bạn hoặc video được phép tải. Tôn trọng bản quyền và điều khoản của từng nền tảng.",
                fontSize = 11.sp, color = InkSoft
            )
            Spacer(Modifier.height(20.dp))
        }
    }
}

@Composable
private fun JobRow(j: Job) {
    val ctx = LocalContext.current
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Thumb(j.thumb, Modifier.size(64.dp))
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(j.title, fontWeight = FontWeight.Medium, fontSize = 14.sp, color = Ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(
                        (if (j.audio) "MP3 · " else (QUALITIES.firstOrNull { it.second == j.quality }?.first ?: "") + " · ") + j.message,
                        fontSize = 12.sp, color = if (j.state == "error") Red else InkSoft
                    )
                }
            }
            if (j.state == "downloading" || j.state == "queued" || j.state == "saving") {
                Spacer(Modifier.height(8.dp))
                if (j.state == "downloading" && j.progress > 0f) LinearProgressIndicator(progress = { j.progress }, color = Green, modifier = Modifier.fillMaxWidth())
                else LinearProgressIndicator(color = Green, modifier = Modifier.fillMaxWidth())
                TextButton(onClick = { Downloads.cancel(j.id) }) { Text("Hủy", color = Red) }
            } else {
                Row {
                    if (j.state == "done" && j.uri != null) {
                        TextButton(onClick = {
                            val uri = Uri.parse(j.uri)
                            try {
                                ctx.startActivity(
                                    Intent(Intent.ACTION_VIEW).setDataAndType(uri, if (j.audio) "audio/*" else "video/*")
                                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                                )
                            } catch (_: Exception) { }
                        }) { Text("Mở", color = Green) }
                        TextButton(onClick = {
                            val send = Intent(Intent.ACTION_SEND).apply {
                                type = if (j.audio) "audio/*" else "video/*"
                                putExtra(Intent.EXTRA_STREAM, Uri.parse(j.uri))
                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            }
                            ctx.startActivity(Intent.createChooser(send, "Chia sẻ").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        }) { Text("Chia sẻ", color = Green) }
                    }
                    if (j.state == "error") {
                        TextButton(onClick = {
                            Downloads.remove(ctx, j.id)
                            Downloads.start(ctx, Meta(j.url, j.title, j.thumb, 0, ""), j.quality)
                        }) { Text("Thử lại", color = Green) }
                    }
                    Spacer(Modifier.weight(1f))
                    TextButton(onClick = { Downloads.remove(ctx, j.id) }) { Text("Xóa", color = InkSoft) }
                }
            }
        }
    }
}
