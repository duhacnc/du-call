package com.duhacnc.duhub

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat

/** Mỗi vài giờ tự kiểm tra bản mới của các app và báo bằng thông báo. */
object UpdateCheck {
    private const val EVERY_MS = 6 * 60 * 60 * 1000L
    private const val CHANNEL = "hub_updates"

    private fun pi(c: Context) = PendingIntent.getBroadcast(
        c, 11, Intent(c, UpdateCheckReceiver::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    fun schedule(c: Context, delayMs: Long = EVERY_MS) {
        try {
            c.getSystemService(AlarmManager::class.java)
                .setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + delayMs, pi(c))
        } catch (_: Exception) {
        }
    }

    /** Trả về danh sách tên app đang có bản mới. */
    fun pendingApps(c: Context): List<String> {
        val r = fetchLatest() ?: return emptyList()
        return APPS.filter { app ->
            isInstalled(c, app.pkg) && run {
                val saved = installedTag(c, app.pkg) ?: prefs(c).getString("tag_${app.pkg}", null)
                val latest = r.assets[app.asset]?.tag
                latest != null && tagNum(latest) > tagNum(saved)
            }
        }.map { it.title }
    }

    fun notifyUpdates(c: Context, names: List<String>) {
        val nm = c.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Bản cập nhật mới", NotificationManager.IMPORTANCE_DEFAULT))
        }
        val open = PendingIntent.getActivity(
            c, 12, Intent(c, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val n = NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle("Có bản mới: " + names.joinToString(", "))
            .setContentText("Mở Du Hub và bấm Cập nhật tất cả")
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        try { nm.notify(4242, n) } catch (_: Exception) {}
    }
}

class UpdateCheckReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            UpdateCheck.schedule(app, 60_000L)
            return
        }
        val pending = goAsync()
        Thread {
            try {
                val names = UpdateCheck.pendingApps(app)
                if (names.isNotEmpty()) UpdateCheck.notifyUpdates(app, names)
            } catch (_: Exception) {
            } finally {
                UpdateCheck.schedule(app)
                pending.finish()
            }
        }.start()
    }
}
