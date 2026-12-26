package com.duhacnc.dumsg

import android.content.Context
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

/** Mẫu tin nhắn soạn sẵn, lưu riêng trong app. */
object Templates {
    private const val PREFS = "du_msg_templates"
    private val defaults = listOf(
        "Em là shipper, em đang ở dưới nhà mình, mình ra nhận hàng giúp em nhé.",
        "Em gọi mà chưa liên lạc được, mình nhắn lại giúp em để em giao hàng nhé.",
        "Cảm ơn anh/chị nhiều ạ."
    )

    fun load(c: Context): List<String> {
        val sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val raw = sp.getString("list", null) ?: return defaults
        return try {
            val a = JSONArray(raw)
            (0 until a.length()).map { a.getString(it) }
        } catch (_: Exception) {
            defaults
        }
    }

    fun save(c: Context, list: List<String>) {
        val a = JSONArray()
        list.forEach { a.put(it) }
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("list", a.toString()).apply()
    }
}

@Composable
fun TemplatesDialog(onPick: (String) -> Unit, onDismiss: () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var list by remember { mutableStateOf(Templates.load(context)) }
    var adding by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Mẫu tin soạn sẵn") },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                list.forEachIndexed { i, t ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            t,
                            fontSize = 14.sp,
                            modifier = Modifier.weight(1f).clickable { onPick(t) }.padding(vertical = 8.dp)
                        )
                        TextButton(onClick = {
                            list = list.filterIndexed { j, _ -> j != i }
                            Templates.save(context, list)
                        }) { Text("Xóa", color = Color(0xFFE5484D)) }
                    }
                    HorizontalDivider()
                }
                Spacer(modifier = Modifier.height(10.dp))
                OutlinedTextField(
                    value = adding, onValueChange = { adding = it },
                    label = { Text("Thêm mẫu mới") }, modifier = Modifier.fillMaxWidth(), minLines = 2
                )
                TextButton(
                    enabled = adding.isNotBlank(),
                    onClick = {
                        list = list + adding.trim()
                        Templates.save(context, list)
                        adding = ""
                    }
                ) { Text("Lưu mẫu") }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Đóng") } }
    )
}
