@file:OptIn(ExperimentalFoundationApi::class)

package com.duhacnc.dumsg

import android.Manifest
import android.app.role.RoleManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Telephony
import android.widget.Toast
import androidx.compose.material3.AssistChip
import androidx.compose.material3.FilterChip
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.filled.Place
import androidx.compose.foundation.horizontalScroll
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.produceState
import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.width
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.material.icons.filled.AddPhotoAlternate
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.FormatListBulleted
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SimCard
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

// Cùng bảng màu với Du Call để hai app trông như một bộ
private val Bg = Color(0xFFF3F5F7)
private val Green = Color(0xFF07C160)
private val GreenSoft = Color(0xFFE8F8EF)
private val TextPrimary = Color(0xFF161B22)
private val TextSecondary = Color(0xFF5C6672)
private val TextHint = Color(0xFF8A94A0)
private val ErrorRed = Color(0xFFE53935)

private const val DUCALL_PACKAGE = "com.duhacnc.ducall"
private val ViLocale: Locale = Locale.forLanguageTag("vi-VN")

class MainActivity : ComponentActivity() {

    companion object {
        const val EXTRA_THREAD_ID = "thread_id"
        const val EXTRA_ADDRESS = "address"
    }

    private var launchTarget by mutableStateOf<LaunchTarget?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleIntent(intent)
        Background.requestOnce(this)
        setContent {
            MaterialTheme(
                colorScheme = lightColorScheme(
                    primary = Green,
                    background = Bg,
                    surface = Color.White
                )
            ) {
                DuMessageApp(
                    target = launchTarget,
                    onTargetConsumed = { launchTarget = null }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent?) {
        if (intent == null) return
        val address = intent.getStringExtra(EXTRA_ADDRESS)
        val data = intent.data
        if (!address.isNullOrBlank()) {
            launchTarget = LaunchTarget(address, null)
        } else if (data != null && data.scheme in listOf("sms", "smsto", "mms", "mmsto")) {
            val number = data.schemeSpecificPart?.substringBefore('?')?.trim().orEmpty()
            val body = intent.getStringExtra("sms_body") ?: intent.getStringExtra(Intent.EXTRA_TEXT)
            if (number.isNotEmpty()) launchTarget = LaunchTarget(number, body)
        }
    }
}

private fun hasPermission(context: Context, permission: String): Boolean =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

private fun createDefaultSmsIntent(context: Context): Intent? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val rm = context.getSystemService(RoleManager::class.java)
        if (rm.isRoleAvailable(RoleManager.ROLE_SMS)) rm.createRequestRoleIntent(RoleManager.ROLE_SMS) else null
    } else {
        Intent(Telephony.Sms.Intents.ACTION_CHANGE_DEFAULT)
            .putExtra(Telephony.Sms.Intents.EXTRA_PACKAGE_NAME, context.packageName)
    }
}

/** Sao chép số vào bộ nhớ tạm. */
private fun copyNumberToClipboard(context: Context, number: String) {
    val cm = context.getSystemService(android.content.ClipboardManager::class.java)
    cm.setPrimaryClip(android.content.ClipData.newPlainText("Số điện thoại", number))
    Toast.makeText(context, "Đã sao chép $number", Toast.LENGTH_SHORT).show()
}

/** Mở trình sửa danh bạ của máy: sửa tên/số nếu đã có liên hệ, chưa có thì lưu số mới. */
private fun editContact(context: Context, number: String) {
    if (number.isBlank()) return
    try {
        var lookupUri: Uri? = null
        context.contentResolver.query(
            Uri.withAppendedPath(android.provider.ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number)),
            arrayOf(
                android.provider.ContactsContract.PhoneLookup._ID,
                android.provider.ContactsContract.PhoneLookup.LOOKUP_KEY
            ),
            null, null, null
        )?.use { c ->
            if (c.moveToFirst()) {
                lookupUri = android.provider.ContactsContract.Contacts.getLookupUri(c.getLong(0), c.getString(1))
            }
        }
        val intent = if (lookupUri != null) {
            Intent(Intent.ACTION_EDIT).setDataAndType(lookupUri, android.provider.ContactsContract.Contacts.CONTENT_ITEM_TYPE)
        } else {
            Intent(Intent.ACTION_INSERT_OR_EDIT).apply {
                type = android.provider.ContactsContract.Contacts.CONTENT_ITEM_TYPE
                putExtra(android.provider.ContactsContract.Intents.Insert.PHONE, number)
            }
        }
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (_: Exception) {
        Toast.makeText(context, "Không mở được danh bạ", Toast.LENGTH_SHORT).show()
    }
}

/** Gọi qua Du Call nếu đã cài (chọn SIM ngay trong Du Call), nếu không thì mở bàn phím gọi của máy. */
private fun callViaDuCall(context: Context, number: String) {
    if (number.isBlank()) return
    val uri = Uri.fromParts("tel", number, null)
    val installed = try {
        context.packageManager.getPackageInfo(DUCALL_PACKAGE, 0)
        true
    } catch (_: Exception) {
        false
    }
    try {
        if (installed) {
            context.startActivity(Intent(Intent.ACTION_CALL, uri).setPackage(DUCALL_PACKAGE))
        } else {
            context.startActivity(Intent(Intent.ACTION_DIAL, uri))
        }
    } catch (_: Exception) {
        try {
            val dial = Intent(Intent.ACTION_DIAL, uri)
            if (installed) dial.setPackage(DUCALL_PACKAGE)
            context.startActivity(dial)
        } catch (_: Exception) {
            Toast.makeText(context, "Không mở được màn hình gọi", Toast.LENGTH_SHORT).show()
        }
    }
}

