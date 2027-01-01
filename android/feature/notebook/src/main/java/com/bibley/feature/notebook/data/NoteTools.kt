package com.bibley.feature.notebook.data

import java.io.ByteArrayOutputStream
import java.util.zip.CRC32
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/** Find and replace (the web's findReplace): matches skip the hidden parts of the Markdown (format tags, link targets, [[ids). */
object FindReplace {
    private val HIDDEN = Regex("</?(?:u|color|size|hl|font)(?::[a-z]+)?>|\\]\\([^\\s)]+\\)|\\[\\[[^\\[\\]\\n|]+\\|?")

    fun hits(text: String, query: String, matchCase: Boolean): List<IntRange> {
        if (query.isEmpty()) return emptyList()
        val hidden = HIDDEN.findAll(text).map { it.range }.toList()
        val re = Regex(Regex.escape(query), if (matchCase) emptySet() else setOf(RegexOption.IGNORE_CASE))
        return re.findAll(text).map { it.range }.filter { r -> hidden.none { h -> r.first <= h.last && r.last >= h.first } }.toList()
    }

    /** Replaces every hit; returns the new text and how many were replaced. */
    fun replaceAll(text: String, query: String, with: String, matchCase: Boolean): Pair<String, Int> {
        val found = hits(text, query, matchCase)
        if (found.isEmpty()) return text to 0
        val sb = StringBuilder(); var at = 0
        for (r in found) { sb.append(text, at, r.first).append(with); at = r.last + 1 }
        sb.append(text.substring(at))
        return sb.toString() to found.size
    }

    /** The web's Find next: the first hit at or after [from], else the first. */
    fun next(text: String, query: String, matchCase: Boolean, from: Int): IntRange? {
        val found = hits(text, query, matchCase)
        return found.firstOrNull { it.first >= from } ?: found.firstOrNull()
    }
}

/** Exports (the web's mdOf / noteText / fileName / wordNote / printHtml / imageNote text). Pure Kotlin. */
object NoteExport {
    /** The web's fileName(t, ext). */
    fun fileName(t: String?, ext: String): String {
        val base = (t ?: "note").replace(Regex("[^\\w\\- ]+"), "").trim().replace(Regex("\\s+"), "-").take(60).ifEmpty { "note" }
        return "$base.$ext"
    }

    /** Headings for "Table of contents" (the web's noteContents): level and plain title, skipping code blocks. */
    fun headings(body: String): List<Pair<Int, String>> {
        val out = ArrayList<Pair<Int, String>>(); var fenced = false
        for (l in body.split("\n")) {
            if (Regex("^\\s*```").containsMatchIn(l)) { fenced = !fenced; continue }
            if (fenced) continue
            val m = Regex("^(#{1,3})\\s+(.+)").find(l) ?: continue
            out += m.groupValues[1].length to Markdown.plain(m.groupValues[2]).trim()
        }
        return out
    }

    /** The web's mdOf(it): title, notebook · date, verse, body with [[links]] as titles, tags. */
    fun markdown(title: String, notebookName: String, date: String, body: String, tags: List<String>, verse: Pair<String, String>? = null, linkTitle: (String, String?) -> String): String {
        val l = mutableListOf("# " + title.ifEmpty { "Untitled" }, "", "_" + notebookName + " \u00b7 " + date + "_", "")
        if (verse != null) l += listOf("> \"${verse.first}\" \u2014 ${verse.second}", "")
        l += NoteLinks.RX.replace(body.trim()) { m -> "[[" + linkTitle(m.groupValues[1], m.groups[2]?.value).replace(Regex("[\\[\\]|]"), " ") + "]]" }
        if (tags.isNotEmpty()) l += listOf("", tags.joinToString(" ") { "#$it" })
        return l.joinToString("\n").replace(Regex("\n{3,}"), "\n\n").trim() + "\n"
    }

