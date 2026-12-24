package com.duhacnc.duphone

import android.content.Context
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
    val lastModified: Long
)

/**
 * Ghi âm cuộc gọi bằng MediaRecorder riêng — KHÔNG phát câu thông báo tới đầu dây bên kia.
 * Tự động hạ nguồn thu âm (VOICE_CALL -> VOICE_COMMUNICATION -> MIC) nếu máy Android chặn.
 */
object CallRecorder {
    private var recorder: MediaRecorder? = null
    private var player: MediaPlayer? = null
    private var currentPlayingPath: String? = null
    var isRecording: Boolean = false
        private set

    private fun getDir(context: Context): File {
        val base = context.getExternalFilesDir(Environment.DIRECTORY_MUSIC) ?: context.filesDir
        val dir = File(base, "DuPhoneRecordings")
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
        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.getDefault()).format(Date())
        val ext = if (format == "3gp") "3gp" else "m4a"
        val outputFile = File(getDir(context), "DuPhone_${safeNumber}_$stamp.$ext")

        val sources = buildList {
            when (preferredSource) {
                "voice_communication" -> add(MediaRecorder.AudioSource.VOICE_COMMUNICATION)
                "mic" -> add(MediaRecorder.AudioSource.MIC)
                else -> add(MediaRecorder.AudioSource.VOICE_CALL)
            }
            add(MediaRecorder.AudioSource.VOICE_COMMUNICATION)
            add(MediaRecorder.AudioSource.MIC)
        }.distinct()

        for (src in sources) {
            try {
                val mr = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    MediaRecorder(context)
                } else {
                    MediaRecorder()
                }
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
                mr.setOutputFile(outputFile.absolutePath)
                mr.prepare()
                mr.start()
                recorder = mr
                isRecording = true
                return true
            } catch (_: Exception) {
                try {
                    outputFile.delete()
                } catch (_: Exception) {
                }
            }
        }
        return false
    }

    fun stopRecording(context: Context) {
        if (!isRecording && recorder == null) return
        try {
            recorder?.stop()
        } catch (_: Exception) {
        } finally {
            try {
                recorder?.reset()
                recorder?.release()
            } catch (_: Exception) {
            }
            recorder = null
            isRecording = false
        }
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
                    lastModified = it.lastModified()
                )
            }
    }

    fun deleteRecording(path: String): Boolean {
        if (currentPlayingPath == path) stopPlayback()
        return try {
            File(path).delete()
        } catch (_: Exception) {
            false
        }
    }

    fun togglePlayback(path: String) {
        if (currentPlayingPath == path && player?.isPlaying == true) {
            stopPlayback()
            return
        }
        stopPlayback()
        try {
            player = MediaPlayer().apply {
                setDataSource(path)
                setOnCompletionListener { stopPlayback() }
                prepare()
                start()
            }
            currentPlayingPath = path
        } catch (_: Exception) {
            stopPlayback()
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
        currentPlayingPath = null
    }
}
