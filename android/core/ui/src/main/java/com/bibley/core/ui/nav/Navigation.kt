package com.bibley.core.ui.nav

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.vector.ImageVector
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow

/**
 * Screens are addressed by a route string. A route is either native (a composable from a feature module) or a
 * web fallback (the live web app in the app's one WebView, plus a script that opens that screen there).
 * The shell (app module) owns the back stack; features only call [Navigator].
 */
object Routes {
    const val READER = "reader"
    const val TODAY = "today"
    const val SCROLL = "scroll"
    const val LIKED = "liked"
    const val MY_BIBLE = "mybible"
    const val FELLOWSHIP = "fellowship"
    const val PLANS = "plans"
    const val NOTES = "notes"
    const val MORE = "more"
    const val AI = "ai"
    /** Handled by the shell itself: hides or shows the system bars over the reader. */
    const val FULLSCREEN = "app:fullscreen"

    // Routes other modules own, for menus and sheets that open them without depending on those modules.
    // The app's RoutesTest checks each one against its owner's constant.
    /** feature:audio: the Voice screen. */
    const val AUDIO = "audio"
    /** feature:settings: the Time with God screen. */
    const val TIME_WITH_GOD = "settings:time-with-god"
    /** feature:plans: Memory verses. */
    const val MEMORY_VERSES = "memverses"
    /** feature:plans: Recap (args tab, day, month, year, story), Reading progress (args mark, book, chapter), Plan maker, verse image maker (args text, ref, version). */
    const val RECAP = "recap"
    val PROGRESS = web("progress")
    const val PLAN_MAKER = "planmaker"
    const val IMAGE_MAKER = "imagemaker"
    /** feature:notebook: the Study Notebook (args nb, id, tpl, verseRef, verseText, shared = a Fellowship shared note id, book, insert = Markdown to add at the end of note id) and Writings. */
    val NOTEBOOK = web("notebook")
    val WRITINGS = web("writings")
    /** feature:account: Friends & groups. */
    val FRIENDS = web("friends")
    /** feature:reference: the Study tools list and each tool. Maps: view = map | time, mode = all | chapter | route. */
    val REFERENCE = web("reference")
    val REF_DICTIONARY = web("reference-dictionary")
    val REF_LEXICON = web("reference-lexicon")
    val REF_FAMILY = web("reference-family")
    val REF_FATHERS = web("reference-fathers")
    val REF_LOST_BOOKS = web("reference-lostbooks")
    val REF_WISDOM = web("reference-wisdom")
    val REF_MAPS = web("reference-maps")
    /** Original words of one verse: b (0-based book), c, v, version. */
    val REF_WORDS = web("reference-words")
    /** One Strong's dictionary entry: id (H430 / G26). */
    val REF_WORD = web("reference-lexicon-word")
    /** feature:ai: Call Bibley, On-device models, study tools (tool = words|xref|fathers|comm, b, c, v, version), deep study (version, b, c), writing helper (mode, text, title, sel, where). */
    const val AI_CALL = "ai-call"; const val AI_MODELS = "ai-models"; const val AI_STUDY = "ai-study"; const val AI_DEEP_STUDY = "ai-deep-study"; const val AI_WRITE = "ai-write"

    /** feature:grow: Calendar (args day), Fasting and the Prophecy Finder (args q, cat). */
    val CALENDAR = web("calendar"); val FASTING = web("fasting"); val PROPHECY = web("prophecy")

    /** Any web screen by script, e.g. web("settings") with a script registered in WebFallbacks. */
    fun web(name: String) = "web:$name"
}

interface Navigator {
    /** Opens a route (native if a feature provides it, otherwise its web fallback). */
    fun open(route: String, args: Map<String, String> = emptyMap())

    /** Runs [script] in the web app and shows it: for one-off actions with no route ("open the verse sheet for John 3:16"). */
    fun openWeb(script: String)

    /** Runs [script] in the web app without showing it, after native writes reach localStorage (e.g. re-apply settings). */
    fun runWeb(script: String) {}

    fun back(): Boolean
}

class NativeScreen(
    val route: String,
    val content: @Composable (navigator: Navigator, args: Map<String, String>) -> Unit,
)

/** What a feature module gives the app: its native screens. One object per module, listed in the app's Features.kt. */
interface Feature {
    val screens: List<NativeScreen>

    /** Red counts on bottom-bar tabs (route -> n), e.g. Fellowship's unread. Collected by the shell for the app's life. */
    fun tabBadges(context: Context): Flow<Map<String, Int>> = emptyFlow()
}

/** A bottom-bar tab, in the web dock's order. */
data class Tab(val route: String, val label: String, val icon: ImageVector)
