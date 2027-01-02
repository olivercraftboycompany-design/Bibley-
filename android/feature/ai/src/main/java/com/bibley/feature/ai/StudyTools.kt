package com.bibley.feature.ai

import com.bibley.core.model.Books
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/*
 * Study tools (bibley-studytools.js): word study (KJV with Strong's numbers), cross-references, Fathers on this verse and
 * the two commentaries. Same data files, same prefs key. Platform-free.
 */

/** bibley_study_v1: {words, xref, fathers, red, comm}, all on by default; unknown fields survive. */
class StudyPrefs(private val kv: KvStore) {
    data class Prefs(val words: Boolean = true, val xref: Boolean = true, val fathers: Boolean = true, val red: Boolean = true, val comm: Boolean = true)

    suspend fun get(): Prefs {
        val o = runCatching { BibleyJson.parseToJsonElement(kv.get(KEY) ?: "{}") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())
        fun b(k: String) = (o[k] as? JsonPrimitive)?.takeIf { !it.isString }?.content?.toBooleanStrictOrNull() ?: true
        return Prefs(b("words"), b("xref"), b("fathers"), b("red"), b("comm"))
    }

    /** bibley_fathers_v1 {fathers, summa}: the library switches (both default on). */
    suspend fun library(): Pair<Boolean, Boolean> {
        val o = runCatching { BibleyJson.parseToJsonElement(kv.get(FATHERS_KEY) ?: "{}") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())
        fun off(k: String) = (o[k] as? JsonPrimitive)?.content == "false"
        return !off("fathers") to !off("summa")
    }

    companion object { const val KEY = "bibley_study_v1"; const val FATHERS_KEY = "bibley_fathers_v1" }
}

/** A verse the tools are opened on. [bookIdx] 0-based, KJV numbering. */
data class StudyVerse(val bookIdx: Int, val chapter: Int, val verse: Int, val version: String = "kjv") {
    val ref: String get() = refOf(bookIdx, chapter, verse)
}

fun refOf(b: Int, c: Int, v: Int = 0, v2: Int = 0): String {
    if (b !in Books.all.indices) return ""
    return Books[b].displayName + " " + c + (if (v > 0) ":" + v + (if (v2 > v) "\u2013$v2" else "") else "")
}

/** One word of a KJV verse; [nums] are its Strong's numbers (empty for an untagged word). */
data class TaggedPiece(val text: String, val nums: List<Int>)

/** Lexicon entry: [lemma, translit, pronunciation, definition, kjv renderings, derivation]. */
data class LexEntry(val id: String, val lemma: String, val translit: String, val pron: String, val def: String, val kjv: String, val der: String) {
    val hebrew: Boolean get() = id.startsWith("H")
}

/** Concordance: how often the word appears and the verse ids (book+1)*1e6 + chapter*1e3 + verse. */
data class Concordance(val count: Int, val verseIds: List<Int>)

data class XrefItem(val b: Int, val c: Int, val v: Int, val v2: Int, val label: String)

data class CommentarySection(val v1: Int, val v2: Int, val head: String, val paras: List<CommPara>)
sealed interface CommPara { data class Text(val t: String) : CommPara; data class Bold(val b: String, val t: String) : CommPara; data class Head(val t: String) : CommPara }
data class CommentaryChapter(val intro: List<String>, val outline: List<Pair<String, String>>, val sections: List<CommentarySection>)

/** A passage citing a verse: Church Fathers (kind "f") or the Summa (kind "s"). */
data class FatherCite(val kind: String, val work: String, val section: Int, val para: Int, val excerpt: String,
                      val part: String = "", val question: String = "", val article: Int = 0)

object StudyText {
    private val TAG = Regex("\\{([^|}]*)\\|([^}]*)\\}")

