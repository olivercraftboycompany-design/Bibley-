package com.bibley.feature.ai

import com.bibley.core.model.Books
import com.bibley.core.model.store.BibleyJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** A Bible reference parsed the way the web's parseRef does: book index, chapter, first and last verse. */
data class VerseRef(val bookIdx: Int, val chapter: Int, val from: Int, val to: Int,
                    /** Set for a range into a later chapter (Genesis 1:31-2:3); [to] is then the end of [chapter]. */
                    val chapter2: Int = 0, val to2: Int = 0) {
    val label: String get() = "${Books[bookIdx].name} $chapter:$from" + when { chapter2 > 0 -> "-$chapter2:$to2"; to > from -> "-$to"; else -> "" }
}

object Refs {
    /** bibley-app.js REF_RE, verbatim. */
    val REF_RE = Regex("""\b((?:[123]|I{1,3}|First|Second|Third)\s?[A-Z][a-z]+|Song of (?:Solomon|Songs)|[A-Z][a-z]+)\.?\s(\d{1,3}):(\d{1,3})(?:\s?[-\u2010-\u2015]\s?(\d{1,3})(?::(\d{1,3}))?|,\s?(\d{1,3})(?![\d:]))?(?![\d:])""")
    val NOT_BOOK_WORDS = Regex("^(Chapter|Verse|Verses|Version|Page|Step|Part|Rule|Section|Room|Hour|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|At|By|In|On)$")

    /** bibley-local-ai.js REF_RE (any capitals), plus a range into a later chapter. */
    private val FIND_RE = Regex("""\b(?:([123]|iii|ii|i|first|second|third)\s*)?(song\s+of\s+(?:solomon|songs)|[a-z]+)\.?\s*(\d{1,3})(?:\s*:\s*(\d{1,3})(?:\s*[-\u2013\u2014]\s*(\d{1,3})(?:\s*:\s*(\d{1,3}))?)?)?(?!\d|:\d)""", RegexOption.IGNORE_CASE)

    /** A range whose end is in [end]'s chapter or, with [endVerse], a later one. */
    private fun range(b: Int, c: Int, v: Int, end: Int?, endVerse: Int?): VerseRef = when {
        end == null -> VerseRef(b, c, v, v)
        endVerse == null -> VerseRef(b, c, v, end.takeIf { it >= v } ?: v)
        end == c -> VerseRef(b, c, v, endVerse.takeIf { it >= v } ?: v)
        else -> VerseRef(b, c, v, VerseCounts.verses(b, c), end, endVerse)
    }

    /** Every reference typed in free text, in any case, as bibley-local-ai.js findByReference(), with where it was. */
    fun find(text: String): List<Pair<VerseRef, IntRange>> {
        val out = mutableListOf<Pair<VerseRef, IntRange>>()
        var at = 0
        while (true) {
            val m = FIND_RE.find(text, at) ?: break
            val (prefix, name, ch, v1, end, endVerse) = m.destructured
            var b = if (prefix.isNotEmpty()) Books.indexOf("$prefix $name") else -1
            var start = m.range.first
            // "isaiah" also reads as the numeral "i" + "saiah": try the word whole.
            if (b < 0 && prefix.isNotEmpty()) b = Books.indexOf(m.value.substring(0, m.groups[2]!!.range.last + 1 - m.range.first))
            if (b < 0) { b = Books.indexOf(name); if (b >= 0) start = m.groups[2]!!.range.first }
            val c = ch.toInt()
            // Not a book: look again right after this word ("read 2 kings" must still be found).
            if (b < 0) { at = m.groups[2]!!.range.last + 1; continue }
            at = m.range.last + 1
            if (c < 1 || c > Books[b].chapters || (v1.isEmpty() && name.length < 3)) continue
            val ref = if (v1.isEmpty()) VerseRef(b, c, 0, 0) else range(b, c, v1.toInt(), end.toIntOrNull(), endVerse.toIntOrNull())
            out += ref to (start..m.range.last)
        }
        return out
    }

    /** "John 3:16", "Song of Songs 2:4", "1 Cor 13:4-7"; null when it isn't a real book / chapter. */
    fun parse(ref: String): VerseRef? {
        val m = Regex("""^\s*(.+?)\.?\s+(\d{1,3})(?::(\d{1,3})(?:\s*[-\u2010-\u2015]\s*(\d{1,3})(?::(\d{1,3}))?)?)?\s*$""").find(ref) ?: return null
        val b = Books.indexOf(m.groupValues[1])
        if (b < 0) return null
        val c = m.groupValues[2].toInt()
        if (c < 1 || c > Books[b].chapters) return null
        val v = m.groupValues[3].toIntOrNull() ?: 1
        return range(b, c, v, m.groupValues[4].toIntOrNull(), m.groupValues[5].toIntOrNull())
    }

