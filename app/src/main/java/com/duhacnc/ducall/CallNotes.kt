package com.duhacnc.ducall

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class CallNote(val id: Long, val number: String, val name: String, val text: String, val time: Long)
data class CallReminder(val id: Long, val number: String, val name: String, val text: String, val at: Long)

/** Ghi chú sau cuộc gọi và nhắc gọi lại, lưu riêng trong app. */
object CallNotes {
    private const val PREFS = "du_call_notes"
    private const val CHANNEL = "call_reminders"
    private const val CHANNEL_QUIET = "call_reminders_quiet"

    private fun sp(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun notes(c: Context): List<CallNote> {
        val arr = try { JSONArray(sp(c).getString("notes", "[]")) } catch (_: Exception) { return emptyList() }
        return (0 until arr.length()).map {
            val o = arr.getJSONObject(it)
            CallNote(o.getLong("id"), o.getString("n"), o.optString("nm"), o.getString("t"), o.getLong("d"))
        }
    }

    fun notesFor(c: Context, number: String): List<CallNote> =
        notes(c).filter { canonicalPhone(it.number) == canonicalPhone(number) }

    fun addNote(c: Context, number: String, name: String, text: String) {
        if (text.isBlank()) return
        val list = notes(c).toMutableList()
        list.add(0, CallNote(System.currentTimeMillis(), number, name, text.trim(), System.currentTimeMillis()))
        val arr = JSONArray()
        list.take(500).forEach {
            arr.put(JSONObject().put("id", it.id).put("n", it.number).put("nm", it.name).put("t", it.text).put("d", it.time))
        }
        sp(c).edit().putString("notes", arr.toString()).apply()
    }

    fun deleteNote(c: Context, id: Long) {
        val arr = JSONArray()
        notes(c).filter { it.id != id }.forEach {
            arr.put(JSONObject().put("id", it.id).put("n", it.number).put("nm", it.name).put("t", it.text).put("d", it.time))
        }
        sp(c).edit().putString("notes", arr.toString()).apply()
    }

    fun reminders(c: Context): List<CallReminder> {
        val arr = try { JSONArray(sp(c).getString("reminders", "[]")) } catch (_: Exception) { return emptyList() }
        return (0 until arr.length()).map {
            val o = arr.getJSONObject(it)
            CallReminder(o.getLong("id"), o.getString("n"), o.optString("nm"), o.optString("t"), o.getLong("at"))
        }.sortedBy { it.at }
    }

    private fun saveReminders(c: Context, list: List<CallReminder>) {
        val arr = JSONArray()
        list.forEach { arr.put(JSONObject().put("id", it.id).put("n", it.number).put("nm", it.name).put("t", it.text).put("at", it.at)) }
        sp(c).edit().putString("reminders", arr.toString()).apply()
    }

    fun addReminder(c: Context, number: String, name: String, text: String, at: Long) {
        val r = CallReminder(System.currentTimeMillis(), number, name, text.trim(), at)
        saveReminders(c, reminders(c) + r)
        schedule(c, r)
    }

    fun deleteReminder(c: Context, id: Long) {
        cancel(c, id)
        saveReminders(c, reminders(c).filter { it.id != id })
    }

    fun removeFired(c: Context, id: Long) = saveReminders(c, reminders(c).filter { it.id != id })

    private fun pending(c: Context, r: CallReminder): PendingIntent {
        val i = Intent(c, ReminderReceiver::class.java).putExtra("id", r.id)
            .putExtra("n", r.number).putExtra("nm", r.name).putExtra("t", r.text)
        return PendingIntent.getBroadcast(
            c, (r.id % Int.MAX_VALUE).toInt(), i,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun schedule(c: Context, r: CallReminder) {
        val am = c.getSystemService(AlarmManager::class.java)
        try {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, r.at, pending(c, r))
        } catch (_: Exception) {
        }
    }

    private fun cancel(c: Context, id: Long) {
        val r = reminders(c).firstOrNull { it.id == id } ?: return
        c.getSystemService(AlarmManager::class.java).cancel(pending(c, r))
    }

    fun rescheduleAll(c: Context) {
        val now = System.currentTimeMillis()
        reminders(c).forEach { schedule(c, it.copy(at = maxOf(it.at, now + 5000))) }
    }

    fun notify(c: Context, id: Long, number: String, name: String, text: String, quiet: Boolean = false) {
        val nm = c.getSystemService(NotificationManager::class.java)
        val ch = if (quiet) CHANNEL_QUIET else CHANNEL
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(ch) == null) {
            nm.createNotificationChannel(
                if (quiet) NotificationChannel(CHANNEL_QUIET, "Nhắc gọi lại (yên lặng)", NotificationManager.IMPORTANCE_LOW)
                else NotificationChannel(CHANNEL, "Nhắc gọi lại", NotificationManager.IMPORTANCE_HIGH)
            )
        }
        val open = PendingIntent.getActivity(
            c, 7, Intent(c, MainActivity::class.java).putExtra("dial", number),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val n = NotificationCompat.Builder(c, ch)
            .setSmallIcon(android.R.drawable.sym_call_outgoing)
            .setContentTitle("Nhắc gọi lại: " + name.ifBlank { number })
            .setContentText(if (text.isNotBlank()) text else number)
            .setStyle(NotificationCompat.BigTextStyle().bigText((if (text.isNotBlank()) text + "\n" else "") + number))
            .setPriority(if (quiet) NotificationCompat.PRIORITY_LOW else NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        try { nm.notify((id % 100000).toInt() + 3000, n) } catch (_: Exception) {}
    }

    fun fmt(ms: Long): String = SimpleDateFormat("HH:mm dd/MM", Locale("vi")).format(Date(ms))

    fun tomorrow9(): Long = Calendar.getInstance().apply {
        add(Calendar.DAY_OF_YEAR, 1); set(Calendar.HOUR_OF_DAY, 9); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0)
    }.timeInMillis
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            CallNotes.rescheduleAll(context)
            KeepAliveService.start(context)
            return
        }
        val id = intent.getLongExtra("id", 0L)
        val prefs = SettingsManager.load(context)
        // Tắt nhắc gọi lại: bỏ qua. Bật "tránh bị làm phiền": vẫn nhắc nhưng yên lặng.
        if (prefs.remindersEnabled) CallNotes.notify(
            context, id, intent.getStringExtra("n").orEmpty(),
            intent.getStringExtra("nm").orEmpty(), intent.getStringExtra("t").orEmpty(),
            quiet = prefs.dnd
        )
        CallNotes.removeFired(context, id)
    }
}

