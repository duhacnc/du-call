package com.apkforge.nhanban;

import android.app.admin.DeviceAdminReceiver;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.UserManager;

public class AdminReceiver extends DeviceAdminReceiver {
    static final String[] COMMANDS = {
            "com.apkforge.nhanban.CLONE", "com.apkforge.nhanban.REMOVE",
            "com.apkforge.nhanban.PLAY", "com.apkforge.nhanban.WIPE"};

    static ComponentName admin(Context c) { return new ComponentName(c, AdminReceiver.class); }

    /** Chạy trong hồ sơ công việc: bật hồ sơ và cho app ở máy chính gửi lệnh sang. */
    static void setUpProfile(Context c) {
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        if (!dpm.isProfileOwnerApp(c.getPackageName())) return;
        ComponentName a = admin(c);
        dpm.setProfileName(a, "Bản sao");
        dpm.setProfileEnabled(a);
        dpm.clearUserRestriction(a, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES);
        dpm.clearCrossProfileIntentFilters(a);
        for (String action : COMMANDS) {
            IntentFilter f = new IntentFilter(action);
            f.addCategory(Intent.CATEGORY_DEFAULT);
            dpm.addCrossProfileIntentFilter(a, f, DevicePolicyManager.FLAG_MANAGED_CAN_ACCESS_PARENT
                    | DevicePolicyManager.FLAG_PARENT_CAN_ACCESS_MANAGED);
        }
    }

    @Override
    public void onProfileProvisioningComplete(Context c, Intent intent) { setUpProfile(c); }
}
