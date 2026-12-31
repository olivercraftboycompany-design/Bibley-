package com.bibley.feature.reference.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement

/**
 * Church Fathers, the Summa Theologica and the Catena Aurea, ported from bibley-fathers.js. Same files as the web:
 * `church-fathers-index.json`, `summa-theologica-index.json`, `catena-aurea-index.json`, then `cf-*.json` and
 * `summa-theologica-*.json` for the text.
 */
class FathersLibrary(private val files: RefFiles) {
    data class Father(val id: String, val name: String, val dates: String, val place: String, val intro: String, val img: String, val works: List<Work>, val cats: List<String>)
    /** [sections]: `[title, groupIndex?]`; [fileStarts]: `(file, first section in it)`. */
    data class Work(val id: String, val title: String, val credit: String, val url: String, val cat: String, val groups: List<String>,
                    val sections: List<Pair<String, Int>>, val fileStarts: List<Pair<String, Int>>, val gospel: String = "") {
        fun fileFor(s: Int): Pair<String, Int> = fileStarts.lastOrNull { s >= it.second } ?: fileStarts.first()
        fun sectionLabel(s: Int): String { val (t, g) = sections[s]; return if (g >= 0) groups.getOrElse(g) { "" } + " \u00b7 " + t else t }
    }
    data class Question(val id: String, val title: String, val articles: List<String>, val file: Int, val url: String)
    data class Part(val id: String, val name: String, val latin: String, val questions: List<Question>, val files: List<String>) {
        fun index(q: String) = questions.indexOfFirst { it.id == q }
    }
    data class Index(val fathers: List<Father>, val credits: JsonArray, val parts: List<Part>, val summaCredit: String,
                     val catena: List<Work>, val catenaIntro: String, val catenaCredit: String) {
        val totalWorks: Int get() = fathers.sumOf { it.works.size }
        fun father(id: String) = fathers.firstOrNull { it.id == id }
        fun part(id: String) = parts.firstOrNull { it.id == id }
        /** A work and its author (Aquinas for the Catena). */
        fun work(id: String): Pair<Work, Father>? {
            fathers.forEach { f -> f.works.firstOrNull { it.id == id }?.let { return it to f } }
            return catena.firstOrNull { it.id == id }?.let { it to AQUINAS }
        }
    }

    /** A paragraph of text: plain, a labelled Catena excerpt `[who, cite, text]`, or a sub-heading `[heading]`. */
    sealed interface Para {
        data class Text(val label: String, val text: String) : Para
        data class Excerpt(val who: String, val cite: String, val text: String) : Para
        data class Heading(val text: String) : Para
    }
    data class Section(val title: String, val summary: String, val paras: List<Para>)

    @Volatile private var idx: Index? = null

    suspend fun index(): Index {
        idx?.let { return it }
        val cf = files.json("church-fathers-index.json")
        val st = files.json("summa-theologica-index.json")
        val ca = files.json("catena-aurea-index.json")
        val fathers = cf["fathers"].arr().map { f ->
            Father(f["id"].str(), f["n"].str(), f["d"].str(), f["pl"].str(), f["i"].str(), f["img"].str(), f["w"].arr().map(::work),
                f["cats"].arr().map { it.str() })
        }
        val parts = st["parts"].arr().map { p ->
            Part(p["id"].str(), p["n"].str(), p["la"].str(),
                p["q"].arr().map { q -> Question(q[0].str(), q[1].str(), q[2].arr().map { it.str() }, q[3].int(), q[4].str()) },
                p["f"].arr().map { it.str() })
        }
        return Index(fathers, cf["credits"].arr(), parts, st["cr"].str(), ca["w"].arr().map(::work), ca["i"].str(), ca["cr"].str()).also { idx = it }
    }

    private fun work(w: JsonElement) = Work(
        w["id"].str(), w["t"].str(), w["cr"].str(), w["u"].str(), w["c"].str(), w["g"].arr().map { it.str() },
        w["s"].arr().map { s -> s[0].str() to (if (s.arr().size > 1) s[1].int() else -1) },
        w["f"].arr().map { it[0].str() to it[1].int() },
        gospel = (w["g"] as? kotlinx.serialization.json.JsonPrimitive)?.content ?: "",
    )

    suspend fun section(work: Work, s: Int): Section? {
        val (file, start) = work.fileFor(s)
        val sec = files.json(file)["s"][s - start] ?: return null
        return Section(sec["t"].str(), sec["h"].str(), sec["p"].arr().map(::para))
    }

    /** The question's introduction (`i`) and the articles' paragraphs. */
    suspend fun question(part: Part, q: Question): JsonElement? = files.json(part.files.getOrElse(q.file) { return null })["q"][q.id]

    suspend fun article(part: Part, q: Question, a: Int): List<Para>? = question(part, q)?.get("a")?.get(a)?.arr()?.map(::para)

    sealed interface Hit {
        val title: String; val sub: String; val img: String
        data class FatherHit(val id: String, override val title: String, override val sub: String, override val img: String) : Hit
        data class WorkHit(val id: String, override val title: String, override val sub: String, override val img: String) : Hit
        data class ReadHit(val id: String, val s: Int, override val title: String, override val sub: String, override val img: String) : Hit
        data class QuestionHit(val p: String, val q: String, override val title: String, override val sub: String, override val img: String = AQUINAS.img) : Hit
        data class ArticleHit(val p: String, val q: String, val a: Int, override val title: String, override val sub: String, override val img: String = AQUINAS.img) : Hit
    }

