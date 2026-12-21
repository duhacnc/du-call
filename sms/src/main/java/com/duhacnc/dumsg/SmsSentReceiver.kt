package com.duhacnc.dumsg

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Nhận kết quả gửi từ hệ thống và cập nhật trạng thái tin nhắn. */
class SmsSentReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val uri = intent.data ?: return
        if (resultCode == Activity.RESULT_OK) {
            SmsRepo.updateTypeIf(context, uri, SmsRepo.TYPE_OUTBOX, SmsRepo.TYPE_SENT)
        } else {
            SmsRepo.setType(context, uri, SmsRepo.TYPE_FAILED)
        }
    }
}
