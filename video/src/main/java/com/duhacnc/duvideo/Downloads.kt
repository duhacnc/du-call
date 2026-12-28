package com.duhacnc.duvideo

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Environment
import android.os.IBinder
import android.provider.MediaStore
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

data class Job(
    val id: String,
    val url: String,
    val title: String,
    val thumb: String?,
    val quality: String,
    val state: String = "queued", // queued | downloading | saving | done | error | cancelled
    val progress: Float = 0f,
    val message: String = "",
    val uri: String? = null,
    val time: Long = System.currentTimeMillis()
) {
    val active get() = state == "queued" || state == "downloading" || state == "saving"
    val audio get() = quality == "mp3"
}

object Downloads {
    val jobs = MutableStateFlow<List<Job>>(emptyList())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val gate = Semaphore(2)
    private const val PREF = "history"

    private fun update(id: String, f: (Job) -> Job) {
        jobs.value = jobs.value.map { if (it.id == id) f(it) else it }
    }

    fun load(ctx: Context) {
        try {
            val s = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString("jobs", "[]") ?: "[]"
            val a = JSONArray(s)
            val list = mutableListOf<Job>()
            for (i in 0 until a.length()) {
                val o = a.getJSONObject(i)
                list += Job(
                    o.getString("id"), o.getString("url"), o.getString("title"), o.optString("thumb").ifBlank { null },
                    o.getString("quality"), o.getString("state"), 1f, o.optString("message"),
                    o.optString("uri").ifBlank { null }, o.optLong("time")
                ).let { if (it.active) it.copy(state = "error", message = "Bị gián đoạn") else it }
            }
            jobs.value = list
        } catch (_: Exception) { }
    }

    private fun save(ctx: Context) {
        val a = JSONArray()
        jobs.value.filter { !it.active }.take(60).forEach {
            a.put(JSONObject().put("id", it.id).put("url", it.url).put("title", it.title).put("thumb", it.thumb ?: "")
                .put("quality", it.quality).put("state", it.state).put("message", it.message)
                .put("uri", it.uri ?: "").put("time", it.time))
        }
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putString("jobs", a.toString()).apply()
    }

    fun remove(ctx: Context, id: String) {
        jobs.value = jobs.value.filter { it.id != id }
        save(ctx)
    }

    fun clearFinished(ctx: Context) {
        jobs.value = jobs.value.filter { it.active }
        save(ctx)
    }

    fun cancel(id: String) {
        update(id) { it.copy(state = "cancelled", message = "Đã hủy") }
        Engine.cancel(id)
    }

    fun start(ctx: Context, meta: Meta, quality: String) {
        val app = ctx.applicationContext
        val job = Job(UUID.randomUUID().toString(), meta.url, meta.title, meta.thumb, quality)
        jobs.value = listOf(job) + jobs.value
        ContextCompat.startForegroundService(app, Intent(app, DownloadService::class.java))
        scope.launch {
            gate.withPermit {
                if (jobs.value.firstOrNull { it.id == job.id }?.state == "cancelled") return@withPermit
                update(job.id) { it.copy(state = "downloading", message = "Đang tải…") }
                try {
                    val file = Engine.download(app, job) { p, eta ->
                        update(job.id) { j ->
                            if (j.state == "cancelled") j
                            else j.copy(progress = (p / 100f).coerceIn(0f, 1f), message = if (eta > 0) "Còn khoảng ${eta}s" else "Đang tải…")
                        }
                    }
                    if (jobs.value.firstOrNull { it.id == job.id }?.state == "cancelled") return@withPermit
                    update(job.id) { it.copy(state = "saving", message = "Đang lưu vào máy…", progress = 1f) }
                    val uri = saveToMedia(app, file, job.audio)
                    file.parentFile?.deleteRecursively()
                    update(job.id) { it.copy(state = "done", message = if (job.audio) "Đã lưu vào Nhạc/DuVideo" else "Đã lưu vào Phim/DuVideo", uri = uri.toString()) }
                } catch (e: Throwable) {
                    if (jobs.value.firstOrNull { it.id == job.id }?.state != "cancelled") {
                        update(job.id) { it.copy(state = "error", message = friendly(e)) }
                    }
                } finally {
                    save(app)
                }
            }
        }
    }

    private fun friendly(e: Throwable): String {
        val m = e.message ?: e.javaClass.simpleName
        return when {
            m.contains("Sign in", true) || m.contains("confirm you", true) -> "YouTube đang yêu cầu đăng nhập/xác minh. Thử Cập nhật bộ tải rồi tải lại."
            m.contains("Unsupported URL", true) -> "Link này chưa được hỗ trợ."
            m.contains("Private", true) || m.contains("login", true) -> "Video riêng tư hoặc cần đăng nhập, không tải được."
            m.contains("HTTP Error 403", true) -> "Trang web từ chối (403). Thử Cập nhật bộ tải rồi tải lại."
            else -> m.take(200)
        }
    }

    private fun saveToMedia(ctx: Context, src: File, audio: Boolean): Uri {
        val ext = src.extension.lowercase()
        val mime = when (ext) {
            "mp4" -> "video/mp4"; "webm" -> "video/webm"; "mkv" -> "video/x-matroska"
            "mp3" -> "audio/mpeg"; "m4a" -> "audio/mp4"; "opus", "ogg" -> "audio/ogg"
            else -> if (audio) "audio/mpeg" else "video/mp4"
        }
        val isAudio = mime.startsWith("audio")
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, src.name)
            put(MediaStore.MediaColumns.MIME_TYPE, mime)
            put(
                MediaStore.MediaColumns.RELATIVE_PATH,
                (if (isAudio) Environment.DIRECTORY_MUSIC else Environment.DIRECTORY_MOVIES) + "/DuVideo"
            )
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val collection = if (isAudio) MediaStore.Audio.Media.EXTERNAL_CONTENT_URI else MediaStore.Video.Media.EXTERNAL_CONTENT_URI
        val resolver = ctx.contentResolver
        val uri = resolver.insert(collection, values) ?: throw IllegalStateException("Không tạo được file trong máy")
        resolver.openOutputStream(uri)?.use { out -> src.inputStream().use { it.copyTo(out) } }
        resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
        return uri
    }
}

/** Giữ tiến trình sống và hiện thông báo khi đang tải. */
class DownloadService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var collecting = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val nm = getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel("dl") == null) {
            nm.createNotificationChannel(NotificationChannel("dl", "Đang tải video", NotificationManager.IMPORTANCE_LOW))
        }
        fun build(text: String, progress: Int?): Notification =
            NotificationCompat.Builder(this, "dl")
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle("Du Tải Video")
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(
                    android.app.PendingIntent.getActivity(
                        this, 0, Intent(this, MainActivity::class.java),
                        android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT
                    )
                )
                .apply { if (progress != null) setProgress(100, progress, false) }
                .build()
        ServiceCompat.startForeground(this, 3001, build("Đang chuẩn bị…", null), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        if (collecting) return START_NOT_STICKY
        collecting = true
        scope.launch {
            Downloads.jobs.collect { list ->
                val act = list.filter { it.active }
                if (act.isEmpty()) {
                    stopForeground(STOP_FOREGROUND_REMOVE)
                    stopSelf()
                } else {
                    val j = act.first()
                    nm.notify(3001, build("${act.size} video: ${j.title.take(40)}", (j.progress * 100).toInt()))
                }
            }
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }
}
