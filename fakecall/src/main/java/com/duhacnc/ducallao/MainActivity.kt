package com.duhacnc.ducallao

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioManager
import android.media.ToneGenerator
import android.net.Uri
import android.os.Bundle
import android.provider.ContactsContract
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Backspace
import androidx.compose.material.icons.automirrored.filled.CallMade
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.random.Random

private val Bg = Color(0xFFEEF1F8)
private val Panel = Color(0xFFDDE2EE)
private val Ink = Color(0xFF1B1D22)
private val InkSoft = Color(0xFF454B57)
private val Green = Color(0xFF07C160)
private val Red = Color(0xFFC5341F)
private val Blue = Color(0xFF2F4A86)

data class CallRecord(
    val number: String,
    val name: String?,
    val startMs: Long,
    val durationSec: Long
)

/** Lịch sử cuộc gọi lưu riêng trong app này. */
object HistoryStore {
    private const val PREFS = "history"
    private const val KEY = "items"

    fun load(context: Context): List<CallRecord> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).map {
                val o = arr.getJSONObject(it)
                CallRecord(
                    o.getString("number"),
                    if (o.isNull("name")) null else o.getString("name"),
                    o.getLong("start"),
                    o.getLong("dur")
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun save(context: Context, list: List<CallRecord>) {
        val arr = JSONArray()
        list.forEach {
            arr.put(JSONObject().apply {
                put("number", it.number)
                put("name", it.name ?: JSONObject.NULL)
                put("start", it.startMs)
                put("dur", it.durationSec)
            })
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, arr.toString()).apply()
    }
}

fun lookupName(context: Context, number: String): String? {
    if (number.isBlank()) return null
    if (context.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return null
    return try {
        val uri = Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number))
        context.contentResolver.query(uri, arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME), null, null, null)
            ?.use { if (it.moveToFirst()) it.getString(0) else null }
    } catch (_: Exception) {
        null
    }
}

fun durationText(sec: Long): String {
    val h = sec / 3600
    val m = (sec % 3600) / 60
    val s = sec % 60
    return when {
        h > 0 -> "$h giờ $m phút $s giây"
        m > 0 -> "$m phút $s giây"
        else -> "$s giây"
    }
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContent { Root() }
    }
}

