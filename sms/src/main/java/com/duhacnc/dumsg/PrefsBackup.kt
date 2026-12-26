package com.duhacnc.dumsg

import android.content.Context
import org.json.JSONObject

/** Sao lưu / khôi phục dữ liệu riêng của app (ghi chú, yêu thích, nhóm, nhãn, chặn, cài đặt). */
object PrefsBackup {
    private val FILES = listOf("du_msg_extras", "du_msg_templates")

    fun export(c: Context): String {
        val root = JSONObject()
        for (f in FILES) {
            val o = JSONObject()
            for ((k, v) in c.getSharedPreferences(f, Context.MODE_PRIVATE).all) {
                val e = JSONObject()
                when (v) {
                    is Boolean -> e.put("t", "b").put("v", v)
                    is Int -> e.put("t", "i").put("v", v)
                    is Long -> e.put("t", "l").put("v", v)
                    is Set<*> -> e.put("t", "s").put("v", org.json.JSONArray(v.map { it.toString() }))
                    else -> e.put("t", "t").put("v", v.toString())
                }
                o.put(k, e)
            }
            root.put(f, o)
        }
        return root.toString()
    }

    fun import(c: Context, json: String): Boolean = try {
        val root = JSONObject(json)
        for (f in FILES) {
            val o = root.optJSONObject(f) ?: continue
            val ed = c.getSharedPreferences(f, Context.MODE_PRIVATE).edit().clear()
            for (k in o.keys()) {
                val e = o.getJSONObject(k)
                when (e.getString("t")) {
                    "b" -> ed.putBoolean(k, e.getBoolean("v"))
                    "i" -> ed.putInt(k, e.getInt("v"))
                    "l" -> ed.putLong(k, e.getLong("v"))
                    "s" -> { val a = e.getJSONArray("v"); ed.putStringSet(k, (0 until a.length()).map { a.getString(it) }.toSet()) }
                    else -> ed.putString(k, e.getString("v"))
                }
            }
            ed.apply()
        }
        MsgExtras.rescheduleAll(c)
        MsgExtras.rev++
        true
    } catch (_: Exception) {
        false
    }
}
