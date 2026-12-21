package com.duhacnc.ducall

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.CallLog
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Backspace
import androidx.compose.material.icons.automirrored.filled.CallMade
import androidx.compose.material.icons.automirrored.filled.CallMissed
import androidx.compose.material.icons.automirrored.filled.CallReceived
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import java.text.SimpleDateFormat
import java.util.*

private val OppoBg = Color(0xFFF3F5F7)
private val OppoGreen = Color(0xFF07C160)
private val OppoGreenSoft = Color(0xFFE8F8EF)
private val OppoTextPrimary = Color(0xFF161B22)
private val OppoTextSecondary = Color(0xFF5C6672)

class MainActivity : ComponentActivity() {

    private var initialDialNumber by mutableStateOf("")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        extractDialIntent(intent)

        setContent {
            MaterialTheme(
                colorScheme = lightColorScheme(
                    primary = OppoGreen,
                    background = OppoBg,
                    surface = Color.White
                )
            ) {
                OppoDialerScreen(
                    initialNumber = initialDialNumber,
                    onInitialNumberConsumed = { initialDialNumber = "" }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        extractDialIntent(intent)
    }

    private fun extractDialIntent(intent: Intent?) {
        val data = intent?.data
        if (data != null && data.scheme == "tel") {
            initialDialNumber = data.schemeSpecificPart ?: ""
        }
    }
}

@Composable
fun OppoDialerScreen(
    initialNumber: String,
    onInitialNumberConsumed: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    val settingsState = remember { mutableStateOf(SettingsManager.load(context)) }
    val settings = settingsState.value

    var selectedTab by remember { mutableIntStateOf(0) } // 0 = Gần đây, 1 = Danh bạ, 2 = Cài đặt
    var showDialpad by remember { mutableStateOf(settings.autoOpenDialpad) }
    var dialedNumber by remember { mutableStateOf("") }
    var searchQuery by remember { mutableStateOf("") }

    var isDefault by remember { mutableStateOf(TelecomHelper.isDefaultDialer(context)) }
    var simList by remember { mutableStateOf<List<SimInfo>>(emptyList()) }
    var contacts by remember { mutableStateOf<List<ContactItem>>(emptyList()) }
    var callLogs by remember { mutableStateOf<List<CallLogItem>>(emptyList()) }
    var recordings by remember { mutableStateOf<List<RecordingFileItem>>(emptyList()) }

    var pendingSimPickerNumber by remember { mutableStateOf<String?>(null) }
    var saveDialogNumber by remember { mutableStateOf<String?>(null) }

    fun updateSettings(next: DialerPrefs) {
        SettingsManager.save(context, next)
        settingsState.value = next
    }

    fun refreshAll() {
        isDefault = TelecomHelper.isDefaultDialer(context)
        val loadedSims = TelecomHelper.getSimList(context)
        val loadedContacts = TelecomHelper.loadContacts(context)
        simList = loadedSims
        contacts = loadedContacts
        callLogs = TelecomHelper.loadCallLogs(context, loadedContacts, loadedSims)
        recordings = CallRecorder.listRecordings(context)
    }

    val requiredPermissions = remember {
        buildList {
            add(Manifest.permission.CALL_PHONE)
            add(Manifest.permission.READ_PHONE_STATE)
            add(Manifest.permission.READ_CONTACTS)
            add(Manifest.permission.WRITE_CONTACTS)
            add(Manifest.permission.READ_CALL_LOG)
            add(Manifest.permission.WRITE_CALL_LOG)
            add(Manifest.permission.RECORD_AUDIO)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                add(Manifest.permission.READ_PHONE_NUMBERS)
                add(Manifest.permission.ANSWER_PHONE_CALLS)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }.toTypedArray()
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        refreshAll()
    }

    val defaultDialerLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        refreshAll()
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                val allGranted = requiredPermissions.all {
                    ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
                }
                if (allGranted) refreshAll()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(Unit) {
        val allGranted = requiredPermissions.all {
            ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
        }
        if (!allGranted) {
            permissionLauncher.launch(requiredPermissions)
        } else {
            refreshAll()
        }
    }

    LaunchedEffect(initialNumber) {
        if (initialNumber.isNotEmpty()) {
            dialedNumber = initialNumber
            showDialpad = true
            onInitialNumberConsumed()
        }
    }

    fun initiateCall(number: String, sim: SimInfo?) {
        if (number.isBlank()) return
        if (sim != null) {
            TelecomHelper.placeCall(context, number, sim.handle)
        } else if (simList.size <= 1) {
            TelecomHelper.placeCall(context, number, simList.firstOrNull()?.handle)
        } else {
            pendingSimPickerNumber = number
        }
    }

    Scaffold(
        containerColor = if (settings.isDarkTheme) Color(0xFF12171E) else OppoBg,
        bottomBar = {
            NavigationBar(containerColor = if (settings.isDarkTheme) Color(0xFF1D242E) else Color.White) {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Icon(Icons.Default.Call, contentDescription = null) },
                    label = { Text("Gần đây") }
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = { Icon(Icons.Default.Contacts, contentDescription = null) },
                    label = { Text("Danh bạ") }
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = {
                        selectedTab = 2
                        recordings = CallRecorder.listRecordings(context)
                    },
                    icon = { Icon(Icons.Default.Settings, contentDescription = null) },
                    label = { Text("Cài đặt") }
                )
            }
        },
        floatingActionButton = {
            if (selectedTab != 2 && !showDialpad) {
                FloatingActionButton(
                    onClick = { showDialpad = true },
                    containerColor = OppoGreen,
                    contentColor = Color.White,
                    shape = CircleShape
                ) {
                    Icon(Icons.Default.Dialpad, contentDescription = "Mở bàn phím")
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                Surface(color = Color.White) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 12.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = if (selectedTab == 0) "Du Call" else "Danh bạ",
                                fontSize = 26.sp,
                                fontWeight = FontWeight.Bold,
                                color = OppoTextPrimary
                            )
                            Row {
                                IconButton(onClick = { saveDialogNumber = dialedNumber }) {
                                    Icon(
                                        Icons.Default.PersonAdd,
                                        contentDescription = "Thêm liên hệ",
                                        tint = OppoTextPrimary
                                    )
                                }
                                IconButton(onClick = { refreshAll() }) {
                                    Icon(
                                        Icons.Default.Refresh,
                                        contentDescription = "Làm mới",
                                        tint = OppoTextPrimary
                                    )
                                }
                            }
                        }

                        if (!isDefault) {
                            Spacer(modifier = Modifier.height(8.dp))
                            Card(
                                colors = CardDefaults.cardColors(containerColor = OppoGreenSoft),
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        defaultDialerLauncher.launch(
                                            TelecomHelper.createDefaultDialerIntent(context)
                                        )
                                    }
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(Icons.Default.VerifiedUser, contentDescription = null, tint = OppoGreen)
                                    Spacer(modifier = Modifier.width(10.dp))
                                    Text(
                                        text = "Chạm để đặt làm ứng dụng Gọi điện mặc định",
                                        color = OppoTextPrimary,
                                        fontWeight = FontWeight.Medium,
                                        fontSize = 14.sp
                                    )
                                }
                            }
                        }

