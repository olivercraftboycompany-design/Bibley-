package com.bibley.feature.ai

import com.bibley.core.model.Books
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import java.text.Normalizer
import kotlin.math.exp

/*
 * Bibley 3.0's dictionaries and its question classifier (bibley-offline-assistant.js): the router model
 * (question-router.json), Strong's cards, English words (Webster's 1913 + the KJV-to-Strong's index in
 * strongs-transliterations.json), transliterated words, Hebrew / Greek script and the original words of a verse
 * (hebrew-ot-strongs-N.json / greek-nt-strongs-N.json + kjv-strongs-N.json). Same files as the web, read through
 * [Bibley3Data.json]. Platform-free.
 */

internal fun JsonElement?.s(): String = (this as? JsonPrimitive)?.content.orEmpty()
internal fun JsonElement?.i(): Int = (this as? JsonPrimitive)?.intOrNull ?: (this as? JsonPrimitive)?.content?.toDoubleOrNull()?.toInt() ?: 0
internal fun JsonElement?.a(): JsonArray = this as? JsonArray ?: JsonArray(emptyList())
internal fun JsonElement?.o(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())

/** A router verdict (classify()). */
internal data class B3Class(val label: String, val p: Double)

/** The web's file index (IDX) and the helpers every answer uses. */
internal object B3 {
    val HEB_FILES = listOf(Triple(0, 5, "hebrew-ot-strongs-1.json"), Triple(6, 14, "hebrew-ot-strongs-2.json"), Triple(15, 24, "hebrew-ot-strongs-3.json"), Triple(25, 38, "hebrew-ot-strongs-4.json"))
    val GRK_FILES = listOf(Triple(39, 50, "greek-nt-strongs-1.json"), Triple(51, 65, "greek-nt-strongs-2.json"))
    val WEB_FILES = listOf("a" to "webster-dictionary-1.json", "deceit" to "webster-dictionary-2.json", "influence" to "webster-dictionary-3.json",
        "prussian" to "webster-dictionary-4.json", "tuck" to "webster-dictionary-5.json")
    val LEX_MAX = mapOf("H" to 8674, "G" to 5624)
    const val RLI = "\u2067"; const val PDI = "\u2069"
    val HEB_RE = Regex("[\u05D0-\u05EA]")
    val GRK_RE = Regex("[\u0370-\u03FF\u1F00-\u1FFF]")
    val FAMOUS = listOf("John 3:16", "1 John 4:8", "1 Corinthians 13:4", "1 Corinthians 13:13", "Romans 5:8", "Genesis 1:1", "John 1:1", "Psalms 23:1", "Romans 3:24",
        "Ephesians 2:8", "Hebrews 11:1", "Matthew 5:6", "Romans 1:17", "Galatians 5:22", "Deuteronomy 6:4", "Psalms 136:1", "Micah 6:8", "Genesis 15:6", "Isaiah 53:5", "Matthew 6:33")

    fun heb(s: String) = RLI + s + PDI
    fun q(t: String) = "\u201c$t\u201d"
    fun cap(s: String) = if (s.isEmpty()) s else s.substring(0, 1).uppercase() + s.substring(1)
    fun joinAnd(a: List<String>) = if (a.size <= 1) a.firstOrNull().orEmpty() else a.dropLast(1).joinToString(", ") + " and " + a.last()
    fun joinOr(a: List<String>) = if (a.size <= 1) a.firstOrNull().orEmpty() else a.dropLast(1).joinToString(", ") + " or " + a.last()
    fun numWord(n: Int) = listOf("no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve").getOrNull(n) ?: n.toString()
    fun niceRef(r: String) = r.replace(Regex("^Psalms (\\d+:)"), "Psalm $1")
    fun bookName(b: Int): String = Books.all.getOrNull(b)?.key.orEmpty()
    fun langLabel(b: Int) = if (b < 39) "Hebrew" else "Greek"
    fun <T> pick(list: List<T>, k: Int): T = list[Math.abs(k) % list.size]
    fun stripPunct(w: String) = w.replace(Regex("[,.;:\u00b7\u0387\u037e!?\u2019\u02bc()\\[\\]\"]+$"), "").replace(Regex("^[(\"\\[]+"), "")
    fun firstSense(def: String) = def.replace(Regex("^[\\s;,:]+"), "").replace(Regex("\\s+"), " ").trim()
    fun quoteShort(v: B3Verse, max: Int = 220): String {
        val t = v.text
        if (t.length <= max) return q(t)
        return q(t.substring(0, max).replace(Regex("[,;:]?\\s+\\S*$"), "") + "\u2026")
    }

