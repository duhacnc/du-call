package vn.goviet.app;

import android.Manifest;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.inputmethodservice.InputMethodService;
import android.os.PersistableBundle;
import android.text.InputType;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import org.json.JSONObject;

public class KeyboardService extends InputMethodService {
    private WebView web;
    private Voice voice;
    private boolean ready, secret;
    private ClipboardManager clipboard;
    private final ClipboardManager.OnPrimaryClipChangedListener watcher = this::sendClip;

    @Override
    public void onCreate() {
        super.onCreate();
        clipboard = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        clipboard.addPrimaryClipChangedListener(watcher);
    }

    @Override
    public View onCreateInputView() {
        ready = false;
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                ready = true;
                refresh();
            }
        });
        web.loadUrl("file:///android_asset/ime.html");
        voice = new Voice(this, web);
        FrameLayout frame = new FrameLayout(this);
        int height = Math.round(268 * getResources().getDisplayMetrics().density);
        frame.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height));
        return frame;
    }

    @Override
    public void onStartInputView(EditorInfo info, boolean restarting) {
        super.onStartInputView(info, restarting);
        int variation = info.inputType & InputType.TYPE_MASK_VARIATION;
        int kind = info.inputType & InputType.TYPE_MASK_CLASS;
        secret = (kind == InputType.TYPE_CLASS_TEXT && (variation == InputType.TYPE_TEXT_VARIATION_PASSWORD
                || variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                || variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD))
                || (kind == InputType.TYPE_CLASS_NUMBER && variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        refresh();
    }

    private void refresh() {
        if (!ready) return;
        web.evaluateJavascript("onStart(" + secret + ")", null);
        sendClip();
    }

    /** Lưu nội dung vừa sao chép từ bất kỳ app nào, trừ nội dung được đánh dấu nhạy cảm (mật khẩu). */
    private void sendClip() {
        if (!ready || !clipboard.hasPrimaryClip()) return;
        ClipData data = clipboard.getPrimaryClip();
        if (data == null || data.getItemCount() == 0) return;
        PersistableBundle extras = data.getDescription().getExtras();
        if (extras != null && extras.getBoolean("android.content.extra.IS_SENSITIVE")) return;
        CharSequence text = data.getItemAt(0).getText();
        if (text != null) web.evaluateJavascript("remember(" + JSONObject.quote(text.toString()) + ")", null);
    }

    @Override
    public void onFinishInputView(boolean finishing) {
        super.onFinishInputView(finishing);
        if (voice != null) voice.release();
        if (ready) web.evaluateJavascript("onSpeechEnd()", null);
    }

    @Override
    public void onDestroy() {
        clipboard.removePrimaryClipChangedListener(watcher);
        if (voice != null) voice.release();
        super.onDestroy();
    }

    private InputConnection input() {
        return getCurrentInputConnection();
    }

    private void ui(Runnable r) {
        web.post(r);
    }

    private class Bridge {
        // Các lệnh đọc/ghi chạy tuần tự trên luồng cầu nối để lần đọc sau thấy lần ghi trước
        @JavascriptInterface
        public String before() {
            InputConnection c = input();
            CharSequence s = c == null ? null : c.getTextBeforeCursor(200, 0);
            return s == null ? "" : s.toString();
        }

        @JavascriptInterface
        public String after() {
            InputConnection c = input();
            CharSequence s = c == null ? null : c.getTextAfterCursor(50, 0);
            return s == null ? "" : s.toString();
        }

        @JavascriptInterface
        public String selected() {
            InputConnection c = input();
            CharSequence s = c == null ? null : c.getSelectedText(0);
            return s == null ? "" : s.toString();
        }

        @JavascriptInterface
        public void replace(int deleteBefore, int deleteAfter, String text) {
            InputConnection c = input();
            if (c == null) return;
            c.beginBatchEdit();
            if (deleteBefore > 0 || deleteAfter > 0) c.deleteSurroundingText(deleteBefore, deleteAfter);
            c.commitText(text, 1);
            c.endBatchEdit();
        }

        @JavascriptInterface
        public void backspace() {
            sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL);
        }

        @JavascriptInterface
        public void move(int step) {
            int code = step < 0 ? KeyEvent.KEYCODE_DPAD_LEFT : KeyEvent.KEYCODE_DPAD_RIGHT;
            for (int i = 0; i < Math.abs(step); i++) sendDownUpKeyEvents(code);
        }

        @JavascriptInterface
        public void enter() {
            if (!sendDefaultEditorAction(true)) sendKeyChar('\n');
        }

        @JavascriptInterface
        public void undo() {
            InputConnection c = input();
            if (c != null) c.performContextMenuAction(android.R.id.undo);
        }

        @JavascriptInterface
        public void copy(String text) {
            ui(() -> clipboard.setPrimaryClip(ClipData.newPlainText("Du TvKey", text)));
        }

        @JavascriptInterface
        public void haptic() {
            ui(() -> web.performHapticFeedback(3));
        }

        /** Đổi chiều cao bàn phím theo cài đặt giao diện. */
        @JavascriptInterface
        public void height(int dp) {
            ui(() -> {
                ViewGroup.LayoutParams p = web.getLayoutParams();
                p.height = Math.round(dp * getResources().getDisplayMetrics().density);
                web.setLayoutParams(p);
            });
        }

        @JavascriptInterface
        public void action(String name) {
            InputConnection c = input();
            if (c == null) return;
            switch (name) {
                case "selectAll": c.performContextMenuAction(android.R.id.selectAll); break;
                case "cut": c.performContextMenuAction(android.R.id.cut); break;
                case "copy": c.performContextMenuAction(android.R.id.copy); break;
                case "paste": c.performContextMenuAction(android.R.id.paste); break;
                case "undo": c.performContextMenuAction(android.R.id.undo); break;
                case "left": sendDownUpKeyEvents(KeyEvent.KEYCODE_DPAD_LEFT); break;
                case "right": sendDownUpKeyEvents(KeyEvent.KEYCODE_DPAD_RIGHT); break;
                case "up": sendDownUpKeyEvents(KeyEvent.KEYCODE_DPAD_UP); break;
                case "down": sendDownUpKeyEvents(KeyEvent.KEYCODE_DPAD_DOWN); break;
                case "home": sendDownUpKeyEvents(KeyEvent.KEYCODE_MOVE_HOME); break;
                case "end": sendDownUpKeyEvents(KeyEvent.KEYCODE_MOVE_END); break;
            }
        }

        /** Gửi đoạn cần dịch tới dịch vụ MyMemory. Chỉ chạy khi người dùng bấm nút dịch. */
        @JavascriptInterface
        public void translate(String text, String from, String to) {
            if (secret) return;
            new Thread(() -> {
                String result = Translator.translate(text, from, to);
                ui(() -> web.evaluateJavascript("onTranslated(" + JSONObject.quote(result) + ")", null));
            }).start();
        }

        @JavascriptInterface
        public void openApp() {
            startActivity(new Intent(KeyboardService.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }

        @JavascriptInterface
        public void picker() {
            ui(() -> ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showInputMethodPicker());
        }

        @JavascriptInterface
        public void startListening(String lang) {
            ui(() -> {
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    voice.start(lang);
                } else {
                    web.evaluateJavascript("onSpeechEnd()", null);
                    startActivity(new Intent(KeyboardService.this, MainActivity.class)
                            .putExtra("mic", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                }
            });
        }

        @JavascriptInterface
        public void stopListening() {
            ui(() -> voice.stop());
        }
    }
}
