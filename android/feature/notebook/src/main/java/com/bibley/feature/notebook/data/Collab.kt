package com.bibley.feature.notebook.data

/**
 * Live co-editing's text merge, ported line for line from bibley-collab.js so every device merges the same way:
 * a 3-way merge (diff3) on word tokens. Newer remote text is never overwritten by stale local text; edits in different
 * places both survive; two different edits of the same words keep both (remote first, then ours).
 */
object Collab {
    // a [[note link]], a markdown link target and the inline format tags are single tokens, so a merge never splits them
    private val TOK = Regex(
        "\\[\\[[^\\[\\]\\n]{1,330}]]|]\\([^\\s)]{1,2048}\\)|</?(?:u|color|size|hl|font)(?::[a-z]+)?>|==|~~|\\s+|" +
            "[A-Za-z0-9\\u00c0-\\u024f\\u0370-\\u03ff\\u0400-\\u04ff\\u0590-\\u05ff'\\u2019]+|[\\ud800-\\udbff][\\udc00-\\udfff]|[\\s\\S]",
    )

    fun toks(s: String): List<String> = TOK.findAll(s).map { it.value }.toList()

    /** a[s until e) replaced by [ins]. */
    data class Hunk(val s: Int, var e: Int, val ins: MutableList<String>, val w: Char = 'a')

    fun hunks(a: List<String>, b: List<String>, w: Char = 'a'): List<Hunk> {
        var p = 0; val n = a.size; val m = b.size
        while (p < n && p < m && a[p] == b[p]) p++
        var q = 0
        while (q < n - p && q < m - p && a[n - 1 - q] == b[m - 1 - q]) q++
        val A = a.subList(p, n - q); val B = b.subList(p, m - q)
        val out = ArrayList<Hunk>()
        if (A.isEmpty() && B.isEmpty()) return out
        if (A.isEmpty() || B.isEmpty() || A.size.toLong() * B.size > 4_000_000) { out += Hunk(p, n - q, B.toMutableList(), w); return out }
        val N = A.size; val M = B.size; val W = M + 1
        val L = IntArray((N + 1) * W)
        for (i in N - 1 downTo 0) for (j in M - 1 downTo 0) L[i * W + j] = if (A[i] == B[j]) L[(i + 1) * W + j + 1] + 1 else maxOf(L[(i + 1) * W + j], L[i * W + j + 1])
        var i = 0; var j = 0; var cur: Hunk? = null
        fun flush() { cur?.let { out += it }; cur = null }
        while (i < N || j < M) {
            if (i < N && j < M && A[i] == B[j]) { flush(); i++; j++ }
            else if (j < M && (i >= N || L[i * W + j + 1] >= L[(i + 1) * W + j])) { if (cur == null) cur = Hunk(p + i, p + i, ArrayList(), w); cur!!.ins += B[j]; j++ }
            else { if (cur == null) cur = Hunk(p + i, p + i, ArrayList(), w); cur!!.e = p + i + 1; i++ }
        }
        flush()
        return out
    }

    /** 3-way merge of text (base -> ours, base -> theirs). */
    fun merge3(base: String, ours: String, theirs: String): String {
        if (ours == theirs) return ours
        if (ours == base) return theirs
        if (theirs == base) return ours
        val o = toks(base)
        val all = (hunks(o, toks(ours), 'a') + hunks(o, toks(theirs), 'b'))
            .sortedWith(compareBy<Hunk> { it.s }.thenBy { it.e }.thenBy { if (it.w == 'b') -1 else 1 })
        val out = StringBuilder(); var pos = 0; var k = 0
        fun apply(list: List<Hunk>, s: Int, e: Int): String {
            val r = StringBuilder(); var p = s
            for (h in list) { o.subList(p, h.s).forEach { r.append(it) }; h.ins.forEach { r.append(it) }; p = h.e }
            o.subList(p, e).forEach { r.append(it) }
            return r.toString()
        }
        while (k < all.size) {
            val s = all[k].s; var e = all[k].e
            val grp = arrayListOf(all[k++])
            while (k < all.size && (all[k].s < e || (s == e && all[k].s == e && all[k].e == e))) { e = maxOf(e, all[k].e); grp += all[k++] }
            o.subList(pos, s).forEach { out.append(it) }
            val A = grp.filter { it.w == 'a' }; val B = grp.filter { it.w == 'b' }
            val orig = o.subList(s, e).joinToString("")
            val ta = if (A.isNotEmpty()) apply(A, s, e) else orig
            val tb = if (B.isNotEmpty()) apply(B, s, e) else orig
            if (ta == orig) out.append(tb) else if (tb == orig || ta == tb) out.append(ta)
            else {
                val pa = A.all { it.s == it.e }; val pb = B.all { it.s == it.e }
                if (pa && pb) out.append(apply(B, s, s)).append(apply(A, s, s))
                else out.append(tb).append(if (Regex("\\s$").containsMatchIn(tb) || Regex("^\\s").containsMatchIn(ta) || tb.isEmpty() || ta.isEmpty()) "" else " ").append(ta)
            }
            pos = e
        }
        o.subList(pos, o.size).forEach { out.append(it) }
        return out.toString()
    }

    /** Where a caret at char [pos] in text [a] lands in text [b]. */
    fun mapPos(a: String, b: String, pos: Int): Int {
        if (a == b) return minOf(pos, b.length)
        val ta = toks(a)
        val hs = hunks(ta, toks(b))
        var ca = 0; var cb = 0; var ti = 0
        for (h in hs) {
            while (ti < h.s) { val l = ta[ti].length; if (pos < ca + l) return cb + (pos - ca); ca += l; cb += l; ti++ }
            val dl = ta.subList(h.s, h.e).sumOf { it.length }; val il = h.ins.sumOf { it.length }
            if (pos < ca + dl) return cb + minOf(il, pos - ca)
            if (pos == ca && dl == 0) return cb
            ca += dl; cb += il; ti = h.e
        }
        return minOf(b.length, cb + (pos - ca))
    }

    /** The peer colour hue (bibley-collab.js hue). */
    fun hue(s: String): Int { var h = 7; for (ch in s) h = (h * 31 + ch.code) % 360; return h }
}
