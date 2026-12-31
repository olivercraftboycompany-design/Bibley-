package com.bibley.feature.plans.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.text.Normalizer

/**
 * The memory-verse scheduler (SM-2 with learning steps): SCHED in bibley-memory-verse.js, ported line for line so a
 * card graded on the phone and on the web lands on the same day. Golden tests replay the web's own code (Node).
 * Cards stay JSON objects; only the scheduler's fields change, so anything else on a card survives.
 */
class MemSched(private val clock: PlansClock) {
    companion object {
        const val MIN = 60_000L
        const val DAY = 86_400_000L
        val LEARN = intArrayOf(1, 10)
        const val RELEARN = 10
        const val EASE0 = 2.5
        const val EASE_MIN = 1.3
        const val MAX_IVL = 3650
        const val MASTERED = 21

        /** Math.round for the values the scheduler sees. */
        fun jsRound(x: Double): Long = Math.floor(x + 0.5).toLong()

        /** String(n) for a JS number. */
        fun jsText(d: Double?): String = when {
            d == null -> "undefined"
            d.isNaN() -> "NaN"
            d == Math.floor(d) && Math.abs(d) < 1e21 -> d.toLong().toString()
            else -> d.toString()
        }

        fun hash(s: String): Long {
            var h = 2166136261L.toInt()
            for (ch in s) { h = h xor ch.code; h *= 16777619 }
            return h.toLong() and 0xffffffffL
        }

        fun fuzz(ivl: Long, seed: String): Long {
            if (ivl < 3) return ivl
            val span = maxOf(if (ivl >= 7) 1L else 0L, jsRound(ivl * 0.05))
            if (span == 0L) return ivl
            return ivl + (hash(seed) % (2 * span + 1)) - span
        }

        fun clampIvl(n: Double): Long = maxOf(1L, minOf(MAX_IVL.toLong(), jsRound(n)))

        internal fun JsonObject.n(k: String): Double? = (this[k] as? JsonPrimitive)?.numberOrNull()
        internal fun Map<String, JsonElement>.n(k: String): Double? = (this[k] as? JsonPrimitive)?.numberOrNull()
        internal fun Map<String, JsonElement>.s(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it.isString }?.content

        /** `x || d` for a numeric field. */
        private fun Map<String, JsonElement>.or(k: String, d: Double): Double = n(k)?.takeIf { it != 0.0 && !it.isNaN() } ?: d
    }

