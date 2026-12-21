package com.example.callapp

import android.os.Build
import android.os.Bundle
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.TelecomManager
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.CallEnd
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

class InCallActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {
                InCallScreen(onFinish = { finish() })
            }
        }
    }
}

private val Green = Color(0xFF2E9E4F)
private val Red = Color(0xFFD93025)

@Composable
fun InCallScreen(onFinish: () -> Unit) {
    val context = LocalContext.current
    @Suppress("UNUSED_VARIABLE")
    val tick = CallManager.tick // đọc để vẽ lại khi trạng thái đổi
    val calls = CallManager.calls

    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var muted by remember { mutableStateOf(false) }
    var speaker by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        while (true) {
            now = System.currentTimeMillis()
            delay(1000)
        }
    }
    LaunchedEffect(calls.size) {
        if (calls.isEmpty()) onFinish()
    }

    val call = calls.firstOrNull { it.state == Call.STATE_RINGING } ?: calls.lastOrNull() ?: return

    val number = call.details.handle?.schemeSpecificPart.orEmpty()
    val name = remember(number) { lookupName(context, number) } ?: call.details.callerDisplayName
    val title = name?.takeIf { it.isNotBlank() } ?: number.ifBlank { "Số ẩn" }

    val statusText = when (call.state) {
        Call.STATE_RINGING -> "Cuộc gọi đến"
        Call.STATE_DIALING, Call.STATE_CONNECTING, Call.STATE_PRE_DIAL_WAIT -> "Đang gọi…"
        Call.STATE_ACTIVE -> {
            val start = call.details.connectTimeMillis
            if (start > 0) formatClock((now - start) / 1000) else "Đang kết nối…"
        }
        Call.STATE_HOLDING -> "Đang giữ cuộc gọi"
        Call.STATE_DISCONNECTING, Call.STATE_DISCONNECTED -> "Đã kết thúc"
        Call.STATE_SELECT_PHONE_ACCOUNT -> "Chọn SIM để gọi"
        else -> ""
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF101418))
            .padding(horizontal = 24.dp, vertical = 64.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(title, color = Color.White, fontSize = 34.sp)
        if (name != null && number.isNotBlank() && name != number) {
            Text(number, color = Color(0xFFB0B8C0), fontSize = 18.sp, modifier = Modifier.padding(top = 4.dp))
        }
        Text(statusText, color = Color(0xFFB0B8C0), fontSize = 18.sp, modifier = Modifier.padding(top = 12.dp))
        if (calls.size > 1) {
            Text("+${calls.size - 1} cuộc gọi khác", color = Color(0xFFB0B8C0), modifier = Modifier.padding(top = 8.dp))
        }

        Spacer(Modifier.weight(1f))

        when (call.state) {
            Call.STATE_RINGING -> Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceEvenly,
            ) {
                RoundButton(Icons.Filled.CallEnd, "Từ chối", Red) { call.reject(false, null) }
                RoundButton(Icons.Filled.Call, "Trả lời", Green) { call.answer(0) }
            }

            Call.STATE_SELECT_PHONE_ACCOUNT -> {
                val telecom = context.getSystemService(TelecomManager::class.java)
                val accounts = try {
                    telecom.callCapablePhoneAccounts
                } catch (_: SecurityException) {
                    emptyList()
                }
                accounts.forEachIndexed { i, handle ->
                    val label = try {
                        telecom.getPhoneAccount(handle)?.label?.toString()
                    } catch (_: SecurityException) {
                        null
                    } ?: "SIM ${i + 1}"
                    Button(
                        onClick = { call.phoneAccountSelected(handle, false) },
                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                    ) { Text(label) }
                }
                Spacer(Modifier.size(16.dp))
                RoundButton(Icons.Filled.CallEnd, "Hủy", Red) { call.disconnect() }
            }

            else -> {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceEvenly,
                ) {
                    RoundButton(
                        if (muted) Icons.Filled.MicOff else Icons.Filled.Mic,
                        if (muted) "Bật mic" else "Tắt mic",
                        if (muted) Color(0xFF5F6368) else Color(0xFF2B3138),
                    ) {
                        muted = !muted
                        CallManager.service?.setMuted(muted)
                    }
                    RoundButton(
                        Icons.Filled.VolumeUp,
                        "Loa ngoài",
                        if (speaker) Color(0xFF5F6368) else Color(0xFF2B3138),
                    ) {
                        speaker = !speaker
                        @Suppress("DEPRECATION")
                        CallManager.service?.setAudioRoute(
                            if (speaker) CallAudioState.ROUTE_SPEAKER else CallAudioState.ROUTE_WIRED_OR_EARPIECE
                        )
                    }
                }
                Spacer(Modifier.size(32.dp))
                RoundButton(Icons.Filled.CallEnd, "Kết thúc", Red) { call.disconnect() }
            }
        }
    }
}

@Composable
private fun RoundButton(icon: ImageVector, description: String, color: Color, onClick: () -> Unit) {
    Button(
        onClick = onClick,
        shape = CircleShape,
        colors = ButtonDefaults.buttonColors(containerColor = color, contentColor = Color.White),
        modifier = Modifier.size(72.dp),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp),
    ) {
        Icon(icon, contentDescription = description, modifier = Modifier.size(32.dp))
    }
}

private fun formatClock(totalSec: Long): String {
    val s = totalSec.coerceAtLeast(0)
    return "%02d:%02d".format(s / 60, s % 60)
}
