package com.duhacnc.dumsg

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class ScheduledSms(val id: Long, val address: String, val body: String, val at: Long, val subId: Int)

/** Ghim, chặn, lọc tin rác, hẹn giờ gửi. */
object MsgExtras {
    /** Tăng mỗi khi dữ liệu đổi để danh sách tự vẽ lại. */
    var rev by mutableIntStateOf(0)

    private fun sp(c: Context) = c.getSharedPreferences("du_msg_extras", Context.MODE_PRIVATE)

    fun pinned(c: Context): Set<Long> = sp(c).getStringSet("pinned", emptySet())!!.mapNotNull { it.toLongOrNull() }.toSet()
    fun togglePin(c: Context, threadId: Long) {
        val s = sp(c).getStringSet("pinned", emptySet())!!.toMutableSet()
        if (!s.add(threadId.toString())) s.remove(threadId.toString())
        sp(c).edit().putStringSet("pinned", s).apply(); rev++
    }

    private fun key(addr: String) = addr.filter { it.isDigit() }.takeLast(9).ifEmpty { addr.trim().lowercase() }
    fun blocked(c: Context): Set<String> = sp(c).getStringSet("blocked", emptySet())!!
    fun isBlocked(c: Context, addr: String) = key(addr) in blocked(c)
    fun toggleBlock(c: Context, addr: String): Boolean {
        val s = blocked(c).toMutableSet()
        val added = s.add(key(addr))
        if (!added) s.remove(key(addr))
        sp(c).edit().putStringSet("blocked", s).apply(); rev++
        return added
    }

    private val promo = listOf(
        "khuyến mãi", "khuyen mai", "ưu đãi", "uu dai", "giảm giá", "giam gia", "voucher", "trúng thưởng",
        "trung thuong", "vay ", "lãi suất", "lai suat", "đăng ký ngay", "dang ky ngay", "http", "bit.ly", "tải app", "tai app"
    )
    private val otp = listOf("otp", "mã xác", "ma xac", "xác thực", "xac thuc", "verification", "mã code", "mật khẩu")

    /** Tin rác: người gửi chưa lưu danh bạ, nội dung quảng cáo, và không phải mã OTP. */
    fun isSpam(t: ThreadItem): Boolean {
        if (t.name != null || t.lastType == 2) return false
        val s = t.snippet.lowercase()
        if (otp.any { s.contains(it) }) return false
        return promo.any { s.contains(it) }
    }

    // ----- Hẹn giờ gửi -----
    fun scheduled(c: Context): List<ScheduledSms> {
        val a = try { JSONArray(sp(c).getString("sched", "[]")) } catch (_: Exception) { return emptyList() }
        return (0 until a.length()).map {
            val o = a.getJSONObject(it)
            ScheduledSms(o.getLong("id"), o.getString("a"), o.getString("b"), o.getLong("at"), o.getInt("s"))
        }.sortedBy { it.at }
    }

    private fun saveSched(c: Context, l: List<ScheduledSms>) {
        val a = JSONArray()
        l.forEach { a.put(JSONObject().put("id", it.id).put("a", it.address).put("b", it.body).put("at", it.at).put("s", it.subId)) }
        sp(c).edit().putString("sched", a.toString()).apply(); rev++
    }

    private fun pi(c: Context, id: Long): PendingIntent = PendingIntent.getBroadcast(
        c, (id % Int.MAX_VALUE).toInt(), Intent(c, ScheduledSendReceiver::class.java).putExtra("id", id),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    fun schedule(c: Context, address: String, body: String, at: Long, subId: Int) {
        val s = ScheduledSms(System.currentTimeMillis(), address, body, at, subId)
        saveSched(c, scheduled(c) + s)
        try { c.getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi(c, s.id)) } catch (_: Exception) {}
    }

    fun cancelScheduled(c: Context, id: Long) {
        c.getSystemService(AlarmManager::class.java).cancel(pi(c, id))
        saveSched(c, scheduled(c).filter { it.id != id })
    }

    fun fire(c: Context, id: Long) {
        val s = scheduled(c).firstOrNull { it.id == id } ?: return
        try { SmsRepo.sendSms(c, s.address, s.body, s.subId) } catch (_: Exception) {}
        saveSched(c, scheduled(c).filter { it.id != id })
    }

    fun rescheduleAll(c: Context) {
        val now = System.currentTimeMillis()
        scheduled(c).forEach {
            try { c.getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, maxOf(it.at, now + 5000), pi(c, it.id)) } catch (_: Exception) {}
        }
    }

    fun fmt(ms: Long): String = SimpleDateFormat("HH:mm dd/MM", Locale("vi")).format(Date(ms))
    fun tomorrow9(): Long = Calendar.getInstance().apply {
        add(Calendar.DAY_OF_YEAR, 1); set(Calendar.HOUR_OF_DAY, 9); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0)
    }.timeInMillis
}

class ScheduledSendReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) { MsgExtras.rescheduleAll(context); return }
        MsgExtras.fire(context, intent.getLongExtra("id", 0L))
    }
}

@Composable
fun ScheduleDialog(onPick: (Long) -> Unit, onDismiss: () -> Unit) {
    val now = System.currentTimeMillis()
    val opts = listOf(
        "Sau 15 phút" to now + 15 * 60_000L,
        "Sau 1 giờ" to now + 3600_000L,
        "Sau 3 giờ" to now + 3 * 3600_000L,
        "9h sáng mai" to MsgExtras.tomorrow9()
    )
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Hẹn giờ gửi") },
        text = {
            Column {
                opts.forEach { (label, at) ->
                    Text("$label (${MsgExtras.fmt(at)})", fontSize = 15.sp,
                        modifier = Modifier.fillMaxWidth().clickable { onPick(at) }.padding(vertical = 10.dp))
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Hủy") } }
    )
}

@Composable
fun ScheduledListDialog(onDismiss: () -> Unit) {
    val c = androidx.compose.ui.platform.LocalContext.current
    @Suppress("UNUSED_VARIABLE") val r = MsgExtras.rev
    val list = MsgExtras.scheduled(c)
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Tin hẹn giờ") },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                if (list.isEmpty()) Text("Chưa có tin nào hẹn giờ. Trong cuộc trò chuyện, soạn tin rồi bấm biểu tượng đồng hồ để hẹn giờ.", fontSize = 13.sp)
                list.forEach { s ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("${MsgExtras.fmt(s.at)} · ${s.address}\n${s.body}", fontSize = 13.sp, modifier = Modifier.weight(1f))
                        TextButton(onClick = { MsgExtras.cancelScheduled(c, s.id) }) { Text("Hủy", color = Color(0xFFE5484D)) }
                    }
                    HorizontalDivider()
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Đóng") } }
    )
}

/** Gửi cùng một nội dung tới nhiều người, mỗi người một tin riêng (không phải nhắn nhóm). */
@Composable
fun BulkSendDialog(contacts: List<ContactItem>, onDismiss: () -> Unit) {
    val c = androidx.compose.ui.platform.LocalContext.current
    var body by remember { mutableStateOf("") }
    var manual by remember { mutableStateOf("") }
    var query by remember { mutableStateOf("") }
    var chosen by remember { mutableStateOf(setOf<String>()) }
    var sending by remember { mutableStateOf(false) }
    val shown = remember(contacts, query) {
        val q = SmsRepo.foldVietnamese(query.trim())
        if (q.isEmpty()) contacts.take(60) else contacts.filter { SmsRepo.foldVietnamese(it.name).contains(q) || it.number.contains(query.trim()) }.take(60)
    }
    val total = (chosen + manual.split(',', ';', '\n').map { it.trim() }.filter { it.isNotEmpty() }).size
    AlertDialog(
        onDismissRequest = { if (!sending) onDismiss() },
        title = { Text("Gửi hàng loạt") },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                OutlinedTextField(value = body, onValueChange = { body = it }, label = { Text("Nội dung") }, modifier = Modifier.fillMaxWidth(), minLines = 2)
                OutlinedTextField(value = manual, onValueChange = { manual = it }, label = { Text("Nhập số, cách nhau dấu phẩy") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = query, onValueChange = { query = it }, label = { Text("Tìm trong danh bạ") }, modifier = Modifier.fillMaxWidth())
                shown.forEach { ct ->
                    Row(
                        modifier = Modifier.fillMaxWidth().clickable { chosen = if (ct.number in chosen) chosen - ct.number else chosen + ct.number },
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Checkbox(checked = ct.number in chosen, onCheckedChange = { chosen = if (it) chosen + ct.number else chosen - ct.number })
                        Text("${ct.name} · ${ct.number}", fontSize = 14.sp)
                    }
                }
            }
        },
        confirmButton = {
            TextButton(enabled = body.isNotBlank() && total > 0 && !sending, onClick = {
                sending = true
                val nums = (chosen + manual.split(',', ';', '\n').map { it.trim() }.filter { it.isNotEmpty() }).toList()
                Thread {
                    var ok = 0
                    nums.forEach { if (SmsRepo.sendSms(c, it, body.trim(), -1)) ok++; Thread.sleep(700) }
                    android.os.Handler(android.os.Looper.getMainLooper()).post {
                        android.widget.Toast.makeText(c, "Đã gửi $ok/${nums.size} tin", android.widget.Toast.LENGTH_LONG).show()
                        sending = false
                        onDismiss()
                    }
                }.start()
            }) { Text(if (sending) "Đang gửi..." else "Gửi cho $total người") }
        },
        dismissButton = { TextButton(enabled = !sending, onClick = onDismiss) { Text("Hủy") } }
    )
}
