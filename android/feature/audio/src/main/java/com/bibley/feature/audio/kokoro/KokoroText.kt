package com.bibley.feature.audio.kokoro

/**
 * How Bibley Voice cuts text before it speaks (bibley-voice.js clean / chunks / headSplit): markup and footnote signs
 * out, "John 3:16" read as "John chapter 3 verse 16", pieces of about a sentence (at most ~360 characters), and the
 * first piece split at an early comma so the first sound comes quickly.
 */
object KokoroText {
    private val TAG = Regex("<[^>]+>")
    private val SIGNS = Regex("[\u00b6\u2020\u2021*#_\\[\\]{}|<>]")
    private val DASH = Regex("\u2014|\u2013")
    private val REF = Regex("\\b(\\d?\\s?[A-Z][a-z]+)\\s(\\d+):(\\d+)(?:[-\u2013](\\d+))?")
    private val WS = Regex("\\s+")
    private val PART = Regex("[^.!?;:]+[.!?;:]*[\"'\u201d\u2019)]*\\s*")
    private val HEAD = Regex("[,;:]\\s")

    fun clean(t: String?): String = (t ?: "").replace(TAG, " ").replace(SIGNS, " ").replace(DASH, ", ")
        .replace(REF) { m ->
            val (b, c, v, v2) = m.destructured
            "$b chapter $c verse $v" + if (v2.isNotEmpty()) " to $v2" else ""
        }
        .replace(WS, " ").trim()

    fun chunks(text: String): List<String> {
        val t = clean(text); if (t.isEmpty()) return emptyList()
        val parts = PART.findAll(t).map { it.value }.toList().ifEmpty { listOf(t) }
        val out = mutableListOf<String>()
        var cur = ""
        parts.forEach { s -> if ((cur + s).length > 260 && cur.isNotEmpty()) { out += cur.trim(); cur = "" }; cur += s }
        if (cur.isNotBlank()) out += cur.trim()
        val fin = mutableListOf<String>()
        out.forEach { c0 ->
            var c = c0
            while (c.length > 360) {
                var k = c.lastIndexOf(", ", 300)
                if (k < 120) k = c.lastIndexOf(" ", 300)
                if (k < 60) k = 300
                fin += c.substring(0, k + 1).trim(); c = c.substring(k + 1).trim()
            }
            if (c.isNotEmpty()) fin += c
        }
        return fin
    }

    fun headSplit(t: String): Pair<String, String>? {
        if (t.length <= 80) return null
        var best = -1
        for (m in HEAD.findAll(t)) { if (m.range.first > 70) break; if (m.range.first >= 18) best = m.range.first + 1 }
        if (best < 0) { best = t.lastIndexOf(" ", 55); if (best < 20) return null }
        val a = t.substring(0, best).trim(); val b = t.substring(best).trim()
        return if (a.isNotEmpty() && b.isNotEmpty()) a to b else null
    }

    /** The pieces a list of lines is spoken as: (line index, first piece of its line, text). */
    fun queue(lines: List<String>): List<Triple<Int, Boolean, String>> {
        val q = mutableListOf<Triple<Int, Boolean, String>>()
        lines.forEachIndexed { i, l -> chunks(l).forEachIndexed { k, c -> q += Triple(i, k == 0, c) } }
        if (q.isNotEmpty()) headSplit(q[0].third)?.let { (a, b) -> q[0] = Triple(q[0].first, true, a); q.add(1, Triple(q[0].first, false, b)) }
        return q
    }

    /** Bibley Voice's speed for the reader's rate (bibley-voice.js speed()). */
    fun speed(rate: Double): Float = (rate / 0.95).coerceIn(0.7, 1.5).toFloat()
}
