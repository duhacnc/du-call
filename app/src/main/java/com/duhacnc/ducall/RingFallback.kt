package com.duhacnc.ducall

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.telecom.TelecomManager
import android.telephony.TelephonyManager
import androidx.core.app.NotificationCompat

/**
 * Lưới an toàn: nếu hệ thống báo máy đang đổ chuông nhưng dịch vụ cuộc gọi của app
 * không nhận được cuộc gọi (bị ColorOS đóng băng / chậm khởi động), app tự bật thẻ
 * Trả lời / Từ chối và thông báo dự phòng, và ghi lại vào nhật ký chẩn đoán.
 */
object RingFallback {
    private const val CHANNEL = "incoming_call_v2"
    private const val NOTIF_ID = 1002
    private var overlay: IncomingCallOverlay? = null
    private var shown = false

    @SuppressLint("MissingPermission")
    fun answer(ctx: Context) {
        try { ctx.getSystemService(TelecomManager::class.java).acceptRingingCall() }
        catch (e: Exception) { CallTrace.add(ctx, "Dự phòng: không trả lời được (${e.javaClass.simpleName})") }
    }

    @SuppressLint("MissingPermission")
    fun decline(ctx: Context) {
        try { ctx.getSystemService(TelecomManager::class.java).endCall() }
        catch (e: Exception) { CallTrace.add(ctx, "Dự phòng: không từ chối được (${e.javaClass.simpleName})") }
    }

    fun show(ctx: Context, number: String) {
        if (number.isNotBlank() && CallExtras.isBlocked(ctx, number)) return
        val name = try {
            if (number.isBlank()) null else TelecomHelper.lookupContactName(ctx, number)
        } catch (_: Exception) { null }
        val title = name ?: number.ifBlank { "Số không xác định" }
        val sub = if (name != null) number else ""
        if (!shown) CallTrace.add(ctx, "DỰ PHÒNG: dịch vụ cuộc gọi chưa nhận cuộc gọi sau 1,5 giây → bật thẻ dự phòng")
        shown = true

        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(
                NotificationChannel(CHANNEL, "Cuộc gọi đến", NotificationManager.IMPORTANCE_HIGH).apply {
                    setSound(null, null); enableVibration(false)
                }
            )
        }
        fun pi(code: Int, action: String) = PendingIntent.getBroadcast(
            ctx, code, Intent(action).setPackage(ctx.packageName),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val open = PendingIntent.getActivity(
            ctx, 7, Intent(ctx, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        try {
            nm.notify(
                NOTIF_ID,
                NotificationCompat.Builder(ctx, CHANNEL)
                    .setSmallIcon(android.R.drawable.sym_call_incoming)
                    .setContentTitle("Cuộc gọi đến")
                    .setContentText(title)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setCategory(NotificationCompat.CATEGORY_CALL)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setOnlyAlertOnce(true)
                    .setTimeoutAfter(60000)
                    .setContentIntent(open)
                    .addAction(0, "Từ chối", pi(11, "com.duhacnc.ducall.FB_DECLINE"))
                    .addAction(0, "Trả lời", pi(12, "com.duhacnc.ducall.FB_ANSWER"))
                    .build()
            )
        } catch (_: Exception) { }
        if (Settings.canDrawOverlays(ctx)) {
            val ov = overlay ?: IncomingCallOverlay(ctx).also { overlay = it }
            ov.show(title, sub, { answer(ctx) }, { decline(ctx) })
        }
    }

    fun hide(ctx: Context) {
        if (!shown) return
        shown = false
        overlay?.hide()
        try { ctx.getSystemService(NotificationManager::class.java).cancel(NOTIF_ID) } catch (_: Exception) { }
    }
}

/** Nhận thông báo trạng thái điện thoại của hệ thống (không phụ thuộc dịch vụ cuộc gọi). */
class PhoneStateReceiver : BroadcastReceiver() {
    @Suppress("DEPRECATION")
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
        val app = context.applicationContext
        val st = intent.getStringExtra(TelephonyManager.EXTRA_STATE) ?: return
        val num = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER).orEmpty()
        if (st == TelephonyManager.EXTRA_STATE_RINGING) {
            CallTrace.add(app, "Hệ thống báo máy đang đổ chuông" + if (num.isNotBlank()) " ($num)" else "")
            val pr = goAsync()
            Handler(Looper.getMainLooper()).postDelayed({
                try {
                    if (!CallManager.uiState.value.hasCall) RingFallback.show(app, num)
                } catch (_: Exception) {
                } finally { pr.finish() }
            }, 1500L)
        } else {
            if (st == TelephonyManager.EXTRA_STATE_IDLE) CallTrace.add(app, "Hệ thống: hết đổ chuông / cuộc gọi kết thúc")
            RingFallback.hide(app)
        }
    }
}

/** Nút Trả lời / Từ chối của thông báo dự phòng. */
class FallbackActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            "com.duhacnc.ducall.FB_ANSWER" -> RingFallback.answer(context)
            "com.duhacnc.ducall.FB_DECLINE" -> RingFallback.decline(context)
        }
        RingFallback.hide(context.applicationContext)
    }
}