@Composable
private fun Root() {
    val context = LocalContext.current
    var history by remember { mutableStateOf(HistoryStore.load(context)) }
    var calling by remember { mutableStateOf<Pair<String, String?>?>(null) }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
    LaunchedEffect(Unit) {
        if (context.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            permission.launch(Manifest.permission.READ_CONTACTS)
        }
    }

    val call = calling
    if (call != null) {
        CallScreen(
            number = call.first,
            name = call.second,
            onFinished = { startMs, durSec ->
                val updated = listOf(CallRecord(call.first, call.second, startMs, durSec)) + history
                history = updated.take(500)
                HistoryStore.save(context, history)
                calling = null
            }
        )
    } else {
        HomeScreen(
            history = history,
            onCall = { number -> calling = number to lookupName(context, number) },
            onDelete = { rec ->
                history = history - rec
                HistoryStore.save(context, history)
            },
            onClear = {
                history = emptyList()
                HistoryStore.save(context, history)
            }
        )
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun HomeScreen(
    history: List<CallRecord>,
    onCall: (String) -> Unit,
    onDelete: (CallRecord) -> Unit,
    onClear: () -> Unit
) {
    var number by remember { mutableStateOf("") }
    var showPad by remember { mutableStateOf(true) }
    var deleting by remember { mutableStateOf<CallRecord?>(null) }
    var confirmClear by remember { mutableStateOf(false) }
    val fmt = remember { SimpleDateFormat("dd/MM HH:mm", Locale.getDefault()) }

    Column(modifier = Modifier.fillMaxSize().background(Bg).statusBarsPadding().navigationBarsPadding()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 12.dp, bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Du Call Ảo", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = Ink, modifier = Modifier.weight(1f))
            if (history.isNotEmpty()) {
                IconButton(onClick = { confirmClear = true }) {
                    Icon(Icons.Default.DeleteSweep, contentDescription = "Xóa lịch sử", tint = InkSoft)
                }
            }
        }

        LazyColumn(modifier = Modifier.weight(1f).fillMaxWidth(), contentPadding = PaddingValues(horizontal = 12.dp)) {
            if (history.isEmpty()) {
                item {
                    Text(
                        "Chưa có cuộc gọi nào",
                        color = InkSoft,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth().padding(40.dp)
                    )
                }
            }
            items(history, key = { it.startMs }) { rec ->
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp)
                        .combinedClickable(onClick = { onCall(rec.number) }, onLongClick = { deleting = rec })
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.AutoMirrored.Filled.CallMade, contentDescription = null, tint = Green, modifier = Modifier.size(22.dp))
                        Spacer(modifier = Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(rec.name ?: rec.number, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = Ink)
                            if (rec.name != null) Text(rec.number, fontSize = 13.sp, color = InkSoft)
                            Text(
                                "${fmt.format(Date(rec.startMs))} · ${durationText(rec.durationSec)}",
                                fontSize = 12.sp,
                                color = Color(0xFF8A94A0)
                            )
                        }
                        Icon(Icons.Default.Call, contentDescription = "Gọi lại", tint = Green)
                    }
                }
            }
        }

        if (showPad) {
            Surface(color = Color.White, shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        number.ifEmpty { " " },
                        fontSize = 30.sp,
                        color = Ink,
                        maxLines = 1,
                        modifier = Modifier.padding(vertical = 6.dp)
                    )
                    val keys = listOf("1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#")
                    keys.chunked(3).forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.padding(vertical = 4.dp)) {
                            row.forEach { k ->
                                Box(
                                    modifier = Modifier
                                        .size(width = 92.dp, height = 56.dp)
                                        .clip(RoundedCornerShape(18.dp))
                                        .background(Color(0xFFF3F5F7))
                                        .clickable { if (number.length < 20) number += k },
                                    contentAlignment = Alignment.Center
                                ) { Text(k, fontSize = 24.sp, color = Ink) }
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        IconButton(onClick = { showPad = false }, modifier = Modifier.size(52.dp)) {
                            Icon(Icons.Default.KeyboardArrowDown, contentDescription = "Ẩn bàn phím", tint = InkSoft)
                        }
                        Button(
                            onClick = { if (number.isNotBlank()) { onCall(number); number = "" } },
                            colors = ButtonDefaults.buttonColors(containerColor = Green),
                            shape = RoundedCornerShape(30.dp),
                            modifier = Modifier.width(150.dp).height(56.dp)
                        ) {
                            Icon(Icons.Default.Call, contentDescription = null)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Gọi", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                        }
                        IconButton(
                            onClick = { number = number.dropLast(1) },
                            modifier = Modifier.size(52.dp)
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Backspace, contentDescription = "Xóa", tint = InkSoft)
                        }
                    }
                }
            }
        } else {
            Box(modifier = Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.BottomEnd) {
                FloatingActionButton(onClick = { showPad = true }, containerColor = Green, contentColor = Color.White) {
                    Icon(Icons.Default.Dialpad, contentDescription = "Bàn phím")
                }
            }
        }
    }

    deleting?.let { rec ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text("Xóa cuộc gọi này?") },
            confirmButton = { TextButton(onClick = { onDelete(rec); deleting = null }) { Text("Xóa") } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Hủy") } }
        )
    }
    if (confirmClear) {
        AlertDialog(
            onDismissRequest = { confirmClear = false },
            title = { Text("Xóa toàn bộ lịch sử?") },
            confirmButton = { TextButton(onClick = { onClear(); confirmClear = false }) { Text("Xóa hết") } },
            dismissButton = { TextButton(onClick = { confirmClear = false }) { Text("Hủy") } }
        )
    }
}