@Composable
fun DuMessageApp(target: LaunchTarget?, onTargetConsumed: () -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    var refreshTick by remember { mutableIntStateOf(0) }
    var isDefault by remember { mutableStateOf(SmsRepo.isDefaultSmsApp(context)) }
    var hasReadSms by remember { mutableStateOf(hasPermission(context, Manifest.permission.READ_SMS)) }
    var sims by remember { mutableStateOf<List<SimItem>>(emptyList()) }
    var contacts by remember { mutableStateOf<List<ContactItem>>(emptyList()) }
    var threads by remember { mutableStateOf(ThreadCache.load(context)) }
    val threadListState = rememberLazyListState()
    var conv by remember { mutableStateOf<ConvTarget?>(null) }
    var showNew by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    var menuThread by remember { mutableStateOf<ThreadItem?>(null) }
    var deleteThread by remember { mutableStateOf<ThreadItem?>(null) }

    val requiredPermissions = remember {
        buildList {
            add(Manifest.permission.READ_SMS)
            add(Manifest.permission.SEND_SMS)
            add(Manifest.permission.RECEIVE_SMS)
            add(Manifest.permission.READ_CONTACTS)
            add(Manifest.permission.READ_PHONE_STATE)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }.toTypedArray()
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        hasReadSms = hasPermission(context, Manifest.permission.READ_SMS)
        refreshTick++
    }
    val roleLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        isDefault = SmsRepo.isDefaultSmsApp(context)
        refreshTick++
    }

    val requestDefault = {
        val intent = createDefaultSmsIntent(context)
            ?: Intent(Telephony.Sms.Intents.ACTION_CHANGE_DEFAULT)
                .putExtra(Telephony.Sms.Intents.EXTRA_PACKAGE_NAME, context.packageName)
        try {
            roleLauncher.launch(intent)
        } catch (_: Exception) {
            Toast.makeText(context, "Không mở được hộp thoại đặt mặc định", Toast.LENGTH_LONG).show()
        }
    }
    val requestPermissions = { permissionLauncher.launch(requiredPermissions) }

    LaunchedEffect(Unit) {
        if (requiredPermissions.any { !hasPermission(context, it) }) requestPermissions()
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                isDefault = SmsRepo.isDefaultSmsApp(context)
                hasReadSms = hasPermission(context, Manifest.permission.READ_SMS)
                refreshTick++
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    // Tự làm mới khi có tin mới hoặc trạng thái tin đổi
    DisposableEffect(Unit) {
        val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(selfChange: Boolean) {
                refreshTick++
            }
        }
        try {
            context.contentResolver.registerContentObserver(Telephony.Sms.CONTENT_URI, true, observer)
            context.contentResolver.registerContentObserver(Telephony.Mms.CONTENT_URI, true, observer)
        } catch (_: Exception) {
        }
        onDispose { context.contentResolver.unregisterContentObserver(observer) }
    }

    LaunchedEffect(hasReadSms, refreshTick) {
        sims = withContext(Dispatchers.IO) { SmsRepo.getSims(context) }
    }
    LaunchedEffect(hasReadSms) {
        contacts = withContext(Dispatchers.IO) { SmsRepo.loadContacts(context) }
    }
    LaunchedEffect(refreshTick, hasReadSms, contacts) {
        if (hasReadSms) {
            val fresh = withContext(Dispatchers.IO) {
                SmsRepo.loadThreads(context, SmsRepo.contactMap(contacts)).also { ThreadCache.save(context, it) }
            }
            // Chỉ đổi danh sách khi có thay đổi thật, để không giật/nhảy vị trí cuộn
            if (fresh != threads) threads = fresh
        }
    }

    LaunchedEffect(target) {
        if (target != null) {
            val tid = withContext(Dispatchers.IO) { SmsRepo.getThreadId(context, target.address) }
            conv = ConvTarget(tid, target.address, target.body)
            showNew = false
            onTargetConsumed()
        }
    }

    BackHandler(enabled = conv != null || showNew) {
        if (conv != null) conv = null else showNew = false
    }

    Surface(modifier = Modifier.fillMaxSize(), color = Bg) {
        val current = conv
        when {
            current != null -> ConversationScreen(
                target = current,
                sims = sims,
                contacts = contacts,
                isDefault = isDefault,
                refreshTick = refreshTick,
                onRequestDefault = { requestDefault() },
                onBack = { conv = null }
            )

            showNew -> NewMessageScreen(
                contacts = contacts,
                onBack = { showNew = false },
                onPick = { address ->
                    val tid = SmsRepo.getThreadId(context, address)
                    showNew = false
                    conv = ConvTarget(tid, address, null)
                }
            )

            else -> ThreadListScreen(
                threads = threads,
                listState = threadListState,
                query = query,
                onQueryChange = { query = it },
                isDefault = isDefault,
                hasReadSms = hasReadSms,
                onRequestDefault = { requestDefault() },
                onRequestPermissions = { requestPermissions() },
                onOpen = { t -> conv = ConvTarget(t.threadId, t.address, null) },
                onLongPress = { t -> menuThread = t },
                onNew = { showNew = true }
            )
        }
    }

    menuThread?.let { t ->
        AlertDialog(
            onDismissRequest = { menuThread = null },
            title = {
                Text(
                    t.name ?: t.address,
                    fontWeight = FontWeight.Bold,
                    maxLines = 10
                )
            },
            text = {
                Column {
                    MenuRow(Icons.Default.Call, "Gọi bằng Du Call") {
                        menuThread = null
                        callViaDuCall(context, t.address)
                    }
                    MenuRow(Icons.Default.ContentCopy, "Sao chép số") {
                        menuThread = null
                        copyNumberToClipboard(context, t.address)
                    }
                    MenuRow(Icons.Default.Edit, if (t.name != null) "Sửa tên / số trong danh bạ" else "Lưu vào danh bạ") {
                        menuThread = null
                        editContact(context, t.address)
                    }
                    MenuRow(
                        Icons.Default.Edit,
                        if (t.threadId in MsgExtras.pinned(context)) "Bỏ ghim" else "Ghim lên đầu"
                    ) {
                        menuThread = null
                        MsgExtras.togglePin(context, t.threadId)
                    }
                    MenuRow(
                        Icons.Default.Delete,
                        if (MsgExtras.isBlocked(context, t.address)) "Bỏ chặn người gửi" else "Chặn người gửi"
                    ) {
                        menuThread = null
                        val b = MsgExtras.toggleBlock(context, t.address)
                        Toast.makeText(context, if (b) "Đã chặn ${t.address}, tin mới sẽ không báo" else "Đã bỏ chặn", Toast.LENGTH_SHORT).show()
                    }
                    MenuRow(Icons.Default.Delete, "Xóa cuộc trò chuyện") {
                        menuThread = null
                        deleteThread = t
                    }
                }
            },
            confirmButton = { TextButton(onClick = { menuThread = null }) { Text("Đóng") } }
        )
    }

    deleteThread?.let { t ->
        AlertDialog(
            onDismissRequest = { deleteThread = null },
            title = { Text("Xóa cuộc trò chuyện?", fontWeight = FontWeight.Bold) },
            text = { Text("Toàn bộ ${t.count} tin nhắn với ${t.name ?: t.address} sẽ bị xóa khỏi máy.") },
            confirmButton = {
                Button(
                    onClick = {
                        if (!isDefault) {
                            Toast.makeText(context, "Cần đặt làm ứng dụng nhắn tin mặc định để xóa", Toast.LENGTH_SHORT).show()
                        } else if (SmsRepo.deleteThread(context, t.threadId)) {
                            refreshTick++
                        }
                        deleteThread = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = ErrorRed)
                ) { Text("Xóa") }
            },
            dismissButton = { TextButton(onClick = { deleteThread = null }) { Text("Hủy") } }
        )
    }
}

