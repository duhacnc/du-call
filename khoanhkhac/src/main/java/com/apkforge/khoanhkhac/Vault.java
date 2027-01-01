package com.apkforge.khoanhkhac;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;

/**
 * Thư mục khoá: tệp nằm trong vùng riêng của app nên ứng dụng khác không đọc được.
 * Mỗi mục có mã âm để không trùng mã của MediaStore.
 */
class Vault {
    private final File folder, index;
    private JSONArray items = new JSONArray();
    private long next = 1;

    Vault(Context context) {
        folder = new File(context.getFilesDir(), "vault");
        folder.mkdirs();
        index = new File(folder, "index.json");
        if (!index.exists()) return;
        try {
            JSONObject saved = new JSONObject(new String(Files.readAllBytes(index.toPath()), StandardCharsets.UTF_8));
            items = saved.getJSONArray("items");
            next = saved.getLong("next");
        } catch (IOException | JSONException e) {
            // Giữ lại tệp hỏng để còn cứu được, và không dùng lại tên cũ.
            index.renameTo(new File(folder, "index.bad." + System.currentTimeMillis()));
            next = System.currentTimeMillis();
        }
    }

    private void write() throws IOException {
        File temp = new File(folder, "index.tmp");
        try (FileOutputStream out = new FileOutputStream(temp)) {
            JSONObject all = new JSONObject();
            all.put("items", items);
            all.put("next", next);
            out.write(all.toString().getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
        } catch (JSONException e) {
            throw new IOException(e);
        }
        Files.move(temp.toPath(), index.toPath(), StandardCopyOption.REPLACE_EXISTING,
                StandardCopyOption.ATOMIC_MOVE);
    }

    static long copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[65536];
        long total = 0;
        for (int n; (n = in.read(buffer)) > 0; total += n) out.write(buffer, 0, n);
        return total;
    }

    /** Chép một tệp vào vùng khoá ở trạng thái chờ, đến khi bản gốc được xoá. */
    synchronized void add(InputStream in, long expected, JSONObject info, String original)
            throws IOException, JSONException {
        long id = -(next++);
        File target = new File(folder, String.valueOf(-id));
        try (FileOutputStream out = new FileOutputStream(target)) {
            long written = copy(in, out);
            out.getFD().sync();
            if (written == 0 || (expected > 0 && written != expected)) throw new IOException("Chép thiếu");
            info.put("id", id);
            info.put("size", written);
            info.put("original", original);
            items.put(info);
            write();
        } catch (IOException | JSONException e) {
            target.delete();
            throw e;
        }
    }

    /**
     * Chốt các mục đang chờ: bản gốc còn thì bỏ bản sao (người dùng đã từ chối),
     * bản gốc mất rồi thì giữ lại. Trả về số mục đã khoá.
     */
    synchronized int settle(ContentResolver resolver) {
        int locked = 0;
        for (int i = items.length() - 1; i >= 0; i--) {
            JSONObject item = items.optJSONObject(i);
            String original = item.optString("original");
            if (original.isEmpty()) continue;
            if (exists(resolver, Uri.parse(original))) {
                file(item.optLong("id")).delete();
                items.remove(i);
            } else {
                item.remove("original");
                locked++;
            }
        }
        try {
            write();
        } catch (IOException ignored) {
            // Lần mở sau sẽ chốt lại.
        }
        return locked;
    }

    private static boolean exists(ContentResolver resolver, Uri uri) {
        try (Cursor c = resolver.query(uri, new String[]{"_id"}, null, null, null)) {
            return c != null && c.moveToFirst();
        } catch (Exception e) {
            return false; // Không chắc thì giữ bản sao, thà thừa còn hơn mất.
        }
    }

    File file(long id) {
        return new File(folder, String.valueOf(-id));
    }

    synchronized JSONObject find(long id) {
        for (int i = 0; i < items.length(); i++) {
            if (items.optJSONObject(i).optLong("id") == id) return items.optJSONObject(i);
        }
        return null;
    }

    synchronized void remove(long id) {
        for (int i = 0; i < items.length(); i++) {
            if (items.optJSONObject(i).optLong("id") != id) continue;
            items.remove(i);
            file(id).delete();
            break;
        }
        try {
            write();
        } catch (IOException ignored) {
            // Mục không còn tệp sẽ bị bỏ qua khi liệt kê.
        }
    }

    synchronized List<JSONObject> list() {
        List<JSONObject> result = new ArrayList<>();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item.has("original") || !file(item.optLong("id")).exists()) continue;
            result.add(item);
        }
        return result;
    }

    static InputStream open(File file) throws IOException {
        return new FileInputStream(file);
    }
}