    /** The KJV2006 line "In the {beginning|7225} {God|430}…" as pieces (untagged text kept as is). */
    fun tagged(raw: String): List<TaggedPiece> {
        val out = ArrayList<TaggedPiece>()
        var last = 0
        TAG.findAll(raw).forEach { m ->
            if (m.range.first > last) out += TaggedPiece(raw.substring(last, m.range.first), emptyList())
            out += TaggedPiece(m.groupValues[1], m.groupValues[2].split('/').mapNotNull { it.trim().toIntOrNull() })
            last = m.range.last + 1
        }
        if (last < raw.length) out += TaggedPiece(raw.substring(last), emptyList())
        return out
    }

    /** bibley-deepstudy.js wordsOf(): "בְּרֵאשִׁית|7225 …" → (word, number). */
    fun mssWords(line: String): List<TaggedPiece> = line.split(Regex("\\s+")).mapNotNull { t ->
        val i = t.lastIndexOf('|')
        val w = if (i <= 0) t else t.substring(0, i)
        val n = if (i <= 0) 0 else t.substring(i + 1).toIntOrNull() ?: 0
        if (stripPunct(w).isEmpty()) null else TaggedPiece(w, if (n > 0) listOf(n) else emptyList())
    }

    fun stripPunct(w: String): String = w.replace(Regex("^[\\s.,;:!\\u00b7\\u00b6\\u2014\\u2013\\u2019'\"()-]+|[\\s.,;:!\\u00b7\\u00b6\\u2014\\u2013\\u2019'\"()-]+$"), "")

