package com.bibley.app

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.BibleyTabs
import com.bibley.core.ui.nav.Routes
import com.bibley.core.ui.nav.Tab
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

/**
 * The bottom bar from bibley_settings_v2 (dock, dockHidden, labels), with bibley-settings.js applyDock's rules. Five tabs fit
 * beside More; the rest are reached from More, as the web's narrow bar does (bibley-dockfit.js).
 */
internal data class NativeDock(val tabs: List<Tab>, val labels: Boolean, val overflow: Set<String>) {
    companion object {
        private const val SLOTS = 5
        private val DEF_ORDER = listOf("today", "scroll", "mb", "fellow", "plans", "notes", "writings", "progress", "calendar", "aa")
        private val DEF_HIDDEN = listOf("calendar")

        /** Web dock id -> native tab. */
        val ALL: Map<String, Tab> = BibleyTabs.filter { it.route != Routes.MORE }
            .associateBy { t -> mapOf(Routes.TODAY to "today", Routes.SCROLL to "scroll", Routes.MY_BIBLE to "mb",
                Routes.FELLOWSHIP to "fellow", Routes.PLANS to "plans").getValue(t.route) } + mapOf(
            "notes" to Tab(Routes.NOTES, "Notes", BibleyIcons.Notes),
            "writings" to Tab(Routes.WRITINGS, "Writings", BibleyIcons.Writings),
            "progress" to Tab(Routes.web("progress"), "Progress", BibleyIcons.Progress),
            "calendar" to Tab(Routes.web("calendar"), "Calendar", BibleyIcons.Calendar),
            "aa" to Tab(Routes.web("settings"), "Settings", BibleyIcons.Settings),
        )

        private val more get() = BibleyTabs.first { it.route == Routes.MORE }

        fun from(raw: String?): NativeDock {
            val s = runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())
            fun strings(k: String) = (s[k] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }
            fun flag(o: JsonObject?, k: String) = (o?.get(k) as? JsonPrimitive)?.booleanOrNull

            val order = (strings("dock") ?: DEF_ORDER).filter { it in ALL }.distinct().toMutableList()
            DEF_ORDER.filter { it !in order }.forEach { k ->
                when {
                    k == "fellow" && "mb" in order -> order.add(order.indexOf("mb") + 1, k)
                    k == "scroll" -> order.add(minOf(1, order.size), k)
                    k != "aa" && "aa" in order -> order.add(order.indexOf("aa"), k)
                    else -> order.add(k)
                }
            }
            val hidden = (strings("dockHidden") ?: DEF_HIDDEN).toMutableSet()
            val kids = (s["modeOpts"] as? JsonObject)?.get("kids") as? JsonObject
            if ((s["mode"] as? JsonPrimitive)?.content == "kids" && flag(kids, "simple") != false) hidden += "plans"

            val visible = order.filter { it == "aa" || it !in hidden }.map { ALL.getValue(it) }
            return NativeDock(visible.take(SLOTS) + more, flag(s, "labels") != false, visible.drop(SLOTS).map { it.route }.toSet())
        }
    }
}
