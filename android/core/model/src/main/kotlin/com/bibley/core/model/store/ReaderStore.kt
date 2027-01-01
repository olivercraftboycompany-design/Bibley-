package com.bibley.core.model.store

import com.bibley.core.model.Books
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull

/** Highlight key exactly as the web builds it: `${BOOKS[i][0]}-${chapter}-${verse}`, e.g. "Song of Solomon-2-4". */
fun verseKey(bookIdx: Int, chapter: Int, verse: Int): String = "${Books[bookIdx].key}-$chapter-$verse"

data class Highlight(val key: String, val color: String, val bookIdx: Int?, val chapter: Int?, val verse: Int?, val raw: JsonObject)
data class ChapterBookmark(val bookIdx: Int, val chapter: Int, val added: Long?, val raw: JsonObject)
data class ReadingPosition(val bookIdx: Int, val chapter: Int, val version: String?, val verse: Int?, val at: Long = 0)

private fun JsonObject.int(name: String): Int? = (this[name] as? JsonPrimitive)?.intOrNull
private fun JsonObject.long(name: String): Long? = (this[name] as? JsonPrimitive)?.longOrNull
private fun JsonObject.str(name: String): String? = (this[name] as? JsonPrimitive)?.takeIf { it.isString }?.content

/**
 * Highlights (bible_highlights_v2): an object of verseKey -> {color, text, ref, bookIdx, chapter, verseNum, bookName, added}.
 * Entries are kept as JSON objects so fields this code does not know (added later on the web) survive a native write.
 */
class HighlightsRepository(private val kv: KvStore) {
    fun observe(): Flow<Map<String, Highlight>> = kv.observe(WebKeys.HIGHLIGHTS).map(::decode)
    suspend fun all(): Map<String, Highlight> = decode(kv.get(WebKeys.HIGHLIGHTS))

    suspend fun set(bookIdx: Int, chapter: Int, verse: Int, color: String?, text: String, now: Long) {
        val key = verseKey(bookIdx, chapter, verse)
        kv.edit(WebKeys.HIGHLIGHTS) { raw ->
            val obj = parseObject(raw).toMutableMap()
            if (color == null) obj.remove(key) else {
                val name = Books[bookIdx].name
                val previous = obj[key] as? JsonObject ?: JsonObject(emptyMap())
                obj[key] = JsonObject(previous + mapOf(
                    "color" to JsonPrimitive(color), "text" to JsonPrimitive(text), "ref" to JsonPrimitive("$name $chapter:$verse"),
                    "bookIdx" to JsonPrimitive(bookIdx), "chapter" to JsonPrimitive(chapter), "verseNum" to JsonPrimitive(verse),
                    "bookName" to JsonPrimitive(name), "added" to JsonPrimitive(now),
                ))
            }
            JsonObject(obj).text()
        }
    }

    private fun decode(raw: String?): Map<String, Highlight> = parseObject(raw).mapNotNull { (k, v) ->
        val o = v as? JsonObject ?: return@mapNotNull null
        val color = o.str("color") ?: return@mapNotNull null
        k to Highlight(k, color, o.int("bookIdx"), o.int("chapter"), o.int("verseNum"), o)
    }.toMap()
}

/** Chapter bookmarks (bible_bookmarks_v2): an array of {bookIdx, chapter, bookName, added}. */
class BookmarksRepository(private val kv: KvStore) {
    fun observe(): Flow<List<ChapterBookmark>> = kv.observe(WebKeys.BOOKMARKS).map(::decode)
    suspend fun all(): List<ChapterBookmark> = decode(kv.get(WebKeys.BOOKMARKS))

    suspend fun toggle(bookIdx: Int, chapter: Int, now: Long): Boolean {
        var on = false
        kv.edit(WebKeys.BOOKMARKS) { raw ->
            val arr = parseArray(raw).toMutableList()
            val i = arr.indexOfFirst { val o = it as? JsonObject; o?.int("bookIdx") == bookIdx && o.int("chapter") == chapter }
            on = i < 0
            if (on) arr += JsonObject(mapOf("bookIdx" to JsonPrimitive(bookIdx), "chapter" to JsonPrimitive(chapter),
                "bookName" to JsonPrimitive(Books[bookIdx].name), "added" to JsonPrimitive(now)))
            else arr.removeAt(i)
            JsonArray(arr).text()
        }
        return on
    }

    private fun decode(raw: String?): List<ChapterBookmark> = parseArray(raw).mapNotNull {
        val o = it as? JsonObject ?: return@mapNotNull null
        ChapterBookmark(o.int("bookIdx") ?: return@mapNotNull null, o.int("chapter") ?: return@mapNotNull null, o.long("added"), o)
    }
}

/** Verse bookmarks / liked verses (bibley_vbm_v1): verseKey -> {ref, bookIdx, chapter, verseNum, text, version, added}. */
class VerseBookmarksRepository(private val kv: KvStore) {
    fun observe(): Flow<Set<String>> = kv.observe(WebKeys.VERSE_BOOKMARKS).map { parseObject(it).keys }
}

/** Reading position (bible_last_pos_v1) and the chosen versions (bible_version_a_v1 / _b_v1), as the web keeps them. */
class ReadingPositionRepository(private val kv: KvStore) {
    fun observe(): Flow<ReadingPosition?> = kv.observe(WebKeys.LAST_POSITION).map(::decode)
    suspend fun get(): ReadingPosition? = decode(kv.get(WebKeys.LAST_POSITION))

    /** Same rule as the web's rememberPosition: keep the saved verse only while the chapter is unchanged. */
    suspend fun save(bookIdx: Int, chapter: Int, version: String, verse: Int?, now: Long) {
        kv.edit(WebKeys.LAST_POSITION) { raw ->
            val old = parseObject(raw)
            val keepVerse = verse ?: if (old.int("bookIdx") == bookIdx && old.int("chapter") == chapter) old.int("verse") else null
            val m = old.toMutableMap()
            m["bookIdx"] = JsonPrimitive(bookIdx)
            m["chapter"] = JsonPrimitive(chapter)
            m["version"] = JsonPrimitive(version)
            m["t"] = JsonPrimitive(now)
            if (keepVerse != null) m["verse"] = JsonPrimitive(keepVerse) else m.remove("verse")
            JsonObject(m).text()
        }
    }

    suspend fun versionA(): String? = kv.get(WebKeys.VERSION_A)
    suspend fun versionB(): String? = kv.get(WebKeys.VERSION_B)
    suspend fun setVersions(a: String, b: String) { kv.put(WebKeys.VERSION_A, a); kv.put(WebKeys.VERSION_B, b) }

    private fun decode(raw: String?): ReadingPosition? {
        val o = parseObject(raw)
        val b = o.int("bookIdx") ?: return null
        if (b !in Books.all.indices) return null
        return ReadingPosition(b, o.int("chapter") ?: 1, o.str("version"), o.int("verse"), o.long("t") ?: 0)
    }
}
