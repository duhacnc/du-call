package com.duhacnc.dumsg

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import android.telephony.SubscriptionManager

/** Nhận tin nhắn đến khi app là ứng dụng nhắn tin mặc định. */
class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_DELIVER_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        val first = messages[0]
        val address = first.displayOriginatingAddress ?: first.originatingAddress ?: return
        val body = messages.joinToString("") { it.displayMessageBody ?: "" }
        val subId = intent.getIntExtra(
            SubscriptionManager.EXTRA_SUBSCRIPTION_INDEX,
            intent.getIntExtra("subscription", -1)
        )

        // Đang xem đúng cuộc trò chuyện này thì không cần báo và đánh dấu đã đọc luôn
        val knownThread = SmsRepo.getThreadId(context, address)
        val viewing = knownThread > 0L && AppState.openThreadId == knownThread
        val blockedSender = MsgExtras.isBlocked(context, address)

        val threadId = SmsRepo.insertIncoming(
            context = context,
            address = address,
            body = body,
            dateSent = first.timestampMillis,
            subId = subId,
            read = viewing || blockedSender
        )
        if (!viewing && !blockedSender) {
            val name = SmsRepo.lookupName(context, address)
            Notifier.showIncoming(context, address, name, body, if (threadId > 0L) threadId else knownThread)
        }
    }
}
