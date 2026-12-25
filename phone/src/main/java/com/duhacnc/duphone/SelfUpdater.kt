package com.duhacnc.duphone

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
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
import org.json.JSONArray
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** Tự kiểm tra và cài bản mới ngay trong app, không cần qua Du Hub. */
object SelfUpdater {
    const val REPO = "duhacnc/du-call"

    data class Info(val tag: String, val url: String)

    fun tagNum(tag: String?): Int =
        tag?.let { Regex("(\\d+)$").find(it)?.value?.toIntOrNull() } ?: 0

    fun installedNum(context: Context): Int = try {
        tagNum(context.packageManager.getPackageInfo(context.packageName, 0).versionName)
    } catch (_: Exception) {
        0
    }

    /** Trả về bản mới hơn bản đang cài, hoặc null nếu đã mới nhất / không kết nối được. */
    suspend fun check(context: Context, prefix: String, asset: String): Info? = withContext(Dispatchers.IO) {
        try {
            val c = URL("https://api.github.com/repos/$REPO/releases?per_page=100").openConnection() as HttpURLConnection
            c.connectTimeout = 10000
            c.readTimeout = 15000
            c.setRequestProperty("Accept", "application/vnd.github+json")
            val arr = JSONArray(c.inputStream.bufferedReader().readText())
            var best: Info? = null
            for (i in 0 until arr.length()) {
                val r = arr.getJSONObject(i)
                if (r.optBoolean("draft")) continue
                val tag = r.getString("tag_name")
                if (!tag.startsWith("$prefix-")) continue
                val assets = r.getJSONArray("assets")
                for (j in 0 until assets.length()) {
                    val a = assets.getJSONObject(j)
                    if (a.getString("name") == asset && (best == null || tagNum(tag) > tagNum(best.tag))) {
                        best = Info(tag, a.getString("browser_download_url"))
                    }
                }
            }
            best?.takeIf { tagNum(it.tag) > installedNum(context) }
        } catch (_: Exception) {
            null
        }
    }

    /** Tải về rồi mở màn hình cài đặt của hệ thống. onProgress nhận % (hoặc -1 nếu lỗi). */
    suspend fun downloadAndInstall(context: Context, info: Info, onProgress: (Int) -> Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            Toast.makeText(context, "Hãy cho phép app cài ứng dụng, rồi bấm Cập nhật lại", Toast.LENGTH_LONG).show()
            context.startActivity(
                Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
            onProgress(-1)
            return
        }
        val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.cacheDir
        val file = File(dir, "update-${info.tag}.apk")
        if (file.exists()) file.delete()
        val dm = context.getSystemService(DownloadManager::class.java)
        val id = dm.enqueue(
            DownloadManager.Request(Uri.parse(info.url))
                .setTitle("Đang tải ${info.tag}")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationUri(Uri.fromFile(file))
        )
        var ok = false
        while (true) {
            delay(600)
            var status = -1
            var done = 0L
            var total = 0L
            dm.query(DownloadManager.Query().setFilterById(id)).use {
                if (it.moveToFirst()) {
                    status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                    done = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
                    total = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
                }
            }
            if (status == DownloadManager.STATUS_SUCCESSFUL) { ok = true; break }
            if (status == DownloadManager.STATUS_FAILED || status == -1) break
            if (total > 0) onProgress((done * 100 / total).toInt())
        }
        if (!ok) {
            Toast.makeText(context, "Tải thất bại, kiểm tra mạng", Toast.LENGTH_LONG).show()
            onProgress(-1)
            return
        }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.update", file)
        context.startActivity(
            Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        )
        onProgress(-1)
    }
}

/** Dòng báo "Có bản mới", chỉ hiện khi có bản mới hơn bản đang cài. */
@Composable
fun UpdateBanner(prefix: String, asset: String) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var info by remember { mutableStateOf<SelfUpdater.Info?>(null) }
    var progress by remember { mutableIntStateOf(-1) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { info = SelfUpdater.check(context, prefix, asset) }
    val i = info ?: return
    Spacer(modifier = Modifier.height(8.dp))
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(Color(0xFFFFF3E0))
            .clickable(enabled = !busy) {
                busy = true
                scope.launch {
                    SelfUpdater.downloadAndInstall(context, i) { progress = it }
                    busy = false
                    progress = -1
                }
            }
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            if (busy) (if (progress >= 0) "Đang tải bản mới... $progress%" else "Đang tải bản mới...")
            else "Có bản mới ${i.tag}. Chạm để cập nhật",
            fontSize = 14.sp,
            fontWeight = FontWeight.Medium,
            color = Color(0xFFE65100),
            modifier = Modifier.weight(1f)
        )
    }
}
