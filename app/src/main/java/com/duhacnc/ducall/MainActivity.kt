package com.duhacnc.ducall

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.CallLog
import android.widget.Toast
import androidx.compose.foundation.horizontalScroll
import kotlinx.coroutines.launch
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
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
        Background.requestOnce(this)
        KeepAliveService.start(this)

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
        intent?.getStringExtra("dial")?.takeIf { it.isNotBlank() }?.let { initialDialNumber = it }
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

    var selectedTab by remember { mutableIntStateOf(UiMem.tab) } // 0 = Gần đây, 1 = Danh bạ, 2 = Cài đặt
    SideEffect { UiMem.tab = selectedTab }
    val contactsListState = androidx.compose.foundation.lazy.rememberLazyListState(UiMem.contactIndex, UiMem.contactOffset)
    LaunchedEffect(contactsListState) {
        androidx.compose.runtime.snapshotFlow { contactsListState.firstVisibleItemIndex to contactsListState.firstVisibleItemScrollOffset }
            .collect { (i, o) -> UiMem.contactIndex = i; UiMem.contactOffset = o }
    }
    var showDialpad by remember { mutableStateOf(settings.autoOpenDialpad) }
    var dialedNumber by remember { mutableStateOf("") }
    var dialCursor by remember { mutableIntStateOf(0) }
    var searchQuery by remember { mutableStateOf(UiMem.search) }
    SideEffect { UiMem.search = searchQuery }

    var isDefault by remember { mutableStateOf(TelecomHelper.isDefaultDialer(context)) }
    var simList by remember { mutableStateOf<List<SimInfo>>(emptyList()) }
    var contacts by remember { mutableStateOf<List<ContactItem>>(emptyList()) }
    var callLogs by remember { mutableStateOf<List<CallLogItem>>(emptyList()) }
    val groupedLogs = remember(callLogs) { groupCallLogs(callLogs) }
    var recordings by remember { mutableStateOf<List<RecordingFileItem>>(emptyList()) }

    var pendingSimPickerNumber by remember { mutableStateOf<String?>(null) }
    var saveDialogNumber by remember { mutableStateOf<String?>(null) }

    // Menu giữ lâu, màn hình chi tiết và hộp thoại sửa tên cho một cuộc gọi
    var menuLog by remember { mutableStateOf<CallLogItem?>(null) }
    var placeTarget by remember { mutableStateOf<Pair<String, String>?>(null) }
    placeTarget?.let { (n, nm) -> PlaceDialog(n, nm) { placeTarget = null } }
    var detailLog by remember { mutableStateOf<CallLogItem?>(null) }
    var editLog by remember { mutableStateOf<CallLogItem?>(null) }
    var historyForDetail by remember { mutableStateOf<List<CallLogItem>>(emptyList()) }

    var overlayOk by remember { mutableStateOf(android.provider.Settings.canDrawOverlays(context)) }

    fun updateSettings(next: DialerPrefs) {
        SettingsManager.save(context, next)
        settingsState.value = next
    }

    fun refreshAll() {
        overlayOk = android.provider.Settings.canDrawOverlays(context)
        isDefault = TelecomHelper.isDefaultDialer(context)
        val loadedSims = TelecomHelper.getSimList(context)
        val loadedContacts = TelecomHelper.loadContacts(context)
        simList = loadedSims
        contacts = loadedContacts
        callLogs = TelecomHelper.loadCallLogs(context, loadedContacts, loadedSims)
        recordings = CallRecorder.listRecordings(context)
    }

    var showContactSettings by remember { mutableStateOf(false) }
    var extrasTick by remember { mutableIntStateOf(0) }
    var contactFilter by remember { mutableStateOf(UiMem.filter) }
    SideEffect { UiMem.filter = contactFilter }
    var contactSource by remember { mutableStateOf(ContactTools.savedSource(context)) }
    val scopeIO = rememberCoroutineScope()
    val importLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scopeIO.launch {
            val r = withContext(Dispatchers.IO) {
                try { ContactTools.importVcf(context, uri, contacts) } catch (_: Exception) { -1 to 0 }
            }
            Toast.makeText(
                context,
                if (r.first < 0) "Không đọc được file danh bạ" else "Đã nhập ${r.first} liên hệ mới, bỏ qua ${r.second} liên hệ trùng số",
                Toast.LENGTH_LONG
            ).show()
            refreshAll()
        }
    }
    val exportLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/x-vcard")) { uri ->
        if (uri != null) scopeIO.launch {
            val n = withContext(Dispatchers.IO) {
                try { ContactTools.exportVcf(context, uri, contacts) } catch (_: Exception) { -1 }
            }
            Toast.makeText(
                context,
                if (n < 0) "Xuất danh bạ thất bại" else "Đã xuất $n liên hệ ra file .vcf",
                Toast.LENGTH_LONG
            ).show()
        }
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
            dialCursor = initialNumber.length
            selectedTab = 0
            showDialpad = true
            onInitialNumberConsumed()
        }
    }

    LaunchedEffect(detailLog?.id) {
        val d = detailLog
        historyForDetail = if (d == null) emptyList() else withContext(Dispatchers.IO) {
            TelecomHelper.loadHistoryForNumber(context, d.number, simList)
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

    val endedCall by CallManager.endedCall.collectAsState()
    var noteTarget by remember { mutableStateOf<Pair<String, String>?>(null) }
    var labelTarget by remember { mutableStateOf<String?>(null) }
    labelTarget?.let { LabelDialog(it) { labelTarget = null; extrasTick++ } }
    endedCall?.let { e ->
        // Bỏ qua nếu cuộc gọi đã kết thúc quá 30 phút
        if (System.currentTimeMillis() - e.at > 30 * 60_000L) CallManager.clearEnded()
        else NoteDialog(e.number, e.name) { CallManager.clearEnded() }
    }
    noteTarget?.let { (n, nm) -> NoteDialog(n, nm) { noteTarget = null } }

    if (showContactSettings) {
        val sources = remember(showContactSettings) { ContactTools.availableSources(context) }
        AlertDialog(
            onDismissRequest = { showContactSettings = false },
            title = { Text("Cài đặt danh bạ") },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                    Text("Tổng cộng ${ContactTools.contactCount(contacts)} liên hệ", fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(12.dp))
                    Text("Nhập danh bạ", fontWeight = FontWeight.Bold)
                    Text("Từ file .vcf trên máy hoặc Google Drive. Liên hệ trùng số sẽ được bỏ qua.", fontSize = 12.sp, color = OppoTextSecondary)
                    TextButton(onClick = {
                        showContactSettings = false
                        importLauncher.launch(arrayOf("text/x-vcard", "text/vcard", "text/directory", "application/octet-stream", "*/*"))
                    }) { Text("Chọn file .vcf để nhập", color = OppoGreen) }
                    Text("Xuất danh bạ", fontWeight = FontWeight.Bold)
                    Text("Lưu toàn bộ danh bạ thành file .vcf, có thể chọn lưu lên Google Drive.", fontSize = 12.sp, color = OppoTextSecondary)
                    TextButton(onClick = {
                        showContactSettings = false
                        exportLauncher.launch("danh_ba_du_call.vcf")
                    }) { Text("Xuất ra file .vcf", color = OppoGreen) }
                    Spacer(modifier = Modifier.height(8.dp))
                    Text("Nơi lưu liên hệ mới", fontWeight = FontWeight.Bold)
                    Text("Liên hệ thêm mới và nhập từ file sẽ lưu vào nơi này.", fontSize = 12.sp, color = OppoTextSecondary)
                    sources.forEach { src ->
                        Row(
                            modifier = Modifier.fillMaxWidth().clickable {
                                ContactTools.saveSource(context, src)
                                contactSource = src
                            }.padding(vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            RadioButton(selected = contactSource == src, onClick = {
                                ContactTools.saveSource(context, src)
                                contactSource = src
                            })
                            Text(src.label, fontSize = 14.sp)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showContactSettings = false }) { Text("Xong", color = OppoGreen) } }
        )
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
            if (selectedTab == 0 && !showDialpad) {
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
                            Column {
                                Text(
                                    text = if (selectedTab == 0) "Du Call" else "Danh bạ",
                                    fontSize = 26.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = OppoTextPrimary
                                )
                                if (selectedTab == 1) {
                                    Text(
                                        "Tổng cộng ${ContactTools.contactCount(contacts)} liên hệ",
                                        fontSize = 13.sp,
                                        color = OppoTextSecondary
                                    )
                                }
                            }
                            Row {
                                if (selectedTab == 1) {
                                    IconButton(onClick = { showContactSettings = true }) {
                                        Icon(
                                            Icons.Default.Settings,
                                            contentDescription = "Cài đặt danh bạ",
                                            tint = OppoTextPrimary
                                        )
                                    }
                                }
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

                        UpdateBanner("call", "DuCall.apk")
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

                        if (selectedTab == 1) {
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

                // Chỉ số tìm kiếm tính một lần khi danh bạ đổi, gõ phím chỉ còn so khớp chuỗi.
                val contactIndex = remember(contacts) {
                    contacts.map { c ->
                        ContactIdx(
                            c,
                            TelecomHelper.foldVietnamese(c.name),
                            canonicalPhone(c.number),
                            c.number.filter { it.isDigit() }
                        )
                    }
                }
                val filteredContacts = remember(contactIndex, searchQuery) {
                    val qRaw = searchQuery.trim()
                    if (qRaw.isBlank()) contacts
                    else {
                        val qFolded = TelecomHelper.foldVietnamese(qRaw)
                        val qDigits = qRaw.filter { it.isDigit() }
                        val qCanon = canonicalPhone(qRaw)
                        contactIndex.filter {
                            it.folded.contains(qFolded) ||
                                (qDigits.isNotEmpty() && (it.digits.contains(qDigits) || (qCanon.isNotEmpty() && it.canon.contains(qCanon))))
                        }.map { it.contact }
                    }
                }
                val dialTyped = remember(dialedNumber) { canonicalPhone(dialedNumber) }
                val dialMatched = remember(contactIndex, dialTyped) {
                    if (dialTyped.isEmpty()) emptyList() else contactIndex.filter { it.canon == dialTyped }.map { it.contact }
                }
                val dialSimilar = remember(contactIndex, dialTyped) {
                    if (dialTyped.length < 4) emptyList() else contactIndex
                        .filter { it.canon != dialTyped && it.canon.contains(dialTyped) }
                        .sortedBy {
                            when {
                                it.canon.startsWith(dialTyped) -> 0
                                it.canon.endsWith(dialTyped) -> 1
                                else -> 2
                            }
                        }
                        .take(40).map { it.contact }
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
                                    val textColor = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                    val notifOk = androidx.core.app.NotificationManagerCompat.from(context).areNotificationsEnabled()
                                    Text("Hiện cuộc gọi đến trên mọi app", fontWeight = FontWeight.Bold, color = textColor)
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(
                                        "Để thấy nút Trả lời / Từ chối khi đang dùng app khác, cần bật cả hai: Thông báo (" +
                                            (if (notifOk) "đã bật" else "đang TẮT") + ") và Hiển thị trên ứng dụng khác (" +
                                            (if (overlayOk) "đã bật" else "đang TẮT") + "). Máy Oppo còn cần bật \"Cửa sổ bật lên khi chạy nền\" trong thông tin ứng dụng.",
                                        fontSize = 13.sp,
                                        color = OppoTextSecondary
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Button(
                                            onClick = {
                                                context.startActivity(
                                                    Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                                        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, context.packageName)
                                                )
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = OppoGreen)
                                        ) { Text("Thông báo") }
                                        Button(
                                            onClick = {
                                                context.startActivity(
                                                    Intent(
                                                        android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                                        Uri.parse("package:${context.packageName}")
                                                    )
                                                )
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = OppoGreen)
                                        ) { Text("Hiện trên app") }
                                        Button(
                                            onClick = {
                                                context.startActivity(
                                                    Intent(
                                                        android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                                        Uri.parse("package:${context.packageName}")
                                                    )
                                                )
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = OppoGreen)
                                        ) { Text("Chi tiết") }
                                    }
                                }
                            }
                        }
                        item {
                            var tick by remember { mutableIntStateOf(0) }
                            val rem = remember(tick) { CallNotes.reminders(context) }
                            val nts = remember(tick) { CallNotes.notes(context).take(8) }
                            Card(
                                colors = CardDefaults.cardColors(
                                    containerColor = if (settings.isDarkTheme) Color(0xFF1D242E) else Color.White
                                ),
                                shape = RoundedCornerShape(16.dp),
                                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    val textColor = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                    Text("Ghi chú & nhắc gọi lại", fontWeight = FontWeight.Bold, color = textColor)
                                    Spacer(modifier = Modifier.height(6.dp))
                                    if (rem.isEmpty() && nts.isEmpty()) {
                                        Text(
                                            "Chưa có. Sau mỗi cuộc gọi app sẽ hỏi ghi chú, hoặc giữ một dòng trong Gần đây / Danh bạ rồi chọn \"Ghi chú / nhắc gọi lại\".",
                                            fontSize = 13.sp, color = OppoTextSecondary
                                        )
                                    }
                                    rem.forEach { r ->
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Text(
                                                "Nhắc ${CallNotes.fmt(r.at)}: ${r.name.ifBlank { r.number }}" + (if (r.text.isNotBlank()) " - ${r.text}" else ""),
                                                fontSize = 13.sp, color = textColor, modifier = Modifier.weight(1f)
                                            )
                                            TextButton(onClick = { CallNotes.deleteReminder(context, r.id); tick++ }) { Text("Xóa", color = Color(0xFFE5484D)) }
                                        }
                                    }
                                    nts.forEach { n ->
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Text(
                                                "${CallNotes.fmt(n.time)} ${n.name.ifBlank { n.number }}: ${n.text}",
                                                fontSize = 13.sp, color = OppoTextSecondary, modifier = Modifier.weight(1f)
                                            )
                                            TextButton(onClick = { CallNotes.deleteNote(context, n.id); tick++ }) { Text("Xóa", color = Color(0xFFE5484D)) }
                                        }
                                    }
                                }
                            }
                        }
                        item {
                            var dlg by remember { mutableStateOf("") }
                            val backupOut = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
                                if (uri != null) scopeIO.launch {
                                    val ok = withContext(Dispatchers.IO) {
                                        try { context.contentResolver.openOutputStream(uri, "wt")?.use { it.write(PrefsBackup.export(context).toByteArray()) }; true } catch (_: Exception) { false }
                                    }
                                    Toast.makeText(context, if (ok) "Đã sao lưu dữ liệu app" else "Sao lưu thất bại", Toast.LENGTH_LONG).show()
                                }
                            }
                            val backupIn = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
                                if (uri != null) scopeIO.launch {
                                    val ok = withContext(Dispatchers.IO) {
                                        try { PrefsBackup.import(context, context.contentResolver.openInputStream(uri)!!.use { it.readBytes().toString(Charsets.UTF_8) }) } catch (_: Exception) { false }
                                    }
                                    Toast.makeText(context, if (ok) "Đã khôi phục. Mở lại app để áp dụng đầy đủ" else "File sao lưu không hợp lệ", Toast.LENGTH_LONG).show()
                                    settingsState.value = SettingsManager.load(context)
                                    extrasTick++
                                }
                            }
                            when (dlg) {
                                "stats" -> StatsDialog(callLogs) { dlg = "" }
                                "dup" -> DuplicatesDialog(contacts, onMerged = { refreshAll() }) { dlg = "" }
                                "block" -> BlockListDialog { dlg = "" }
                            }
                            Card(
                                colors = CardDefaults.cardColors(
                                    containerColor = if (settings.isDarkTheme) Color(0xFF1D242E) else Color.White
                                ),
                                shape = RoundedCornerShape(16.dp),
                                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    val textColor = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                    Text("Công cụ", fontWeight = FontWeight.Bold, color = textColor)
                                    listOf(
                                        "Thống kê cuộc gọi" to { dlg = "stats" },
                                        "Tìm và gộp liên hệ trùng số" to { dlg = "dup" },
                                        "Danh sách số bị chặn" to { dlg = "block" },
                                        "Sao lưu dữ liệu app ra file" to { backupOut.launch("du_call_sao_luu.json") },
                                        "Khôi phục dữ liệu app từ file" to { backupIn.launch(arrayOf("application/json", "*/*")) }
                                    ).forEach { (label, act) ->
                                        TextButton(onClick = act) { Text(label, color = OppoGreen) }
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
                                    val textColor = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                    val nm = context.getSystemService(android.app.NotificationManager::class.java)
                                    val chImportance = if (android.os.Build.VERSION.SDK_INT >= 26)
                                        nm.getNotificationChannel("incoming_call_v2")?.importance else null
                                    val fsiOk = if (android.os.Build.VERSION.SDK_INT >= 34) nm.canUseFullScreenIntent() else true
                                    val pm = context.getSystemService(android.os.PowerManager::class.java)
                                    val battOk = pm.isIgnoringBatteryOptimizations(context.packageName)
                                    val notifOn = androidx.core.app.NotificationManagerCompat.from(context).areNotificationsEnabled()
                                    fun mark(ok: Boolean) = if (ok) "✔ " else "✘ "
                                    Text("Kiểm tra cuộc gọi đến", fontWeight = FontWeight.Bold, color = textColor)
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(
                                        mark(isDefault) + "Là ứng dụng điện thoại mặc định\n" +
                                            mark(notifOn) + "Thông báo của app đang bật\n" +
                                            mark(chImportance == null || chImportance >= android.app.NotificationManager.IMPORTANCE_HIGH) +
                                            "Thông báo cuộc gọi ở mức cao (hiện banner)" +
                                            (if (chImportance != null) " [mức $chImportance]" else "") + "\n" +
                                            mark(overlayOk) + "Hiển thị trên ứng dụng khác\n" +
                                            mark(fsiOk) + "Cho phép thông báo toàn màn hình\n" +
                                            mark(battOk) + "Pin không bị hạn chế",
                                        fontSize = 13.sp,
                                        color = textColor
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(
                                        "Bấm \"Thử cuộc gọi đến\", rồi thoát sang app khác (hoặc khóa màn hình) trong 8 giây: phải thấy thẻ Trả lời / Từ chối và thông báo. Nếu không thấy, hãy chụp mục này gửi mình.",
                                        fontSize = 12.sp,
                                        color = OppoTextSecondary
                                    )
                                    var keepOn by remember { mutableStateOf(KeepAliveService.enabled(context)) }
                                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                        Text("Giữ app luôn sẵn sàng (giúp cuộc gọi đến không bị ẩn)", fontSize = 12.sp, color = textColor, modifier = Modifier.weight(1f))
                                        Switch(checked = keepOn, onCheckedChange = { keepOn = it; KeepAliveService.setEnabled(context, it) })
                                    }
                                    if (keepOn) {
                                        TextButton(onClick = {
                                            try {
                                                context.startActivity(
                                                    Intent(android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                                                        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, context.packageName)
                                                        .putExtra(android.provider.Settings.EXTRA_CHANNEL_ID, KeepAliveService.CHANNEL)
                                                )
                                            } catch (_: Exception) { }
                                        }) { Text("Ẩn thông báo này khỏi bảng thông báo", color = OppoGreen) }
                                        Text(
                                            "Trong màn hình mở ra, tắt \"Cho phép thông báo\" của mục này: thông báo biến mất, app vẫn chạy ngầm bình thường. Cuộc gọi đến vẫn hiện như cũ.",
                                            fontSize = 11.sp, color = OppoTextSecondary
                                        )
                                    }
                                    val trace = remember { CallTrace.read(context) }
                                    if (trace.isNotBlank()) {
                                        Spacer(modifier = Modifier.height(8.dp))
                                        Text("Nhật ký cuộc gọi gần nhất", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = textColor)
                                        Text(trace, fontSize = 11.sp, color = OppoTextSecondary)
                                    }
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Button(
                                        onClick = { CallTest.run(context) },
                                        colors = ButtonDefaults.buttonColors(containerColor = OppoGreen)
                                    ) { Text("Thử cuộc gọi đến") }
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
                                    val textColor = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                    Text("Bong bóng nổi khi gọi", fontWeight = FontWeight.Bold, color = textColor)
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(
                                        if (overlayOk) "Đã cấp quyền. Khi bạn thoát sang app khác lúc đang gọi, bong bóng sẽ nổi lên: chạm để kết thúc, quay lại màn hình gọi, tắt tiếng hoặc ghi âm."
                                        else "Cần cấp quyền hiển thị trên ứng dụng khác để hiện bong bóng nổi khi đang gọi.",
                                        fontSize = 13.sp,
                                        color = OppoTextSecondary
                                    )
                                    if (!overlayOk) {
                                        Spacer(modifier = Modifier.height(8.dp))
                                        Button(
                                            onClick = {
                                                context.startActivity(
                                                    Intent(
                                                        android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                                        Uri.parse("package:${context.packageName}")
                                                    )
                                                )
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = OppoGreen)
                                        ) { Text("Cấp quyền") }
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
                                    val tc = if (settings.isDarkTheme) Color.White else OppoTextPrimary
                                    Text("Ghi chú, nhắc gọi, yên tĩnh", fontWeight = FontWeight.Bold, color = tc)
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text("Hỏi ghi chú sau cuộc gọi", color = tc, modifier = Modifier.weight(1f))
                                        Switch(checked = settings.notesEnabled, onCheckedChange = { updateSettings(settings.copy(notesEnabled = it)) })
                                    }
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text("Nhắc gọi lại", color = tc, modifier = Modifier.weight(1f))
                                        Switch(checked = settings.remindersEnabled, onCheckedChange = { updateSettings(settings.copy(remindersEnabled = it)) })
                                    }
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text("Tránh bị làm phiền", color = tc, modifier = Modifier.weight(1f))
                                        Switch(checked = settings.dnd, onCheckedChange = { updateSettings(settings.copy(dnd = it)) })
                                    }
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(
                                        "Tránh bị làm phiền: cuộc gọi đến không đổ chuông, không rung, vẫn hiện thẻ cuộc gọi, và nhắc gọi lại hiện yên lặng. Số gắn nhãn \"Giao hàng\" vẫn đổ chuông bình thường.",
                                        fontSize = 12.sp, color = OppoTextSecondary
                                    )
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
                                    IconButton(onClick = { CallRecorder.togglePlayback(context, rec.path) }) {
                                        Icon(
                                            if (CallRecorder.playingPath == rec.path) Icons.Default.Stop else Icons.Default.PlayArrow,
                                            contentDescription = "Nghe", tint = OppoGreen
                                        )
                                    }
                                    Column(modifier = Modifier.weight(1f).clickable { CallRecorder.togglePlayback(context, rec.path) }) {
                                        Text(
                                            rec.name,
                                            fontSize = 13.sp,
                                            color = if (settings.isDarkTheme) Color.White else OppoTextPrimary,
                                            maxLines = Int.MAX_VALUE
                                        )
                                        Text(
                                            (if (rec.durationText.isNotEmpty()) "${rec.durationText} · " else "") + "${rec.sizeKb} KB",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = OppoGreen
                                        )
                                        if (rec.source.isNotEmpty()) Text(
                                            "Nguồn thu: ${rec.source}",
                                            fontSize = 11.sp,
                                            color = if (rec.source.startsWith("Micro máy")) Color(0xFFE65100) else OppoTextSecondary
                                        )
                                    }
                                    TextButton(onClick = { CallRecorder.share(context, rec.path, zalo = true) }) { Text("Zalo", color = Color(0xFF0068FF), fontWeight = FontWeight.Bold) }
                                    IconButton(onClick = { CallRecorder.share(context, rec.path, zalo = false) }) {
                                        Icon(Icons.Default.Share, contentDescription = "Chia sẻ", tint = OppoGreen)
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
                } else if (selectedTab == 0 && dialedNumber.isNotEmpty()) {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(12.dp, 8.dp, 12.dp, if (showDialpad) 360.dp else 90.dp)
                    ) {
                        if (!showDialpad) {
                            item(key = "clear_search") {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(bottom = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        "Đang tìm: $dialedNumber",
                                        fontSize = 13.sp,
                                        color = OppoTextSecondary,
                                        modifier = Modifier.weight(1f).padding(start = 4.dp)
                                    )
                                    TextButton(onClick = { dialedNumber = ""; dialCursor = 0 }) {
                                        Text("Xóa số", color = OppoGreen)
                                    }
                                }
                            }
                        }
                        val typed = dialTyped
                        val matched = dialMatched
                        val similar = dialSimilar
                        if (matched.isNotEmpty()) {
                            item(key = "saved_header") {
                                Text(
                                    "Đã lưu trong danh bạ",
                                    fontSize = 13.sp,
                                    color = OppoTextSecondary,
                                    modifier = Modifier.padding(start = 4.dp, bottom = 4.dp)
                                )
                            }
                            items(matched, key = { "m_${it.id}_${it.number}" }) { contact ->
                                ContactRowItem(
                                    contact = contact,
                                    onCallClick = { initiateCall(contact.number, null) }
                                )
                            }
                        } else {
                            item(key = "unknown_number_actions") {
                                UnknownNumberActions(
                                    number = dialedNumber,
                                    onSave = { saveDialogNumber = dialedNumber },
                                    onSms = { openSmsApp(context, dialedNumber) },
                                    onZalo = { openZalo(context, dialedNumber) }
                                )
                            }
                        }
                        if (similar.isNotEmpty()) {
                            item(key = "similar_header") {
                                Text(
                                    "Số trong danh bạ có chứa $typed",
                                    fontSize = 13.sp,
                                    color = OppoTextSecondary,
                                    modifier = Modifier.padding(start = 4.dp, top = 8.dp, bottom = 4.dp)
                                )
                            }
                            items(similar, key = { "s_${it.id}_${it.number}" }) { contact ->
                                ContactRowItem(
                                    contact = contact,
                                    onCallClick = { initiateCall(contact.number, null) }
                                )
                            }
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
                        items(groupedLogs, key = { it.first.id }) { (log, count) ->
                            CallLogRowItem(
                                item = log,
                                count = count,
                                onCallClick = { initiateCall(log.number, null) },
                                onLongClick = { menuLog = log },
                                onSaveClick = { saveDialogNumber = log.number }
                            )
                        }
                    }
                } else {
                    LazyColumn(
                        state = contactsListState,
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(
                            start = 12.dp,
                            top = 8.dp,
                            end = 12.dp,
                            bottom = 16.dp
                        )
                    ) {
                        item(key = "filter_chips") {
                            @Suppress("UNUSED_VARIABLE") val et = extrasTick
                            val groupNames = CallExtras.groupNames(context)
                            Row(
                                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(bottom = 6.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                (listOf("" to "Tất cả", "*fav" to "★ Yêu thích") + groupNames.map { it to it }).forEach { (key, label) ->
                                    FilterChip(
                                        selected = contactFilter == key,
                                        onClick = { contactFilter = key },
                                        label = { Text(label) }
                                    )
                                }
                            }
                        }
                        val shownContacts = run {
                            @Suppress("UNUSED_VARIABLE") val et = extrasTick
                            when (contactFilter) {
                                "" -> filteredContacts
                                "*fav" -> { val f = CallExtras.favorites(context); filteredContacts.filter { it.id in f } }
                                else -> filteredContacts.filter { CallExtras.group(context, it.id) == contactFilter }
                            }
                        }
                        items(shownContacts, key = { "${it.id}_${it.number}" }) { contact ->
                            ContactRowItem(
                                contact = contact,
                                onCallClick = { initiateCall(contact.number, null) },
                                onChanged = { extrasTick++ }
                            )
                        }
                    }
                }
            }

            AnimatedVisibility(
                visible = selectedTab == 0 && showDialpad,
                enter = slideInVertically { it },
                exit = slideOutVertically { it },
                modifier = Modifier.align(Alignment.BottomCenter)
            ) {
                OppoDialpad(
                    number = dialedNumber,
                    simList = simList,
                    cursor = dialCursor.coerceIn(0, dialedNumber.length),
                    onCursorChange = { dialCursor = it.coerceIn(0, dialedNumber.length) },
                    onDigitClick = {
                        val c = dialCursor.coerceIn(0, dialedNumber.length)
                        dialedNumber = dialedNumber.substring(0, c) + it + dialedNumber.substring(c)
                        dialCursor = c + it.length
                    },
                    onBackspace = {
                        val c = dialCursor.coerceIn(0, dialedNumber.length)
                        if (c > 0) {
                            dialedNumber = dialedNumber.removeRange(c - 1, c)
                            dialCursor = c - 1
                        }
                    },
                    onClear = { dialedNumber = ""; dialCursor = 0 },
                    onSaveContact = { saveDialogNumber = dialedNumber },
                    onPaste = {
                        val c = dialCursor.coerceIn(0, dialedNumber.length)
                        dialedNumber = dialedNumber.substring(0, c) + it + dialedNumber.substring(c)
                        dialCursor = c + it.length
                    },
                    onCallWithSim = { sim -> initiateCall(dialedNumber, sim) },
                    onHide = { showDialpad = false }
                )
            }
        }
    }

    menuLog?.let { log ->
        AlertDialog(
            onDismissRequest = { menuLog = null },
            title = {
                Text(
                    log.displayName ?: log.number.ifBlank { "Số ẩn" },
                    fontWeight = FontWeight.Bold,
                    maxLines = 10
                )
            },
            text = {
                Column {
                    MenuRow(Icons.Default.Info, "Xem chi tiết") {
                        detailLog = log
                        menuLog = null
                    }
                    if (log.number.isNotBlank()) {
                        MenuRow(Icons.Default.Call, "Gọi lại") {
                            menuLog = null
                            initiateCall(log.number, null)
                        }
                        MenuRow(Icons.Default.ContentCopy, "Sao chép số") {
                            menuLog = null
                            copyNumber(context, log.number)
                        }
                        MenuRow(Icons.Default.Edit, "Ghi chú / nhắc gọi lại") {
                            noteTarget = log.number to (log.displayName ?: "")
                            menuLog = null
                        }
                        MenuRow(
                            Icons.Default.Place,
                            if (PlaceStore.has(context, log.number)) "📍 Nhà khách: xem / sửa vị trí & ảnh" else "📍 Thêm vị trí & ảnh nhà khách"
                        ) {
                            placeTarget = log.number to (log.displayName ?: "")
                            menuLog = null
                        }
                        MenuRow(Icons.Default.Info, "Gắn nhãn số này") {
                            labelTarget = log.number
                            menuLog = null
                        }
                        MenuRow(
                            Icons.Default.Call,
                            if (CallExtras.isBlocked(context, log.number)) "Bỏ chặn số" else "Chặn số này"
                        ) {
                            val b = CallExtras.toggleBlock(context, log.number)
                            Toast.makeText(context, if (b) "Đã chặn ${log.number}" else "Đã bỏ chặn", Toast.LENGTH_SHORT).show()
                            menuLog = null
                        }
                        MenuRow(Icons.Default.Sms, "Nhắn tin") {
                            menuLog = null
                            openSmsApp(context, log.number)
                        }
                        MenuRow(
                            Icons.Default.Edit,
                            if (log.displayName == null) "Lưu vào danh bạ" else "Sửa tên liên hệ"
                        ) {
                            editLog = log
                            menuLog = null
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { menuLog = null }) { Text("Đóng") } }
        )
    }

    detailLog?.let { log ->
        CallDetailDialog(
            item = log,
            simList = simList,
            history = historyForDetail,
            onDismiss = { detailLog = null },
            onCall = { sim ->
                detailLog = null
                initiateCall(log.number, sim)
            },
            onEditName = { editLog = log },
            onMessage = { openSmsApp(context, log.number) }
        )
    }

    editLog?.let { log ->
        var nameInput by remember(log.id) { mutableStateOf(log.displayName ?: "") }
        AlertDialog(
            onDismissRequest = { editLog = null },
            title = {
                Text(
                    if (log.displayName == null) "Lưu vào danh bạ" else "Sửa tên liên hệ",
                    fontWeight = FontWeight.Bold
                )
            },
            text = {
                Column {
                    Text(log.number, color = OppoTextSecondary)
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedTextField(
                        value = nameInput,
                        onValueChange = { nameInput = it },
                        label = { Text("Tên liên hệ") },
                        maxLines = 6,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val newName = nameInput.trim()
                        if (TelecomHelper.updateContactName(context, log.number, newName)) {
                            Toast.makeText(context, "Đã lưu tên liên hệ", Toast.LENGTH_SHORT).show()
                            if (detailLog?.id == log.id) detailLog = detailLog?.copy(displayName = newName)
                            editLog = null
                            refreshAll()
                        } else {
                            Toast.makeText(
                                context,
                                "Không lưu được. Hãy nhập tên và kiểm tra quyền Danh bạ",
                                Toast.LENGTH_SHORT
                            ).show()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = OppoGreen)
                ) { Text("Lưu") }
            },
            dismissButton = { TextButton(onClick = { editLog = null }) { Text("Đóng") } }
        )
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

/** Gộp các cuộc gọi cùng số thành một dòng (lấy cuộc gọi mới nhất), kèm số lần gọi. */
fun groupCallLogs(logs: List<CallLogItem>): List<Pair<CallLogItem, Int>> {
    val order = ArrayList<String>()
    val latest = HashMap<String, CallLogItem>()
    val counts = HashMap<String, Int>()
    for (l in logs) {
        val digits = l.number.filter { it.isDigit() }
        val key = if (digits.length >= 6) digits.takeLast(9) else "id${l.id}"
        if (!latest.containsKey(key)) {
            latest[key] = l
            order.add(key)
        }
        counts[key] = (counts[key] ?: 0) + 1
    }
    return order.map { latest.getValue(it) to counts.getValue(it) }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun CallLogRowItem(
    item: CallLogItem,
    count: Int = 1,
    onCallClick: () -> Unit,
    onLongClick: () -> Unit,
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
            .combinedClickable(onClick = onCallClick, onLongClick = onLongClick)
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
                    text = (item.displayName ?: item.number) + if (count > 1) " ($count)" else "",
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
@OptIn(ExperimentalFoundationApi::class)
fun ContactRowItem(
    contact: ContactItem,
    onCallClick: () -> Unit,
    onChanged: () -> Unit = {}
) {
    val copyContext = androidx.compose.ui.platform.LocalContext.current
    var rev by remember { mutableIntStateOf(0) }
    @Suppress("UNUSED_VARIABLE") val revRead = rev
    val isFav = CallExtras.favorites(copyContext).contains(contact.id)
    val groupName = CallExtras.group(copyContext, contact.id)
    val blockedNow = CallExtras.isBlocked(copyContext, contact.number)
    var showGroup by remember { mutableStateOf(false) }
    var showSpeed by remember { mutableStateOf(false) }
    if (showGroup) GroupDialog(contact) { showGroup = false; rev++; onChanged() }
    if (showSpeed) SpeedDialDialog(contact.number, contact.name) { showSpeed = false }
    var showMenu by remember { mutableStateOf(false) }
    var showNote by remember { mutableStateOf(false) }
    if (showNote) NoteDialog(contact.number, contact.name) { showNote = false }
    var showPlace by remember { mutableStateOf(false) }
    if (showPlace) PlaceDialog(contact.number, contact.name) { showPlace = false; rev++; onChanged() }
    if (showMenu) {
        AlertDialog(
            onDismissRequest = { showMenu = false },
            title = { Text(contact.name, fontWeight = FontWeight.Bold, maxLines = 10) },
            text = {
                Column {
                    listOf(
                        "Sao chép số" to { copyNumber(copyContext, contact.number) },
                        "Sửa tên / số trong danh bạ" to { editContactById(copyContext, contact.id) },
                        "Nhắn tin SMS" to { openSmsApp(copyContext, contact.number) },
                        "Ghi chú / nhắc gọi lại" to { showNote = true },
                        (if (PlaceStore.has(copyContext, contact.number)) "📍 Nhà khách: xem / sửa vị trí & ảnh" else "📍 Thêm vị trí & ảnh nhà khách") to { showPlace = true },
                        (if (isFav) "Bỏ yêu thích" else "Thêm vào yêu thích") to {
                            CallExtras.toggleFav(copyContext, contact.id); rev++; onChanged()
                        },
                        "Đặt nhóm" to { showGroup = true },
                        "Gán phím gọi nhanh" to { showSpeed = true },
                        (if (blockedNow) "Bỏ chặn số" else "Chặn số này") to {
                            val b = CallExtras.toggleBlock(copyContext, contact.number)
                            Toast.makeText(copyContext, if (b) "Đã chặn ${contact.number}" else "Đã bỏ chặn", Toast.LENGTH_SHORT).show()
                            rev++; onChanged()
                        }
                    ).forEach { (label, action) ->
                        Text(
                            label,
                            fontSize = 16.sp,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    showMenu = false
                                    action()
                                }
                                .padding(vertical = 12.dp)
                        )
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showMenu = false }) { Text("Đóng") } }
        )
    }
    Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp)
            .combinedClickable(
                onClick = { onCallClick() },
                onLongClick = { showMenu = true }
            )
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
                    text = (if (isFav) "★ " else "") + contact.name,
                    fontSize = 16.sp,
                    lineHeight = 22.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = OppoTextPrimary,
                    maxLines = Int.MAX_VALUE
                )
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = contact.number + (if (groupName != null) " · $groupName" else "") + (if (blockedNow) " · Đã chặn" else ""),
                    fontSize = 13.sp,
                    color = OppoTextSecondary
                )
            }
            val ctx = androidx.compose.ui.platform.LocalContext.current
            Column(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .clickable { openZalo(ctx, contact.number) }
                    .padding(horizontal = 8.dp, vertical = 2.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(Icons.Default.Chat, contentDescription = "Mở Zalo", tint = Color(0xFF0068FF))
                Text("Zalo", fontSize = 10.sp, color = Color(0xFF0068FF))
            }
            Spacer(modifier = Modifier.width(6.dp))
            Column(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .clickable { openSmsApp(ctx, contact.number) }
                    .padding(horizontal = 8.dp, vertical = 2.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(Icons.Default.Sms, contentDescription = "Nhắn SMS", tint = OppoGreen)
                Text("SMS", fontSize = 10.sp, color = OppoGreen)
            }
            Spacer(modifier = Modifier.width(6.dp))
            Icon(Icons.Default.Call, contentDescription = "Gọi", tint = OppoGreen)
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun OppoDialpad(
    number: String,
    cursor: Int,
    onCursorChange: (Int) -> Unit,
    simList: List<SimInfo>,
    onDigitClick: (String) -> Unit,
    onBackspace: () -> Unit,
    onClear: () -> Unit,
    onSaveContact: () -> Unit,
    onPaste: (String) -> Unit,
    onCallWithSim: (SimInfo?) -> Unit,
    onHide: () -> Unit
) {
    val padCtx = androidx.compose.ui.platform.LocalContext.current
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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End,
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (number.isNotEmpty()) {
                    TextButton(onClick = { copyNumber(padCtx, number) }) {
                        Icon(Icons.Default.ContentCopy, contentDescription = null, tint = OppoGreen, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Sao chép", color = OppoGreen)
                    }
                }
                TextButton(onClick = {
                    val n = pasteNumber(padCtx)
                    if (n.isNotEmpty()) onPaste(n) else Toast.makeText(padCtx, "Chưa có số trong bộ nhớ tạm", Toast.LENGTH_SHORT).show()
                }) {
                    Icon(Icons.Default.ContentPaste, contentDescription = null, tint = OppoGreen, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Dán số", color = OppoGreen)
                }
            }
            if (number.isNotEmpty()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onSaveContact) {
                        Icon(Icons.Default.PersonAdd, contentDescription = "Lưu số", tint = OppoGreen)
                    }
                    DialNumberField(
                        number = number,
                        cursor = cursor,
                        onCursorChange = onCursorChange,
                        onCopy = { copyNumber(padCtx, number) },
                        modifier = Modifier.weight(1f)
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
                                .combinedClickable(
                                    onClick = { onDigitClick(digit) },
                                    onLongClick = {
                                        val sp = if (number.isEmpty()) CallExtras.speedDial(padCtx, digit) else null
                                        if (sp != null) TelecomHelper.placeCall(padCtx, sp, null)
                                    }
                                ),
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


@Composable
private fun MenuRow(icon: androidx.compose.ui.graphics.vector.ImageVector, text: String, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .clickable { onClick() }
            .padding(horizontal = 8.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = OppoGreen)
        Spacer(modifier = Modifier.width(14.dp))
        Text(text, fontSize = 16.sp, fontWeight = FontWeight.Medium, color = OppoTextPrimary)
    }
}

private fun callTypeLabel(type: Int): String = when (type) {
    CallLog.Calls.INCOMING_TYPE -> "Cuộc gọi đến"
    CallLog.Calls.OUTGOING_TYPE -> "Cuộc gọi đi"
    CallLog.Calls.MISSED_TYPE -> "Cuộc gọi nhỡ"
    CallLog.Calls.VOICEMAIL_TYPE -> "Thư thoại"
    CallLog.Calls.REJECTED_TYPE -> "Đã từ chối"
    CallLog.Calls.BLOCKED_TYPE -> "Đã chặn"
    else -> "Cuộc gọi"
}

private fun callTypeIcon(type: Int) = when (type) {
    CallLog.Calls.MISSED_TYPE, CallLog.Calls.REJECTED_TYPE, CallLog.Calls.BLOCKED_TYPE ->
        Icons.AutoMirrored.Filled.CallMissed to Color(0xFFE53935)
    CallLog.Calls.OUTGOING_TYPE -> Icons.AutoMirrored.Filled.CallMade to OppoGreen
    else -> Icons.AutoMirrored.Filled.CallReceived to Color(0xFF1E88E5)
}

/** Ví dụ: "2 phút 15 giây". Luôn hiện số giây. */
fun formatCallDuration(totalSec: Long): String {
    val s = totalSec.coerceAtLeast(0)
    val h = s / 3600
    val m = (s % 3600) / 60
    val sec = s % 60
    return when {
        h > 0 -> "$h giờ $m phút $sec giây"
        m > 0 -> "$m phút $sec giây"
        else -> "$sec giây"
    }
}

@Composable
private fun DetailInfoRow(label: String, value: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.Top
    ) {
        Text(label, color = OppoTextSecondary, fontSize = 14.sp, modifier = Modifier.width(110.dp))
        Text(
            value,
            color = OppoTextPrimary,
            fontSize = 15.sp,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
fun CallDetailDialog(
    item: CallLogItem,
    simList: List<SimInfo>,
    history: List<CallLogItem>,
    onDismiss: () -> Unit,
    onCall: (SimInfo?) -> Unit,
    onEditName: () -> Unit,
    onMessage: () -> Unit
) {
    val locale = remember { Locale.forLanguageTag("vi-VN") }
    val dayFmt = remember { SimpleDateFormat("EEEE, dd/MM/yyyy", locale) }
    val timeFmt = remember { SimpleDateFormat("HH:mm:ss", locale) }
    val fullFmt = remember { SimpleDateFormat("dd/MM/yyyy HH:mm:ss", locale) }

    fun simText(slot: Int?): String {
        if (slot == null) return "Không rõ"
        val sim = simList.firstOrNull { it.slotNumber == slot }
        return if (sim != null) "SIM $slot · ${sim.label}" else "SIM $slot"
    }

    val title = item.displayName ?: item.number.ifBlank { "Số ẩn" }
    val list = if (history.isEmpty()) listOf(item) else history
    val totalSec = list.sumOf { it.duration }
    val canCall = item.number.isNotBlank()

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(modifier = Modifier.fillMaxSize(), color = OppoBg) {
            Column(modifier = Modifier.fillMaxSize()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color.White)
                        .padding(horizontal = 4.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Quay lại")
                    }
                    Text(
                        "Chi tiết cuộc gọi",
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = OppoTextPrimary
                    )
                }

                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(12.dp)
                ) {
                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = Color.White),
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(48.dp)
                                            .clip(CircleShape)
                                            .background(OppoGreenSoft),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = item.displayName?.firstOrNull()?.uppercase() ?: "#",
                                            color = OppoGreen,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 20.sp
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(12.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            title,
                                            fontSize = 18.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = OppoTextPrimary
                                        )
                                        if (item.displayName != null && item.number.isNotBlank()) {
                                            Text(item.number, fontSize = 14.sp, color = OppoTextSecondary)
                                        }
                                    }
                                    if (canCall) {
                                        IconButton(onClick = onMessage) {
                                            Icon(Icons.Default.Sms, contentDescription = "Nhắn tin", tint = OppoGreen)
                                        }
                                        IconButton(onClick = onEditName) {
                                            Icon(Icons.Default.Edit, contentDescription = "Sửa tên", tint = OppoGreen)
                                        }
                                    }
                                }
                                Spacer(modifier = Modifier.height(10.dp))
                                if (simList.size >= 2) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        simList.take(2).forEach { sim ->
                                            Button(
                                                onClick = { onCall(sim) },
                                                enabled = canCall,
                                                colors = ButtonDefaults.buttonColors(containerColor = OppoGreen),
                                                shape = RoundedCornerShape(24.dp),
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp),
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text(
                                                    "Gọi SIM ${sim.slotNumber}",
                                                    fontWeight = FontWeight.Bold,
                                                    maxLines = 1
                                                )
                                            }
                                        }
                                    }
                                } else {
                                    Button(
                                        onClick = { onCall(null) },
                                        enabled = canCall,
                                        colors = ButtonDefaults.buttonColors(containerColor = OppoGreen),
                                        shape = RoundedCornerShape(24.dp),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Icon(Icons.Default.Call, contentDescription = null)
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text("Gọi", fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }

                    item {
                        Spacer(modifier = Modifier.height(10.dp))
                        Column(modifier = Modifier.padding(horizontal = 4.dp, vertical = 4.dp)) {
                            Text(
                                "Lịch sử cuộc gọi",
                                fontWeight = FontWeight.Bold,
                                fontSize = 16.sp,
                                color = OppoTextPrimary
                            )
                            Text(
                                "${list.size} cuộc gọi · tổng thời gian gọi ${formatCallDuration(totalSec)}",
                                fontSize = 13.sp,
                                color = OppoTextSecondary
                            )
                        }
                    }

                    items(list, key = { it.id }) { h ->
                        val (icon, tint) = callTypeIcon(h.type)
                        Card(
                            colors = CardDefaults.cardColors(containerColor = Color.White),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 3.dp)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 14.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(20.dp))
                                Spacer(modifier = Modifier.width(12.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        fullFmt.format(Date(h.date)),
                                        fontSize = 15.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = OppoTextPrimary
                                    )
                                    Text(
                                        "${callTypeLabel(h.type)} · ${simText(h.simSlot)}",
                                        fontSize = 12.sp,
                                        color = OppoTextSecondary
                                    )
                                }
                                Text(
                                    formatCallDuration(h.duration),
                                    fontSize = 13.sp,
                                    color = OppoTextSecondary
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}


/** Mở ứng dụng nhắn tin mặc định (Du Message nếu đã đặt làm mặc định) với số này. */
fun openSmsApp(context: android.content.Context, number: String) {
    if (number.isBlank()) return
    try {
        context.startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(number))))
    } catch (_: Exception) {
        Toast.makeText(context, "Không mở được ứng dụng nhắn tin", Toast.LENGTH_SHORT).show()
    }
}


/** Mở cuộc trò chuyện Zalo với một số điện thoại (cần cài Zalo; không thì mở bằng trình duyệt). */
fun openZalo(context: android.content.Context, number: String) {
    var d = number.filter { it.isDigit() }
    if (d.startsWith("0")) d = "84" + d.drop(1)
    if (d.isEmpty()) return
    val pkg = "com.zing.zalo"
    val installed = try { context.packageManager.getPackageInfo(pkg, 0); true } catch (_: Exception) { false }
    if (!installed) {
        Toast.makeText(context, "Máy chưa cài ứng dụng Zalo", Toast.LENGTH_SHORT).show()
        return
    }
    // Chỉ mở bằng app Zalo, không mở web.
    val uris = listOf("https://zalo.me/$d", "zalo://conversation?phone=$d")
    for (u in uris) {
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u)).setPackage(pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            return
        } catch (_: Exception) {
        }
    }
    try {
        context.packageManager.getLaunchIntentForPackage(pkg)?.let {
            context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            Toast.makeText(context, "Đã mở Zalo, hãy tìm số $number", Toast.LENGTH_LONG).show()
            return
        }
    } catch (_: Exception) {
    }
    Toast.makeText(context, "Không mở được Zalo", Toast.LENGTH_SHORT).show()
}

