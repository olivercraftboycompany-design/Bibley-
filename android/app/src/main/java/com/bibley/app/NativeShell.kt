package com.bibley.app

import android.view.View
import android.webkit.JavascriptInterface
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ComposeView
import androidx.lifecycle.lifecycleScope
import com.bibley.core.data.BibleyData
import com.bibley.core.data.WebStorageBridge
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyBottomBar
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject

/**
 * The native app shell: a Compose bottom bar (the web dock's tabs) and a stage that shows either a native screen
 * or the one WebView with the live web app (the fallback for every screen not ported yet).
 *
 * The WebView is never destroyed or moved: native screens are drawn over it and it is hidden, so web state,
 * sign-in, audio, calls and storage keep running exactly as before.
 */
class NativeShell(
    private val a: MainActivity,
    private val nativeView: ComposeView,
    private val barView: ComposeView,
) : Navigator {
    private val data = BibleyData.get(a, "BibleyAndroid/${BuildConfig.VERSION_NAME}")
    private val screens: Map<String, NativeScreen> = Features.all.flatMap { it.screens }.associateBy { it.route }

    private data class Entry(val route: String, val args: Map<String, String>)
    private val stack = mutableStateListOf(Entry(Routes.READER, emptyMap()))
    private var look by mutableStateOf(look(AppThemeTokens.current(a).mode))
    private var tab by mutableStateOf<String?>(null)
    private val badges = mutableStateMapOf<String, Int>()
    private var webPageLoaded = false
    @Volatile private var nativeOwnsReader = false
    var enabled = true
        private set

    val storage = WebStorageBridge(
        kv = data.kv,
        settings = data.settings,
        scope = a.lifecycleScope,
        eval = { js, done -> if (webPageLoaded) a.evalOnBibley(js, done) else done(null) },
        allowed = { a.onBibley },
    )

    fun install() {
        com.bibley.feature.plans.PlansFeature.installPlayback(a)
        a.web.addJavascriptInterface(SheetBridge(), SHEET_JS_NAME)
        nativeView.setContent { BibleyTheme(look) { NativeStage() } }
        barView.setContent { BibleyTheme(look) { NativeBar() } }
        Features.all.forEach { f -> a.lifecycleScope.launch { f.tabBadges(a).collect { badges.putAll(it) } } }
        a.lifecycleScope.launch {
            enabled = data.settings.nativeShellEnabled.first()
            barView.visibility = if (enabled) View.VISIBLE else View.GONE
            show()
            if (!enabled) watchReEnable()
        }
    }

    /** Classic mode: the web's More menu offers "Use Bibley's native screens"; it leaves a key the mirror brings here. */
    private suspend fun watchReEnable() {
        data.kv.observe(REENABLE_KEY).first { it != null }
        data.kv.put(REENABLE_KEY, null)
        storage.pushPending()
        data.settings.setNativeShell(true)
        a.recreate()
    }

    /** The bottom bar as Settings > Home screen has it: order, switched-off tabs, labels. */
    @Composable
    private fun NativeBar() {
        val settings by remember { data.kv.observe(WebKeys.SETTINGS) }.collectAsState(initial = null)
        val dock = NativeDock.from(settings)
        // A tab that didn't fit lives under More, so its count does too.
        val shown = dock.tabs.map { it.route }.toSet()
        val hiddenCount = badges.filterKeys { it in dock.overflow && it !in shown }.values.sum()
        BibleyBottomBar(selected = tab, onSelect = ::onTab, tabs = dock.tabs, showLabels = dock.labels,
            badges = badges + (Routes.MORE to (badges[Routes.MORE] ?: 0) + hiddenCount))
    }

    @Composable
    private fun NativeStage() {
        val top = stack.last()
        val screen = screens[top.route]
        val imported by data.kv.importReady.collectAsState(initial = false)
        Box(Modifier.fillMaxSize().background(Bibley.colors.background), contentAlignment = Alignment.Center) {
            if (imported) screen?.content?.invoke(this@NativeShell, top.args)
            else Text("Loading your Bibley data…")
        }
    }

    /** Native screen on top: show it over the hidden WebView. Web route: hide the native layer. */
    private fun show() {
        val native = enabled && screens.containsKey(stack.last().route)
        nativeOwnsReader = native
        nativeView.visibility = if (native) View.VISIBLE else View.GONE
        a.web.visibility = if (native) View.INVISIBLE else View.VISIBLE
        if (native && webPageLoaded) storage.sync()
    }

    private fun onTab(route: String) {
        tab = route
        open(route)
    }

    override fun open(route: String, args: Map<String, String>) {
        if (!enabled || !screens.containsKey(route)) {
            openWeb(WebFallbacks.script(route).orEmpty())
            return
        }
        when {
            route == Routes.READER -> { stack.clear(); stack += Entry(route, args); tab = null }
            stack.last().route == route -> stack[stack.size - 1] = Entry(route, args)
            else -> stack += Entry(route, args)
        }
        show()
    }

    override fun openWeb(script: String) {
        val from = stack.last()
        a.lifecycleScope.launch {
            storage.pushPending()
            if (stack.last() !== from) return@launch
            // Update the page's live reader before releasing native ownership or running any web action.
            if (nativeOwnsReader && !prepareWebReader()) {
                a.toast("The web reader isn't ready. Try again after it loads.")
                return@launch
            }
            if (stack.last() !== from) return@launch
            if (screens.containsKey(from.route)) stack += Entry(WEB, emptyMap())
            show()
            if (script.isNotEmpty()) a.js(script)
        }
    }

    private suspend fun prepareWebReader(): Boolean {
        if (!webPageLoaded || !data.kv.importReady.first()) return false
        val raw = data.kv.get(WebKeys.LAST_POSITION)?.let(JSONObject::quote) ?: "null"
        val done = CompletableDeferred<String?>()
        a.evalOnBibley("window.BibleyNativeReader ? window.BibleyNativeReader.prepare($raw) : false") { done.complete(it) }
        return withTimeoutOrNull(2_000) { done.await() } == "true" && webPageLoaded
    }

    override fun runWeb(script: String) {
        a.lifecycleScope.launch {
            storage.pushPending()
            // Only ever into Bibley's own page: a script can carry account details.
            if (script.isNotEmpty() && a.onBibley) a.js(script)
        }
    }

    /** Back on a web route goes back in the page first (closes its sheet); then to the native screen below. */
    override fun back(): Boolean {
        if (stack.size <= 1) return false
        stack.removeAt(stack.size - 1)
        if (stack.size == 1) tab = null
        show()
        return true
    }

    fun onWebSheetClosed() {
        if (stack.last().route == WEB && stack.size > 1) back()
    }

    /** The page tells the shell when the web sheet a tab opened has closed (X, scrim, swipe, back, or a jump to a verse). */
    private inner class SheetBridge {
        @JavascriptInterface fun ownsReadingPosition(): Boolean = a.onBibley && nativeOwnsReader
        @JavascriptInterface fun closed() { a.runOnUiThread { if (enabled && a.onBibley) onWebSheetClosed() } }
    }

    /** True when the shell handled back. Called before the WebView's own back. */
    fun handleBack(webCanGoBack: Boolean): Boolean {
        val onWeb = !screens.containsKey(stack.last().route)
        if (onWeb && webCanGoBack) return false
        if (back()) return true
        if (tab != null) { tab = null; return true }
        return false
    }

    fun onPageStarted() {
        webPageLoaded = false
        storage.pageStarted()
    }

    fun onPageLoaded() {
        webPageLoaded = true
        if (!enabled) a.js(REENABLE_MENU_JS)
        if (enabled) { a.js(HIDE_WEB_DOCK_JS); a.js(WATCH_WEB_SHEET_JS) }
        if (enabled) AppAiHost.onPageLoaded(a, this, data)
        storage.sync()
    }

    fun onThemeColor() { look = look(AppThemeTokens.current(a).mode) }

    private fun look(m: BibleyThemeMode) = when (m) {
        BibleyThemeMode.LIGHT -> BibleyLook.LIGHT
        BibleyThemeMode.SEPIA -> BibleyLook.SEPIA
        BibleyThemeMode.DARK -> BibleyLook.DARK
    }

    companion object {
        private const val WEB = "web:"
        private const val SHEET_JS_NAME = "BibleyNativeShell"

        /** Calls BibleyNativeShell.closed() when the web's .fx-sheet goes from open to closed. */
        const val WATCH_WEB_SHEET_JS = "(function(){var S=window.$SHEET_JS_NAME;if(!S||window.__bibleySheetWatch)return;window.__bibleySheetWatch=1;" +
            "var was=false;function chk(s){var o=s.classList.contains('open');if(o)was=true;else if(was){was=false;try{S.closed()}catch(e){}}}" +
            "function hook(s){new MutationObserver(function(){chk(s)}).observe(s,{attributes:true,attributeFilter:['class']});chk(s)}" +
            "var s=document.querySelector('.fx-sheet');if(s){hook(s);return}" +
            "var mo=new MutationObserver(function(){var s=document.querySelector('.fx-sheet');if(s){mo.disconnect();hook(s)}});" +
            "mo.observe(document.body,{childList:true});})()"
        private const val REENABLE_KEY = "bibley_native_shell_on"

        /** Settings > Native screens turned off: a More-menu item turns them back on (the key reaches Room via the mirror). */
        const val REENABLE_MENU_JS = "(function(){var T=window.BibleyTen;if(!T||!T.addMenu||window.__bibleyNativeMenu)return;window.__bibleyNativeMenu=1;" +
            "T.addMenu({k:'bibleynative',ic:(T.IC&&T.IC.phone)||'',label:'Use Bibley\u2019s native screens',go:function(){" +
            "try{localStorage.setItem('$REENABLE_KEY',String(Date.now()))}catch(e){}}})})()"

        /** The native bar replaces the web dock; the web's own sheets and screens are untouched. */
        const val HIDE_WEB_DOCK_JS = "(function(){var d=document.documentElement;if(d.classList.contains('bibley-native-shell'))return;" +
            "d.classList.add('bibley-native-shell');var s=document.createElement('style');s.id='bibley-native-shell-css';" +
            "s.textContent='html.bibley-native-shell .fx-dock{display:none!important}';document.head.appendChild(s);})()"
    }
}

