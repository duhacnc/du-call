package com.duhacnc.ducall

import android.os.Build
import android.os.Bundle
import android.telecom.Call
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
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

    @Suppress("DEPRECATION")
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

@Composable
fun InCallScreen(state: ActiveCallUiState) {
    var showKeypad by remember { mutableStateOf(false) }
    var elapsedSec by remember { mutableLongStateOf(0L) }

    LaunchedEffect(state.state, state.connectTimeMillis) {
        while (state.state == Call.STATE_ACTIVE && state.connectTimeMillis > 0L) {
            elapsedSec = ((System.currentTimeMillis() - state.connectTimeMillis) / 1000L).coerceAtLeast(0L)
            delay(1000L)
        }
    }

    val statusText = when (state.state) {
        Call.STATE_RINGING -> "Cuộc gọi đến..."
        Call.STATE_DIALING, Call.STATE_CONNECTING -> "Đang gọi..."
        Call.STATE_HOLDING -> "Đang giữ cuộc gọi"
        Call.STATE_ACTIVE -> String.format(Locale.getDefault(), "%02d:%02d", elapsedSec / 60, elapsedSec % 60)
        Call.STATE_DISCONNECTED -> "Đã kết thúc"
        else -> "Đang kết nối..."
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(Color(0xFF1F2A38), Color(0xFF0F1620))
                )
            )
            .padding(24.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(top = 40.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(
                modifier = Modifier
                    .size(84.dp)
                    .clip(CircleShape)
                    .background(Color(0xFF2D3C4E)),
                contentAlignment = Alignment.Center
            ) {
                val avatarText = state.contactName?.firstOrNull()?.uppercase() ?: "#"
                Text(avatarText, fontSize = 36.sp, color = Color.White, fontWeight = FontWeight.Bold)
            }

            Spacer(modifier = Modifier.height(20.dp))

            Text(
                text = state.contactName ?: state.number,
                fontSize = 25.sp,
                lineHeight = 32.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White,
                textAlign = TextAlign.Center,
                maxLines = Int.MAX_VALUE,
                modifier = Modifier.fillMaxWidth()
            )

            if (state.contactName != null) {
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = state.number,
                    fontSize = 16.sp,
                    color = Color(0xFFB0BEC5)
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            if (state.simLabel.isNotEmpty()) {
                Text(
                    text = state.simLabel,
                    color = Color(0xFFD0DAE5),
                    fontSize = 14.sp
                )
                Spacer(modifier = Modifier.height(6.dp))
            }

            Text(
                text = statusText,
                fontSize = 16.sp,
                color = Color(0xFF81C784)
            )

            if (state.isRecording) {
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = "● Đang ghi âm ẩn",
                    fontSize = 13.sp,
                    color = Color(0xFFFF8A80)
                )
            }
            state.recordingError?.let { err ->
                Spacer(modifier = Modifier.height(6.dp))
                Text(text = err, fontSize = 12.sp, color = Color(0xFFFFAB91))
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            if (state.state == Call.STATE_RINGING) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceEvenly
                ) {
                    FloatingActionButton(
                        onClick = { CallManager.hangupOrReject() },
                        containerColor = Color(0xFFE53935),
                        contentColor = Color.White,
                        shape = CircleShape,
                        modifier = Modifier.size(72.dp)
                    ) {
                        Icon(Icons.Default.CallEnd, contentDescription = "Từ chối", modifier = Modifier.size(32.dp))
                    }

                    FloatingActionButton(
                        onClick = { CallManager.answer() },
                        containerColor = Color(0xFF07C160),
                        contentColor = Color.White,
                        shape = CircleShape,
                        modifier = Modifier.size(72.dp)
                    ) {
                        Icon(Icons.Default.Call, contentDescription = "Nghe máy", modifier = Modifier.size(32.dp))
                    }
                }
            } else {
                if (showKeypad) {
                    val dtmfRows = listOf(
                        listOf('1', '2', '3'),
                        listOf('4', '5', '6'),
                        listOf('7', '8', '9'),
                        listOf('*', '0', '#')
                    )
                    dtmfRows.forEach { row ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp),
                            horizontalArrangement = Arrangement.SpaceEvenly
                        ) {
                            row.forEach { digit ->
                                Box(
                                    modifier = Modifier
                                        .size(64.dp, 48.dp)
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(Color(0x26FFFFFF))
                                        .clickable { CallManager.playDtmf(digit) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(digit.toString(), color = Color.White, fontSize = 22.sp)
                                }
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(16.dp))
                } else {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceEvenly
                    ) {
                        InCallActionButton(
                            icon = if (state.isMuted) Icons.Default.MicOff else Icons.Default.Mic,
                            label = "Tắt tiếng",
                            active = state.isMuted,
                            onClick = { CallManager.toggleMute() }
                        )
                        InCallActionButton(
                            icon = Icons.Default.Dialpad,
                            label = "Bàn phím",
                            active = showKeypad,
                            onClick = { showKeypad = !showKeypad }
                        )
                        InCallActionButton(
                            icon = Icons.AutoMirrored.Filled.VolumeUp,
                            label = "Loa ngoài",
                            active = state.isSpeaker,
                            onClick = { CallManager.toggleSpeaker() }
                        )
                    }
                    Spacer(modifier = Modifier.height(16.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(0.7f),
                        horizontalArrangement = Arrangement.SpaceEvenly
                    ) {
                        InCallActionButton(
                            icon = Icons.Default.Pause,
                            label = "Giữ máy",
                            active = state.isOnHold,
                            onClick = { CallManager.toggleHold() }
                        )
                        InCallActionButton(
                            icon = if (state.isRecording) Icons.Default.Stop else Icons.Default.FiberManualRecord,
                            label = if (state.isRecording) "Dừng ghi" else "Ghi âm",
                            active = state.isRecording,
                            onClick = { CallManager.toggleRecording() }
                        )
                    }
                    Spacer(modifier = Modifier.height(24.dp))
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center
                ) {
                    FloatingActionButton(
                        onClick = { CallManager.hangupOrReject() },
                        containerColor = Color(0xFFE53935),
                        contentColor = Color.White,
                        shape = CircleShape,
                        modifier = Modifier.size(72.dp)
                    ) {
                        Icon(Icons.Default.CallEnd, contentDescription = "Kết thúc", modifier = Modifier.size(32.dp))
                    }
                    if (showKeypad) {
                        Spacer(modifier = Modifier.width(24.dp))
                        TextButton(onClick = { showKeypad = false }) {
                            Text("Ẩn phím", color = Color.White)
                        }
                    }
                }
            }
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
                .size(58.dp)
                .clip(CircleShape)
                .background(if (active) Color.White else Color(0x26FFFFFF))
                .clickable { onClick() },
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = if (active) Color(0xFF1F2A38) else Color.White,
                modifier = Modifier.size(26.dp)
            )
        }
        Spacer(modifier = Modifier.height(6.dp))
        Text(label, color = Color(0xFFE0E0E0), fontSize = 12.sp)
    }
}
