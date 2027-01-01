package com.bibley.feature.reference.data

import java.text.Normalizer

/** One Strong's entry: `[lemma, transliteration, pronunciation, definition, KJV renderings, derivation]`. */
data class LexWord(
    val pre: String, val n: Int, val lemma: String, val xl: String, val pron: String,
    val def: String, val kjv: String, val der: String,
) {
    val id: String get() = pre + n
    val hebrew: Boolean get() = pre == "H"
    /** The web's greekXlit for Greek (drops the acute accent), Hebrew as is. */
    val translit: String get() = if (pre == "G") Normalizer.normalize(Normalizer.normalize(xl, Normalizer.Form.NFD).replace("\u0301", ""), Normalizer.Form.NFC) else xl
}

/** How often the word appears in the KJV and where (strongs-concordance-*.json). */
data class LexUsage(val count: Int, val verses: List<VerseRef>)

/**
 * Strong's Hebrew and Greek dictionaries, ported from bibley-tools-worker.js (lex.search). Same files as the web:
 * `strongs-lexicon-hebrew-1/2.json`, `strongs-lexicon-greek-1.json`, `strongs-concordance-{hebrew,greek}-1.json`.
 */
class Lexicon(private val files: RefFiles) {
    private class Row(val w: LexWord, val fw: String, val fx: String, val fd: String)

    @Volatile private var rows: List<Row>? = null

    private suspend fun all(): List<Row> {
        rows?.let { return it }
        val out = ArrayList<Row>(14_500)
        for ((pre, f) in listOf("H" to "strongs-lexicon-hebrew-1.json", "H" to "strongs-lexicon-hebrew-2.json", "G" to "strongs-lexicon-greek-1.json")) {
            val e = files.json(f)["e"].obj()
            for ((n, x) in e) {
                val w = LexWord(pre, n.toIntOrNull() ?: continue, x[0].str(), x[1].str(), x[2].str(), x[3].str(), x[4].str(), x[5].str())
                out += Row(w, fold(w.lemma), fold(w.xl), fold(w.def + " " + w.kjv))
            }
        }
        return out.also { rows = it }
    }

    /** [lang] "all", "H" or "G". Ranks: exact word, word prefix, whole English word in the meaning, then substring. */
    suspend fun search(query: String, lang: String = "all", limit: Int = 60): List<LexWord> {
        val rows = all()
        val q = query.trim()
        val lim = minOf(120, limit)
        if (q.isEmpty()) return emptyList()
        Regex("^([HhGg])\\s*0*(\\d{1,5})$").find(q)?.let { m ->
            val pre = m.groupValues[1].uppercase(); val n = m.groupValues[2].toInt()
            return rows.filter { it.w.pre == pre && it.w.n == n }.map { it.w }
        }
        if (Regex("^\\d{1,5}$").matches(q)) return rows.filter { it.w.n == q.toInt() && (lang == "all" || it.w.pre == lang) }.map { it.w }
        val fq = fold(q)
        val out = List(4) { ArrayList<Row>() }
        val wre = Regex("(^|[^a-z])" + Regex.escape(fq.replace(Regex("[^a-z0-9 ]"), "")) + "([^a-z]|$)")
        val latin = Regex("[a-z]").containsMatchIn(fq)
        for (r in rows) {
            if (lang != "all" && r.w.pre != lang) continue
            when {
                r.fw == fq || r.fx == fq -> out[0] += r
                r.fw.startsWith(fq) || r.fx.startsWith(fq) -> out[1] += r
                latin && wre.containsMatchIn(r.fd) -> out[2] += r
                fq.length >= 4 && r.fd.contains(fq) -> out[3] += r
            }
        }
        out[2].sortBy { it.w.def.length }
        return (out[0] + out[1] + out[2] + out[3]).take(lim).map { it.w }
    }

    suspend fun word(pre: String, n: Int): LexWord? = all().firstOrNull { it.w.pre == pre && it.w.n == n }?.w

    suspend fun usage(w: LexWord): LexUsage? {
        val c = files.json(if (w.hebrew) "strongs-concordance-hebrew-1.json" else "strongs-concordance-greek-1.json")
        val e = c["e"][w.n.toString()] ?: return null
        return LexUsage(e[0].int(), decodeVerses(e[1].str()))
    }

