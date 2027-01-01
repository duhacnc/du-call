package com.duhacnc.duhub

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

private val Bg = Color(0xFFF3F5F7)
private val Green = Color(0xFF07C160)
private val GreenSoft = Color(0xFFE8F8EF)
private val Ink = Color(0xFF161B22)
private val InkSoft = Color(0xFF5C6672)
private val Orange = Color(0xFFE67700)
private val Red = Color(0xFFE53935)

private const val RELEASE_API = "https://api.github.com/repos/duhacnc/du-call/releases?per_page=40"

data class HubApp(
    val title: String,
    val description: String,
    val pkg: String,
    val asset: String,
    val letter: String
)

internal val APPS = listOf(
    HubApp("Du Call", "Ứng dụng gọi điện, ghi âm, 2 SIM", "com.duhacnc.ducall", "DuCall.apk", "C"),
    HubApp("Du Message", "Ứng dụng nhắn tin SMS, MMS, 2 SIM", "com.duhacnc.dumsg", "DuMessage.apk", "M"),
    HubApp("Du Hub", "Cập nhật chính Du Hub", "com.duhacnc.duhub", "DuHub.apk", "H"),
    HubApp("Ship Tổng Hợp", "Sổ nợ, gom đơn, quay hàng hoàn, chốt COD cho shipper", "com.shiptonghop.app", "ShipTongHop.apk", "S"),
    HubApp("Sổ Nói Shipper", "Ghi chú giọng nói cho shipper", "com.sonoishipper.app", "SoNoiShipper.apk", "N"),
    HubApp("Du UDkep", "Nhân bản app bằng hồ sơ công việc", "com.apkforge.nhanban", "DuUDkep.apk", "U"),
    HubApp("Lịch Việt", "Lịch âm dương, vạn niên, ngày giỗ (dùng không cần mạng)", "vn.lichviet.amduong", "LichViet.apk", "L"),
    HubApp("Du Tải Video", "Tải video Facebook, TikTok, YouTube; xem YouTube và tivi", "com.duhacnc.duvideo", "DuVideo.apk", "V"),
    HubApp("DuTv", "Xem tivi và YouTube không quảng cáo", "com.duhacnc.dutv", "DuTv.apk", "T"),
    HubApp("VoiceStudio", "Đọc văn bản, nhân bản giọng, lồng tiếng, chép lời (chạy offline)", "sh.voicestudio.mobile", "VoiceStudio.apk", "V"),
    HubApp("Du TvKey", "Bàn phím tiếng Việt: gõ Telex/VNI, giọng nói, dịch nhanh", "vn.du.tvkey", "DuTvKey.apk", "K"),
    HubApp("Du Mark", "Chụp ảnh in giờ, ngày, địa chỉ và toạ độ GPS lên ảnh", "com.duhacnc.dumark", "DuMark.apk", "M"),
    HubApp("Khoảnh Khắc", "Thư viện ảnh và video: sửa ảnh, tách nền, dọn ảnh trùng, thư mục khoá bằng PIN", "com.apkforge.khoanhkhac", "KhoanhKhac.apk", "K")
)

class AssetRef(val tag: String, val url: String)

/** newestTag: bản phát hành mới nhất; assets: với mỗi tệp APK, bản phát hành mới nhất có chứa tệp đó. */
class Release(val newestTag: String, val assets: Map<String, AssetRef>)

internal fun fetchLatest(): Release? {
    return try {
        val conn = URL(RELEASE_API).openConnection() as HttpURLConnection
        conn.setRequestProperty("User-Agent", "DuHub")
        conn.setRequestProperty("Accept", "application/vnd.github+json")
        conn.connectTimeout = 15000
        conn.readTimeout = 15000
        val text = conn.inputStream.bufferedReader().use { it.readText() }
        val releases = org.json.JSONArray(text)
        val map = HashMap<String, AssetRef>()
        var newest: String? = null
        for (i in 0 until releases.length()) {
            val o = releases.getJSONObject(i)
            if (o.optBoolean("draft") || o.optBoolean("prerelease")) continue
            val tag = o.getString("tag_name")
            if (newest == null || tagNum(tag) > tagNum(newest)) newest = tag
            val arr = o.getJSONArray("assets")
            for (j in 0 until arr.length()) {
                val a = arr.getJSONObject(j)
                val name = a.getString("name")
                // Lấy bản có số lớn nhất (GitHub không đảm bảo thứ tự theo số bản).
                val cur = map[name]
                if (cur == null || tagNum(tag) > tagNum(cur.tag)) map[name] = AssetRef(tag, a.getString("browser_download_url"))
            }
        }
        Release(newest ?: "", map)
    } catch (_: Exception) {
        null
    }
}

