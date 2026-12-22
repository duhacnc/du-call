package com.shiptonghop.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import android.content.Intent;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ShipBridge")
public class ShipBridgePlugin extends Plugin {
    private static String pendingText = null;
    private static String pendingKind = null;
    private static ShipBridgePlugin instance = null;

    @Override
    public void load() {
        instance = this;
    }

    public static synchronized void pushPending(String text, String kind) {
        pendingText = text;
        pendingKind = kind;
        final ShipBridgePlugin p = instance;
        if (p != null) {
            JSObject o = new JSObject();
            o.put("text", text);
            o.put("kind", kind);
            p.notifyListeners("pendingText", o, true);
        }
    }

    @PluginMethod
    public synchronized void getPending(PluginCall call) {
        JSObject o = new JSObject();
        if (pendingText != null) {
            o.put("text", pendingText);
            o.put("kind", pendingKind);
            pendingText = null;
            pendingKind = null;
        }
        call.resolve(o);
    }

    @PluginMethod
    public void isReaderEnabled(PluginCall call) {
        JSObject o = new JSObject();
        o.put("enabled", isEnabled(getContext()));
        call.resolve(o);
    }

    static boolean isEnabled(Context c) {
        String s = Settings.Secure.getString(c.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        return s != null && s.contains(c.getPackageName() + "/");
    }

    @PluginMethod
    public void openAccessibilitySettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void startReading(PluginCall call) {
        if (!isEnabled(getContext()) || ScreenReaderService.instance == null) {
            call.reject("Chưa bật dịch vụ đọc màn hình");
            return;
        }
        ScreenReaderService.instance.arm();
        Intent home = new Intent(Intent.ACTION_MAIN);
        home.addCategory(Intent.CATEGORY_HOME);
        home.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(home);
        call.resolve();
    }

    @PluginMethod
    public void recognizeImage(final PluginCall call) {
        try {
            String b64 = call.getString("base64");
            byte[] d = Base64.decode(b64, Base64.DEFAULT);
            Bitmap bmp = BitmapFactory.decodeByteArray(d, 0, d.length);
            if (bmp == null) {
                call.reject("Không đọc được ảnh");
                return;
            }
            TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
                .process(InputImage.fromBitmap(bmp, 0))
                .addOnSuccessListener(t -> {
                    List<Text.Line> ls = new ArrayList<>();
                    for (Text.TextBlock b : t.getTextBlocks()) ls.addAll(b.getLines());
                    Collections.sort(ls, (x, y) -> {
                        Rect a = x.getBoundingBox();
                        Rect c = y.getBoundingBox();
                        if (a == null || c == null) return 0;
                        long ka = (a.top / 28) * 100000L + a.left;
                        long kc = (c.top / 28) * 100000L + c.left;
                        return Long.compare(ka, kc);
                    });
                    StringBuilder sb = new StringBuilder();
                    for (Text.Line l : ls) sb.append(l.getText()).append('\n');
                    JSObject o = new JSObject();
                    o.put("text", sb.toString());
                    call.resolve(o);
                })
                .addOnFailureListener(e -> call.reject("OCR lỗi: " + e.getMessage()));
        } catch (Throwable e) {
            call.reject("OCR lỗi: " + e.getMessage());
        }
    }
}
