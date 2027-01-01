package com.bibley.feature.notebook.data

import com.bibley.core.model.Books

/** A Bible reference: book index, chapter, optional verse and end verse (the web's `{b, c, v, ve}`). */
data class Ref(val b: Int, val c: Int, val v: Int? = null, val ve: Int? = null) {
    val label: String get() = Books[b].name + " " + c + (if (v != null) ":" + v + (if (ve != null) "\u2013" + ve else "") else "")
    /** Verses of a range, as the web passes them to jumpToVerse (at most 60). */
    val verses: List<Int>? get() = if (v != null && ve != null) (v..minOf(ve, v + 59)).toList() else null
}

/** A reference found in text: where it is and what it points to. */
data class FoundRef(val start: Int, val length: Int, val raw: String, val ref: Ref)

/**
 * Verse references in note text, ported from bibley-study-notebook.js (findRefs + bookFrom + ALIAS), so "John 3:16",
 * "1 Cor 13:4-7", "Ps 23" and "Song of Solomon 2:4" become links exactly where the web makes them.
 */
object Refs {
    private fun norm(s: String): String {
        var t = s.lowercase()
        t = Regex("^(iii|ii|i)\\s+").replace(t) { m -> when (m.value.trim()) { "iii" -> "3"; "ii" -> "2"; else -> "1" } }
        t = Regex("^(1st|2nd|3rd)").replace(t) { it.value.substring(0, 1) }
        return t.replace(Regex("[.\\s]"), "")
    }

    private val alias: Map<String, Int> by lazy {
        val m = HashMap<String, Int>()
        Books.all.forEachIndexed { i, b -> m[norm(b.key)] = i; m[norm(b.name)] = i }
        val extra = listOf(
            "ps,pss,psa,psalms,psalm" to "Psalms", "jn,jhn,joh" to "John", "mt,mat,matt" to "Matthew", "mk,mrk,mar" to "Mark", "lk,luk" to "Luke",
            "rm,ro" to "Romans", "phil,php,phl" to "Philippians", "phm,philem,phlm" to "Philemon", "jas,jm" to "James", "dt,deu" to "Deuteronomy",
            "ex,exo" to "Exodus", "gn,ge" to "Genesis", "lv,le" to "Leviticus", "nm,nb" to "Numbers", "jdg,jdgs" to "Judges", "rth,ru" to "Ruth",
            "ezk,eze" to "Ezekiel", "dn" to "Daniel", "jl" to "Joel", "ob" to "Obadiah", "jnh" to "Jonah", "zep" to "Zephaniah", "zec" to "Zechariah",
            "re,rv,revelations" to "Revelation", "sos,song,songofsongs,canticles,sng" to "Song of Solomon", "qoh,ecc" to "Ecclesiastes",
            "pr,prv,prov" to "Proverbs", "1jn,1jo,1jhn" to "1 John", "2jn,2jo" to "2 John", "3jn,3jo" to "3 John", "1pe,1pt" to "1 Peter",
            "2pe,2pt" to "2 Peter", "1th,1thes" to "1 Thessalonians", "2th,2thes" to "2 Thessalonians", "1ti" to "1 Timothy", "2ti" to "2 Timothy",
            "1co" to "1 Corinthians", "2co" to "2 Corinthians", "1sa,1sm" to "1 Samuel", "2sa,2sm" to "2 Samuel", "1ki,1kgs" to "1 Kings",
            "2ki,2kgs" to "2 Kings", "1ch,1chr" to "1 Chronicles", "2ch,2chr" to "2 Chronicles", "est" to "Esther", "jb" to "Job", "ac" to "Acts",
            "hb" to "Hebrews", "tit" to "Titus",
        )
        for ((ks, n) in extra) {
            val i = Books.all.indexOfFirst { it.key == n }
            if (i >= 0) ks.split(",").forEach { m[it] = i }
        }
        m
    }
    private val full by lazy { Books.all.map { norm(it.key) } }

    fun bookFrom(name: String): Int {
        val k = norm(name)
        if (k.isEmpty()) return -1
        alias[k]?.let { return it }
        if (k.replace(Regex("^\\d"), "").length < 3) return -1
        val hits = full.withIndex().filter { it.value.startsWith(k) }.map { it.index }
        return if (hits.size == 1) hits[0] else -1
    }

    private val RX = Regex("((?:[1-3]|I{1,3})\\s?)?([A-Z][a-zA-Z]*\\.?)((?:\\s+of\\s+[A-Z][a-z]+)?)\\s?(\\d{1,3})(?:\\s?:\\s?(\\d{1,3})(?:\\s?[-\\u2013]\\s?(\\d{1,3}))?)?(?![\\d:])")

    fun find(text: String): List<FoundRef> {
        val out = ArrayList<FoundRef>()
        var at = 0
        while (at < text.length) {
            val m = RX.find(text, at) ?: break
            val start = m.range.first
            if (start > 0 && text[start - 1].let { it in 'a'..'z' || it in 'A'..'Z' || it in '0'..'9' }) { at = m.range.last + 1; continue }
            val g = m.groups
            val name = (g[1]?.value ?: "") + g[2]!!.value + (g[3]?.value ?: "")
            val b = bookFrom(name.replace(Regex("\\s+of\\s+", RegexOption.IGNORE_CASE), " of "))
            val c = g[4]!!.value.toInt()
            val v = g[5]?.value?.toInt()
            val ve = g[6]?.value?.toInt()
            at = m.range.last + 1
            if (b < 0 || c < 1 || c > Books[b].chapters) continue
            if (v == null && g[2]!!.value.replace(".", "").length < 3 && g[1] == null) continue
            out += FoundRef(start, m.value.length, m.value, Ref(b, c, v, if (ve != null && v != null && ve > v) ve else null))
        }
        return out
    }

    fun unique(list: List<Ref>): List<Ref> = list.distinct()

    /** My Bible's "type a reference" jump (bibley-features.js parseJump): "john 3", "1 cor 13:4", "Ps 23". */
    fun parseJump(q: String): Ref? {
        val m = Regex("^((?:[123]\\s*)?[a-z][a-z .]*?)\\s*(\\d+)(?:\\s*[:.]\\s*(\\d+))?$", RegexOption.IGNORE_CASE).find(q.trim()) ?: return null
        val n = m.groupValues[1].lowercase().replace(".", "").replace(Regex("\\s+"), " ").trim().replace(Regex("^([123])([a-z])"), "$1 $2")
        if (n.length < 2) return null
        var b = Books.all.indexOfFirst { it.key.lowercase() == n || it.name.lowercase() == n }
        if (b < 0) b = Books.all.indexOfFirst { it.key.lowercase().startsWith(n) || it.name.lowercase().startsWith(n) }
        if (b < 0) return null
        val c = m.groupValues[2].toInt()
        if (c < 1 || c > Books[b].chapters) return null
        return Ref(b, c, m.groupValues[3].takeIf { it.isNotEmpty() }?.toInt())
    }
}
