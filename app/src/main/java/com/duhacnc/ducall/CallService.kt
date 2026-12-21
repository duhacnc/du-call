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

class CallService : InCallService() {

    companion object {
        private const val CHANNEL_ID = "incoming_call_channel"
        private const val NOTIF_ID = 1001
    }

    override fun onCreate() {
        super.onCreate()
        CallManager.inCallService = this
        createNotificationChannel()
    }

    override fun onDestroy() {
        super.onDestroy()
        if (CallManager.inCallService == this) {
            CallManager.inCallService = null
        }
    }

    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        CallManager.setCall(call)

        val intent = Intent(this, InCallActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }

        if (CallManager.getCallState(call) == Call.STATE_RINGING) {
            showIncomingCallNotification(call, intent)
        }
        startActivity(intent)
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

    private fun showIncomingCallNotification(call: Call, fullScreenIntent: Intent) {
        val number = call.details?.handle?.schemeSpecificPart ?: "Số không xác định"
        val name = TelecomHelper.lookupContactName(this, number) ?: number

        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle("Cuộc gọi đến")
            .setContentText(name)
            .setStyle(NotificationCompat.BigTextStyle().bigText(name))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setOngoing(true)
            .setFullScreenIntent(pendingIntent, true)
            .build()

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
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }
}