    private fun esc(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

    private fun inlineHtml(t: String, noteTitle: (String, String?) -> String?): String = Markdown.inline(t, noteTitle).joinToString("") { s ->
        var h = esc(s.text)
        if (s.bold) h = "<b>$h</b>"; if (s.italic) h = "<i>$h</i>"; if (s.strike) h = "<s>$h</s>"; if (s.underline) h = "<u>$h</u>"
        if (s.highlight != null) h = "<mark>$h</mark>"
        if (s.url != null) h = "<a href=\"${esc(s.url)}\">$h</a>"
        h
    }

    /** The note as HTML for printing / Save as PDF (the web's render() used by printHtml). */
    fun html(body: String, noteTitle: (String, String?) -> String? = { _, l -> l }): String {
        val sb = StringBuilder()
        for (b in Markdown.parse(body)) sb.append(when (b) {
            is Markdown.Heading -> "<h${b.level + 1}>${inlineHtml(b.text, noteTitle)}</h${b.level + 1}>"
            is Markdown.Para -> "<p>${inlineHtml(b.text, noteTitle)}</p>"
            Markdown.Gap -> ""
            is Markdown.Bullet -> "<p style=\"margin-left:${18 + b.depth * 18}px\">\u2022 ${inlineHtml(b.text, noteTitle)}</p>"
            is Markdown.Numbered -> "<p style=\"margin-left:${18 + b.depth * 18}px\">${b.n}. ${inlineHtml(b.text, noteTitle)}</p>"
            is Markdown.Check -> "<p style=\"margin-left:${18 + b.depth * 18}px\">${if (b.done) "\u2611" else "\u2610"} ${inlineHtml(b.text, noteTitle)}</p>"
            is Markdown.Quote -> "<blockquote>${b.lines.joinToString("<br>") { inlineHtml(it, noteTitle) }}${b.cites.joinToString("") { "<br><cite>\u2014 ${esc(it)}</cite>" }}</blockquote>"
            is Markdown.Callout -> "<blockquote><b>${esc(b.label)}</b><br>${b.lines.joinToString("<br>") { inlineHtml(it, noteTitle) }}</blockquote>"
            Markdown.Rule -> "<hr>"
            is Markdown.Code -> "<pre>${esc(b.text)}</pre>"
            is Markdown.Table -> "<table>" + b.rows.mapIndexed { i, r -> "<tr>" + r.joinToString("") { c -> if (i == 0) "<th>${inlineHtml(c, noteTitle)}</th>" else "<td>${inlineHtml(c, noteTitle)}</td>" } + "</tr>" }.joinToString("") + "</table>"
        })
        return sb.toString()
    }

    /** A whole printable page (the web's printHtml wrapper), light paper, serif. */
    fun printPage(title: String, inner: String, footer: String): String =
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>${esc(title)}</title><style>" +
            "body{font-family:Georgia,serif;color:#1d2437;margin:32px;line-height:1.6}h1{font-size:26px}h2{font-size:21px}h3{font-size:18px}h4{font-size:16px}" +
            "blockquote{border-left:3px solid #c9a867;margin:12px 0;padding:4px 14px;color:#444}pre{background:#f4f1ea;padding:10px;white-space:pre-wrap}" +
            "table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:4px 8px}.meta{color:#777;font-size:13px}.foot{color:#999;font-size:12px;margin-top:32px}" +
            "</style></head><body><h1>${esc(title)}</h1>$inner<p class=\"foot\">${esc(footer)}</p></body></html>"

    fun noteHtml(notebookName: String, date: String, verseText: String?, body: String, noteTitle: (String, String?) -> String?): String =
        "<div class=\"meta\">${esc(notebookName)} \u00b7 ${esc(date)}</div>" + (verseText?.takeIf { it.isNotEmpty() }?.let { "<blockquote>${esc(it)}</blockquote>" } ?: "") + html(body, noteTitle)

    // ---- Word (.docx), the web's wordNote(): one document.xml with runs for bold/italic/strike/underline/highlight ----

    private fun xml(t: String) = esc(t.replace(Regex("[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f]"), "")).replace("'", "&#39;")
    private fun run(t: String, props: String = "") = "<w:r>${if (props.isNotEmpty()) "<w:rPr>$props</w:rPr>" else ""}<w:t xml:space=\"preserve\">${xml(t)}</w:t></w:r>"
    private fun par(x: String, opts: String = "") = "<w:p>${if (opts.isNotEmpty()) "<w:pPr>$opts</w:pPr>" else ""}$x</w:p>"
    private val HL = mapOf("green" to "green", "blue" to "cyan", "pink" to "magenta", "orange" to "darkYellow", "purple" to "darkMagenta", "gold" to "yellow")
    private fun runs(t: String, base: String = "", noteTitle: (String, String?) -> String?): String = Markdown.inline(t, noteTitle).joinToString("") { s ->
        run(s.text, base + (if (s.bold) "<w:b/>" else "") + (if (s.italic) "<w:i/>" else "") + (if (s.strike) "<w:strike/>" else "") +
            (if (s.underline || s.url != null) "<w:u w:val=\"single\"/>" else "") + (s.highlight?.let { "<w:highlight w:val=\"${HL[it] ?: "yellow"}\"/>" } ?: ""))
    }

    fun docxBody(title: String, body: String, noteTitle: (String, String?) -> String? = { _, l -> l }): String {
        val sb = StringBuilder(par(run(title.ifEmpty { "Untitled" }, "<w:b/><w:sz w:val=\"42\"/>")))
        val ind = { d: Int -> "<w:ind w:left=\"${240 + 240 * d}\"/>" }
        for (b in Markdown.parse(body)) sb.append(when (b) {
            is Markdown.Heading -> { val z = mapOf(1 to 32, 2 to 28, 3 to 24)[b.level] ?: 24; par(runs(b.text, "<w:b/><w:sz w:val=\"$z\"/>", noteTitle), "<w:outlineLvl w:val=\"${b.level - 1}\"/>") }
            is Markdown.Para -> par(runs(b.text, "", noteTitle))
            Markdown.Gap -> ""
            is Markdown.Bullet -> par(run("\u2022 ") + runs(b.text, "", noteTitle), ind(b.depth))
            is Markdown.Numbered -> par(run("${b.n}. ") + runs(b.text, "", noteTitle), ind(b.depth))
            is Markdown.Check -> par(run(if (b.done) "\u2611 " else "\u2610 ") + runs(b.text, "", noteTitle), ind(b.depth))
            is Markdown.Quote -> (b.lines + b.cites.map { "\u2014 $it" }).joinToString("") { par(runs(it, "<w:i/>", noteTitle), "<w:ind w:left=\"360\"/>") }
            is Markdown.Callout -> (listOf(b.label) + b.lines).joinToString("") { par(runs(it, "<w:i/>", noteTitle), "<w:ind w:left=\"360\"/>") }
            Markdown.Rule -> par(run("\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500"))
            is Markdown.Code -> b.text.split("\n").joinToString("") { par(run(it, "<w:rFonts w:ascii=\"Consolas\" w:hAnsi=\"Consolas\"/>")) }
            is Markdown.Table -> "<w:tbl><w:tblPr><w:tblBorders>" + listOf("top", "left", "bottom", "right", "insideH", "insideV").joinToString("") { "<w:$it w:val=\"single\" w:sz=\"4\"/>" } +
                "</w:tblBorders></w:tblPr><w:tblGrid>" + (b.rows.firstOrNull() ?: emptyList()).joinToString("") { "<w:gridCol w:w=\"2400\"/>" } + "</w:tblGrid>" +
                b.rows.mapIndexed { i, r -> "<w:tr>" + r.joinToString("") { c -> "<w:tc>" + par(runs(c, if (i == 0) "<w:b/>" else "", noteTitle)) + "</w:tc>" } + "</w:tr>" }.joinToString("") + "</w:tbl>"
        })
        return sb.toString()
    }

    /** A complete .docx (the web's storeZip with the three parts Word needs; entries are stored, not compressed, like the web). */
    fun docx(title: String, body: String, noteTitle: (String, String?) -> String? = { _, l -> l }): ByteArray {
        val ns = "http://schemas.openxmlformats.org/"
        val head = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
        val files = linkedMapOf(
            "[Content_Types].xml" to "$head<Types xmlns=\"${ns}package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/></Types>",
            "_rels/.rels" to "$head<Relationships xmlns=\"${ns}package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"${ns}officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/></Relationships>",
            "word/document.xml" to "$head<w:document xmlns:w=\"${ns}wordprocessingml/2006/main\"><w:body>${docxBody(title, body, noteTitle)}</w:body></w:document>",
        )
        val bos = ByteArrayOutputStream()
        ZipOutputStream(bos).use { z ->
            for ((name, text) in files) {
                val d = text.toByteArray(Charsets.UTF_8)
                val e = ZipEntry(name).apply { method = ZipEntry.STORED; size = d.size.toLong(); compressedSize = d.size.toLong(); crc = CRC32().also { it.update(d) }.value }
                z.putNextEntry(e); z.write(d); z.closeEntry()
            }
        }
        return bos.toByteArray()
    }

    const val DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    /** What the verse-card image shows (the web's imageNote): title, the text (at most ~2,500 chars) and the first verse. */
    data class Card(val title: String, val text: String, val ref: String?)
    fun card(title: String, body: String): Card? {
        val text = Markdown.plain(body).trim()
        if (text.isEmpty()) return null
        return Card(title.ifEmpty { "Study note" }, text.take(2500), Refs.find(body).firstOrNull()?.ref?.label)
    }
}

/** Insert verse (the web's groupVerses / quoteOf). */
data class FoundVerse(val b: Int, val c: Int, val v: Int, val ref: String, val text: String)
object VerseQuotes {
    fun group(vs: List<FoundVerse>): List<List<FoundVerse>> {
        val g = ArrayList<MutableList<FoundVerse>>()
        for (v in vs) { val l = g.lastOrNull(); if (l != null && l[0].b == v.b && l[0].c == v.c && l.last().v == v.v - 1) l += v else g += mutableListOf(v) }
        return g
    }
    fun label(vs: List<FoundVerse>): String = if (vs.size > 1) vs[0].ref + "\u2013" + vs.last().v else vs[0].ref
    fun quote(vs: List<FoundVerse>, tr: String = "kjv"): String = "> \"${vs.joinToString(" ") { it.text }}\" \u2014 ${label(vs)} (${tr.uppercase()})"

