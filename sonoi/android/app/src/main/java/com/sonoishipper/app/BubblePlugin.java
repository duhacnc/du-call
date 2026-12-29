package com.sonoishipper.app;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "Bubble")
public class BubblePlugin extends Plugin {
    private boolean enabled() {
        return BubbleService.prefs(getContext()).getBoolean("enabled", true);
    }

    private JSObject state() {
        JSObject s = new JSObject();
        s.put("on", enabled() && BubbleService.canRun(getContext()));
        return s;
    }

    private void startIfAllowed() {
        if (!enabled() || !BubbleService.canRun(getContext())) return;
        try {
            ContextCompat.startForegroundService(getContext(), new Intent(getContext(), BubbleService.class));
        } catch (RuntimeException e) {
            // app chưa ở tiền cảnh, lần mở sau sẽ bật lại
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(state());
    }

    @PluginMethod
    public void enable(PluginCall call) {
        BubbleService.prefs(getContext()).edit().putBoolean("enabled", true).apply();
        if (!Settings.canDrawOverlays(getContext())) {
            getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + getContext().getPackageName())));
        } else if (!BubbleService.canRun(getContext())) {
            getActivity().requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, 1001);
        } else {
            if (Build.VERSION.SDK_INT >= 33) {
                getActivity().requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1002);
            }
            startIfAllowed();
        }
        call.resolve(state());
    }

    @PluginMethod
    public void disable(PluginCall call) {
        BubbleService.prefs(getContext()).edit().putBoolean("enabled", false).apply();
        getContext().stopService(new Intent(getContext(), BubbleService.class));
        call.resolve(state());
    }

    @PluginMethod
    public void getPending(PluginCall call) {
        JSObject result = new JSObject();
        try {
            result.put("items", new JSONArray(BubbleService.prefs(getContext()).getString("pending", "[]")));
        } catch (JSONException e) {
            result.put("items", new JSONArray());
        }
        call.resolve(result);
    }

    /** Xóa khỏi hàng chờ những câu app đã ghi vào sổ. */
    @PluginMethod
    public void clearPending(PluginCall call) {
        long upTo = call.getData().optLong("upTo");
        try {
            JSONArray queue = new JSONArray(BubbleService.prefs(getContext()).getString("pending", "[]"));
            JSONArray rest = new JSONArray();
            for (int i = 0; i < queue.length(); i++) {
                JSONObject item = queue.getJSONObject(i);
                if (item.getLong("at") > upTo) rest.put(item);
            }
            BubbleService.prefs(getContext()).edit().putString("pending", rest.toString()).apply();
        } catch (JSONException e) {
            call.reject("bad queue");
            return;
        }
        call.resolve();
    }

    @Override
    protected void handleOnResume() {
        BubbleService.setAppVisible(true);
        startIfAllowed();
        notifyListeners("resume", state());
    }

    @Override
    protected void handleOnPause() {
        BubbleService.setAppVisible(false);
    }
}