                        if (selectedTab == 1 && !(showDialpad && dialedNumber.isNotEmpty())) {
                            Spacer(modifier = Modifier.height(10.dp))
                            OutlinedTextField(
                                value = searchQuery,
                                onValueChange = { searchQuery = it },
                                placeholder = { Text("Tìm tên hoặc số điện thoại...") },
                                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                                singleLine = true,
                                shape = RoundedCornerShape(24.dp),
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }

                val filteredContacts = remember(contacts, searchQuery, dialedNumber, showDialpad) {
                    val qRaw = if (showDialpad && dialedNumber.isNotEmpty()) dialedNumber else searchQuery
                    if (qRaw.isBlank()) contacts
                    else {
                        val qFolded = TelecomHelper.foldVietnamese(qRaw)
                        contacts.filter {
                            TelecomHelper.foldVietnamese(it.name).contains(qFolded) ||
                                TelecomHelper.normalizeNumber(it.number).contains(qRaw)
                        }
                    }
                }

                if (selectedTab == 2) {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(12.dp, 8.dp, 12.dp, 90.dp)
                    ) {
                        item {
                            Card(
                                colors = CardDefaults.cardColors(
                                    containerColor = if (settings.isDarkTheme) Color(0xFF1D242E) else Color.White
                                ),
                                shape = RoundedCornerShape(16.dp),
                                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Text(
                                        "Giao diện & Hiển thị",
                                        fontWeight = FontWeight.Bold,
                                        color = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            "Chế độ tối",
                                            color = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                        )
                                        Switch(
                                            checked = settings.isDarkTheme,
                                            onCheckedChange = { updateSettings(settings.copy(isDarkTheme = it)) }
                                        )
                                    }
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            "Tự mở bàn phím khi vào app",
                                            color = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                        )
                                        Switch(
                                            checked = settings.autoOpenDialpad,
                                            onCheckedChange = { updateSettings(settings.copy(autoOpenDialpad = it)) }
                                        )
                                    }
                                }
                            }
                        }

                        item {
                            Card(
                                colors = CardDefaults.cardColors(
                                    containerColor = if (settings.isDarkTheme) Color(0xFF1D242E) else Color.White
                                ),
                                shape = RoundedCornerShape(16.dp),
                                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Text(
                                        "Ghi âm cuộc gọi (không phát thông báo)",
                                        fontWeight = FontWeight.Bold,
                                        color = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                    )
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            "Tự động ghi âm mọi cuộc gọi",
                                            color = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                        )
                                        Switch(
                                            checked = settings.autoRecordCalls,
                                            onCheckedChange = { updateSettings(settings.copy(autoRecordCalls = it)) }
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(
                                        "Định dạng: ${settings.recordingFormat.uppercase()} · Nguồn: ${settings.recordingSource}",
                                        fontSize = 12.sp,
                                        color = OppoTextSecondary
                                    )
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        FilterChip(
                                            selected = settings.recordingFormat == "m4a",
                                            onClick = { updateSettings(settings.copy(recordingFormat = "m4a")) },
                                            label = { Text("M4A") }
                                        )
                                        FilterChip(
                                            selected = settings.recordingFormat == "3gp",
                                            onClick = { updateSettings(settings.copy(recordingFormat = "3gp")) },
                                            label = { Text("3GP") }
                                        )
                                    }
                                }
                            }
                        }

                        item {
                            Text(
                                "Bản ghi âm đã lưu (${recordings.size})",
                                fontWeight = FontWeight.Bold,
                                color = if (settings.isDarkTheme) Color.White else OppoTextPrimary,
                                modifier = Modifier.padding(horizontal = 4.dp, vertical = 8.dp)
                            )
                        }

                        items(recordings, key = { it.path }) { rec ->
                            Card(
                                colors = CardDefaults.cardColors(
                                    containerColor = if (settings.isDarkTheme) Color(0xFF1D242E) else Color.White
                                ),
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    IconButton(onClick = { CallRecorder.togglePlayback(rec.path) }) {
                                        Icon(Icons.Default.PlayArrow, contentDescription = "Nghe", tint = OppoGreen)
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            rec.name,
                                            fontSize = 13.sp,
                                            color = if (settings.isDarkTheme) Color.White else OppoTextPrimary,
                                            maxLines = Int.MAX_VALUE
                                        )
                                        Text(
                                            "${rec.sizeKb} KB",
                                            fontSize = 11.sp,
                                            color = OppoTextSecondary
                                        )
                                    }
                                    IconButton(onClick = {
                                        CallRecorder.deleteRecording(rec.path)
                                        recordings = CallRecorder.listRecordings(context)
                                    }) {
                                        Icon(Icons.Default.Delete, contentDescription = "Xóa", tint = Color(0xFFE53935))
                                    }
                                }
                            }
                        }
                    }
                } else if (showDialpad && dialedNumber.isNotEmpty()) {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(12.dp, 8.dp, 12.dp, 360.dp)
                    ) {
                        items(filteredContacts, key = { "${it.id}_${it.number}" }) { contact ->
                            ContactRowItem(
                                contact = contact,
                                onCallClick = { initiateCall(contact.number, null) }
                            )
                        }
                    }
                } else if (selectedTab == 0) {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(
                            start = 12.dp,
                            top = 8.dp,
                            end = 12.dp,
                            bottom = if (showDialpad) 360.dp else 80.dp
                        )
                    ) {
                        items(callLogs, key = { it.id }) { log ->
                            CallLogRowItem(
                                item = log,
                                onCallClick = { initiateCall(log.number, null) },
                                onSaveClick = { saveDialogNumber = log.number }
                            )
                        }
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(
                            start = 12.dp,
                            top = 8.dp,
                            end = 12.dp,
                            bottom = if (showDialpad) 360.dp else 80.dp
                        )
                    ) {
                        items(filteredContacts, key = { "${it.id}_${it.number}" }) { contact ->
                            ContactRowItem(
                                contact = contact,
                                onCallClick = { initiateCall(contact.number, null) }
                            )
                        }
                    }
                }
            }

            AnimatedVisibility(
                visible = selectedTab != 2 && showDialpad,
                enter = slideInVertically { it },
                exit = slideOutVertically { it },
                modifier = Modifier.align(Alignment.BottomCenter)
            ) {
                OppoDialpad(
                    number = dialedNumber,
                    simList = simList,
                    onDigitClick = { dialedNumber += it },
                    onBackspace = {
                        if (dialedNumber.isNotEmpty()) {
                            dialedNumber = dialedNumber.dropLast(1)
                        }
                    },
                    onClear = { dialedNumber = "" },
                    onSaveContact = { saveDialogNumber = dialedNumber },
                    onCallWithSim = { sim -> initiateCall(dialedNumber, sim) },
                    onHide = { showDialpad = false }
                )
            }
        }
    }

    if (pendingSimPickerNumber != null) {
        val numberToCall = pendingSimPickerNumber!!
        AlertDialog(
            onDismissRequest = { pendingSimPickerNumber = null },
            title = { Text("Chọn SIM để gọi", fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    Text(numberToCall, color = OppoTextSecondary)
                    Spacer(modifier = Modifier.height(12.dp))
                    simList.forEach { sim ->
                        Card(
                            colors = CardDefaults.cardColors(containerColor = OppoBg),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp)
                                .clickable {
                                    pendingSimPickerNumber = null
                                    TelecomHelper.placeCall(context, numberToCall, sim.handle)
                                }
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.SimCard, contentDescription = null, tint = OppoGreen)
                                Spacer(modifier = Modifier.width(12.dp))
                                Text(
                                    text = "SIM ${sim.slotNumber} · ${sim.label}",
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 16.sp
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { pendingSimPickerNumber = null }) {
                    Text("Hủy")
                }
            }
        )
    }

    if (saveDialogNumber != null) {
        var nameInput by remember(saveDialogNumber) { mutableStateOf("") }
        var phoneInput by remember(saveDialogNumber) { mutableStateOf(saveDialogNumber ?: "") }

        AlertDialog(
            onDismissRequest = { saveDialogNumber = null },
            title = { Text("Lưu liên hệ mới", fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    OutlinedTextField(
                        value = nameInput,
                        onValueChange = { nameInput = it },
                        label = { Text("Tên liên hệ (không giới hạn độ dài)") },
                        maxLines = 6,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedTextField(
                        value = phoneInput,
                        onValueChange = { phoneInput = it },
                        label = { Text("Số điện thoại") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val ok = TelecomHelper.saveContact(context, nameInput, phoneInput)
                        if (ok) {
                            Toast.makeText(context, "Đã lưu liên hệ!", Toast.LENGTH_SHORT).show()
                            saveDialogNumber = null
                            refreshAll()
                        } else {
                            Toast.makeText(context, "Vui lòng nhập đủ tên và số", Toast.LENGTH_SHORT).show()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = OppoGreen)
                ) {
                    Text("Lưu")
                }
            },
            dismissButton = {
                TextButton(onClick = { saveDialogNumber = null }) {
                    Text("Đóng")
                }
            }
        )
    }
}

@Composable
fun CallLogRowItem(
    item: CallLogItem,
    onCallClick: () -> Unit,
    onSaveClick: () -> Unit
) {
    val dateStr = remember(item.date) {
        SimpleDateFormat("dd/MM HH:mm", Locale.getDefault()).format(Date(item.date))
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp)
            .clickable { onCallClick() }
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val (icon, tint) = when (item.type) {
                CallLog.Calls.MISSED_TYPE -> Icons.AutoMirrored.Filled.CallMissed to Color(0xFFE53935)
                CallLog.Calls.OUTGOING_TYPE -> Icons.AutoMirrored.Filled.CallMade to OppoGreen
                else -> Icons.AutoMirrored.Filled.CallReceived to Color(0xFF1E88E5)
            }
            Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(22.dp))
            Spacer(modifier = Modifier.width(12.dp))

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = item.displayName ?: item.number,
                    fontSize = 16.sp,
                    lineHeight = 22.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (item.type == CallLog.Calls.MISSED_TYPE) Color(0xFFE53935) else OppoTextPrimary,
                    maxLines = Int.MAX_VALUE
                )
                if (item.displayName != null) {
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = item.number,
                        fontSize = 13.sp,
                        color = OppoTextSecondary
                    )
                }
                Spacer(modifier = Modifier.height(2.dp))
                val simPart = item.simSlot?.let { "SIM $it · " } ?: ""
                Text(
                    text = "$simPart$dateStr",
                    fontSize = 12.sp,
                    color = Color(0xFF8A94A0)
                )
            }

            if (item.displayName == null) {
                IconButton(onClick = onSaveClick) {
                    Icon(Icons.Default.PersonAddAlt1, contentDescription = "Lưu tên", tint = OppoGreen)
                }
            }
        }
    }
}

