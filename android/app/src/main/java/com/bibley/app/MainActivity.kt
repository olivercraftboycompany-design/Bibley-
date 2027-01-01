package com.bibley.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.compose.ui.platform.ComposeView
import com.bibley.core.data.WebStorageBridge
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
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.lang.ref.WeakReference

/**
 * Bibley's Android shell: a full-screen WebView on the live GitHub Pages site, so every push to main shows up
 * on the next launch without an APK update. Native code fills what WebView lacks: widgets, reminders, media
 * controls, speech in and out, notifications, sharing files, printing, wallpapers and self-update.
 */
class MainActivity : ComponentActivity() {
    lateinit var web: WebView
        private set
    internal lateinit var overlays: ShellOverlays
        private set
    private lateinit var root: FrameLayout
    private lateinit var content: FrameLayout
    private lateinit var chrome: BibleyChromeClient
    private lateinit var speech: SpeechBridge
    private lateinit var tts: TtsBridge
    private lateinit var llm: LLMBridge
    lateinit var shell: NativeShell
        private set
    private val site: Uri = Uri.parse(BuildConfig.SITE_URL)

    /** Read from bridge threads: true only while the Bibley site is the page on screen. */
    @Volatile var onBibley = false
    private var pageReady = false
    private var shim = ""
    private var shimAtDocumentStart = false
    private var loadStarted = false

    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var webPermission: PermissionRequest? = null
    private var micCallback: ((Boolean) -> Unit)? = null

