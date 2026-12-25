package com.duhacnc.ducall

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.Person

/** Giả lập một cuộc gọi đến chỉ để kiểm tra thẻ nổi và thông báo (không có cuộc gọi thật). */
object CallTest {
    private const val CHANNEL_ID = "incoming_call_v2"
    private const val NOTIF_ID = 1999
    private var overlay: IncomingCallOverlay? = null

    fun run(context: Context) {
        val app = context.applicationContext
        Handler(Looper.getMainLooper()).postDelayed({
            val nm = app.getSystemService(NotificationManager::class.java)
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL_ID) == null) {
                nm.createNotificationChannel(
                    NotificationChannel(CHANNEL_ID, "Cuộc gọi đến", NotificationManager.IMPORTANCE_HIGH).apply {
                        setSound(null, null)
                        enableVibration(false)
                    }
                )
            }
            val pi = PendingIntent.getActivity(
                app, 5, Intent(app, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val person = Person.Builder().setName("Thử cuộc gọi đến").setImportant(true).build()
            val n = NotificationCompat.Builder(app, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.sym_call_incoming)
                .setContentTitle("Cuộc gọi đến (thử)")
                .setContentText("Thử cuộc gọi đến")
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(pi)
                .setFullScreenIntent(pi, true)
                .setStyle(NotificationCompat.CallStyle.forIncomingCall(person, pi, pi))
                .setTimeoutAfter(8000)
                .build()
            try { nm.notify(NOTIF_ID, n) } catch (_: Exception) {}
            if (Settings.canDrawOverlays(app)) {
                overlay?.hide()
                overlay = IncomingCallOverlay(app).also { it.show("Thử cuộc gọi đến", "0900 000 000") }
                Handler(Looper.getMainLooper()).postDelayed({ overlay?.hide(); overlay = null }, 8000)
            }
        }, 4000)
    }
}
