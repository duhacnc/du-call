package com.duhacnc.dumsg

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Bắt buộc phải có để đủ điều kiện làm ứng dụng nhắn tin mặc định.
 * Bản này chưa hỗ trợ MMS (ảnh, tin nhắn nhóm) nên chưa xử lý nội dung.
 */
class MmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // Chưa hỗ trợ MMS.
    }
}
