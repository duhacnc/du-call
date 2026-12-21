package com.duhacnc.dumsg

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Kết quả tải MMS về máy. */
class MmsDownloadedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val row = intent.getLongExtra("row", -1L)
        val file = intent.getStringExtra("file") ?: return
        val sub = intent.getIntExtra("sub", -1)
        if (row < 0) return
        val ok = resultCode == Activity.RESULT_OK
        val pending = goAsync()
        val app = context.applicationContext
        Thread {
            try {
                MmsRepo.finishDownload(app, row, file, ok, sub)
            } catch (_: Throwable) {
            } finally {
                pending.finish()
            }
        }.start()
    }
}
