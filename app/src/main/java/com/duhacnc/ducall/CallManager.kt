package com.duhacnc.ducall

import android.os.Build
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.VideoProfile
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

data class ActiveCallUiState(
    val hasCall: Boolean = false,
    val number: String = "",
    val contactName: String? = null,
    val simLabel: String = "",
    val state: Int = Call.STATE_NEW,
    val connectTimeMillis: Long = 0L,
    val isMuted: Boolean = false,
    val isSpeaker: Boolean = false,
    val audioRoute: Int = CallAudioState.ROUTE_EARPIECE,
    val supportedRoutes: Int = 0,
    val isOnHold: Boolean = false,
    val isRecording: Boolean = false,
    val recordingStartMillis: Long = 0L,
    val recordingError: String? = null
)

data class EndedCall(val number: String, val name: String, val at: Long = 0L)

object CallManager {
    private val _endedCall = kotlinx.coroutines.flow.MutableStateFlow<EndedCall?>(null)
    val endedCall: kotlinx.coroutines.flow.StateFlow<EndedCall?> = _endedCall
    fun clearEnded() { _endedCall.value = null }

    private var currentCall: Call? = null
    var inCallService: CallService? = null

    private val _uiState = MutableStateFlow(ActiveCallUiState())
    val uiState = _uiState.asStateFlow()

    /** Màn hình cuộc gọi đang hiện trên cùng hay không (để biết có cần bong bóng nổi). */
    val inCallVisible = MutableStateFlow(false)

    private val callback = object : Call.Callback() {
        override fun onStateChanged(call: Call, state: Int) {
            updateFromCall(call)
        }

        override fun onDetailsChanged(call: Call, details: Call.Details) {
            updateFromCall(call)
        }
    }

    fun setCall(call: Call) {
        currentCall?.unregisterCallback(callback)
        currentCall = call
        call.registerCallback(callback)
        updateFromCall(call)
    }

    fun removeCall(call: Call) {
        if (currentCall == call) {
            val last = _uiState.value
            if (last.connectTimeMillis > 0L && last.number.isNotBlank()) {
                // Chỉ hỏi ghi chú với số chưa lưu tên, hoặc số đã gắn nhãn "Giao hàng".
                val ctx = inCallService
                val unsaved = last.contactName == null
                val delivery = ctx != null && CallExtras.numberLabel(ctx, last.number) == "Giao hàng"
                val notesOn = ctx == null || SettingsManager.load(ctx).notesEnabled
                if (notesOn && (unsaved || delivery)) _endedCall.value = EndedCall(last.number, last.contactName ?: "", System.currentTimeMillis())
            }
            inCallService?.let { CallRecorder.stopRecording(it) }
            call.unregisterCallback(callback)
            currentCall = null
            _uiState.value = ActiveCallUiState(hasCall = false)
        }
    }

    @Suppress("DEPRECATION")
    fun updateAudioState(audioState: CallAudioState) {
        _uiState.value = _uiState.value.copy(
            isMuted = audioState.isMuted,
            isSpeaker = audioState.route == CallAudioState.ROUTE_SPEAKER,
            audioRoute = audioState.route,
            supportedRoutes = audioState.supportedRouteMask
        )
    }

    fun updateFromCall(call: Call) {
        val service = inCallService
        val number = call.details?.handle?.schemeSpecificPart ?: ""
        val state = getCallState(call)
        val contactName = service?.let { TelecomHelper.lookupContactName(it, number) }
        val simLabel = service?.let {
            TelecomHelper.getSimLabelForHandle(it, call.details?.accountHandle)
        } ?: ""

        val previousState = _uiState.value.state
        _uiState.value = _uiState.value.copy(
            hasCall = true,
            number = number,
            contactName = contactName,
            simLabel = simLabel,
            state = state,
            connectTimeMillis = call.details?.connectTimeMillis ?: 0L,
            isOnHold = state == Call.STATE_HOLDING
        )

        if (service != null && state == Call.STATE_ACTIVE && previousState != Call.STATE_ACTIVE) {
            val prefs = SettingsManager.load(service)
            if (prefs.autoRecordCalls && !CallRecorder.isRecording) {
                startRecordingInternal(service, number)
            }
        }
        if (service != null && state == Call.STATE_DISCONNECTED && CallRecorder.isRecording) {
            CallRecorder.stopRecording(service)
            _uiState.value = _uiState.value.copy(isRecording = false, recordingStartMillis = 0L)
        }
    }

    private fun startRecordingInternal(service: CallService, number: String) {
        val prefs = SettingsManager.load(service)
        val ok = CallRecorder.startRecording(
            context = service,
            phoneNumber = number,
            preferredSource = prefs.recordingSource,
            format = prefs.recordingFormat
        )
        _uiState.value = _uiState.value.copy(
            isRecording = ok,
            recordingStartMillis = if (ok) System.currentTimeMillis() else 0L,
            recordingError = if (ok) null else "Không thể mở nguồn ghi âm (kiểm tra quyền Micro)"
        )
    }

    fun toggleRecording() {
        val service = inCallService ?: return
        if (CallRecorder.isRecording) {
            CallRecorder.stopRecording(service)
            _uiState.value = _uiState.value.copy(
                isRecording = false,
                recordingStartMillis = 0L,
                recordingError = null
            )
        } else {
            startRecordingInternal(service, _uiState.value.number)
        }
    }

    @Suppress("DEPRECATION")
    fun getCallState(call: Call): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            call.details.state
        } else {
            call.state
        }
    }

    fun answer() {
        currentCall?.answer(VideoProfile.STATE_AUDIO_ONLY)
    }

    fun hangupOrReject() {
        val call = currentCall ?: return
        if (getCallState(call) == Call.STATE_RINGING) {
            call.reject(false, null)
        } else {
            call.disconnect()
        }
    }

    fun rejectWithMessage(text: String) {
        val call = currentCall ?: return
        if (getCallState(call) == Call.STATE_RINGING) call.reject(true, text) else call.disconnect()
    }

    fun toggleHold() {
        val call = currentCall ?: return
        if (getCallState(call) == Call.STATE_HOLDING) {
            call.unhold()
        } else {
            call.hold()
        }
    }

    fun toggleMute() {
        val service = inCallService ?: return
        service.setMuted(!_uiState.value.isMuted)
    }

    @Suppress("DEPRECATION")
    fun toggleSpeaker() {
        val service = inCallService ?: return
        val newRoute = if (_uiState.value.isSpeaker) {
            CallAudioState.ROUTE_EARPIECE
        } else {
            CallAudioState.ROUTE_SPEAKER
        }
        service.setAudioRoute(newRoute)
    }

    /** Chọn đường âm thanh: loa trong, loa ngoài, tai nghe Bluetooth hoặc tai nghe dây. */
    @Suppress("DEPRECATION")
    fun setRoute(route: Int) {
        inCallService?.setAudioRoute(route)
    }

    fun playDtmf(digit: Char) {
        currentCall?.playDtmfTone(digit)
        currentCall?.stopDtmfTone()
    }
}