    /** bibley-studytools.js greekXlit: drops the acute accent. */
    fun greekXlit(s: String): String = java.text.Normalizer.normalize(java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD).replace("\u0301", ""), java.text.Normalizer.Form.NFC)

    /** The concordance's verse list: base-36 deltas. */
    fun concIds(packed: String): List<Int> {
        var prev = 0
        return packed.split(',').mapNotNull { s -> s.trim().takeIf { it.isNotEmpty() }?.toIntOrNull(36)?.let { prev += it; prev } }
    }

    fun vidRef(n: Int) = Triple(n / 1_000_000 - 1, (n / 1000) % 1000, n % 1000)

    /** bibley-studytools.js parseXr: "42.1.1-3", "1.2.3-1.4.5" (chapter ranges), "19.3.19". */
    fun parseXr(s: String): XrefItem? {
        val parts = s.split('-')
        val a = parts[0].split('.').mapNotNull { it.toIntOrNull() }
        if (a.size != 3) return null
        val (b, c, v) = a
        val z = parts.getOrNull(1)
        var v2 = 0
        var label = refOf(b, c, v)
        if (z != null) {
            val q = z.split('.').mapNotNull { it.toIntOrNull() }
            v2 = when {
                q.size == 1 -> q[0]
                q.size == 2 && q[0] == c -> q[1]
                else -> -1
            }
            label = if (v2 > 0) refOf(b, c, v, v2) else refOf(b, c, v) + "\u2013" + when (q.size) {
                2 -> "${q[0]}:${q[1]}"
                3 -> if (q[0] in Books.all.indices) Books[q[0]].displayName + " ${q[1]}:${q[2]}" else z
                else -> z
            }
        }
        if (b !in Books.all.indices) return null
        return XrefItem(b, c, v, v2, label)
    }

    fun lexEntry(id: String, e: JsonElement?): LexEntry? {
        val a = e as? JsonArray ?: return null
        fun s(i: Int) = (a.getOrNull(i) as? JsonPrimitive)?.content.orEmpty()
        return LexEntry(id, s(0), s(1), s(2), s(3).replace(Regex("^[\\s;,:]+"), ""), s(4), s(5))
    }

    fun commentary(ch: JsonObject?, intro: JsonArray?): CommentaryChapter {
        val introP = intro?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty()
        val outline = (ch?.get("o") as? JsonArray).orEmpty().mapNotNull { r ->
            val x = r as? JsonArray ?: return@mapNotNull null
            (x.getOrNull(0) as? JsonPrimitive)?.content.orEmpty() to (x.getOrNull(1) as? JsonPrimitive)?.content.orEmpty()
        }
        val secs = (ch?.get("s") as? JsonArray).orEmpty().mapNotNull { r ->
            val x = r as? JsonArray ?: return@mapNotNull null
            val v1 = (x.getOrNull(0) as? JsonPrimitive)?.intOrNull ?: 0
            val v2 = (x.getOrNull(1) as? JsonPrimitive)?.intOrNull ?: v1
            val head = (x.getOrNull(2) as? JsonPrimitive)?.content?.takeIf { it.isNotBlank() }
                ?: if (v1 == 0) "Introduction" else "Verse $v1" + if (v2 > v1) "\u2013$v2" else ""
            val paras = (x.getOrNull(3) as? JsonArray).orEmpty().mapNotNull { p ->
                when (p) {
                    is JsonPrimitive -> CommPara.Text(p.content)
                    is JsonArray -> {
                        val a0 = (p.getOrNull(0) as? JsonPrimitive)?.content.orEmpty()
                        val a1 = (p.getOrNull(1) as? JsonPrimitive)?.content.orEmpty()
                        if (a0 == "h") CommPara.Head(a1) else CommPara.Bold(a0, a1)
                    }
                    else -> null
                }
            }
            CommentarySection(v1, v2, head, paras)
        }
        return CommentaryChapter(introP, outline, secs)
    }

    fun fatherCites(list: JsonArray?, fathersOn: Boolean, summaOn: Boolean): Pair<List<FatherCite>, Int> {
        val arr = list.orEmpty()
        val more = (arr.lastOrNull() as? JsonPrimitive)?.intOrNull ?: 0
        val out = arr.mapNotNull { e ->
            val x = e as? JsonArray ?: return@mapNotNull null
            fun s(i: Int) = (x.getOrNull(i) as? JsonPrimitive)?.content.orEmpty()
            fun n(i: Int) = (x.getOrNull(i) as? JsonPrimitive)?.intOrNull ?: 0
            when (s(0)) {
                "f" -> if (fathersOn) FatherCite("f", s(1), n(2), n(3), s(4)) else null
                "s" -> if (summaOn) FatherCite("s", "", 0, n(4), s(5), part = s(1), question = s(2), article = n(3)) else null
                else -> null
            }
        }
        return out to more
    }

    const val WORD_CREDIT = "KJV with Strong's numbers: eBible.org KJV2006 (public domain). Dictionaries: Strong's Exhaustive Concordance (1890, public domain), JSON by Open Scriptures (CC BY-SA)."
    const val XREF_CREDIT = "Cross-references: OpenBible.info (CC BY), drawn from the Treasury of Scripture Knowledge and ranked by readers' votes."
    const val FATHERS_CREDIT = "Historic writings, not Scripture. Church Fathers: Ante-Nicene and Nicene & Post-Nicene Fathers (1885\u20131900, public domain). Summa Theologica: 1920 English Dominican translation (public domain). Texts via New Advent and CCEL. Excerpts are the sentences around each place the verse is cited."
    val COMM = linkedMapOf(
        "mh" to Triple("Matthew Henry", "Matthew Henry's Concise Commentary", "Matthew Henry's Concise Commentary on the Whole Bible (1706\u20131721, public domain), from the CCEL text via the CrossWire SWORD module MHCC."),
        "jf" to Triple("JFB", "Jamieson, Fausset & Brown", "Jamieson, Fausset and Brown, Commentary Critical and Explanatory on the Whole Bible (1871, public domain), via the CrossWire SWORD module JFB."),
    )
}

/** Reads the study data the way bibley-studytools.js does (study-data-index.json → per-book files). */
class StudyData(private val files: JsonFiles) {
    private suspend fun index(): JsonObject = files.get("study-data-index.json") as JsonObject

    suspend fun bookData(family: String, b: Int): JsonElement? {
        val list = index()[family] as? JsonArray ?: return null
        val e = list.mapNotNull { it as? JsonArray }.firstOrNull { x ->
            val lo = (x[0] as JsonPrimitive).intOrNull ?: -1; val hi = (x[1] as JsonPrimitive).intOrNull ?: -1; b in lo..hi
        } ?: return null
        val d = files.get((e[2] as JsonPrimitive).content) as? JsonObject ?: return null
        return d["$b"]
    }

