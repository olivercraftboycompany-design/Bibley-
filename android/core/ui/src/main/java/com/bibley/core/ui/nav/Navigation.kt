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
    const val MY_BIBLE = "mybible"
    const val FELLOWSHIP = "fellowship"
    const val PLANS = "plans"
    const val NOTES = "notes"
    const val MORE = "more"
    const val AI = "ai"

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