    private val fileLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        val cb = fileCallback ?: return@registerForActivityResult
        fileCallback = null
        val data = res.data
        val uris = if (res.resultCode != RESULT_OK || data == null) null else {
            val clip = data.clipData
            if (clip != null && clip.itemCount > 0) Array(clip.itemCount) { clip.getItemAt(it).uri } else data.data?.let { arrayOf(it) }
        }
        cb.onReceiveValue(uris)
    }
    private val webPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grantWebPermission() }
    private val micLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        micCallback?.invoke(granted)
        micCallback = null
    }
    private val notificationLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { reportNotificationPermission() }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT))
        super.onCreate(savedInstanceState)
        BibleyApp.activity = WeakReference(this)

        // Paint the saved theme's page colour before the first frame, so a cold start never flashes another one.
        val barColor = AppThemeTokens.current(this).background
        window.setBackgroundDrawable(ColorDrawable(barColor))
        root = FrameLayout(this).apply { setBackgroundColor(barColor) }
        content = FrameLayout(this)
        web = WebView(this)
        // Native shell: [stage = WebView + native screens drawn over it] above the native bottom bar.
        val stage = FrameLayout(this)
        val nativeView = ComposeView(this).apply { visibility = View.GONE }
        val barView = ComposeView(this).apply { visibility = View.GONE }
        stage.addView(web, matchParent())
        stage.addView(nativeView, matchParent())
        val column = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        column.addView(stage, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        column.addView(barView, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        content.addView(column, matchParent())
        root.addView(content, matchParent())
        overlays = ShellOverlays(this, root, content)
        setContentView(root)
        // Dark bar icons on a light page, light icons on a dark one.
        WindowCompat.getInsetsController(window, root).apply {
            val light = ColorUtils.calculateLuminance(barColor) > 0.55
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }

        // Edge-to-edge: draw behind the bars, but keep the page clear of bars, cutouts and the keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            content.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }

        configureWebView()
        speech = SpeechBridge(this)
        tts = TtsBridge(this)
        llm = LLMBridge(this)
        web.addJavascriptInterface(AppBridge(this), "AndroidApp")
        web.addJavascriptInterface(DeviceBridge(this), "BibleyDeviceNative")
        web.addJavascriptInterface(FilesBridge(this), "BibleyNativeFiles")
        web.addJavascriptInterface(UiBridge(this), "BibleyNativeUi")
        web.addJavascriptInterface(MediaBridge(this), "BibleyNativeMedia")
        web.addJavascriptInterface(NotifyBridge(this), "BibleyNativeNotify")
        web.addJavascriptInterface(speech, "BibleyNativeSpeech")
        web.addJavascriptInterface(tts, "BibleyNativeTts")
        web.addJavascriptInterface(llm, "BibleyNativeLLM")
        shell = NativeShell(this, nativeView, barView)
        web.addJavascriptInterface(shell.storage, WebStorageBridge.JS_NAME)
        shell.install()

        onBackPressedDispatcher.addCallback(this) {
            when {
                chrome.inFullscreen -> chrome.exitFullscreen()
                immersive -> toggleImmersive()
                shell.handleBack(web.canGoBack()) -> Unit
                web.canGoBack() -> web.goBack()
                else -> moveTaskToBack(true)
            }
        }

        lifecycleScope.launch {
            shim = withContext(Dispatchers.IO) {
                listOf("bibley-shim.js", "native-reader-position.js").joinToString("\n") { asset ->
                    assets.open(asset).bufferedReader().use { it.readText() }
                }
            }
            installShim()
            loadStarted = true
            web.loadUrl(takeIntent(intent) ?: startUrl())
            delay(12_000)
            overlays.hideSplash()
        }
    }

    private fun matchParent() = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)

    private fun startUrl() = BuildConfig.SITE_URL + "?source=android"

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web.setBackgroundColor(AppThemeTokens.current(this).background)
        web.isVerticalScrollBarEnabled = false
        web.overScrollMode = View.OVER_SCROLL_NEVER
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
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
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(web, true)
        }
        web.webViewClient = BibleyWebClient(this)
        chrome = BibleyChromeClient(this)
        web.webChromeClient = chrome
        web.setDownloadListener { url, userAgent, disposition, mime, _ -> enqueueDownload(url, userAgent, disposition, mime) }
    }

    private fun installShim() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return
        shimAtDocumentStart = runCatching {
            WebViewCompat.addDocumentStartJavaScript(web, shim, setOf("${site.scheme}://${site.host}"))
        }.isSuccess
    }

    /** Older WebViews without document-start scripts get the shim at page start and again at the end (it is idempotent). */
    fun injectShimIfNeeded() {
        if (!shimAtDocumentStart && shim.isNotEmpty()) web.evaluateJavascript(shim, null)
    }

    // ---------- navigation ----------

    fun isBibley(url: String?): Boolean = url != null && isBibley(Uri.parse(url))

    private fun isBibley(u: Uri): Boolean =
        u.scheme == "https" && u.host.equals(site.host, true) && u.path.orEmpty().startsWith(site.path?.trimEnd('/') ?: "/")

    /** True when the link was handed to another app instead of loading in the WebView. */
    fun routeOutside(u: Uri): Boolean {
        val scheme = u.scheme?.lowercase() ?: return false
        if (isBibley(u) || scheme in setOf("about", "blob", "data", "javascript")) return false
        if (scheme == "intent") {
            val parsed = runCatching { Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME) }.getOrNull() ?: return true
            parsed.addCategory(Intent.CATEGORY_BROWSABLE)
            parsed.component = null
            parsed.selector = null
            try {
                startActivity(parsed)
            } catch (e: ActivityNotFoundException) {
                parsed.getStringExtra("browser_fallback_url")?.let { openExternal(Uri.parse(it)) }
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
            toast("No app can open this link")
        }
    }

    fun retryLoad() {
        val current = web.url
        if (current.isNullOrEmpty() || current == "about:blank") web.loadUrl(startUrl()) else web.reload()
    }

    // ---------- intents: widgets, shortcuts, notifications, links ----------

    /** Takes what an intent carries for the page; returns a URL to load, if it needs one. */
    private fun takeIntent(i: Intent?): String? {
        if (i == null) return null
        i.getStringExtra(Widgets.EXTRA_ACTION)?.let {
            i.removeExtra(Widgets.EXTRA_ACTION)
            shell.onAction(it)
        }
        i.getStringExtra(WebNotifications.EXTRA_ID)?.let { id ->
            val ref = i.getStringExtra(WebNotifications.EXTRA_REF).orEmpty()
            i.removeExtra(WebNotifications.EXTRA_ID)
            if (pageReady) {
                shell.showPage("window.__bibleyNotify&&window.__bibleyNotify.click(${JSONObject.quote(id)},${JSONObject.quote(ref)})")
                return null
            }
            shell.showPage()
            return if (ref.isNotEmpty()) startUrl() + "&verse=" + Uri.encode(ref) else null
        }
        val data = i.data
        if (i.action != Intent.ACTION_VIEW || data == null || !isBibley(data)) return null
        // Shortcuts and links open in the page, so it has to be on screen.
        shell.showPage()
        // A link that differs from the open page only by its #hash would not reload it, so the page would miss it.
        return if (pageReady && data.fragment != null) data.buildUpon().appendQueryParameter("_t", System.currentTimeMillis().toString()).build().toString()
        else data.toString()
    }

    /** Classic mode, or an action with no native screen: bibley-device.js picks it up with takeAction(). */
    fun handActionToPage(action: String) {
        Prefs.of(this).edit().putString(Prefs.ACTION, action).apply()
        if (!pageReady) return
        lifecycleScope.launch {
            delay(250); pullAction()
            delay(950); pullAction()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val url = takeIntent(intent)
        if (url != null && loadStarted) web.loadUrl(url)
    }

    fun onBibleyReady() {
        if (pageReady) return
        pageReady = true
        lifecycleScope.launch {
            for (wait in longArrayOf(1500, 1500, 3000)) {
                delay(wait)
                pullAction()
            }
        }
    }

    private fun pullAction() {
        if (Prefs.of(this).getString(Prefs.ACTION, "").isNullOrEmpty()) return
        js("window.BibleyDevice&&window.BibleyDevice.pullAction&&window.BibleyDevice.pullAction()")
    }

    /** Runs [code] in the page only while it is the Bibley site; [done] gets the result (null when it did not run). */
    fun evalOnBibley(code: String, done: (String?) -> Unit) = runOnUiThread {
        if (isDestroyed || !::web.isInitialized || !onBibley) { done(null); return@runOnUiThread }
        web.evaluateJavascript(code) { done(it) }
    }

    fun js(code: String) {
        if (!::web.isInitialized) return
        runOnUiThread { if (!isDestroyed) web.evaluateJavascript(code, null) }
    }

    /** Shows a message in the page's own toast when it is on screen, otherwise as an Android toast. */
    fun toast(message: String) = runOnUiThread {
        if (isDestroyed) return@runOnUiThread
        val fallback = { Toast.makeText(this, message, Toast.LENGTH_SHORT).show() }
        if (!onBibley) { fallback(); return@runOnUiThread }
        web.evaluateJavascript("(function(m){if(window.BibleyToast&&BibleyToast.show){BibleyToast.show(m);return true}return false})(${JSONObject.quote(message)})") {
            if (it != "true") fallback()
        }
    }

    // ---------- permissions ----------

    fun chooseFiles(chooser: Intent, cb: ValueCallback<Array<Uri>>): Boolean {
        fileCallback?.onReceiveValue(null)
        fileCallback = cb
        return try {
            fileLauncher.launch(chooser)
            true
        } catch (e: ActivityNotFoundException) {
            fileCallback = null
            false
        }
    }

    private fun granted(permission: String) = ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

    private fun androidPermissionFor(resource: String) = when (resource) {
        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
        PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
        else -> null
    }

    fun handleWebPermission(req: PermissionRequest) {
        if (!req.origin.host.equals(site.host, true)) { req.deny(); return }
        webPermission?.deny()
        webPermission = req
        val missing = req.resources.mapNotNull(::androidPermissionFor).filterNot(::granted).toTypedArray()
        if (missing.isEmpty()) grantWebPermission() else webPermissionLauncher.launch(missing)
    }

    fun cancelWebPermission(req: PermissionRequest) { if (webPermission == req) webPermission = null }

    private fun grantWebPermission() {
        val req = webPermission ?: return
        webPermission = null
        val allowed = req.resources.filter { res ->
            res == PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID || androidPermissionFor(res)?.let(::granted) == true
        }.toTypedArray()
        if (allowed.isEmpty()) req.deny() else req.grant(allowed)
    }

    fun requestMic(cb: (Boolean) -> Unit) {
        if (granted(Manifest.permission.RECORD_AUDIO)) { cb(true); return }
        micCallback = cb
        micLauncher.launch(Manifest.permission.RECORD_AUDIO)
    }

    fun requestNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS)) {
            Prefs.of(this).edit().putBoolean(Prefs.NOTIF_ASKED, true).apply()
            notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            return
        }
        if (!Alarms.canNotify(this)) openNotificationSettings()
        reportNotificationPermission()
    }

    private fun reportNotificationPermission() {
        val state = JSONObject.quote(WebNotifications.permission(this))
        js("window.BibleyDevice&&window.BibleyDevice.refresh&&window.BibleyDevice.refresh();window.__bibleyNotify&&window.__bibleyNotify.perm($state)")
    }

    fun openNotificationSettings() {
        val i = if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
            else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
        runCatching { startActivity(i) }
    }

    // ---------- look ----------

    fun setBarColor(color: Int) {
        root.setBackgroundColor(color)
        if (::shell.isInitialized) shell.onThemeColor()
        val light = ColorUtils.calculateLuminance(color) > 0.55
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }

    private var immersive = false

    /** More > Fullscreen. The page's requestFullscreen needs a real tap, so the app hides the system bars itself. */
    fun toggleImmersive() {
        immersive = !immersive
        WindowInsetsControllerCompat(window, root).apply {
            if (immersive) {
                systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsetsCompat.Type.systemBars())
            } else show(WindowInsetsCompat.Type.systemBars())
        }
    }

    fun showFullscreen(view: View) {
        root.addView(view, matchParent())
        WindowInsetsControllerCompat(window, root).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    fun hideFullscreen(view: View) {
        root.removeView(view)
        if (!immersive) WindowInsetsControllerCompat(window, root).show(WindowInsetsCompat.Type.systemBars())
    }

    // ---------- lifecycle ----------

    override fun onResume() {
        super.onResume()
        BibleyApp.activity = WeakReference(this)
        web.onResume()
        Updater.checkIfDue(this)
        Widgets.refreshAll(this)
        val app = applicationContext
        BibleyApp.appScope.launch(Dispatchers.IO) { Alarms.settleFocus(app) }
    }

    override fun onPause() {
        // flush() writes to disk and can block, so keep it off the main thread.
        BibleyApp.appScope.launch(Dispatchers.IO) { CookieManager.getInstance().flush() }
        shell.flush()
        // Keep audio, read-aloud and calls going in the background; otherwise let the WebView idle.
        if (!MediaService.isPlaying) web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        speech.destroy()
        tts.destroy()
        llm.detach()
        if (BibleyApp.activity?.get() === this) BibleyApp.activity = null
        (web.parent as? ViewGroup)?.removeView(web)
        web.destroy()
        super.onDestroy()
    }
}
