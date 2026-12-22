package com.shiptonghop.app;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.graphics.PixelFormat;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;

public class ScreenReaderService extends AccessibilityService {
    static ScreenReaderService instance;
    private boolean armed = false;
    private final LinkedHashSet<String> lines = new LinkedHashSet<>();
    private View overlay;
    private TextView counter;
    private long lastScan = 0;

    @Override
    protected void onServiceConnected() {
        instance = this;
    }

    @Override
    public boolean onUnbind(Intent intent) {
        instance = null;
        removeOverlay();
        return super.onUnbind(intent);
    }

    @Override
    public void onInterrupt() {}

    void arm() {
        lines.clear();
        flat.clear();
        armed = true;
        showOverlay();
        Toast.makeText(this, "Mở danh sách đơn và cuộn từ từ, xong bấm nút Xong", Toast.LENGTH_LONG).show();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        try {
            handleEvent(event);
        } catch (Throwable ignored) {
        }
    }

    private final LinkedHashSet<String> flat = new LinkedHashSet<>();

    private void handleEvent(AccessibilityEvent event) {
        if (!armed) return;
        CharSequence pkg = event.getPackageName();
        if (pkg == null) return;
        String p = pkg.toString();
        if (p.equals(getPackageName()) || p.equals("com.android.systemui")
                || p.toLowerCase().contains("launcher") || p.toLowerCase().contains("home")) return;
        long now = System.currentTimeMillis();
        if (now - lastScan < 250) return;
        lastScan = now;
        List<AccessibilityNodeInfo> roots = new ArrayList<>();
        try {
            for (android.view.accessibility.AccessibilityWindowInfo w : getWindows()) {
                if (w.getType() == android.view.accessibility.AccessibilityWindowInfo.TYPE_APPLICATION) {
                    AccessibilityNodeInfo r = w.getRoot();
                    if (r != null) roots.add(r);
                }
            }
        } catch (Throwable ignored) {
        }
        if (roots.isEmpty()) {
            AccessibilityNodeInfo r = getRootInActiveWindow();
            if (r != null) roots.add(r);
        }
        for (AccessibilityNodeInfo root : roots) {
            try {
                CharSequence rp = root.getPackageName();
                if (rp == null) continue;
                String q = rp.toString();
                if (q.equals(getPackageName()) || q.equals("com.android.systemui")
                        || q.toLowerCase().contains("launcher")) continue;
                scan(root, 0);
            } catch (Throwable ignored) {
            }
        }
        if (counter != null) counter.setText("Xong (" + (lines.isEmpty() ? flat.size() : lines.size()) + ")");
    }

    private boolean scan(AccessibilityNodeInfo node, int depth) {
        if (node == null || depth > 40 || lines.size() > 3000) return false;
        int n = node.getChildCount();
        boolean found = false;
        for (int i = 0; i < n; i++) {
            AccessibilityNodeInfo c = node.getChild(i);
            if (c != null && scan(c, depth + 1)) found = true;
        }
        if (found) return true;
        if (n >= 1 && depth > 0 && !node.isScrollable()) {
            List<String> texts = new ArrayList<>();
            collect(node, texts, 0);
            if (texts.size() >= 3 && texts.size() <= 25 && looksLikeCard(texts)) {
                lines.add(String.join(" ¦ ", texts));
                return true;
            }
        }
        String lt = textOf(node);
        if (n == 0 && lt != null) {
            String t = lt;
            if (t.length() >= 2 && !t.matches(".*V\\d+\\.\\d+\\.\\d+.*") && flat.size() < 3000) flat.add(t);
        }
        return false;
    }

    private boolean looksLikeCard(List<String> texts) {
        for (String t : texts) {
            String d = t.replaceAll("[^0-9]", "");
            if (d.length() >= 9 && d.length() <= 14) return true;
            if (t.matches(".*\\*{3,}\\d{3,4}.*")) return true;
            if (t.matches("(?i).*(SPXVN|JT|GHN|VTP|NJV)[A-Z0-9]{4,}.*")) return true;
        }
        return false;
    }

    private static String textOf(AccessibilityNodeInfo node) {
        CharSequence t = node.getText();
        if (t == null || t.toString().trim().isEmpty()) t = node.getContentDescription();
        if (t == null) return null;
        String s = t.toString().trim();
        return s.isEmpty() ? null : s;
    }

    private void collect(AccessibilityNodeInfo node, List<String> out, int depth) {
        if (node == null || depth > 12 || out.size() > 30) return;
        String s = textOf(node);
        if (s != null && s.length() >= 1) out.add(s);
        for (int i = 0; i < node.getChildCount(); i++) {
            collect(node.getChild(i), out, depth + 1);
        }
    }

    private void showOverlay() {
        removeOverlay();
        WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.HORIZONTAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#E8381C"));
        bg.setCornerRadius(80);
        box.setBackground(bg);
        box.setPadding(36, 18, 36, 18);
        counter = new TextView(this);
        counter.setText("Xong (0)");
        counter.setTextColor(Color.WHITE);
        counter.setTextSize(16);
        counter.setOnClickListener(v -> finish(true));
        TextView cancel = new TextView(this);
        cancel.setText("   ✕");
        cancel.setTextColor(Color.WHITE);
        cancel.setTextSize(16);
        cancel.setOnClickListener(v -> finish(false));
        box.addView(counter);
        box.addView(cancel);
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        lp.y = 180;
        overlay = box;
        wm.addView(box, lp);
    }

    private void removeOverlay() {
        if (overlay != null) {
            try {
                ((WindowManager) getSystemService(WINDOW_SERVICE)).removeView(overlay);
            } catch (Throwable ignored) {
            }
            overlay = null;
        }
    }

    private void finish(boolean send) {
        armed = false;
        removeOverlay();
        if (send && lines.isEmpty() && !flat.isEmpty()) lines.addAll(flat);
        if (send && !lines.isEmpty()) {
            ShipBridgePlugin.pushPending(String.join("\n", lines), "screen");
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP
                    | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            startActivity(i);
        } else if (send) {
            Toast.makeText(this, "Chưa đọc được chữ nào trên màn hình", Toast.LENGTH_LONG).show();
        }
        lines.clear();
        flat.clear();
    }
}
