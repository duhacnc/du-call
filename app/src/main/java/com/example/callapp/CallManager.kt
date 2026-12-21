package com.example.callapp

import android.telecom.Call
import android.telecom.InCallService
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.setValue

/** Trạng thái các cuộc gọi hiện tại, dùng chung giữa CallService và giao diện. */
object CallManager {
    val calls = mutableStateListOf<Call>()

    /** Tăng mỗi khi trạng thái/chi tiết cuộc gọi đổi, để Compose vẽ lại. */
    var tick by mutableIntStateOf(0)

    var service: InCallService? = null
}