@Composable
fun ContactRowItem(
    contact: ContactItem,
    onCallClick: () -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp)
            .clickable { onCallClick() }
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(42.dp)
                    .clip(CircleShape)
                    .background(OppoGreenSoft),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = contact.name.firstOrNull()?.uppercase() ?: "#",
                    color = OppoGreen,
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp
                )
            }
            Spacer(modifier = Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = contact.name,
                    fontSize = 16.sp,
                    lineHeight = 22.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = OppoTextPrimary,
                    maxLines = Int.MAX_VALUE
                )
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = contact.number,
                    fontSize = 13.sp,
                    color = OppoTextSecondary
                )
            }
            Icon(Icons.Default.Call, contentDescription = "Gọi", tint = OppoGreen)
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun OppoDialpad(
    number: String,
    simList: List<SimInfo>,
    onDigitClick: (String) -> Unit,
    onBackspace: () -> Unit,
    onClear: () -> Unit,
    onSaveContact: () -> Unit,
    onCallWithSim: (SimInfo?) -> Unit,
    onHide: () -> Unit
) {
    Surface(
        color = Color.White,
        shadowElevation = 16.dp,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            if (number.isNotEmpty()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onSaveContact) {
                        Icon(Icons.Default.PersonAdd, contentDescription = "Lưu số", tint = OppoGreen)
                    }
                    Text(
                        text = number,
                        fontSize = 26.sp,
                        fontWeight = FontWeight.Bold,
                        color = OppoTextPrimary,
                        modifier = Modifier.weight(1f),
                        maxLines = 2
                    )
                    // Đã sửa lỗi biên dịch: dùng combinedClickable thay vì IconButton(onLongClick = null)
                    Box(
                        modifier = Modifier
                            .size(48.dp)
                            .clip(CircleShape)
                            .combinedClickable(
                                onClick = onBackspace,
                                onLongClick = onClear
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.AutoMirrored.Filled.Backspace,
                            contentDescription = "Xóa (giữ để xóa hết)",
                            tint = OppoTextSecondary
                        )
                    }
                }
            }

            val keys = listOf(
                listOf("1" to "", "2" to "ABC", "3" to "DEF"),
                listOf("4" to "GHI", "5" to "JKL", "6" to "MNO"),
                listOf("7" to "PQRS", "8" to "TUV", "9" to "WXYZ"),
                listOf("*" to "", "0" to "+", "#" to "")
            )

            keys.forEach { row ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 3.dp),
                    horizontalArrangement = Arrangement.SpaceEvenly
                ) {
                    row.forEach { (digit, sub) ->
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .height(54.dp)
                                .padding(horizontal = 6.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .background(OppoBg)
                                .clickable { onDigitClick(digit) },
                            contentAlignment = Alignment.Center
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(
                                    text = digit,
                                    fontSize = 22.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = OppoTextPrimary
                                )
                                if (sub.isNotEmpty()) {
                                    Text(
                                        text = sub,
                                        fontSize = 10.sp,
                                        color = OppoTextSecondary
                                    )
                                }
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (simList.size >= 2) {
                    simList.take(2).forEach { sim ->
                        Button(
                            onClick = { onCallWithSim(sim) },
                            colors = ButtonDefaults.buttonColors(containerColor = OppoGreen),
                            shape = RoundedCornerShape(26.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(50.dp)
                        ) {
                            Icon(Icons.Default.Call, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = "SIM ${sim.slotNumber}",
                                fontWeight = FontWeight.Bold,
                                maxLines = 1
                            )
                        }
                    }
                } else {
                    Button(
                        onClick = { onCallWithSim(simList.firstOrNull()) },
                        colors = ButtonDefaults.buttonColors(containerColor = OppoGreen),
                        shape = RoundedCornerShape(26.dp),
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp)
                    ) {
                        Icon(Icons.Default.Call, contentDescription = null)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Gọi", fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    }
                }

                IconButton(
                    onClick = onHide,
                    modifier = Modifier
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(OppoBg)
                ) {
                    Icon(
                        Icons.Default.KeyboardArrowDown,
                        contentDescription = "Ẩn bàn phím",
                        tint = OppoTextPrimary
                    )
                }
            }
        }
    }
}
