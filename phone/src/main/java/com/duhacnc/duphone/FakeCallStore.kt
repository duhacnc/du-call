package com.duhacnc.duphone

import android.content.Context
import android.provider.CallLog
import org.json.JSONArray
import org.json.JSONObject

/** Lịch sử cuộc gọi ảo, chỉ lưu riêng trong Du Phone, không ghi vào nhật ký cuộc gọi của máy. */
object FakeCallStore {
    private const val PREFS = "du_phone_fake_calls"
    private const val KEY = "list"
    private const val MAX = 300

    fun add(context: Context, number: String, date: Long, durationSec: Long) {
        val sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val arr = try { JSONArray(sp.getString(KEY, "[]")) } catch (_: Exception) { JSONArray() }
        val out = JSONArray()
        out.put(JSONObject().put("n", number).put("d", date).put("s", durationSec))
        for (i in 0 until minOf(arr.length(), MAX - 1)) out.put(arr.get(i))
        sp.edit().putString(KEY, out.toString()).apply()
    }

    fun load(context: Context, contacts: List<ContactItem>): List<CallLogItem> {
        val sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val arr = try { JSONArray(sp.getString(KEY, "[]")) } catch (_: Exception) { return emptyList() }
        val byNumber = HashMap<String, String>()
        for (c in contacts) byNumber.putIfAbsent(canonicalPhone(c.number), c.name)
        val list = ArrayList<CallLogItem>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            val number = o.getString("n")
            val date = o.getLong("d")
            list.add(
                CallLogItem(
                    id = -date, // âm để không trùng id nhật ký hệ thống
                    number = number,
                    displayName = byNumber[canonicalPhone(number)],
                    simSlot = null,
                    type = CallLog.Calls.OUTGOING_TYPE,
                    date = date,
                    duration = o.getLong("s")
                )
            )
        }
        return list
    }
}
