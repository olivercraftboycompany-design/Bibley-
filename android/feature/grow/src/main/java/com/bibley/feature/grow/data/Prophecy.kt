package com.bibley.feature.grow.data

import com.bibley.core.model.Books
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.ceil

/** A reference as written: book name, chapter, verses. */
data class RawRef(val name: String, val c: Int, val v1: Int, val v2: Int)

/** A checked passage; [text] is the KJV text of its first verses ("" until loaded). */
data class VerseSpan(val b: Int, val c: Int, val v1: Int, val v2: Int, val text: String = "", val more: Boolean = false) {
    val label: String get() = "${Books[b].name} $c:$v1" + if (v2 > v1) "-$v2" else ""
}

enum class Status(val key: String, val label: String) {
    FULFILLED("fulfilled", "Fulfilled"),
    PARTLY("partly", "Partly fulfilled"),
    FUTURE("future", "Future"),
    DIFFER("differ", "Interpretations differ"),
}

data class Category(val id: String, val name: String, val desc: String)

data class Prophecy(
    val id: String,
    val cat: String,
    val p: VerseSpan,
    val who: String,
    val status: Status,
    val summary: String,
    val fulRefs: List<RawRef>,
    val ful: List<VerseSpan> = emptyList(),
    val endTimes: Boolean = false,
    val ai: Boolean = false,
    val hay: String = "",
)

/** One parsed line of an AI answer. */
data class AiItem(val p: RawRef, val who: String, val status: Status, val ful: List<RawRef>, val summary: String)

/** The KJV verses (number to text) of one chapter; empty when it can't be read. */
fun interface KjvSource {
    suspend fun chapter(b: Int, c: Int): Map<Int, String>
}

/** The library and the search rules of bibley-prophecy.js, line for line. */
object Prophecies {
    const val MAX = 8
    const val SHOW_VERSES = 3
    const val MAX_FUL = 3
    const val PAGE = 30
    val EXAMPLES = listOf("Messiah born in Bethlehem", "Babylon", "End times", "Daniel 9", "Cyrus", "Temple destroyed")

    val SYSTEM = "You find Bible prophecies about a topic, person, place, event or question the user gives, as a careful, denominationally neutral Bible scholar.\n" +
        "List the most relevant prophecies, most relevant first, at most $MAX (fewer is fine). Each must be a real prediction spoken by God, Jesus, an angel or a prophet: not a prayer, a lament, a law or a history.\n" +
        "Use the 66-book Protestant canon, standard English book names (Genesis, Psalms, Isaiah, Song of Solomon, 1 Corinthians, Revelation) and King James Version verse numbering. Keep each passage short: at most 6 verses, the verses that hold the prediction itself. Only give references you are completely sure exist and say what you claim.\n\n" +
        "For each prophecy give:\n" +
        "- the reference;\n" +
        "- who spoke it and roughly when, using the traditional date (for example \"Micah, c. 700 BC\", \"Jesus, c. AD 30\");\n" +
        "- its status, exactly one of: FULFILLED (Scripture records the fulfillment, or history clearly shows it already happened, for example the fall of Babylon to Persia in 539 BC), PARTLY (part fulfilled, part still awaited), FUTURE (still awaited in every major Christian view), DIFFER (Christians read it in different ways);\n" +
        "- fulfillment: up to $MAX_FUL Bible references, separated by semicolons, each with its book name, ONLY passages that narrate the event happening or say outright that this prophecy was fulfilled (for example a New Testament \"that it might be fulfilled\" quotation). Never list another prophecy as the fulfillment. Write none if the Bible records none (for example when it was fulfilled in later history, or is still future);\n" +
        "- a one-line summary in your own words (do not quote the verse).\n\n" +
        "Stay neutral between Christian traditions. For end-times prophecy (Daniel's visions, Revelation, the Olivet Discourse, the millennium, the antichrist, the rapture, the seventy weeks) use DIFFER unless every major view agrees, and never present one school (preterist, historicist, futurist, idealist, premillennial, amillennial, postmillennial) as the answer.\n\n" +
        "Reply with ONLY lines in this exact format and nothing else (no numbering, headings, notes or explanation):\n" +
        "PROPHECY: <Book> <chapter>:<verse>[-<verse>] | <speaker>, <when> | <STATUS> | <fulfillment references or none> | <one-line summary>\n\n" +
        "If the request has nothing to do with the Bible or prophecy, reply with exactly: NONE"

