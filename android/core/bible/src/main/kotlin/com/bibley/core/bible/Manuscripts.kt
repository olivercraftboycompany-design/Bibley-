package com.bibley.core.bible

import com.bibley.core.model.Chapter
import com.bibley.core.model.Verse
import com.bibley.core.model.store.BibleyJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** One Hebrew or Greek word with its Strong's number (0 = none, so there is no dictionary entry to open). */
data class OriginalWord(val text: String, val strong: Int)

/**
 * The original-language texts offered as Compare versions (bibley-deepstudy.js, web 10.4): the web's own data files,
 * `{"<bookIdx>": [[ "word|strong word|strong", … per verse ], … per chapter ]}`. Definitions are never written here:
 * a tapped word opens its Strong's dictionary entry by [strongId].
 */
object Manuscripts {
    const val HEBREW = "hebmss"
    const val GREEK = "grkmss"

    private val FILES = mapOf(
        HEBREW to listOf(0..5 to "hebrew-ot-strongs-1.json", 6..14 to "hebrew-ot-strongs-2.json",
            15..24 to "hebrew-ot-strongs-3.json", 25..38 to "hebrew-ot-strongs-4.json"),
        GREEK to listOf(39..50 to "greek-nt-strongs-1.json", 51..65 to "greek-nt-strongs-2.json"),
    )
    private const val EDGE = "\\s.,;:!\u00b7\u00b6\u2014\u2013\u2019'\"()-"
    private val EDGES = Regex("^[$EDGE]+|[$EDGE]+$")

    fun isManuscript(version: String): Boolean = version in FILES
    fun isRtl(version: String): Boolean = version == HEBREW
    /** The text's language, for "are these two comparable": null for ordinary translations (use the catalog's). */
    fun language(version: String): String? = when (version) { HEBREW -> "he"; GREEK -> "grc"; else -> null }
    fun credit(version: String): String? = when (version) {
        HEBREW -> "Open Scriptures Hebrew Bible / WLC \u00b7 CC BY 4.0"
        GREEK -> "Robinson-Pierpont Byzantine Textform 2018 \u00b7 public domain"
        else -> null
    }
    fun strongId(version: String, strong: Int): String = (if (version == HEBREW) "H" else "G") + strong

    /** The data file holding this book, or null when the text doesn't cover it (Hebrew = OT, Greek = NT). */
    fun fileFor(version: String, bookIdx: Int): String? = FILES[version]?.firstOrNull { bookIdx in it.first }?.second

    /** Without the punctuation around it (the card's title). */
    fun bare(word: String): String = word.replace(EDGES, "")

    fun wordsOf(line: String): List<OriginalWord> = line.split(Regex("\\s+")).map { token ->
        val i = token.lastIndexOf('|')
        if (i <= 0) OriginalWord(token, 0) else OriginalWord(token.substring(0, i), token.substring(i + 1).toIntOrNull() ?: 0)
    }.filter { bare(it.text).isNotEmpty() }

    /** verse number -> words, for one chapter of a parsed data file. */
    fun chapterWords(file: JsonObject, bookIdx: Int, chapter: Int): Map<Int, List<OriginalWord>> {
        val verses = (file[bookIdx.toString()] as? JsonArray)?.getOrNull(chapter - 1) as? JsonArray ?: return emptyMap()
        val out = LinkedHashMap<Int, List<OriginalWord>>()
        verses.forEachIndexed { i, el ->
            val words = wordsOf((el as? JsonPrimitive)?.takeIf { it.isString }?.content.orEmpty())
            if (words.isNotEmpty()) out[i + 1] = words
        }
        return out
    }

    /** The chapter as plain text: words joined by single spaces (so word offsets can be recomputed). */
    fun chapter(version: String, bookIdx: Int, chapter: Int, words: Map<Int, List<OriginalWord>>): Chapter =
        Chapter(version, bookIdx, chapter, words.map { (n, w) -> Verse(n, w.joinToString(" ") { it.text }) })

    fun parse(bytes: ByteArray): JsonObject = requireNotNull(BibleyJson.parseToJsonElement(String(bytes, Charsets.UTF_8)) as? JsonObject) { "manuscript-file-bad" }
}
