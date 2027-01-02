package com.duhacnc.ducall

import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.FileProvider
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.os.Environment
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class RecordingFileItem(
    val name: String,
    val path: String,
    val sizeKb: Long,
    val lastModified: Long,
    val durationMs: Long = -1L,
    val source: String = ""
) {
    /** "30 giây", "1 phút 18 giây"; rỗng nếu chưa đọc được */
    val durationText: String get() = CallRecorder.formatDuration(durationMs)
}

/**
 * Ghi âm cuộc gọi bằng MediaRecorder riêng — KHÔNG phát câu thông báo tới đầu dây bên kia.
 * Tự động hạ nguồn thu âm (VOICE_CALL -> VOICE_COMMUNICATION -> MIC) nếu máy Android chặn.
 */
object CallRecorder {
    private var recorder: MediaRecorder? = null
    private var player: MediaPlayer? = null
    private var currentFile: File? = null
    /** Đường dẫn bản ghi đang phát (để giao diện đổi biểu tượng nghe/dừng) */
    var playingPath by mutableStateOf<String?>(null)
        private set
    var isRecording: Boolean = false
        private set

    private fun getDir(context: Context): File {
        val base = context.getExternalFilesDir(Environment.DIRECTORY_MUSIC) ?: context.filesDir
        val dir = File(base, "DuCallRecordings")
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    @Suppress("DEPRECATION")
    fun startRecording(
        context: Context,
        phoneNumber: String,
        preferredSource: String = "voice_call",
        format: String = "m4a"
    ): Boolean {
        if (isRecording) return true
        val safeNumber = phoneNumber.replace(Regex("[^0-9+]"), "").ifBlank { "khong_xac_dinh" }
        val now = Date()
        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(now)
        val ext = if (format == "3gp") "3gp" else "m4a"
        // Thứ tự cuộc gọi trong ngày: 001, 002, ...
        val day = SimpleDateFormat("yyyyMMdd", Locale.US).format(now)
        val sp = context.getSharedPreferences("du_call_rec", Context.MODE_PRIVATE)
        val seq = (if (sp.getString("day", "") == day) sp.getInt("seq", 0) else 0) + 1
        sp.edit().putString("day", day).putInt("seq", seq).apply()
        val outputFile = File(getDir(context), "DuCall_${safeNumber}_${stamp}_${String.format(Locale.US, "%03d", seq)}.$ext")

        val sources = buildList {
            when (preferredSource) {
                "voice_communication" -> add(MediaRecorder.AudioSource.VOICE_COMMUNICATION)
                "mic" -> add(MediaRecorder.AudioSource.MIC)
                else -> add(MediaRecorder.AudioSource.VOICE_CALL)
            }
            add(MediaRecorder.AudioSource.VOICE_COMMUNICATION)
            add(MediaRecorder.AudioSource.MIC)
        }.distinct()

        return begin(context.applicationContext, outputFile, ext, sources, 0)
    }

    private val handler = android.os.Handler(android.os.Looper.getMainLooper())

    private fun label(src: Int) = when (src) {
        MediaRecorder.AudioSource.VOICE_CALL -> "Tiếng cuộc gọi (cả hai bên)"
        MediaRecorder.AudioSource.VOICE_COMMUNICATION -> "Micro cuộc gọi"
        else -> if (CallManager.uiState.value.audioRoute == android.telecom.CallAudioState.ROUTE_BLUETOOTH)
            "Micro tai nghe (chỉ thu giọng bạn)" else "Micro máy (hãy bật loa ngoài để thu người kia)"
    }

    /** Thử lần lượt các nguồn thu từ vị trí [from]; ghi lại nguồn nào đang dùng. */
    private fun begin(context: Context, outputFile: File, ext: String, sources: List<Int>, from: Int): Boolean {
        for (i in from until sources.size) {
            val src = sources[i]
            try {
                val mr = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(context) else MediaRecorder()
                mr.setAudioSource(src)
                if (ext == "3gp") {
                    mr.setOutputFormat(MediaRecorder.OutputFormat.THREE_GPP)
                    mr.setAudioEncoder(MediaRecorder.AudioEncoder.AMR_NB)
                } else {
                    mr.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                    mr.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                    mr.setAudioEncodingBitRate(64000)
                    mr.setAudioSamplingRate(16000)
                }
                // Đang dùng tai nghe Bluetooth: thu bằng micro của tai nghe (nếu máy cho phép)
                if (CallManager.uiState.value.audioRoute == android.telecom.CallAudioState.ROUTE_BLUETOOTH && src != MediaRecorder.AudioSource.VOICE_CALL) {
                    try {
                        val am = context.getSystemService(android.media.AudioManager::class.java)
                        am.getDevices(android.media.AudioManager.GET_DEVICES_INPUTS)
                            .firstOrNull { it.type == android.media.AudioDeviceInfo.TYPE_BLUETOOTH_SCO }
                            ?.let { mr.setPreferredDevice(it) }
                    } catch (_: Exception) {}
                }
                mr.setOutputFile(outputFile.absolutePath)
                mr.prepare()
                mr.start()
                recorder = mr
                currentFile = outputFile
                isRecording = true
                context.getSharedPreferences("du_call_rec", Context.MODE_PRIVATE).edit()
                    .putString("src_" + outputFile.name, label(src)).apply()
                CallTrace.add(context, "Ghi âm bằng nguồn: ${label(src)}")
                // Nhiều máy (ColorOS...) vẫn "ghi được" nguồn cuộc gọi nhưng toàn im lặng:
                // kiểm tra mức âm sau vài giây, nếu bằng 0 thì đổi sang nguồn kế tiếp.
                if (i < sources.size - 1) {
                    handler.postDelayed({ try { mr.maxAmplitude } catch (_: Exception) {} }, 800)
                    var zero1 = false
                    handler.postDelayed({
                        if (recorder === mr && isRecording) zero1 = (try { mr.maxAmplitude } catch (_: Exception) { 1 }) == 0
                    }, 3500)
                    // Phải im lặng hoàn toàn ở cả hai lần đo (tránh đổi nhầm khi hai bên đang chưa nói)
                    handler.postDelayed({
                        if (recorder === mr && isRecording && zero1 &&
                            (try { mr.maxAmplitude } catch (_: Exception) { 1 }) == 0
                        ) switchSource(context, outputFile, ext, sources, i + 1)
                    }, 8000)
                }
                return true
            } catch (_: Exception) {
                try { outputFile.delete() } catch (_: Exception) {}
            }
        }
        return false
    }

    private fun switchSource(context: Context, outputFile: File, ext: String, sources: List<Int>, next: Int) {
        CallTrace.add(context, "Nguồn thu toàn im lặng, đổi sang nguồn kế tiếp")
        val old = recorder
        try { old?.stop() } catch (_: Exception) {}
        try { old?.reset(); old?.release() } catch (_: Exception) {}
        recorder = null
        isRecording = false
        try { outputFile.delete() } catch (_: Exception) {}
        begin(context, outputFile, ext, sources, next)
    }

    fun stopRecording(context: Context) {
        if (!isRecording && recorder == null) return
        try {
            recorder?.stop()
        } catch (_: Exception) {
            // Cuộc gọi quá ngắn hoặc không thu được âm: bỏ file hỏng để không bị "không đọc được"
            try { currentFile?.let { if (it.length() < 4096) it.delete() } } catch (_: Exception) {}
        } finally {
            currentFile = null
            try {
                recorder?.reset()
                recorder?.release()
            } catch (_: Exception) {
            }
            recorder = null
            isRecording = false
        }
    }

    private val durCache = HashMap<String, Long>()

    private fun durationOf(f: File): Long {
        val key = f.absolutePath + "|" + f.lastModified() + "|" + f.length()
        durCache[key]?.let { return it }
        return try {
            val r = android.media.MediaMetadataRetriever()
            try {
                r.setDataSource(f.absolutePath)
                val d = r.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: -1L
                if (d >= 0) durCache[key] = d
                d
            } finally { try { r.release() } catch (_: Exception) {} }
        } catch (_: Exception) { -1L }
    }

    fun formatDuration(ms: Long): String {
        if (ms < 0) return ""
        val total = (ms + 500) / 1000
        if (total < 1) return "Dưới 1 giây"
        val h = total / 3600; val m = (total % 3600) / 60; val s = total % 60
        return buildString {
            if (h > 0) append("$h giờ ")
            if (m > 0) append("$m phút ")
            if (s > 0 || (h == 0L && m == 0L)) append("$s giây")
        }.trim()
    }

    fun listRecordings(context: Context): List<RecordingFileItem> {
        val dir = getDir(context)
        return (dir.listFiles() ?: emptyArray())
            .filter { it.isFile && (it.extension.equals("m4a", true) || it.extension.equals("3gp", true)) }
            .sortedByDescending { it.lastModified() }
            .map {
                RecordingFileItem(
                    name = it.nameWithoutExtension,
                    path = it.absolutePath,
                    sizeKb = (it.length() / 1024L).coerceAtLeast(1L),
                    lastModified = it.lastModified(),
                    durationMs = if (it == currentFile) -1L else durationOf(it),
                    source = context.getSharedPreferences("du_call_rec", Context.MODE_PRIVATE).getString("src_" + it.name, "") ?: ""
                )
            }
    }

    fun deleteRecording(path: String): Boolean {
        if (playingPath == path) stopPlayback()
        return try {
            File(path).delete()
        } catch (_: Exception) {
            false
        }
    }

    fun togglePlayback(context: Context, path: String) {
        if (playingPath == path) { stopPlayback(); return }
        stopPlayback()
        val f = File(path)
        if (!f.exists() || f.length() < 1024) {
            Toast.makeText(context, "File ghi âm trống hoặc bị lỗi, không nghe được", Toast.LENGTH_LONG).show()
            return
        }
        try {
            java.io.FileInputStream(f).use { fis ->
                player = MediaPlayer().apply {
                    setAudioAttributes(
                        android.media.AudioAttributes.Builder()
                            .setUsage(android.media.AudioAttributes.USAGE_MEDIA)
                            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH).build()
                    )
                    setDataSource(fis.fd)
                    setOnCompletionListener { stopPlayback() }
                    prepare()
                    start()
                }
            }
            playingPath = path
        } catch (_: Exception) {
            stopPlayback()
            Toast.makeText(context, "Không phát được trong app, đang mở bằng ứng dụng khác", Toast.LENGTH_LONG).show()
            openExternal(context, path)
        }
    }