    /** bibley-app.js chatNavTarget: "open John 3", "go to Psalm 23:4", "take me to the book of Ruth 2". */
    fun navTarget(q: String): VerseRef? {
        val m = Regex("""^(?:please\s+|can you\s+|could you\s+)?(?:open(?:\s+up)?|go\s+to|goto|take\s+me\s+to|turn\s+to|jump\s+to|show\s+me|read)\s+(?:me\s+)?(?:the\s+book\s+of\s+)?(.+?)(?:\s+please)?$""",
            RegexOption.IGNORE_CASE).find(q.trim().trimEnd('.', '!')) ?: return null
        val rest = m.groupValues[1].replace(Regex("""\bchapter\s+""", RegexOption.IGNORE_CASE), "")
            .replace(Regex("""\s+verse\s+""", RegexOption.IGNORE_CASE), ":").trim()
        val r = Regex("""^((?:[123]|i{1,3}|first|second|third)?\s*[a-z][a-z .]*?)\s+(\d{1,3})(?:\s*:\s*(\d{1,3}))?$""", RegexOption.IGNORE_CASE).find(rest) ?: return null
        val b = Books.indexOf(r.groupValues[1].trim())
        if (b < 0) return null
        val c = r.groupValues[2].toInt()
        if (c < 1 || c > Books[b].chapters) return null
        val v = r.groupValues[3].toIntOrNull() ?: 0
        return VerseRef(b, c, v, v)
    }
}

/** The structured answer Bibley asks for (ANSWER_JSON_RULE): {reply, scripture: [refs], interpretation, life}. */
data class AnswerParts(val reply: String, val scripture: List<String>, val interpretation: String, val life: String) {
    fun asText(): String = buildString {
        append(reply.trim())
        if (scripture.isNotEmpty()) append("\n\nScripture: ").append(scripture.joinToString("; "))
        if (interpretation.isNotBlank()) append("\n\nInterpretation: ").append(interpretation.trim())
        if (life.isNotBlank()) append("\n\nFor your life: ").append(life.trim())
    }
}

