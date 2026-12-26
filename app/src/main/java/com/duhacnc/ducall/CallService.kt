package com.duhacnc.ducall

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.InCallService
import androidx.core.app.NotificationCompat
import android.provider.Settings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

class CallService : InCallService() {

    companion object {
        private const val CHANNEL_ID = "incoming_call_v2"
        private const val NOTIF_ID = 1001
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var bubble: CallBubble? = null
    private var incomingOverlay: IncomingCallOverlay? = null

    override fun onCreate() {
        super.onCreate()
        CallManager.inCallService = this
        createNotificationChannel()

        val bubble = CallBubble(this)
        this.bubble = bubble
        val overlay = IncomingCallOverlay(this)
        incomingOverlay = overlay
        scope.launch {
            combine(CallManager.uiState, CallManager.inCallVisible) { s, v -> s to v }.collect { (s, v) ->
                val ringingNow = s.hasCall && s.state == Call.STATE_RINGING && !v
                if (ringingNow && Settings.canDrawOverlays(this@CallService)) {
                    overlay.show(s.contactName ?: s.number.ifBlank { "Số không xác định" }, if (s.contactName != null) s.number else "")
                } else {
                    overlay.hide()
                }
                val show = s.hasCall && !v && s.state != Call.STATE_RINGING &&
                    s.state != Call.STATE_DISCONNECTED && Settings.canDrawOverlays(this@CallService)
                if (show) {
                    bubble.show()
                    bubble.update(s)
                } else {
                    bubble.hide()
                }
            }
        }
        scope.launch {
            while (true) {
                delay(1000L)
                bubble.tick()
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        scope.cancel()
        bubble?.hide()
        incomingOverlay?.hide()
        if (CallManager.inCallService == this) {
            CallManager.inCallService = null
        }
    }

    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        // Số bị chặn: từ chối ngay, không đổ chuông.
        if (CallManager.getCallState(call) == Call.STATE_RINGING) {
            val num = call.details?.handle?.schemeSpecificPart ?: ""
            if (CallExtras.isBlocked(this, num)) {
                try { call.reject(false, null) } catch (_: Exception) {}
                return
            }
        }
        CallManager.setCall(call)

        val intent = Intent(this, InCallActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }

        // Luôn có thông báo để người dùng chạm vào mở màn hình cuộc gọi, kể cả cuộc gọi đi
        // do app khác (ví dụ app giao hàng) bấm gọi và hệ thống chặn mở màn hình từ nền.
        val ringing = CallManager.getCallState(call) == Call.STATE_RINGING
        showCallNotification(call, intent, ringing)
        try {
            startActivity(intent)
        } catch (_: Exception) {
            // Bị chặn mở từ nền: người dùng sẽ thấy thông báo full-screen / chạm vào thông báo
        }
    }

    override fun onCallRemoved(call: Call) {
        super.onCallRemoved(call)
        val nm = getSystemService(NotificationManager::class.java)
        nm.cancel(NOTIF_ID)
        CallManager.removeCall(call)
    }

    @Deprecated("Deprecated in Java")
    override fun onCallAudioStateChanged(audioState: CallAudioState) {
        super.onCallAudioStateChanged(audioState)
        CallManager.updateAudioState(audioState)
    }

    private fun showCallNotification(call: Call, fullScreenIntent: Intent, ringing: Boolean) {
        val number = call.details?.handle?.schemeSpecificPart ?: "Số không xác định"
        val name = TelecomHelper.lookupContactName(this, number)
            ?: CallExtras.numberLabel(this, number)?.let { "$it · $number" } ?: number

        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val answerPi = PendingIntent.getBroadcast(
            this, 1, Intent("com.duhacnc.ducall.ANSWER").setPackage(packageName),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val declinePi = PendingIntent.getBroadcast(
            this, 2, Intent("com.duhacnc.ducall.DECLINE").setPackage(packageName),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle(if (ringing) "Cuộc gọi đến" else "Đang gọi")
            .setContentText(name)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setContentIntent(pendingIntent)
        if (ringing) {
            val person = androidx.core.app.Person.Builder().setName(name).setImportant(true).build()
            builder.setStyle(NotificationCompat.CallStyle.forIncomingCall(person, declinePi, answerPi))
                .setFullScreenIntent(pendingIntent, true)
        } else {
            builder.setStyle(NotificationCompat.BigTextStyle().bigText(name))
                .addAction(0, "Kết thúc", declinePi)
        }
        val notification = builder.build()

        val nm = getSystemService(NotificationManager::class.java)
        nm.notify(NOTIF_ID, notification)
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Cuộc gọi đến",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Hiển thị thông báo khi có cuộc gọi đến"
                setSound(null, null)
                enableVibration(false)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }
}
