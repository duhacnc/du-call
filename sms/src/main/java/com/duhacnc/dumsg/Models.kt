package com.duhacnc.dumsg

data class SimItem(val slot: Int, val subId: Int, val label: String)

data class SmsItem(
    val id: Long,
    val threadId: Long,
    val address: String,
    val body: String,
    val date: Long,
    val type: Int,
    val read: Boolean,
    val subId: Int,
    val isMms: Boolean = false,
    val mmsType: Int = 0,
    val parts: List<MmsPart> = emptyList()
) {
    val key: String get() = if (isMms) "m$id" else "s$id"
}

/** Một phần nội dung của MMS (ảnh hoặc chữ). */
data class MmsPart(val id: Long, val mime: String, val text: String?, val name: String?)

data class ThreadItem(
    val threadId: Long,
    val address: String,
    val name: String?,
    val snippet: String,
    val date: Long,
    val unread: Int,
    val lastType: Int,
    val count: Int
)

data class ContactItem(val name: String, val number: String)

/** Cuộc trò chuyện đang mở. */
data class ConvTarget(val threadId: Long, val address: String, val prefill: String?)

/** Yêu cầu mở từ ngoài (thông báo, liên kết sms:, app Du Call...). */
data class LaunchTarget(val address: String, val body: String?)

object AppState {
    /** Thread đang được xem, để không báo thông báo cho tin nhắn của chính thread đó. */
    @Volatile
    var openThreadId: Long = -1L
}
