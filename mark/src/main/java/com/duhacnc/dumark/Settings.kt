package com.duhacnc.dumark

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** Cài đặt nội dung đóng dấu, lưu trong SharedPreferences. */
class Settings(ctx: Context) {
    private val p = ctx.getSharedPreferences("mark", Context.MODE_PRIVATE)

    var showTime by mutableStateOf(p.getBoolean("time", true)); private set
    var showDate by mutableStateOf(p.getBoolean("date", true)); private set
    var showAddress by mutableStateOf(p.getBoolean("addr", true)); private set
    var showCoords by mutableStateOf(p.getBoolean("coords", true)); private set
    var showNote by mutableStateOf(p.getBoolean("showNote", true)); private set
    var h24 by mutableStateOf(p.getBoolean("h24", true)); private set
    var right by mutableStateOf(p.getBoolean("right", false)); private set
    var note by mutableStateOf(p.getString("note", "") ?: ""); private set
    var scale by mutableFloatStateOf(p.getFloat("scale", 1f)); private set

    fun time(v: Boolean) { showTime = v; p.edit().putBoolean("time", v).apply() }
    fun date(v: Boolean) { showDate = v; p.edit().putBoolean("date", v).apply() }
    fun address(v: Boolean) { showAddress = v; p.edit().putBoolean("addr", v).apply() }
    fun coords(v: Boolean) { showCoords = v; p.edit().putBoolean("coords", v).apply() }
    fun showNote(v: Boolean) { showNote = v; p.edit().putBoolean("showNote", v).apply() }
    fun h24(v: Boolean) { h24 = v; p.edit().putBoolean("h24", v).apply() }
    fun right(v: Boolean) { right = v; p.edit().putBoolean("right", v).apply() }
    fun note(v: String) { note = v.take(120); p.edit().putString("note", note).apply() }
    fun scale(v: Float) { scale = v; p.edit().putFloat("scale", v).apply() }
}