    /** The web's insertAt(text, block=true): the quote on its own paragraph. Returns the new text and the caret. */
    fun insertBlock(v: String, s: Int, e: Int, text: String): Pair<String, Int> {
        val b4 = v.substring(0, s).trimEnd(' ', '\t')
        val lead = when { b4.isEmpty() -> ""; b4.endsWith("\n\n") -> ""; b4.endsWith("\n") -> "\n"; else -> "\n\n" }
        val t = lead + text + if (v.substring(e).startsWith("\n")) "\n" else "\n\n"
        val out = v.substring(0, s) + t + v.substring(e)
        return out to s + t.length
    }
}

/** Grammar check (the web's G_SYS / gClean / gOk / diff and the masking of quoted verses). */
object Grammar {
    const val SYS = "You are a careful proofreader for a personal Bible-study notebook. Fix ONLY spelling, punctuation, capitalization and grammar. " +
        "Do NOT rewrite, reword, shorten or expand the author's sentences, voice or ideas. Do NOT add commentary, notes, explanations or a preamble. " +
        "Keep every line break and blank line exactly where it is. Keep all Markdown exactly as it is: # and ## headings, **bold**, *italic*, > quotes, > [!NOTE] callouts, - and 1. lists, - [ ] and - [x] checklists, --- dividers, ``` code blocks. " +
        "Capitalize Bible book names in references (john 3:16 becomes John 3:16) but never change chapter or verse numbers. " +
        "Tokens like [[Q1]] stand for quoted Bible verses: copy them unchanged, each on its own line. " +
        "Reply with the corrected text only, wrapped exactly like this: <corrected>\n...text...\n</corrected>"

