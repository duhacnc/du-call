package com.duhacnc.ducall

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/** Giữ tiến trình app luôn "nóng" để hệ thống kết nối dịch vụ cuộc gọi ngay khi có cuộc gọi đến. */
class KeepAliveService : Service() {
    companion object {
        private const val PREF = "keepalive"
        fun enabled(ctx: Context) = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getBoolean("on", true)
        fun setEnabled(ctx: Context, on: Boolean) {
            ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putBoolean("on", on).apply()
            if (on) start(ctx) else ctx.stopService(Intent(ctx, KeepAliveService::class.java))
        }
        fun start(ctx: Context) {
            if (!enabled(ctx)) return
            try { ContextCompat.startForegroundService(ctx, Intent(ctx, KeepAliveService::class.java)) } catch (_: Exception) { }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("keepalive") == null) {
            nm.createNotificationChannel(NotificationChannel("keepalive", "Giữ Du Call sẵn sàng", NotificationManager.IMPORTANCE_MIN))
        }
        val n = NotificationCompat.Builder(this, "keepalive")
            .setSmallIcon(android.R.drawable.sym_action_call)
            .setContentTitle("Du Call đang sẵn sàng nhận cuộc gọi")
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setOngoing(true)
            .setSilent(true)
            .build()
        try {
            ServiceCompat.startForeground(
                this, 2001, n,
                if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
            )
        } catch (_: Exception) { stopSelf() }
        return START_STICKY
    }
}