// ---------------------------------------------------------------------------------------------
// Danh sách cuộc trò chuyện
// ---------------------------------------------------------------------------------------------

@Composable
private fun ThreadListScreen(
    threads: List<ThreadItem>,
    listState: androidx.compose.foundation.lazy.LazyListState,
    query: String,
    onQueryChange: (String) -> Unit,
    isDefault: Boolean,
    hasReadSms: Boolean,
    onRequestDefault: () -> Unit,
    onRequestPermissions: () -> Unit,
    onOpen: (ThreadItem) -> Unit,
    onLongPress: (ThreadItem) -> Unit,
    onNew: () -> Unit
) {
    val ctx = LocalContext.current
    var folder by remember { mutableStateOf("all") }
    var showBulk by remember { mutableStateOf(false) }
    var showSched by remember { mutableStateOf(false) }
    val rev = MsgExtras.rev
    val pinnedSet = remember(rev) { MsgExtras.pinned(ctx) }
    val blockedSet = remember(rev) { MsgExtras.blocked(ctx) }
    val spamIds = remember(threads, rev) { threads.filter { MsgExtras.isSpam(it) && !MsgExtras.isBlocked(ctx, it.address) }.map { it.threadId }.toSet() }
    val blockedIds = remember(threads, rev) { threads.filter { MsgExtras.isBlocked(ctx, it.address) }.map { it.threadId }.toSet() }
    val folderThreads = remember(threads, folder, rev) {
        val base = when (folder) {
            "spam" -> threads.filter { it.threadId in spamIds }
            "blocked" -> threads.filter { it.threadId in blockedIds }
            else -> threads.filter { it.threadId !in spamIds && it.threadId !in blockedIds }
        }
        base.sortedByDescending { it.threadId in pinnedSet }
    }
    val backupOut = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        if (uri != null) {
            val ok = try { ctx.contentResolver.openOutputStream(uri, "wt")?.use { it.write(PrefsBackup.export(ctx).toByteArray()) }; true } catch (_: Exception) { false }
            Toast.makeText(ctx, if (ok) "Đã sao lưu mẫu tin, ghim, chặn, hẹn giờ" else "Sao lưu thất bại", Toast.LENGTH_LONG).show()
        }
    }
    val backupIn = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            val ok = try { PrefsBackup.import(ctx, ctx.contentResolver.openInputStream(uri)!!.use { it.readBytes().toString(Charsets.UTF_8) }) } catch (_: Exception) { false }
            Toast.makeText(ctx, if (ok) "Đã khôi phục" else "File sao lưu không hợp lệ", Toast.LENGTH_LONG).show()
        }
    }
    if (showBulk) BulkSendDialog(SmsRepo.loadContacts(ctx)) { showBulk = false }
    if (showSched) ScheduledListDialog { showSched = false }
    val filtered = remember(folderThreads, query) {
        val q = query.trim()
        if (q.isEmpty()) folderThreads
        else {
            val folded = SmsRepo.foldVietnamese(q)
            val digits = SmsRepo.normalizeNumber(q)
            folderThreads.filter {
                SmsRepo.foldVietnamese(it.name ?: "").contains(folded) ||
                    SmsRepo.foldVietnamese(it.snippet).contains(folded) ||
                    (digits.isNotEmpty() && SmsRepo.normalizeNumber(it.address).contains(digits))
            }
        }
    }

    Scaffold(
        containerColor = Bg,
        floatingActionButton = {
            FloatingActionButton(
                onClick = onNew,
                containerColor = Green,
                contentColor = Color.White,
                shape = CircleShape
            ) {
                Icon(Icons.Default.Edit, contentDescription = "Tin nhắn mới")
            }
        }
    ) { padding ->
        Column(modifier = Modifier.padding(padding).fillMaxSize()) {
            Surface(color = Color.White) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp)
                ) {
                    Text(
                        "Du Message",
                        fontSize = 26.sp,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary
                    )
                    UpdateBanner("message", "DuMessage.apk")
                    if (!isDefault) {
                        Spacer(modifier = Modifier.height(8.dp))
                        Banner(
                            "Chạm để đặt làm ứng dụng nhắn tin mặc định (cần để gửi và nhận tin)",
                            onRequestDefault
                        )
                    }
                    if (!hasReadSms) {
                        Spacer(modifier = Modifier.height(8.dp))
                        Banner("Cần cấp quyền SMS và Danh bạ. Chạm để cấp quyền", onRequestPermissions)
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedTextField(
                        value = query,
                        onValueChange = onQueryChange,
                        placeholder = { Text("Tìm tên, số điện thoại hoặc nội dung...") },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                        singleLine = true,
                        shape = RoundedCornerShape(24.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(selected = folder == "all", onClick = { folder = "all" }, label = { Text("Tất cả") })
                FilterChip(selected = folder == "spam", onClick = { folder = "spam" }, label = { Text("Tin rác (${spamIds.size})") })
                FilterChip(selected = folder == "blocked", onClick = { folder = "blocked" }, label = { Text("Đã chặn (${blockedIds.size})") })
                AssistChip(onClick = { showSched = true }, label = { Text("Tin hẹn giờ") })
                AssistChip(onClick = { showBulk = true }, label = { Text("Gửi hàng loạt") })
                AssistChip(onClick = { backupOut.launch("du_message_sao_luu.json") }, label = { Text("Sao lưu") })
                AssistChip(onClick = { backupIn.launch(arrayOf("application/json", "*/*")) }, label = { Text("Khôi phục") })
            }

            if (filtered.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(
                        if (!hasReadSms) "Chưa có quyền đọc tin nhắn"
                        else if (query.isNotBlank()) "Không tìm thấy kết quả"
                        else "Chưa có tin nhắn nào",
                        color = TextHint
                    )
                }
            } else {
                LazyColumn(
                    state = listState,
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 12.dp, top = 8.dp, end = 12.dp, bottom = 90.dp)
                ) {
                    items(filtered, key = { it.threadId }) { t ->
                        ThreadRow(
                            item = if (t.threadId in pinnedSet) t.copy(name = "📌 " + (t.name ?: t.address)) else t,
                            onClick = { onOpen(t) },
                            onLongClick = { onLongPress(t) }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Banner(text: String, onClick: () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = GreenSoft),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
    ) {
        Row(modifier = Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Default.VerifiedUser, contentDescription = null, tint = Green)
            Spacer(modifier = Modifier.size(10.dp))
            Text(text, color = TextPrimary, fontWeight = FontWeight.Medium, fontSize = 14.sp)
        }
    }
}

@Composable
private fun Avatar(title: String, size: Int = 44) {
    val initial = title.firstOrNull { it.isLetter() }?.uppercase() ?: "#"
    Box(
        modifier = Modifier
            .size(size.dp)
            .clip(CircleShape)
            .background(GreenSoft),
        contentAlignment = Alignment.Center
    ) {
        Text(initial, color = Green, fontWeight = FontWeight.Bold, fontSize = (size * 0.42f).sp)
    }
}

@Composable
private fun ThreadRow(item: ThreadItem, onClick: () -> Unit, onLongClick: () -> Unit) {
    val title = item.name ?: item.address
    val unread = item.unread > 0
    val prefix = if (item.lastType != SmsRepo.TYPE_INBOX) "Bạn: " else ""

    Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp)
            .combinedClickable(onClick = onClick, onLongClick = onLongClick)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Avatar(title)
            Spacer(modifier = Modifier.size(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    title,
                    fontSize = 16.sp,
                    lineHeight = 21.sp,
                    fontWeight = if (unread) FontWeight.Bold else FontWeight.SemiBold,
                    color = TextPrimary,
                    maxLines = 10
                )
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    prefix + item.snippet,
                    fontSize = 14.sp,
                    color = if (unread) TextPrimary else TextSecondary,
                    fontWeight = if (unread) FontWeight.Medium else FontWeight.Normal,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Spacer(modifier = Modifier.size(8.dp))
            Column(horizontalAlignment = Alignment.End) {
                Text(
                    formatListTime(item.date),
                    fontSize = 12.sp,
                    color = if (unread) Green else TextHint
                )
                if (unread) {
                    Spacer(modifier = Modifier.height(4.dp))
                    Box(
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(Green)
                            .padding(horizontal = 7.dp, vertical = 2.dp)
                    ) {
                        Text(
                            if (item.unread > 99) "99+" else item.unread.toString(),
                            color = Color.White,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Màn hình hội thoại
// ---------------------------------------------------------------------------------------------

@Composable
private fun ConversationScreen(
    target: ConvTarget,
    sims: List<SimItem>,
    contacts: List<ContactItem>,
    isDefault: Boolean,
    refreshTick: Int,
    onRequestDefault: () -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val contactMap = remember(contacts) { SmsRepo.contactMap(contacts) }
    val name = remember(contactMap, target.address) { SmsRepo.nameFor(contactMap, target.address) }
    val title = name ?: target.address
    val placeFound = remember(target.address) { PlaceClient.get(context, target.address) }
    var showPlace by remember { mutableStateOf(false) }
    if (showPlace && placeFound != null) {
        AlertDialog(
            onDismissRequest = { showPlace = false },
            title = { Text("📍 Nhà khách", fontWeight = FontWeight.Bold) },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    PlacePanel(placeFound.place, { PlaceClient.photo(context, placeFound.authority, it) }, Modifier.fillMaxWidth())
                }
            },
            confirmButton = { TextButton(onClick = { showPlace = false }) { Text("Đóng") } }
        )
    }

    var messages by remember(target.threadId) { mutableStateOf<List<SmsItem>>(emptyList()) }
    var text by remember(target.threadId) { mutableStateOf(target.prefill ?: "") }
    var selectedSubId by remember(target.threadId) { mutableIntStateOf(-1) }
    var userPicked by remember(target.threadId) { mutableStateOf(false) }
    var local by remember { mutableIntStateOf(0) }
    var menuMsg by remember { mutableStateOf<SmsItem?>(null) }
    var detailMsg by remember { mutableStateOf<SmsItem?>(null) }
    var showMore by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var attachments by remember(target.threadId) { mutableStateOf<List<Uri>>(emptyList()) }
    var sending by remember { mutableStateOf(false) }
    var previewPartId by remember { mutableStateOf<Long?>(null) }
    val scope = rememberCoroutineScope()
    val pickImages = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { uris ->
        if (uris.isNotEmpty()) attachments = (attachments + uris).distinct().take(5)
    }

    val listState = rememberLazyListState()

    DisposableEffect(target.threadId) {
        AppState.openThreadId = target.threadId
        onDispose { AppState.openThreadId = -1L }
    }

    LaunchedEffect(refreshTick, local, target.threadId) {
        messages = withContext(Dispatchers.IO) { SmsRepo.loadMessages(context, target.threadId) }
    }

    LaunchedEffect(messages) {
        if (messages.any { it.type == SmsRepo.TYPE_INBOX && !it.read }) {
            withContext(Dispatchers.IO) { SmsRepo.markThreadRead(context, target.threadId) }
        }
        Notifier.cancel(context, target.threadId)
        if (messages.isNotEmpty()) listState.scrollToItem(messages.size - 1)
    }

    // Mặc định chọn SIM đã dùng gần nhất trong cuộc trò chuyện, nếu không thì SIM nhắn tin mặc định của máy
    LaunchedEffect(messages, sims) {
        if (!userPicked && sims.isNotEmpty()) {
            val lastOut = messages.lastOrNull { m ->
                m.type != SmsRepo.TYPE_INBOX && sims.any { s -> s.subId == m.subId }
            }
            val def = SmsRepo.defaultSubId()
            selectedSubId = lastOut?.subId
                ?: (if (sims.any { s -> s.subId == def }) def else sims.first().subId)
        }
    }

    fun doSend() {
        val body = text.trim()
        if (body.isEmpty() && attachments.isEmpty()) return
        val subId = if (sims.isNotEmpty()) selectedSubId else -1
        if (attachments.isNotEmpty()) {
            if (!isDefault) {
                onRequestDefault()
                return
            }
            if (sending) return
            sending = true
            val files = attachments
            scope.launch {
                val ok = withContext(Dispatchers.IO) {
                    MmsRepo.sendMms(context, target.address, body, files, subId)
                }
                sending = false
                if (ok) {
                    text = ""
                    attachments = emptyList()
                    local++
                } else {
                    Toast.makeText(context, MmsRepo.lastError.ifEmpty { "Không gửi được MMS" }, Toast.LENGTH_LONG).show()
                }
            }
            return
        }
        if (SmsRepo.sendSms(context, target.address, body, subId)) {
            text = ""
            local++
            if (SmsRepo.lastError.isNotEmpty()) {
                Toast.makeText(context, SmsRepo.lastError, Toast.LENGTH_LONG).show()
            }
        } else {
            Toast.makeText(context, SmsRepo.lastError.ifEmpty { "Không gửi được tin nhắn" }, Toast.LENGTH_LONG).show()
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        // Thanh trên
        Surface(color = Color.White, shadowElevation = 2.dp) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 4.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Quay lại")
                }
                Avatar(title, 38)
                Spacer(modifier = Modifier.size(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        title,
                        fontSize = 15.sp,
                        lineHeight = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                        maxLines = 4
                    )
                    if (name != null) {
                        Text(target.address, fontSize = 12.sp, color = TextSecondary, maxLines = 1)
                    }
                }
                if (placeFound != null) {
                    IconButton(onClick = { showPlace = true }) {
                        Icon(Icons.Default.Place, contentDescription = "Vị trí và ảnh nhà khách", tint = Color(0xFFE5484D))
                    }
                }
                IconButton(onClick = { callViaDuCall(context, target.address) }) {
                    Icon(Icons.Default.Call, contentDescription = "Gọi bằng Du Call", tint = Green)
                }
                Box {
                    IconButton(onClick = { showMore = true }) {
                        Icon(Icons.Default.MoreVert, contentDescription = "Thêm")
                    }
                    DropdownMenu(expanded = showMore, onDismissRequest = { showMore = false }) {
                        DropdownMenuItem(
                            text = { Text("Sao chép số") },
                            onClick = {
                                showMore = false
                                copyNumberToClipboard(context, target.address)
                            }
                        )
                        DropdownMenuItem(
                            text = { Text(if (name != null) "Sửa tên / số trong danh bạ" else "Lưu vào danh bạ") },
                            onClick = {
                                showMore = false
                                editContact(context, target.address)
                            }
                        )
                        DropdownMenuItem(
                            text = { Text("Dán vào ô soạn tin") },
                            onClick = {
                                showMore = false
                                val cm = context.getSystemService(android.content.ClipboardManager::class.java)
                                val clip = cm.primaryClip?.getItemAt(0)?.coerceToText(context)?.toString().orEmpty()
                                if (clip.isNotEmpty()) text += clip
                            }
                        )
                        DropdownMenuItem(
                            text = { Text("Xóa cuộc trò chuyện") },
                            onClick = {
                                showMore = false
                                confirmDelete = true
                            }
                        )
                    }
                }
            }
        }

        if (!isDefault) {
            Box(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                Banner("Chạm để đặt làm ứng dụng nhắn tin mặc định (cần để gửi và nhận tin)", onRequestDefault)
            }
        }

        // Tin nhắn
        LazyColumn(
            state = listState,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
        ) {
            itemsIndexed(messages, key = { _, m -> m.key }) { index, m ->
                val prev = messages.getOrNull(index - 1)
                Column {
                    if (prev == null || !sameDay(prev.date, m.date)) {
                        DayHeader(dayLabel(m.date))
                    }
                    val simLabel = if (sims.size >= 2) {
                        sims.firstOrNull { it.subId == m.subId }?.let { "SIM ${it.slot}" }
                    } else null
                    MessageBubble(
                        msg = m,
                        simLabel = simLabel,
                        onClick = {
                            if (m.isMms && m.mmsType == MmsRepo.M_NOTIFICATION) {
                                Toast.makeText(context, "Đang tải MMS...", Toast.LENGTH_SHORT).show()
                                scope.launch {
                                    val ok = withContext(Dispatchers.IO) { MmsRepo.downloadByRow(context, m.id) }
                                    if (!ok) Toast.makeText(context, MmsRepo.lastError.ifEmpty { "Không tải được MMS" }, Toast.LENGTH_LONG).show()
                                }
                            } else if (m.type == SmsRepo.TYPE_FAILED && !m.isMms) {
                                val sub = if (sims.isNotEmpty()) selectedSubId else -1
                                if (SmsRepo.resend(context, m, sub)) local++
                            }
                        },
                        onImageClick = { previewPartId = it },
                        onLongClick = { menuMsg = m }
                    )
                }
            }
        }

        // Ô soạn tin + chọn SIM
        Surface(color = Color.White, shadowElevation = 8.dp) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp)
            ) {
                if (sims.size >= 2) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        sims.take(2).forEach { sim ->
                            val selected = sim.subId == selectedSubId
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = if (selected) Green else GreenSoft,
                                modifier = Modifier
                                    .weight(1f)
                                    .clickable {
                                        selectedSubId = sim.subId
                                        userPicked = true
                                    }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.Center
                                ) {
                                    Icon(
                                        Icons.Default.SimCard,
                                        contentDescription = null,
                                        tint = if (selected) Color.White else Green,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.size(6.dp))
                                    Text(
                                        "SIM ${sim.slot} · ${sim.label}",
                                        color = if (selected) Color.White else Green,
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                }

                if (attachments.isNotEmpty()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        attachments.forEach { uri ->
                            Box {
                                val thumb by produceState<Bitmap?>(null, uri) {
                                    value = withContext(Dispatchers.IO) { ImageUtil.load(context, uri, 200) }
                                }
                                Box(
                                    modifier = Modifier
                                        .size(64.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(GreenSoft)
                                ) {
                                    thumb?.let {
                                        Image(
                                            it.asImageBitmap(),
                                            contentDescription = null,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.fillMaxSize()
                                        )
                                    }
                                }
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.TopEnd)
                                        .size(22.dp)
                                        .clip(CircleShape)
                                        .background(Color(0xCC000000))
                                        .clickable { attachments = attachments - uri },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.Close, contentDescription = "Bỏ ảnh", tint = Color.White, modifier = Modifier.size(14.dp))
                                }
                            }
                        }
                    }
                }

                var showTemplates by remember { mutableStateOf(false) }
                if (showTemplates) {
                    TemplatesDialog(
                        onPick = { picked -> text = if (text.isBlank()) picked else text + " " + picked; showTemplates = false },
                        onDismiss = { showTemplates = false }
                    )
                }
                var showSchedule by remember { mutableStateOf(false) }
                if (showSchedule) {
                    ScheduleDialog(
                        onPick = { at ->
                            MsgExtras.schedule(context, target.address, text.trim(), at, if (sims.isNotEmpty()) selectedSubId else -1)
                            Toast.makeText(context, "Sẽ gửi lúc ${MsgExtras.fmt(at)}", Toast.LENGTH_SHORT).show()
                            text = ""
                            showSchedule = false
                        },
                        onDismiss = { showSchedule = false }
                    )
                }
                Row(verticalAlignment = Alignment.Bottom) {
                    IconButton(
                        onClick = { showTemplates = true },
                        modifier = Modifier.size(48.dp)
                    ) {
                        Icon(Icons.Default.FormatListBulleted, contentDescription = "Mẫu tin soạn sẵn", tint = Green)
                    }
                    IconButton(
                        onClick = { pickImages.launch("image/*") },
                        modifier = Modifier.size(48.dp)
                    ) {
                        Icon(Icons.Default.AddPhotoAlternate, contentDescription = "Đính kèm ảnh", tint = Green)
                    }
                    OutlinedTextField(
                        value = text,
                        onValueChange = { text = it },
                        placeholder = { Text("Nhập tin nhắn...") },
                        maxLines = 5,
                        shape = RoundedCornerShape(22.dp),
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(
                        onClick = { if (text.isNotBlank() && attachments.isEmpty()) showSchedule = true },
                        modifier = Modifier.size(40.dp)
                    ) {
                        Icon(Icons.Default.Schedule, contentDescription = "Hẹn giờ gửi", tint = Green)
                    }
                    Spacer(modifier = Modifier.size(4.dp))
                    val canSend = (text.isNotBlank() || attachments.isNotEmpty()) && !sending
                    IconButton(
                        onClick = { doSend() },
                        enabled = canSend,
                        modifier = Modifier
                            .size(48.dp)
                            .clip(CircleShape)
                            .background(if (canSend) Green else Color(0xFFD5DAE0))
                    ) {
                        Icon(
                            Icons.AutoMirrored.Filled.Send,
                            contentDescription = "Gửi",
                            tint = Color.White
                        )
                    }
                }

                if (text.isNotEmpty() && attachments.isEmpty()) {
                    val counter = remember(text) {
                        val info = android.telephony.SmsMessage.calculateLength(text, false)
                        "${info[0]} tin · còn ${info[2]} ký tự"
                    }
                    Text(
                        counter,
                        fontSize = 11.sp,
                        color = TextHint,
                        modifier = Modifier.padding(start = 6.dp, top = 2.dp)
                    )
                }
            }
        }
    }

    previewPartId?.let { pid ->
        Dialog(
            onDismissRequest = { previewPartId = null },
            properties = DialogProperties(usePlatformDefaultWidth = false)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black)
                    .clickable { previewPartId = null },
                contentAlignment = Alignment.Center
            ) {
                val bmp by produceState<Bitmap?>(null, pid) {
                    value = withContext(Dispatchers.IO) {
                        ImageUtil.load(context, Uri.parse("content://mms/part/$pid"), 2000)
                    }
                }
                bmp?.let {
                    Image(it.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize())
                }
            }
        }
    }

    detailMsg?.let { m ->
        val incoming = m.type == SmsRepo.TYPE_INBOX
        val number = m.address.ifBlank { target.address }
        val who = SmsRepo.nameFor(contactMap, number)
        val dayFmt = SimpleDateFormat("EEEE, dd/MM/yyyy", ViLocale)
        val timeFmt = SimpleDateFormat("HH:mm:ss", ViLocale)
        val sim = sims.firstOrNull { it.subId == m.subId }
        val statusText = when (m.type) {
            SmsRepo.TYPE_INBOX -> "Đã nhận"
            SmsRepo.TYPE_SENT -> "Đã gửi"
            SmsRepo.TYPE_FAILED -> "Gửi lỗi"
            SmsRepo.TYPE_OUTBOX, SmsRepo.TYPE_QUEUED -> "Đang gửi"
            else -> "Tin nhắn"
        }
        val rows = buildList {
            add((if (incoming) "Người gửi" else "Người nhận") to (who ?: "Chưa lưu trong danh bạ"))
            add("Số điện thoại" to number)
            add((if (incoming) "Ngày nhận" else "Ngày gửi") to dayFmt.format(Date(m.date)).replaceFirstChar { it.uppercase() })
            add((if (incoming) "Giờ nhận" else "Giờ gửi") to timeFmt.format(Date(m.date)))
            add("Trạng thái" to statusText)
            if (sim != null) add("SIM" to "SIM ${sim.slot} · ${sim.label}")
            add("Loại" to if (m.isMms) "MMS" else "SMS")
            if (m.body.isNotEmpty()) add("Độ dài" to "${m.body.length} ký tự")
        }
        AlertDialog(
            onDismissRequest = { detailMsg = null },
            title = { Text("Chi tiết tin nhắn", fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    rows.forEach { (label, value) ->
                        Row(modifier = Modifier.padding(vertical = 5.dp)) {
                            Text(label, color = TextSecondary, fontSize = 14.sp, modifier = Modifier.width(110.dp))
                            Text(value, color = TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { detailMsg = null }) { Text("Đóng") } }
        )
    }

    menuMsg?.let { m ->
        AlertDialog(
            onDismissRequest = { menuMsg = null },
            title = { Text("Tin nhắn", fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    MenuRow(Icons.Default.Info, "Xem chi tiết") {
                        detailMsg = m
                        menuMsg = null
                    }
                    MenuRow(Icons.Default.ContentCopy, "Sao chép") {
                        val cm = context.getSystemService(ClipboardManager::class.java)
                        cm.setPrimaryClip(ClipData.newPlainText("sms", m.body))
                        Toast.makeText(context, "Đã sao chép", Toast.LENGTH_SHORT).show()
                        menuMsg = null
                    }
                    MenuRow(Icons.Default.Delete, "Xóa tin nhắn") {
                        if (!isDefault) {
                            Toast.makeText(context, "Cần đặt làm ứng dụng nhắn tin mặc định để xóa", Toast.LENGTH_SHORT).show()
                        } else {
                            SmsRepo.deleteMessage(context, m)
                            local++
                        }
                        menuMsg = null
                    }
                }
            },
            confirmButton = { TextButton(onClick = { menuMsg = null }) { Text("Đóng") } }
        )
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text("Xóa cuộc trò chuyện?", fontWeight = FontWeight.Bold) },
            text = { Text("Toàn bộ tin nhắn với $title sẽ bị xóa khỏi máy.") },
            confirmButton = {
                Button(
                    onClick = {
                        confirmDelete = false
                        if (!isDefault) {
                            Toast.makeText(context, "Cần đặt làm ứng dụng nhắn tin mặc định để xóa", Toast.LENGTH_SHORT).show()
                        } else {
                            SmsRepo.deleteThread(context, target.threadId)
                            onBack()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = ErrorRed)
                ) { Text("Xóa") }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Hủy") } }
        )
    }
}

@Composable
private fun DayHeader(label: String) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(label, fontSize = 12.sp, color = TextHint)
    }
}

