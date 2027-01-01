package com.bibley.feature.plans.ui.image

import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.font.FontWeight
import com.bibley.core.ui.BibleyColors
import com.bibley.core.ui.BibleyFonts
import com.bibley.feature.plans.data.Recap
import com.bibley.feature.plans.data.RecapStory
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/** The recap share image (bibley-recap-story.js makeImage): 1080 × 1350 in the current look's colours. */
object RecapImage {
    data class Theme(val bg: Color, val ink: Color, val dim: Color, val gold: Color, val soft: Color) {
        companion object {
            fun of(c: BibleyColors) = Theme(c.background, c.ink, c.ink.copy(alpha = 0.65f), c.gold, if (c.isDark) Color(0xFFE6CF9B) else c.gold)
        }
    }

    private fun Color.a(al: Double) = copy(alpha = al.toFloat())
    private fun fr(px: Double, w: FontWeight = FontWeight.SemiBold) = CFont(BibleyFonts.Fraunces, w, false, px.toFloat())
    private fun serif(px: Double, italic: Boolean = false) = CFont(BibleyFonts.SourceSerif, FontWeight.Normal, italic, px.toFloat())

    private fun wrap(ctx: Ctx2D, text: String, maxW: Double, maxLines: Int): List<String> {
        val words = text.split(Regex("\\s+")); val lines = ArrayList<String>(); var line = ""
        for (w in words) {
            val t = if (line.isNotEmpty()) "$line $w" else w
            if (ctx.measureText(t) > maxW && line.isNotEmpty()) { lines += line; line = w; if (lines.size == maxLines) break } else line = t
        }
        if (lines.size < maxLines && line.isNotEmpty()) lines += line
        else if (lines.size == maxLines) { var l = lines[maxLines - 1]; while (ctx.measureText("$l\u2026") > maxW && l.contains(' ')) l = l.substring(0, l.lastIndexOf(' ')); lines[maxLines - 1] = "$l\u2026" }
        return lines
    }

    private fun Ctx2D.rr(x: Double, y: Double, w: Double, h: Double, r: Double) {
        beginPath(); moveTo(x + r, y); lineTo(x + w - r, y); arc(x + w - r, y + r, r, -Math.PI / 2, 0.0); lineTo(x + w, y + h - r); arc(x + w - r, y + h - r, r, 0.0, Math.PI / 2)
        lineTo(x + r, y + h); arc(x + r, y + h - r, r, Math.PI / 2, Math.PI); lineTo(x, y + r); arc(x + r, y + r, r, Math.PI, Math.PI * 1.5); closePath()
    }

