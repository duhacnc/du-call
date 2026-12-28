package com.duhacnc.duvideo

import android.annotation.SuppressLint
import android.app.Activity
import android.content.pm.ActivityInfo
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

fun setFullscreen(activity: Activity, on: Boolean, landscape: Boolean = on) {
    activity.requestedOrientation =
        if (landscape) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    val c = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
    c.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    if (on) c.hide(WindowInsetsCompat.Type.systemBars()) else c.show(WindowInsetsCompat.Type.systemBars())
}

/** Xem YouTube bằng trang web chính thức (miễn phí, có quảng cáo như bình thường). */
@SuppressLint("SetJavaScriptEnabled")
fun createYoutubeWebView(ctx: android.content.Context, onUrl: (String) -> Unit, onFull: (View?, WebChromeClient.CustomViewCallback?) -> Unit): WebView =
    WebView(ctx).apply {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.loadWithOverviewMode = true
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
        webViewClient = object : WebViewClient() {
            override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) { onUrl(url) }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = false
        }
        webChromeClient = object : WebChromeClient() {
            override fun onShowCustomView(view: View, callback: CustomViewCallback) { onFull(view, callback) }
            override fun onHideCustomView() { onFull(null, null) }
        }
        loadUrl("https://m.youtube.com")
    }

@Composable
fun YoutubeTab(webView: WebView, current: String, fullView: View?, onExitFull: () -> Unit, onDownload: (String) -> Unit, modifier: Modifier = Modifier) {
    val isVideo = current.contains("watch?") || current.contains("/shorts/") || current.contains("youtu.be/")
    BackHandler(enabled = fullView != null || webView.canGoBack()) {
        if (fullView != null) onExitFull() else webView.goBack()
    }
    Box(modifier) {
        Column(Modifier.fillMaxSize()) {
            if (isVideo) {
                Button(
                    onClick = { onDownload(current) },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0BC15C)),
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp)
                ) { Text("Tải video đang xem") }
            }
            AndroidView(
                factory = {
                    (webView.parent as? ViewGroup)?.removeView(webView)
                    webView
                },
                modifier = Modifier.fillMaxSize().weight(1f)
            )
        }
        if (fullView != null) {
            AndroidView(
                factory = {
                    (fullView.parent as? ViewGroup)?.removeView(fullView)
                    fullView
                },
                modifier = Modifier.fillMaxSize()
            )
        }
    }
}
