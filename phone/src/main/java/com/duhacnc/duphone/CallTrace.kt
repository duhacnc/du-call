package com.duhacnc.duphone

import android.content.Context
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Nhật ký ngắn về cuộc gọi đến gần nhất, để xem lại nếu có lần không thấy màn hình/thẻ nổi. */
object CallTrace {
    private const val PREF = "call_trace"
    private const val KEY = "lines"
    private const val MAX = 12

    @Synchronized
    fun add(ctx: Context, msg: String) {
        try {
            val sp = ctx.applicationContext.getSharedPreferences(PREF, Context.MODE_PRIVATE)
            val t = SimpleDateFormat("dd/MM HH:mm:ss", Locale.getDefault()).format(Date())
            val old = sp.getString(KEY, "").orEmpty().split("\n").filter { it.isNotBlank() }
            val all = (old + "$t $msg").takeLast(MAX)
            sp.edit().putString(KEY, all.joinToString("\n")).apply()
        } catch (_: Exception) {}
    }

    fun read(ctx: Context): String =
        try {
            ctx.applicationContext.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(KEY, "").orEmpty()
        } catch (_: Exception) { "" }
}
