package com.duhacnc.duphone

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.SimCard
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Nhận lệnh gọi (ACTION_CALL, tel:) từ app khác như J&T, Zalo...
 * Máy 2 SIM thì hỏi chọn SIM, sau đó đặt cuộc gọi qua hệ thống; màn hình cuộc gọi do Du Phone hiển thị.
 */
class CallIntentActivity : ComponentActivity() {

    private val green = Color(0xFF07C160)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val data = intent?.data
        val number = data?.schemeSpecificPart.orEmpty().trim()
        if (number.isEmpty()) {
            finish()
            return
        }

        val hasCallPermission = checkSelfPermission(Manifest.permission.CALL_PHONE) ==
            PackageManager.PERMISSION_GRANTED
        if (!hasCallPermission) {
            // Chưa cấp quyền gọi: mở app với số đã điền sẵn để người dùng cấp quyền và bấm gọi
            startActivity(
                Intent(this, MainActivity::class.java)
                    .setData(data)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
            finish()
            return
        }

        val sims = TelecomHelper.getSimList(this)
        if (sims.size < 2) {
            TelecomHelper.placeCall(this, number, sims.firstOrNull()?.handle)
            finish()
            return
        }

        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = green)) {
                AlertDialog(
                    onDismissRequest = { finish() },
                    title = { Text("Chọn SIM để gọi", fontWeight = FontWeight.Bold) },
                    text = {
                        Column {
                            Text(number, color = Color(0xFF5C6672))
                            Spacer(modifier = Modifier.height(12.dp))
                            sims.forEach { sim ->
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = Color(0xFFF3F5F7)),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 4.dp)
                                        .clickable {
                                            TelecomHelper.placeCall(this@CallIntentActivity, number, sim.handle)
                                            finish()
                                        }
                                ) {
                                    Row(
                                        modifier = Modifier.padding(14.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(Icons.Default.SimCard, contentDescription = null, tint = green)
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
                        TextButton(onClick = { finish() }) { Text("Hủy") }
                    }
                )
            }
        }
    }
}
