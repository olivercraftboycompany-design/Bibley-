package com.bibley.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.lang.ref.WeakReference

/**
 * Bibley's Android shell: a full-screen WebView on the live GitHub Pages site, so every push to
 * main shows up on the next launch with no APK update. Native pieces fill what WebView lacks
 * (widgets, reminders, media notification, speech recognition, downloads, self-update).
 */
class MainActivity : ComponentActivity() {
    lateinit var web: WebView
    private lateinit var root: FrameLayout
    private lateinit var content: FrameLayout
    private lateinit var splash: View
    private var errorView: View? = null
    private lateinit var speech: SpeechBridge
    private lateinit var llm: LLMBridge
    private val main = Handler(Looper.getMainLooper())
    private val site: Uri = Uri.parse(BuildConfig.SITE_URL)
    private var shimScript: String = ""
    private var docStart = false

    /** Read from bridge threads: true only while the Bibley site is the page on screen. */
    @Volatile var onBibley = false
    private var pageReady = false
    private var barColor = 0

    private var fileCb: ValueCallback<Array<Uri>>? = null
    private var webPerm: PermissionRequest? = null
    private var webPermRes: Array<String> = emptyArray()
    private var micCb: ((Boolean) -> Unit)? = null
    private var customView: View? = null
    private var customCb: WebChromeClient.CustomViewCallback? = null

