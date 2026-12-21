package com.duhacnc.dumsg

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.io.File

/** Kết quả gửi MMS: chuyển sang Đã gửi hoặc Lỗi. */
class MmsSentReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val rowId = intent.data?.lastPathSegment?.toLongOrNull() ?: return
        MmsRepo.setBox(context, rowId, if (resultCode == Activity.RESULT_OK) 2 else 5)
        intent.getStringExtra("file")?.let { try { File(it).delete() } catch (_: Exception) {} }
    }
}
