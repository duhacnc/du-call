package com.example.callapp

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.telecom.Call
import android.telecom.InCallService
import androidx.core.app.NotificationCompat

/**
 * Hệ thống (Telecom) gắn service này vào khi app là ứng dụng điện thoại mặc định.
 * Mọi cuộc gọi đến/đi đều đi qua đây.
 */
class CallService : InCallService() {

    private val callback = object : Call.Callback() {
        override fun onStateChanged(call: Call, state: Int) {
            CallManager.tick++
            if (state != Call.STATE_RINGING) cancelIncoming()
        }

        override fun onDetailsChanged(call: Call, details: Call.Details) {
            CallManager.tick++
        }
    }

    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        CallManager.service = this
        call.registerCallback(callback)
        CallManager.calls.add(call)
        CallManager.tick++
        if (call.state == Call.STATE_RINGING) showIncoming(call)
        openUi()
    }

    override fun onCallRemoved(call: Call) {
        super.onCallRemoved(call)
        call.unregisterCallback(callback)
        CallManager.calls.remove(call)
        CallManager.tick++
        cancelIncoming()
        if (CallManager.calls.isEmpty()) CallManager.service = null
    }

    private fun uiIntent() = Intent(this, InCallActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)

    private fun openUi() {
        try {
            startActivity(uiIntent())
        } catch (_: Exception) {
            // Bị chặn mở từ nền: với cuộc gọi đến đã có thông báo full-screen.
        }
    }

    private fun showIncoming(call: Call) {
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "Cuộc gọi đến", NotificationManager.IMPORTANCE_HIGH)
            )
        }
        val pi = PendingIntent.getActivity(
            this, 0, uiIntent(),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val number = call.details.handle?.schemeSpecificPart.orEmpty()
        val title = lookupName(this, number) ?: number.ifBlank { "Số ẩn" }
        val n = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle(title)
            .setContentText("Cuộc gọi đến")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setOngoing(true)
            .setContentIntent(pi)
            .setFullScreenIntent(pi, true)
            .build()
        try {
            nm.notify(NOTIFICATION_ID, n)
        } catch (_: SecurityException) {
        }
    }

    private fun cancelIncoming() {
        getSystemService(NotificationManager::class.java).cancel(NOTIFICATION_ID)
    }

    companion object {
        private const val CHANNEL_ID = "incoming_call"
        private const val NOTIFICATION_ID = 1001
    }
}
