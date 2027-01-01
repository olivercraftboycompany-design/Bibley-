package com.bibley.core.bible

import com.bibley.core.model.Books
import com.bibley.core.model.Chapter
import com.bibley.core.model.Verse

/** One translation on the printout. */
data class PrintSide(val chapter: Chapter, val shortName: String, val fullName: String, val copyright: String?, val rtl: Boolean = false)

/**
 * The web's clean print page (bibley-reading.js buildPrint + its print CSS): the chapter with section headings,
 * highlights and notes, copyright lines; two translations side by side verse by verse, differences underlined.
 */
object PrintDocument {
    fun title(side: PrintSide): String = "${Books[side.chapter.bookIdx].name} ${side.chapter.chapter}"

    fun html(
        a: PrintSide, b: PrintSide?, sections: List<Pair<Int, String>>, highlights: Map<Int, String>,
        notes: List<VerseNote>, diff: ChapterDiff?, date: String,
    ): String {
        val title = esc(title(a))
        val heads = sections.toMap()
        val noted = notes.flatMap { it.verses }.toSet()
        val out = StringBuilder("<!doctype html><html><head><meta charset=\"utf-8\"><title>$title</title><style>$CSS</style></head><body><div class=\"bxp\">")
        out.append("<div class=\"bxp-head\"><div class=\"bxp-eyebrow\">Bibley</div><h1>").append(title).append("</h1><div class=\"bxp-sub\">")
            .append(esc(a.fullName)).append(if (b != null) " \u00b7 " + esc(b.fullName) else "").append("</div></div>")
        if (b != null) {
            val mapA = a.chapter.verses.associateBy { it.number }
            val mapB = b.chapter.verses.associateBy { it.number }
            val order = a.chapter.verses.map { it.number }.toMutableList()
            b.chapter.verses.forEach { v ->
                if (v.number !in order) {
                    val at = order.indexOfFirst { it > v.number }
                    if (at < 0) order.add(v.number) else order.add(at, v.number)
                }
            }
            out.append("<table class=\"bxp-par\"><thead><tr><th>").append(esc(a.shortName)).append("</th><th>").append(esc(b.shortName)).append("</th></tr></thead><tbody>")
            order.forEach { n ->
                heads[n]?.let { out.append("<tr class=\"bxp-sec\"><td colspan=\"2\">").append(esc(it)).append("</td></tr>") }
                out.append("<tr><td").append(dir(a)).append('>')
                mapA[n]?.let { out.append(verse(it, diff?.a?.get(n), highlights[n], n in noted)) }
                out.append("</td><td").append(dir(b)).append('>')
                mapB[n]?.let { out.append(verse(it, diff?.b?.get(n), highlights[n], n in noted)) }
                out.append("</td></tr>")
            }
            out.append("</tbody></table>")
            if (diff != null) out.append("<p class=\"bxp-legend\"><mark>Underlined words</mark> differ between ").append(esc(a.shortName))
                .append(" and ").append(esc(b.shortName)).append(" (").append(esc(diff.label)).append(" of the words in this chapter).</p>")
        } else {
            out.append("<section").append(dir(a)).append('>')
            var open = false
            a.chapter.verses.forEach { v ->
                heads[v.number]?.let { if (open) { out.append("</p>"); open = false }; out.append("<h3>").append(esc(it)).append("</h3>") }
                if (!open) { out.append("<p>"); open = true }
                out.append(verse(v, null, highlights[v.number], v.number in noted))
            }
            if (open) out.append("</p>")
            out.append("</section>")
        }
        if (notes.isNotEmpty()) {
            out.append("<section class=\"bxp-notes\"><h2>My notes</h2>")
            notes.forEach { n ->
                val vs = if (n.verses.size > 1) "${n.verses.first()}\u2013${n.verses.last()}" else "${n.verse}"
                out.append("<div class=\"bxp-note\"><b>").append(title).append(':').append(vs).append("</b> ")
                    .append(esc(n.text).replace("\n", "<br>")).append("</div>")
            }
            out.append("</section>")
        }
        out.append("<div class=\"bxp-foot\">")
        listOfNotNull(a.copyright, b?.copyright).forEach { out.append("<p>").append(esc(it)).append("</p>") }
        out.append("<p>Printed from Bibley \u00b7 ").append(esc(date)).append("</p></div></div></body></html>")
        return out.toString()
    }

