package com.shiptonghop.app;

import android.content.Context;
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
}
