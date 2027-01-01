package com.bibley.feature.notebook.data

/**
 * The Study Notebook's Markdown, as bibley-study-notebook.js render() and bibley-markdown-editor.js read it: # headings,
 * **bold**, *italic*, _italic_, ==highlight==, ~~strike~~, <u>underline</u>, <color:x>…</color> (and size/hl/font),
 * [links](url), [[note links]], > quotes, > [!NOTE] callouts, - / 1. lists, - [ ] checklists, --- dividers, ``` code, | tables |.
 * Notes are stored as this text (never converted), so whatever native does not draw specially is still kept as typed.
 */
object Markdown {
    /** Callout names as the web shows them. */
    val CALLOUTS = mapOf("NOTE" to "Note", "TIP" to "Insight", "PRAYER" to "Prayer", "KEY" to "Key truth", "WARNING" to "Caution", "QUESTION" to "Question")

    sealed interface Block
    data class Heading(val level: Int, val text: String) : Block
    data class Para(val text: String) : Block
    data object Gap : Block
    data class Bullet(val text: String, val depth: Int) : Block
    data class Numbered(val n: Int, val text: String, val depth: Int) : Block
    data class Check(val done: Boolean, val text: String, val line: Int, val depth: Int) : Block
    data class Quote(val lines: List<String>, val cites: List<String>) : Block
    data class Callout(val kind: String, val label: String, val lines: List<String>) : Block
    data object Rule : Block
    data class Code(val text: String) : Block
    data class Table(val rows: List<List<String>>) : Block

    internal val ZW = Regex("[\\u200B\\uE000\\uE001]")

    private fun depth(line: String): Int {
        val lead = line.takeWhile { it == ' ' || it == '\t' }
        val spaces = lead.fold(0) { a, ch -> a + if (ch == '\t') 4 else 1 }
        return minOf(spaces / 2, 6)
    }

    private fun cells(line: String): List<String>? {
        val v = line.trim()
        if (!(v.length >= 2 && v.startsWith("|") && v.endsWith("|"))) return null
        val a = v.substring(1, v.length - 1).split(Regex("(?<!\\\\)\\|")).map { it.trim().replace("\\|", "|") }
        return if (a.size <= 12) a else null
    }

