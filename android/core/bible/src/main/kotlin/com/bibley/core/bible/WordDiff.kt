package com.bibley.core.bible

import com.bibley.core.model.Verse
import java.text.Normalizer
import kotlin.math.roundToInt

/** One verse of a diffed chapter: [ranges] are the character ranges of its text that differ; [only] = the other side lacks it. */
data class VerseDiff(val verse: Int, val ranges: List<IntRange>, val only: Boolean = false)

data class ChapterDiff(val a: Map<Int, VerseDiff>, val b: Map<Int, VerseDiff>, val byVerse: Boolean, val total: Int, val changed: Int) {
    val percent: Double get() = if (total > 0) changed * 100.0 / total else 0.0

    /** The chip's number, as the web writes it: "0%", "<1%", "31%". */
    val label: String get() = percent.let { if (it <= 0) "0%" else if (it < 1) "<1%" else "${it.roundToInt()}%" }
}

/**
 * Word differences between two translations of a chapter, ported from bibley-reading.js: a word-level Myers diff that
 * ignores case, punctuation, apostrophes and accents. Verses only one side has are marked whole; when the verse
 * numbering differs the chapter is compared as one passage unless verse-by-verse is about as good.
 */
object WordDiff {
    private val WORD = Regex("[\\p{L}\\p{N}]+(?:['\u2019\u02bc-][\\p{L}\\p{N}]+)*")
    private val MARKS = Regex("\\p{M}+")
    private val JOINERS = Regex("['\u2019\u02bc-]")

    fun keyOf(word: String): String =
        Normalizer.normalize(word, Normalizer.Form.NFD).replace(MARKS, "").lowercase().replace(JOINERS, "")

    private class Word(val range: IntRange, val key: String) { var changed = false }
    private class Line(val verse: Int, val words: List<Word>) { var only = false }

    fun chapters(va: List<Verse>, vb: List<Verse>): ChapterDiff {
        val numsA = va.map { it.number }
        val numsB = vb.map { it.number }
        if (numsA == numsB) return run(va, vb, byVerse = true)
        val setA = numsA.toSet()
        val setB = numsB.toSet()
        val orderAgrees = numsA.filter { it in setB } == numsB.filter { it in setA }
        val per = if (orderAgrees && numsA.any { it in setB }) run(va, vb, byVerse = true) else null
        val whole = run(va, vb, byVerse = false)
        return if (per != null && per.percent - whole.percent <= 10) per else whole
    }

    private fun lines(verses: List<Verse>) = verses.map { v ->
        Line(v.number, WORD.findAll(v.text).map { Word(it.range, keyOf(it.value)) }.toList())
    }

    private fun run(va: List<Verse>, vb: List<Verse>, byVerse: Boolean): ChapterDiff {
        val a = lines(va)
        val b = lines(vb)
        if (byVerse) {
            val mapA = a.associateBy { it.verse }
            val mapB = b.associateBy { it.verse }
            a.forEach { line -> val o = mapB[line.verse]; if (o == null) missing(line) else mark(line.words, o.words) }
            b.forEach { line -> if (line.verse !in mapA) missing(line) }
        } else {
            mark(a.flatMap { it.words }, b.flatMap { it.words })
        }
        val all = (a + b).flatMap { it.words }
        return ChapterDiff(result(va, a), result(vb, b), byVerse, all.size, all.count { it.changed })
    }

    private fun missing(line: Line) { line.only = true; line.words.forEach { it.changed = true } }

    /** Neighbouring changed words (separated only by spaces or punctuation) become one marked run. */
    private fun result(verses: List<Verse>, lines: List<Line>): Map<Int, VerseDiff> =
        lines.indices.associate { i ->
            val line = lines[i]
            val ranges = ArrayList<IntRange>()
            var run: IntRange? = null
            line.words.forEach { w ->
                if (w.changed) run = (run?.first ?: w.range.first)..w.range.last
                else { run?.let { ranges += it }; run = null }
            }
            run?.let { ranges += it }
            verses[i].number to VerseDiff(verses[i].number, ranges, line.only)
        }

    private fun mark(wa: List<Word>, wb: List<Word>) {
        val (ca, cb) = changes(wa.map { it.key }, wb.map { it.key })
        wa.forEachIndexed { i, w -> w.changed = ca[i] }
        wb.forEachIndexed { i, w -> w.changed = cb[i] }
    }

    /** Linear-space Myers: true marks an item that is not part of the common subsequence. */
    fun changes(a: List<String>, b: List<String>): Pair<BooleanArray, BooleanArray> {
        val ca = BooleanArray(a.size) { true }
        val cb = BooleanArray(b.size) { true }
        val stack = ArrayList<IntArray>()
        stack += intArrayOf(0, a.size, 0, b.size)
        while (stack.isNotEmpty()) {
            var (a0, a1, b0, b1) = stack.removeAt(stack.size - 1)
            while (a0 < a1 && b0 < b1 && a[a0] == b[b0]) { ca[a0++] = false; cb[b0++] = false }
            while (a0 < a1 && b0 < b1 && a[a1 - 1] == b[b1 - 1]) { ca[--a1] = false; cb[--b1] = false }
            if (a0 == a1 || b0 == b1) continue
            val s = midSnake(a, a0, a1 - a0, b, b0, b1 - b0)
            var x = s[0]
            var y = s[1]
            while (x < s[2]) { ca[a0 + x] = false; cb[b0 + y] = false; x++; y++ }
            stack += intArrayOf(a0, a0 + s[0], b0, b0 + s[1])
            stack += intArrayOf(a0 + s[2], a1, b0 + s[3], b1)
        }
        return ca to cb
    }

    private fun midSnake(a: List<String>, a0: Int, n: Int, b: List<String>, b0: Int, m: Int): IntArray {
        val max = (n + m + 1) / 2 + 1
        val off = max + 1
        val delta = n - m
        val odd = (delta and 1) != 0
        val vf = IntArray(2 * max + 3)
        val vb = IntArray(2 * max + 3)
        for (d in 0..max) {
            for (k in -d..d step 2) {
                var x = if (k == -d || (k != d && vf[off + k - 1] < vf[off + k + 1])) vf[off + k + 1] else vf[off + k - 1] + 1
                var y = x - k
                val xs = x
                val ys = y
                while (x < n && y < m && a[a0 + x] == b[b0 + y]) { x++; y++ }
                vf[off + k] = x
                if (odd && k >= delta - (d - 1) && k <= delta + (d - 1) && x + vb[off + delta - k] >= n) return intArrayOf(xs, ys, x, y)
            }
            for (k in -d..d step 2) {
                var x = if (k == -d || (k != d && vb[off + k - 1] < vb[off + k + 1])) vb[off + k + 1] else vb[off + k - 1] + 1
                var y = x - k
                val xs = x
                val ys = y
                while (x < n && y < m && a[a0 + n - x - 1] == b[b0 + m - y - 1]) { x++; y++ }
                vb[off + k] = x
                if (!odd && k >= delta - d && k <= delta + d && x + vf[off + delta - k] >= n) return intArrayOf(n - x, m - y, n - xs, m - ys)
            }
        }
        return intArrayOf(0, 0, 0, 0)
    }
}
