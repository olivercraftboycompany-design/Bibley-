package com.bibley.app

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/**
 * Clean reference MainActivity integration showing:
 *  - Dynamic versionName in User-Agent (replaces hardcoded "3.0.1")
 *  - Editorial Flat system bar & background initialization (no white flash)
 *  - DOCUMENT_START_SCRIPT injection of updated assets/bibley-shim.js
 *  - Throttled automatic update check in onResume() + manual checkForUpdate() bridge
 *  - Existing JS bridge names preserved 1:1 from Bibley-android-moe (1).apk
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private val baseUrl = "https://olivercraftboycompany-design.github.io/Bibley-/"
    private val launchUrl = "https://olivercraftboycompany-design.github.io/Bibley-/?source=android"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val palette = AppThemeTokens.current(this)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        @Suppress("DEPRECATION")
        window.statusBarColor = palette.background
        @Suppress("DEPRECATION")
        window.navigationBarColor = palette.background
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !palette.isDarkBars
            isAppearanceLightNavigationBars = !palette.isDarkBars
        }

        webView = WebView(this).apply {
            setBackgroundColor(palette.background)
            overScrollMode = WebView.OVER_SCROLL_NEVER
        }
        setContentView(webView)

        ViewCompat.setOnApplyWindowInsetsListener(webView) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        val versionName = Updater.installedVersionName(this)
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            userAgentString = "$userAgentString BibleyAndroid/$versionName OliverApp/$versionName"
        }

        val shimScript = runCatching {
            assets.open("bibley-shim.js").bufferedReader(Charsets.UTF_8).use { it.readText() }
        }.getOrNull()

        if (!shimScript.isNullOrBlank() &&
            WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        ) {
            WebViewCompat.addDocumentStartJavaScript(
                webView,
                shimScript,
                setOf("https://olivercraftboycompany-design.github.io"),
            )
        }

        // Existing bridge names verified directly from Bibley-android-moe (1).apk
        webView.addJavascriptInterface(AndroidAppBridge(this), "AndroidApp")
        webView.addJavascriptInterface(BibleyNativeUi(this), "BibleyNativeUi")
        // Keep existing BibleyDeviceNative, BibleyNativeFiles, BibleyNativeMedia,
        // BibleyNativeSpeech, and BibleyNativeLLM registrations unchanged in your project.
        web.addJavascriptInterface(DeviceBridge(this), "BibleyDeviceNative")
        web.addJavascriptInterface(FilesBridge(this), "BibleyNativeFiles")
        web.addJavascriptInterface(MediaBridge(this), "BibleyNativeMedia")
        web.addJavascriptInterface(speech, "BibleyNativeSpeech")
        web.addJavascriptInterface(llm, "BibleyNativeLLM")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url ?: return false
                val scheme = uri.scheme?.lowercase().orEmpty()
                if (scheme in setOf("http", "https") &&
                    uri.host.equals("olivercraftboycompany-design.github.io", ignoreCase = true)
                ) {
                    return false
                }
                if (scheme in setOf("javascript", "about", "data", "blob")) return false
                runCatching {
                    startActivity(
                        Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE),
                    )
                }
                return true
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                // Fallback injection for older WebView versions without DOCUMENT_START_SCRIPT
                if (!shimScript.isNullOrBlank() &&
                    !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
                ) {
                    view.evaluateJavascript(shimScript, null)
                }
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError,
            ) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame) {
                    // Existing offline fallback screen stays intact here
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        webView.loadUrl(launchUrl)
    }

    override fun onResume() {
        super.onResume()
        // Automatically checks for a newer APK every 6h and resumes pending installs
        Updater.checkIfDue(this, manual = false)
    }

    private class AndroidAppBridge(private val activity: ComponentActivity) {
        @JavascriptInterface
        fun appVersion(): String = Updater.installedVersionName(activity)

        @JavascriptInterface
        fun versionCode(): Int = Updater.installedVersionCode(activity)

        @JavascriptInterface
        fun platform(): String = "android"

        @JavascriptInterface
        fun checkForUpdate() {
            activity.runOnUiThread { Updater.checkNow(activity) }
        }

        @JavascriptInterface
        fun openExternal(url: String) {
            activity.runOnUiThread {
                runCatching {
                    activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                }
            }
        }
    }
}
