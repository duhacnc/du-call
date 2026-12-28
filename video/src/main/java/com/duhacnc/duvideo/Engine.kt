package com.duhacnc.duvideo

import android.app.Application
import android.content.Context
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

data class Meta(val url: String, val title: String, val thumb: String?, val duration: Int, val uploader: String)

/** Bọc yt-dlp (chạy ngay trong máy). */
object Engine {
    val ready = CompletableDeferred<Boolean>()
    val status = MutableStateFlow("Đang chuẩn bị bộ tải…")
    private const val PREF = "engine"

    fun init(app: Application) {
        CoroutineScope(SupervisorJob() + Dispatchers.IO).launch {
            try {
                YoutubeDL.getInstance().init(app)
                FFmpeg.getInstance().init(app)
                ready.complete(true)
                status.value = "Sẵn sàng"
                val last = app.getSharedPreferences(PREF, Context.MODE_PRIVATE).getLong("lastUpdate", 0L)
                // Trang web hay đổi, yt-dlp cần cập nhật thường xuyên: tự cập nhật nếu quá 2 ngày
                if (System.currentTimeMillis() - last > 2L * 24 * 3600 * 1000) update(app)
            } catch (e: Throwable) {
                status.value = "Lỗi khởi tạo bộ tải: ${e.message ?: e.javaClass.simpleName}"
                ready.complete(false)
            }
        }
    }

    suspend fun update(ctx: Context): String = withContext(Dispatchers.IO) {
        try {
            status.value = "Đang cập nhật bộ tải…"
            val st: Any? = YoutubeDL.getInstance().updateYoutubeDL(ctx)
            ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putLong("lastUpdate", System.currentTimeMillis()).apply()
            val msg = if (st.toString().contains("DONE")) "Đã cập nhật bộ tải lên bản mới" else "Bộ tải đã là bản mới nhất"
            status.value = msg
            msg
        } catch (e: Throwable) {
            val msg = "Không cập nhật được (cần mạng): ${e.message ?: e.javaClass.simpleName}"
            status.value = "Sẵn sàng"
            msg
        }
    }

    suspend fun info(url: String): Meta {
        if (!ready.await()) throw IllegalStateException(status.value)
        return withContext(Dispatchers.IO) {
            val i = YoutubeDL.getInstance().getInfo(url)
            Meta(
                url,
                i.title ?: "Video",
                i.thumbnail,
                i.duration,
                i.uploader ?: ""
            )
        }
    }

    /** Tải về thư mục tạm, trả về file kết quả. */
    suspend fun download(ctx: Context, job: Job, onProgress: (Float, Long) -> Unit): File = withContext(Dispatchers.IO) {
        if (!ready.await()) throw IllegalStateException(status.value)
        val dir = File(ctx.cacheDir, "dl/${job.id}").apply { deleteRecursively(); mkdirs() }
        val req = YoutubeDLRequest(job.url)
        req.addOption("--no-playlist")
        req.addOption("--no-mtime")
        req.addOption("-o", dir.absolutePath + "/%(title).80B.%(ext)s")
        if (job.quality == "mp3") {
            req.addOption("-f", "bestaudio/best")
            req.addOption("-x")
            req.addOption("--audio-format", "mp3")
            req.addOption("--audio-quality", "0")
        } else {
            val h = job.quality.toIntOrNull()
            val f = if (h == null) "bv*+ba/b" else "bv*[height<=$h]+ba/b[height<=$h]/b"
            req.addOption("-f", f)
            req.addOption("-S", "vcodec:h264,acodec:m4a")
            req.addOption("--merge-output-format", "mp4")
        }
        YoutubeDL.getInstance().execute(req, job.id) { progress, eta, _ -> onProgress(progress, eta) }
        dir.listFiles()?.filter { it.isFile && !it.name.endsWith(".part") && !it.name.endsWith(".ytdl") }
            ?.maxByOrNull { it.length() }
            ?: throw IllegalStateException("Không thấy file sau khi tải")
    }

    fun cancel(id: String) {
        try { YoutubeDL.getInstance().destroyProcessById(id) } catch (_: Throwable) { }
    }
}