    private fun dir(side: PrintSide) = if (side.rtl) " dir=\"rtl\"" else ""

    private fun verse(v: Verse, diff: VerseDiff?, color: String?, noted: Boolean): String {
        val body = StringBuilder()
        var at = 0
        diff?.ranges?.forEach { r ->
            body.append(esc(v.text.substring(at, r.first))).append("<mark>").append(esc(v.text.substring(r.first, r.last + 1))).append("</mark>")
            at = r.last + 1
        }
        body.append(esc(v.text.substring(at)))
        val hl = if (color != null && color in HighlightLegend.COLORS) " bxp-hl-$color" else ""
        return "<span class=\"bxp-v$hl\"><sup>${v.number}</sup>$body${if (noted) "<sup class=\"bxp-nm\">\u2020</sup>" else ""}</span> "
    }

    private fun esc(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

    private const val CSS = "body{margin:0;background:#fff}" +
        ".bxp{color:#111;font:11.5pt/1.6 'Source Serif 4',Georgia,'Times New Roman',serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
        ".bxp-head{border-bottom:1pt solid #c9b27a;padding-bottom:6pt;margin-bottom:12pt}" +
        ".bxp-eyebrow{font:8pt/1 'Fraunces',Georgia,serif;letter-spacing:.16em;text-transform:uppercase;color:#8a6420}" +
        ".bxp h1{font:500 24pt/1.15 'Fraunces',Georgia,serif;margin:4pt 0 2pt}.bxp h2{font:500 14pt/1.25 'Fraunces',Georgia,serif;margin:16pt 0 6pt;break-after:avoid}" +
        ".bxp h3{font:600 11.5pt/1.3 'Source Serif 4',Georgia,serif;margin:12pt 0 3pt;break-after:avoid}.bxp-sub{color:#555;font-size:9.5pt}" +
        ".bxp p{margin:0 0 6pt;orphans:3;widows:3}.bxp sup{font-size:7pt;color:#8a6420;padding-right:2pt;vertical-align:3pt;line-height:0}" +
        ".bxp sup.bxp-nm{padding-left:1pt}.bxp-v{border-radius:2pt}" +
        ".bxp-hl-yellow{background:#fdf1bf}.bxp-hl-green{background:#d9f5e8}.bxp-hl-blue{background:#dfeafd}.bxp-hl-pink{background:#fde3f0}.bxp-hl-purple{background:#ebe6fe}" +
        ".bxp mark{background:none;color:inherit;padding:0;text-decoration:underline;text-decoration-color:#a07a2c;text-decoration-thickness:1pt;text-underline-offset:2pt}" +
        "table.bxp-par{width:100%;border-collapse:collapse;table-layout:fixed}" +
        ".bxp-par th{font:600 9pt/1.2 'Fraunces',Georgia,serif;letter-spacing:.08em;text-transform:uppercase;color:#8a6420;text-align:left;padding:0 8pt 5pt 0;border-bottom:1pt solid #c9b27a}" +
        ".bxp-par td{vertical-align:top;padding:3pt 10pt 3pt 0}.bxp-par td+td,.bxp-par th+th{padding-left:10pt;border-left:.5pt solid #ddd}" +
        ".bxp-par tr{break-inside:avoid}.bxp-par thead{display:table-header-group}.bxp-par tr.bxp-sec td{font-weight:600;padding-top:10pt;border-left:0}" +
        ".bxp-legend{margin-top:8pt!important;font-size:9pt;color:#555}.bxp-notes{margin-top:16pt;border-top:1pt solid #c9b27a}" +
        ".bxp-note{margin:0 0 6pt;font-size:10.5pt;break-inside:avoid}.bxp-note b{font-weight:600;color:#6b4b14}" +
        ".bxp-foot{margin-top:18pt;padding-top:6pt;border-top:.5pt solid #ddd;font-size:8pt;color:#666}.bxp-foot p{margin:0 0 3pt}"
}
