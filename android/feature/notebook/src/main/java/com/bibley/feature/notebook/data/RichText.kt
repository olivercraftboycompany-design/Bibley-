package com.bibley.feature.notebook.data

/**
 * The web editor's rich text tools on the Markdown text (bibley-study-notebook.js extraTool / applyInline / stepSize and
 * bibley-markdown-editor.js tableCells / tableAt / stripInline), so a note formatted here reads the same on the web and
 * back: text colour `<color:k>…</color>`, highlighter `==…==` / `<hl:k>…</hl>`, size `<size:k>…</size>`, font
 * `<font:k>…</font>`, underline, strikethrough, clear formatting, list indent, links, date stamp, symbols and tables.
 * Plain Kotlin on (text, selection) so it runs on every platform and in JVM tests.
 */
object RichText {
    /** The result of a tool: the new text and selection, or [message] when nothing changed (the web's toast). */
    data class Edit(val text: String, val start: Int, val end: Int, val message: String? = null)

    /** bibley-markdown-editor.js COLORS (text colour), in the web's order. */
    val COLORS: List<Pair<String, Long>> = listOf("red" to 0xFFE66B74, "orange" to 0xFFCF8B38, "green" to 0xFF42AA80, "blue" to 0xFF5B9DE4, "violet" to 0xFFAE80DB)
    /** HL (highlighter); yellow is written ==text==. */
    val HIGHLIGHTS: List<Pair<String, Long>> = listOf("yellow" to 0xFFF3D35B, "green" to 0xFF86D7A6, "blue" to 0xFF93C5FD, "pink" to 0xFFF6A8CB, "orange" to 0xFFF8B878, "gold" to 0xFFE9C46F, "purple" to 0xFFC9A6F2)
    /** The toolbar's Text size menu (SIZE_CHOICES); "larger" stays readable for older notes. */
    val SIZES: List<Pair<String, String>> = listOf("small" to "Small", "normal" to "Normal", "large" to "Large", "huge" to "Huge")
    val SIZE_KEYS = setOf("small", "large", "larger", "huge")
    /** FONTS: key to its name. The web downloads each from Google Fonts; native draws the nearest family ([fontKind]). */
    val FONTS: List<Pair<String, String>> = listOf(
        "fraunces" to "Fraunces", "playfair" to "Playfair Display", "cormorant" to "Cormorant Garamond", "garamond" to "EB Garamond",
        "cinzel" to "Cinzel", "baskerville" to "Libre Baskerville", "lora" to "Lora", "vibes" to "Great Vibes", "dancing" to "Dancing Script",
        "caveat" to "Caveat", "merriweather" to "Merriweather",
    )
    /** "script" for the handwriting fonts, "display" for Cinzel, else "serif". */
    fun fontKind(key: String): String = when (key) { "vibes", "dancing", "caveat" -> "script"; "cinzel" -> "display"; else -> "serif" }

    /** The symbol picker (extraTool "symbols"). */
    val SYMBOLS: List<String> = ("\u271D \u271F \u2020 \u2721 \u2192 \u2190 \u2191 \u2193 \u2194 \u21D2 \u2022 \u00A7 \u03B1 \u03B2 \u03B3 \u03B4 \u03B5 \u03B6 \u03B7 \u03B8 \u03B9 \u03BA \u03BB \u03BC \u03BD \u03BE \u03BF \u03C0 \u03C1 \u03C3 \u03C4 \u03C5 \u03C6 \u03C7 \u03C8 \u03C9 " +
        "\u05D0 \u05D1 \u05D2 \u05D3 \u05D4 \u05D5 \u05D6 \u05D7 \u05D8 \u05D9 \u05DB \u05DC \u05DE \u05E0 \u05E1 \u05E2 \u05E4 \u05E6 \u05E7 \u05E8 \u05E9 \u05EA").split(" ")

    private fun sel(s: Int, e: Int, len: Int) = minOf(s, e).coerceIn(0, len) to maxOf(s, e).coerceIn(0, len)

    private fun put(v: String, t: String, start: Int, end: Int, a: Int = t.length, b: Int = a) =
        Edit(v.substring(0, start) + t + v.substring(end), start + a, start + b)

    private val LIST_PREFIX = Regex("^(\\s*(?:(?:[-*] \\[[ xX]\\]|[-*\u2022]|\\d+[.)]|#{1,3}|>) +)?)(.*?)(\\s*)$")