@Composable
private fun CallScreen(number: String, name: String?, onFinished: (Long, Long) -> Unit) {
    val startMs = remember { System.currentTimeMillis() }
    val answerAfterMs = remember { Random.nextLong(2000L, 10001L) }
    var connectedAt by remember { mutableLongStateOf(0L) }
    var elapsed by remember { mutableLongStateOf(0L) }
    var muted by remember { mutableStateOf(false) }
    var speaker by remember { mutableStateOf(false) }
    var showKeypad by remember { mutableStateOf(false) }
    var ended by remember { mutableStateOf(false) }

    // Tiếng chuông chờ khi đang đổ chuông
    DisposableEffect(Unit) {
        val tone = try { ToneGenerator(AudioManager.STREAM_VOICE_CALL, 70) } catch (_: Throwable) { null }
        try { tone?.startTone(ToneGenerator.TONE_SUP_RINGTONE) } catch (_: Throwable) {}
        onDispose {
            try { tone?.stopTone(); tone?.release() } catch (_: Throwable) {}
        }
    }
    var toneStopped by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        delay(answerAfterMs)
        connectedAt = System.currentTimeMillis()
        toneStopped = true
        while (true) {
            elapsed = (System.currentTimeMillis() - connectedAt) / 1000L
            delay(250L)
        }
    }

    fun finish() {
        if (ended) return
        ended = true
        val dur = if (connectedAt > 0L) (System.currentTimeMillis() - connectedAt) / 1000L else 0L
        onFinished(startMs, dur)
    }
    BackHandler { finish() }

    val connected = connectedAt > 0L
    val status = if (connected) String.format(Locale.getDefault(), "%02d:%02d", elapsed / 60, elapsed % 60) else "Đang gọi..."

    Column(
        modifier = Modifier.fillMaxSize().background(Bg).statusBarsPadding().navigationBarsPadding().padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(modifier = Modifier.height(16.dp))
        Text(status, fontSize = 16.sp, color = InkSoft)
        Spacer(modifier = Modifier.height(8.dp))
        Text(name ?: number, fontSize = 36.sp, lineHeight = 42.sp, fontWeight = FontWeight.Medium, color = Ink, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        if (name != null) {
            Spacer(modifier = Modifier.height(6.dp))
            Text(number, fontSize = 16.sp, color = InkSoft)
        }
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
            if (showKeypad) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    listOf("123", "456", "789", "*0#").forEach { row ->
                        Row(modifier = Modifier.padding(vertical = 5.dp), horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                            row.forEach { d ->
                                Box(
                                    modifier = Modifier.size(72.dp).clip(CircleShape).background(Color.White),
                                    contentAlignment = Alignment.Center
                                ) { Text(d.toString(), color = Ink, fontSize = 26.sp) }
                            }
                        }
                    }
                }
            } else {
                Box(
                    modifier = Modifier.size(230.dp).clip(RoundedCornerShape(percent = 38)).background(Color(0xFFC9D6F0)),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        name?.firstOrNull()?.uppercase() ?: "#",
                        fontSize = 96.sp,
                        color = Blue,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }
        Column(
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(28.dp)).background(Panel).padding(horizontal = 12.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                ActionButton(Icons.Default.Dialpad, "Bàn phím", showKeypad) { showKeypad = !showKeypad }
                ActionButton(if (muted) Icons.Default.MicOff else Icons.Default.Mic, "Tắt tiếng", muted) { muted = !muted }
                ActionButton(Icons.AutoMirrored.Filled.VolumeUp, "Loa ngoài", speaker) { speaker = !speaker }
            }
            Spacer(modifier = Modifier.height(20.dp))
            Box(
                modifier = Modifier.fillMaxWidth(0.62f).height(68.dp).clip(RoundedCornerShape(34.dp)).background(Red).clickable { finish() },
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Default.CallEnd, contentDescription = "Kết thúc", tint = Color.White, modifier = Modifier.size(32.dp))
            }
        }
    }
}

@Composable
private fun ActionButton(icon: ImageVector, label: String, active: Boolean, onClick: () -> Unit) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            modifier = Modifier.size(62.dp).clip(CircleShape).background(if (active) Blue else Color.White).clickable { onClick() },
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = label, tint = if (active) Color.White else Ink, modifier = Modifier.size(26.dp))
        }
        Spacer(modifier = Modifier.height(6.dp))
        Text(label, color = InkSoft, fontSize = 12.sp)
    }
}
