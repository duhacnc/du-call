package com.apkforge.nhanban;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.LauncherActivityInfo;
import android.content.pm.LauncherApps;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.os.UserHandle;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class MainActivity extends Activity {
    private WebView web;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        boolean inProfile = getSystemService(DevicePolicyManager.class).isProfileOwnerApp(getPackageName());
        if (inProfile) {
            AdminReceiver.setUpProfile(this);
        } else {
            // Ở máy chính, tắt bộ nhận lệnh để lệnh được chuyển sang hồ sơ công việc
            getPackageManager().setComponentEnabledSetting(new ComponentName(this, CommandActivity.class),
                    PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        }
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Android");
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFFEEF1F4);
        root.addView(web);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets b = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != 1) return;
        if (result == RESULT_OK) {
            log("setup", "Hồ sơ bản sao");
        } else {
            toast("Chưa tạo được hồ sơ (bị hủy hoặc máy không cho phép).");
        }
        web.evaluateJavascript("window.refresh && refresh()", null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.evaluateJavascript("window.refresh && refresh()", null);
    }

    private UserHandle profile() {
        for (UserHandle u : getSystemService(LauncherApps.class).getProfiles()) {
            if (!u.equals(Process.myUserHandle())) return u;
        }
        return null;
    }

    private static String icon(Drawable d) {
        Bitmap b = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888);
        d.setBounds(0, 0, 96, 96);
        d.draw(new Canvas(b));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.PNG, 100, out);
        return "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
    }

    private SharedPreferences prefs() { return getSharedPreferences("log", MODE_PRIVATE); }

    private synchronized void log(String action, String name) {
        try {
            JSONArray old = new JSONArray(prefs().getString("items", "[]"));
            JSONArray items = new JSONArray();
            items.put(new JSONObject().put("t", System.currentTimeMillis()).put("a", action).put("n", name));
            for (int i = 0; i < Math.min(old.length(), 499); i++) items.put(old.get(i));
            prefs().edit().putString("items", items.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private void send(String command, Intent extras, String failure) {
        try {
            Intent i = new Intent("com.apkforge.nhanban." + command).addCategory(Intent.CATEGORY_DEFAULT);
            if (extras != null) i.putExtras(extras);
            startActivity(i);
        } catch (Exception e) {
            toast(failure);
        }
    }

    private void toast(String s) {
        runOnUiThread(() -> {
            Toast.makeText(this, s, Toast.LENGTH_LONG).show();
            web.evaluateJavascript("window.notify && notify(" + JSONObject.quote(s) + ")", null);
        });
    }

    private String label(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (Exception e) {
            return pkg;
        }
    }

    class Bridge {
        private static final String FAIL = "Chưa gửi được lệnh. Hãy bật hồ sơ công việc (Bản sao) rồi thử lại.";

        @JavascriptInterface
        public String state() {
            try {
                DevicePolicyManager dpm = getSystemService(DevicePolicyManager.class);
                LauncherApps launcher = getSystemService(LauncherApps.class);
                UserHandle other = profile();
                boolean inProfile = dpm.isProfileOwnerApp(getPackageName());
                JSONArray apps = new JSONArray();
                Set<String> seen = new HashSet<>();
                List<LauncherActivityInfo> list = new ArrayList<>(launcher.getActivityList(null, Process.myUserHandle()));
                if (other != null && !inProfile) list.addAll(launcher.getActivityList(null, other));
                for (LauncherActivityInfo info : list) {
                    ApplicationInfo app = info.getApplicationInfo();
                    String pkg = app.packageName;
                    if (pkg.equals(getPackageName()) || !seen.add(pkg)) continue;
                    apps.put(new JSONObject().put("pkg", pkg).put("name", info.getLabel().toString())
                            .put("icon", icon(info.getIcon(0)))
                            .put("cloned", other != null && !inProfile && !launcher.getActivityList(pkg, other).isEmpty()));
                }
                return new JSONObject()
                        .put("inProfile", inProfile)
                        .put("hasProfile", other != null)
                        .put("canCreate", dpm.isProvisioningAllowed(DevicePolicyManager.ACTION_PROVISION_MANAGED_PROFILE))
                        .put("apps", apps)
                        .put("history", new JSONArray(prefs().getString("items", "[]")))
                        .toString();
            } catch (Exception e) {
                return "{\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}";
            }
        }

        @JavascriptInterface
        public void setup() {
            runOnUiThread(() -> {
                try {
                    startActivityForResult(new Intent(DevicePolicyManager.ACTION_PROVISION_MANAGED_PROFILE).putExtra(
                            DevicePolicyManager.EXTRA_PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME,
                            AdminReceiver.admin(MainActivity.this)), 1);
                } catch (Exception e) {
                    toast("Máy này không cho tạo hồ sơ công việc: " + e.getClass().getSimpleName());
                }
            });
        }

        @JavascriptInterface
        public void cloneApp(String pkg) {
            runOnUiThread(() -> {
                try {
                    ApplicationInfo app = getPackageManager().getApplicationInfo(pkg, 0);
                    List<String> apks = new ArrayList<>();
                    apks.add(app.sourceDir);
                    if (app.splitSourceDirs != null) java.util.Collections.addAll(apks, app.splitSourceDirs);
                    send("CLONE", new Intent().putExtra("pkg", pkg).putExtra("apks", apks.toArray(new String[0]))
                            .putExtra("system", (app.flags & ApplicationInfo.FLAG_SYSTEM) != 0), FAIL);
                    log("clone", label(pkg));
                } catch (Exception e) {
                    toast("Không đọc được app này.");
                }
            });
        }

        @JavascriptInterface
        public void openClone(String pkg) {
            runOnUiThread(() -> {
                try {
                    LauncherApps launcher = getSystemService(LauncherApps.class);
                    UserHandle other = profile();
                    LauncherActivityInfo info = launcher.getActivityList(pkg, other).get(0);
                    launcher.startMainActivity(info.getComponentName(), other, null, null);
                    log("open", info.getLabel().toString());
                } catch (Exception e) {
                    toast("Không mở được. Hãy bật hồ sơ công việc (Bản sao) rồi thử lại.");
                }
            });
        }

        @JavascriptInterface
        public void removeClone(String pkg) {
            runOnUiThread(() -> {
                send("REMOVE", new Intent().putExtra("pkg", pkg), FAIL);
                log("remove", label(pkg));
            });
        }

        @JavascriptInterface
        public void playStore() {
            runOnUiThread(() -> {
                send("PLAY", null, FAIL);
                log("play", "CH Play bản sao");
            });
        }

        @JavascriptInterface
        public void wipe() {
            runOnUiThread(() -> {
                send("WIPE", null, FAIL);
                log("wipe", "Tất cả bản sao");
            });
        }

        @JavascriptInterface
        public void clearHistory() { prefs().edit().remove("items").apply(); }
    }
}
