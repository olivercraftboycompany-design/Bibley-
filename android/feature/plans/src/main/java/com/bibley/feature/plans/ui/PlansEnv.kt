package com.bibley.feature.plans.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.bible.VersionCatalog
import com.bibley.core.data.BibleyData
import com.bibley.core.model.store.KvStore
import com.bibley.feature.plans.data.MemoryVerses
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.PlansClock
import com.bibley.feature.plans.data.PlansRepository
import com.bibley.feature.plans.data.VerseSource
import com.bibley.feature.plans.data.Wisdom
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** What the plans screens work with. Built from the app's data graph; screenshot tests pass an in-memory one. */
class PlansEnv(
    val kv: KvStore,
    val verses: VerseSource,
    val clock: PlansClock = PlansClock(),
    val wisdom: Wisdom,
    private val versionName: (String) -> String,
    private val knownVersion: (String) -> Boolean,
    val actions: PlatformActions,
) {
    val plans = PlansRepository(kv, clock)
    val memory = MemoryVerses(kv, clock)

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    /**
     * Open the native reader at a chapter: save the place the way the web's rememberPosition does
     * (bible_last_pos_v1, the reader follows it), then open the reader route. The verse is kept in the saved place.
     */
    fun openReader(nav: Navigator, b: Int, c: Int, verse: Int? = null) {
        scope.launch {
            val pos = ReadingPositionRepository(kv)
            val version = pos.get()?.version?.takeIf(knownVersion) ?: readerVersion(kv.get(PlanKeys.VERSION_A))
            pos.save(b, c, version, verse, clock.now())
            nav.open(Routes.READER)
        }
    }

    /** C.versionName(id): "KJV" from "KJV — King James Version". */
    fun vname(id: String): String = versionName(id)

    /** The reader's version (pane A), as the web restores it: bible_version_a_v1 if it is a known version, else WEB. */
    fun readerVersion(raw: String?): String = raw?.takeIf { it.isNotEmpty() && knownVersion(it) } ?: "web"

    companion object {
        fun from(context: Context): PlansEnv {
            val data = BibleyData.get(context)
            val catalog by lazy { VersionCatalog.load() }
            val wisdom = Wisdom.parse(context.assets.open("plans/wisdom.json").bufferedReader().use { it.readText() })
            return PlansEnv(
                kv = data.kv,
                verses = VerseSource { v, b, c -> data.bible.chapter(v, b, c).verses.associate { it.number to it.text } },
                wisdom = wisdom,
                versionName = { catalog.shortName(it) },
                knownVersion = { catalog[it] != null },
                actions = AndroidActions(context.applicationContext),
            )
        }
    }
}

/** Copy and share go to the system (clipboard, share sheet); everything else stays in Bibley. */
interface PlatformActions {
    fun copy(text: String): Boolean
    fun share(title: String, text: String)
}

class AndroidActions(private val context: Context) : PlatformActions {
    override fun copy(text: String): Boolean = runCatching {
        context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Bibley", text)); true
    }.getOrDefault(false)

    override fun share(title: String, text: String) {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text).putExtra(Intent.EXTRA_TITLE, title)
        context.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}

@Composable
fun rememberPlansEnv(): PlansEnv {
    val ctx = LocalContext.current
    return remember { cachedEnv ?: PlansEnv.from(ctx).also { cachedEnv = it } }
}

@Volatile private var cachedEnv: PlansEnv? = null

@Composable
fun PlansEnv.watch(key: String): State<String?> = remember(key) { kv.observe(key) }.collectAsState(initial = null)

/** A key's value once the store has answered (null until then), so "not loaded yet" and "not saved" differ. */
data class Loaded(val value: String?)

@Composable
fun PlansEnv.watchLoaded(key: String): State<Loaded?> = remember(key) { kv.observe(key).map { Loaded(it) } }.collectAsState(initial = null)

/**
 * Scripts that open the parts still on the web, run in the app's WebView by Navigator.openWeb. They call the web's
 * own functions (window.BibleyFX, BibleyPlanMaker, BibleyRecap…), so the web decides what those screens show.
 */
object WebScripts {
    private fun q(s: String) = JsonPrimitive(s).toString()
    private fun guard(expr: String, call: String) = "(function(){try{if($expr){$call;return true}}catch(e){}return false})()"

    /** Open the web reader at a chapter (and verse): the web's jumpTo, else BibleyCore.goTo. Unused while the reader is native. */
    fun jump(b: Int, c: Int, v: Int? = null, verses: List<Int>? = null): String =
        "(function(){try{var f=window.BibleyFX;if(f&&f.ui&&f.ui.jumpTo){f.ui.jumpTo($b,$c${if (v != null) ",$v" else ""}${if (verses != null && verses.size > 1) "," + verses.joinToString(",", "[", "]") else ""});return true}" +
            "var C=window.BibleyCore;if(C&&C.goTo){C.goTo($b,$c);return true}}catch(e){}return false})()"

    fun imageMaker(text: String, ref: String, version: String) =
        guard("window.BibleyStudio", "window.BibleyStudio.imageMaker({text:${q(text)},ref:${q(ref)},version:${q(version)},votd:true})")
    fun makePlan() = guard("window.BibleyPlanMaker", "window.BibleyPlanMaker.open()")
    fun planQuiz() = guard("window.BibleyPlanMaker", "window.BibleyPlanMaker.quiz()")
    fun managePlan(id: String) = guard("window.BibleyPlanMaker", "window.BibleyPlanMaker.manage(${q(id)})")
    fun recap() = guard("window.BibleyRecap", "window.BibleyRecap.open({tab:'week'})")
    fun progress() = guard("window.BibleyProgress", "window.BibleyProgress.open()")
    fun settings() = guard("window.BibleyFX&&window.BibleyFX.open", "window.BibleyFX.open.settings()")
    /** The older Memorize list, used when Memory verses are switched off in Settings (as the web does). */
    fun oldMemoryList() = guard("window.BibleyStudio", "window.BibleyStudio.memoryList()")
    fun oldMemorize(text: String, ref: String, version: String) =
        guard("window.BibleyStudio", "window.BibleyStudio.memorize({text:${q(text)},ref:${q(ref)},version:${q(version)}})")
}

/** Native routes inside this feature (strings, like every route; the shell keeps the back stack). */
object PlanRoutes {
    const val MEMORY = "memverses"
    const val MEMORY_CARD = "memverse"
    const val REVIEW = "memreview"
    const val WISDOM = "wisdom"
}

internal fun JsonObject.has(k: String) = containsKey(k)
internal val ALL_TODAY_KEYS = listOf(PlanKeys.PLAN, PlanKeys.READ, PlanKeys.ACTIVITY, PlanKeys.MY_PLANS, PlanKeys.STASH)