@Composable
private fun MessageBubble(
    msg: SmsItem,
    simLabel: String?,
    onClick: () -> Unit,
    onImageClick: (Long) -> Unit,
    onLongClick: () -> Unit
) {
    val context = LocalContext.current
    val outgoing = msg.type != SmsRepo.TYPE_INBOX
    val failed = msg.type == SmsRepo.TYPE_FAILED
    val pending = msg.type == SmsRepo.TYPE_OUTBOX || msg.type == SmsRepo.TYPE_QUEUED

    val timeText = remember(msg.date) {
        SimpleDateFormat("HH:mm", ViLocale).format(Date(msg.date))
    }
    val status = buildString {
        append(timeText)
        if (simLabel != null) append(" · ").append(simLabel)
        if (pending) append(" · Đang gửi…")
        if (failed) append(" · Gửi lỗi, chạm để gửi lại")
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 3.dp),
        horizontalAlignment = if (outgoing) Alignment.End else Alignment.Start
    ) {
        Surface(
            color = when {
                failed -> Color(0xFFFFE5E3)
                outgoing -> Green
                else -> Color.White
            },
            shape = RoundedCornerShape(
                topStart = 18.dp,
                topEnd = 18.dp,
                bottomStart = if (outgoing) 18.dp else 4.dp,
                bottomEnd = if (outgoing) 4.dp else 18.dp
            ),
            modifier = Modifier
                .widthIn(max = 300.dp)
                .combinedClickable(onClick = onClick, onLongClick = onLongClick)
        ) {
            Column {
                msg.parts.forEach { part ->
                    val bmp by produceState<Bitmap?>(null, part.id) {
                        value = withContext(Dispatchers.IO) {
                            ImageUtil.load(context, Uri.parse("content://mms/part/${part.id}"), 700)
                        }
                    }
                    val b = bmp
                    if (b != null) {
                        Image(
                            b.asImageBitmap(),
                            contentDescription = "Ảnh",
                            contentScale = ContentScale.FillWidth,
                            modifier = Modifier
                                .widthIn(max = 240.dp)
                                .padding(4.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .clickable { onImageClick(part.id) }
                        )
                    } else {
                        Box(
                            modifier = Modifier
                                .size(width = 200.dp, height = 120.dp)
                                .padding(4.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(Color(0x22000000))
                        )
                    }
                }
                if (msg.body.isNotEmpty()) {
                    Text(
                        msg.body,
                        fontSize = 16.sp,
                        lineHeight = 22.sp,
                        color = when {
                            failed -> ErrorRed
                            outgoing -> Color.White
                            else -> TextPrimary
                        },
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp)
                    )
                }
            }
        }
        Text(
            status,
            fontSize = 11.sp,
            color = if (failed) ErrorRed else TextHint,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
            textAlign = if (outgoing) TextAlign.End else TextAlign.Start
        )
    }
}

