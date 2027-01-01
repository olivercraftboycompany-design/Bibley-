package com.bibley.feature.reference.data

import com.bibley.core.model.Books
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import java.text.Normalizer

/** The web's `fold`: strip accents and Hebrew points, lower-case (bibley-tools-worker.js). */
fun fold(s: String?): String =
    Normalizer.normalize(s ?: "", Normalizer.Form.NFD).replace(Regex("[\\u0300-\\u036f\\u0591-\\u05c7\\u05f3\\u05f4]"), "").lowercase()

/** The web's `words`: folded search words. */
fun words(q: String?): List<String> =
    fold(q).replace(Regex("[^a-z0-9\\u0370-\\u03ff\\u05d0-\\u05ea' ]+"), " ").split(Regex("\\s+")).filter { it.isNotEmpty() }

/** A verse or range: 0-based book like the web's BOOKS, verse 0 = whole chapter. */
data class VerseRef(val book: Int, val chapter: Int, val verse: Int = 0, val verseEnd: Int = verse) {
    val label: String get() = Books[book].name + " " + chapter + if (verse > 0) ":" + verse + (if (verseEnd > verse) "\u2013$verseEnd" else "") else ""

    companion object {
        private val RX = Regex("^((?:[1-3]\\s?)?[A-Za-z][A-Za-z .]*?)\\s*(\\d{1,3})(?:\\s*[:.]\\s*(\\d{1,3})(?:\\s*[-\\u2013]\\s*(\\d{1,3}))?)?$")

        /** The web's BibleyTen.parseRef: "Gen 5:1-5", "1 Chr 2:10", "Psalm 23". */
        fun parse(text: String): VerseRef? {
            val m = RX.find(text.trim()) ?: return null
            val b = Books.indexOf(m.groupValues[1].trimEnd('.').trim())
            if (b < 0) return null
            val c = m.groupValues[2].toInt()
            if (c < 1 || c > Books[b].chapters) return null
            val v = m.groupValues[3].toIntOrNull() ?: 0
            val v2 = m.groupValues[4].toIntOrNull() ?: v
            return VerseRef(b, c, v, v2)
        }
    }
}

/** JSON helpers that never throw: the data files are the web's and may grow fields. */
internal fun JsonElement?.str(): String = (this as? JsonPrimitive)?.takeIf { it.isString }?.content ?: (this as? JsonPrimitive)?.content ?: ""
internal fun JsonElement?.int(): Int = (this as? JsonPrimitive)?.intOrNull ?: (this as? JsonPrimitive)?.content?.toDoubleOrNull()?.toInt() ?: 0
internal fun JsonElement?.arr(): JsonArray = this as? JsonArray ?: JsonArray(emptyList())
internal fun JsonElement?.obj(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
internal operator fun JsonElement?.get(key: String): JsonElement? = (this as? JsonObject)?.get(key)
internal operator fun JsonElement?.get(i: Int): JsonElement? = (this as? JsonArray)?.getOrNull(i)
