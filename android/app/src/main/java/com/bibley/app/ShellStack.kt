package com.bibley.app

import com.bibley.core.model.Books
import com.bibley.core.ui.BibleyTabs
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.settings.SettingsRoutes

/** One screen on the shell's back stack; [tab] is the bottom-bar tab to highlight while it is on top. */
data class ShellEntry(val route: String, val args: Map<String, String> = emptyMap(), val tab: String? = null)

sealed interface ActionTarget {
    data class Screen(val route: String, val args: Map<String, String> = emptyMap()) : ActionTarget
    data object VerseOfDay : ActionTarget
}

/** The shell's navigation rules, free of Android so they can be tested. */
object ShellStack {
    const val WEB = "web:"

    private val tabs = BibleyTabs.map { it.route }.toSet()

    /** The stack right after tapping a bottom tab (before [open] for a native one). */
    fun tab(route: String, web: Boolean): List<ShellEntry> {
        val root = ShellEntry(Routes.READER)
        return if (web) listOf(root, ShellEntry(WEB, tab = route)) else listOf(root)
    }

    fun open(stack: List<ShellEntry>, route: String, args: Map<String, String> = emptyMap()): List<ShellEntry> {
        if (route == Routes.READER) return listOf(ShellEntry(route, args))
        val top = stack.last()
        val entry = ShellEntry(route, args, if (route in tabs) route else top.tab)
        return if (top.route == route) stack.dropLast(1) + entry else stack + entry
    }

    /** What runAction(a) in bibley-device.js opens, as a native screen. Null for an action only the page knows. */
    fun target(action: String): ActionTarget? = when (action) {
        "continue" -> ActionTarget.Screen(Routes.READER)
        "today" -> ActionTarget.Screen(Routes.TODAY)
        "streak" -> ActionTarget.Screen(Routes.PLANS)
        "notes" -> ActionTarget.Screen(Routes.NOTEBOOK, mapOf("nb" to "all"))
        "focus" -> ActionTarget.Screen(SettingsRoutes.TIME_WITH_GOD)
        "votd" -> ActionTarget.VerseOfDay
        else -> null
    }

    /** "1 John 4:19" -> (book index, chapter, verse). */
    fun parseRef(ref: String): Triple<Int, Int, Int>? {
        val m = Regex("""^(.+?) (\d+):(\d+)$""").find(ref.trim()) ?: return null
        val b = Books.indexOf(m.groupValues[1])
        return if (b < 0) null else Triple(b, m.groupValues[2].toInt(), m.groupValues[3].toInt())
    }
}
