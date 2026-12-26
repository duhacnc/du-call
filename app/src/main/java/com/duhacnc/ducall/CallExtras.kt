package com.duhacnc.ducall

import android.content.ContentProviderOperation
import android.content.Context
import android.provider.ContactsContract
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject
import java.util.Calendar

/** Yêu thích, nhóm liên hệ, nhãn số lạ, chặn số, gọi nhanh. Lưu riêng trong app. */
object CallExtras {
    private fun sp(c: Context) = c.getSharedPreferences("du_call_extras", Context.MODE_PRIVATE)

    private fun map(c: Context, key: String): JSONObject =
        try { JSONObject(sp(c).getString(key, "{}")) } catch (_: Exception) { JSONObject() }

    private fun putMap(c: Context, key: String, o: JSONObject) = sp(c).edit().putString(key, o.toString()).apply()

    // Yêu thích
    fun favorites(c: Context): Set<Long> = sp(c).getStringSet("fav", emptySet())!!.mapNotNull { it.toLongOrNull() }.toSet()
    fun toggleFav(c: Context, id: Long) {
        val s = sp(c).getStringSet("fav", emptySet())!!.toMutableSet()
        if (!s.add(id.toString())) s.remove(id.toString())
        sp(c).edit().putStringSet("fav", s).apply()
    }

    // Nhóm
    fun group(c: Context, id: Long): String? = map(c, "groups").optString(id.toString()).ifBlank { null }
    fun setGroup(c: Context, id: Long, g: String) {
        val m = map(c, "groups")
        if (g.isBlank()) m.remove(id.toString()) else m.put(id.toString(), g.trim())
        putMap(c, "groups", m)
    }
    fun groupNames(c: Context): List<String> {
        val m = map(c, "groups")
        return m.keys().asSequence().map { m.getString(it) }.distinct().sorted().toList()
    }

    // Nhãn số lạ
    fun numberLabel(c: Context, number: String): String? = map(c, "labels").optString(canonicalPhone(number)).ifBlank { null }
    fun setNumberLabel(c: Context, number: String, label: String) {
        val m = map(c, "labels")
        if (label.isBlank()) m.remove(canonicalPhone(number)) else m.put(canonicalPhone(number), label.trim())
        putMap(c, "labels", m)
    }

    // Chặn số
    fun blocked(c: Context): Set<String> = sp(c).getStringSet("blocked", emptySet())!!
    fun isBlocked(c: Context, number: String): Boolean = number.isNotBlank() && canonicalPhone(number) in blocked(c)
    fun toggleBlock(c: Context, number: String): Boolean {
        val s = blocked(c).toMutableSet()
        val k = canonicalPhone(number)
        val nowBlocked = s.add(k)
        if (!nowBlocked) s.remove(k)
        sp(c).edit().putStringSet("blocked", s).apply()
        return nowBlocked
    }

    // Gọi nhanh (giữ phím 2-9)
    fun speedDial(c: Context, digit: String): String? = map(c, "speed").optString(digit).ifBlank { null }
    fun setSpeedDial(c: Context, digit: String, number: String) {
        val m = map(c, "speed")
        if (number.isBlank()) m.remove(digit) else m.put(digit, number)
        putMap(c, "speed", m)
    }
}

val NUMBER_LABELS = listOf("Giao hàng", "Quảng cáo", "Nghi lừa đảo", "Khách quen", "Người thân")