    private fun mimeOf(path: String) = if (path.endsWith(".3gp", true)) "audio/3gpp" else "audio/mp4"

    private fun uriOf(context: Context, path: String) =
        FileProvider.getUriForFile(context, context.packageName + ".update", File(path))

    /** Mở bằng trình phát nhạc khác trong máy. */
    fun openExternal(context: Context, path: String) {
        try {
            context.startActivity(
                Intent(Intent.ACTION_VIEW).setDataAndType(uriOf(context, path), mimeOf(path))
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            )
        } catch (_: Exception) {
            Toast.makeText(context, "Không có ứng dụng nào mở được file này", Toast.LENGTH_LONG).show()
        }
    }

    /** Chia sẻ file ghi âm. zalo = true thì gửi thẳng sang Zalo (nếu chưa cài thì mở bảng chọn ứng dụng). */
    fun share(context: Context, path: String, zalo: Boolean) {
        try {
            val send = Intent(Intent.ACTION_SEND).setType(mimeOf(path))
                .putExtra(Intent.EXTRA_STREAM, uriOf(context, path))
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            if (zalo) {
                try {
                    context.startActivity(Intent(send).setPackage("com.zing.zalo").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    return
                } catch (_: Exception) {
                    Toast.makeText(context, "Chưa cài Zalo, chọn ứng dụng khác để gửi", Toast.LENGTH_SHORT).show()
                }
            }
            context.startActivity(Intent.createChooser(send, "Chia sẻ ghi âm").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            Toast.makeText(context, "Không chia sẻ được: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    fun stopPlayback() {
        try {
            player?.stop()
        } catch (_: Exception) {
        }
        try {
            player?.release()
        } catch (_: Exception) {
        }
        player = null
        playingPath = null
    }
}
