package com.sonoishipper.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.ArrayList;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Bong bóng mic nổi trên mọi ứng dụng. Giữ để nói, kéo để di chuyển, chạm để mở sổ. */
public class BubbleService extends Service {
    static final String PREFS = "bubble";
    static final String ACTION_OFF = "com.sonoishipper.app.BUBBLE_OFF";
    private static final String CHANNEL = "bubble";

    static BubbleService instance;
    static boolean appVisible;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WindowManager windows;
    private FrameLayout bubble;
    private TextView message;
    private WindowManager.LayoutParams bubbleParams;
    private SpeechRecognizer recognizer;
    private String lastText = "";

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean canRun(Context c) {
        return Settings.canDrawOverlays(c)
                && ContextCompat.checkSelfPermission(c, Manifest.permission.RECORD_AUDIO)
                        == PackageManager.PERMISSION_GRANTED;
    }

    static void setAppVisible(boolean visible) {
        appVisible = visible;
        if (instance != null) instance.applyVisibility();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_OFF.equals(intent.getAction())) {
            prefs(this).edit().putBoolean("enabled", false).apply();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!canRun(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                startForeground(1, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
            } else {
                startForeground(1, notification());
            }
        } catch (RuntimeException e) {
            // Android 14 không cho tự bật lại dịch vụ micro từ nền: chờ người dùng mở app
            stopSelf();
            return START_NOT_STICKY;
        }
        if (bubble == null) addBubble();
        instance = this;
        applyVisibility();
        return START_STICKY;
    }