    companion object {
        /** Delta-coded base-36 verse ids, id = (book+1)·10⁶ + chapter·10³ + verse (bibley-studytools.js wireConc). */
        fun decodeVerses(s: String): List<VerseRef> {
            var prev = 0L
            return s.split(",").filter { it.isNotEmpty() }.mapNotNull { part ->
                prev += part.toLongOrNull(36) ?: return@mapNotNull null
                val b = (prev / 1_000_000).toInt() - 1
                val c = ((prev / 1000) % 1000).toInt()
                val v = (prev % 1000).toInt()
                if (b in 0..65) VerseRef(b, c, v, v) else null
            }
        }
    }
}

/** The Hebrew and Greek alphabets of bibley-lexicon.js (name, sound, number value, final form). */
data class Letter(val id: String, val lang: String, val ch: String, val name: String, val sound: String, val value: Int, val fin: String = "")

object Alphabets {
    private val HEB = listOf(
        listOf("\u05d0", "Alef", "silent (carries a vowel)", "1"), listOf("\u05d1", "Bet", "b / v", "2"), listOf("\u05d2", "Gimel", "g", "3"), listOf("\u05d3", "Dalet", "d", "4"),
        listOf("\u05d4", "He", "h", "5"), listOf("\u05d5", "Vav", "v / w", "6"), listOf("\u05d6", "Zayin", "z", "7"), listOf("\u05d7", "Chet", "ch (as in Bach)", "8"),
        listOf("\u05d8", "Tet", "t", "9"), listOf("\u05d9", "Yod", "y", "10"), listOf("\u05db", "Kaf", "k / kh", "20", "\u05da"), listOf("\u05dc", "Lamed", "l", "30"),
        listOf("\u05de", "Mem", "m", "40", "\u05dd"), listOf("\u05e0", "Nun", "n", "50", "\u05df"), listOf("\u05e1", "Samekh", "s", "60"), listOf("\u05e2", "Ayin", "silent (throat stop)", "70"),
        listOf("\u05e4", "Pe", "p / f", "80", "\u05e3"), listOf("\u05e6", "Tsadi", "ts", "90", "\u05e5"), listOf("\u05e7", "Qof", "q (k)", "100"), listOf("\u05e8", "Resh", "r", "200"),
        listOf("\u05e9", "Shin / Sin", "sh / s", "300"), listOf("\u05ea", "Tav", "t", "400"),
    )
    private val GRK = listOf(
        listOf("\u0391\u03b1", "Alpha", "a", "1"), listOf("\u0392\u03b2", "Beta", "b", "2"), listOf("\u0393\u03b3", "Gamma", "g", "3"), listOf("\u0394\u03b4", "Delta", "d", "4"),
        listOf("\u0395\u03b5", "Epsilon", "e (short)", "5"), listOf("\u0396\u03b6", "Zeta", "z (dz)", "7"), listOf("\u0397\u03b7", "Eta", "e (long, as in obey)", "8"), listOf("\u0398\u03b8", "Theta", "th", "9"),
        listOf("\u0399\u03b9", "Iota", "i", "10"), listOf("\u039a\u03ba", "Kappa", "k", "20"), listOf("\u039b\u03bb", "Lambda", "l", "30"), listOf("\u039c\u03bc", "Mu", "m", "40"),
        listOf("\u039d\u03bd", "Nu", "n", "50"), listOf("\u039e\u03be", "Xi", "x (ks)", "60"), listOf("\u039f\u03bf", "Omicron", "o (short)", "70"), listOf("\u03a0\u03c0", "Pi", "p", "80"),
        listOf("\u03a1\u03c1", "Rho", "r", "100"), listOf("\u03a3\u03c3\u03c2", "Sigma", "s", "200"), listOf("\u03a4\u03c4", "Tau", "t", "300"), listOf("\u03a5\u03c5", "Upsilon", "u / y", "400"),
        listOf("\u03a6\u03c6", "Phi", "ph (f)", "500"), listOf("\u03a7\u03c7", "Chi", "ch (as in Bach)", "600"), listOf("\u03a8\u03c8", "Psi", "ps", "700"), listOf("\u03a9\u03c9", "Omega", "o (long)", "800"),
    )
    val letters: List<Letter> = HEB.mapIndexed { i, x -> Letter("he$i", "he", x[0], x[1], x[2], x[3].toInt(), x.getOrElse(4) { "" }) } +
        GRK.mapIndexed { i, x -> Letter("gr$i", "gr", x[0], x[1], x[2], x[3].toInt()) }

    fun of(lang: String) = letters.filter { it.lang == lang }
}
