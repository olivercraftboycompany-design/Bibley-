package com.bibley.core.bible

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

private fun obj(raw: String?): JsonObject =
    runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())

private fun JsonObject.encoded(): String = BibleyJson.encodeToString(JsonElement.serializer(), this)

/** Settings > Reading > Compare (`bibley_reading_v1` {diff}), on unless false. */
class CompareDiffPrefs(private val kv: KvStore) {
    fun observe(): Flow<Boolean> = kv.observe(KEY).map(::decode)
    suspend fun get(): Boolean = decode(kv.get(KEY))
    suspend fun set(on: Boolean) = kv.put(KEY, JsonObject(obj(kv.get(KEY)) + ("diff" to JsonPrimitive(on))).encoded())
    private fun decode(raw: String?) = (obj(raw)["diff"] as? JsonPrimitive)?.content != "false"

    companion object { const val KEY = "bibley_reading_v1" }
}

/** The five highlight colours and what the user calls them (bibley-legend.js, `bibley_hl_labels_v1`). */
class HighlightLegend(private val kv: KvStore, private val clock: () -> Long = System::currentTimeMillis) {
    fun observe(): Flow<Map<String, String>> = kv.observe(KEY).map(::decode)
    suspend fun names(): Map<String, String> = decode(kv.get(KEY))

    /** {name (max 24), updated}. A blank name shows the suggested one again. Fields added later on the web stay. */
    suspend fun rename(color: String, name: String) {
        val all = obj(kv.get(KEY))
        val old = all[color] as? JsonObject ?: JsonObject(emptyMap())
        val entry = JsonObject(old + mapOf("name" to JsonPrimitive(name.trim().take(MAX_NAME)), "updated" to JsonPrimitive(clock())))
        kv.put(KEY, JsonObject(all + (color to entry)).encoded())
    }

    suspend fun useSuggested() = COLORS.forEach { rename(it, SUGGESTED.getValue(it)) }

    private fun decode(raw: String?): Map<String, String> {
        val all = obj(raw)
        return COLORS.associateWith { c ->
            ((all[c] as? JsonObject)?.get("name") as? JsonPrimitive)?.takeIf { it.isString }?.content?.trim()?.takeIf { it.isNotEmpty() }
                ?: SUGGESTED.getValue(c)
        }
    }

    companion object {
        const val KEY = "bibley_hl_labels_v1"
        const val MAX_NAME = 24
        val COLORS = listOf("yellow", "green", "blue", "pink", "purple")
        val SUGGESTED = mapOf("yellow" to "Favorite", "green" to "Promise", "blue" to "Teaching", "pink" to "Prayer", "purple" to "Prophecy")

        /** Verses highlighted in each colour (from bible_highlights_v2). */
        fun counts(highlightColors: Collection<String>): Map<String, Int> = COLORS.associateWith { c -> highlightColors.count { it == c } }
    }
}

/** A verse note as the reader's printout needs it (`bibley_notes_v1`, read only here). */
data class VerseNote(val bookIdx: Int, val chapter: Int, val verse: Int, val verses: List<Int>, val text: String) {
    companion object {
        const val KEY = "bibley_notes_v1"

        fun forChapter(raw: String?, bookIdx: Int, chapter: Int): List<VerseNote> = obj(raw).values.mapNotNull { e ->
            val o = e as? JsonObject ?: return@mapNotNull null
            fun int(k: String) = (o[k] as? JsonPrimitive)?.intOrNull
            if (int("bookIdx") != bookIdx || int("chapter") != chapter) return@mapNotNull null
            val text = (o["text"] as? JsonPrimitive)?.takeIf { it.isString }?.content?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
            val verses = (o["verses"] as? kotlinx.serialization.json.JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.intOrNull }.orEmpty()
            val verse = int("verseNum") ?: verses.firstOrNull() ?: return@mapNotNull null
            VerseNote(bookIdx, chapter, verse, verses.ifEmpty { listOf(verse) }, text)
        }.sortedBy { it.verse }
    }
}
