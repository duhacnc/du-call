package com.apkforge.nhanban;

import android.app.Activity;
import android.app.PendingIntent;
import android.app.admin.DevicePolicyManager;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.widget.Toast;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** Chỉ hoạt động trong hồ sơ công việc: cài, gỡ bản sao theo lệnh từ máy chính. */
public class CommandActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        DevicePolicyManager dpm = getSystemService(DevicePolicyManager.class);
        if (!dpm.isProfileOwnerApp(getPackageName()) || getIntent().getAction() == null) {
            finish();
            return;
        }
        String pkg = getIntent().getStringExtra("pkg");
        try {
            switch (getIntent().getAction()) {
                case "com.apkforge.nhanban.CLONE":
                    if (getIntent().getBooleanExtra("system", false)) {
                        // App có sẵn của máy: bật trong hồ sơ, không cần cài lại
                        dpm.setApplicationHidden(AdminReceiver.admin(this), pkg, false);
                        dpm.enableSystemApp(AdminReceiver.admin(this), pkg);
                        Toast.makeText(this, "Đã tạo bản sao", Toast.LENGTH_LONG).show();
                    } else {
                        install(pkg, getIntent().getStringArrayExtra("apks"));
                    }
                    break;
                case "com.apkforge.nhanban.REMOVE":
                    if ((getPackageManager().getApplicationInfo(pkg, 0).flags
                            & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0) {
                        // App hệ thống không gỡ được, chỉ ẩn khỏi hồ sơ
                        dpm.setApplicationHidden(AdminReceiver.admin(this), pkg, true);
                    } else {
                        startActivity(new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + pkg)));
                    }
                    break;
                case "com.apkforge.nhanban.PLAY":
                    dpm.enableSystemApp(AdminReceiver.admin(this), "com.android.vending");
                    Intent play = getPackageManager().getLaunchIntentForPackage("com.android.vending");
                    if (play != null) startActivity(play);
                    break;
                case "com.apkforge.nhanban.WIPE":
                    confirmWipe(dpm);
                    return;
                default:
            }
        } catch (Exception e) {
            Toast.makeText(this, "Không thực hiện được: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
        finish();
    }

    private void confirmWipe(DevicePolicyManager dpm) {
        new android.app.AlertDialog.Builder(this, android.R.style.Theme_Material_Light_Dialog_Alert)
                .setTitle("Xóa tất cả bản sao?")
                .setMessage("Mọi tài khoản và dữ liệu trong các bản sao sẽ mất.")
                .setPositiveButton("Xóa", (d, w) -> dpm.wipeData(0))
                .setNegativeButton("Hủy", (d, w) -> finish())
                .setOnCancelListener(d -> finish())
                .show();
    }

    private void install(String pkg, String[] apks) throws Exception {
        if (pkg == null || apks == null || apks.length == 0) return;
        for (String path : apks) {
            // Chỉ nhận APK của app đã cài trên máy
            if (!new File(path).getCanonicalPath().startsWith("/data/app/")) {
                throw new SecurityException("App này không nhân bản được, hãy cài từ CH Play");
            }
        }
        PackageInstaller installer = getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(pkg);
        int id = installer.createSession(params);
        Toast.makeText(this, "Đang chuẩn bị bản sao...", Toast.LENGTH_LONG).show();
        PendingIntent result = PendingIntent.getBroadcast(this, id,
                new Intent(this, InstallReceiver.class),
                PendingIntent.FLAG_UPDATE_CURRENT
                        | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
        android.content.Context app = getApplicationContext();
        new Thread(() -> {
            try (PackageInstaller.Session session = installer.openSession(id)) {
                byte[] buffer = new byte[1 << 16];
                for (int i = 0; i < apks.length; i++) {
                    File file = new File(apks[i]);
                    try (InputStream in = new FileInputStream(file);
                         OutputStream out = session.openWrite("apk" + i, 0, file.length())) {
                        for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
                        session.fsync(out);
                    }
                }
                session.commit(result.getIntentSender());
            } catch (Exception e) {
                new android.os.Handler(app.getMainLooper()).post(() ->
                        Toast.makeText(app, "Nhân bản thất bại: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }
}
