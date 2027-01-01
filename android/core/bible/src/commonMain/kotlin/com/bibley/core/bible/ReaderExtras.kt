package com.bibley.core.bible

import com.bibley.core.model.store.BibleyJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/** Data files the web ships at its root and the app bundles under assets/data/ (sections.json, kjv-red-letter.json). */
fun interface BundledFiles { fun open(name: String): ByteArray? }

/** Words of Jesus for one verse: [totalWords] in the KJV text, and word ranges [start, end) that are red. */
data class RedLetter(val totalWords: Int, val ranges: List<IntRange>) {
    val wholeVerse: Boolean get() = ranges.size == 1 && ranges[0].first == 0 && ranges[0].last + 1 >= totalWords
}

/**
 * Section headings (sections.json, BSB headings the web shows over every version) and red letter
 * (kjv-red-letter.json), with the web's rules (bibley-sections.js, bibley-studytools.js).
 */
class ReaderExtras(private val files: BundledFiles) {
    private val sections: JsonArray? by lazy {
        files.open("sections.json")?.let { (BibleyJson.parseToJsonElement(it.decodeToString()) as? JsonObject)?.get("b") as? JsonArray }
    }
    private val red: JsonObject? by lazy { files.open("kjv-red-letter.json")?.let { BibleyJson.parseToJsonElement(it.decodeToString()) as? JsonObject } }

    /** (first verse, heading) pairs for a chapter. The web hides them for the Douay-Rheims Psalms. */
    fun sections(bookIdx: Int, chapter: Int, version: String): List<Pair<Int, String>> {
        if (version == "dra" && bookIdx == 18) return emptyList()
        val ch = ((sections?.getOrNull(bookIdx) as? JsonArray)?.getOrNull(chapter - 1) as? JsonArray) ?: return emptyList()
        return ch.mapNotNull { e ->
            val a = e as? JsonArray ?: return@mapNotNull null
            val v = (a.getOrNull(0) as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null
            v to ((a.getOrNull(1) as? JsonPrimitive)?.content ?: return@mapNotNull null)
        }
    }

    /** Red letter applies to Matthew–Revelation (book index 39..65). */
    fun redLetter(bookIdx: Int, chapter: Int, verse: Int): RedLetter? {
        if (bookIdx !in 39..65) return null
        val a = red?.get("$bookIdx.$chapter.$verse") as? JsonArray ?: return null
        val n = a.map { (it as? JsonPrimitive)?.intOrNull ?: 0 }
        if (n.isEmpty()) return null
        // 17 entries end one word past the verse (John 3:3 says 26 of 25). Stop at the last word instead of losing the range.
        val ranges = (1 until n.size step 2).mapNotNull { i ->
            val end = if (i + 1 < n.size) minOf(n[i + 1], n[0]) else return@mapNotNull null
            if (n[i] < end) n[i] until end else null
        }
        return RedLetter(n[0], ranges)
    }

    companion object {
        private val WORD = Regex("[\\p{L}\\p{N}]+(?:['\u2019\u02bc-][\\p{L}\\p{N}]+)*")

        /**
         * Character ranges of [text] that are red, or null when the word count doesn't match (the web then colours
         * only whole-verse quotes). Trailing punctuation after the last word joins the red span, as on the web.
         */
        fun redSpans(text: String, r: RedLetter): List<IntRange>? {
            val words = WORD.findAll(text).map { it.range }.toList()
            if (words.size != r.totalWords) return null
            return r.ranges.mapNotNull { w ->
                val s = words.getOrNull(w.first) ?: return@mapNotNull null
                val e = words.getOrNull(w.last) ?: return@mapNotNull null
                var end = e.last + 1
                while (end < text.length && !text[end].isWhitespace() && !text[end].isLetterOrDigit()) end++
                s.first until end
            }
        }
    }
}