/** Chuẩn hóa số để so sánh: bỏ ký tự lạ, +84/84 -> 0. */
fun canonicalPhone(raw: String): String {
    var d = raw.filter { it.isDigit() }
    if (d.startsWith("84") && d.length >= 10) d = "0" + d.drop(2)
    return d
}

/** Thẻ gợi ý hiện trên bàn phím khi số đang bấm chưa có trong danh bạ. */
@Composable
fun UnknownNumberActions(
    number: String,
    onSave: () -> Unit,
    onSms: () -> Unit,
    onZalo: () -> Unit
) {
    var showPlace by remember { mutableStateOf(false) }
    if (showPlace) PlaceDialog(number, "") { showPlace = false }
    Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text("Số chưa có trong danh bạ", fontSize = 13.sp, color = OppoTextSecondary)
            Text(number, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = OppoTextPrimary)
            val lbl = CallExtras.numberLabel(androidx.compose.ui.platform.LocalContext.current, number)
            if (lbl != null) Text("Nhãn: $lbl", fontSize = 13.sp, color = Color(0xFFE65100), fontWeight = FontWeight.SemiBold)
            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                UnknownActionButton(Icons.Default.PersonAdd, "Lưu danh bạ", Modifier.weight(1f), onSave)
                UnknownActionButton(Icons.Default.Sms, "Nhắn SMS", Modifier.weight(1f), onSms)
                UnknownActionButton(Icons.Default.Chat, "Mở Zalo", Modifier.weight(1f), onZalo)
                UnknownActionButton(Icons.Default.Place, "Vị trí/ảnh", Modifier.weight(1f)) { showPlace = true }
            }
        }
    }
}