// ---------------------------------------------------------------------------------------------
// Tin nhắn mới
// ---------------------------------------------------------------------------------------------

@Composable
private fun NewMessageScreen(
    contacts: List<ContactItem>,
    onBack: () -> Unit,
    onPick: (String) -> Unit
) {
    var q by remember { mutableStateOf("") }
    val filtered = remember(contacts, q) {
        val t = q.trim()
        if (t.isEmpty()) contacts.take(200)
        else {
            val folded = SmsRepo.foldVietnamese(t)
            val digits = SmsRepo.normalizeNumber(t)
            contacts.filter {
                SmsRepo.foldVietnamese(it.name).contains(folded) ||
                    (digits.isNotEmpty() && SmsRepo.normalizeNumber(it.number).contains(digits))
            }.take(200)
        }
    }
    val typedNumber = remember(q) {
        val d = SmsRepo.normalizeNumber(q)
        if (d.length >= 3) d else null
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Surface(color = Color.White, shadowElevation = 2.dp) {
            Column(modifier = Modifier.padding(horizontal = 4.dp, vertical = 8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Quay lại")
                    }
                    Text(
                        "Tin nhắn mới",
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary
                    )
                }
                OutlinedTextField(
                    value = q,
                    onValueChange = { q = it },
                    placeholder = { Text("Tên hoặc số điện thoại người nhận") },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                    singleLine = true,
                    shape = RoundedCornerShape(24.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp)
                )
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(12.dp)
        ) {
            if (typedNumber != null) {
                item {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = GreenSoft),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp)
                            .clickable { onPick(q.trim()) }
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.Chat, contentDescription = null, tint = Green)
                            Spacer(modifier = Modifier.size(12.dp))
                            Text(
                                "Nhắn tới ${q.trim()}",
                                fontWeight = FontWeight.SemiBold,
                                color = TextPrimary
                            )
                        }
                    }
                }
            }
            items(filtered) { c ->
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp)
                        .clickable { onPick(c.number) }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Avatar(c.name, 42)
                        Spacer(modifier = Modifier.size(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                c.name,
                                fontSize = 16.sp,
                                lineHeight = 21.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = TextPrimary,
                                maxLines = 10
                            )
                            Text(c.number, fontSize = 13.sp, color = TextSecondary)
                        }
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Thành phần dùng chung và hàm định dạng
// ---------------------------------------------------------------------------------------------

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
        Icon(icon, contentDescription = null, tint = Green)
        Spacer(modifier = Modifier.size(14.dp))
        Text(text, fontSize = 16.sp, fontWeight = FontWeight.Medium, color = TextPrimary)
    }
}