@Composable
fun GroupDialog(contact: ContactItem, onDone: () -> Unit) {
    val c = androidx.compose.ui.platform.LocalContext.current
    var text by remember { mutableStateOf(CallExtras.group(c, contact.id) ?: "") }
    val names = remember { (listOf("Khách quen", "Shipper", "Gia đình", "Công việc") + CallExtras.groupNames(c)).distinct() }
    AlertDialog(
        onDismissRequest = onDone,
        title = { Text("Nhóm của ${contact.name}", maxLines = 2) },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                names.forEach {
                    Text(it, fontSize = 15.sp, modifier = Modifier.fillMaxWidth().clickable { text = it }.padding(vertical = 8.dp))
                }
                OutlinedTextField(value = text, onValueChange = { text = it }, label = { Text("Tên nhóm (để trống = bỏ nhóm)") }, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = { TextButton(onClick = { CallExtras.setGroup(c, contact.id, text); onDone() }) { Text("Lưu") } },
        dismissButton = { TextButton(onClick = onDone) { Text("Hủy") } }
    )
}

@Composable
fun LabelDialog(number: String, onDone: () -> Unit) {
    val c = androidx.compose.ui.platform.LocalContext.current
    var text by remember { mutableStateOf(CallExtras.numberLabel(c, number) ?: "") }
    AlertDialog(
        onDismissRequest = onDone,
        title = { Text("Gắn nhãn cho $number", maxLines = 2) },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                NUMBER_LABELS.forEach {
                    Text(it, fontSize = 15.sp, modifier = Modifier.fillMaxWidth().clickable { text = it }.padding(vertical = 8.dp))
                }
                OutlinedTextField(value = text, onValueChange = { text = it }, label = { Text("Nhãn (để trống = xóa)") }, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = { TextButton(onClick = { CallExtras.setNumberLabel(c, number, text); onDone() }) { Text("Lưu") } },
        dismissButton = { TextButton(onClick = onDone) { Text("Hủy") } }
    )
}

@Composable
fun SpeedDialDialog(number: String, name: String, onDone: () -> Unit) {
    val c = androidx.compose.ui.platform.LocalContext.current
    var rev by remember { mutableIntStateOf(0) }
    AlertDialog(
        onDismissRequest = onDone,
        title = { Text("Gọi nhanh: $name", maxLines = 2) },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                Text("Chọn phím. Ở bàn phím gọi, giữ phím đó khi chưa nhập số để gọi ngay.", fontSize = 12.sp)
                Spacer(modifier = Modifier.height(6.dp))
                @Suppress("UNUSED_VARIABLE") val r = rev
                ('2'..'9').forEach { d ->
                    val cur = CallExtras.speedDial(c, d.toString())
                    Text(
                        "Phím $d" + (if (cur != null) " (đang gán: $cur)" else ""),
                        fontSize = 15.sp,
                        modifier = Modifier.fillMaxWidth().clickable {
                            CallExtras.setSpeedDial(c, d.toString(), number)
                            android.widget.Toast.makeText(c, "Đã gán phím $d cho $name", android.widget.Toast.LENGTH_SHORT).show()
                            rev++
                        }.padding(vertical = 8.dp)
                    )
                }
            }
        },
        confirmButton = { TextButton(onClick = onDone) { Text("Xong") } },
        dismissButton = {
            TextButton(onClick = {
                ('2'..'9').forEach { d -> if (CallExtras.speedDial(c, d.toString()) == number) CallExtras.setSpeedDial(c, d.toString(), "") }
                rev++
            }) { Text("Bỏ gán") }
        }
    )
}

@Composable
fun BlockListDialog(onDone: () -> Unit) {
    val c = androidx.compose.ui.platform.LocalContext.current
    var list by remember { mutableStateOf(CallExtras.blocked(c).toList().sorted()) }
    var add by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDone,
        title = { Text("Số bị chặn") },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                Text("Cuộc gọi đến từ các số này sẽ bị từ chối tự động (Du Call phải là ứng dụng điện thoại mặc định).", fontSize = 12.sp)
                if (list.isEmpty()) Text("Chưa chặn số nào.", fontSize = 14.sp, modifier = Modifier.padding(vertical = 8.dp))
                list.forEach { n ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(n, modifier = Modifier.weight(1f))
                        TextButton(onClick = { CallExtras.toggleBlock(c, n); list = CallExtras.blocked(c).toList().sorted() }) {
                            Text("Bỏ chặn", color = Color(0xFF07C160))
                        }
                    }
                }
                OutlinedTextField(value = add, onValueChange = { add = it }, label = { Text("Thêm số cần chặn") }, modifier = Modifier.fillMaxWidth())
                TextButton(enabled = add.isNotBlank(), onClick = {
                    if (!CallExtras.isBlocked(c, add)) CallExtras.toggleBlock(c, add)
                    add = ""; list = CallExtras.blocked(c).toList().sorted()
                }) { Text("Chặn số này") }
            }
        },
        confirmButton = { TextButton(onClick = onDone) { Text("Đóng") } }
    )
}

@Composable
fun StatsDialog(logs: List<CallLogItem>, onDone: () -> Unit) {
    val now = System.currentTimeMillis()
    val dayStart = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0) }.timeInMillis
    fun inRange(from: Long) = logs.filter { it.date >= from }
    fun dur(l: List<CallLogItem>) = l.sumOf { it.duration }
    fun fmtDur(s: Long) = "${s / 3600} giờ ${(s % 3600) / 60} phút"
    val ranges = listOf("Hôm nay" to dayStart, "7 ngày qua" to now - 7 * 86400_000L, "30 ngày qua" to now - 30 * 86400_000L)
    val month = inRange(now - 30 * 86400_000L)
    val top = month.groupBy { it.displayName ?: it.number }.map { it.key to it.value.size }.sortedByDescending { it.second }.take(5)
    AlertDialog(
        onDismissRequest = onDone,
        title = { Text("Thống kê cuộc gọi") },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                ranges.forEach { (label, from) ->
                    val l = inRange(from)
                    Text(label, fontWeight = FontWeight.Bold)
                    Text("${l.size} cuộc · đi ${l.count { it.type == android.provider.CallLog.Calls.OUTGOING_TYPE }} · đến ${l.count { it.type == android.provider.CallLog.Calls.INCOMING_TYPE }} · nhỡ ${l.count { it.type == android.provider.CallLog.Calls.MISSED_TYPE }}", fontSize = 13.sp)
                    Text("Tổng thời gian gọi: ${fmtDur(dur(l))}", fontSize = 13.sp)
                    Spacer(modifier = Modifier.height(8.dp))
                }
                Text("Gọi nhiều nhất (30 ngày)", fontWeight = FontWeight.Bold)
                if (top.isEmpty()) Text("Chưa có dữ liệu", fontSize = 13.sp)
                top.forEach { Text("${it.first}: ${it.second} cuộc", fontSize = 13.sp) }
            }
        },
        confirmButton = { TextButton(onClick = onDone) { Text("Đóng") } }
    )
}