    /** numFile("wl"|"wc", "h"|"g", n). */
    suspend fun numEntry(kind: String, pre: String, n: Int): JsonElement? {
        val table = (index()[kind] as? JsonObject)?.get(pre.lowercase()) as? JsonArray ?: return null
        var f: String? = null
        table.mapNotNull { it as? JsonArray }.forEach { x -> if (n >= ((x[0] as JsonPrimitive).intOrNull ?: Int.MAX_VALUE)) f = (x[1] as JsonPrimitive).content }
        val file = f ?: return null
        val d = files.get(file) as? JsonObject ?: return null
        return (d["e"] as? JsonObject)?.get("$n")
    }

    suspend fun lex(pre: String, n: Int): LexEntry? {
        val e = StudyText.lexEntry(pre.uppercase() + n, numEntry("wl", pre, n)) ?: return null
        val script = if (pre.equals("h", true)) Regex("[\\u0590-\\u05FF]") else Regex("[\\u0370-\\u03FF\\u1F00-\\u1FFF]")
        return e.takeIf { script.containsMatchIn(it.lemma) }
    }

    suspend fun conc(pre: String, n: Int): Concordance? {
        val a = numEntry("wc", pre, n) as? JsonArray ?: return null
        val cnt = (a.getOrNull(0) as? JsonPrimitive)?.intOrNull ?: 0
        return Concordance(cnt, StudyText.concIds((a.getOrNull(1) as? JsonPrimitive)?.content.orEmpty()))
    }

    suspend fun wordVerse(v: StudyVerse): String? {
        val bk = bookData("wd", v.bookIdx) as? JsonArray ?: return null
        val ch = bk.getOrNull(v.chapter - 1) as? JsonArray ?: return null
        return (ch.getOrNull(v.verse - 1) as? JsonPrimitive)?.content
    }

    suspend fun xrefs(v: StudyVerse): List<XrefItem> {
        val bk = bookData("xr", v.bookIdx) as? JsonObject ?: return emptyList()
        val s = (bk["${v.chapter}.${v.verse}"] as? JsonPrimitive)?.content ?: return emptyList()
        return s.split(' ').mapNotNull { StudyText.parseXr(it) }
    }

    suspend fun commentary(src: String, b: Int, c: Int): CommentaryChapter? {
        val bk = bookData(src, b) as? JsonObject ?: return null
        val ch = bk["$c"] as? JsonObject
        val intro = if (c == 1) bk["i"] as? JsonArray else null
        if (ch == null && intro.isNullOrEmpty()) return CommentaryChapter(emptyList(), emptyList(), emptyList())
        return StudyText.commentary(ch, intro)
    }

    suspend fun fathers(v: StudyVerse, fathersOn: Boolean, summaOn: Boolean): Pair<List<FatherCite>, Int> {
        val bk = bookData("fv", v.bookIdx) as? JsonObject ?: return emptyList<FatherCite>() to 0
        return StudyText.fatherCites(bk["${v.chapter}.${v.verse}"] as? JsonArray, fathersOn, summaOn)
    }

    /** church-fathers-index.json: work id → (father name, work title). */
    suspend fun fatherWorks(): Map<String, Pair<String, String>> {
        val d = files.get("church-fathers-index.json") as? JsonObject ?: return emptyMap()
        val out = HashMap<String, Pair<String, String>>()
        (d["fathers"] as? JsonArray).orEmpty().forEach { f ->
            val o = f as? JsonObject ?: return@forEach
            val name = (o["n"] as? JsonPrimitive)?.content.orEmpty()
            (o["w"] as? JsonArray).orEmpty().forEach { w ->
                val wo = w as? JsonObject ?: return@forEach
                val id = (wo["id"] as? JsonPrimitive)?.content ?: return@forEach
                out[id] = name to (wo["t"] as? JsonPrimitive)?.content.orEmpty()
            }
        }
        return out
    }
}