@Composable
private fun UnknownActionButton(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    modifier: Modifier,
    onClick: () -> Unit
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .background(OppoGreenSoft)
            .clickable { onClick() }
            .padding(vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Icon(icon, contentDescription = label, tint = OppoGreen)
        Spacer(modifier = Modifier.height(4.dp))
        Text(label, fontSize = 12.sp, color = OppoTextPrimary, fontWeight = FontWeight.Medium)
    }
}


/** Mở trình sửa danh bạ của máy để đổi tên / số của liên hệ. */
fun editContactById(context: android.content.Context, contactId: Long) {
    try {
        context.startActivity(
            Intent(Intent.ACTION_EDIT)
                .setDataAndType(
                    android.content.ContentUris.withAppendedId(android.provider.ContactsContract.Contacts.CONTENT_URI, contactId),
                    android.provider.ContactsContract.Contacts.CONTENT_ITEM_TYPE
                )
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    } catch (_: Exception) {
        Toast.makeText(context, "Không mở được danh bạ", Toast.LENGTH_SHORT).show()
    }
}

/** Đọc số từ bộ nhớ tạm, chỉ giữ chữ số và + * # */
fun pasteNumber(context: android.content.Context): String {
    val cm = context.getSystemService(android.content.ClipboardManager::class.java)
    val raw = cm.primaryClip?.getItemAt(0)?.coerceToText(context)?.toString().orEmpty()
    return raw.filter { it.isDigit() || it == '+' || it == '*' || it == '#' }.take(30)
}

/** Sao chép số điện thoại vào bộ nhớ tạm. */
fun copyNumber(context: android.content.Context, number: String) {
    val cm = context.getSystemService(android.content.ClipboardManager::class.java)
    cm.setPrimaryClip(android.content.ClipData.newPlainText("Số điện thoại", number))
    Toast.makeText(context, "Đã sao chép $number", Toast.LENGTH_SHORT).show()
}


@Composable
fun DialNumberField(
    number: String,
    cursor: Int,
    onCursorChange: (Int) -> Unit,
    onCopy: () -> Unit,
    modifier: Modifier = Modifier
) {
    var layout by remember { mutableStateOf<androidx.compose.ui.text.TextLayoutResult?>(null) }
    var blinkOn by remember { mutableStateOf(true) }
    LaunchedEffect(cursor, number) {
        blinkOn = true
        while (true) {
            kotlinx.coroutines.delay(500)
            blinkOn = !blinkOn
        }
    }
    Box(
        modifier = modifier
            .heightIn(min = 48.dp)
            .pointerInput(number) {
                detectTapGestures(
                    onTap = { off ->
                        val l = layout
                        val pos = if (l == null) number.length else l.getOffsetForPosition(off)
                        onCursorChange(pos.coerceIn(0, number.length))
                    },
                    onLongPress = { onCopy() }
                )
            }
            .drawBehind {
                val l = layout ?: return@drawBehind
                if (blinkOn && l.layoutInput.text.length >= cursor) {
                    val r = l.getCursorRect(cursor.coerceIn(0, l.layoutInput.text.length))
                    drawLine(
                        color = OppoGreen,
                        start = androidx.compose.ui.geometry.Offset(r.left, r.top),
                        end = androidx.compose.ui.geometry.Offset(r.left, r.bottom),
                        strokeWidth = 2.5.dp.toPx()
                    )
                }
            },
        contentAlignment = Alignment.CenterStart
    ) {
        Text(
            text = number,
            fontSize = 26.sp,
            fontWeight = FontWeight.Bold,
            color = OppoTextPrimary,
            maxLines = 2,
            onTextLayout = { layout = it }
        )
    }
}


class ContactIdx(
    val contact: ContactItem,
    val folded: String,
    val canon: String,
    val digits: String
)


/** Giữ trạng thái giao diện (tab, ô tìm kiếm, vị trí cuộn danh bạ) khi quay lại màn hình. */
object UiMem {
    var tab = 0
    var search = ""
    var filter = ""
    var contactIndex = 0
    var contactOffset = 0
}