@Composable
fun DuplicatesDialog(contacts: List<ContactItem>, onMerged: () -> Unit, onDone: () -> Unit) {
    val c = androidx.compose.ui.platform.LocalContext.current
    val groups = remember(contacts) { findDuplicates(contacts) }
    var confirm by remember { mutableStateOf<List<ContactItem>?>(null) }
    confirm?.let { g ->
        AlertDialog(
            onDismissRequest = { confirm = null },
            title = { Text("Xác nhận gộp") },
            text = { Text("Gộp ${g.size} liên hệ dùng chung số này thành một:\n\n" + g.joinToString("\n") { "• ${it.name}" } + "\n\nTên và số sẽ được giữ lại đủ. Làm vậy hệ thống danh bạ sẽ liên kết các liên hệ này.") },
            confirmButton = {
                TextButton(onClick = {
                    val ok = ContactTools.mergeContacts(c, g.map { it.id }.distinct())
                    android.widget.Toast.makeText(c, if (ok) "Đã gộp" else "Gộp thất bại", android.widget.Toast.LENGTH_SHORT).show()
                    confirm = null
                    onMerged()
                }) { Text("Gộp") }
            },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text("Hủy") } }
        )
    }
    AlertDialog(
        onDismissRequest = onDone,
        title = { Text("Liên hệ trùng số") },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                if (groups.isEmpty()) Text("Không có liên hệ nào trùng số.")
                groups.forEach { g ->
                    Text(g.joinToString("\n") { "${it.name} · ${it.number}" }, fontSize = 13.sp)
                    TextButton(onClick = { confirm = g }) { Text("Gộp nhóm này", color = Color(0xFF07C160)) }
                    HorizontalDivider()
                }
            }
        },
        confirmButton = { TextButton(onClick = onDone) { Text("Đóng") } }
    )
}

fun findDuplicates(contacts: List<ContactItem>): List<List<ContactItem>> {
    // Chỉ gộp khi trùng SỐ ĐIỆN THOẠI, tránh gộp nhầm hai người cùng tên.
    val byNum = HashMap<String, MutableList<ContactItem>>()
    for (c in contacts) byNum.getOrPut(canonicalPhone(c.number)) { mutableListOf() }.add(c)
    val seen = HashSet<Set<Long>>()
    val out = ArrayList<List<ContactItem>>()
    for ((_, l) in byNum) {
        val ids = l.map { it.id }.toSet()
        if (ids.size > 1 && seen.add(ids)) out.add(l.distinctBy { it.id })
    }
    return out.take(50)
}

/** Sao lưu / khôi phục dữ liệu riêng của app (ghi chú, yêu thích, nhóm, nhãn, chặn, cài đặt). */
object PrefsBackup {
    private val FILES = listOf("du_call_notes", "du_call_extras", "du_call_contacts", "du_call_prefs")

    fun export(c: Context): String {
        val root = JSONObject()
        for (f in FILES) {
            val o = JSONObject()
            for ((k, v) in c.getSharedPreferences(f, Context.MODE_PRIVATE).all) {
                val e = JSONObject()
                when (v) {
                    is Boolean -> e.put("t", "b").put("v", v)
                    is Int -> e.put("t", "i").put("v", v)
                    is Long -> e.put("t", "l").put("v", v)
                    is Set<*> -> e.put("t", "s").put("v", org.json.JSONArray(v.map { it.toString() }))
                    else -> e.put("t", "t").put("v", v.toString())
                }
                o.put(k, e)
            }
            root.put(f, o)
        }
        return root.toString()
    }

    fun import(c: Context, json: String): Boolean = try {
        val root = JSONObject(json)
        for (f in FILES) {
            val o = root.optJSONObject(f) ?: continue
            val ed = c.getSharedPreferences(f, Context.MODE_PRIVATE).edit().clear()
            for (k in o.keys()) {
                val e = o.getJSONObject(k)
                when (e.getString("t")) {
                    "b" -> ed.putBoolean(k, e.getBoolean("v"))
                    "i" -> ed.putInt(k, e.getInt("v"))
                    "l" -> ed.putLong(k, e.getLong("v"))
                    "s" -> { val a = e.getJSONArray("v"); ed.putStringSet(k, (0 until a.length()).map { a.getString(it) }.toSet()) }
                    else -> ed.putString(k, e.getString("v"))
                }
            }
            ed.apply()
        }
        CallNotes.rescheduleAll(c)
        true
    } catch (_: Exception) {
        false
    }
}
