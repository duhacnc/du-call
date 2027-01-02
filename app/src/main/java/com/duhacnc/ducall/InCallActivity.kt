package com.duhacnc.ducall

import android.os.Build
import android.os.Bundle
import android.telecom.Call
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import kotlin.math.roundToInt
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale
import kotlinx.coroutines.delay

class InCallActivity : ComponentActivity() {

    // "Đang hiện" chỉ khi thật sự ở trên cùng và có tiêu điểm; nếu chỉ vừa khởi động nền
    // hoặc nằm sau màn hình khóa thì thẻ nổi vẫn phải hiện.
    private var resumed = false
    private var focused = false
    private fun updVisible() { CallManager.inCallVisible.value = resumed && focused }

    override fun onResume() { super.onResume(); resumed = true; updVisible() }
    override fun onPause() { super.onPause(); resumed = false; updVisible() }
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus); focused = hasFocus; updVisible()
    }
    override fun onStop() { super.onStop(); resumed = false; focused = false; updVisible() }
    override fun onDestroy() { super.onDestroy(); resumed = false; focused = false; updVisible() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }

        setContent {
            val state by CallManager.uiState.collectAsState()

            LaunchedEffect(state.hasCall) {
                if (!state.hasCall) {
                    finish()
                }
            }

            InCallScreen(state = state)
        }
    }
}

private val BgLight = Color(0xFFEEF1F8)
private val PanelLight = Color(0xFFDDE2EE)
private val InkDark = Color(0xFF1B1D22)
private val InkSoft = Color(0xFF454B57)
private val CallGreen = Color(0xFF0B8043)
private val CallRed = Color(0xFFC5341F)

