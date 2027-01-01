package com.bibley.feature.reference.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive

/**
 * "In this verse": the Hebrew or Greek words behind a verse, ported from bibley-words.js (STEPBible data,
 * `data/words/<book>.json`, `data/words/versemap.json`, `data/words/morph.json`). Words follow KJV numbering;
 * other versions are mapped through the version map like the web.
 */
class OriginalWords(private val files: RefFiles) {
    /** A word: original, transliteration, English gloss, lexicon row `[id, lemma, xlit, meaning, strong]`, sense, morphology, edition bits. */
    data class Word(val w: String, val xl: String, val gl: String, val lex: List<String>, val strong: Int, val sense: String, val morph: String, val e: Int)
    data class Verse(val lang: String, val words: List<Word>, val title: List<Word>, val kjv: String, val heb: String, val none: Boolean)

    suspend fun verse(b: Int, c: Int, v: Int, version: String = "kjv"): Verse? {
        if (b !in CODES.indices) return null
        val vid = version.lowercase()
        val d = files.json("data/words/" + CODES[b].lowercase() + ".json")
        val map = if (vid == "kjv") null else runCatching { files.json("data/words/versemap.json") }.getOrNull()
        val lang = d["lang"].str()
        val r = kjvRefs(map, vid, b, c, v, d)
        var refs = r.first
        if (!r.second && v == 1 && refs.isNotEmpty() && d["t"]?.get(c.toString()) != null) refs = listOf(c to 0) + refs
        val words = ArrayList<Word>(); val title = ArrayList<Word>()
        refs.forEach { (cc, vv) ->
            val chap = d["c"][cc - 1].arr()
            if (vv == 0) title += wordsOf(d, d["t"]?.get(cc.toString()).str())
            else if (vv <= chap.size) words += wordsOf(d, chap[vv - 1].str())
        }
        val kjv = if (r.second && refs.isNotEmpty()) refs.joinToString(", ") { (cc, vv) -> if (vv == 0) "$cc (title)" else "$cc:$vv" } else ""
        val first = refs.firstOrNull { it.second > 0 }
        val hb = first?.let { d["h"]?.get("${it.first}.${it.second}").str() }.orEmpty()
        return Verse(lang, words, title, kjv, if (hb.isNotEmpty() && hb != "$c.$v") hb.replace(".", ":") else "", r.third)
    }

    suspend fun morph(): JsonElement? = runCatching { files.json("data/words/morph.json") }.getOrNull()

    companion object {
        val CODES = listOf("GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA", "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB",
            "PSA", "PRO", "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO", "OBA", "JON", "MIC", "NAM", "HAB", "ZEP",
            "HAG", "ZEC", "MAL", "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI",
            "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV")
        const val CREDIT = "Hebrew and Greek data: STEPBible.org (Tyndale House), CC BY 4.0"
        val EDITION = mapOf("he" to "Hebrew text: Leningrad Codex (Masoretic), as tagged by STEPBible",
            "grc" to "Greek text: Textus Receptus (Scrivener 1894), the Greek behind the KJV")

        private fun wordsOf(d: JsonElement, idxs: String): List<Word> = idxs.split(" ").filter { it.isNotEmpty() }.mapNotNull { k ->
            val f = d["f"][k.toIntOrNull(36) ?: return@mapNotNull null] ?: return@mapNotNull null
            val x = d["x"][f[3].int()].arr()
            Word(f[0].str(), f[1].str(), f[2].str(), x.map { (it as? JsonPrimitive)?.content.orEmpty() }, x.getOrNull(4).int(), f[4].str(), f[5].str(), f[6].int())
        }

        /** kjvRefs: (refs, mapped, none). */
        fun kjvRefs(map: JsonElement?, version: String, b: Int, c: Int, v: Int, d: JsonElement): Triple<List<Pair<Int, Int>>, Boolean, Boolean> {
            val m = map?.get("m")
            val k = "$c.$v"
            var t: JsonElement? = m?.get(version)?.get(b.toString())?.get(k)
            fun inKjv(cc: Int, vv: Int): Boolean { val ch = d["c"][cc - 1] ?: return false; return vv >= 1 && vv <= ch.arr().size }
            if (t == null && !inKjv(c, v)) m?.get("_default")?.get(b.toString())?.get(k)?.let { t = it }
            val tt = t ?: return Triple(if (inKjv(c, v)) listOf(c to v) else emptyList(), false, !inKjv(c, v))
            val s = tt.str()
            if (s.isEmpty()) return Triple(emptyList(), true, true)
            return Triple(s.split(" ").filter { it.isNotEmpty() }.map { r -> r.split(".").let { (it[0].toIntOrNull() ?: 0) to (it.getOrNull(1)?.toIntOrNull() ?: 0) } }, true, false)
        }

        /** grammar(): morphology code in plain words. */
        fun grammar(code: String, hebrew: Boolean, morph: JsonElement?): String {
            if (code.isEmpty() || morph == null) return ""
            val tbl = morph[if (hebrew) "he" else "grc"]
            return if (hebrew) {
                val segs = code.split("/")
                val lang = if (Regex("^[HA]").containsMatchIn(segs[0])) segs[0].take(1) else "H"
                segs.mapIndexed { i, sg -> tbl?.get(if (i == 0) sg else lang + sg).str() }.filter { it.isNotEmpty() }.joinToString(" + ")
            } else code.split(" + ").map { p -> tbl?.get(p.split("=").last().trim()).str() }.filter { it.isNotEmpty() }.joinToString(" + ")
        }

        /** meaning(): the dictionary meaning, and its root when that adds something. */
        fun meaning(w: Word): Pair<String, String> {
            var g = w.lex.getOrElse(3) { "" }.trimStart(' ', ':')
            if (Regex("^\\[obj\\.?]$", RegexOption.IGNORE_CASE).matches(g)) g = "marks the object of the verb (not translated)"
            val m = Regex("^([^:]+):\\s*(.+)$").find(g)
            val main = w.sense.ifEmpty { m?.groupValues?.get(2)?.replace("/", " / ") ?: g }
            val root = m?.groupValues?.get(1) ?: if (w.sense.isNotEmpty()) g else ""
            val a = main.lowercase(); val z = root.lowercase()
            return main to if (z.isEmpty() || z.contains(a) || a.contains(z)) "" else root
        }
    }
}