    fun dayStart(t: Long): Long = clock.cal(t).apply {
        set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0)
    }.timeInMillis

    fun addDays(t: Long, n: Long): Long = clock.cal(dayStart(t)).apply { add(java.util.Calendar.DAY_OF_MONTH, n.toInt()) }.timeInMillis
    fun endOfDay(t: Long): Long = addDays(t, 1) - 1
    fun daysBetween(a: Long, b: Long): Long = jsRound((dayStart(b) - dayStart(a)).toDouble() / DAY)
    fun dayKey(t: Long): String = clock.day(t)

    fun fresh(now: Long, id: String): JsonObject = JsonObject(linkedMapOf(
        "id" to JsonPrimitive(id), "state" to JsonPrimitive("new"), "step" to jsNum(0), "ivl" to jsNum(0), "ease" to jsNum(EASE0),
        "reps" to jsNum(0), "lapses" to jsNum(0), "due" to jsNum(now), "last" to jsNum(0),
    ))

    private class C(src: Map<String, JsonElement>) {
        val m = LinkedHashMap(src)
        operator fun set(k: String, v: Double) { m[k] = jsNum(v) }
        operator fun set(k: String, v: Long) { m[k] = jsNum(v) }
        fun state(s: String) { m["state"] = JsonPrimitive(s) }
        fun obj() = JsonObject(m)
    }

    private fun graduate(c: C, now: Long, ivl: Long) { c.state("review"); c["step"] = 0L; c["ivl"] = ivl; c["due"] = addDays(now, ivl) }

    /** options(card, now): the card after Again, Hard, Good, Easy. */
    fun options(card: JsonObject, now: Long): List<JsonObject> {
        val c0 = LinkedHashMap<String, JsonElement>(card)
        if (!c0["state"].truthy()) c0["state"] = JsonPrimitive("new")
        if (!((c0.n("ease") ?: Double.NaN) > 0)) c0["ease"] = jsNum(EASE0)
        val ease0 = c0.n("ease")!!
        val out = List(4) { C(c0).also { c -> c["reps"] = c0.or("reps", 0.0) + 1; c["last"] = now } }
        val st = c0.s("state") ?: (c0["state"] as? JsonPrimitive)?.content ?: "new"
        val step = c0.or("step", 0.0).toInt()
        if (st == "new" || st == "learn") {
            val (a, h, g, e) = out
            a.state("learn"); a["step"] = 0L; a["due"] = now + LEARN[0] * MIN
            h.state("learn"); h["step"] = step.toLong()
            h["due"] = now + jsRound(if (step == 0) jsRound((LEARN[0] + LEARN[1]) / 2.0).toDouble() else LEARN[minOf(step, LEARN.size - 1)] * 1.5) * MIN
            if (step + 1 < LEARN.size) { g.state("learn"); g["step"] = (step + 1).toLong(); g["due"] = now + LEARN[step + 1] * MIN }
            else graduate(g, now, 1)
            e["ease"] = ease0 + 0.15; graduate(e, now, 4)
        } else if (st == "relearn") {
            val ivl0 = clampIvl(c0.or("ivl", 1.0))
            out[0]["due"] = now + RELEARN * MIN; out[0]["step"] = 0L
            out[1]["due"] = now + jsRound(RELEARN * 1.5) * MIN
            graduate(out[2], now, ivl0)
            graduate(out[3], now, clampIvl((ivl0 + 1).toDouble()))
        } else {
            val ivl = maxOf(1.0, c0.or("ivl", 1.0))
            val last = c0.n("last")?.takeIf { it != 0.0 && !it.isNaN() }
            val el = if (last != null) maxOf(0.0, daysBetween(last.toLong(), now).toDouble()) else ivl
            val late = maxOf(0.0, el - ivl); val early = el < ivl
            val ag = out[0]; ag["lapses"] = c0.or("lapses", 0.0) + 1; ag["ease"] = maxOf(EASE_MIN, ease0 - 0.2); ag.state("relearn"); ag["step"] = 0L
            ag["ivl"] = clampIvl(ivl * 0.2); ag["due"] = now + RELEARN * MIN
            val hd = out[1]; hd["ease"] = maxOf(EASE_MIN, ease0 - 0.15)
            val gd = out[2]; val ez = out[3]; ez["ease"] = ease0 + 0.15
            var nh: Double; var ng: Double; var ne: Double
            if (early) {
                val f = maxOf(el, 1.0) / ivl
                nh = ivl; ng = maxOf(ivl, ivl + (ivl * ease0 - ivl) * f); ne = maxOf(ng + 1, ivl + (ivl * ease0 * 1.3 - ivl) * f)
            } else {
                nh = maxOf(ivl + 1, ivl * 1.2 + late / 4)
                ng = maxOf(ivl + 1, (ivl + late / 2) * ease0)
                ne = maxOf(ng + 1, (ivl + late) * ease0 * 1.3)
            }
            val id = jsText(null).let { (card["id"] as? JsonPrimitive)?.content ?: it }
            val reps = jsText(c0.n("reps"))
            val h2 = clampIvl(fuzz(clampIvl(nh), id + "h" + reps).toDouble())
            var g2 = clampIvl(fuzz(clampIvl(ng), id + "g" + reps).toDouble()); if (g2 <= h2 && g2 < MAX_IVL) g2 = h2 + 1
            var e2 = clampIvl(fuzz(clampIvl(ne), id + "e" + reps).toDouble()); if (e2 <= g2 && e2 < MAX_IVL) e2 = g2 + 1
            graduate(hd, now, minOf(h2, MAX_IVL.toLong())); graduate(gd, now, minOf(g2, MAX_IVL.toLong())); graduate(ez, now, minOf(e2, MAX_IVL.toLong()))
        }
        return out.map { it.obj() }
    }

    fun grade(card: JsonObject, g: Int, now: Long): JsonObject = options(card, now)[g.coerceIn(1, 4) - 1]

    fun label(card: JsonObject, now: Long): String {
        val ms = (card.n("due") ?: 0.0) - now
        if ((card["state"] as? JsonPrimitive)?.content == "review") {
            val d = card.n("ivl") ?: 0.0
            if (d < 30) return jsText(d) + "d"
            if (d < 365) return jsText(jsRound(d / 30 * 10) / 10.0) + "mo"
            return jsText(jsRound(d / 365 * 10) / 10.0) + "y"
        }
        if (ms < 3_600_000) return maxOf(1L, jsRound(ms / MIN)).toString() + "m"
        if (ms < DAY) return jsRound(ms / 3_600_000).toString() + "h"
        return jsRound(ms / DAY).toString() + "d"
    }

    fun labels(card: JsonObject, now: Long): List<String> = options(card, now).map { label(it, now) }

    fun isDueToday(card: JsonObject, now: Long): Boolean {
        if (card["del"].truthy()) return false
        val due = card.n("due") ?: return false
        return due <= endOfDay(now)
    }

    /** new, learning, learned (review under 21 days) or mastered. */
    fun kind(card: JsonObject): String {
        val st = (card["state"] as? JsonPrimitive)?.content
        return if (st == "review") (if ((card.n("ivl") ?: 0.0) >= MASTERED) "mastered" else "learned") else if (st == "new") "new" else "learning"
    }
}

