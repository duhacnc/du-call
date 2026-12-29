package com.sonoishipper.app;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

@CapacitorPlugin(
        name = "NativeSpeech",
        permissions = { @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }) })
public class NativeSpeechPlugin extends Plugin {
    private SpeechRecognizer recognizer;
    private int current = -1;
    private String lastText = "";

    @Override
    public void load() {
        // Xin quyền micro ngay khi mở app để lần giữ đầu tiên không bị ngắt
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            getActivity().runOnUiThread(() -> getActivity().requestPermissions(
                    new String[] { Manifest.permission.RECORD_AUDIO }, 1001));
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            requestPermissionForAlias("mic", call, "micResult");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void micResult(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) {
            begin(call);
        } else {
            call.reject("not-allowed");
        }
    }

    private void begin(PluginCall call) {
        final int id = call.getInt("id", 0);
        final String lang = call.getString("lang", "vi-VN");
        getActivity().runOnUiThread(() -> {
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                call.reject("unavailable");
                return;
            }
            release();
            current = id;
            lastText = "";
            recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new Listener(id));
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            recognizer.startListening(intent);
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        final int id = call.getInt("id", 0);
        getActivity().runOnUiThread(() -> {
            if (id == current && recognizer != null) recognizer.stopListening();
            call.resolve();
        });
    }

    @PluginMethod
    public void abort(PluginCall call) {
        final int id = call.getInt("id", 0);
        getActivity().runOnUiThread(() -> {
            if (id == current) release();
            call.resolve();
        });
    }

    private void release() {
        current = -1;
        if (recognizer != null) {
            recognizer.destroy();
            recognizer = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        release();
    }

    private void emit(int id, String type, String key, Object value) {
        JSObject data = new JSObject();
        data.put("id", id);
        data.put("type", type);
        if (key != null) data.put(key, value);
        if ("result".equals(type)) data.put("transcript", lastText);
        notifyListeners("speech", data);
    }

    private class Listener implements RecognitionListener {
        private final int id;

        Listener(int id) {
            this.id = id;
        }

        private void text(Bundle bundle, boolean isFinal) {
            ArrayList<String> list = bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (list != null && !list.isEmpty() && !list.get(0).isEmpty()) lastText = list.get(0);
            if (!lastText.isEmpty()) emit(id, "result", "isFinal", isFinal);
        }

        private void finish() {
            emit(id, "end", null, null);
            release();
        }

        @Override
        public void onReadyForSpeech(Bundle params) {
            if (id == current) emit(id, "start", null, null);
        }

        @Override
        public void onPartialResults(Bundle partial) {
            if (id == current) text(partial, false);
        }

        @Override
        public void onResults(Bundle results) {
            if (id != current) return;
            text(results, true);
            finish();
        }

        @Override
        public void onError(int error) {
            if (id != current) return;
            if (!lastText.isEmpty()) {
                emit(id, "result", "isFinal", true);
            } else {
                String code = "network";
                if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
                    code = "no-speech";
                } else if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                    code = "not-allowed";
                }
                emit(id, "error", "error", code);
            }
            finish();
        }

        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float rmsdB) {}
        @Override public void onBufferReceived(byte[] buffer) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onEvent(int eventType, Bundle params) {}
    }
}
