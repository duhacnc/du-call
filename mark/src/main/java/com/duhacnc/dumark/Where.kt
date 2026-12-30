package com.duhacnc.dumark

import android.annotation.SuppressLint
import android.content.Context
import android.location.Geocoder
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

/** Theo dõi vị trí (GPS + mạng) và tra địa chỉ. Không cần Google Play Services. */
class Where(private val ctx: Context) {
    private val lm = ctx.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private val _loc = MutableStateFlow<Location?>(null)
    val loc: StateFlow<Location?> = _loc

    private val listener = object : LocationListener {
        override fun onLocationChanged(l: Location) {
            val cur = _loc.value
            // chọn vị trí tốt hơn: mới hơn nhiều, hoặc chính xác hơn
            if (cur == null || l.time - cur.time > 15_000 || l.accuracy <= cur.accuracy + 5) _loc.value = l
        }
        @Deprecated("Deprecated in Java") override fun onStatusChanged(p: String?, s: Int, e: Bundle?) {}
        override fun onProviderEnabled(p: String) {}
        override fun onProviderDisabled(p: String) {}
    }

    @SuppressLint("MissingPermission")
    fun start() {
        for (prov in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)) {
            try {
                if (lm.isProviderEnabled(prov)) {
                    lm.getLastKnownLocation(prov)?.let { if (_loc.value == null) _loc.value = it }
                    lm.requestLocationUpdates(prov, 2000L, 0f, listener, ctx.mainLooper)
                }
            } catch (_: Exception) { }
        }
    }

    fun stop() { try { lm.removeUpdates(listener) } catch (_: Exception) { } }

    fun gpsOn(): Boolean = try {
        lm.isProviderEnabled(LocationManager.GPS_PROVIDER) || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
    } catch (_: Exception) { false }

    private var cacheAt: Location? = null
    private var cacheText: String? = null

    /** Địa chỉ gần nhất; dùng lại kết quả cũ nếu di chuyển dưới 40 m. */
    suspend fun address(l: Location): String? {
        val c = cacheAt
        if (c != null && cacheText != null && c.distanceTo(l) < 40f) return cacheText
        val text = withContext(Dispatchers.IO) { fromGeocoder(l) ?: fromOsm(l) }
        if (text != null) { cacheAt = l; cacheText = text }
        return text
    }

    @Suppress("DEPRECATION")
    private fun fromGeocoder(l: Location): String? = try {
        if (!Geocoder.isPresent()) null
        else Geocoder(ctx, Locale("vi", "VN")).getFromLocation(l.latitude, l.longitude, 1)
            ?.firstOrNull()?.getAddressLine(0)?.takeIf { it.isNotBlank() }
    } catch (_: Exception) { null }

    // Dự phòng: OpenStreetMap Nominatim (cần mạng, giới hạn 1 lượt/giây, nên chỉ gọi khi cần)
    private fun fromOsm(l: Location): String? = try {
        val u = URL("https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=vi&lat=${l.latitude}&lon=${l.longitude}")
        val c = u.openConnection() as HttpURLConnection
        c.connectTimeout = 8000; c.readTimeout = 8000
        c.setRequestProperty("User-Agent", "DuMark/1.0 (duhacnc)")
        val body = c.inputStream.bufferedReader().readText()
        JSONObject(body).optString("display_name").takeIf { it.isNotBlank() }
    } catch (_: Exception) { null }
}
