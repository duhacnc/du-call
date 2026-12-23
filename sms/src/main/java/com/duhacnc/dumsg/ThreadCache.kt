package com.duhacnc.dumsg

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Lưu danh sách cuộc trò chuyện ra file để mở app là hiện ngay, rồi mới làm mới nền. */
object ThreadCache {
    private fun file(context: Context) = File(context.filesDir, "threads_cache.json")

    fun load(context: Context): List<ThreadItem> = try {
        val f = file(context)
        if (!f.exists()) emptyList()
        else {
            val arr = JSONArray(f.readText())
            List(arr.length()) { i ->
                val o = arr.getJSONObject(i)
                ThreadItem(
                    threadId = o.getLong("t"),
                    address = o.getString("a"),
                    name = if (o.isNull("n")) null else o.getString("n"),
                    snippet = o.getString("s"),
                    date = o.getLong("d"),
                    unread = o.getInt("u"),
                    lastType = o.getInt("y"),
                    count = o.getInt("c")
                )
            }
        }
    } catch (_: Exception) {
        emptyList()
    }

    fun save(context: Context, list: List<ThreadItem>) {
        try {
            val arr = JSONArray()
            for (t in list.take(400)) {
                arr.put(
                    JSONObject()
                        .put("t", t.threadId)
                        .put("a", t.address)
                        .put("n", t.name ?: JSONObject.NULL)
                        .put("s", t.snippet.take(200))
                        .put("d", t.date)
                        .put("u", t.unread)
                        .put("y", t.lastType)
                        .put("c", t.count)
                )
            }
            val tmp = File(context.filesDir, "threads_cache.tmp")
            tmp.writeText(arr.toString())
            tmp.renameTo(file(context))
        } catch (_: Exception) {
        }
    }
}
