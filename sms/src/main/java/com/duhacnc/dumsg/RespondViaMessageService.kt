package com.duhacnc.dumsg

import android.app.Service
import android.content.Intent
import android.os.IBinder

/** Trả lời nhanh bằng tin nhắn khi từ chối cuộc gọi đến (yêu cầu của ứng dụng nhắn tin mặc định). */
class RespondViaMessageService : Service() {

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val number = intent?.data?.schemeSpecificPart?.substringBefore('?')?.trim()
        val text = intent?.getStringExtra(Intent.EXTRA_TEXT)
        if (!number.isNullOrBlank() && !text.isNullOrBlank()) {
            SmsRepo.sendSms(this, number, text, SmsRepo.defaultSubId())
        }
        stopSelf(startId)
        return START_NOT_STICKY
    }
}
