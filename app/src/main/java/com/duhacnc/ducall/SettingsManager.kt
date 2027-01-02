package com.duhacnc.ducall

import android.content.Context

data class DialerPrefs(
    val isDarkTheme: Boolean = false,
    val autoOpenDialpad: Boolean = true,
    val autoRecordCalls: Boolean = false,
    val recordingSource: String = "voice_call",
    val recordingFormat: String = "m4a",
    val notesEnabled: Boolean = true,
    val remindersEnabled: Boolean = true,
    val dnd: Boolean = false
)

object SettingsManager {
    private const val PREFS_NAME = "du_call_prefs"

    fun load(context: Context): DialerPrefs {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return DialerPrefs(
            isDarkTheme = sp.getBoolean("is_dark_theme", false),
            autoOpenDialpad = sp.getBoolean("auto_open_dialpad", true),
            autoRecordCalls = sp.getBoolean("auto_record_calls", false),
            recordingSource = sp.getString("recording_source", "voice_call") ?: "voice_call",
            recordingFormat = sp.getString("recording_format", "m4a") ?: "m4a",
            notesEnabled = sp.getBoolean("notes_enabled", true),
            remindersEnabled = sp.getBoolean("reminders_enabled", true),
            dnd = sp.getBoolean("dnd", false)
        )
    }

    fun save(context: Context, prefs: DialerPrefs) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putBoolean("is_dark_theme", prefs.isDarkTheme)
            .putBoolean("auto_open_dialpad", prefs.autoOpenDialpad)
            .putBoolean("auto_record_calls", prefs.autoRecordCalls)
            .putString("recording_source", prefs.recordingSource)
            .putString("recording_format", prefs.recordingFormat)
            .putBoolean("notes_enabled", prefs.notesEnabled)
            .putBoolean("reminders_enabled", prefs.remindersEnabled)
            .putBoolean("dnd", prefs.dnd)
            .apply()
    }
}