    fun parse(body: String): List<Block> {
        val lines = body.replace(ZW, "").split("\n")
        val out = ArrayList<Block>()
        var code: MutableList<String>? = null
        var bq: MutableList<String>? = null
        fun flush() {
            val q = bq ?: return
            bq = null
            val m = Regex("^\\[!(\\w+)\\]\\s*(.*)$").find(q[0])
            if (m != null) {
                val rows = listOf(m.groupValues[2]) + q.drop(1)
                val k = m.groupValues[1].uppercase()
                out += Callout(k.lowercase(), CALLOUTS[k] ?: m.groupValues[1], rows.dropWhile { it.isBlank() }.dropLastWhile { it.isBlank() })
                return
            }
            val rows = q.toMutableList()
            val cites = ArrayList<String>()
            fun refOnly(value: String): String? {
                val v = value.trim().replace(Regex("^[\u2014\u2013-]\\s*"), "")
                val r = Refs.find(v).firstOrNull() ?: return null
                return if (r.start == 0 && Regex("^(?:\\s*[·,]?\\s*\\(?[A-Z0-9]{2,10}\\)?)?$").matches(v.substring(r.length))) v else null
            }
            while (rows.size > 1) { val r = refOnly(rows.last()) ?: break; cites.add(0, r); rows.removeAt(rows.size - 1) }
            val split = Regex("^(.*\\S)\\s+[\u2014\u2013-]\\s+(.+)$").find(rows.last())
            if (split != null && refOnly(split.groupValues[2]) != null) { rows[rows.size - 1] = split.groupValues[1]; cites.add(0, split.groupValues[2]) }
            out += Quote(rows.dropWhile { it.isBlank() }.dropLastWhile { it.isBlank() }, cites)
        }
        var i = 0
        while (i < lines.size) {
            val ln = lines[i]
            val c = code
            if (c != null) {
                if (Regex("^\\s*```\\s*$").matches(ln)) { out += Code(c.joinToString("\n")); code = null } else c += ln
                i++; continue
            }
            if (Regex("^\\s*```.*").matches(ln)) { flush(); code = ArrayList(); i++; continue }
            val q = Regex("^\\s*>\\s?(.*)$").find(ln)
            if (q != null) { (bq ?: ArrayList<String>().also { bq = it }) += q.groupValues[1]; i++; continue }
            flush()
            val head = cells(ln)
            val div = lines.getOrNull(i + 1)?.let { cells(it) }
            if (head != null && div != null && div.all { Regex("^:?-{2,}:?$").matches(it) }) {
                val rows = arrayListOf(head)
                var j = i + 2
                while (j < lines.size) { val r = cells(lines[j]) ?: break; rows += r; j++ }
                out += Table(rows); i = j; continue
            }
            val ck = Regex("^\\s*[-*]\\s\\[( |x|X)\\]\\s?(.*)$").find(ln)
            val bu = Regex("^\\s*(?:[-*\\u2022])\\s+(.*)$").find(ln)
            val nu = Regex("^\\s*(\\d+)[.)]\\s+(.*)$").find(ln)
            val he = Regex("^(#{1,3})\\s+(.*)$").find(ln)
            out += when {
                ck != null -> Check(ck.groupValues[1] != " ", ck.groupValues[2], i, depth(ln))
                Regex("^\\s*(-{3,}|\\*{3,}|_{3,})\\s*$").matches(ln) -> Rule
                bu != null -> Bullet(bu.groupValues[1], depth(ln))
                nu != null -> Numbered(nu.groupValues[1].toIntOrNull() ?: 1, nu.groupValues[2], depth(ln))
                he != null -> Heading(he.groupValues[1].length, he.groupValues[2])
                ln.isBlank() -> Gap
                else -> Para(ln)
            }
            i++
        }
        flush()
        code?.let { out += Code(it.joinToString("\n")) }
        return out
    }

    /** One run of inline text with its styles; [ref] or [noteId] or [url] make it a link. */
    data class Span(
        val text: String, val bold: Boolean = false, val italic: Boolean = false, val strike: Boolean = false,
        val underline: Boolean = false, val highlight: String? = null, val color: String? = null,
        val size: String? = null, val font: String? = null,
        val ref: Ref? = null, val noteId: String? = null, val url: String? = null,
    )

    private val INLINE = Regex(
        "\\*\\*([^*\\n]+)\\*\\*|(?<![\\w*])\\*([^*\\n]+)\\*(?!\\w)|(?<!\\w)_([^_\\n]+)_(?!\\w)|==([^\\n]+?)==|~~([^\\n]+?)~~|<u>([^\\n]+?)</u>|" +
            "<(color|size|hl|font):([a-z]+)>([^\\n]+?)</\\7>|\\[([^\\]\\n]+)\\]\\(([^\\s)]+)\\)|\\[\\[([^\\[\\]\\n|]{1,120})(?:\\|([^\\[\\]\\n]{0,200}))?\\]\\]"
    )

