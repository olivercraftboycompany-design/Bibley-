package com.bibley.feature.settings.data

import com.bibley.core.model.store.SettingsRepository
import kotlinx.serialization.json.JsonObject

/** pwHomeNav: the bottom bar (DOCK_NAMES) and the Today cards (TODAY_BASE + Bibley 10's cards), same keys and order rules. */
internal object HomeLayout {
    val DOCK_NAMES = linkedMapOf("today" to "Today", "scroll" to "Scroll", "mb" to "My Bible", "fellow" to "Fellowship", "plans" to "Plans",
        "notes" to "Notes", "writings" to "Writings", "progress" to "Progress", "calendar" to "Calendar", "aa" to "Settings")
    val DEF_DOCK = listOf("today", "scroll", "mb", "fellow", "plans", "notes", "writings", "progress", "calendar", "aa")
    val DEF_DOCK_HIDDEN = listOf("calendar")
    val DEF_TODAY = listOf("votd", "widgets", "wisdom", "continue", "focus", "plan", "recap", "links", "memory")

    /** TODAY_BASE, then BibleyTen.todayNames() in the order bundle-features.js registers them (stats, calendar, fasting). */
    val TODAY_NAMES = linkedMapOf("votd" to "Verse of the day", "widgets" to "Add widgets card", "wisdom" to "Daily dose of wisdom",
        "continue" to "Continue reading", "focus" to "Time with God", "plan" to "Streak & reading plan", "recap" to "Recap",
        "links" to "Shortcuts (My Bible, Plans, Settings)", "memory" to "Memory verses",
        "progress" to "Progress this week", "season" to "Church season", "fast" to "Fasting (while a fast is running)")

    private fun addMissingTab(order: MutableList<String>, k: String) {
        when {
            k == "fellow" && "mb" in order -> order.add(order.indexOf("mb") + 1, k)
            k == "scroll" -> order.add(minOf(1, order.size), k)
            k != "aa" && "aa" in order -> order.add(order.indexOf("aa"), k)
            else -> order.add(k)
        }
    }

    data class State(val dock: List<String>, val dockHidden: List<String>, val today: List<String>, val todayHidden: List<String>, val labels: Boolean, val widgetCardHidden: Boolean)

    /** S() with DEF, then the missing tabs/cards added the way the web adds them. */
    fun state(settings: JsonObject): State {
        val dock = (settings.strings("dock") ?: DEF_DOCK).filter { it in DOCK_NAMES }.toMutableList()
        DOCK_NAMES.keys.forEach { if (it !in dock) addMissingTab(dock, it) }
        val today = (settings.strings("today") ?: DEF_TODAY).filter { it in TODAY_NAMES }.toMutableList()
        TODAY_NAMES.keys.forEach { if (it !in today) today.add(it) }
        return State(dock, settings.strings("dockHidden") ?: DEF_DOCK_HIDDEN, today, settings.strings("todayHidden") ?: emptyList(),
            settings.bool("labels") ?: true, settings.bool("widgetCardHidden") ?: false)
    }

    /** pwSumHome() */
    fun summary(st: State): String {
        val tabs = st.dock.count { it != "aa" && it !in st.dockHidden } + 1
        val cards = st.today.count { it !in st.todayHidden }
        return "$tabs tabs" + (if (st.labels) " with labels" else "") + " \u00b7 $cards Today card" + (if (cards == 1) "" else "s")
    }

    /** The [data-mv] handler: the new order, or null at an end. */
    fun moved(order: List<String>, k: String, d: Int): List<String>? {
        val i = order.indexOf(k); val j = i + d
        if (i < 0 || j < 0 || j >= order.size) return null
        return order.toMutableList().apply { removeAt(i); add(j, k) }
    }

    /** The show switch: the new hidden list, or null when it would leave Settings alone in the bar. */
    fun shown(kind: String, st: State, key: String, on: Boolean): List<String>? {
        val cur = if (kind == "dock") st.dockHidden else st.todayHidden
        val h = cur.filter { it != key }.toMutableList(); if (!on) h += key
        if (kind == "dock" && DOCK_NAMES.keys.none { it != "aa" && it !in h }) return null
        return h
    }
}

internal class HomeLayoutRepository(private val repo: SettingsRepository) {
    suspend fun move(kind: String, st: HomeLayout.State, k: String, d: Int) {
        val arr = HomeLayout.moved(if (kind == "dock") st.dock else st.today, k, d) ?: return
        repo.setS(mapOf(kind to arr))
    }
    /** False when refused (the last tab next to Settings). */
    suspend fun show(kind: String, st: HomeLayout.State, key: String, on: Boolean): Boolean {
        val h = HomeLayout.shown(kind, st, key, on) ?: return false
        val patch = linkedMapOf<String, Any?>((if (kind == "dock") "dockHidden" else "todayHidden") to h)
        if (kind == "today" && key == "widgets" && on) patch["widgetCardHidden"] = false
        repo.setS(patch)
        return true
    }
    suspend fun labels(on: Boolean) = repo.setS(mapOf("labels" to on))
    suspend fun reset() = repo.setS(mapOf("dock" to HomeLayout.DEF_DOCK, "dockHidden" to HomeLayout.DEF_DOCK_HIDDEN, "today" to HomeLayout.DEF_TODAY,
        "todayHidden" to emptyList<String>(), "labels" to true, "widgetCardHidden" to false))
    /** Widgets page: "Show the widgets card on Today". */
    suspend fun widgetCard(st: HomeLayout.State, on: Boolean) =
        repo.setS(mapOf("widgetCardHidden" to !on, "todayHidden" to st.todayHidden.filter { it != "widgets" } + (if (on) emptyList() else listOf("widgets"))))
}
