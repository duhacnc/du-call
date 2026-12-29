package com.shiptonghop.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShipContactsPlugin.class);
        registerPlugin(BubblePlugin.class);
        super.onCreate(savedInstanceState);
        askBackgroundOnce();
    }

    @android.annotation.SuppressLint("BatteryLife")
    private void askBackgroundOnce() {
        try {
            android.content.SharedPreferences p = getSharedPreferences("background", Context.MODE_PRIVATE);
            if (p.getBoolean("asked", false)) return;
            p.edit().putBoolean("asked", true).apply();
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (!pm.isIgnoringBatteryOptimizations(getPackageName())) {
                startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                        Uri.parse("package:" + getPackageName())));
            }
        } catch (Throwable ignored) {
        }
    }
}