    fun user(text: String) = "Proofread this text:\n<text>\n$text\n</text>"
    fun maxTokens(text: String) = minOf(480, kotlin.math.ceil(text.length / 2.6).toInt() + 120)

    fun clean(out: String): String {
        var t = out.replace(Regex("<think>[\\s\\S]*?</think>"), "")
        val m = Regex("<corrected>\\s*\\n?([\\s\\S]*?)\\n?\\s*</corrected>", RegexOption.IGNORE_CASE).find(t) ?: Regex("<corrected>\\s*\\n?([\\s\\S]*)$", RegexOption.IGNORE_CASE).find(t)
        t = if (m != null) m.groupValues[1] else t.replace(Regex("^\\s*(here(?:'s| is)[^\\n]*|sure[^\\n]*|corrected(?: text)?:?)\\s*\\n", RegexOption.IGNORE_CASE), "")
        t = t.replace(Regex("^\\s*```[a-z]*\\s*\\n", RegexOption.IGNORE_CASE), "").replace(Regex("\\n\\s*```\\s*$"), "")
        return t.replace(Regex("^\\n+|\\s+$"), "")
    }

    fun ok(a: String, b: String): Boolean =
        Regex("\\[\\[Q\\d+]]").findAll(a).all { b.contains(it.value) } && b.length > a.length * 0.6 && b.length < a.length * 1.5 + 40

