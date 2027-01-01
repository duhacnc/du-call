package com.apkforge.khoanhkhac;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.database.Cursor;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.view.GestureDetector;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

import java.util.Locale;

/** Trình phát video, cũng dùng để mở video gửi từ ứng dụng khác. */
public class VideoActivity extends Activity {
    private static final float[] SPEEDS = {1f, 1.25f, 1.5f, 2f, 0.5f};

    private final Handler handler = new Handler(Looper.getMainLooper());
    private VideoView video;
    private MediaPlayer player;
    private LinearLayout top, bottom;
    private SeekBar seek;
    private TextView title, current, length, playButton, speedButton, loopButton, muteButton;
    private String[] list;
    private int index, position, speed;
    private boolean loop, muted, playing = true, dragging;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (player != null && !dragging) {
                int now = video.getCurrentPosition();
                current.setText(clock(now));
                seek.setProgress(now);
            }
            handler.postDelayed(this, 500);
        }
    };
    private final Runnable hide = () -> showControls(false);

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // Ứng dụng khác chỉ vào được qua bí danh OpenVideo, và chỉ được gửi content://.
        boolean external = getIntent().getComponent() == null
                || !VideoActivity.class.getName().equals(getIntent().getComponent().getClassName());
        list = external ? null : getIntent().getStringArrayExtra("list");
        if (list == null || list.length == 0) {
            if (getIntent().getData() == null
                    || (external && !"content".equals(getIntent().getData().getScheme()))) {
                finish();
                return;
            }
            list = new String[]{getIntent().getData().toString()};
        }
        index = getIntent().getIntExtra("index", 0);
        if (state != null) {
            index = state.getInt("index");
            position = state.getInt("position");
            playing = state.getBoolean("playing");
        }
        index = Math.max(0, Math.min(index, list.length - 1));
        if (list[index].startsWith("file:")) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        build();
        load();
    }

    private void build() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF000000);
        video = new VideoView(this);
        root.addView(video, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));

        // Lớp nhận chạm: chạm một lần ẩn hiện nút, chạm đúp hai bên để tua.
        View touch = new View(this);
        GestureDetector gestures = new GestureDetector(this, new GestureDetector.SimpleOnGestureListener() {
            @Override
            public boolean onDown(MotionEvent e) {
                return true;
            }

            @Override
            public boolean onSingleTapConfirmed(MotionEvent e) {
                showControls(top.getVisibility() != View.VISIBLE);
                return true;
            }

            @Override
            public boolean onDoubleTap(MotionEvent e) {
                skip(e.getX() < touch.getWidth() / 2f ? -10000 : 10000);
                return true;
            }
        });
        touch.setOnTouchListener((v, e) -> gestures.onTouchEvent(e));
        root.addView(touch, new FrameLayout.LayoutParams(-1, -1));

        top = row();
        top.addView(button("←", v -> finish()));
        title = new TextView(this);
        title.setTextColor(0xFFFFFFFF);
        title.setSingleLine();
        top.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        top.addView(button("⟳", v -> setRequestedOrientation(
                getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE
                        ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                        : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE)));
        root.addView(top, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));

        bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setBackgroundColor(0x99000000);

        LinearLayout time = row();
        current = text("0:00");
        length = text("0:00");
        seek = new SeekBar(this);
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar bar, int value, boolean fromUser) {
                if (fromUser) {
                    video.seekTo(value);
                    current.setText(clock(value));
                }
            }

            @Override
            public void onStartTrackingTouch(SeekBar bar) {
                dragging = true;
                handler.removeCallbacks(hide);
            }

            @Override
            public void onStopTrackingTouch(SeekBar bar) {
                dragging = false;
                showControls(true);
            }
        });
        time.addView(current);
        time.addView(seek, new LinearLayout.LayoutParams(0, -2, 1));
        time.addView(length);
        bottom.addView(time);

        LinearLayout main = row();
        main.setGravity(Gravity.CENTER);
        main.addView(button("⏮", v -> step(-1)));
        main.addView(button("−10s", v -> skip(-10000)));
        playButton = button("⏸", v -> toggle());
        main.addView(playButton);
        main.addView(button("+10s", v -> skip(10000)));
        main.addView(button("⏭", v -> step(1)));
        bottom.addView(main);

        LinearLayout extra = row();
        extra.setGravity(Gravity.CENTER);
        speedButton = button("1×", v -> {
            speed = (speed + 1) % SPEEDS.length;
            speedButton.setText(label(SPEEDS[speed]));
            applySpeed();
        });
        loopButton = button("⟲ Lặp", v -> {
            loop = !loop;
            loopButton.setTextColor(loop ? 0xFFFF8A65 : 0xFFFFFFFF);
            if (player != null) player.setLooping(loop);
        });
        muteButton = button("Tắt tiếng", v -> {
            muted = !muted;
            muteButton.setTextColor(muted ? 0xFFFF8A65 : 0xFFFFFFFF);
            applyVolume();
        });
        extra.addView(speedButton);
        extra.addView(loopButton);
        extra.addView(muteButton);
        bottom.addView(extra);
        root.addView(bottom, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));
        setContentView(root);

        video.setOnPreparedListener(mp -> {
            player = mp;
            mp.setLooping(loop);
            applyVolume();
            seek.setMax(video.getDuration());
            length.setText(clock(video.getDuration()));
            video.seekTo(position);
            if (playing) {
                video.start();
                applySpeed();
            }
            update();
        });
        video.setOnCompletionListener(mp -> {
            playing = false;
            update();
            showControls(true);
        });
        video.setOnErrorListener((mp, what, more) -> {
            player = null;
            Toast.makeText(this, "Không phát được video này", Toast.LENGTH_SHORT).show();
            if (list.length == 1) finish();
            return true;
        });
    }

    private void load() {
        player = null;
        Uri uri = Uri.parse(list[index]);
        title.setText(nameOf(uri));
        seek.setProgress(0);
        current.setText("0:00");
        video.setVideoURI(uri);
        showControls(true);
    }

    private String nameOf(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME},
                null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) {
            // Ứng dụng gửi video có thể không cho đọc tên.
        }
        return "Video";
    }

    private void step(int direction) {
        int next = index + direction;
        if (next < 0 || next >= list.length) {
            Toast.makeText(this, direction > 0 ? "Đây là video cuối" : "Đây là video đầu",
                    Toast.LENGTH_SHORT).show();
            return;
        }
        index = next;
        position = 0;
        playing = true;
        load();
    }

    private void toggle() {
        if (player == null) return;
        if (video.isPlaying()) {
            video.pause();
            playing = false;
        } else {
            video.start();
            playing = true;
            applySpeed();
        }
        update();
        showControls(true);
    }

    private void skip(int milliseconds) {
        if (player == null) return;
        int target = video.getCurrentPosition() + milliseconds;
        video.seekTo(Math.max(0, Math.min(target, video.getDuration())));
    }

    private void applySpeed() {
        if (player == null) return;
        try {
            // Đặt tốc độ khi đang dừng sẽ làm video tự chạy, nên chỉ đặt lúc đang phát.
            if (playing) player.setPlaybackParams(player.getPlaybackParams().setSpeed(SPEEDS[speed]));
        } catch (Exception e) {
            Toast.makeText(this, "Máy không đổi được tốc độ video này", Toast.LENGTH_SHORT).show();
        }
    }

    private void applyVolume() {
        if (player != null) player.setVolume(muted ? 0 : 1, muted ? 0 : 1);
    }

    private void update() {
        playButton.setText(playing ? "⏸" : "▶");
    }

    private void showControls(boolean show) {
        handler.removeCallbacks(hide);
        top.setVisibility(show ? View.VISIBLE : View.GONE);
        bottom.setVisibility(show ? View.VISIBLE : View.GONE);
        if (show && playing) handler.postDelayed(hide, 4000);
    }

    private LinearLayout row() {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(8), dp(4), dp(8), dp(4));
        row.setBackgroundColor(0x66000000);
        return row;
    }

    private TextView text(String value) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextColor(0xFFFFFFFF);
        view.setPadding(dp(4), 0, dp(4), 0);
        return view;
    }

    private TextView button(String value, View.OnClickListener action) {
        TextView view = text(value);
        view.setTextSize(18);
        view.setGravity(Gravity.CENTER);
        view.setMinWidth(dp(52));
        view.setMinHeight(dp(48));
        view.setPadding(dp(10), 0, dp(10), 0);
        view.setOnClickListener(action);
        return view;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private static String label(float value) {
        return (value == Math.round(value) ? String.valueOf(Math.round(value)) : String.valueOf(value)) + "×";
    }

    private static String clock(int milliseconds) {
        int s = Math.max(0, milliseconds / 1000);
        return s >= 3600 ? String.format(Locale.US, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60)
                : String.format(Locale.US, "%d:%02d", s / 60, s % 60);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (video == null) return;
        handler.post(tick);
        if (player != null) {
            video.seekTo(position);
            if (playing) {
                video.start();
                applySpeed();
            }
        }
    }

    @Override
    protected void onPause() {
        handler.removeCallbacks(tick);
        if (video != null && player != null) {
            position = video.getCurrentPosition();
            video.pause();
        }
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putInt("index", index);
        state.putInt("position", position);
        state.putBoolean("playing", playing);
    }
}