private fun sameDay(a: Long, b: Long): Boolean {
    val ca = Calendar.getInstance().apply { timeInMillis = a }
    val cb = Calendar.getInstance().apply { timeInMillis = b }
    return ca.get(Calendar.YEAR) == cb.get(Calendar.YEAR) &&
        ca.get(Calendar.DAY_OF_YEAR) == cb.get(Calendar.DAY_OF_YEAR)
}

private fun dayLabel(date: Long): String {
    val now = System.currentTimeMillis()
    return when {
        sameDay(date, now) -> "Hôm nay"
        sameDay(date, now - 24L * 3600L * 1000L) -> "Hôm qua"
        else -> SimpleDateFormat("EEEE, dd/MM/yyyy", ViLocale)
            .format(Date(date))
            .replaceFirstChar { it.uppercase() }
    }
}

private fun formatListTime(date: Long): String {
    val now = System.currentTimeMillis()
    val pattern = when {
        sameDay(date, now) -> "HH:mm"
        Calendar.getInstance().apply { timeInMillis = date }.get(Calendar.YEAR) ==
            Calendar.getInstance().get(Calendar.YEAR) -> "dd/MM"
        else -> "dd/MM/yy"
    }
    return SimpleDateFormat(pattern, ViLocale).format(Date(date))
}