    /** Lines that quote a verse (`> "…`) become [[Qn]] so the AI never touches Scripture. */
    fun mask(orig: String): Pair<String, List<String>> {
        val q = ArrayList<String>()
        val masked = orig.split("\n").joinToString("\n") { l -> if (Regex("^\\s*>\\s*[\"\\u201c]").containsMatchIn(l)) { q += l; "[[Q${q.size}]]" } else l }
        return masked to q
    }
    fun unmask(s: String, q: List<String>): String = Regex("\\[\\[Q(\\d+)]]").replace(s) { m -> q.getOrNull(m.groupValues[1].toInt() - 1) ?: m.value }

    /** Paragraph groups of at most ~2,500 characters (the web's parts). */
    fun parts(masked: String): List<String> {
        val out = ArrayList<String>(); var buf = ""
        val paras = Regex("(\\n{2,})").split(masked).let { pieces ->
            // keep separators like JS split with a capture group
            val seps = Regex("\\n{2,}").findAll(masked).map { it.value }.toList()
            pieces.flatMapIndexed { i, p -> if (i < seps.size) listOf(p, seps[i]) else listOf(p) }
        }
        for (p in paras) { if ((buf + p).length > 2500 && buf.isNotBlank()) { out += buf; buf = "" }; buf += p }
        if (buf.isNotEmpty()) out += buf
        return out
    }

    fun onlyQuotes(p: String) = Regex("^\\s*(\\[\\[Q\\d+]]\\s*)+$").matches(p)