object AnswerFormat {
    fun esc(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;")

    /** bibley-gemma.js stripThink: reasoning blocks are never shown. */
    fun stripThink(t: String) = t.replace(Regex("<think>[\\s\\S]*?(</think>|$)"), "").replace(Regex("</?think>"), "").trimStart()

    /** A JSON answer (possibly in a ``` fence); null when the text isn't one. */
    fun parseJson(text: String): AnswerParts? {
        val t = text.trim().removePrefix("```json").removePrefix("```").removeSuffix("```").trim()
        val start = t.indexOf('{'); val end = t.lastIndexOf('}')
        if (start < 0 || end <= start) return null
        val o = runCatching { BibleyJson.parseToJsonElement(t.substring(start, end + 1)) as? JsonObject }.getOrNull() ?: return null
        fun s(k: String) = (o[k] as? JsonPrimitive)?.takeIf { it.isString }?.content.orEmpty()
        val reply = s("reply").ifBlank { return null }
        val scr = when (val e = o["scripture"]) {
            is JsonArray -> e.mapNotNull { (it as? JsonPrimitive)?.content?.trim()?.takeIf { x -> x.isNotEmpty() } }
            is JsonPrimitive -> e.content.split(Regex("[;\n]")).map { it.trim() }.filter { it.isNotEmpty() }
            else -> emptyList()
        }
        return AnswerParts(reply, scr, s("interpretation"), s("life"))
    }

    /** What the reader sees of a model's raw text (a JSON answer becomes its labelled parts). */
    fun displayText(raw: String): String = stripThink(raw).let { parseJson(it)?.asText() ?: it }.trim()

    /**
     * bibley-app.js formatAiAnswer: escaped text, light markdown, every reference as a `.vref` button (the web checks
     * and opens them), line breaks as <br>. This is the HTML stored in the web's chat history.
     */
    fun toHtml(raw: String): String {
        var s = esc(raw.replace('\u202f', ' ').replace('\u00a0', ' ').replace(Regex("(\\d)\\s?[\u2010-\u2015]\\s?(\\d)"), "$1-$2").trim())
        s = s.replace(Regex("(?m)^\\s{0,3}#{1,6}\\s*"), "")
            .replace(Regex("\\*\\*([^*\\n]+)\\*\\*"), "<strong>$1</strong>")
            .replace(Regex("(^|[^*])\\*([^*\\n]+)\\*(?!\\*)"), "$1<em>$2</em>")
            .replace(Regex("(?m)^\\s*[-*\u2022]\\s+"), "\u2022 ")
        s = Refs.REF_RE.replace(s) { m ->
            val (book, ch, v1, v2raw, c2v, v3) = m.destructured
            var v2 = v2raw
            if (v2.isEmpty() && v3.isNotEmpty() && v3.toInt() > v1.toInt()) v2 = v3
            val word = book.replace(Regex("\\s+"), " ")
            val bi = Books.indexOf(word)
            if (bi < 0 && Refs.NOT_BOOK_WORDS.matches(word)) return@replace m.value
            val ref = (if (bi >= 0) Books[bi].name else word) + " $ch:$v1" + (if (v2.isNotEmpty()) "-$v2" + (if (c2v.isNotEmpty()) ":$c2v" else "") else "")
            "<button type=\"button\" class=\"vref\" data-ref=\"${esc(ref)}\" data-known=\"${if (bi >= 0) 1 else 0}\">${m.value}</button>"
        }
        return s.replace(Regex("\n{2,}"), "<br><br>").replace("\n", "<br>")
    }

    fun note(text: String) = "<div class=\"ai-engine-note\">${esc(text)}</div>"

    /** The web's b3Extras suggestion chips. */
    fun chips(suggest: List<String>): String = if (suggest.isEmpty()) "" else
        "<div class=\"b3-sugg\">" + suggest.joinToString("") { "<button type=\"button\" class=\"b3-chip\" data-q=\"${esc(it)}\">${esc(it)}</button>" } + "</div>"
}

/** One piece of a message as the native chat draws it. */
sealed interface Seg {
    data class Text(val text: String, val bold: Boolean = false, val italic: Boolean = false) : Seg
    data class Ref(val label: String, val ref: String, val known: Boolean) : Seg
}

/** A stored message ready to draw: its body, notes under it (engine, cap…), sources and suggestion chips. */
data class Rendered(val body: List<Seg>, val notes: List<String>, val sources: List<Source>, val chips: List<String>) {
    val plain: String get() = body.joinToString("") { when (it) { is Seg.Text -> it.text; is Seg.Ref -> it.label } }
}

/**
 * Reads the HTML the web stores for an answer (sanitised, from formatAiAnswer / renderAiAnswer / notes) into [Rendered].
 * Tolerant on purpose: unknown tags are dropped and their text kept; buttons other than `.vref` (Try again, Stop…)
 * and hidden state are left out, like the web's chatTurn does.
 */
object HtmlView {
    private val SKIP = setOf("bsafe-act", "b3-st", "ai-bible-text", "vref-text", "ai-json-bad", "lai-theo", "gm-need")
    private val BLOCK = setOf("div", "p", "li", "ul", "ol", "section", "details", "summary", "h1", "h2", "h3", "h4", "blockquote", "tr")

    fun user(text: String) = Rendered(listOf(Seg.Text(text)), emptyList(), emptyList(), emptyList())