    /** parseStrongs(): "H430" → ("H", 430) within the dictionary's range. */
    fun parseStrongs(id: String): Pair<String, Int>? {
        val m = Regex("^\\s*([HhGg])\\s?0*(\\d{1,4})[a-z]?\\s*$").find(id) ?: return null
        val p = m.groupValues[1].uppercase(); val n = m.groupValues[2].toInt()
        return if (n > 0 && n <= LEX_MAX.getValue(p)) p to n else null
    }

    fun hcons(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("[^\u05D0-\u05EA]"), "")
        .replace('\u05DA', '\u05DB').replace('\u05DD', '\u05DE').replace('\u05DF', '\u05E0').replace('\u05E3', '\u05E4').replace('\u05E5', '\u05E6')
    fun gnorm(s: String): String = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD).replace(Regex("[\u0300-\u036f\u0342-\u0345]"), "")
        .replace('\u03c2', '\u03c3').replace(Regex("[^\u03b1-\u03c9]"), "")
    private val TN = listOf("ch" to "h", "kh" to "h", "sh" to "s", "tz" to "s", "ts" to "s", "ph" to "f", "th" to "t", "c" to "s", "q" to "k", "ow" to "o", "uw" to "u", "iy" to "i", "ee" to "i", "oo" to "u", "w" to "v", "j" to "y")
    fun tnorm(s0: String): String {
        var s = Normalizer.normalize(s0.lowercase(), Normalizer.Form.NFD).replace(Regex("[\u0300-\u036f]"), "")
            .replace(Regex("[\u02bc\u02bd'`\u2019\u2018\u02be\u02bf\\-\\s.]"), "").replace(Regex("[^a-z]"), "")
        TN.forEach { (a, b) -> s = s.replace(a, b) }
        return s.replace(Regex("(.)\\1+"), "$1")
    }

    /** shortGloss(e) on a lexicon entry. */
    fun shortGloss(e: LexEntry): String {
        val k = e.kjv.split(Regex("[,;]")).map { it.replace(Regex("\\[[^\\]]*\\]|\\([^)]*\\)|\\bX\\b|\\+|-$"), "").replace(Regex("\\s+"), " ").trim() }.filter { it.isNotEmpty() && it.length < 30 }
        return k.firstOrNull() ?: e.def.split(Regex("[;,]"))[0].replace(Regex("[{}]"), "").trim().take(40)
    }
    fun cleanDef(e: LexEntry) = firstSense(e.def.replace(Regex("[{}]"), ""))
    fun lemmaShown(p: String, e: LexEntry) = if (p == "H") heb(e.lemma) else e.lemma

    private val KJV_IRREG = mapOf("begat" to "beget", "spake" to "speak", "saith" to "say", "hath" to "have", "doth" to "do", "art" to "be", "wast" to "be", "shew" to "show",
        "shewed" to "show", "knew" to "know", "slew" to "slay", "smote" to "smite", "bare" to "bear", "brake" to "break", "gat" to "get", "wist" to "wit", "trow" to "trow", "durst" to "dare", "clave" to "cleave")
    private val SUFFIX = listOf("eth" to "", "eth" to "e", "est" to "", "est" to "e", "ies" to "y", "es" to "", "s" to "", "ed" to "", "ed" to "e", "ing" to "", "ing" to "e", "edst" to "", "ly" to "", "ness" to "", "iness" to "y")
    fun lemmas(w: String): List<String> {
        val out = mutableListOf(w); KJV_IRREG[w]?.let { out += it }
        SUFFIX.forEach { (suf, rep) -> if (w.length - suf.length >= 3 && w.endsWith(suf)) out += w.dropLast(suf.length) + rep }
        return out.distinct()
    }
    fun enStem(w: String) = w.lowercase().replace(Regex("(eth|est|ed|ing|es|s)$"), "")

    /** tagsOf(): the KJV2006 line's {english|nums} tags. */
    fun tagsOf(tagged: String?): List<Pair<String, List<Int>>> =
        Regex("\\{([^|}]+)\\|([\\d/]+)\\}").findAll(tagged.orEmpty()).map { it.groupValues[1] to it.groupValues[2].split('/').mapNotNull { n -> n.toIntOrNull() } }.toList()

    // ---------------- the router (question-router.json): a hashed bag-of-words linear classifier ----------------

    class Router(val labels: List<String>, val nb: Int, val scale: Double, val bias: DoubleArray, val w: ByteArray, val books: Set<String>)

    fun router(j: JsonElement): Router {
        val o = j.o()
        return Router(o["labels"].a().map { it.s() }, o["nb"].i(), (o["scale"] as? JsonPrimitive)?.content?.toDouble() ?: 0.0,
            o["bias"].a().map { (it as JsonPrimitive).content.toDouble() }.toDoubleArray(), java.util.Base64.getDecoder().decode(o["w"].s()), o["books"].a().map { it.s() }.toSet())
    }

    fun fnv(s: String): Long {
        var h = 0x811c9dc5L
        for (b in s.toByteArray(Charsets.UTF_8)) { h = h xor (b.toLong() and 0xff); h = (h * 0x01000193L) and 0xffffffffL }
        return h
    }

    fun rtoks(s0: String, books: Set<String>): List<String> {
        val s = s0.lowercase().replace(Regex("\\b[hg]\\s?\\d{1,4}\\b"), " zstrongs ").replace(Regex("[\u0590-\u05ff]+"), " zheb ").replace(Regex("[\u0370-\u03ff\u1f00-\u1fff]+"), " zgrk ")
        val t = Regex("[a-z']+|\\d+").findAll(s).map { it.value }.toList()
        return t.mapIndexed { i, w0 ->
            if (w0.all { it.isDigit() }) "<n>" else { val w = w0.replace("'", ""); if (w in books && i + 1 < t.size && t[i + 1].all { it.isDigit() }) "<book>" else w }
        }
    }

    fun classify(rt: Router, q: String): B3Class {
        val t = rtoks(q, rt.books)
        val f = mutableListOf("b:" + (t.firstOrNull() ?: ""), "len:" + minOf(t.size, 8))
        t.forEach { f += "u:$it" }
        for (i in 0 until t.size - 1) f += "bi:" + t[i] + "_" + t[i + 1]
        val k = rt.labels.size
        val s = rt.bias.copyOf()
        val seen = HashSet<Long>()
        f.forEach { x -> val h = fnv(x) % rt.nb; if (seen.add(h)) for (j in 0 until k) s[j] += rt.w[(h * k + j).toInt()] * rt.scale }
        val mx = s.max()
        val e = s.map { exp(it - mx) }
        var best = 0
        for (j in 1 until k) if (s[j] > s[best]) best = j
        return B3Class(rt.labels[best], e[best] / e.sum())
    }

    // ---------------- question parsing (route / targetWord / defineTerm) ----------------

    val STRONGS_RE = Regex("\\b(?:strong'?s\\s*(?:number\\s*|no\\.?\\s*|#\\s*)?)?([HhGg])\\s?0*(\\d{1,4})[a-z]?\\b")
    val BARE_STRONGS_RE = Regex("\\bstrong'?s\\s*(?:number\\s*|no\\.?\\s*|#\\s*)?0*(\\d{1,4})\\b", RegexOption.IGNORE_CASE)
    val LANG_RE = Regex("\\b(hebrew|greek|aramaic|original(?:\\s+language)?|interlinear|strong'?s|lexicon|underlying|originally)\\b", RegexOption.IGNORE_CASE)
    val THIS_RE = Regex("\\b(this|that|the)\\s+(verse|passage)\\b|\\bhere\\b|\\bin it\\b", RegexOption.IGNORE_CASE)
    val FILLER = Regex("\\b(read|show|open|quote|recite|look up|go to|give|me|please|kjv|the|text|of|what|does|do|is|say|says|can|you|verse|chapter|whats|what's|it|to|for|in|tell|about)\\b", RegexOption.IGNORE_CASE)
    fun langOf(q: String) = if (Regex("\\bgreek\\b", RegexOption.IGNORE_CASE).containsMatchIn(q)) "G" else if (Regex("\\b(hebrew|aramaic)\\b", RegexOption.IGNORE_CASE).containsMatchIn(q)) "H" else ""
    fun hasVerseNum(q: String) = Regex("\\d+\\s*:\\s*\\d+").containsMatchIn(q)
    /** What's left of [q] once its references and filler words are gone (empty: a plain look-up). */
    fun refRest(q: String) = q.replace(Regex("\\b([123]|i{1,3}|first|second|third)?\\s*[a-z]+\\.?\\s*\\d{1,3}(\\s*:\\s*\\d{1,3}(\\s*[-\u2013\u2014]\\s*\\d{1,3})?)?", RegexOption.IGNORE_CASE), " ")
        .replace(FILLER, " ").replace(Regex("[^a-z]+", RegexOption.IGNORE_CASE), "")

    private val BIBLE_WORDS = ("bible biblical scripture scriptures verse verses chapter testament gospel gospels god god's lord jesus jesus' christ christ's messiah holy spirit ghost " +
        "prophet prophets prophecy apostle apostles disciple disciples parable parables psalm psalms proverb sin sins sinner grace salvation saved faith gospel heaven hell " +
        "angel angels satan devil demon demons pharisee pharisees sadducees sabbath covenant israel israelites hebrews jew jews jewish gentile gentiles temple tabernacle " +
        "ark church baptism baptized resurrection crucifixion cross crucified resurrected repent repentance righteous righteousness redemption atonement trinity " +
        "pray prayer prayers worship tithe commandment commandments law creation eden flood exodus passover pentecost revelation apocalypse rapture antichrist " +
        "adam eve cain abel noah abraham abram sarah isaac rebekah jacob esau joseph moses aaron miriam joshua caleb gideon samson ruth naomi boaz samuel saul david " +
        "goliath jonathan solomon elijah elisha isaiah jeremiah ezekiel daniel jonah job esther mordecai nehemiah ezra hosea micah malachi mary martha lazarus " +
        "peter simon andrew james john matthew thomas judas paul saul barnabas timothy titus silas stephen philip nicodemus zacchaeus pilate herod caiaphas " +
        "jerusalem bethlehem nazareth galilee egypt babylon canaan jordan sinai zion judah judea samaria pharaoh goliath nebuchadnezzar lot jezebel ahab hezekiah " +
        "beatitudes sermon mount lord's eucharist communion apostles' kjv nativity christmas easter crucify blessed amen hallelujah").split(" ").filter { it.isNotEmpty() }.toSet()

    fun isBibleQ(q: String, onScreen: String?, hasRefs: Boolean, books: Set<String>): Boolean {
        if (hasRefs) return true
        if (onScreen != null && Regex("\\b(this|that|these|the)\\s+(verse|passage|chapter)\\b|\\bhere\\b|\\bit\\s+mean", RegexOption.IGNORE_CASE).containsMatchIn(q)) return true
        return Regex("[a-z']+").findAll(q.lowercase()).any { m -> val w = m.value.replace(Regex("'s$"), ""); w in BIBLE_WORDS || m.value in BIBLE_WORDS || w in books }
    }

    fun targetWord(q: String): String {
        val s = q.lowercase().replace(Regex("[?!.]+$"), "")
        val res = listOf(
            "\\b(?:greek|hebrew|aramaic|original)\\s+(?:word|term)?\\s*(?:for|behind|of|used for)\\s+[\"\u201c']?([a-z' -]+?)[\"\u201d']?\\s+(?:in|at|from)\\s+(?:[123]\\s*)?[a-z]+\\.?\\s*\\d",
            "\\bwhat\\s+(?:greek|hebrew)\\s+word\\s+is\\s+(?:used\\s+)?(?:for|behind)\\s+[\"\u201c']?([a-z' -]+?)[\"\u201d']?(?:\\s+(?:in|at)\\b|$)",
            "\\bwhat\\s+does\\s+[\"\u201c']?([a-z' -]+?)[\"\u201d']?\\s+mean\\s+in\\s+(?:the\\s+)?(?:greek|hebrew|original)?\\s*(?:of\\s+|in\\s+)?(?:[123]\\s*)?[a-z]+\\.?\\s*\\d",
            "\\b(?:greek|hebrew)\\s+(?:word\\s+)?(?:for|of)\\s+[\"\u201c']?([a-z' -]+?)[\"\u201d']?$",
            "\\bwhat\\s+is\\s+(?:the\\s+)?(?:greek|hebrew)\\s+(?:word\\s+)?for\\s+[\"\u201c']?([a-z' -]+?)[\"\u201d']?$",
            "\\bwhat\\s+is\\s+[\"\u201c']?([a-z' -]+?)[\"\u201d']?\\s+in\\s+(?:greek|hebrew)$",
            "\\bhow\\s+do\\s+you\\s+say\\s+[\"\u201c']?([a-z' -]+?)[\"\u201d']?\\s+in\\s+(?:greek|hebrew)$",
            "^(?:define|meaning of)\\s+(?:the\\s+word\\s+)?[\"\u201c']?([a-z' -]+?)[\"\u201d']?\\s+(?:in|at)\\s+(?:[123]\\s*)?[a-z]+\\.?\\s*\\d")
        val m = res.firstNotNullOfOrNull { Regex(it).find(s) } ?: return ""
        val w = m.groupValues[1].replace(Regex("^(?:(?:the|a|an|word)\\s+)+"), "").trim()
        return if (w.isNotEmpty() && w.split(" ").size <= 3 && !Regex("^(this|that|it|here)$").matches(w)) w else ""
    }

    fun defineTerm(q: String): String {
        val s = q.trim().replace(Regex("[?!.]+$"), ""); val low = s.lowercase()
        val ic = RegexOption.IGNORE_CASE
        val res = listOf(
            "\\bwhat\\s+(?:does|do|did|is)\\s+(?:the\\s+)?(?:word\\s+|term\\s+|name\\s+)?[\"\u201c']?(.+?)[\"\u201d']?\\s+(?:mean|means|stand for)\\b",
            "\\bwhat'?s\\s+[\"\u201c']?(.+?)[\"\u201d']?\\s+mean\\b",
            "\\bdefine\\s+(?:the\\s+)?(?:word\\s+|term\\s+)?[\"\u201c']?(.+?)[\"\u201d']?$",
            "\\b(?:meaning|definition)\\s+of\\s+(?:the\\s+)?(?:word\\s+|term\\s+)?[\"\u201c']?(.+?)[\"\u201d']?$",
            "^[\"\u201c']?(.+?)[\"\u201d']?\\s+(?:meaning|definition|defined)$",
            "\\b(?:explain|look up)\\s+the\\s+(?:word|term)\\s+[\"\u201c']?(.+?)[\"\u201d']?$",
            "^dictionary:?\\s+(.+)$", "^what(?:'s|s| is| are)\\s+(?:a|an)\\s+([a-z-]+)$", "^what(?:'s|s| is)\\s+([a-z-]+)$", "^translate\\s+(.+?)\\s+(?:to|into)\\s+(?:greek|hebrew)$")
        val m = res.firstNotNullOfOrNull { Regex(it, ic).find(s) }
        var w = m?.groupValues?.get(1) ?: if (low.split(Regex("\\s+")).size <= 2) s else ""
        w = w.replace(Regex("\\s+in\\s+(the\\s+)?(bible|scripture|kjv|greek|hebrew|english|the original)$", ic), "").replace(Regex("^(the|a|an)\\s+", ic), "").replace(Regex("[\"\u201c\u201d]"), "").trim()
        return if (w.isNotEmpty() && w.split(Regex("\\s+")).size <= 4) w else ""
    }

    /** bibley-local-ai.js findByReference(): every reference in free text (any case), chapter-only refs as verses 1-6. */
    data class Found(val b: Int, val c: Int, val v1: Int, val v2: Int, val chapterOnly: Boolean)
    private val FIND_REF = Regex("\\b(?:([123]|(?:iii|ii|i|first|second|third)(?=\\s))\\s*)?(song\\s+of\\s+(?:solomon|songs)|[a-z]+)\\.?\\s*(\\d{1,3})(?:\\s*:\\s*(\\d{1,3})(?:\\s*[-\u2013\u2014]\\s*(\\d{1,3}))?)?(?![\\d:])", RegexOption.IGNORE_CASE)
    private val NOT_BOOKS = setOf("i", "is", "in", "on", "at", "a", "an", "am", "so", "me", "re", "to", "of", "or", "be", "by", "he", "do")
    fun findRefs(q: String): List<Found> {
        val out = ArrayList<Found>()
        var from = 0
        while (true) {
            val m = FIND_REF.find(q, from) ?: break
            val pfx = m.groupValues[1]; val name = m.groupValues[2]
            var b = if (pfx.isNotEmpty()) Books.indexOf("$pfx $name") else -1
            if (b < 0 && name.lowercase() !in NOT_BOOKS) b = Books.indexOf(name)
            if (b < 0) { from = m.range.first + m.value.lowercase().indexOf(name.lowercase(), pfx.length) + name.length; continue }
            from = m.range.last + 1
            val c = m.groupValues[3].toInt()
            val hasV = m.groupValues[4].isNotEmpty()
            if (!hasV && name.length < 3) continue
            if (c < 1 || c > Books[b].chapters) continue
            var v1 = if (hasV) m.groupValues[4].toInt() else 1
            var v2 = m.groupValues[5].toIntOrNull() ?: if (hasV) v1 else 6
            if (v2 < v1) { val x = v1; v1 = v2; v2 = x }
            out += Found(b, c, v1, minOf(v2, v1 + 11), !hasV)
        }
        return out
    }
}