@Composable
fun InCallScreen(state: ActiveCallUiState) {
    var showKeypad by remember { mutableStateOf(false) }
    var showMore by remember { mutableStateOf(false) }
    var elapsedSec by remember { mutableLongStateOf(0L) }

    LaunchedEffect(state.state, state.connectTimeMillis) {
        while (state.state == Call.STATE_ACTIVE && state.connectTimeMillis > 0L) {
            elapsedSec = ((System.currentTimeMillis() - state.connectTimeMillis) / 1000L).coerceAtLeast(0L)
            delay(1000L)
        }
    }

    val ringing = state.state == Call.STATE_RINGING
    val placeCtx = androidx.compose.ui.platform.LocalContext.current
    val place = remember(state.number) { if (state.number.isBlank()) null else PlaceStore.get(placeCtx, state.number) }
    val statusText = when (state.state) {
        Call.STATE_RINGING -> "Cuộc gọi đến"
        Call.STATE_DIALING, Call.STATE_CONNECTING -> "Đang gọi..."
        Call.STATE_HOLDING -> "Đang giữ cuộc gọi"
        Call.STATE_ACTIVE -> String.format(Locale.getDefault(), "%02d:%02d", elapsedSec / 60, elapsedSec % 60)
        Call.STATE_DISCONNECTED -> "Đã kết thúc"
        else -> "Đang kết nối..."
    }
    val subtitle = buildString {
        if (state.contactName != null && state.number.isNotBlank()) append(state.number)
        if (state.simLabel.isNotEmpty()) {
            if (isNotEmpty()) append(" • ")
            append(state.simLabel)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgLight)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(modifier = Modifier.height(16.dp))
        Text(statusText, fontSize = 16.sp, color = InkSoft)
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = state.contactName ?: state.number.ifBlank { "Số ẩn" },
            fontSize = 36.sp,
            lineHeight = 42.sp,
            fontWeight = FontWeight.Medium,
            color = InkDark,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
        if (subtitle.isNotEmpty()) {
            Spacer(modifier = Modifier.height(6.dp))
            Text(subtitle, fontSize = 16.sp, color = InkSoft, textAlign = TextAlign.Center)
        }
        if (state.isRecording) {
            Spacer(modifier = Modifier.height(6.dp))
            Text("● Đang ghi âm", fontSize = 13.sp, color = CallRed)
        }
        state.recordingError?.let { err ->
            Spacer(modifier = Modifier.height(4.dp))
            Text(err, fontSize = 12.sp, color = CallRed, textAlign = TextAlign.Center)
        }

        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentAlignment = Alignment.Center
        ) {
            if (showKeypad && !ringing) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    listOf(
                        listOf('1', '2', '3'),
                        listOf('4', '5', '6'),
                        listOf('7', '8', '9'),
                        listOf('*', '0', '#')
                    ).forEach { row ->
                        Row(
                            modifier = Modifier.padding(vertical = 5.dp),
                            horizontalArrangement = Arrangement.spacedBy(18.dp)
                        ) {
                            row.forEach { digit ->
                                Box(
                                    modifier = Modifier
                                        .size(72.dp)
                                        .clip(CircleShape)
                                        .background(Color.White)
                                        .clickable { CallManager.playDtmf(digit) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(digit.toString(), color = InkDark, fontSize = 26.sp)
                                }
                            }
                        }
                    }
                }
            } else if (place != null) {
                Column(
                    modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(top = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text("📍 Nhà khách", fontSize = 13.sp, color = InkSoft)
                    Spacer(modifier = Modifier.height(6.dp))
                    PlacePanel(place, { PlaceStore.loadPhoto(placeCtx, it) }, Modifier.fillMaxWidth())
                }
            } else {
                Box(
                    modifier = Modifier
                        .size(230.dp)
                        .clip(RoundedCornerShape(percent = 38))
                        .background(Color(0xFFC9D6F0)),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = state.contactName?.firstOrNull()?.uppercase() ?: "#",
                        fontSize = 96.sp,
                        color = Color(0xFF2F4A86),
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }

        if (ringing) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(24.dp))
                    .background(Color.White)
                    .clickable { CallManager.rejectWithMessage("Mình đang bận, sẽ gọi lại sau.") }
                    .padding(horizontal = 18.dp, vertical = 12.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Sms, contentDescription = null, tint = InkDark, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Nhắn tin", color = InkDark, fontSize = 15.sp, fontWeight = FontWeight.Medium)
                }
            }
            Spacer(modifier = Modifier.height(24.dp))
            AnswerSlider(
                onDecline = { CallManager.hangupOrReject() },
                onAnswer = { CallManager.answer() }
            )
            Spacer(modifier = Modifier.height(16.dp))
        } else {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(28.dp))
                    .background(PanelLight)
                    .padding(horizontal = 12.dp, vertical = 16.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceEvenly
                ) {
                    InCallActionButton(
                        icon = Icons.Default.Dialpad,
                        label = "Bàn phím",
                        active = showKeypad,
                        onClick = { showKeypad = !showKeypad }
                    )
                    InCallActionButton(
                        icon = if (state.isMuted) Icons.Default.MicOff else Icons.Default.Mic,
                        label = "Tắt tiếng",
                        active = state.isMuted,
                        onClick = { CallManager.toggleMute() }
                    )
                    var showRoutes by remember { mutableStateOf(false) }
                    val routeCtx = androidx.compose.ui.platform.LocalContext.current
                    Box {
                        val r = state.audioRoute
                        InCallActionButton(
                            icon = when (r) {
                                android.telecom.CallAudioState.ROUTE_BLUETOOTH -> Icons.Default.BluetoothAudio
                                android.telecom.CallAudioState.ROUTE_WIRED_HEADSET -> Icons.Default.Headset
                                android.telecom.CallAudioState.ROUTE_SPEAKER -> Icons.AutoMirrored.Filled.VolumeUp
                                else -> Icons.Default.PhoneInTalk
                            },
                            label = when (r) {
                                android.telecom.CallAudioState.ROUTE_BLUETOOTH -> "Tai nghe BT"
                                android.telecom.CallAudioState.ROUTE_WIRED_HEADSET -> "Tai nghe"
                                android.telecom.CallAudioState.ROUTE_SPEAKER -> "Loa ngoài"
                                else -> "Loa trong"
                            },
                            active = r != android.telecom.CallAudioState.ROUTE_EARPIECE,
                            onClick = { showRoutes = true }
                        )
                        DropdownMenu(expanded = showRoutes, onDismissRequest = { showRoutes = false }) {
                            val mask = state.supportedRoutes
                            listOf(
                                Triple(android.telecom.CallAudioState.ROUTE_BLUETOOTH, "Tai nghe Bluetooth", true),
                                Triple(android.telecom.CallAudioState.ROUTE_WIRED_HEADSET, "Tai nghe có dây", true),
                                Triple(android.telecom.CallAudioState.ROUTE_EARPIECE, "Loa trong (áp tai)", true),
                                Triple(android.telecom.CallAudioState.ROUTE_SPEAKER, "Loa ngoài", true)
                            ).forEach { (route, name, _) ->
                                if (mask and route != 0) DropdownMenuItem(
                                    text = { Text(name + if (state.audioRoute == route) "  ✓" else "") },
                                    onClick = { CallManager.setRoute(route); showRoutes = false }
                                )
                            }
                            if (mask and android.telecom.CallAudioState.ROUTE_BLUETOOTH == 0) {
                                DropdownMenuItem(
                                    text = { Text("Chưa thấy tai nghe Bluetooth (hãy bật tai nghe và ghép nối với máy)", fontSize = 12.sp) },
                                    onClick = { showRoutes = false }
                                )
                            }
                        }
                    }
                    Box {
                        InCallActionButton(
                            icon = Icons.Default.MoreVert,
                            label = "Thêm",
                            active = state.isOnHold || state.isRecording,
                            onClick = { showMore = true }
                        )
                        DropdownMenu(expanded = showMore, onDismissRequest = { showMore = false }) {
                            DropdownMenuItem(
                                text = { Text(if (state.isOnHold) "Tiếp tục cuộc gọi" else "Giữ máy") },
                                leadingIcon = { Icon(Icons.Default.Pause, contentDescription = null) },
                                onClick = {
                                    showMore = false
                                    CallManager.toggleHold()
                                }
                            )
                            DropdownMenuItem(
                                text = { Text(if (state.isRecording) "Dừng ghi âm" else "Ghi âm") },
                                leadingIcon = {
                                    Icon(
                                        if (state.isRecording) Icons.Default.Stop else Icons.Default.FiberManualRecord,
                                        contentDescription = null
                                    )
                                },
                                onClick = {
                                    showMore = false
                                    CallManager.toggleRecording()
                                }
                            )
                        }
                    }
                }
                Spacer(modifier = Modifier.height(20.dp))
                Box(
                    modifier = Modifier
                        .fillMaxWidth(0.62f)
                        .height(68.dp)
                        .clip(RoundedCornerShape(34.dp))
                        .background(CallRed)
                        .clickable { CallManager.hangupOrReject() },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Default.CallEnd, contentDescription = "Kết thúc", tint = Color.White, modifier = Modifier.size(32.dp))
                }
            }
        }
    }
}