    /** Inline spans of one line. [noteTitle] gives a linked note's current title (the web shows that, not the stored one). */
    fun inline(text: String, noteTitle: (id: String, label: String?) -> String? = { _, l -> l }, base: Span = Span("")): List<Span> {
        val out = ArrayList<Span>()
        fun leaf(t: String, st: Span) {
            var at = 0
            if (st.url == null && st.noteId == null) for (r in Refs.find(t)) {
                if (r.start > at) out += st.copy(text = t.substring(at, r.start))
                out += st.copy(text = r.raw, ref = r.ref)
                at = r.start + r.length
            }
            if (at < t.length) out += st.copy(text = t.substring(at))
        }
        fun walk(t: String, st: Span) {
            var at = 0
            for (m in INLINE.findAll(t)) {
                if (m.range.first > at) leaf(t.substring(at, m.range.first), st)
                val g = m.groupValues
                when {
                    g[1].isNotEmpty() -> walk(g[1], st.copy(bold = true))
                    g[2].isNotEmpty() -> walk(g[2], st.copy(italic = true))
                    g[3].isNotEmpty() -> walk(g[3], st.copy(italic = true))
                    g[4].isNotEmpty() -> walk(g[4], st.copy(highlight = "yellow"))
                    g[5].isNotEmpty() -> walk(g[5], st.copy(strike = true))
                    g[6].isNotEmpty() -> walk(g[6], st.copy(underline = true))
                    g[7].isNotEmpty() -> walk(g[9], when (g[7]) { "hl" -> st.copy(highlight = g[8]); "color" -> st.copy(color = g[8]); "size" -> st.copy(size = g[8]); "font" -> st.copy(font = g[8]); else -> st })
                    g[10].isNotEmpty() -> walk(g[10], st.copy(url = g[11].takeIf { it.startsWith("https://") || it.startsWith("http://") }))
                    g[12].isNotEmpty() -> {
                        val label = m.groups[13]?.value
                        out += st.copy(text = noteTitle(g[12].trim(), label) ?: label ?: g[12], noteId = g[12].trim())
                    }
                    else -> leaf(m.value, st)
                }
                at = m.range.last + 1
            }
            if (at < t.length) leaf(t.substring(at), st)
        }
        walk(text, base)
        return out
    }

    private fun stripInline(t: String): String = INLINE.replace(t) { m ->
        val g = m.groupValues
        when {
            g[12].isNotEmpty() -> m.groups[13]?.value ?: g[12]
            else -> stripInline(listOf(g[1], g[2], g[3], g[4], g[5], g[6], g[9], g[10]).firstOrNull { it.isNotEmpty() } ?: "")
        }
    }

    /** The web's plain(): Markdown to readable text (cards, search, share). */
    fun plain(body: String): String {
        var s = stripInline(body.replace(ZW, ""))
        s = s.replace(Regex("(?m)^\\s*```.*$"), "")
        s = s.replace(Regex("(?m)^#{1,3}\\s+"), "")
        s = Regex("(?m)^\\s*>\\s?\\[!(\\w+)\\]\\s*").replace(s) { (CALLOUTS[it.groupValues[1].uppercase()] ?: it.groupValues[1]) + ": " }
        s = s.replace(Regex("(?m)^\\s*>\\s?"), "")
        s = s.replace(Regex("(?m)^\\s*(-{3,}|\\*{3,}|_{3,})\\s*$"), "\u2014\u2014\u2014")
        s = s.replace(Regex("(?m)^\\s*[-*]\\s\\[( )\\]\\s?"), "\u2610 ")
        s = s.replace(Regex("(?m)^\\s*[-*]\\s\\[[xX]\\]\\s?"), "\u2611 ")
        s = s.replace(Regex("(?m)^\\s*[-*]\\s+"), "\u2022 ")
        return s
    }

    fun snippet(body: String, max: Int = 140): String = plain(body).replace(Regex("\\s+"), " ").trim().take(max)

    /** Ticks or unticks the checklist item on [line] (the web's checkbox in Preview). */
    fun toggleCheck(body: String, line: Int): String {
        val lines = body.split("\n").toMutableList()
        val ln = lines.getOrNull(line) ?: return body
        val m = Regex("^(\\s*[-*]\\s\\[)( |x|X)(\\].*)$").find(ln) ?: return body
        lines[line] = m.groupValues[1] + (if (m.groupValues[2] == " ") "x" else " ") + m.groupValues[3]
        return lines.joinToString("\n")
    }

    fun words(body: String): Int = plain(body).split(Regex("\\s+")).count { it.any(Char::isLetterOrDigit) }
}
