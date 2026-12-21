package com.example.callapp

import android.provider.CallLog
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Backspace
import androidx.compose.material.icons.automirrored.filled.CallMade
import androidx.compose.material.icons.automirrored.filled.CallMissed
import androidx.compose.material.icons.automirrored.filled.CallReceived
import androidx.compose.material.icons.filled.Call
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.text.DateFormat
import java.util.Date

private val CallGreen = Color(0xFF2E9E4F)

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun DialerScreen(onCall: (String) -> Unit, modifier: Modifier = Modifier, initialNumber: String = "") {
    var number by remember { mutableStateOf(initialNumber) }
    val keys = listOf(
        listOf("1", "2", "3"),
        listOf("4", "5", "6"),
        listOf("7", "8", "9"),
        listOf("*", "0", "#"),
    )

    Column(
        modifier = modifier.fillMaxSize().padding(horizontal = 24.dp, vertical = 16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
            Text(
                text = number.ifEmpty { "Nhập số điện thoại" },
                fontSize = if (number.length > 12) 28.sp else 38.sp,
                fontWeight = FontWeight.Medium,
                textAlign = TextAlign.Center,
                color = if (number.isEmpty()) MaterialTheme.colorScheme.outline
                else MaterialTheme.colorScheme.onSurface,
            )
        }

        keys.forEach { row ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                row.forEach { key ->
                    Surface(
                        modifier = Modifier
                            .weight(1f)
                            .padding(6.dp)
                            .aspectRatio(1.6f),
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        onClick = { number += key },
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(key, fontSize = 28.sp, fontWeight = FontWeight.Medium)
                        }
                    }
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceEvenly,
        ) {
            Spacer(Modifier.size(56.dp))
            Button(
                onClick = { onCall(number) },
                enabled = number.isNotEmpty(),
                shape = CircleShape,
                colors = ButtonDefaults.buttonColors(containerColor = CallGreen),
                modifier = Modifier.size(72.dp),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp),
            ) {
                Icon(Icons.Filled.Call, contentDescription = "Gọi", modifier = Modifier.size(32.dp))
            }
            Box(
                modifier = Modifier
                    .size(56.dp)
                    .combinedClickable(
                        enabled = number.isNotEmpty(),
                        onClick = { number = number.dropLast(1) },
                        onLongClick = { number = "" },
                    ),
                contentAlignment = Alignment.Center,
            ) {
                if (number.isNotEmpty()) {
                    Icon(Icons.AutoMirrored.Filled.Backspace, contentDescription = "Xóa")
                }
            }
        }
    }
}

@Composable
fun ContactsScreen(
    contacts: List<Contact>,
    permissionGranted: Boolean,
    onRequestPermission: () -> Unit,
    onCall: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    var query by remember { mutableStateOf("") }
    val filtered = remember(contacts, query) {
        if (query.isBlank()) contacts
        else contacts.filter { it.name.contains(query, true) || it.number.contains(query) }
    }

    Column(modifier = modifier.fillMaxSize()) {
        if (!permissionGranted) {
            PermissionNotice("Cần quyền đọc danh bạ để hiển thị danh sách liên hệ.", onRequestPermission)
            return@Column
        }
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            label = { Text("Tìm kiếm") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth().padding(16.dp),
        )
        if (filtered.isEmpty()) {
            EmptyNotice("Không có liên hệ nào")
        } else {
            LazyColumn {
                items(filtered) { contact ->
                    ListItem(
                        headlineContent = { Text(contact.name) },
                        supportingContent = { Text(contact.number) },
                        trailingContent = {
                            IconButton(onClick = { onCall(contact.number) }) {
                                Icon(Icons.Filled.Call, "Gọi ${contact.name}", tint = CallGreen)
                            }
                        },
                        modifier = Modifier.clickable { onCall(contact.number) },
                    )
                }
            }
        }
    }
}

@Composable
fun CallLogScreen(
    entries: List<CallEntry>,
    permissionGranted: Boolean,
    onRequestPermission: () -> Unit,
    onCall: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val dateFormat = remember { DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT) }

    Column(modifier = modifier.fillMaxSize()) {
        if (!permissionGranted) {
            PermissionNotice("Cần quyền đọc nhật ký cuộc gọi để hiển thị lịch sử.", onRequestPermission)
            return@Column
        }
        if (entries.isEmpty()) {
            EmptyNotice("Chưa có cuộc gọi nào")
            return@Column
        }
        LazyColumn {
            items(entries) { e ->
                val missed = e.type == CallLog.Calls.MISSED_TYPE || e.type == CallLog.Calls.REJECTED_TYPE
                ListItem(
                    leadingContent = {
                        when (e.type) {
                            CallLog.Calls.INCOMING_TYPE ->
                                Icon(Icons.AutoMirrored.Filled.CallReceived, "Cuộc gọi đến", tint = CallGreen)
                            CallLog.Calls.OUTGOING_TYPE ->
                                Icon(Icons.AutoMirrored.Filled.CallMade, "Cuộc gọi đi", tint = CallGreen)
                            else ->
                                Icon(Icons.AutoMirrored.Filled.CallMissed, "Cuộc gọi nhỡ", tint = MaterialTheme.colorScheme.error)
                        }
                    },
                    headlineContent = {
                        Text(
                            e.name?.takeIf { it.isNotBlank() } ?: e.number.ifBlank { "Số ẩn" },
                            color = if (missed) MaterialTheme.colorScheme.error else Color.Unspecified,
                        )
                    },
                    supportingContent = {
                        Text(dateFormat.format(Date(e.date)) + if (e.durationSec > 0) " · ${formatDuration(e.durationSec)}" else "")
                    },
                    trailingContent = {
                        if (e.number.isNotBlank()) {
                            IconButton(onClick = { onCall(e.number) }) {
                                Icon(Icons.Filled.Call, "Gọi lại", tint = CallGreen)
                            }
                        }
                    },
                    modifier = Modifier.clickable(enabled = e.number.isNotBlank()) { onCall(e.number) },
                )
            }
        }
    }
}

private fun formatDuration(sec: Long): String {
    val m = sec / 60
    val s = sec % 60
    return if (m > 0) "${m} phút ${s} giây" else "${s} giây"
}

@Composable
private fun PermissionNotice(message: String, onRequest: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(message, textAlign = TextAlign.Center)
        Spacer(Modifier.size(16.dp))
        Button(onClick = onRequest) { Text("Cấp quyền") }
    }
}

@Composable
private fun EmptyNotice(message: String) {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text(message, color = MaterialTheme.colorScheme.outline)
    }
}
