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

    override fun onBind(intent: Intent?): android.os.IBinder? {
        CallTrace.add(this, "Hệ thống kết nối dịch vụ cuộc gọi (bind)")
        return super.onBind(intent)
    }

    override fun onUnbind(intent: Intent?): Boolean {
        CallTrace.add(this, "Hệ thống ngắt dịch vụ cuộc gọi (unbind)")
        return super.onUnbind(intent)
    }

    override fun onCreate() {
        super.onCreate()
        CallTrace.add(this, "Dịch vụ cuộc gọi khởi động")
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
                // Canh chừng: đang đổ chuông mà thẻ nổi bị hệ thống gỡ/không hiện thì dựng lại.
                val st = CallManager.uiState.value
                if (st.hasCall && st.state == Call.STATE_RINGING && !CallManager.inCallVisible.value &&
                    Settings.canDrawOverlays(this@CallService)
                ) {
                    overlay.show(st.contactName ?: st.number.ifBlank { "Số không xác định" }, if (st.contactName != null) st.number else "")
                }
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

    private var lastNotifKey = ""

    private val callCb = object : Call.Callback() {
        override fun onStateChanged(call: Call, state: Int) { refreshNotification(call) }
        override fun onDetailsChanged(call: Call, details: Call.Details) { refreshNotification(call) }
    }

    private fun callIntent() = Intent(this, InCallActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }

    /** Số/trạng thái có thể đến muộn hơn onCallAdded, nên cập nhật lại thông báo khi đổi. */
    private fun refreshNotification(call: Call) {
        try {
            val st = CallManager.getCallState(call)
            if (st == Call.STATE_DISCONNECTED) return
            val num = call.details?.handle?.schemeSpecificPart ?: ""
            val key = "$st|$num"
            if (key == lastNotifKey) return
            lastNotifKey = key
            showCallNotification(call, callIntent(), st == Call.STATE_RINGING)
            if (st == Call.STATE_RINGING) CallTrace.add(this, "Chuyển sang đổ chuông, đã cập nhật thông báo")
        } catch (e: Exception) {
            CallTrace.add(this, "Lỗi cập nhật thông báo: ${e.javaClass.simpleName}")
        }
    }

    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        try {
            val st0 = CallManager.getCallState(call)
            // Số bị chặn: từ chối ngay, không đổ chuông.
            if (st0 == Call.STATE_RINGING) {
                val num = call.details?.handle?.schemeSpecificPart ?: ""
                if (CallExtras.isBlocked(this, num)) {
                    try { call.reject(false, null) } catch (_: Exception) {}
                    CallTrace.add(this, "Số bị chặn, đã từ chối")
                    return
                }
            }
            // Tránh bị làm phiền: không đổ chuông/rung, vẫn hiện thẻ để tự bắt máy. Số gắn nhãn "Giao hàng" vẫn đổ chuông.
            if (st0 == Call.STATE_RINGING && SettingsManager.load(this).dnd) {
                val n = call.details?.handle?.schemeSpecificPart ?: ""
                if (CallExtras.numberLabel(this, n) != "Giao hàng") {
                    try { getSystemService(android.telecom.TelecomManager::class.java).silenceRinger() } catch (_: Exception) {}
                    CallTrace.add(this, "Đang bật tránh làm phiền: đã tắt chuông")
                }
            }
            CallManager.setCall(call)
            call.registerCallback(callCb)
            RingFallback.hide(applicationContext)

            val ringing = st0 == Call.STATE_RINGING
            CallTrace.add(
                this,
                (if (ringing) "Cuộc gọi đến" else "Cuộc gọi (trạng thái $st0)") +
                    ", thẻ nổi " + (if (Settings.canDrawOverlays(this)) "được phép" else "KHÔNG được phép")
            )
            // Luôn có thông báo để người dùng chạm vào mở màn hình cuộc gọi, kể cả cuộc gọi đi
            // do app khác (ví dụ app giao hàng) bấm gọi và hệ thống chặn mở màn hình từ nền.
            val num = call.details?.handle?.schemeSpecificPart ?: ""
            lastNotifKey = "$st0|$num"
            try {
                showCallNotification(call, callIntent(), ringing)
                CallTrace.add(this, "Đã đăng thông báo")
            } catch (e: Exception) {
                CallTrace.add(this, "Đăng thông báo lỗi: ${e.javaClass.simpleName}")
            }
            try {
                startActivity(callIntent())
                CallTrace.add(this, "Đã gửi lệnh mở màn hình cuộc gọi")
            } catch (e: Exception) {
                // Bị chặn mở từ nền: người dùng sẽ thấy thẻ nổi / thông báo full-screen
                CallTrace.add(this, "Hệ thống chặn mở màn hình cuộc gọi (đã có thẻ nổi + thông báo)")
            }
        } catch (e: Exception) {
            CallTrace.add(this, "Lỗi xử lý cuộc gọi đến: ${e.javaClass.simpleName} ${e.message ?: ""}")
        }
    }

    override fun onCallRemoved(call: Call) {
        super.onCallRemoved(call)
        try { call.unregisterCallback(callCb) } catch (_: Exception) {}
        lastNotifKey = ""
        val nm = getSystemService(NotificationManager::class.java)
        nm.cancel(NOTIF_ID)
        CallManager.removeCall(call)
        CallTrace.add(this, "Cuộc gọi kết thúc")
    }

    @Deprecated("Deprecated in Java")
    override fun onCallAudioStateChanged(audioState: CallAudioState) {
        super.onCallAudioStateChanged(audioState)
        CallManager.updateAudioState(audioState)
    }

    private fun showCallNotification(call: Call, fullScreenIntent: Intent, ringing: Boolean) {
        val number = call.details?.handle?.schemeSpecificPart ?: "Số không xác định"
        val name = try {
            TelecomHelper.lookupContactName(this, number)
                ?: CallExtras.numberLabel(this, number)?.let { "$it · $number" } ?: number
        } catch (_: Exception) { number }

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
            .setOnlyAlertOnce(true)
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