    /** extraTool's wrap(): marks every non-empty selected line (after its list / heading prefix), or unwraps an exact pair. */
    fun wrap(v: String, s0: Int, e0: Int, a: String, b: String): Edit {
        val (s, e) = sel(s0, e0, v.length)
        val text = v.substring(s, e)
        if (text.isNotEmpty() && s >= a.length && v.regionMatches(s - a.length, a, 0, a.length) && v.startsWith(b, e)) return put(v, text, s - a.length, e + b.length, 0, text.length)
        val mid = text.ifEmpty { "text" }
        val t = mid.split("\n").joinToString("\n") { line ->
            if (line.isBlank()) line else LIST_PREFIX.replace(line) { m -> m.groupValues[1] + a + m.groupValues[2] + b + m.groupValues[3] }
        }
        return put(v, t, s, e, if (t.startsWith(a)) a.length else 0, if (t.endsWith(b)) t.length - b.length else t.length)
    }

    fun color(v: String, s: Int, e: Int, key: String) = wrap(v, s, e, "<color:$key>", "</color>")
    fun highlight(v: String, s: Int, e: Int, key: String) = if (key == "yellow") wrap(v, s, e, "==", "==") else wrap(v, s, e, "<hl:$key>", "</hl>")
    fun underline(v: String, s: Int, e: Int) = wrap(v, s, e, "<u>", "</u>")
    fun strike(v: String, s: Int, e: Int) = wrap(v, s, e, "~~", "~~")

    /**
     * applyInline(): sets [field] ("size" or "font") to [token] on the selection, replacing that field's marks inside it;
     * a null token (Normal / Default) takes them away. With no selection the web writes "text" for the next words.
     */
    fun inline(v: String, s0: Int, e0: Int, field: String, token: String?): Edit {
        val (s, e) = sel(s0, e0, v.length)
        val close = "</$field>"
        var a = s; var b = e
        val before = Regex("<$field:[a-z]+>$").find(v.substring(0, s))
        if (before != null && v.startsWith(close, e)) { a = s - before.value.length; b = e + close.length }
        var mid = v.substring(s, e).replace(Regex("</?$field(?::[a-z]+)?>"), "")
        if (mid.isEmpty() && token != null) mid = "text"
        val t = if (token != null) mid.split("\n").joinToString("\n") { l -> if (l.isNotBlank()) "<$field:$token>$l$close" else l } else mid
        val off = if (token != null && !mid.contains("\n")) field.length + token.length + 3 else 0
        return Edit(v.substring(0, a) + t + v.substring(b), a + off, a + off + mid.length)
    }

    fun size(v: String, s: Int, e: Int, key: String) = inline(v, s, e, "size", key.takeIf { it != "normal" })
    fun font(v: String, s: Int, e: Int, key: String?) = inline(v, s, e, "font", key?.takeIf { it != "default" })

    /** The size mark the caret is in, for the menu's tick (the web's inlineAt("size")). */
    fun sizeAt(v: String, caret: Int): String = Regex("<size:([a-z]+)>[^<\\n]*$").find(v.substring(0, caret.coerceIn(0, v.length)))?.groupValues?.get(1)?.let { if (it == "larger") "huge" else it } ?: "normal"
    fun fontAt(v: String, caret: Int): String = Regex("<font:([a-z]+)>[^<\\n]*$").find(v.substring(0, caret.coerceIn(0, v.length)))?.groupValues?.get(1) ?: "default"

    /** stepSizeTa(): one size smaller (-1) or bigger (+1). */
    fun stepSize(v: String, s: Int, e: Int, dir: Int): Edit {
        val order = listOf("small", null, "large", "huge")
        val now = Regex("<size:([a-z]+)>[^<\\n]*$").find(v.substring(0, minOf(s, e).coerceIn(0, v.length)))?.groupValues?.get(1)?.let { if (it == "larger") "huge" else it }
        val i = maxOf(0, order.indexOf(now))
        return inline(v, s, e, "size", order[(i + dir).coerceIn(0, 3)])
    }