    fun bookIndex(name: String): Int {
        var n = name.replace(Regex("[*_\"\u201c\u201d]"), "").replace(Regex("\\s+"), " ").trim()
        if (n.isEmpty()) return -1
        n = n.replace(Regex("^(?:the\\s+)?(?:book\\s+of\\s+)", RegexOption.IGNORE_CASE), "")
            .replace(Regex("^(?:the\\s+)?(gospel\\s+(?:of|according\\s+to)\\s+)(?:st\\.?\\s+)?", RegexOption.IGNORE_CASE), "")
            .replace(Regex("^st\\.?\\s+", RegexOption.IGNORE_CASE), "")
        if (n.startsWith("revelation of ", ignoreCase = true)) n = "Revelation"
        if (Regex("^psalms? of ", RegexOption.IGNORE_CASE).containsMatchIn(n)) n = "Psalms"
        for (v in listOf(n, n.replace(Regex("s$", RegexOption.IGNORE_CASE), ""), n + "s")) {
            val i = Books.indexOf(v)
            if (i >= 0) return i
        }
        return -1
    }

    private fun normDash(s: String) = s.replace(Regex("[\u2010-\u2015\u2212]"), "-").replace('\u00a0', ' ')

    private val REF = Regex("""^\s*((?:[1-3]|I{1,3})?\s*[A-Za-z][A-Za-z .']*?)?\s*(\d{1,3})\s*:\s*(\d{1,3})(?:\s*-\s*(?:\d{1,3}\s*:\s*)?(\d{1,3}))?\s*[a-c]?\s*\.?\s*$""")

    fun parseRef(s: String, prevName: String = ""): RawRef? {
        val m = REF.find(normDash(s).replace("**", "").replace(Regex("\\(.*?\\)"), "")) ?: return null
        val name = m.groupValues[1].trim().ifEmpty { prevName }
        if (name.isEmpty()) return null
        val v1 = m.groupValues[3].toInt()
        return RawRef(name, m.groupValues[2].toInt(), v1, m.groupValues[4].toIntOrNull() ?: v1)
    }

    fun parseRefList(s: String): List<RawRef> {
        val out = ArrayList<RawRef>()
        var prev = ""
        for (raw in s.split(Regex("""[;,]|\band\b"""))) {
            val part = raw.trim()
            if (part.isEmpty() || Regex("^(none|n/a|-+>?|\u2014)$", RegexOption.IGNORE_CASE).matches(part)) continue
            parseRef(part, prev)?.let { prev = it.name; out += it }
        }
        return out
    }

    fun normStatus(s: String): Status {
        val u = s.uppercase()
        fun has(p: String) = Regex(p).containsMatchIn(u)
        return when {
            has("PART") -> Status.PARTLY
            has("DIFFER|DEBAT|INTERPRET|DISPUT|VIEWS") -> Status.DIFFER
            has("FUTURE|AWAIT|UNFULFIL|NOT YET") -> Status.FUTURE
            has("FULFIL") -> Status.FULFILLED
            else -> Status.DIFFER
        }
    }

    private fun clip(s: String, n: Int): String {
        val t = s.replace(Regex("\\s+"), " ").trim()
        return if (t.length > n) t.take(n - 1).replace(Regex("\\s+\\S*$"), "") + "\u2026" else t
    }

    private val THINK = Regex("<think>[\\s\\S]*?(</think>|$)")
    private const val BULLET = """(?:(?:\d{1,2}[.)]|[-*\u2022])\s+)?"""

