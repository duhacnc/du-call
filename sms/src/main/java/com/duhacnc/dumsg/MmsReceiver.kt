package com.duhacnc.dumsg

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.telephony.SubscriptionManager

/** Nhận thông báo có MMS mới (WAP push) khi là ứng dụng nhắn tin mặc định. */
class MmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.type != "application/vnd.wap.mms-message") return
        val data = intent.getByteArrayExtra("data") ?: return
        val subId = intent.getIntExtra(
            SubscriptionManager.EXTRA_SUBSCRIPTION_INDEX,
            intent.getIntExtra("subscription", -1)
        )
        val pending = goAsync()
        val app = context.applicationContext
        Thread {
            try {
                MmsRepo.handlePush(app, data, subId)
            } catch (_: Throwable) {
            } finally {
                pending.finish()
            }
        }.start()
    }
}
