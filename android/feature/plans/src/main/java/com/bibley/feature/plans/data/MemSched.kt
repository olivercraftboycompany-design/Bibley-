package com.bibley.feature.plans.data

import java.text.Normalizer

/** The scheduler lives in core:model (shared with the alphabet quiz); plans keeps calling it by this name. */
typealias MemSched = com.bibley.core.model.memory.MemSched

fun MemSched(clock: PlansClock): MemSched = com.bibley.core.model.memory.MemSched(object : com.bibley.core.model.memory.SchedClock {
    override fun cal(t: Long): java.util.Calendar = clock.cal(t)
    override fun day(t: Long): String = clock.day(t)
})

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