/**
 * Scripts that open each not-yet-native screen inside the web app. They press the web's own (hidden) dock
 * buttons, so the web decides what the screen shows. A feature that goes native removes nothing here: its
 * native screen simply wins over the fallback.
 */
object WebFallbacks {
    private fun dock(a: String) =
        "(function(){var b=document.querySelector('.fx-dock [data-a=\"$a\"]');if(b){b.click();return true}return false})()"

    private val scripts = mapOf(
        Routes.READER to "",
        Routes.TODAY to dock("today"),
        Routes.SCROLL to dock("scroll"),
        Routes.MY_BIBLE to dock("mb"),
        Routes.FELLOWSHIP to dock("fellow"),
        Routes.PLANS to dock("plans"),
        Routes.NOTES to dock("notes"),
        Routes.MORE to "(function(){var b=document.getElementById('bnMoreBtn');if(b){b.click();return true}return false})()",
        Routes.web("writings") to dock("writings"),
        Routes.web("notebook") to "(function(){var go=function(){var N=window.BibleyStudyNB;if(!N)return false;N.open({nb:'all'});return true};if(!go()&&window.BibleyLazy){window.BibleyLazy.load().then(go)}})()",
        Routes.web("progress") to dock("progress"),
        Routes.web("calendar") to dock("calendar"),
        Routes.web("settings") to dock("aa"),
        Routes.web("account") to "(function(){var S=window.BibleySettings;if(!S)return false;S.open('account');return true})()",
        Routes.web("friends") to "(function(){var F=window.BibleyFriends;if(F&&F.open){F.open({tab:'friends'});return true}return false})()",
        Routes.AI to "(function(){var C=window.BibleyCore;if(C&&C.openAi){C.openAi('chat');return true}return false})()",
    ) + com.bibley.feature.reference.RefRoutes.webScripts + com.bibley.feature.ai.AiRoutes.webScripts

    fun script(route: String): String? = scripts[route]
}