    fun parse(html: String, sources: List<Source> = emptyList()): Rendered {
        val body = mutableListOf<Seg>(); val notes = mutableListOf<String>(); val chips = mutableListOf<String>()
        data class Frame(val tag: String, val cls: Set<String>, val attrs: Map<String, String>)
        val stack = ArrayDeque<Frame>()
        var noteBuf: StringBuilder? = null; var refBuf: StringBuilder? = null; var refAttrs: Map<String, String> = emptyMap()
        var chipBuf: StringBuilder? = null; var chipQ = ""
        var skipDepth = 0
        fun bold() = stack.any { it.tag == "strong" || it.tag == "b" || it.cls.contains("ref") }
        fun italic() = stack.any { it.tag == "em" || it.tag == "i" }
        fun emit(t: String) {
            if (t.isEmpty() || skipDepth > 0) return
            when {
                refBuf != null -> refBuf!!.append(t)
                chipBuf != null -> chipBuf!!.append(t)
                noteBuf != null -> noteBuf!!.append(t)
                else -> {
                    val b = bold(); val i = italic(); val last = body.lastOrNull()
                    if (last is Seg.Text && last.bold == b && last.italic == i) body[body.size - 1] = last.copy(text = last.text + t) else body += Seg.Text(t, b, i)
                }
            }
        }
        fun newline() {
            if (skipDepth > 0 || noteBuf != null || refBuf != null || chipBuf != null) return
            val last = body.lastOrNull() as? Seg.Text
            if (body.isNotEmpty() && (last == null || !last.text.endsWith("\n"))) emit("\n")
        }
        val tagRe = Regex("""<(/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|<!--[\s\S]*?-->""")
        var pos = 0
        for (m in tagRe.findAll(html)) {
            emit(decode(html.substring(pos, m.range.first)))
            pos = m.range.last + 1
            if (m.value.startsWith("<!--")) continue
            val closing = m.groupValues[1] == "/"; val tag = m.groupValues[2].lowercase()
            val attrs = attrs(m.groupValues[3]); val cls = attrs["class"].orEmpty().split(' ').filter { it.isNotBlank() }.toSet()
            if (tag == "br") { if (skipDepth == 0 && noteBuf == null) emit("\n"); continue }
            if (tag in setOf("img", "input", "hr", "meta", "link", "source", "wbr")) continue
            if (!closing) {
                val skip = cls.any { it in SKIP } || attrs.containsKey("hidden") || tag == "script" || tag == "style" || tag == "svg" ||
                    (tag == "button" && !cls.contains("vref") && !cls.contains("b3-chip"))
                stack.addLast(Frame(tag, cls, attrs))
                if (skip || skipDepth > 0) { skipDepth++; continue }
                when {
                    cls.contains("ai-engine-note") -> noteBuf = StringBuilder()
                    tag == "button" && cls.contains("vref") -> { refBuf = StringBuilder(); refAttrs = attrs }
                    tag == "button" && cls.contains("b3-chip") -> { chipBuf = StringBuilder(); chipQ = decode(attrs["data-q"].orEmpty()) }
                    cls.contains("sources") -> { skipDepth++ }
                    tag in BLOCK -> newline()
                }
            } else {
                // Pop up to the matching open tag (tolerates unclosed inline tags).
                val idx = stack.indexOfLast { it.tag == tag }
                if (idx < 0) continue
                while (stack.size > idx) {
                    val f = stack.removeLast()
                    if (skipDepth > 0) { skipDepth--; continue }
                    when {
                        f.cls.contains("ai-engine-note") && noteBuf != null -> { noteBuf.toString().trim().takeIf { it.isNotEmpty() }?.let { notes += it }; noteBuf = null }
                        f.tag == "button" && refBuf != null -> {
                            val label = refBuf.toString()
                            val ref = decode(refAttrs["data-ref"] ?: label)
                            // A known book is not enough: John 3:99 must not look like a real link.
                            val real = refAttrs["data-known"] != "0" && Refs.parse(ref)?.let(VerseCounts::exists) == true
                            emit2(body, Seg.Ref(label, ref, real), bold())
                            refBuf = null
                        }
                        f.tag == "button" && chipBuf != null -> { chips += chipQ.ifBlank { chipBuf.toString().trim() }; chipBuf = null }
                        f.tag in BLOCK -> newline()
                    }
                }
            }
        }
        emit(decode(html.substring(pos)))
        // Tidy whitespace: collapse runs, trim, keep at most one blank line.
        val tidy = body.mapNotNull { s -> if (s is Seg.Text) s.copy(text = s.text.replace(Regex("[ \t]+"), " ").replace(Regex(" ?\n ?"), "\n")) else s }.toMutableList()
        if (tidy.firstOrNull() is Seg.Text) tidy[0] = (tidy[0] as Seg.Text).let { it.copy(text = it.text.trimStart()) }
        if (tidy.lastOrNull() is Seg.Text) tidy[tidy.size - 1] = (tidy.last() as Seg.Text).let { it.copy(text = it.text.trimEnd()) }
        val merged = tidy.map { if (it is Seg.Text) it.copy(text = it.text.replace(Regex("\n{3,}"), "\n\n")) else it }.filter { it !is Seg.Text || it.text.isNotEmpty() }
        val missing = merged.filterIsInstance<Seg.Ref>().filter { !it.known }.map { it.label }.distinct()
        if (missing.isNotEmpty()) notes += missing.joinToString(", ") + (if (missing.size == 1) " isn't" else " aren't") + " in the Bible, so don't rely on " + (if (missing.size == 1) "it." else "them.")
        return Rendered(merged, notes, sources, chips)
    }

    private fun emit2(body: MutableList<Seg>, s: Seg, @Suppress("UNUSED_PARAMETER") bold: Boolean) { body += s }

    private fun attrs(s: String): Map<String, String> =
        Regex("""([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?""").findAll(s)
            .associate { it.groupValues[1].lowercase() to (it.groupValues[2].ifEmpty { it.groupValues[3].ifEmpty { it.groupValues[4] } }) }

    fun decode(s: String): String = s.replace(Regex("&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos|nbsp|#39);")) { m ->
        when (val e = m.groupValues[1]) {
            "amp" -> "&"; "lt" -> "<"; "gt" -> ">"; "quot" -> "\""; "apos", "#39" -> "'"; "nbsp" -> " "
            else -> runCatching { String(Character.toChars(if (e.startsWith("#x") || e.startsWith("#X")) e.substring(2).toInt(16) else e.substring(1).toInt())) }.getOrDefault(m.value)
        }
    }
}
