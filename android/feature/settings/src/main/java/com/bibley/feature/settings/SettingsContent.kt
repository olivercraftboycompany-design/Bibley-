package com.bibley.feature.settings

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * Tips, Privacy and the About credits, word for word from the web (generated from bibley-settings.js by
 * tools/gen-content.mjs into resources/bibley/settings-content.json).
 */
internal object SettingsContent {
    data class TipCat(val id: String, val name: String)
    data class Tip(val cat: String, val title: String, val text: String, val keys: String, val page: String, val anchor: String)

    private val root: JsonObject by lazy {
        val text = SettingsContent::class.java.getResourceAsStream("/bibley/settings-content.json")!!.bufferedReader().use { it.readText() }
        Json.parseToJsonElement(text).jsonObject
    }
    private fun JsonObject.s(k: String) = this[k]?.jsonPrimitive?.content.orEmpty()

    val appVersion: String get() = root.s("appVersion")
    val webVersion: String get() = root.s("webVersion")
    val tipCats: List<TipCat> by lazy { root["tipCats"]!!.jsonArray.map { val o = it.jsonObject; TipCat(o.s("id"), o.s("name")) } }
    val tips: List<Tip> by lazy {
        root["tips"]!!.jsonArray.map { val o = it.jsonObject; Tip(o.s("cat"), o.s("title"), o.s("text"), o.s("keys"), o.s("page"), o.s("anchor")) }
    }
    /** Paragraphs with **bold**; "{memory}" is replaced with on/off. A paragraph that is all bold is a heading. */
    val privacy: List<String> by lazy { (root["privacy"] as JsonArray).map { it.jsonPrimitive.content } }
    val credits: List<String> by lazy { (root["credits"] as JsonArray).map { it.jsonPrimitive.content } }

    data class Entry(val title: String, val keys: String, val page: String, val anchor: String)
    /** The web's Settings search index (INDEX), already moved into The Potter's Wheel like the web does. */
    val index: List<Entry> by lazy {
        root["index"]!!.jsonArray.map { val o = it.jsonObject; Entry(o.s("title"), o.s("keys"), o.s("page"), o.s("anchor")) }
    }
    private val pageNames: Map<String, String> by lazy { root["pageNames"]!!.jsonObject.mapValues { it.value.jsonPrimitive.content } }
    fun pageName(page: String) = pageNames[page] ?: page

    /** Settings search: index entries containing the whole query, then up to 6 tips with every word (like the web). */
    fun search(query: String, tester: Boolean): List<Pair<Entry, Tip?>> {
        val q = query.trim().lowercase()
        if (q.isEmpty()) return emptyList()
        val extra = if (tester) listOf(Entry("Tester", "tester labs experimental playground debug log cache storage keys", "tester", "")) else emptyList()
        val hits = (index + extra).filter { "${it.title} ${it.keys}".lowercase().contains(q) }.map { it to null }
        val words = q.split(Regex("\\s+"))
        val tipHits = tips.filter { t -> words.all { w -> "${t.title} ${t.text} ${t.keys}".lowercase().contains(w) } }.take(6)
            .map { Entry(it.title, "", "tips", "") to it }
        return hits + tipHits
    }

    fun catName(id: String) = tipCats.firstOrNull { it.id == id }?.name.orEmpty()

    /** The web's tip search: every word must appear in the title, text, keywords or category name. */
    fun searchTips(query: String, cat: String): List<Tip> {
        val words = query.lowercase().split(Regex("\\s+")).filter { it.isNotEmpty() }
        return tips.filter { t ->
            (cat == "all" || t.cat == cat) && words.all { w -> "${t.title} ${t.text} ${t.keys} ${catName(t.cat)}".lowercase().contains(w) }
        }
    }
}
