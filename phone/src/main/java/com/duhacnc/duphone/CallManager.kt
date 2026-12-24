package com.duhacnc.duphone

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
    val isOnHold: Boolean = false,
    val isRecording: Boolean = false,
    val recordingStartMillis: Long = 0L,
    val recordingError: String? = null
)

object CallManager {
    // ---- Cuộc gọi ảo (không gọi tới đầu dây bên kia) ----
    private val handler = android.os.Handler(android.os.Looper.getMainLooper())
    private var fakeActive = false
    private var fakeToken = 0
    private var fakeAppCtx: android.content.Context? = null
    private var fakeStartMillis = 0L

    val isFake: Boolean get() = fakeActive

    fun startFakeCall(context: android.content.Context, number: String) {
        val app = context.applicationContext
        fakeAppCtx = app
        fakeStartMillis = System.currentTimeMillis()
        fakeActive = true
        val token = ++fakeToken
        _uiState.value = ActiveCallUiState(
            hasCall = true,
            number = number,
            contactName = TelecomHelper.lookupContactName(app, number),
            state = Call.STATE_DIALING
        )
        app.startActivity(
            android.content.Intent(app, InCallActivity::class.java)
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP)
        )
        val delayMs = (2000..5000).random().toLong()
        handler.postDelayed({
            if (fakeActive && token == fakeToken) {
                _uiState.value = _uiState.value.copy(
                    state = Call.STATE_ACTIVE,
                    connectTimeMillis = System.currentTimeMillis()
                )
            }
        }, delayMs)
    }

    private fun endFakeCall() {
        val token = ++fakeToken
        val st = _uiState.value
        val now = System.currentTimeMillis()
        val dur = if (st.connectTimeMillis > 0L) (now - st.connectTimeMillis) / 1000L else 0L
        fakeAppCtx?.let { FakeCallStore.add(it, st.number, fakeStartMillis, dur) }
        _uiState.value = st.copy(state = Call.STATE_DISCONNECTED)
        handler.postDelayed({
            if (token == fakeToken) {
                fakeActive = false
                _uiState.value = ActiveCallUiState(hasCall = false)
            }
        }, 600)
    }
    // -----------------------------------------------------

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
        fakeActive = false
        fakeToken++
        currentCall?.unregisterCallback(callback)
        currentCall = call
        call.registerCallback(callback)
        updateFromCall(call)
    }

    fun removeCall(call: Call) {
        if (currentCall == call) {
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
            isSpeaker = audioState.route == CallAudioState.ROUTE_SPEAKER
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
        if (fakeActive) return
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
        if (fakeActive) { endFakeCall(); return }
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
        if (fakeActive) {
            val s = _uiState.value
            _uiState.value = s.copy(state = if (s.state == Call.STATE_HOLDING) Call.STATE_ACTIVE else Call.STATE_HOLDING, isOnHold = s.state != Call.STATE_HOLDING)
            return
        }
        val call = currentCall ?: return
        if (getCallState(call) == Call.STATE_HOLDING) {
            call.unhold()
        } else {
            call.hold()
        }
    }

    fun toggleMute() {
        if (fakeActive) { _uiState.value = _uiState.value.copy(isMuted = !_uiState.value.isMuted); return }
        val service = inCallService ?: return
        service.setMuted(!_uiState.value.isMuted)
    }

    @Suppress("DEPRECATION")
    fun toggleSpeaker() {
        if (fakeActive) { _uiState.value = _uiState.value.copy(isSpeaker = !_uiState.value.isSpeaker); return }
        val service = inCallService ?: return
        val newRoute = if (_uiState.value.isSpeaker) {
            CallAudioState.ROUTE_EARPIECE
        } else {
            CallAudioState.ROUTE_SPEAKER
        }
        service.setAudioRoute(newRoute)
    }

    fun playDtmf(digit: Char) {
        currentCall?.playDtmfTone(digit)
        currentCall?.stopDtmfTone()
    }
}