internal fun isInstalled(context: Context, pkg: String): Boolean = try {
    context.packageManager.getPackageInfo(pkg, 0)
    true
} catch (_: PackageManager.NameNotFoundException) {
    false
}

/** versionName dạng "ducall-25" / "ship-13" do CI gắn vào; bản cũ ("1.0.0") trả về null. */
internal fun installedTag(context: Context, pkg: String): String? = try {
    val v = context.packageManager.getPackageInfo(pkg, 0).versionName
    if (v != null && Regex("^[a-z]+-\\d+$").matches(v)) v else null
} catch (_: Exception) {
    null
}

internal fun tagNum(tag: String?): Int = tag?.let { Regex("(\\d+)$").find(it)?.value?.toIntOrNull() } ?: 0

internal fun prefs(context: Context) = context.getSharedPreferences("hub", Context.MODE_PRIVATE)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Background.requestOnce(this)
        UpdateCheck.schedule(this)
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 1)
        setContent { HubScreen() }
    }
}

@Composable
private fun HubScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var release by remember { mutableStateOf<Release?>(null) }
    var loading by remember { mutableStateOf(false) }
    var loadFailed by remember { mutableStateOf(false) }
    var tick by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf<Map<String, String>>(emptyMap()) }

    fun refresh() {
        scope.launch {
            loading = true
            loadFailed = false
            val r = withContext(Dispatchers.IO) { fetchLatest() }
            release = r
            loadFailed = r == null
            loading = false
        }
    }
    LaunchedEffect(Unit) { refresh() }

    // Cập nhật trạng thái khi quay lại từ trình cài đặt
    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        val obs = androidx.lifecycle.LifecycleEventObserver { _, e ->
            if (e == androidx.lifecycle.Lifecycle.Event.ON_RESUME) tick++
        }
        lifecycle.addObserver(obs)
        onDispose { lifecycle.removeObserver(obs) }
    }

    suspend fun installNow(app: HubApp): Boolean {
        val r = release ?: return false
        val ref = r.assets[app.asset]
        val url = ref?.url
        if (ref == null || url == null) {
            Toast.makeText(context, "Bản phát hành này chưa có ${app.asset}", Toast.LENGTH_LONG).show()
            return false
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            Toast.makeText(context, "Hãy cho phép Du Hub cài ứng dụng, rồi bấm lại", Toast.LENGTH_LONG).show()
            context.startActivity(
                Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
            )
            return false
        }
        run {
            val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.cacheDir
            val file = File(dir, "${app.asset.removeSuffix(".apk")}-${ref.tag}.apk")
            if (file.exists()) file.delete()
            val dm = context.getSystemService(DownloadManager::class.java)
            val id = dm.enqueue(
                DownloadManager.Request(Uri.parse(url))
                    .setTitle("Đang tải ${app.title}")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                    .setDestinationUri(Uri.fromFile(file))
            )
            busy = busy + (app.pkg to "Đang tải...")
            var ok = false
            while (true) {
                delay(600)
                val c = dm.query(DownloadManager.Query().setFilterById(id))
                var status = -1
                var done = 0L
                var total = 0L
                c.use {
                    if (it.moveToFirst()) {
                        status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                        done = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
                        total = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
                    }
                }
                if (status == DownloadManager.STATUS_SUCCESSFUL) { ok = true; break }
                if (status == DownloadManager.STATUS_FAILED || status == -1) break
                if (total > 0) busy = busy + (app.pkg to "Đang tải ${(done * 100 / total)}%")
            }
            busy = busy - app.pkg
            if (!ok) {
                Toast.makeText(context, "Tải thất bại, kiểm tra mạng", Toast.LENGTH_LONG).show()
                return false
            }
            prefs(context).edit().putString("tag_${app.pkg}", ref.tag).apply()
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
        return true
    }

    fun install(app: HubApp) {
        scope.launch { installNow(app) }
    }

    var shareApp by remember { mutableStateOf<HubApp?>(null) }

    fun shareLink(app: HubApp) {
        val ref = release?.assets?.get(app.asset)
        if (ref == null) {
            Toast.makeText(context, "Chưa tải được thông tin bản mới, bấm làm mới rồi thử lại", Toast.LENGTH_LONG).show()
            return
        }
        val text = "${app.title} - ${app.description}\nTải APK: ${ref.url}\n(Android: cho phép cài từ nguồn ngoài khi được hỏi)"
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, app.title)
            putExtra(Intent.EXTRA_TEXT, text)
        }
        context.startActivity(Intent.createChooser(send, "Chia sẻ ${app.title}").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    suspend fun shareFile(app: HubApp) {
        val ref = release?.assets?.get(app.asset)
        if (ref == null) {
            Toast.makeText(context, "Chưa tải được thông tin bản mới, bấm làm mới rồi thử lại", Toast.LENGTH_LONG).show()
            return
        }
        val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.cacheDir
        val file = File(dir, "${app.asset.removeSuffix(".apk")}-${ref.tag}.apk")
        if (!file.exists() || file.length() < 1000) {
            if (file.exists()) file.delete()
            val dm = context.getSystemService(DownloadManager::class.java)
            val id = dm.enqueue(
                DownloadManager.Request(Uri.parse(ref.url))
                    .setTitle("Đang tải ${app.title} để chia sẻ")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                    .setDestinationUri(Uri.fromFile(file))
            )
            busy = busy + (app.pkg to "Đang tải để chia sẻ...")
            var ok = false
            while (true) {
                delay(600)
                var status = -1
                dm.query(DownloadManager.Query().setFilterById(id)).use {
                    if (it.moveToFirst()) status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                }
                if (status == DownloadManager.STATUS_SUCCESSFUL) { ok = true; break }
                if (status == DownloadManager.STATUS_FAILED || status == -1) break
            }
            busy = busy - app.pkg
            if (!ok) {
                Toast.makeText(context, "Tải thất bại, kiểm tra mạng", Toast.LENGTH_LONG).show()
                return
            }
        }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "application/vnd.android.package-archive"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, app.title)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(send, "Gửi file ${app.title}").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    shareApp?.let { app ->
        AlertDialog(
            onDismissRequest = { shareApp = null },
            title = { Text("Chia sẻ ${app.title}", fontWeight = FontWeight.Bold) },
            text = { Text("Gửi link tải (nhẹ, người nhận cần có mạng) hoặc gửi trực tiếp file APK qua Zalo, Bluetooth, Messenger…") },
            confirmButton = {
                TextButton(onClick = { shareApp = null; scope.launch { shareFile(app) } }) { Text("Gửi file APK", color = Green) }
            },
            dismissButton = {
                TextButton(onClick = { shareApp = null; shareLink(app) }) { Text("Gửi link tải", color = Green) }
            }
        )
    }

    fun isUpdatable(app: HubApp): Boolean {
        val installed = isInstalled(context, app.pkg)
        val savedTag = installedTag(context, app.pkg) ?: prefs(context).getString("tag_${app.pkg}", null)
        val latest = release?.assets?.get(app.asset)?.tag
        return installed && latest != null && tagNum(latest) > tagNum(savedTag)
    }

    var updatingAll by remember { mutableStateOf(false) }
    fun updateAll() {
        scope.launch {
            updatingAll = true
            // Du Hub tự cập nhật cuối cùng vì cài xong app sẽ bị đóng
            val list = APPS.filter { isUpdatable(it) }.sortedBy { it.pkg == context.packageName }
            for (app in list) {
                val start = tick
                if (!installNow(app)) break
                var waited = 0
                while (tick == start && waited < 240_000) { delay(500); waited += 500 }
            }
            updatingAll = false
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(Bg).statusBarsPadding().navigationBarsPadding()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 14.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Du Hub", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = Ink)
                Text(
                    when {
                        loading -> "Đang kiểm tra bản mới..."
                        loadFailed -> "Không kết nối được GitHub"
                        release != null -> "Mỗi app cập nhật riêng"
                        else -> ""
                    },
                    fontSize = 13.sp,
                    color = if (loadFailed) Red else InkSoft
                )
            }
            IconButton(onClick = { refresh() }) {
                Icon(Icons.Default.Refresh, contentDescription = "Kiểm tra lại", tint = InkSoft)
            }
        }

        @Suppress("UNUSED_VARIABLE") val tk = tick
        val pendingCount = APPS.count { isUpdatable(it) }
        if (pendingCount > 0) {
            Button(
                onClick = { updateAll() },
                enabled = !updatingAll,
                colors = ButtonDefaults.buttonColors(containerColor = Orange),
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp)
            ) {
                Text(if (updatingAll) "Đang cập nhật lần lượt..." else "Cập nhật tất cả ($pendingCount app)")
            }
        }

        LazyColumn(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(APPS, key = { it.pkg }) { app ->
                @Suppress("UNUSED_VARIABLE") val t = tick
                val installed = isInstalled(context, app.pkg)
                val savedTag = installedTag(context, app.pkg) ?: prefs(context).getString("tag_${app.pkg}", null)
                val latest = release?.assets?.get(app.asset)?.tag
                val hasUpdate = installed && latest != null && tagNum(latest) > tagNum(savedTag)
                val progress = busy[app.pkg]

                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    shape = RoundedCornerShape(18.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier.size(48.dp).clip(CircleShape).background(GreenSoft),
                                contentAlignment = Alignment.Center
                            ) { Text(app.letter, color = Green, fontWeight = FontWeight.Bold, fontSize = 20.sp) }
                            Spacer(modifier = Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(app.title, fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Ink)
                                Text(app.description, fontSize = 13.sp, color = InkSoft)
                            }
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            when {
                                progress != null -> progress
                                !installed -> "Chưa cài"
                                hasUpdate && savedTag != null -> "Đã cài ($savedTag) · có bản mới $latest"
                                hasUpdate -> "Phiên bản cũ · có bản mới $latest"
                                else -> "Đã cài · đang là bản mới nhất ${savedTag ?: ""}"
                            },
                            fontSize = 13.sp,
                            color = if (hasUpdate) Orange else InkSoft
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (installed) {
                                Button(
                                    onClick = {
                                        context.packageManager.getLaunchIntentForPackage(app.pkg)?.let {
                                            it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                            context.startActivity(it)
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = Green),
                                    shape = RoundedCornerShape(20.dp)
                                ) { Text("Mở") }
                            }
                            if (hasUpdate || !installed) {
                                Button(
                                    onClick = { install(app) },
                                    enabled = progress == null && release != null,
                                    colors = ButtonDefaults.buttonColors(containerColor = if (hasUpdate) Orange else Green),
                                    shape = RoundedCornerShape(20.dp)
                                ) { Text(if (installed) "Cập nhật" else "Cài đặt") }
                            } else {
                                OutlinedButton(
                                    onClick = { install(app) },
                                    enabled = progress == null && release != null,
                                    shape = RoundedCornerShape(20.dp)
                                ) { Text("Cài lại", color = Green) }
                            }
                            TextButton(
                                onClick = { shareApp = app },
                                enabled = progress == null
                            ) { Text("Chia sẻ", color = Green) }
                            if (installed && app.pkg != context.packageName) {
                                TextButton(onClick = {
                                    context.startActivity(
                                        Intent(Intent.ACTION_DELETE, Uri.parse("package:${app.pkg}"))
                                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                    )
                                }) { Text("Gỡ", color = Red) }
                            }
                        }
                    }
                }
            }

            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    shape = RoundedCornerShape(18.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text("Chạy nền, không lỡ thông báo", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Ink)
                        Text(
                            "Máy Oppo hay tự tắt app chạy nền. Hãy đặt Du Call, Du Message, Du Hub và Ship Tổng Hợp ở chế độ \"Không hạn chế\" pin và cho phép tự khởi động.",
                            fontSize = 13.sp, color = InkSoft
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = { Background.openList(context) },
                                shape = RoundedCornerShape(20.dp)
                            ) { Text("Chế độ pin", color = Green) }
                            OutlinedButton(
                                onClick = { Background.openAutoStart(context) },
                                shape = RoundedCornerShape(20.dp)
                            ) { Text("Tự khởi động", color = Green) }
                        }
                    }
                }

            }

            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    shape = RoundedCornerShape(18.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text("Ứng dụng mặc định", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Ink)
                        Text("Đặt Du Call làm ứng dụng gọi điện và Du Message làm ứng dụng nhắn tin.", fontSize = 13.sp, color = InkSoft)
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedButton(
                            onClick = {
                                try {
                                    context.startActivity(
                                        Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                    )
                                } catch (_: Exception) {
                                    context.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                                }
                            },
                            shape = RoundedCornerShape(20.dp)
                        ) { Text("Mở cài đặt ứng dụng mặc định", color = Green) }
                    }
                }
            }
        }
    }
}
