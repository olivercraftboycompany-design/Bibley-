package com.bibley.feature.plans.data

import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * The older Memorize tool (bibley-studio.js memorize / memoryList), used when Memory verses are off in Settings.
 * Data: bibley_memorize_v1 {v:1, verses:{key: {ref, text, version, bookIdx, chapter, verseNum, added, level, best, tries, …}}}.
 */
object OldMemorize {
    val LEVELS = listOf("Read it", "A few hidden", "Half hidden", "Most hidden", "First letters", "All hidden")

    data class Verse(val key: String, val ref: String, val text: String, val version: String, val bookIdx: Int?, val chapter: Int?, val verseNum: Int?,
                     val raw: JsonObject = JsonObject(emptyMap())) {
        val level get() = raw.int("level") ?: 0
        val best get() = raw.int("best") ?: 0
        val tries get() = raw.int("tries") ?: 0
        val added get() = raw.long("added") ?: 0
        val practiced get() = raw.long("practiced") ?: 0
    }

    fun keyOf(ref: String, key: String? = null) = key ?: ("ref:" + ref.replace(Regex("\\s+"), "_"))

    fun all(raw: String?): JsonObject { val d = objOf(raw); return if (d["verses"] is JsonObject) d else JsonObject(mapOf("v" to JsonPrimitive(1), "verses" to JsonObject(emptyMap()))) }

    fun list(raw: String?): List<Verse> {
        val vs = all(raw)["verses"] as JsonObject
        return vs.mapNotNull { (k, v) -> (v as? JsonObject)?.let { from(k, it) } }
            .sortedByDescending { (it.raw.long("practiced")?.takeIf { p -> p != 0L } ?: it.raw.long("added") ?: 0) }
    }

    fun from(k: String, o: JsonObject) = Verse(k, o.str("ref") ?: "", o.str("text") ?: "", o.str("version") ?: "", o.int("bookIdx"), o.int("chapter"), o.int("verseNum"), o)

    suspend fun get(kv: KvStore, key: String): Verse? = ((all(kv.get(PlanKeys.MEMORIZE_OLD))["verses"] as JsonObject)[key] as? JsonObject)?.let { from(key, it) }

    /** memPut(d, patch). */
    suspend fun put(kv: KvStore, d: Verse, patch: Map<String, JsonElement>, now: Long): Verse {
        val all = all(kv.get(PlanKeys.MEMORIZE_OLD)); val vs = all["verses"] as JsonObject
        val cur = vs[d.key] as? JsonObject ?: JsonObject(buildMap {
            put("ref", JsonPrimitive(d.ref)); put("text", JsonPrimitive(d.text)); put("version", JsonPrimitive(d.version))
            d.bookIdx?.let { put("bookIdx", JsonPrimitive(it)) }; d.chapter?.let { put("chapter", JsonPrimitive(it)) }; d.verseNum?.let { put("verseNum", JsonPrimitive(it)) }
            put("added", JsonPrimitive(now)); put("level", JsonPrimitive(0)); put("best", JsonPrimitive(0)); put("tries", JsonPrimitive(0))
        })
        val next = cur.edit {
            put("text", JsonPrimitive(d.text.ifEmpty { cur.str("text") ?: "" })); put("ref", JsonPrimitive(d.ref.ifEmpty { cur.str("ref") ?: "" }))
            putAll(patch)
        }
        kv.put(PlanKeys.MEMORIZE_OLD, all.edit { this["verses"] = vs.edit { this[d.key] = next }; this["v"] = JsonPrimitive(1) }.encode())
        return from(d.key, next)
    }

    suspend fun remove(kv: KvStore, key: String) {
        val all = all(kv.get(PlanKeys.MEMORIZE_OLD)); val vs = all["verses"] as JsonObject
        kv.put(PlanKeys.MEMORIZE_OLD, all.edit { this["verses"] = vs.edit { remove(key) } }.encode())
    }

    fun words(t: String) = t.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    fun norm(w: String) = w.lowercase().replace(Regex("[\u2019']"), "").replace(Regex("[^a-z0-9]"), "")

    private fun rng(seed: Long): () -> Double {
        var s = (seed and 0xffffffffL).let { if (it == 0L) 1L else it }
        return {
            s = s xor ((s shl 13) and 0xffffffffL); s = s and 0xffffffffL
            s = s xor (s ushr 17); s = s xor ((s shl 5) and 0xffffffffL); s = s and 0xffffffffL
            s / 4294967296.0
        }
    }

    fun hideOrder(n: Int, seedStr: String): IntArray {
        var s = 0L; for (ch in seedStr) s = (s * 31 + ch.code) and 0xffffffffL
        val r = rng(if (s == 0L) 1 else s); val idx = IntArray(n) { it }
        for (i in n - 1 downTo 1) { val j = Math.floor(r() * (i + 1)).toInt(); val t = idx[i]; idx[i] = idx[j]; idx[j] = t }
        return idx
    }

    /** One shown word: [pre], the hidden core (null when shown) with its blank text, [post]. */
    data class Word(val text: String, val pre: String = "", val core: String? = null, val blank: String = "", val post: String = "")

    fun masked(text: String, level: Int, seed: String): List<Word> {
        val ws = words(text); val n = ws.size; val ord = hideOrder(n, seed)
        val frac = listOf(0.0, .25, .5, .75, 1.0, 1.0)[level]; val hidden = ord.take(jsRound(n * frac).toInt()).toSet()
        return ws.mapIndexed { i, w ->
            if (i !in hidden) return@mapIndexed Word(w)
            val m = Regex("^([^A-Za-z0-9]*)([A-Za-z0-9][\\s\\S]*?)([^A-Za-z0-9]*)$").find(w)
            val pre = m?.groupValues?.get(1) ?: ""; val core = m?.groupValues?.get(2)?.ifEmpty { null } ?: w; val post = m?.groupValues?.get(3) ?: ""
            val blank = if (level == 4) core.take(1) + "_".repeat(maxOf(1, minOf(8, core.length - 1))) else "_".repeat(maxOf(2, minOf(10, core.length)))
            Word(w, pre, core, blank, post)
        }
    }

    data class Score(val pct: Int, val ok: BooleanArray, val hit: Int, val total: Int)

    fun score(target: String, typed: String): Score {
        val t = words(target).map(::norm).filter { it.isNotEmpty() }; val y = words(typed).map(::norm).filter { it.isNotEmpty() }
        val m = t.size; val n = y.size; val dp = Array(m + 1) { IntArray(n + 1) }
        for (i in m - 1 downTo 0) for (j in n - 1 downTo 0) dp[i][j] = if (t[i] == y[j]) dp[i + 1][j + 1] + 1 else maxOf(dp[i + 1][j], dp[i][j + 1])
        val ok = BooleanArray(m); var i = 0; var j = 0
        while (i < m && j < n) { if (t[i] == y[j]) { ok[i] = true; i++; j++ } else if (dp[i + 1][j] >= dp[i][j + 1]) i++ else j++ }
        val hit = ok.count { it }; val extra = maxOf(0, n - hit)
        val pct = if (m > 0) maxOf(0L, jsRound(100.0 * (hit - extra * .5) / m)).toInt() else 0
        return Score(minOf(100, pct), ok, hit, m)
    }

    fun message(pct: Int) = if (pct >= 90) "You've got it memorized!" else if (pct >= 70) "So close. One more try?" else if (pct >= 40) "Good start. Practise a step back and try again." else "Keep going. Go back a step or two and say it out loud."
}