/** Hộp thoại ghi chú + hẹn nhắc gọi lại cho một số. */
@Composable
fun NoteDialog(number: String, name: String, onDismiss: () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var text by remember { mutableStateOf("") }
    var remind by remember { mutableStateOf(0) } // 0 = không nhắc
    val remindersOn = remember { SettingsManager.load(context).remindersEnabled }
    val old = remember(number) { CallNotes.notesFor(context, number).take(3) }
    val options = listOf("Không nhắc", "Sau 15 phút", "Sau 1 giờ", "Sau 3 giờ", "9h sáng mai")
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Ghi chú: " + name.ifBlank { number }, maxLines = 10) },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                if (old.isNotEmpty()) {
                    Text("Ghi chú trước đó", fontSize = 12.sp)
                    old.forEach { Text("• ${CallNotes.fmt(it.time)}: ${it.text}", fontSize = 13.sp) }
                    Spacer(modifier = Modifier.height(8.dp))
                }
                OutlinedTextField(
                    value = text, onValueChange = { text = it },
                    label = { Text("Khách nói gì, hẹn gì...") },
                    modifier = Modifier.fillMaxWidth(), minLines = 2
                )
                Spacer(modifier = Modifier.height(8.dp))
                if (remindersOn) Text("Nhắc gọi lại", fontSize = 12.sp)
                else Text("Nhắc gọi lại đang tắt (bật trong Cài đặt).", fontSize = 12.sp)
                if (remindersOn) options.forEachIndexed { i, label ->
                    Row(
                        modifier = Modifier.fillMaxWidth().androidxClickable { remind = i },
                        verticalAlignment = androidx.compose.ui.Alignment.CenterVertically
                    ) {
                        RadioButton(selected = remind == i, onClick = { remind = i })
                        Text(label, fontSize = 14.sp)
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                if (text.isNotBlank()) CallNotes.addNote(context, number, name, text)
                val now = System.currentTimeMillis()
                val at = when (remind) {
                    1 -> now + 15 * 60_000L
                    2 -> now + 60 * 60_000L
                    3 -> now + 3 * 60 * 60_000L
                    4 -> CallNotes.tomorrow9()
                    else -> 0L
                }
                if (at > 0 && remindersOn) {
                    CallNotes.addReminder(context, number, name, text, at)
                    android.widget.Toast.makeText(context, "Sẽ nhắc lúc ${CallNotes.fmt(at)}", android.widget.Toast.LENGTH_SHORT).show()
                }
                onDismiss()
            }) { Text("Lưu") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Bỏ qua") } }
    )
}

private fun Modifier.androidxClickable(onClick: () -> Unit): Modifier =
    this.then(Modifier.clickable { onClick() })
