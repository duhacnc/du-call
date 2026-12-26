package com.duhacnc.ducall

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Thẻ cuộc gọi đến nổi trên mọi app. Dùng khi hệ thống (đặc biệt ColorOS/Oppo) chặn
 * màn hình cuộc gọi tự bật từ nền: người dùng vẫn có nút Trả lời / Từ chối ngay trên màn hình.
 */
class IncomingCallOverlay(private val context: Context) {
    private val wm = context.getSystemService(WindowManager::class.java)
    private var root: View? = null
    private var shownKey = ""
    private var shownAt = 0L

    private fun dp(v: Int) = (v * context.resources.displayMetrics.density).toInt()

    private fun bg(color: Int, r: Int) = GradientDrawable().apply {
        setColor(color)
        cornerRadius = dp(r).toFloat()
    }

    private fun btn(text: String, color: Int, onClick: () -> Unit) = TextView(context).apply {
        this.text = text
        setTextColor(Color.WHITE)
        textSize = 16f
        gravity = Gravity.CENTER
        background = bg(color, 26)
        setPadding(dp(12), dp(12), dp(12), dp(12))
        layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
            marginStart = dp(6)
            marginEnd = dp(6)
        }
        setOnClickListener { onClick() }
    }

    fun show(title: String, subtitle: String, onAnswer: (() -> Unit)? = null, onDecline: (() -> Unit)? = null) {
        val key = "$title|$subtitle"
        val r = root
        if (r != null && key == shownKey &&
            (r.isAttachedToWindow || System.currentTimeMillis() - shownAt < 1500L)
        ) return
        hide()
        shownKey = key
        shownAt = System.currentTimeMillis()

        val card = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = bg(Color.parseColor("#F2202830"), 24)
            setPadding(dp(18), dp(16), dp(18), dp(14))
            setOnClickListener { openCallScreen() }
        }
        card.addView(TextView(context).apply {
            text = "Cuộc gọi đến"
            setTextColor(Color.parseColor("#9FB3C8"))
            textSize = 12f
        })
        card.addView(TextView(context).apply {
            text = title
            setTextColor(Color.WHITE)
            textSize = 22f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            maxLines = 1
        })
        if (subtitle.isNotBlank()) {
            card.addView(TextView(context).apply {
                text = subtitle
                setTextColor(Color.parseColor("#C5D1DC"))
                textSize = 14f
            })
        }
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(12), 0, 0)
        }
        row.addView(btn("Từ chối", Color.parseColor("#E5484D")) { if (onDecline != null) onDecline() else CallManager.hangupOrReject() })
        row.addView(btn("Trả lời", Color.parseColor("#12B76A")) {
            if (onAnswer != null) onAnswer() else CallManager.answer()
            openCallScreen()
        })
        card.addView(row)

        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP
            x = 0
            y = dp(36)
        }
        val holder = LinearLayout(context).apply {
            setPadding(dp(10), 0, dp(10), 0)
            addView(card, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        }
        try {
            wm.addView(holder, lp)
            root = holder
        } catch (e: Exception) {
            root = null
            shownKey = ""
            CallTrace.add(context, "Không dựng được thẻ nổi: ${e.javaClass.simpleName}")
        }
    }

    private fun openCallScreen() {
        try {
            context.startActivity(
                Intent(context, InCallActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            )
        } catch (_: Exception) {
        }
    }

    fun hide() {
        root?.let {
            try {
                wm.removeView(it)
            } catch (_: Exception) {
            }
        }
        root = null
        shownKey = ""
    }
}