    private val INLINE = Regex(
        "\\*\\*([^*\\n]+)\\*\\*|(?<![\\w*])\\*([^*\\n]+)\\*(?!\\w)|(?<!\\w)_([^_\\n]+)_(?!\\w)|==([^\\n]+?)==|~~([^\\n]+?)~~|<u>([^\\n]+?)</u>|" +
            "<(color|size|hl|font):([a-z]+)>([^\\n]+?)</\\7>|\\[([^\\]\\n]+)\\]\\(([^\\s)]+)\\)|\\[\\[([^\\[\\]\\n|]{1,120})(?:\\|([^\\[\\]\\n]{0,200}))?\\]\\]"
    )

    /** bibley-markdown-editor.js stripInline(): marks away, link labels kept (a note link keeps its label or id). */
    fun stripInline(t: String): String = INLINE.replace(t) { m ->
        val g = m.groupValues
        if (g[12].isNotEmpty()) (m.groups[13]?.value ?: g[12])
        else stripInline(listOf(g[1], g[2], g[3], g[4], g[5], g[6], g[9], g[10]).firstOrNull { it.isNotEmpty() } ?: "")
    }

    private fun lineSpan(v: String, s: Int, e: Int): Pair<Int, Int> {
        val start = if (s == 0) 0 else v.lastIndexOf('\n', s - 1) + 1
        val end = v.indexOf('\n', e).let { if (it < 0) v.length else it }
        return start to end
    }

    /** clearInline(): the selected lines lose their marks (and list / heading / quote prefixes), or only their size marks. */
    fun clear(v: String, s0: Int, e0: Int, sizeOnly: Boolean = false): Edit {
        val (s, e) = sel(s0, e0, v.length)
        val (start, end) = lineSpan(v, s, e)
        val lines = v.substring(start, end)
        val t = if (sizeOnly) lines.replace(Regex("<size:[a-z]+>(.*?)</size>"), "$1")
        else stripInline(lines).replace(Regex("(?m)^\\s*(?:#{1,3}|[-*\u2022] \\[[ xX]\\]|[-*\u2022]|\\d+[.)]|>)[ \\t]+"), "")
        return if (t != lines) put(v, t, start, end) else Edit(v, s, e, "No formatting on the selected lines")
    }

    /** indent / outdent of bullet, numbered and checklist lines. */
    fun indent(v: String, s0: Int, e0: Int, out: Boolean): Edit {
        val (s, e) = sel(s0, e0, v.length)
        val a = if (s == 0) 0 else v.lastIndexOf('\n', s - 1) + 1
        val b = v.indexOf('\n', maxOf(s, e - 1)).let { if (it < 0) v.length else it }
        var hit = false
        val t = v.substring(a, b).split("\n").joinToString("\n") { l ->
            if (!Regex("^\\s*(?:[-*\u2022]|\\d+[.)])\\s+").containsMatchIn(l)) l
            else { hit = true; if (!out) "  $l" else l.replaceFirst(Regex("^(?: {1,2}|\\t)"), "") }
        }
        return if (hit) put(v, t, a, b, 0, t.length) else Edit(v, s, e, "Choose a bullet, numbered or checklist item first")
    }

    /** safeLink(): https, http and mailto only. */
    fun safeLink(url: String): String? {
        val u = url.trim()
        return if (Regex("^(https?://[^\\s/$.?#][^\\s]*|mailto:[^\\s]+)$", RegexOption.IGNORE_CASE).matches(u)) u else null
    }

    fun link(v: String, s0: Int, e0: Int, label: String, url: String): Edit {
        val (s, e) = sel(s0, e0, v.length)
        val href = safeLink(url) ?: return Edit(v, s, e, "Use an https, http or mailto link.")
        return put(v, "[" + label.replace(Regex("[\\[\\]]"), "").ifBlank { href } + "](" + href.replace(")", "%29") + ")", s, e)
    }

    fun insert(v: String, s0: Int, e0: Int, text: String): Edit { val (s, e) = sel(s0, e0, v.length); return put(v, text, s, e) }

    // ---- tables ---------------------------------------------------------------------------------------------------

    /** tableCells(): the cells of a `| a | b |` line (at most 12), or null. */
    fun tableCells(line: String): List<String>? {
        val v = line.trim()
        if (!(v.length >= 2 && v.startsWith("|") && v.endsWith("|"))) return null
        val a = v.substring(1, v.length - 1).split(Regex("(?<!\\\\)\\|(?![^\\[\\]\\n]*\\]\\])")).map { it.trim().replace("\\|", "|") }
        return a.takeIf { it.size <= 12 }
    }