    /** Word diff (the web's diff): ops "=", "-", "+". */
    fun diff(a: String, b: String): List<Pair<Char, String>> {
        fun split(s: String): List<String> { val out = ArrayList<String>(); var last = 0; for (m in Regex("\\s+").findAll(s)) { out += s.substring(last, m.range.first); out += m.value; last = m.range.last + 1 }; out += s.substring(last); return out }
        val A = split(a); val B = split(b); val n = A.size; val m = B.size
        if (n.toLong() * m > 4_000_000) return listOf('-' to a, '+' to b)
        val D = Array(n + 1) { IntArray(m + 1) }
        for (i in n - 1 downTo 0) for (j in m - 1 downTo 0) D[i][j] = if (A[i] == B[j]) D[i + 1][j + 1] + 1 else maxOf(D[i + 1][j], D[i][j + 1])
        val out = ArrayList<Pair<Char, StringBuilder>>()
        fun push(op: Char, t: String) { val l = out.lastOrNull(); if (l != null && l.first == op) l.second.append(t) else out += op to StringBuilder(t) }
        var i = 0; var j = 0
        while (i < n && j < m) { if (A[i] == B[j]) { push('=', A[i]); i++; j++ } else if (D[i + 1][j] >= D[i][j + 1]) push('-', A[i++]) else push('+', B[j++]) }
        while (i < n) push('-', A[i++]); while (j < m) push('+', B[j++])
        return out.map { it.first to it.second.toString() }.filter { it.second.isNotEmpty() }
    }

    fun changes(d: List<Pair<Char, String>>): Int = d.count { it.first == '+' }.takeIf { it > 0 } ?: d.count { it.first == '-' }
}

/** The writing helper and Proverb maker (bibley-writehelp.js): prompts and answer parsing. */
object WriteHelp {
    const val KEY = "bibley_write_v1"
    val KINDS = listOf("general" to "General", "clarity" to "Clarity", "theology" to "Theology check", "tone" to "Tone", "grammar" to "Grammar")
    private val FOCUS = mapOf(
        "general" to "Give balanced, overall feedback on the ideas, structure and clarity.",
        "clarity" to "Focus on clarity: places a reader could get lost, vague claims, jumps in logic, long or tangled sentences.",
        "theology" to "Focus on theology: check each claim against the plain teaching of the Bible, gently flag anything doubtful or overstated, and name the verses that support or challenge it. Respect that Christians differ on secondary matters; say so where relevant.",
        "tone" to "Focus on tone: warmth, humility, how it would land with a reader, anything that sounds preachy, harsh or unclear in intent.",
        "grammar" to "Focus on spelling, grammar and punctuation. Quote each problem briefly and give the fix.",
    )
    const val MAX_FB = 6000
    const val MAX_PARA = 1200
    const val FB_SYS = "You are a kind, honest writing coach helping a Christian write a personal Bible-study note or article. You give your opinion as suggestions only; you never rewrite the whole text.\n" +
        "Answer in exactly these four sections, each label on its own line, in this order:\n" +
        "OVERALL:\n(2-3 sentences: your overall take and what is strong about it)\n" +
        "UNCLEAR:\n- (up to 3 bullets: what is unclear, weak or unsupported; quote a few words so the writer can find it)\n" +
        "SUGGESTIONS:\n- (up to 4 bullets: concrete, specific suggestions, each one sentence or two)\n" +
        "SCRIPTURE:\n- <Book> <chapter>:<verse> | supports OR challenges | (one short sentence why)\n" +
        "(up to 3 verses; use the 66-book canon, standard English book names and King James verse numbering; only references you are sure exist; write NONE if no verse fits)\n" +
        "Rules: plain text, no Markdown, no headings other than the four labels, no preamble, no closing remarks. Do not quote Bible verse text, give only references. " +
        "Do not invent Hebrew or Greek words. If the text is very short, keep the feedback short."
    const val PV_SYS = "You write short sayings in the style of the book of Proverbs (King Solomon's wisdom sayings): 2 to 4 short lines, using Hebrew parallelism " +
        "(the second line echoes, contrasts or completes the first), concrete images, plain dignified English. " +
        "Write ONE new saying that draws the given Bible verses together into a single unified thought and fits the theme of the writer's paragraph. " +
        "Do not copy any verse word for word, do not add references, a title, quotation marks, commentary or explanation. " +
        "Reply with only the saying, wrapped exactly like this:\n<proverb>\nline one\nline two\n</proverb>"

    fun stripThink(t: String) = t.replace(Regex("<think>[\\s\\S]*?(</think>|$)"), "").replace(Regex("</?think>"), "").trim()

