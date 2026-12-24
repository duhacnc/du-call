package com.duhacnc.duphone

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.telecom.Call
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Locale
import kotlin.math.abs

/** Bong bóng nổi hiện trên các app khác khi đang có cuộc gọi. Chạm để mở bảng thao tác. */
class CallBubble(private val context: Context) {

    private val wm = context.getSystemService(WindowManager::class.java)
    private var root: LinearLayout? = null
    private var bubbleView: TextView? = null
    private var panel: LinearLayout? = null
    private var muteBtn: TextView? = null
    private var recBtn: TextView? = null
    private var params: WindowManager.LayoutParams? = null
    private var expanded = false
    private var last = ActiveCallUiState()

    private fun dp(v: Int): Int = (v * context.resources.displayMetrics.density).toInt()

    private fun round(color: Int, radiusDp: Int): GradientDrawable =
        GradientDrawable().apply {
            setColor(color)
            cornerRadius = dp(radiusDp).toFloat()
        }

    private fun actionButton(text: String, color: Int, textColor: Int, onClick: () -> Unit): TextView =
        TextView(context).apply {
            this.text = text
            setTextColor(textColor)
            textSize = 14f
            gravity = Gravity.CENTER
            background = round(color, 20)
            setPadding(dp(16), dp(10), dp(16), dp(10))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(6) }
            setOnClickListener { onClick() }
        }

    fun show() {
        if (root != null) return
        val container = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }

        val bubble = TextView(context).apply {
            textSize = 13f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#07C160"))
            }
            elevation = dp(6).toFloat()
            layoutParams = LinearLayout.LayoutParams(dp(60), dp(60))
        }
        bubbleView = bubble

        val pnl = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = round(Color.WHITE, 18)
            elevation = dp(6).toFloat()
            setPadding(dp(10), dp(6), dp(10), dp(10))
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(dp(160), LinearLayout.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(8) }
        }
        pnl.addView(actionButton("Kết thúc", Color.parseColor("#C5341F"), Color.WHITE) {
            CallManager.hangupOrReject()
        })
        pnl.addView(actionButton("Màn hình gọi", Color.parseColor("#E8F8EF"), Color.parseColor("#0B8043")) {
            collapse()
            context.startActivity(
                Intent(context, InCallActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            )
        })
        muteBtn = actionButton("Tắt tiếng", Color.parseColor("#EEF1F8"), Color.parseColor("#1B1D22")) {
            CallManager.toggleMute()
        }
        pnl.addView(muteBtn)
        recBtn = actionButton("Ghi âm", Color.parseColor("#EEF1F8"), Color.parseColor("#1B1D22")) {
            CallManager.toggleRecording()
        }
        pnl.addView(recBtn)
        panel = pnl

        container.addView(bubble)
        container.addView(pnl)
        root = container

        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = dp(12)
            y = dp(140)
        }
        params = lp

        bubble.setOnTouchListener(object : View.OnTouchListener {
            private var downX = 0f
            private var downY = 0f
            private var startX = 0
            private var startY = 0
            private var moved = false

            override fun onTouch(v: View, e: MotionEvent): Boolean {
                when (e.action) {
                    MotionEvent.ACTION_DOWN -> {
                        downX = e.rawX; downY = e.rawY
                        startX = lp.x; startY = lp.y
                        moved = false
                    }
                    MotionEvent.ACTION_MOVE -> {
                        val dx = e.rawX - downX
                        val dy = e.rawY - downY
                        if (abs(dx) > dp(6) || abs(dy) > dp(6)) moved = true
                        if (moved) {
                            lp.x = (startX + dx).toInt()
                            lp.y = (startY + dy).toInt()
                            try { wm.updateViewLayout(container, lp) } catch (_: Exception) {}
                        }
                    }
                    MotionEvent.ACTION_UP -> {
                        if (!moved) toggle()
                    }
                }
                return true
            }
        })

        try {
            wm.addView(container, lp)
        } catch (_: Exception) {
            root = null
        }
    }

    private fun toggle() {
        if (expanded) collapse() else {
            expanded = true
            panel?.visibility = View.VISIBLE
        }
    }

    private fun collapse() {
        expanded = false
        panel?.visibility = View.GONE
    }

    fun hide() {
        root?.let {
            try { wm.removeView(it) } catch (_: Exception) {}
        }
        root = null
        bubbleView = null
        panel = null
        expanded = false
    }

    fun update(state: ActiveCallUiState) {
        last = state
        muteBtn?.text = if (state.isMuted) "Bật tiếng" else "Tắt tiếng"
        recBtn?.text = if (state.isRecording) "Dừng ghi âm" else "Ghi âm"
        tick()
    }

    fun tick() {
        val v = bubbleView ?: return
        val s = last
        v.text = when {
            s.state == Call.STATE_ACTIVE && s.connectTimeMillis > 0L -> {
                val sec = ((System.currentTimeMillis() - s.connectTimeMillis) / 1000L).coerceAtLeast(0L)
                String.format(Locale.getDefault(), "%02d:%02d", sec / 60, sec % 60)
            }
            s.state == Call.STATE_HOLDING -> "Giữ"
            else -> "Gọi..."
        }
    }
}