/** Thanh trượt: kéo nút giữa sang phải để trả lời, sang trái để từ chối. */
@Composable
private fun AnswerSlider(onDecline: () -> Unit, onAnswer: () -> Unit) {
    val density = LocalDensity.current
    var widthPx by remember { mutableFloatStateOf(0f) }
    var offsetX by remember { mutableFloatStateOf(0f) }
    val knobPx = with(density) { 96.dp.toPx() }
    val maxShift = ((widthPx - knobPx) / 2f).coerceAtLeast(1f)

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(84.dp)
            .clip(RoundedCornerShape(42.dp))
            .background(PanelLight)
            .onSizeChanged { widthPx = it.width.toFloat() },
        contentAlignment = Alignment.Center
    ) {
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 26.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                "Từ chối",
                color = InkDark,
                fontSize = 17.sp,
                fontWeight = FontWeight.Medium,
                modifier = Modifier.clickable { onDecline() }
            )
            Text(
                "Trả lời",
                color = InkDark,
                fontSize = 17.sp,
                fontWeight = FontWeight.Medium,
                modifier = Modifier.clickable { onAnswer() }
            )
        }
        Box(
            modifier = Modifier
                .offset { IntOffset(offsetX.roundToInt(), 0) }
                .size(width = 96.dp, height = 68.dp)
                .clip(RoundedCornerShape(34.dp))
                .background(Color.White)
                .pointerInput(maxShift) {
                    detectHorizontalDragGestures(
                        onDragEnd = {
                            if (offsetX >= maxShift * 0.8f) onAnswer()
                            else if (offsetX <= -maxShift * 0.8f) onDecline()
                            offsetX = 0f
                        },
                        onDragCancel = { offsetX = 0f }
                    ) { change, drag ->
                        change.consume()
                        offsetX = (offsetX + drag).coerceIn(-maxShift, maxShift)
                    }
                },
            contentAlignment = Alignment.Center
        ) {
            Icon(Icons.Default.Call, contentDescription = "Kéo để trả lời hoặc từ chối", tint = CallGreen, modifier = Modifier.size(32.dp))
        }
    }
}

@Composable
private fun InCallActionButton(
    icon: ImageVector,
    label: String,
    active: Boolean,
    onClick: () -> Unit
) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            modifier = Modifier
                .size(62.dp)
                .clip(CircleShape)
                .background(if (active) Color(0xFF2F4A86) else Color.White)
                .clickable { onClick() },
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = if (active) Color.White else InkDark,
                modifier = Modifier.size(26.dp)
            )
        }
        Spacer(modifier = Modifier.height(6.dp))
        Text(label, color = InkSoft, fontSize = 12.sp)
    }
}