    /** bibley-writehelp.js plain(). */
    fun plain(md: String): String = md.replace(Regex("(?m)^\\s*```.*$"), "").replace(Regex("\\*\\*([^*\\n]+?)\\*\\*"), "$1")
        .replace(Regex("(^|[^*\\w])\\*([^*\\n]+?)\\*(?!\\w)"), "$1$2").replace(Regex("(?m)^#{1,3}\\s+"), "").replace(Regex("(?m)^\\s*>\\s?\\[!(\\w+)]\\s*"), "")
        .replace(Regex("(?m)^\\s*>\\s?"), "").replace(Regex("(?m)^\\s*(-{3,}|\\*{3,}|_{3,})\\s*$"), "").replace(Regex("(?m)^\\s*[-*]\\s\\[[ xX]]\\s?"), "- ")
        .replace(Regex("\\n{3,}"), "\n\n").trim()

    fun fbUser(text: String, kind: String, title: String): String {
        val k = KINDS.firstOrNull { it.first == kind } ?: KINDS[0]
        return "Kind of feedback wanted: ${k.second}. ${FOCUS[k.first]}\n\n" + (if (title.isNotEmpty()) "Title: $title\n" else "") + "Text:\n<text>\n$text\n</text>"
    }

    data class VerseRef(val b: Int, val c: Int, val v1: Int, val v2: Int) {
        val ref: Ref get() = Ref(b, c, v1, if (v2 > v1) v2 else null)
        val label: String get() = com.bibley.core.model.Books[b].name + " $c:$v1" + if (v2 > v1) "-$v2" else ""
    }
    data class ScriptureNote(val r: VerseRef, val how: String, val why: String, val text: String = "")
    data class Feedback(val overall: String, val unclear: List<String>, val suggestions: List<String>, val scripture: List<ScriptureNote>) {
        val ok: Boolean get() = overall.isNotEmpty() && (unclear.isNotEmpty() || suggestions.isNotEmpty())
    }

    private val REF_RE = Regex("((?:[1-3]\\s?)?[A-Za-z][A-Za-z .]{1,24}?)\\s+(\\d{1,3}):(\\d{1,3})(?:\\s*[-\\u2013]\\s*(\\d{1,3}))?")
    fun parseRef(s: String): VerseRef? {
        val m = REF_RE.find(s) ?: return null
        val b = Refs.bookFrom(m.groupValues[1].trim()).takeIf { it >= 0 } ?: return null
        val v1 = m.groupValues[3].toInt()
        val v2 = m.groupValues[4].toIntOrNull()?.let { maxOf(v1, minOf(it, v1 + 5)) } ?: v1
        return VerseRef(b, m.groupValues[2].toInt(), v1, v2)
    }

    fun parseFeedback(raw: String): Feedback {
        val t = stripThink(raw).replace("\r", "").replace("**", "").replace(Regex("(?m)^#+\\s*"), "")
        val re = Regex("(?im)^\\s*(OVERALL|UNCLEAR|SUGGESTIONS|SCRIPTURE)(?:\\s*\\([^)]*\\))?\\s*:\\s*")
        val idx = re.findAll(t).toList()
        var overall = ""; var unclear = emptyList<String>(); var sug = emptyList<String>(); var scr = emptyList<ScriptureNote>()
        idx.forEachIndexed { i, x ->
            val s = t.substring(x.range.last + 1, if (i + 1 < idx.size) idx[i + 1].range.first else t.length).trim()
            val items = s.split("\n").map { it.replace(Regex("^\\s*(?:[-*\\u2022]|\\d+[.)])\\s*"), "").trim() }.filter { it.isNotEmpty() && !Regex("^\\(?none\\)?\\.?$", RegexOption.IGNORE_CASE).matches(it) }
            when (x.groupValues[1].uppercase()) {
                "OVERALL" -> overall = items.joinToString(" ")
                "UNCLEAR" -> unclear = items.take(5)
                "SUGGESTIONS" -> sug = items.take(6)
                "SCRIPTURE" -> scr = items.take(4).mapNotNull { l ->
                    val p = l.split("|").map { it.trim() }
                    val r = parseRef(p[0]) ?: return@mapNotNull null
                    val how = if (Regex("challeng", RegexOption.IGNORE_CASE).containsMatchIn(p.getOrNull(1) ?: l)) "challenges" else "supports"
                    val why = (if (p.size > 2) p.drop(2).joinToString(" ") else p.getOrNull(1)?.takeIf { !Regex("^(supports|challenges)$", RegexOption.IGNORE_CASE).matches(it) } ?: "")
                        .replace(Regex("^(supports|challenges)\\s*[:,-]?\\s*", RegexOption.IGNORE_CASE), "")
                    ScriptureNote(r, how, why)
                }
            }
        }
        return Feedback(overall, unclear, sug, scr)
    }