    private Notification notification() {
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(
                    new NotificationChannel(CHANNEL, "Bong bóng ghi đơn", NotificationManager.IMPORTANCE_LOW));
        }
        PendingIntent open = PendingIntent.getActivity(this, 0, openApp(), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent off = PendingIntent.getService(this, 1,
                new Intent(this, BubbleService.class).setAction(ACTION_OFF), PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle("Bong bóng ghi đơn đang bật")
                .setContentText("Giữ bong bóng để nói, chạm để mở sổ")
                .setContentIntent(open)
                .addAction(0, "Tắt bong bóng", off)
                .setOngoing(true)
                .build();
    }

    private Intent openApp() {
        return new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private WindowManager.LayoutParams params(int w, int h, int extraFlags) {
        int type = Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, h, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | extraFlags, PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.START;
        return p;
    }

    private GradientDrawable circle(String color) {
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.OVAL);
        d.setColor(Color.parseColor(color));
        d.setStroke(dp(3), Color.WHITE);
        return d;
    }

    private void addBubble() {
        windows = (WindowManager) getSystemService(WINDOW_SERVICE);
        bubble = new FrameLayout(this);
        bubble.setBackground(circle("#EA580C"));
        bubble.setContentDescription("Bong bóng ghi đơn");
        ImageView mic = new ImageView(this);
        mic.setImageResource(android.R.drawable.ic_btn_speak_now);
        mic.setColorFilter(Color.WHITE);
        bubble.addView(mic, new FrameLayout.LayoutParams(dp(32), dp(32), Gravity.CENTER));

        bubbleParams = params(dp(64), dp(64), 0);
        bubbleParams.x = prefs(this).getInt("x", getResources().getDisplayMetrics().widthPixels - dp(72));
        bubbleParams.y = prefs(this).getInt("y", dp(240));
        bubble.setOnTouchListener(new Touch());
        windows.addView(bubble, bubbleParams);
        fadeLater();
    }

    private void applyVisibility() {
        // Trong app đã có bong bóng riêng nên ẩn bong bóng hệ thống
        if (bubble != null) bubble.setVisibility(appVisible ? View.GONE : View.VISIBLE);
        if (appVisible) hideMessage.run();
    }

    private final Runnable fade = () -> {
        if (bubble != null) bubble.setAlpha(0.55f);
    };

    private void fadeLater() {
        handler.removeCallbacks(fade);
        handler.postDelayed(fade, 3000);
    }

    private final Runnable hideMessage = () -> {
        if (message != null) {
            windows.removeView(message);
            message = null;
        }
    };

    private void show(String text, long millis) {
        handler.removeCallbacks(hideMessage);
        if (message == null) {
            message = new TextView(this);
            message.setTextColor(Color.WHITE);
            message.setTextSize(15);
            message.setPadding(dp(14), dp(10), dp(14), dp(10));
            GradientDrawable d = new GradientDrawable();
            d.setColor(Color.parseColor("#F0111827"));
            d.setCornerRadius(dp(14));
            message.setBackground(d);
            WindowManager.LayoutParams p = params(dp(300), WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE);
            p.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            p.y = dp(56);
            windows.addView(message, p);
        }
        message.setText(text);
        if (millis > 0) handler.postDelayed(hideMessage, millis);
    }

    private class Touch implements View.OnTouchListener {
        private float downX, downY;
        private int startX, startY;
        private boolean dragging, holding;
        private final Runnable hold = () -> {
            holding = true;
            startListening();
        };

        @Override
        public boolean onTouch(View v, MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    handler.removeCallbacks(fade);
                    bubble.setAlpha(1f);
                    downX = e.getRawX();
                    downY = e.getRawY();
                    startX = bubbleParams.x;
                    startY = bubbleParams.y;
                    dragging = holding = false;
                    handler.postDelayed(hold, 300);
                    return true;
                case MotionEvent.ACTION_MOVE:
                    float dx = e.getRawX() - downX;
                    float dy = e.getRawY() - downY;
                    int slop = ViewConfiguration.get(BubbleService.this).getScaledTouchSlop();
                    if (!holding && (dragging || Math.hypot(dx, dy) > slop)) {
                        dragging = true;
                        handler.removeCallbacks(hold);
                        bubbleParams.x = startX + Math.round(dx);
                        bubbleParams.y = startY + Math.round(dy);
                        windows.updateViewLayout(bubble, bubbleParams);
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    handler.removeCallbacks(hold);
                    if (holding) {
                        stopListening();
                    } else if (dragging) {
                        snap();
                    } else if (e.getActionMasked() == MotionEvent.ACTION_UP) {
                        startActivity(openApp());
                    }
                    fadeLater();
                    return true;
                default:
                    return false;
            }
        }

        private void snap() {
            int width = getResources().getDisplayMetrics().widthPixels;
            bubbleParams.x = bubbleParams.x + dp(32) < width / 2 ? dp(4) : width - dp(68);
            windows.updateViewLayout(bubble, bubbleParams);
            prefs(BubbleService.this).edit().putInt("x", bubbleParams.x).putInt("y", bubbleParams.y).apply();
        }
    }

    private void startListening() {
        release();
        lastText = "";
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            show("Máy chưa có dịch vụ nhận giọng nói. Hãy cài ứng dụng Google.", 4000);
            return;
        }
        Vibrator vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (vibrator != null && Build.VERSION.SDK_INT >= 26) {
            vibrator.vibrate(VibrationEffect.createOneShot(30, VibrationEffect.DEFAULT_AMPLITUDE));
        }
        bubble.setBackground(circle("#DC2626"));
        show("Đang nghe…", 0);
        recognizer = SpeechRecognizer.createSpeechRecognizer(this);
        recognizer.setRecognitionListener(new Listener());
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "vi-VN");
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        recognizer.startListening(intent);
    }

    private final Runnable giveUp = () -> finishListening("Không nghe được. Giữ bong bóng và nói lại.");

    private void stopListening() {
        if (recognizer == null) return;
        recognizer.stopListening();
        handler.postDelayed(giveUp, 5000);
    }

    /** Lưu câu vừa nói (nếu có) vào hàng chờ; app sẽ tách tên, số tiền và ghi vào sổ. */
    private void finishListening(String error) {
        if (recognizer == null) return;
        release();
        if (lastText.isEmpty()) {
            show(error, 3500);
            return;
        }
        try {
            JSONArray queue = new JSONArray(prefs(this).getString("pending", "[]"));
            queue.put(new JSONObject().put("text", lastText).put("at", System.currentTimeMillis()));
            prefs(this).edit().putString("pending", queue.toString()).commit();
            show("Đã ghi: " + lastText, 4000);
        } catch (JSONException e) {
            show("Không lưu được. Hãy mở app để nhập tay.", 4000);
        }
    }

    private void release() {
        handler.removeCallbacks(giveUp);
        if (recognizer != null) {
            recognizer.destroy();
            recognizer = null;
        }
        if (bubble != null) bubble.setBackground(circle("#EA580C"));
    }

    private class Listener implements RecognitionListener {
        private void read(Bundle b) {
            ArrayList<String> list = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (list != null && !list.isEmpty() && !list.get(0).isEmpty()) {
                lastText = list.get(0);
                show("Đang nghe: " + lastText, 0);
            }
        }

        @Override public void onPartialResults(Bundle partial) { read(partial); }
        @Override public void onResults(Bundle results) {
            read(results);
            finishListening("Chưa nghe thấy gì.");
        }
        @Override public void onError(int error) {
            finishListening(error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS
                    ? "Máy chưa cho dùng micro. Mở app rồi thử lại."
                    : "Không nghe được (mã " + error + "). Thử lại.");
        }
        @Override public void onReadyForSpeech(Bundle params) { show("Sẵn sàng, mời nói…", 0); }
        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float rmsdB) {}
        @Override public void onBufferReceived(byte[] buffer) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onEvent(int eventType, Bundle params) {}
    }

    @Override
    public void onDestroy() {
        release();
        handler.removeCallbacksAndMessages(null);
        hideMessage.run();
        if (bubble != null) {
            windows.removeView(bubble);
            bubble = null;
        }
        instance = null;
        super.onDestroy();
    }
}