    fun parseAnswer(text: String): List<AiItem> {
        val lines = normDash(text.replace(THINK, "").replace("\r", "")).split("\n")
        val tag = Regex("^\\s*$BULLET\\**\\s*PROPHECY\\s*\\**\\s*[:\\-]", RegexOption.IGNORE_CASE)
        val tagged = lines.filter { tag.containsMatchIn(it) }
        val lead = Regex("^\\s*$BULLET(?:PROPHECY\\s*[:\\-]\\s*)?", RegexOption.IGNORE_CASE)
        return (tagged.ifEmpty { lines }).mapNotNull { line ->
            val f = line.replace("**", "").replaceFirst(lead, "").split("|").map { it.trim() }
            if (f.size < 3) return@mapNotNull null
            val p = parseRef(f[0]) ?: return@mapNotNull null
            AiItem(p, clip(f[1], 90), normStatus(f[2]), parseRefList(f.getOrElse(3) { "" }).take(MAX_FUL + 2),
                clip(f.drop(4).joinToString(" | ").replace(Regex("^[\"'\u201c\u2018\\s]+|[\"'\u201d\u2019\\s]+$"), ""), 260))
        }
    }

    fun endTimes(r: VerseSpan): Boolean {
        val n = Books[r.b].name
        val c = r.c
        return n == "Revelation" || (n == "Daniel" && c >= 7) || (n == "Matthew" && (c == 24 || c == 25)) || (n == "Mark" && c == 13) ||
            (n == "Luke" && c == 21) || (n == "2 Thessalonians" && c <= 2) || (n == "1 Thessalonians" && (c == 4 || c == 5)) ||
            (n == "Ezekiel" && c in 38..39) || (n == "Zechariah" && c == 14) || (n == "2 Peter" && c == 3) || (n == "Joel" && c == 3)
    }

    /** The passage with its KJV text, or null when it doesn't exist. Without Bible text ([kjv] null) only the numbers are checked. */
    suspend fun resolve(ref: RawRef, kjv: KjvSource?): VerseSpan? {
        val b = bookIndex(ref.name)
        if (b < 0 || ref.c < 1 || ref.c > Books[b].chapters || ref.v1 < 1) return null
        val v2 = maxOf(ref.v1, ref.v2)
        if (kjv == null) return VerseSpan(b, ref.c, ref.v1, v2)
        val chapter = kjv.chapter(b, ref.c)
        val vs = (ref.v1..v2).mapNotNull { n -> chapter[n]?.let { n to it } }
        if (vs.isEmpty() || vs.first().first != ref.v1) return null
        val text = vs.take(SHOW_VERSES).joinToString(" ") { (n, t) -> (if (vs.size > 1) "$n " else "") + t.replace(Regex("\u00b6\\s*"), "") }
        return VerseSpan(b, ref.c, ref.v1, vs.last().first, text, vs.size > SHOW_VERSES)
    }

    private suspend fun fulfilments(p: VerseSpan, refs: List<RawRef>, kjv: KjvSource?): List<VerseSpan> {
        val out = ArrayList<VerseSpan>()
        val seen = HashSet<Triple<Int, Int, Int>>()
        for (ref in refs) {
            if (out.size >= MAX_FUL) break
            val r = resolve(ref, kjv) ?: continue
            if ((r.b == p.b && r.c == p.c && r.v1 == p.v1) || !seen.add(Triple(r.b, r.c, r.v1))) continue
            out += r
        }
        return out
    }

    /** Fills a library entry's verse texts and fulfilment passages (fillTexts). */
    suspend fun fill(it: Prophecy, kjv: KjvSource?): Prophecy {
        val p = resolve(RawRef(Books[it.p.b].name, it.p.c, it.p.v1, it.p.v2), kjv) ?: return it
        return it.copy(p = p, ful = fulfilments(p, it.fulRefs, kjv))
    }

    suspend fun resolveItem(item: AiItem, kjv: KjvSource?): Prophecy? {
        val p = resolve(item.p, kjv) ?: return null
        return Prophecy("ai-${p.b}-${p.c}-${p.v1}", "", p, item.who, item.status, item.summary, item.ful,
            fulfilments(p, item.ful, kjv), endTimes(p))
    }