    fun parseProverb(raw: String): List<String>? {
        var t = stripThink(raw)
        val m = Regex("<proverb>\\s*([\\s\\S]*?)\\s*(?:</proverb>|$)", RegexOption.IGNORE_CASE).find(t)
        t = m?.groupValues?.get(1) ?: t.replace(Regex("^\\s*(here(?:'s| is)[^\\n]*|sure[^\\n]*|proverb:?)\\s*\\n", RegexOption.IGNORE_CASE), "")
        var lines = t.replace("**", "").split("\n").map { it.replace(Regex("^\\s*(?:[-*>\\u2022]|\\d+[.)])\\s*"), "").replace(Regex("^[\"\\u201c\\u201d]+|[\"\\u201c\\u201d]+$"), "").trim() }
            .filter { it.isNotEmpty() && !Regex("^(\\(|note:|inspired by|references?:|[1-3]?\\s?[A-Z][a-z]+ \\d+:\\d+)", RegexOption.IGNORE_CASE).containsMatchIn(it) }
        if (lines.size > 4) lines = lines.take(4)
        return if (lines.size >= 2 && lines.all { it.length <= 160 }) lines else null
    }

    fun pvUser(para: String, verses: List<FoundVerse>) = "The writer's paragraph:\n<paragraph>\n$para\n</paragraph>\n\nThe Bible verses to draw together (KJV):\n" +
        verses.joinToString("\n") { "- ${it.ref}: ${it.text}" }

    fun proverbMd(lines: List<String>, verses: List<FoundVerse>) =
        lines.joinToString("\n") { "> *" + it.replace("*", "") + "*" } + "\n>\n> \u2014 AI-written saying inspired by " + verses.joinToString("; ") { it.ref } + " (not Scripture)"

    data class Para(val text: String, val sel: Boolean, val end: Int)
    /** bibley-writehelp.js paragraphAt(md, s, e). */
    fun paragraphAt(md: String, s: Int, e: Int): Para {
        if (e > s && md.substring(s, e).isNotBlank()) return Para(md.substring(s, e), true, e)
        val a = md.lastIndexOf("\n\n", maxOf(0, s - 1)); val b = md.indexOf("\n\n", s)
        val from = if (a < 0) 0 else a + 2
        var to = if (b < 0) md.length else b
        var t = md.substring(minOf(from, to), to)
        if (t.isBlank()) { val before = md.substring(0, s).trimEnd(); val p = before.lastIndexOf("\n\n"); t = before.substring(if (p < 0) 0 else p + 2); to = before.length }
        return Para(t, false, to)
    }

    fun errText(e: Throwable, what: String): String {
        val m = e.message ?: e.toString()
        return when {
            Regex("offline", RegexOption.IGNORE_CASE).containsMatchIn(m) -> "You're offline. $what needs the internet, or an on-device AI model that's already downloaded (Settings > AI Engine)."
            Regex("429|busy|quota", RegexOption.IGNORE_CASE).containsMatchIn(m) -> "The AI is busy right now. Try again in a minute."
            else -> "Couldn't reach the AI (${m.take(80)}). Try again."
        }
    }
}
