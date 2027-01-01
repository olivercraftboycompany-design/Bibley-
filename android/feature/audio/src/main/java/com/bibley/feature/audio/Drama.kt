package com.bibley.feature.audio

import com.bibley.core.model.Verse

/** One spoken line of the Audio Bible: the verse it belongs to (its index in the chapter), who speaks it, the words. */
data class DramaLine(val verseIdx: Int, val verse: Int, val speaker: String, val text: String)

/**
 * The dramatised Audio Bible (bibley-drama.js): one voice reads narration and every character, and the bar shows who
 * is speaking, worked out on the device from quotation marks and "X said" (no network). The same rules and names as
 * the web so the label and its colour match.
 */
object Drama {
    private val CAST = listOf("God", "Jesus", "Angel of the LORD", "Angel", "Gabriel", "Satan", "Serpent", "Moses", "Aaron", "Abraham", "Isaac", "Jacob", "Joseph", "Pharaoh", "David", "Solomon", "Saul",
        "Elijah", "Isaiah", "Jeremiah", "Job", "John the Baptist", "Peter", "John", "Thomas", "Judas", "Paul", "Pilate", "Nicodemus", "Eve", "Sarah", "Rebekah", "Rachel", "Miriam", "Deborah",
        "Ruth", "Naomi", "Hannah", "Esther", "Elizabeth", "Mary", "Mary Magdalene", "Martha", "Crowd", "Disciples", "Pharisees", "Israelites")
    private val ALIAS = mapOf("lord" to "God", "the lord" to "God", "yahweh" to "God", "jehovah" to "God", "lord god" to "God", "the lord god" to "God", "the father" to "God", "jesus christ" to "Jesus", "christ" to "Jesus",
        "simon peter" to "Peter", "cephas" to "Peter", "the serpent" to "Serpent", "the devil" to "Satan", "devil" to "Satan", "the angel" to "Angel", "an angel" to "Angel", "the crowd" to "Crowd", "the people" to "Crowd",
        "the multitude" to "Crowd", "the disciples" to "Disciples", "the pharisees" to "Pharisees", "abram" to "Abraham", "sarai" to "Sarah", "pontius pilate" to "Pilate")
    private const val NT = 39
    private const val SAYS = "said|says|answered|asked|replied|cried|called|spoke|told|commanded|prayed|shouted|declared|saying|answering"
    private val STOP = Regex("^(And|Then|But|When|So|Now|He|She|They|It|The|This|That|There|Behold|Therefore|Truly|Verily|Again|Also|After|Yet|For|Jews|Some|Many|One|Others|All|His|Her|Their|Lord)$")
    private val GOD = Regex("\\b(the LORD|LORD God|the Lord GOD|God|Yahweh|Jehovah)\\b[^\"\u201c]{0,40}\\b(said|says|spoke|called|answered|commanded)\\b")
    private val NAMED = Regex("\\b([A-Z][a-z]+(?: [A-Z][a-z]+)?)[^.\"\u201c]{0,24}\\b($SAYS)\\b[^\"\u201c]{0,40}$")
    private val AFTER = Regex("\\b($SAYS) ([A-Z][a-z]+)\\b")
    private val CROWD = Regex("^(Some|Many|Others|All|They|People|Multitude)$")
    private val QUOTE = Regex("[\u201c\"]([^\u201d\"]{2,})[\u201d\"]?")
    private val WORDY = Regex("[A-Za-z0-9\u00c0-\u024f]")
    private val WS = Regex("\\s+")

    fun canon(name: String, bookIdx: Int): String {
        val n = name.replace(WS, " ").trim(); if (n.isEmpty()) return ""
        val l = n.lowercase().replace(Regex("[.:]+$"), "")
        if ((l == "lord" || l == "the lord") && bookIdx in NT..42) return "Jesus"
        ALIAS[l]?.let { return it }
        CAST.firstOrNull { it.lowercase() == l }?.let { return it }
        return if (n.length > 40) n.substring(0, 40) else n
    }

    fun guessSpeaker(before: String, bookIdx: Int): String {
        val b = if (before.length > 160) before.substring(before.length - 160) else before
        if (GOD.containsMatchIn(b)) return "God"
        NAMED.find(b)?.let { m ->
            val words = m.groupValues[1].split(" ")
            val n = words.filterNot { STOP.matches(it) }.joinToString(" ")
            if (CROWD.matches(words.last())) return "Crowd"
            if (n.isNotEmpty() && !STOP.matches(n)) return canon(n, bookIdx)
        }
        AFTER.find(b)?.let { return canon(it.groupValues[2], bookIdx) }
        return ""
    }

    /** A chapter (from verse index [from]) as spoken lines; neighbours with the same speaker in one verse are merged. */
    fun linesOf(verses: List<Verse>, bookIdx: Int, from: Int = 0): List<DramaLine> {
        val out = mutableListOf<DramaLine>()
        var last = ""
        for (vi in from until verses.size) {
            val v = verses[vi]
            val t = v.text
            fun add(sp: String, s0: String) { val s = s0.replace(WS, " ").trim(); if (s.isNotEmpty() && WORDY.containsMatchIn(s)) out += DramaLine(vi, v.number, sp, s) }
            var pos = 0
            for (m in QUOTE.findAll(t)) {
                val sp = guessSpeaker(t.substring(0, m.range.first), bookIdx).ifEmpty { if (pos == 0 && m.range.first < 3) last else "" }
                add("", t.substring(pos, m.range.first)); add(sp, m.value); if (sp.isNotEmpty()) last = sp
                pos = m.range.last + 1
            }
            add("", t.substring(pos))
        }
        val merged = mutableListOf<DramaLine>()
        out.forEach { l -> val p = merged.lastOrNull(); if (p != null && p.verseIdx == l.verseIdx && p.speaker == l.speaker) merged[merged.lastIndex] = p.copy(text = p.text + " " + l.text) else merged += l }
        return merged
    }

    private val COLORS = longArrayOf(0xFFC97B63, 0xFF6F9FCF, 0xFF7FB58A, 0xFFB38FCF, 0xFFD0A24F, 0xFF5FB3AD, 0xFFCF7F9F, 0xFF8FA0C9, 0xFFA8B765, 0xFFC98F5F)

    /** FNV-1a over UTF-16 units, as the web's hash(). */
    internal fun hash(s: String): Long {
        var h = 2166136261L.toInt()
        for (ch in s) { h = h xor ch.code; h *= 16777619 }
        return h.toLong() and 0xFFFFFFFFL
    }

    /** The speaker's dot colour (ARGB), or null for the narrator (the web's --ink-faint). */
    fun colorOf(name: String): Long? = when {
        name.isEmpty() || name == "Narrator" -> null
        name == "God" -> 0xFFD4B36A
        name == "Jesus" -> 0xFFD9675F
        else -> COLORS[(hash(name) % COLORS.size).toInt()]
    }
}
