package com.example.callapp

import android.Manifest
import android.app.role.RoleManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.telecom.TelecomManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Contacts
import androidx.compose.material.icons.filled.Dialpad
import androidx.compose.material.icons.filled.History
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Mở từ liên kết tel: ở app khác thì điền sẵn số vào bàn phím
        val initial = intent?.data?.takeIf { it.scheme == "tel" }?.schemeSpecificPart.orEmpty()
        setContent {
            val colors = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                dynamicLightColorScheme(this)
            } else {
                lightColorScheme()
            }
            MaterialTheme(colorScheme = colors) {
                CallApp(initialNumber = initial)
            }
        }
    }
}

private val ALL_PERMISSIONS: Array<String> = buildList {
    add(Manifest.permission.CALL_PHONE)
    add(Manifest.permission.READ_PHONE_STATE)
    add(Manifest.permission.READ_CONTACTS)
    add(Manifest.permission.READ_CALL_LOG)
    if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
}.toTypedArray()

@Composable
fun CallApp(initialNumber: String = "") {
    val context = LocalContext.current
    var tab by remember { mutableIntStateOf(0) }
    var contacts by remember { mutableStateOf(emptyList<Contact>()) }
    var callLog by remember { mutableStateOf(emptyList<CallEntry>()) }
    var contactsGranted by remember { mutableStateOf(hasPermission(context, Manifest.permission.READ_CONTACTS)) }
    var logGranted by remember { mutableStateOf(hasPermission(context, Manifest.permission.READ_CALL_LOG)) }
    var isDefault by remember { mutableStateOf(isDefaultDialer(context)) }

    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        contactsGranted = hasPermission(context, Manifest.permission.READ_CONTACTS)
        logGranted = hasPermission(context, Manifest.permission.READ_CALL_LOG)
    }
    val roleLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        isDefault = isDefaultDialer(context)
    }
    val requestAll = { permissionLauncher.launch(ALL_PERMISSIONS) }

    val requestDefaultDialer = {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val rm = context.getSystemService(RoleManager::class.java)
            if (rm.isRoleAvailable(RoleManager.ROLE_DIALER)) rm.createRequestRoleIntent(RoleManager.ROLE_DIALER) else null
        } else {
            Intent(TelecomManager.ACTION_CHANGE_DEFAULT_DIALER)
                .putExtra(TelecomManager.EXTRA_CHANGE_DEFAULT_DIALER_PACKAGE_NAME, context.packageName)
        }
        if (intent != null) roleLauncher.launch(intent)
    }

    LaunchedEffect(Unit) {
        if (ALL_PERMISSIONS.any { !hasPermission(context, it) }) requestAll()
    }
    LaunchedEffect(contactsGranted) {
        contacts = withContext(Dispatchers.IO) { loadContacts(context) }
    }
    // Tải lại lịch sử mỗi khi mở tab "Gần đây" để thấy cuộc gọi mới nhất
    LaunchedEffect(logGranted, tab) {
        if (tab == 2) callLog = withContext(Dispatchers.IO) { loadCallLog(context) }
    }

    val onCall = { number: String -> placeCall(context, number) }

    Scaffold(
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = tab == 0, onClick = { tab = 0 },
                    icon = { Icon(Icons.Filled.Dialpad, null) }, label = { Text("Bàn phím") },
                )
                NavigationBarItem(
                    selected = tab == 1, onClick = { tab = 1 },
                    icon = { Icon(Icons.Filled.Contacts, null) }, label = { Text("Danh bạ") },
                )
                NavigationBarItem(
                    selected = tab == 2, onClick = { tab = 2 },
                    icon = { Icon(Icons.Filled.History, null) }, label = { Text("Gần đây") },
                )
            }
        },
    ) { padding ->
        Column(modifier = Modifier.padding(padding).fillMaxSize()) {
            if (!isDefault) {
                Card(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Text("Đặt làm ứng dụng điện thoại mặc định để nhận cuộc gọi đến.", modifier = Modifier.weight(1f))
                        Button(onClick = { requestDefaultDialer() }) { Text("Đặt") }
                    }
                }
            }
            Box(modifier = Modifier.weight(1f)) {
                when (tab) {
                    0 -> DialerScreen(onCall = onCall, initialNumber = initialNumber)
                    1 -> ContactsScreen(contacts, contactsGranted, { requestAll() }, onCall)
                    else -> CallLogScreen(callLog, logGranted, { requestAll() }, onCall)
                }
            }
        }
    }
}
