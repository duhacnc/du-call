package com.duhacnc.duphone

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Nút Trả lời / Từ chối trên thông báo cuộc gọi đến. */
class CallActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            "com.duhacnc.duphone.ANSWER" -> {
                CallManager.answer()
                try {
                    context.startActivity(
                        Intent(context, InCallActivity::class.java)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    )
                } catch (_: Exception) {
                }
            }
            "com.duhacnc.duphone.DECLINE" -> CallManager.hangupOrReject()
        }
    }
}
