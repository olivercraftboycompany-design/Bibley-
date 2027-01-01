package com.bibley.feature.scroll

import com.bibley.core.model.Books
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull
import java.util.Calendar
import java.util.TimeZone

/** One verse card (the web's card._item in bibley-scroll.js). */
data class ScrollItem(
    val bookIdx: Int,
    val chapter: Int,
    val verseNum: Int,
    val verses: List<Int>,
    val ref: String,
    val text: String,
    val version: String,
    val note: String? = null,
    val wisdom: Boolean = false,
) {
    /** The web's keyOf(): "John-3-16", or "Proverbs-3-5.6" for a range. Part of saved data: never change it. */
    val key: String get() = Books[bookIdx].key + "-" + chapter + "-" + (if (verses.size > 1) verses.joinToString(".") else verseNum.toString())

    /** The web's record(): the value stored under [key] in likes and verse bookmarks. */
    fun record(now: Long): JsonObject {
        val m = linkedMapOf<String, JsonElement>(
            "ref" to JsonPrimitive(ref), "bookIdx" to JsonPrimitive(bookIdx), "chapter" to JsonPrimitive(chapter),
            "verseNum" to JsonPrimitive(verseNum), "text" to JsonPrimitive(text), "version" to JsonPrimitive(version), "added" to JsonPrimitive(now),
        )
        if (verses.size > 1) {
            m["verses"] = JsonArray(verses.map(::JsonPrimitive)); m["verseEnd"] = JsonPrimitive(verses.last()); m["range"] = JsonPrimitive(true)
        }
        return JsonObject(m)
    }
}

/** A row of the Liked verses list. */
data class LikedVerse(val key: String, val ref: String, val text: String, val bookIdx: Int?, val chapter: Int?, val verseNum: Int?, val added: Long)

private fun parse(raw: String?): JsonObject =
    runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())

private fun encode(o: JsonObject): String = BibleyJson.encodeToString(JsonElement.serializer(), o)

/**
 * Likes (bibley_likes_v1) and verse bookmarks (bibley_vbm_v1): objects of verseKey -> record. Only the touched entry
 * is added or removed; every other entry, and any field this code does not know, is written back as it was.
 */
class ScrollStore(private val kv: KvStore, private val clock: () -> Long = System::currentTimeMillis) {
    private val lock = Mutex()

    fun likedKeys(): Flow<Set<String>> = kv.observe(WebKeys.LIKES).map { parse(it).keys }
    fun markedKeys(): Flow<Set<String>> = kv.observe(WebKeys.VERSE_BOOKMARKS).map { parse(it).keys }

    /** Newest first, like the web's likedSheet(). */
    fun liked(): Flow<List<LikedVerse>> = kv.observe(WebKeys.LIKES).map(::decodeLiked)

    /** The liked verses as feed cards (the Liked chip), newest first. */
    suspend fun likedItems(): List<ScrollItem> {
        val all = parse(kv.get(WebKeys.LIKES))
        return decodeLiked(kv.get(WebKeys.LIKES)).mapNotNull { x ->
            val o = all[x.key] as? JsonObject ?: return@mapNotNull null
            val b = x.bookIdx?.takeIf { it in Books.all.indices } ?: return@mapNotNull null
            val c = x.chapter ?: return@mapNotNull null
            val v = x.verseNum ?: return@mapNotNull null
            val verses = (o["verses"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.intOrNull }?.takeIf { it.isNotEmpty() } ?: listOf(v)
            val version = (o["version"] as? JsonPrimitive)?.takeIf { it.isString }?.content ?: "kjv"
            ScrollItem(b, c, v, verses, x.ref, x.text, version)
        }
    }

    /** Returns true when the verse is liked afterwards. [force] only ever likes (double tap). */
    suspend fun toggleLike(item: ScrollItem, force: Boolean = false): Boolean = lock.withLock {
        val all = parse(kv.get(WebKeys.LIKES))
        val has = item.key in all
        if (has && force) return@withLock true
        val next = if (has) all - item.key else all + (item.key to item.record(clock()))
        kv.put(WebKeys.LIKES, encode(JsonObject(next)))
        !has
    }

    suspend fun toggleMark(item: ScrollItem): Boolean = lock.withLock {
        val all = parse(kv.get(WebKeys.VERSE_BOOKMARKS))
        val has = item.key in all
        val next = if (has) all - item.key else all + (item.key to item.record(clock()))
        kv.put(WebKeys.VERSE_BOOKMARKS, encode(JsonObject(next)))
        !has
    }

    suspend fun removeLike(key: String) = lock.withLock {
        kv.put(WebKeys.LIKES, encode(JsonObject(parse(kv.get(WebKeys.LIKES)) - key)))
    }

    private fun decodeLiked(raw: String?): List<LikedVerse> = parse(raw).mapNotNull { (key, v) ->
        val o = v as? JsonObject ?: return@mapNotNull null
        fun str(n: String) = (o[n] as? JsonPrimitive)?.takeIf { it.isString }?.content.orEmpty()
        fun int(n: String) = (o[n] as? JsonPrimitive)?.intOrNull
        LikedVerse(key, str("ref"), str("text"), int("bookIdx"), int("chapter"), int("verseNum"), (o["added"] as? JsonPrimitive)?.longOrNull ?: 0L)
    }.sortedByDescending { it.added }
}

/** One Daily dose of wisdom passage (assets/scroll/wisdom.json, a copy of DATA in bibley-wisdom.js). */
data class Passage(val ref: String, val text: String, val note: String) {
    companion object {
        fun parseList(json: String): List<Passage> = (BibleyJson.parseToJsonElement(json) as JsonArray).map { e ->
            val o = e as JsonObject
            fun s(n: String) = (o[n] as? JsonPrimitive)?.content.orEmpty()
            Passage(s("ref"), s("text"), s("note"))
        }

        /** Day number of the local calendar date (days since 1970-01-01), as the web's dayNum(). */
        fun dayNumber(nowMillis: Long, zone: TimeZone = TimeZone.getDefault()): Long {
            val local = Calendar.getInstance(zone).apply { timeInMillis = nowMillis }
            val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
                clear(); set(local.get(Calendar.YEAR), local.get(Calendar.MONTH), local.get(Calendar.DAY_OF_MONTH))
            }
            return Math.floorDiv(utc.timeInMillis, 86_400_000L)
        }

        /** The web's pick(): the passage of the day. */
        fun today(all: List<Passage>, day: Long): Passage? {
            if (all.isEmpty()) return null
            val size = all.size.toLong()
            fun gcd(a: Long, b: Long): Long = if (b == 0L) a else gcd(b, a % b)
            var step = 53L
            while (gcd(step, size) != 1L) step++
            return all[Math.floorMod(day * step + 11, size).toInt()]
        }
    }
}