    private val fileLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        val cb = fileCb; fileCb = null
        if (cb == null) return@registerForActivityResult
        val data = res.data
        var uris: Array<Uri>? = null
        if (res.resultCode == RESULT_OK && data != null) {
            val clip = data.clipData
            uris = if (clip != null && clip.itemCount > 0) Array(clip.itemCount) { clip.getItemAt(it).uri }
                   else data.data?.let { arrayOf(it) }
        }
        cb.onReceiveValue(uris)
    }

    private val webPermLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { _ -> grantWebPerm() }
    private val micLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> micCb?.invoke(ok); micCb = null }
    private val notifLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ ->
        js("window.BibleyDevice&&window.BibleyDevice.refresh&&window.BibleyDevice.refresh()")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT))
        super.onCreate(savedInstanceState)
        BibleyApp.activity = WeakReference(this)
        barColor = ContextCompat.getColor(this, R.color.navy_dark)

        root = FrameLayout(this).apply { setBackgroundColor(barColor) }
        content = FrameLayout(this)
        web = WebView(this)
        content.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.addView(content, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        splash = buildSplash()
        root.addView(splash, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        setContentView(root)

        // Edge-to-edge: draw behind the bars, keep the page clear of bars, cutouts and the keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            content.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }

        setupWebView()
        speech = SpeechBridge(this)
        web.addJavascriptInterface(AppBridge(this), "AndroidApp")
        web.addJavascriptInterface(DeviceBridge(this), "BibleyDeviceNative")
        web.addJavascriptInterface(FilesBridge(this), "BibleyNativeFiles")
        web.addJavascriptInterface(UiBridge(this), "BibleyNativeUi")
        web.addJavascriptInterface(MediaBridge(this), "BibleyNativeMedia")
        web.addJavascriptInterface(speech, "BibleyNativeSpeech")
        llm = LLMBridge(this)
        web.addJavascriptInterface(llm, "BibleyNativeLLM")

        onBackPressedDispatcher.addCallback(this) {
            when {
                customView != null -> hideCustom()
                web.canGoBack() -> web.goBack()
                else -> moveTaskToBack(true)
            }
        }

        val deep = intent?.let { takeIntent(it) }
        web.loadUrl(deep ?: startUrl())
        main.postDelayed({ hideSplash() }, 12_000)
    }

    private fun startUrl() = BuildConfig.SITE_URL + "?source=android"

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web.setBackgroundColor(ContextCompat.getColor(this, R.color.navy))
        web.isVerticalScrollBarEnabled = false
        web.overScrollMode = View.OVER_SCROLL_NEVER
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            @Suppress("DEPRECATION") databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(false)
            allowFileAccess = false
            allowContentAccess = true
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = false
            displayZoomControls = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_DEFAULT
            userAgentString = "$userAgentString BibleyAndroid/${BuildConfig.VERSION_NAME} OliverApp/${BuildConfig.VERSION_NAME}"
            if (Build.VERSION.SDK_INT >= 26) safeBrowsingEnabled = true
        }
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true)

        shimScript = assets.open("bibley-shim.js").bufferedReader().use { it.readText() }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            try {
                WebViewCompat.addDocumentStartJavaScript(web, shimScript, setOf(site.scheme + "://" + site.host))
                docStart = true
            } catch (e: Exception) {}
        }

        web.webViewClient = object : WebViewClient() {
            // onPageFinished also fires for Chromium's own error page, so remember that the load failed.
            private var loadFailed = false

            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                if (!req.isForMainFrame) return false
                return route(req.url)
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                loadFailed = false
                onBibley = url != null && isBibley(Uri.parse(url))
                if (!docStart && onBibley) view.evaluateJavascript(shimScript, null)
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                onBibley = url != null && isBibley(Uri.parse(url))
            }

            override fun onPageCommitVisible(view: WebView, url: String?) { hideSplash() }

            override fun onPageFinished(view: WebView, url: String?) {
                if (!loadFailed && url != null && isBibley(Uri.parse(url))) {
                    if (!docStart) view.evaluateJavascript(shimScript, null)
                    if (!pageReady) { pageReady = true; listOf(1500L, 3000L, 6000L).forEach { main.postDelayed({ pullAction() }, it) } }
                    hideError()
                }
                hideSplash()
            }

            override fun onReceivedError(view: WebView, req: WebResourceRequest, err: WebResourceError) {
                if (req.isForMainFrame) { loadFailed = true; showError() }
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                // The page's renderer died (often memory pressure from big on-device models). Start fresh.
                (view.parent as? ViewGroup)?.removeView(view)
                view.destroy()
                recreate()
                return true
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread { handleWebPerm(request) }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest) { if (webPerm == request) webPerm = null }

            override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback) {
                callback.invoke(origin, false, false)
            }

            override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = cb
                return try {
                    val i = params.createIntent().apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        if (params.mode == FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                        if (type.isNullOrBlank() || type == ".*") type = "*/*"
                    }
                    fileLauncher.launch(i); true
                } catch (e: ActivityNotFoundException) {
                    fileCb = null; false
                }
            }

            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                if (customView != null) { callback.onCustomViewHidden(); return }
                customView = view; customCb = callback
                root.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
                WindowInsetsControllerCompat(window, root).apply {
                    hide(WindowInsetsCompat.Type.systemBars())
                    systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                }
            }

            override fun onHideCustomView() { hideCustom() }
        }

        web.setDownloadListener { url, ua, cd, mime, _ ->
            if (url.startsWith("blob:") || url.startsWith("data:")) return@setDownloadListener // the shim saves these
            if (!url.startsWith("http")) return@setDownloadListener
            try {
                val name = URLUtil.guessFileName(url, cd, mime)
                val r = DownloadManager.Request(Uri.parse(url))
                    .setMimeType(mime)
                    .addRequestHeader("User-Agent", ua)
                    .setTitle(name)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                CookieManager.getInstance().getCookie(url)?.let { r.addRequestHeader("Cookie", it) }
                if (Build.VERSION.SDK_INT >= 29) r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "Bibley/$name")
                else r.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, name)
                getSystemService(DownloadManager::class.java).enqueue(r)
                Toast.makeText(this, "Downloading $name", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                openExternal(Uri.parse(url))
            }
        }
    }

    // ---------- navigation ----------
    fun isBibley(u: Uri): Boolean =
        u.scheme == "https" && u.host.equals(site.host, true) && (u.path ?: "").startsWith(site.path?.trimEnd('/') ?: "/")

    /** true = handled outside the WebView. */
    private fun route(u: Uri): Boolean {
        val s = u.scheme?.lowercase() ?: return false
        if (isBibley(u)) return false
        if (s == "about" || s == "blob" || s == "data" || s == "javascript") return false
        if (s == "intent") {
            try {
                val i = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME).apply { addCategory(Intent.CATEGORY_BROWSABLE); component = null; selector = null }
                startActivity(i)
            } catch (e: Exception) {
                val fb = try { Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME).getStringExtra("browser_fallback_url") } catch (x: Exception) { null }
                if (fb != null) openExternal(Uri.parse(fb))
            }
            return true
        }
        openExternal(u)
        return true
    }

    fun openExternal(u: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, "No app can open this link", Toast.LENGTH_SHORT).show()
        }
    }

    // ---------- intents (widgets, notifications, links) ----------
    /** Stores a widget action for the page to pull; returns a deep link to load, if any. */
    private fun takeIntent(i: Intent): String? {
        i.getStringExtra(Widgets.EXTRA_ACTION)?.let { P.of(this).edit().putString(P.ACTION, it).apply() }
        val d = i.data
        if (i.action == Intent.ACTION_VIEW && d != null && isBibley(d)) return d.toString()
        return null
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val deep = takeIntent(intent)
        if (deep != null) web.loadUrl(deep) else if (pageReady) { main.postDelayed({ pullAction() }, 250); main.postDelayed({ pullAction() }, 1200) }
    }

    private fun pullAction() {
        if (P.of(this).getString(P.ACTION, "").isNullOrEmpty()) return
        js("window.BibleyDevice&&window.BibleyDevice.pullAction&&window.BibleyDevice.pullAction()")
    }

    fun js(code: String) { if (::web.isInitialized) runOnUiThread { try { web.evaluateJavascript(code, null) } catch (e: Exception) {} } }

    // ---------- permissions ----------
    private fun handleWebPerm(req: PermissionRequest) {
        val origin = req.origin
        if (origin == null || !origin.host.equals(site.host, true)) { req.deny(); return }
        webPerm?.deny()
        webPerm = req
        val need = mutableListOf<String>()
        req.resources.forEach {
            when (it) {
                PermissionRequest.RESOURCE_AUDIO_CAPTURE -> need += Manifest.permission.RECORD_AUDIO
                PermissionRequest.RESOURCE_VIDEO_CAPTURE -> need += Manifest.permission.CAMERA
            }
        }
        webPermRes = need.filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }.toTypedArray()
        if (webPermRes.isEmpty()) grantWebPerm() else webPermLauncher.launch(webPermRes)
    }

    private fun grantWebPerm() {
        val req = webPerm ?: return
        webPerm = null
        val ok = req.resources.filter {
            when (it) {
                PermissionRequest.RESOURCE_AUDIO_CAPTURE -> ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                PermissionRequest.RESOURCE_VIDEO_CAPTURE -> ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID -> true
                else -> false
            }
        }.toTypedArray()
        if (ok.isEmpty()) req.deny() else req.grant(ok)
    }

    fun requestMic(cb: (Boolean) -> Unit) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { cb(true); return }
        micCb = cb
        micLauncher.launch(Manifest.permission.RECORD_AUDIO)
    }

    fun requestNotifications() {
        if (Build.VERSION.SDK_INT >= 33) {
            P.of(this).edit().putBoolean(P.NOTIF_ASKED, true).apply()
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS); return
            }
        }
        if (!Alarms.canNotify(this)) {
            val i = if (Build.VERSION.SDK_INT >= 26) Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, packageName)
                    else Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
            try { startActivity(i) } catch (e: Exception) {}
        }
    }

    // ---------- look ----------
    fun setBarColor(c: Int) {
        barColor = c
        root.setBackgroundColor(c)
        val light = ColorUtils.calculateLuminance(c) > 0.55
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun buildSplash(): View = FrameLayout(this).apply {
        setBackgroundColor(ContextCompat.getColor(this@MainActivity, R.color.navy))
        isClickable = true
        addView(ImageView(this@MainActivity).apply { setImageResource(R.drawable.splash_logo) },
            FrameLayout.LayoutParams(dp(132), dp(132), Gravity.CENTER))
    }

    private fun hideSplash() {
        if (splash.visibility != View.VISIBLE || splash.alpha < 1f) return
        splash.animate().alpha(0f).setDuration(220).withEndAction { splash.visibility = View.GONE }.start()
    }

    private fun showError() {
        hideSplash()
        if (errorView != null) return
        val gold = ContextCompat.getColor(this, R.color.gold)
        val v = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
            setBackgroundColor(ContextCompat.getColor(this@MainActivity, R.color.navy))
            setPadding(dp(32), dp(32), dp(32), dp(32)); isClickable = true
            addView(ImageView(this@MainActivity).apply { setImageResource(R.drawable.splash_logo) }, LinearLayout.LayoutParams(dp(96), dp(96)))
            addView(TextView(this@MainActivity).apply {
                text = "Bibley can't reach the internet"
                setTextColor(gold); textSize = 19f; gravity = Gravity.CENTER; setPadding(0, dp(20), 0, dp(8))
                typeface = android.graphics.Typeface.SERIF
            })
            addView(TextView(this@MainActivity).apply {
                text = "The first launch needs a connection. After that, chapters you've read work offline."
                setTextColor(ContextCompat.getColor(this@MainActivity, R.color.ink_dim)); textSize = 14f; gravity = Gravity.CENTER
            })
            addView(Button(this@MainActivity, null, android.R.attr.borderlessButtonStyle).apply {
                text = "Try again"; isAllCaps = false; textSize = 15f
                setTextColor(ContextCompat.getColor(this@MainActivity, R.color.navy_dark)); setBackgroundResource(R.drawable.gold_btn)
                setPadding(dp(28), 0, dp(28), 0)
                setOnClickListener { hideError(); if (web.url.isNullOrEmpty() || web.url == "about:blank") web.loadUrl(startUrl()) else web.reload() }
            }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(46)).apply { topMargin = dp(24) })
        }
        errorView = v
        content.addView(v, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }

    private fun hideError() { errorView?.let { content.removeView(it) }; errorView = null }

    private fun hideCustom() {
        val v = customView ?: return
        root.removeView(v); customView = null
        customCb?.onCustomViewHidden(); customCb = null
        WindowInsetsControllerCompat(window, root).show(WindowInsetsCompat.Type.systemBars())
    }

    // ---------- lifecycle ----------
    override fun onResume() {
        super.onResume()
        BibleyApp.activity = WeakReference(this)
        web.onResume()
        Updater.checkIfDue(this)
        Widgets.refreshAll(this)
        val end = P.of(this).getLong(P.FOCUS_END, 0)
        if (end in 1..System.currentTimeMillis()) Alarms.stopFocus(this, completed = true)
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        // Keep audio and calls going in the background; otherwise let WebView idle.
        if (!MediaService.isPlaying) web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        speech.destroy()
        llm.detach()
        if (BibleyApp.activity?.get() === this) BibleyApp.activity = null
        try { (web.parent as? ViewGroup)?.removeView(web); web.destroy() } catch (e: Exception) {}
        super.onDestroy()
    }
}
