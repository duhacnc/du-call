package com.duhacnc.duvideo

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

data class Channel(val name: String, val url: String, val group: String)

const val DEFAULT_TV = "https://iptv-org.github.io/iptv/countries/vn.m3u"

fun parseM3u(text: String, fallbackName: String): List<Channel> {
    if (text.contains("#EXT-X-")) return listOf(Channel(fallbackName, "", "")) // luồng đơn, xử lý ở nơi gọi
    val out = mutableListOf<Channel>()
    var name = ""; var group = ""
    for (raw in text.lines()) {
        val l = raw.trim()
        if (l.startsWith("#EXTINF")) {
            name = l.substringAfterLast(",", "").trim()
            group = Regex("group-title=\"([^\"]*)\"").find(l)?.groupValues?.get(1) ?: ""
            if (name.isBlank()) name = Regex("tvg-name=\"([^\"]*)\"").find(l)?.groupValues?.get(1) ?: "Kênh"
        } else if (l.isNotBlank() && !l.startsWith("#")) {
            out += Channel(name.ifBlank { "Kênh ${out.size + 1}" }, l, group)
            name = ""; group = ""
        }
    }
    return out
}

private suspend fun fetchChannels(ctx: Context, src: String): Pair<List<Channel>, String> = withContext(Dispatchers.IO) {
    val cache = File(ctx.filesDir, "tv_cache.m3u")
    try {
        val c = URL(src).openConnection() as HttpURLConnection
        c.connectTimeout = 10000; c.readTimeout = 15000
        c.setRequestProperty("User-Agent", "Mozilla/5.0")
        val t = c.inputStream.bufferedReader().readText()
        val list = if (t.contains("#EXT-X-")) listOf(Channel("Luồng của bạn", src, "")) else parseM3u(t, "Kênh")
        if (list.isNotEmpty()) cache.writeText(src + "\n" + t)
        list to ""
    } catch (e: Exception) {
        // Mất mạng: dùng bản đã lưu lần trước
        val cached = try { cache.readText() } catch (_: Exception) { "" }
        if (cached.isNotBlank() && cached.substringBefore("\n") == src) {
            parseM3u(cached.substringAfter("\n"), "Kênh") to "Đang dùng danh sách đã lưu (không có mạng)"
        } else emptyList<Channel>() to "Không tải được danh sách: ${e.message ?: e.javaClass.simpleName}"
    }
}

@Composable
fun TvTab(player: ExoPlayer, fullscreen: Boolean, onFullscreen: (Boolean) -> Unit, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefs = remember { ctx.getSharedPreferences("tv", Context.MODE_PRIVATE) }
    var source by remember { mutableStateOf(prefs.getString("src", DEFAULT_TV) ?: DEFAULT_TV) }
    var input by remember { mutableStateOf("") }
    var channels by remember { mutableStateOf<List<Channel>>(emptyList()) }
    var note by remember { mutableStateOf("Đang tải danh sách kênh…") }
    var query by remember { mutableStateOf("") }
    var playing by remember { mutableStateOf<Channel?>(null) }
    var err by remember { mutableStateOf("") }

    fun load(src: String) {
        note = "Đang tải danh sách kênh…"
        scope.launch {
            val (l, n) = fetchChannels(ctx, src)
            channels = l
            note = if (l.isEmpty()) n else (if (n.isNotBlank()) n else "${l.size} kênh")
        }
    }
    LaunchedEffect(source) { load(source) }

    DisposableEffect(player) {
        val ls = object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) {
                err = "Kênh này không phát được (có thể đã ngừng hoặc chặn). Thử kênh khác."
            }
            override fun onPlaybackStateChanged(state: Int) { if (state == Player.STATE_READY) err = "" }
        }
        player.addListener(ls)
        onDispose { player.removeListener(ls) }
    }

    fun play(ch: Channel) {
        playing = ch; err = ""
        player.setMediaItem(MediaItem.fromUri(ch.url))
        player.prepare()
        player.playWhenReady = true
    }

    BackHandler(enabled = fullscreen) { onFullscreen(false) }

    val playerView: @Composable (Modifier) -> Unit = { m ->
        AndroidView(
            factory = { c -> PlayerView(c).apply { this.player = player; useController = true; setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING) } },
            update = { it.player = player },
            modifier = m
        )
    }

    if (fullscreen) {
        Box(modifier.background(Color.Black)) { playerView(Modifier.fillMaxSize()) }
        return
    }

    Column(modifier.padding(horizontal = 12.dp)) {
        if (playing != null) {
            Box(Modifier.fillMaxWidth().height(210.dp).background(Color.Black, RoundedCornerShape(12.dp))) {
                playerView(Modifier.fillMaxSize())
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(playing!!.name, fontWeight = FontWeight.Bold, fontSize = 15.sp, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                TextButton(onClick = { onFullscreen(true) }) { Text("Toàn màn hình", color = Color(0xFF0BC15C)) }
                TextButton(onClick = { player.stop(); playing = null }) { Text("Dừng", color = Color(0xFFE5484D)) }
            }
            if (err.isNotBlank()) Text(err, color = Color(0xFFE5484D), fontSize = 12.sp)
        }
        OutlinedTextField(
            value = query, onValueChange = { query = it }, singleLine = true,
            label = { Text("Tìm kênh") }, modifier = Modifier.fillMaxWidth()
        )
        Text(note, fontSize = 12.sp, color = Color(0xFF6B7280))
        val shown = remember(channels, query) {
            if (query.isBlank()) channels else channels.filter { it.name.contains(query, true) || it.group.contains(query, true) }
        }
        LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(shown, key = { it.url + it.name }) { ch ->
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().clickable { play(ch) }
                ) {
                    Column(Modifier.padding(12.dp)) {
                        Text(ch.name, fontWeight = FontWeight.Medium, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (ch.group.isNotBlank()) Text(ch.group, fontSize = 12.sp, color = Color(0xFF6B7280))
                    }
                }
            }
            item {
                Spacer(Modifier.height(8.dp))
                Text("Thêm danh sách của bạn (link .m3u hoặc link luồng .m3u8)", fontSize = 12.sp, color = Color(0xFF6B7280))
                OutlinedTextField(value = input, onValueChange = { input = it }, modifier = Modifier.fillMaxWidth(), maxLines = 2, label = { Text("Link M3U / M3U8") })
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = { val u = input.trim(); if (u.startsWith("http")) { prefs.edit().putString("src", u).apply(); source = u; input = "" } },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0BC15C))
                    ) { Text("Dùng link này") }
                    OutlinedButton(onClick = { prefs.edit().putString("src", DEFAULT_TV).apply(); source = DEFAULT_TV }) { Text("Danh sách mặc định (Việt Nam)") }
                }
                Text(
                    "Danh sách mặc định là các kênh được chia sẻ công khai trên mạng, chất lượng và việc còn phát hay không phụ thuộc nơi phát sóng. App không lưu trữ hay phát lại nội dung.",
                    fontSize = 11.sp, color = Color(0xFF6B7280)
                )
                Spacer(Modifier.height(20.dp))
            }
        }
    }
}