    data class Library(val cats: List<Category>, val items: List<Prophecy>) {
        fun catName(id: String) = cats.firstOrNull { it.id == id }?.name.orEmpty()
        fun inCategory(id: String) = if (id == "all") items else items.filter { it.cat == id }
    }

    fun library(json: String): Library {
        val d = Json.parseToJsonElement(json) as JsonObject
        val cats = (d["cats"] as JsonArray).map { (it as JsonObject).let { c -> Category(c.text("id"), c.text("name"), c.text("desc")) } }
        val items = (d["items"] as JsonArray).mapNotNull { e ->
            val x = e as JsonObject
            val raw = parseRef(x.text("ref")) ?: return@mapNotNull null
            val b = bookIndex(raw.name)
            if (b < 0) return@mapNotNull null
            val r = VerseSpan(b, raw.c, raw.v1, raw.v2)
            val ful = (x["ful"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty()
            val date = x.text("date")
            val cat = x.text("cat")
            val hay = (" " + x.text("ref") + " " + r.label + " " + x.text("speaker") + " " + x.text("summary") + " " + x.text("tags") + " ").lowercase() +
                cats.firstOrNull { it.id == cat }?.name.orEmpty().lowercase() + " "
            Prophecy(x.text("id"), cat, r, x.text("speaker") + if (date.isNotEmpty()) ", $date" else "", normStatus(x.text("status")),
                x.text("summary"), parseRefList(ful.joinToString("; ")), endTimes = endTimes(r), hay = hay)
        }
        return Library(cats, items)
    }

    private val STOP = ("the and of to a in that is was for about with be his he it not i shall as by they them but are which this all my what " +
        "who when where how did does do find show me any prophecy prophecies prophesy prophesied prophet prophets prophetic bible scripture " +
        "scriptures verse verses tell list from on concerning regarding").split(" ").toSet()

    private fun words(s: String) = Regex("[a-z0-9]+").findAll(s.lowercase()).map { it.value }
        .filter { w -> (w.length > 2 || w.all { it.isDigit() }) && w !in STOP }.toList()

    private fun stem(w: String): String {
        val s = w.replace(Regex("(ies)$"), "y").replace(Regex("(es|s|ed|ing)$"), "")
        return if (s.length >= 4) s else w
    }

    private val END = Regex("""\b(end\s*times?|last\s+days|end\s+of\s+(?:the\s+)?(?:world|age)|apocalyp\w*|eschatolog\w*)\b""", RegexOption.IGNORE_CASE)
    private val REF_QUERY = Regex("""^\s*((?:[1-3]\s*)?[a-z][a-z .']*?)\s*(\d{1,3})?(?:\s*:\s*(\d{1,3}))?\s*$""", RegexOption.IGNORE_CASE)

    fun search(lib: Library, q: String): List<Prophecy> {
        REF_QUERY.find(q)?.let { m ->
            val b = bookIndex(m.groupValues[1])
            if (b >= 0) {
                val c = m.groupValues[2].toIntOrNull() ?: 0
                val v = m.groupValues[3].toIntOrNull() ?: 0
                return lib.items.filter { it ->
                    (it.p.b == b && (c == 0 || it.p.c == c) && (v == 0 || v in it.p.v1..it.p.v2)) ||
                        (c != 0 && it.fulRefs.any { f -> bookIndex(f.name) == b && f.c == c && (v == 0 || v in f.v1..f.v2) })
                }
            }
        }
        val end = END.containsMatchIn(q)
        val w = words(q.replaceFirst(END, " ")).map(::stem)
        if (end && w.isEmpty()) return lib.items.filter {
            (it.cat == "return" || it.cat == "apostles" || it.cat == "kingdom" || it.endTimes) && it.status != Status.FULFILLED
        }
        if (w.isEmpty()) return emptyList()
        val scored = lib.items.mapNotNull { it ->
            var sc = 0.0
            for (x in w) {
                if (it.hay.contains(" $x")) sc += 1 + (if (it.summary.lowercase().contains(x)) 0.25 else 0.0)
                else if (x.length >= 4 && it.hay.contains(x)) sc += 0.5
            }
            if (end && (it.endTimes || it.cat == "return" || it.cat == "apostles")) sc += 0.5
            if (sc > 0) it to sc else null
        }.sortedByDescending { it.second }
        if (scored.isEmpty()) return emptyList()
        val best = scored.first().second
        var need = maxOf(if (w.size >= 3) ceil(w.size / 2.0) else if (w.size >= 2) 1.5 else 1.0, if (best >= 2) best - 1 else 0.5)
        if (best < need) need = best
        return scored.filter { it.second >= need }.map { it.first }
    }

    /** AI finds that overlap a library entry are shown from the library; the rest are marked AI. */
    fun merge(lib: Library?, results: List<Prophecy>): List<Prophecy> = results.map { o ->
        lib?.items?.firstOrNull { it.p.b == o.p.b && it.p.c == o.p.c && it.p.v1 <= o.p.v2 && o.p.v1 <= it.p.v2 } ?: o.copy(ai = true)
    }.distinctBy { Triple(it.p.b, it.p.c, it.p.v1) }

    fun copyText(o: Prophecy): String = (o.p.label + (if (o.who.isNotEmpty()) " (${o.who})" else "") + " - " + o.status.label + "\n" +
        (if (o.p.text.isNotEmpty()) "\u201c" + o.p.text + (if (o.p.more) " \u2026" else "") + "\u201d (KJV)\n" else "") +
        (if (o.summary.isNotEmpty()) o.summary + "\n" else "") +
        (if (o.ful.isNotEmpty()) (if (o.status == Status.FULFILLED) "Fulfilled in: " else "See: ") + o.ful.joinToString("; ") { it.label } else "")).trim()
}

data class AiAnswer(val text: String, val by: String)

/** The result of one AI search. [safety] = help options must be shown instead. */
data class AiSearch(
    val results: List<Prophecy> = emptyList(),
    val none: Boolean = false,
    val error: String? = null,
    val provider: String? = null,
    val safety: Boolean = false,
)

/** find() of bibley-prophecy.js: safety check first, then the AI, every reference checked, merged with the library. */
class ProphecyFinder(
    private val crisis: suspend (String) -> Boolean,
    private val ask: suspend (system: String, user: String, maxTokens: Int, accept: (String) -> Boolean) -> AiAnswer,
) {
    private val memo = HashMap<String, AiSearch>()

    fun forget(query: String) { memo.remove(clean(query).lowercase()) }

    private fun clean(q: String) = q.replace(Regex("\\s+"), " ").trim()

    suspend fun find(query: String, lib: Prophecies.Library?, kjv: KjvSource?): AiSearch {
        val q = clean(query)
        if (q.isEmpty()) return AiSearch()
        if (crisis(q)) return AiSearch(error = "safety", safety = true)
        memo[q.lowercase()]?.let { return it }
        val out = try {
            val a = ask(Prophecies.SYSTEM, "Find Bible prophecies about: " + q.take(400), 700) {
                Regex("""\bNONE\b""").containsMatchIn(it) || Prophecies.parseAnswer(it).isNotEmpty()
            }
            val text = a.text.replace(Regex("<think>[\\s\\S]*?</think>"), "")
            val parsed = if (Regex("""^\s*NONE\b""", RegexOption.IGNORE_CASE).containsMatchIn(text)) emptyList()
            else Prophecies.parseAnswer(text).take(Prophecies.MAX + 3)
            val res = parsed.mapNotNull { Prophecies.resolveItem(it, kjv) }
            AiSearch(Prophecies.merge(lib, res), none = parsed.isEmpty(), provider = a.by)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            AiSearch(error = e.message ?: "error")
        }
        if (out.error == null) memo[q.lowercase()] = out
        return out
    }
}
