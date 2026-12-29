package vn.goviet.app;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.WebView;
import org.json.JSONObject;
import java.util.ArrayList;

/** Nhận giọng như Sổ Nổi: SpeechRecognizer của Android, không mở bảng nói của hệ thống. */
final class Voice {
    private final Context context;
    private final WebView web;
    private SpeechRecognizer recognizer;
    private String lang = "vi-VN";
    private String heard = "";
    private boolean wanted;
    private int silent;
    private final Runnable next = this::begin;
    private final Runnable giveUp = () -> finish(null);

    Voice(Context context, WebView web) {
        this.context = context;
        this.web = web;
    }

    private void js(String fn, String arg) {
        web.evaluateJavascript(fn + "(" + (arg == null ? "" : JSONObject.quote(arg)) + ")", null);
    }

    void start(String language) {
        release();
        lang = language;
        wanted = true;
        silent = 0;
        web.performHapticFeedback(0);
        begin();
    }

    /** Thả mic: chờ kết quả cuối, quá 5 giây thì lấy phần đã nghe được. */
    void stop() {
        wanted = false;
        web.removeCallbacks(next);
        if (recognizer == null) return;
        recognizer.stopListening();
        web.postDelayed(giveUp, 5000);
    }

    void release() {
        wanted = false;
        web.removeCallbacks(next);
        web.removeCallbacks(giveUp);
        heard = "";
        if (recognizer != null) {
            recognizer.destroy();
            recognizer = null;
        }
    }

    private void begin() {
        if (!wanted) return;
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            finish("Máy chưa có dịch vụ nhận giọng nói. Hãy cài ứng dụng Google.");
            return;
        }
        if (recognizer != null) recognizer.destroy();
        heard = "";
        recognizer = SpeechRecognizer.createSpeechRecognizer(context);
        recognizer.setRecognitionListener(new Listener());
        recognizer.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true));
    }

    private void deliver() {
        if (!heard.isEmpty()) js("onSpeechFinal", heard);
        heard = "";
    }

    private void finish(String message) {
        deliver();
        release();
        js("onSpeechEnd", message);
    }

    private void read(Bundle b) {
        ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (r != null && !r.isEmpty() && !r.get(0).isEmpty()) heard = r.get(0);
    }

    private class Listener implements RecognitionListener {
        @Override public void onPartialResults(Bundle b) {
            read(b);
            if (!heard.isEmpty()) js("onSpeechPartial", heard);
        }
        @Override public void onResults(Bundle b) {
            read(b);
            silent = 0;
            if (!wanted) { finish(null); return; }
            deliver();
            web.postDelayed(next, 150);
        }
        @Override public void onError(int code) {
            boolean quiet = code == SpeechRecognizer.ERROR_NO_MATCH || code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
            if (!heard.isEmpty() || !wanted) finish(null);
            else if (quiet && ++silent < 3) web.postDelayed(next, 150);
            else finish(quiet ? null : "Không nghe được (mã " + code + "). Thử lại.");
        }
        @Override public void onReadyForSpeech(Bundle b) {}
        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float v) {}
        @Override public void onBufferReceived(byte[] b) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onEvent(int type, Bundle b) {}
    }
}
