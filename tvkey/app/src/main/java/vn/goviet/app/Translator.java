package vn.goviet.app;

import org.json.JSONObject;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.Scanner;

final class Translator {
    /** Trả về chuỗi rỗng nếu không dịch được. */
    static String translate(String text, String from, String to) {
        try {
            URL url = new URL("https://api.mymemory.translated.net/get?q=" + URLEncoder.encode(text, "UTF-8")
                    + "&langpair=" + from + "%7C" + to);
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            try (InputStream in = c.getInputStream(); Scanner s = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
                JSONObject body = new JSONObject(s.next());
                if (body.optInt("responseStatus") != 200) return "";
                return body.getJSONObject("responseData").getString("translatedText");
            } finally {
                c.disconnect();
            }
        } catch (Exception e) {
            return "";
        }
    }
}
