package com.bibley.feature.plans.ui.image

import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import com.bibley.core.ui.BibleyFonts
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlin.math.max
import kotlin.math.roundToInt

/** The verse image maker's settings (bibley_imagemaker_v1), with the web's defaults and checks. */
data class ImgPrefs(val bg: String = "midnight", val font: String = "classic", val align: String = "center", val size: Int = 100, val format: String = "wall",
                    val mark: Boolean = true, val shadow: Boolean = true, val text: String = "auto", val raw: JsonObject = JsonObject(emptyMap())) {
    fun toJson(): JsonObject = JsonObject(LinkedHashMap(raw).apply {
        put("bg", JsonPrimitive(bg)); put("font", JsonPrimitive(font)); put("align", JsonPrimitive(align)); put("size", JsonPrimitive(this@ImgPrefs.size))
        put("format", JsonPrimitive(format)); put("mark", JsonPrimitive(mark)); put("shadow", JsonPrimitive(shadow)); put("text", JsonPrimitive(text))
    })

    companion object {
        const val KEY = "bibley_imagemaker_v1"
        fun from(o: JsonObject): ImgPrefs {
            fun s(k: String) = (o[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
            fun b(k: String, d: Boolean) = (o[k] as? JsonPrimitive)?.booleanOrNull ?: d
            val d = ImgPrefs()
            return ImgPrefs(
                s("bg")?.takeIf { Backgrounds.byKey(it) != null } ?: d.bg,
                s("font")?.takeIf { it in VerseImage.FONTS } ?: d.font,
                s("align")?.takeIf { it in listOf("left", "center", "right") } ?: "center",
                (((o["size"] as? JsonPrimitive)?.let { it.doubleOrNull ?: it.content.toDoubleOrNull() } ?: 100.0).takeIf { it != 0.0 && !it.isNaN() } ?: 100.0).coerceIn(70.0, 140.0).toInt(),
                s("format")?.takeIf { it in VerseImage.SIZES } ?: d.format,
                b("mark", true), (o["shadow"] as? JsonPrimitive)?.booleanOrNull != false, s("text")?.takeIf { it in listOf("auto", "light", "dark") } ?: "auto", o,
            )
        }
    }
}

data class VerseData(val text: String, val ref: String, val version: String, val versionName: String)

/** renderImage() from bibley-studio.js, drawn with [Ctx2D]. */
object VerseImage {
    data class Font(val name: String, val family: FontFamily, val weight: FontWeight, val italic: Boolean)
    val FONTS = linkedMapOf(
        "classic" to Font("Classic", BibleyFonts.Fraunces, FontWeight.SemiBold, false),
        "book" to Font("Book", BibleyFonts.SourceSerif, FontWeight.Normal, false),
        "italic" to Font("Italic", BibleyFonts.SourceSerif, FontWeight.Normal, true),
        "modern" to Font("Modern", FontFamily.SansSerif, FontWeight.Bold, false),
    )
    data class Size(val name: String, val phone: Boolean)
    val SIZES = linkedMapOf("wall" to Size("Wallpaper", false), "square" to Size("Square", false), "lock" to Size("Lock screen", true), "home" to Size("Home screen", true))
    private val ZONES = mapOf("wall" to (.30 to .76), "square" to (.14 to .74), "lock" to (.36 to .80), "home" to (.10 to .46))

    /** phoneSize(): the phone's own pixels when it is a tall phone, else 1080 × 2400, capped at 3200 high. */
    fun phoneSize(screenW: Int, screenH: Int, dpr: Float): Pair<Int, Int> {
        val d = minOf(4f, dpr); val sw = minOf(screenW, screenH); val sh = maxOf(screenW, screenH)
        var w = (sw * d).roundToInt(); var hh = (sh * d).roundToInt()
        if (hh.toDouble() / w < 1.6 || w < 640 || sw > 600) { w = 1080; hh = 2400 }
        val k = minOf(1.0, 3200.0 / hh); return (w * k).roundToInt() to (hh * k).roundToInt()
    }

    fun pixelSize(format: String, phone: Pair<Int, Int>): Pair<Int, Int> = when (format) { "square" -> 1080 to 1080; "lock", "home" -> phone; else -> 1080 to 1920 }

    private fun fraunces(px: Double) = CFont(BibleyFonts.Fraunces, FontWeight.SemiBold, false, px.toFloat())
    private fun serif(px: Double) = CFont(BibleyFonts.SourceSerif, FontWeight.Normal, false, px.toFloat())

    private val CJK = "\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f"
    fun wrapLines(ctx: Ctx2D, text: String, maxW: Double): List<String> {
        val toks = Regex("[$CJK]|[^\\s$CJK]+|\\s+").findAll(text).map { it.value }.toList(); val lines = ArrayList<String>(); var line = ""; var gap = false
        for (w in toks) {
            if (w.isBlank()) { gap = true; continue }
            val t = if (line.isNotEmpty()) line + (if (gap) " " else "") + w else w; gap = false
            if (ctx.measureText(t) > maxW && line.isNotEmpty()) { lines += line; line = w } else line = t
        }
        if (line.isNotEmpty()) lines += line; return lines
    }

    /** Draws the verse image; [scale] 1 = full size (1080 wide). */
    fun render(d: VerseData, o: ImgPrefs, phone: Pair<Int, Int>, measurer: TextMeasurer, scale0: Double = 1.0, zones: Boolean = false): ImageBitmap {
        val (pw, ph) = pixelSize(o.format, phone)
        val scale = scale0 * pw / 1080.0; val w = 1080.0; val h = ph * 1080.0 / pw
        val bg0 = Backgrounds.byKey(o.bg) ?: Backgrounds.all.first { it.key == "midnight" }
        val tc = o.text
        var light = bg0.light; var ink = bg0.ink; var accent = bg0.accent; var scrim = bg0.scrim
        if (tc == "dark") { light = true; ink = "#1f1a14"; accent = "#7a5418" } else if (tc == "light") { light = false; ink = "#fffaf2"; accent = "#f3d8a0" }
        if (tc != "auto" && bg0.light != light) scrim = max(bg0.scrim ?: .5, .55)
        val img = ImageBitmap(max(1, (w * scale).roundToInt()), max(1, (h * scale).roundToInt()))
        val cv = Canvas(img); val ctx = Ctx2D(cv, measurer)
        ctx.scale(scale, scale)
        ctx.save(); bg0.draw(ctx, w, h); ctx.restore(); ctx.globalAlpha = 1f
        val z = ZONES[o.format] ?: ZONES.getValue("wall"); val padX = 110.0; val top = h * z.first; val bottom = h * z.second
        val maxW = w - padX * 2
        val text = "\u201c" + d.text.trim().replace(Regex("^[\"\u201c]+|[\"\u201d]+$"), "") + "\u201d"
        val font = FONTS[o.font] ?: FONTS.getValue("classic")
        val maxPx = ((if (o.format == "square") 70 else if (o.format == "home") 74 else 84) * o.size / 100.0).roundToInt(); val minPx = 26
        var px = maxPx; var lines = emptyList<String>(); var lh = 0.0
        while (px >= minPx) { ctx.font = CFont(font.family, font.weight, font.italic, px.toFloat()); lines = wrapLines(ctx, text, maxW); lh = px * 1.38; if (lines.size * lh <= bottom - top) break; px -= 2 }
        val blockH = lines.size * lh
        val x = if (o.align == "left") padX else if (o.align == "right") w - padX else w / 2
        ctx.textAlign = o.align
        val y0 = top + (bottom - top - blockH) / 2
        val sa = scrim ?: if (light) .55 else .42
        ctx.fillStyle = ctx.rad(w / 2, y0 + blockH / 2, 10, max(maxW, blockH) * .75, *(if (light) arrayOf(0 to "rgba(255,255,255,$sa)", 1 to "rgba(255,255,255,0)") else arrayOf(0 to "rgba(0,0,0,$sa)", 1 to "rgba(0,0,0,0)")))
        ctx.fillRect(0, 0, w, h)
        if (bg0.classic && o.mark) {
            ctx.save(); ctx.fillStyle = accent; ctx.textAlign = "center"; ctx.font = fraunces(30.0)
            ctx.fillText("\u2726  BIBLEY  \u2726".toCharArray().joinToString("\u200a"), w / 2, max(150.0, y0 - max(70.0, px * 1.1))); ctx.restore()
        }
        ctx.fillStyle = ink; ctx.font = CFont(font.family, font.weight, font.italic, px.toFloat())
        val sh = o.shadow
        ctx.shadowColor = if (light) "rgba(255,255,255,.6)" else "rgba(0,0,0,.45)"; ctx.shadowBlur = if (sh) 18f else 0f; ctx.shadowOffsetY = if (sh) 2f else 0f
        var y = y0 + px
        for (l in lines) { ctx.fillText(l, x, y); y += lh }
        val refY = y0 + blockH + max(70.0, px * .9)
        ctx.shadowBlur = if (sh) 10f else 0f; ctx.fillStyle = accent
        val lineX = if (o.align == "left") padX else if (o.align == "right") w - padX - 90 else w / 2 - 45
        ctx.fillRect(lineX, refY - max(46.0, px * .7), 90, 4)
        ctx.font = fraunces(max(40.0, px * .62).roundToInt().toDouble())
        ctx.fillText(d.ref, x, refY + 12)
        if (d.version.isNotEmpty()) {
            ctx.globalAlpha = .82f; ctx.fillStyle = ink; ctx.font = serif(max(28.0, px * .4).roundToInt().toDouble())
            ctx.fillText(d.versionName, x, refY + 12 + max(50.0, px * .62)); ctx.globalAlpha = 1f
        }
        if (o.mark && !bg0.classic) {
            ctx.shadowBlur = 0f; ctx.globalAlpha = .6f; ctx.fillStyle = accent; ctx.textAlign = "center"; ctx.font = fraunces(28.0)
            ctx.fillText("B I B L E Y", w / 2, if (o.format == "home") h * .52 else h - (if (o.format == "square") 70.0 else if (o.format == "lock") h * .14 else 150.0)); ctx.globalAlpha = 1f
        }
        ctx.shadowColor = "transparent"; ctx.shadowBlur = 0f; ctx.shadowOffsetY = 0f
        if (zones && SIZES[o.format]?.phone == true) {
            ctx.save(); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3f; ctx.setLineDash(floatArrayOf(14f, 12f))
            fun box(yy: Double, hh: Double, label: String) {
                ctx.fillRect(0, yy, w, hh); ctx.strokeRect(24, yy + 12, w - 48, hh - 24); ctx.setLineDash(null)
                ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = CFont(FontFamily.SansSerif, FontWeight.Medium, false, 34f); ctx.textAlign = "center"; ctx.fillText(label, w / 2, yy + hh / 2 + 12)
                ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.setLineDash(floatArrayOf(14f, 12f))
            }
            if (o.format == "lock") { box(h * .06, h * .24, "Clock"); box(h * .86, h * .12, "Shortcuts") }
            else { box(0.0, h * .07, "Status bar"); box(h * .54, h * .30, "App icons"); box(h * .86, h * .14, "Dock") }
            ctx.restore()
        }
        return img
    }

    /** A background swatch (90 × 120), drawn from the 1080 × 1920 picture like the web's thumbnails. */
    fun thumb(bg: Bg, measurer: TextMeasurer, w: Int = 90, h: Int = 120): ImageBitmap {
        val img = ImageBitmap(w, h); val ctx = Ctx2D(Canvas(img), measurer)
        ctx.scale(w / 1080.0, h / 1920.0); bg.draw(ctx, 1080.0, 1920.0); return img
    }

    fun fileName(ref: String, format: String): String =
        (ref.replace(Regex("[^a-z0-9]+", RegexOption.IGNORE_CASE), "-").trim('-').ifEmpty { "verse" }) + "-" + (mapOf("wall" to "wallpaper", "lock" to "lock-screen", "home" to "home-screen")[format] ?: "square") + ".png"
}