/** TXT in bibley-memory-verse.js: word splitting, typed-answer checking, first letters and fill-in blanks. */
object MemText {
    private const val WORD = "A-Za-z0-9\u00c0-\u024f"
    private val WS = Regex("[\\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+")

    fun words(t: String?): List<String> = (t ?: "").trim { it.isWhitespace() || it == '\u00a0' || it == '\ufeff' }.split(WS).filter { it.isNotEmpty() }

    fun norm(w: String?): String {
        var s = (w ?: "").lowercase()
        s = Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("[\u0300-\u036f]"), "")
        return s.replace(Regex("[\u2019\u2018'`]"), "").replace(Regex("[^a-z0-9\u00c0-\u024f]+"), "")
    }

    fun toks(t: String?): List<String> = words((t ?: "").replace("&", " and ").replace(Regex("[\u2014\u2013-]+"), " ")).map(::norm).filter { it.isNotEmpty() }

    fun close1(a: String, b: String): Boolean {
        if (a == b) return true
        if (minOf(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false
        var i = 0; var j = 0; var e = 0
        while (i < a.length && j < b.length) {
            if (a[i] == b[j]) { i++; j++; continue }
            if (++e > 1) return false
            if (a.length > b.length) i++ else if (b.length > a.length) j++ else {
                if (a.getOrNull(i + 1) == b[j] && a[i] == b.getOrNull(j + 1)) { i += 2; j += 2; continue }
                i++; j++
            }
        }
        return e + (a.length - i) + (b.length - j) <= 1
    }

    data class Result(val pct: Int, val ok: List<Boolean>, val hit: Int, val total: Int, val extra: Int)

    fun compare(target: String, typed: String): Result {
        val t = toks(target); val y = toks(typed); val m = t.size; val n = y.size
        val dp = Array(m + 1) { IntArray(n + 1) }
        for (i in m - 1 downTo 0) for (j in n - 1 downTo 0) dp[i][j] = if (close1(t[i], y[j])) dp[i + 1][j + 1] + 1 else maxOf(dp[i + 1][j], dp[i][j + 1])
        val ok = BooleanArray(m); var i = 0; var j = 0
        while (i < m && j < n) { if (close1(t[i], y[j])) { ok[i] = true; i++; j++ } else if (dp[i + 1][j] >= dp[i][j + 1]) i++ else j++ }
        val hit = ok.count { it }; val extra = maxOf(0, n - hit)
        val pct = if (m > 0) maxOf(0L, MemSched.jsRound(100.0 * (hit - extra * 0.5) / m)).toInt() else 0
        return Result(minOf(100, pct), ok.toList(), hit, m, extra)
    }

    fun suggest(pct: Int): Int = if (pct >= 100) 4 else if (pct >= 90) 3 else if (pct >= 70) 2 else 1

    private val FIRST = Regex("^([^$WORD]*)([$WORD])[$WORD'\u2019-]*([\\s\\S]*)$")
    fun firstLetters(t: String): String = words(t).joinToString(" ") { w ->
        val m = FIRST.find(w) ?: return@joinToString w
        m.groupValues[1] + m.groupValues[2] + m.groupValues[3].replace(Regex("[$WORD]"), "")
    }

    fun hideOrder(n: Int, seed0: String?): IntArray {
        val seed = if (seed0.isNullOrEmpty()) "x" else seed0
        var s = 0L; for (ch in seed) s = (s * 31 + ch.code) and 0xffffffffL
        if (s == 0L) s = 1
        var x = s.toInt()
        fun r(): Double {
            x = x xor (x shl 13); x = x xor (x ushr 17); x = x xor (x shl 5)
            return (x.toLong() and 0xffffffffL) / 4294967296.0
        }
        val idx = IntArray(n) { it }
        for (k in n - 1 downTo 1) { val j = Math.floor(r() * (k + 1)).toInt(); val t = idx[k]; idx[k] = idx[j]; idx[j] = t }
        return idx
    }

    fun hiddenSet(text: String, frac: Double, seed: String): Set<Int> {
        val ws = words(text); val n = ws.count { norm(it).isNotEmpty() }; val ord = hideOrder(ws.size, seed)
        val want = MemSched.jsRound(n * frac).toInt(); val out = LinkedHashSet<Int>(); var c = 0
        var i = 0
        while (i < ord.size && c < want) { if (norm(ws[ord[i]]).isNotEmpty()) { out += ord[i]; c++ }; i++ }
        return out
    }
}