    companion object {
        val AQUINAS = Father("aquinas", "Thomas Aquinas", "1225\u20131274", "Naples, Paris and Rome", "", "portrait-aquinas.jpg", emptyList(), emptyList())
        const val LIMIT = 60
        private val LABEL = Regex("^(Objection \\d+\\.|On the contrary,|I answer that,|Reply to Objection \\d+\\.|Reply Obj\\. \\d+:)\\s*")
        private val PART_MAP = mapOf("i" to "I", "1a" to "I", "i-ii" to "I-II", "1-2" to "I-II", "ii-ii" to "II-II", "2-2" to "II-II", "ii" to "II-II",
            "iii" to "III", "3a" to "III", "suppl" to "Suppl.", "suppl." to "Suppl.", "supplement" to "Suppl.")
        private val Q1 = Regex("^(?:summa\\s*|st\\s*)?(suppl\\.?|supplement|i-ii|ii-ii|1-2|2-2|iii|ii|i|1a|3a)?[\\s,.]*q(?:uestion)?\\.?\\s*(\\d+)(?:[\\s,.]*a(?:rt(?:icle)?)?\\.?\\s*(\\d+))?$")
        private val Q2 = Regex("^(suppl\\.?|supplement|i-ii|ii-ii|1-2|2-2|iii|i|1a|3a)\\s+(\\d+)(?:\\s+(\\d+))?$")

        fun para(p: JsonElement): Para {
            val a = p as? JsonArray
            if (a != null && a.size == 3) return Para.Excerpt(a[0].str(), a[1].str(), a[2].str())
            if (a != null) return Para.Heading(a[0].str())
            val t = p.str()
            val m = LABEL.find(t) ?: return Para.Text("", t)
            return Para.Text(m.groupValues[1], t.substring(m.range.last + 1))
        }

        fun qName(q: Question) = if (q.id.all { it.isDigit() }) "Question " + q.id else q.id
        fun qShort(q: Question) = if (q.id.all { it.isDigit() }) "Q. " + q.id else q.id

        /** The library search of bibley-fathers.js, both shelves on (the web's default). */
        fun search(ix: Index, raw: String): List<Hit> {
            val t = fold(raw).trim()
            if (t.isEmpty()) return emptyList()
            val ws = t.split(Regex("\\s+"))
            val out = ArrayList<Hit>()
            fun has(s: String): Boolean { val f = fold(s); return ws.all { f.contains(it) } }
            val m = Q1.find(t) ?: Q2.find(t)
            if (m != null) {
                val pids = m.groupValues[1].takeIf { it.isNotEmpty() }?.let { listOfNotNull(PART_MAP[it]) } ?: listOf("I", "I-II", "II-II", "III", "Suppl.")
                pids.forEach { pid ->
                    val p = ix.part(pid) ?: return@forEach
                    val i = p.index(m.groupValues[2]); if (i < 0) return@forEach
                    val q = p.questions[i]
                    val a = m.groupValues[3].toIntOrNull()
                    if (a != null && q.articles.getOrNull(a - 1) != null) out += Hit.ArticleHit(pid, q.id, a - 1, "Summa $pid, Q. ${q.id}, Art. $a", q.articles[a - 1])
                    else out += Hit.QuestionHit(pid, q.id, "Summa $pid, Question ${q.id}", q.title)
                }
            }
            ix.fathers.forEach { f ->
                if (has(f.name + " " + f.place + " " + f.dates)) out += Hit.FatherHit(f.id, f.name, f.dates + " \u00b7 " + f.place, f.img)
                f.works.forEach { w ->
                    if (has(w.title) || has(w.title + " " + f.name) || (w.cat.isNotEmpty() && has(w.cat + " " + f.name)))
                        out += Hit.WorkHit(w.id, w.title, f.name + if (w.cat.isNotEmpty()) " \u00b7 " + w.cat else "", f.img)
                }
            }
            ix.fathers.forEach { f ->
                f.works.forEach { w ->
                    if (out.size > LIMIT) return@forEach
                    w.sections.forEachIndexed { si, (st, g) ->
                        val gl = if (g >= 0) w.groups.getOrElse(g) { "" } else ""
                        if (out.size <= LIMIT && has("$st $gl")) out += Hit.ReadHit(w.id, si, (if (g >= 0) "$gl \u00b7 " else "") + st, w.title + " \u00b7 " + f.name, f.img)
                    }
                }
            }
            ix.catena.forEach { w ->
                if (has(w.title + " aquinas golden chain catena aurea")) out += Hit.WorkHit(w.id, w.title, "Thomas Aquinas \u00b7 Catena Aurea", AQUINAS.img)
                else w.sections.forEachIndexed { si, (st, _) -> if (out.size <= LIMIT && has("catena " + w.gospel + " " + st)) out += Hit.ReadHit(w.id, si, w.gospel + ", " + st, w.title, AQUINAS.img) }
            }
            if (out.size <= LIMIT) ix.parts.forEach { p ->
                p.questions.forEach { q ->
                    if (out.size > LIMIT) return@forEach
                    if (has(q.title)) out += Hit.QuestionHit(p.id, q.id, "Summa ${p.id}, Question ${q.id}", q.title)
                    q.articles.forEachIndexed { ai, at -> if (out.size <= LIMIT && has(at)) out += Hit.ArticleHit(p.id, q.id, ai, "Summa ${p.id}, Q. ${q.id}, Art. ${ai + 1}", at) }
                }
            }
            return out
        }
    }
}