    data class Table(val head: List<String>, val rows: List<List<String>>, val end: Int)

    /** tableAt(): the table starting on line [i] (header, --- divider, rows of the same width). */
    fun tableAt(lines: List<String>, i: Int): Table? {
        val head = lines.getOrNull(i)?.let(::tableCells) ?: return null
        val div = lines.getOrNull(i + 1)?.replace(Markdown.ZW, "")?.let(::tableCells) ?: return null
        if (div.size != head.size || !div.all { Regex("^:?-{3,}:?$").matches(it) }) return null
        var j = i + 2
        val rows = ArrayList<List<String>>()
        while (j < lines.size) { val r = tableCells(lines[j]) ?: break; if (r.size != head.size) break; rows += r; j++ }
        return Table(head, rows, j)
    }

    /** Insert table: [cols] "Column n" headers and [rows] empty body rows, the first header selected. */
    fun insertTable(v: String, s0: Int, e0: Int, cols: Int, rows: Int): Edit {
        val (s, e) = sel(s0, e0, v.length)
        val n = cols.coerceIn(1, 8); val r = rows.coerceIn(0, 30)
        fun row(cells: List<String>) = "| " + cells.joinToString(" | ") + " |"
        val before = if (s > 0 && v[s - 1] != '\n') "\n\n" else ""
        val t = before + (listOf(row((1..n).map { "Column $it" }), row(List(n) { "---" })) + List(r) { row(List(n) { "" }) }).joinToString("\n") + "\n\n"
        return put(v, t, s, e, before.length + 2, before.length + 10)
    }

    /** trow+ / trow- / tcol+ / tcol-: add or remove a row or column of the table the caret is in (the header row stays). */
    fun tableOp(v: String, s0: Int, op: String): Edit {
        val s = s0.coerceIn(0, v.length)
        val lines = v.split("\n")
        var li = 0; var at = 0
        while (li < lines.size - 1 && s > at + lines[li].length) { at += lines[li].length + 1; li++ }
        val miss = Edit(v, s, s, "Put the cursor in a table first")
        if (tableCells(lines[li]) == null) return miss
        var a = li
        while (a > 0 && tableCells(lines[a - 1]) != null) a--
        var t = tableAt(lines, a)
        while (t == null && a < li) t = tableAt(lines, ++a)
        if (t == null || li >= t.end) return miss
        val n = t.head.size
        val cells = lines[li].substring(0, (s - at).coerceIn(0, lines[li].length)).replace(Regex("\\[\\[[^\\[\\]\\n]*\\]\\]"), "").replace("\\|", "").split("|").size - 2
        val col = cells.coerceIn(0, n - 1); val row = maxOf(0, li - a - 1)
        val rows = (listOf(t.head) + t.rows).map { it.toMutableList() }.toMutableList()
        when (op) {
            "trow+" -> rows.add(row + 1, MutableList(n) { "" })
            "trow-" -> { if (row == 0) return Edit(v, s, s, "The header row stays. Choose a body row."); rows.removeAt(row) }
            "tcol+" -> rows.forEachIndexed { i, r -> r.add(col + 1, if (i == 0) "Column ${n + 1}" else "") }
            else -> { if (n < 2) return Edit(v, s, s, "A table needs at least one column"); rows.forEach { it.removeAt(col) } }
        }
        val w = rows[0].size
        fun line(r: List<String>) = "| " + r.joinToString(" | ") + " |"
        val out = listOf(line(rows[0]), line(List(w) { "---" })) + rows.drop(1).map(::line)
        var start = 0; for (k in 0 until a) start += lines[k].length + 1
        var stop = start; for (k in a until t.end) stop += lines[k].length + if (k < lines.size - 1) 1 else 0
        val tail = if (t.end < lines.size) "\n" else ""
        val text = out.joinToString("\n") + tail
        val focusRow = if (op == "trow+") row + 1 else minOf(row, rows.size - 1)
        val lineAt = if (focusRow == 0) 0 else focusRow + 1
        var caret = 0; for (k in 0 until lineAt) caret += out[k].length + 1
        val msg = mapOf("trow+" to "Row added", "trow-" to "Row removed", "tcol+" to "Column added", "tcol-" to "Column removed")[op]
        return put(v, text, start, stop, caret + 2, caret + 2).copy(message = msg)
    }
}
