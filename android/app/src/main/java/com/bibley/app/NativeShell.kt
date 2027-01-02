package com.bibley.app

import com.bibley.core.ui.ShellSheet
import android.view.View
import android.webkit.JavascriptInterface
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.ui.unit.dp
import androidx.lifecycle.lifecycleScope
import com.bibley.core.data.BibleyData
import com.bibley.core.data.WebStorageBridge
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyBottomBar
import com.bibley.core.ui.DockShown
import androidx.compose.runtime.SideEffect
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.fellowship.FellowshipCallOverlay
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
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

    private val stack = mutableStateListOf(ShellEntry(Routes.READER))
    private var look by mutableStateOf(look(AppThemeTokens.current(a).mode))
    /** Done once [enabled] is known; intents that arrive earlier wait for it. */
    private val ready = CompletableDeferred<Unit>()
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
            ready.complete(Unit)
            show()
            if (!enabled) watchReEnable()
        }
        a.lifecycleScope.launch { watchWidgetData() }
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
        SideEffect { DockShown.overflow = dock.overflow }
        BibleyBottomBar(selected = stack.last().tab, onSelect = ::onTab, tabs = dock.tabs, showLabels = dock.labels,
            badges = badges + (Routes.MORE to (badges[Routes.MORE] ?: 0) + hiddenCount))
    }

    @Composable
    private fun NativeStage() {
        val top = stack.last()
        val screen = screens[top.route]
        val imported by data.kv.importReady.collectAsState(initial = false)
        Box(Modifier.fillMaxSize().background(Bibley.colors.background), contentAlignment = Alignment.Center) {
            if (imported) {
                // Today, Plans, My Bible and More are sheets over the reader, as on the website. The reader stays composed
                // in the same place, so opening or closing a sheet does not reset it.
                val sheet = top.route in SHEET_ROUTES
                val under = if (sheet) screens[Routes.READER] else screen
                // Tablets and foldables: the page stays 720dp wide and centred (design spec).
                Box(Modifier.widthIn(max = 720.dp).fillMaxSize()) {
                    under?.content?.invoke(this@NativeShell, if (sheet) emptyMap() else top.args)
                }
                if (sheet) ShellSheet(onClose = { back() }, short = top.route == Routes.MORE) { screen?.content?.invoke(this@NativeShell, top.args) }
            } else Text("Loading your Bibley data…")
            // A call must ring on the other native screens too (a web screen shows the web's own ring card).
            if (imported && screen != null && top.route != Routes.FELLOWSHIP) FellowshipCallOverlay(this@NativeShell)
        }
    }

    /** Native screen on top: show it over the hidden WebView. Web route: hide the native layer. */
    private fun show() {
        val native = enabled && screens.containsKey(stack.last().route)
        nativeOwnsReader = native
        nativeView.visibility = if (native) View.VISIBLE else View.GONE
        // The website has no dock under Scroll or Fellowship, and its sheets cover the dock.
        val noDock = native && (stack.last().route == Routes.SCROLL || stack.last().route == Routes.FELLOWSHIP || stack.last().route in SHEET_ROUTES)
        barView.visibility = if (enabled && !noDock) View.VISIBLE else View.GONE
        a.web.visibility = if (native) View.INVISIBLE else View.VISIBLE
        if (native && webPageLoaded) storage.sync()
    }

    private fun onTab(route: String) {
        // A tab replaces what was open, so Back returns to the reader instead of replaying every tab visited.
        val next = ShellStack.tab(route, web = !enabled || !screens.containsKey(route))
        stack.clear(); stack.addAll(next)
        open(route)
    }

    override fun open(route: String, args: Map<String, String>) {
        if (route == Routes.FULLSCREEN) {
            a.toggleImmersive()
            open(Routes.READER)
            return
        }
        if (!enabled || !screens.containsKey(route)) {
            openWeb(WebFallbacks.script(route).orEmpty())
            return
        }
        replaceStack(ShellStack.open(stack, route, args))
        show()
    }

    private fun replaceStack(next: List<ShellEntry>) {
        stack.clear(); stack.addAll(next)
    }

    override fun openWeb(script: String) = openWeb(script, handOver = true)

    /** [handOver] is false for taps from outside the app: the link or action picks the place, not the native reader. */
    private fun openWeb(script: String, handOver: Boolean) {
        val from = stack.last()
        a.lifecycleScope.launch {
            storage.pushPending()
            if (stack.last() !== from) return@launch
            val owned = nativeOwnsReader
            if (screens.containsKey(from.route)) stack += ShellEntry(ShellStack.WEB, tab = from.tab)
            val entry = stack.last()
            // Show the page at once: on a cold start it may still be loading.
            show()
            if (owned && handOver) {
                // The page must not save over the native reading position until it has been handed that position.
                nativeOwnsReader = true
                val handedOver = withTimeoutOrNull(20_000) {
                    data.kv.importReady.first { it }
                    while (!webPageLoaded) delay(100)
                    prepareWebReader()
                } == true
                if (stack.last() !== entry) return@launch
                if (!handedOver) {
                    a.toast("The web reader isn't ready. Try again after it loads.")
                    replaceStack(listOf(ShellEntry(Routes.READER)))
                    show()
                    return@launch
                }
                nativeOwnsReader = false
            }
            if (script.isNotEmpty()) a.js(script)
            // Web screens that are not .fx-sheet (Move my account, notebook...) report closing through this.
            if (enabled && webPageLoaded) a.js(WATCH_WEB_OVERLAY_JS)
        }
    }

    /** A widget, shortcut or notification tap ([action] is runAction's name in bibley-device.js). */
    fun onAction(action: String) {
        a.lifecycleScope.launch {
            ready.await()
            if (!enabled) { a.handActionToPage(action); return@launch }
            when (val target = ShellStack.target(action)) {
                is ActionTarget.Screen -> open(target.route, target.args)
                ActionTarget.VerseOfDay -> openVerseOfDay()
                null -> a.handActionToPage(action).also { openWeb("", handOver = false) }
            }
        }
    }

    /** A tap whose target only the web app knows (a page notification, a link): shows the web view. */
    fun showPage(script: String = "") {
        a.lifecycleScope.launch {
            ready.await()
            if (enabled) openWeb(script, handOver = false) else if (script.isNotEmpty()) a.js(script)
        }
    }

    private suspend fun openVerseOfDay() {
        val verse = ShellStack.parseRef(Votd.refFor(Votd.today()))
        if (verse != null) {
            data.kv.importReady.first { it }
            val pos = data.position
            val version = pos.versionA()?.trim('"')?.takeIf { it.isNotEmpty() } ?: pos.get()?.version ?: "web"
            pos.save(verse.first, verse.second, version, verse.third, System.currentTimeMillis())
        }
        open(Routes.READER)
    }

    // ---------- widgets ----------

    /** Native edits never pass through the page's setWidgetData, so the widgets follow the saved data directly. */
    private suspend fun watchWidgetData() {
        data.kv.importReady.first { it }
        combine(WidgetData.KEYS.map { data.kv.observe(it) }) { it.toList() }.distinctUntilChanged().collect { writeWidgetData() }
    }

    fun refreshWidgetData() {
        a.lifecycleScope.launch { if (data.kv.importReady.first()) writeWidgetData() }
    }

    private suspend fun writeWidgetData() {
        if (!enabled) return
        WidgetData.write(a, data.kv)
    }

    /** Leaving the app: send pending native edits to the page and redraw the widgets from them. */
    fun flush() {
        a.lifecycleScope.launch {
            storage.pushPending()
            if (data.kv.importReady.first()) writeWidgetData()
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
        show()
        return true
    }

    fun onWebSheetClosed() {
        if (stack.last().route == ShellStack.WEB && stack.size > 1) back()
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
        return back()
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
        private const val SHEET_JS_NAME = "BibleyNativeShell"

        /** Calls BibleyNativeShell.closed() when the web's .fx-sheet goes from open to closed. */
        const val WATCH_WEB_SHEET_JS = "(function(){var S=window.$SHEET_JS_NAME;if(!S||window.__bibleySheetWatch)return;window.__bibleySheetWatch=1;" +
            "var was=false;function chk(s){var o=s.classList.contains('open');if(o)was=true;else if(was){was=false;try{S.closed()}catch(e){}}}" +
            "function hook(s){new MutationObserver(function(){chk(s)}).observe(s,{attributes:true,attributeFilter:['class']});chk(s)}" +
            "var s=document.querySelector('.fx-sheet');if(s){hook(s);return}" +
            "var mo=new MutationObserver(function(){var s=document.querySelector('.fx-sheet');if(s){mo.disconnect();hook(s)}});" +
            "mo.observe(document.body,{childList:true});})()"
        /**
         * For any web screen opened from native: waits for something fixed that covers the page, and calls
         * BibleyNativeShell.closed() once it is gone. Gives up if nothing shows up within 10 seconds.
         */
        const val WATCH_WEB_OVERLAY_JS = "(function(){var S=window.$SHEET_JS_NAME;if(!S)return;clearInterval(window.__bibleyOverlay);var seen=false,miss=0,n=0;" +
            "function over(){var w=innerWidth,h=innerHeight,p=[h*0.5,h*0.85];for(var i=0;i<p.length;i++){var e=document.elementFromPoint(w/2,p[i]);" +
            "while(e&&e!==document.body&&e!==document.documentElement&&e.id!=='app'){if(getComputedStyle(e).position==='fixed'){var r=e.getBoundingClientRect();" +
            "if(r.width*r.height>=w*h*0.5)return true}e=e.parentElement}}return false}" +
            "window.__bibleyOverlay=setInterval(function(){if(over()){seen=true;miss=0}else if(seen){if(++miss>=2){clearInterval(window.__bibleyOverlay);try{S.closed()}catch(e){}}}" +
            "else if(++n>25)clearInterval(window.__bibleyOverlay)},400)})()"
        private const val REENABLE_KEY = "bibley_native_shell_on"

        /** Settings > Native screens turned off: a More-menu item turns them back on (the key reaches Room via the mirror). */
        const val REENABLE_MENU_JS = "(function(){var T=window.BibleyTen;if(!T||!T.addMenu||window.__bibleyNativeMenu)return;window.__bibleyNativeMenu=1;" +
            "T.addMenu({k:'bibleynative',ic:(T.IC&&T.IC.phone)||'',label:'Use Bibley\u2019s native screens',go:function(){" +
            "try{localStorage.setItem('$REENABLE_KEY',String(Date.now()))}catch(e){}}})})()"

        private val SHEET_ROUTES = setOf(Routes.TODAY, Routes.PLANS, Routes.MY_BIBLE, Routes.MORE)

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
        Routes.CALENDAR to "(function(){var X=window.BibleyCalendar;if(X&&X.open){X.open();return true}return false})()",
        Routes.FASTING to "(function(){var X=window.BibleyFasting;if(X&&X.open){X.open();return true}return false})()",
        Routes.PROPHECY to "(function(){var X=window.BibleyProphecy;if(X&&X.open){X.open();return true}return false})()",
    ) + com.bibley.feature.reference.RefRoutes.webScripts + com.bibley.feature.ai.AiRoutes.webScripts

    fun script(route: String): String? = scripts[route]
}