    /** [favText] is the favourite verse's text (fetched when the record had none). */
    fun render(r: Recap, x: RecapStory.Collected, favText: String, m: TextMeasurer, col: Theme): ImageBitmap {
        val a = x.a; val tt = x.tt; val w = 1080.0; val h = 1350.0
        val img = ImageBitmap(1080, 1350); val ctx = Ctx2D(Canvas(img), m)
        ctx.fillStyle = col.bg; ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = Grad.Rad((w * .85).toFloat(), 80f, 20f, 760f, listOf(0f to col.gold.a(.34), 1f to col.gold.a(0.0))); ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = Grad.Rad(80f, (h - 60).toFloat(), 10f, 640f, listOf(0f to col.gold.a(.2), 1f to col.gold.a(0.0))); ctx.fillRect(0, 0, w, h)
        ctx.strokeStyle = col.gold.a(.45); ctx.lineWidth = 3f; ctx.rr(40.0, 40.0, w - 80, h - 80, 44.0); ctx.stroke()
        val p = 96.0; ctx.textAlign = "left"
        ctx.fillStyle = col.gold; ctx.font = fr(30.0); ctx.fillText("BIBLEY RECAP".toCharArray().joinToString("\u200a"), p, 150)
        ctx.fillStyle = col.soft; ctx.font = fr(if (tt.big.length > 12) 84.0 else 108.0); ctx.fillText(tt.big, p, 270)
        ctx.fillStyle = col.dim; ctx.font = serif(38.0); ctx.fillText(tt.sub + (if (tt.live && x.o.tab != "day") " \u00b7 so far" else ""), p, 330)
        val st = ArrayList<Pair<String, String>>(); val nf = RecapStory::nf
        if (a.read.isNotEmpty() || x.o.tab != "day") st += nf(a.read.size) to (if (a.read.size == 1) "chapter read" else "chapters read")
        if ((a.verses ?: 0) > 0) st += (Recap.pctStr(a.verses!!.toDouble() / Recap.TOTAL_VERSES * 100) + "%") to "of the Bible"
        if (x.o.tab == "day") {
            if (a.secs >= 60) st += Recap.durShort(a.secs) to "in Bibley"
            if (a.notes.size + a.hls.size > 0) st += nf(a.notes.size + a.hls.size) to "notes & highlights"
            if (x.streak != null && x.streak.n > 0 && x.o.from == r.today()) st += nf(x.streak.n) to "day streak"
            if (a.read.isEmpty() && a.openedOnly.isNotEmpty()) st += nf(a.openedOnly.size) to "chapters opened"
        } else {
            st += nf(a.active) to (if (a.active == 1) "day in the Word" else "days in the Word")
            st += nf(a.best) to ((if (a.best == 1) "day" else "days") + " longest streak")
            if (st.size < 4 && a.secs >= 60) st += Recap.durShort(a.secs) to "in Bibley"
            if (st.size < 4 && a.marks > 0) st += nf(a.marks) to "notes, highlights & verses kept"
        }
        val boxes = st.take(4); val bw = (w - 2 * p - 24) / 2; val bh = 172.0
        boxes.forEachIndexed { i, (n, l) ->
            val bx = p + (i % 2) * (bw + 24); val by = 380 + floor(i / 2.0) * (bh + 24)
            ctx.fillStyle = col.gold.a(.1); ctx.rr(bx, by, bw, bh, 30.0); ctx.fill(); ctx.strokeStyle = col.gold.a(.3); ctx.lineWidth = 2f; ctx.stroke()
            ctx.fillStyle = col.soft; ctx.font = fr(76.0); ctx.fillText(n, bx + 34, by + 92)
            ctx.fillStyle = col.dim; ctx.font = serif(30.0); wrap(ctx, l, bw - 68, 2).forEachIndexed { k, ln -> ctx.fillText(ln, bx + 34, by + 134 + k * 32) }
        }
        var y = 380 + ceil(boxes.size / 2.0) * (bh + 24) + 44
        val books = if (x.o.tab == "day") (if (a.read.isNotEmpty()) Recap.summarize(a.readChs) else "") else a.top.take(3).joinToString(" \u00b7 ") { Recap.bookName(it.first) }
        if (books.isNotEmpty()) {
            ctx.fillStyle = col.gold; ctx.font = fr(26.0); ctx.fillText((if (x.o.tab == "day") "READ" else "TOP BOOKS").toCharArray().joinToString("\u200a"), p, y)
            ctx.fillStyle = col.ink; ctx.font = fr(44.0, FontWeight.Medium); val ls = wrap(ctx, books, w - 2 * p, 2); ls.forEachIndexed { k, ln -> ctx.fillText(ln, p, y + 58 + k * 54) }
            y += 58 + 54 * min(2, ls.size) + 30
        }
        var vref = ""; var vtxt = ""
        x.fav?.let { vref = it.ref; vtxt = favText }
        if (vtxt.isEmpty()) { val cl = RecapStory.CLOSE[x.o.tab] ?: RecapStory.CLOSE.getValue("year"); vref = cl.first + " (KJV)"; vtxt = cl.second }
        val room = h - 130 - y
        if (room > 150) {
            ctx.fillStyle = col.gold; ctx.fillRect(p, y, 6, min(room - 40, 250.0))
            ctx.fillStyle = col.soft; ctx.font = serif(38.0, italic = true)
            val lines = wrap(ctx, "\u201c$vtxt\u201d", w - 2 * p - 40, max(1, min(4, floor((room - 80) / 48).toInt())))
            lines.forEachIndexed { k, ln -> ctx.fillText(ln, p + 34, y + 40 + k * 48) }
            ctx.fillStyle = col.gold; ctx.font = fr(32.0); ctx.fillText(vref, p + 34, y + 40 + lines.size * 48 + 18)
        }
        ctx.textAlign = "center"; ctx.fillStyle = col.gold.a(.8); ctx.font = fr(28.0); ctx.fillText("B I B L E Y", w / 2, h - 82)
        return img
    }
}
