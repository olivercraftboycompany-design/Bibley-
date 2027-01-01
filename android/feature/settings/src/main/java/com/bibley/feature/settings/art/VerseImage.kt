package com.bibley.feature.settings.art

import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import com.bibley.core.model.store.KvStore
import com.bibley.feature.settings.data.num
import com.bibley.feature.settings.data.obj
import com.bibley.feature.settings.data.bool
import com.bibley.feature.settings.data.str
import com.bibley.feature.settings.data.text
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** The Image Maker's fonts (FONTS): Fraunces 600, Source Serif 4 400 / italic, and a bold system sans. */
internal class ImgFont(val id: String, val name: String, val family: FontFamily, val weight: FontWeight, val italic: Boolean = false)

internal class Fonts(val fraunces: FontFamily, val serif: FontFamily, val sans: FontFamily = FontFamily.SansSerif) {
    val all = listOf(ImgFont("classic", "Classic", fraunces, FontWeight.SemiBold), ImgFont("book", "Book", serif, FontWeight.Normal),
        ImgFont("italic", "Italic", serif, FontWeight.Normal, italic = true), ImgFont("modern", "Modern", sans, FontWeight.Bold))
    fun of(id: String) = all.firstOrNull { it.id == id } ?: all[0]
}

/** What the picture shows: the verse, its reference and version. */
internal data class VerseArt(val text: String, val ref: String, val version: String = "")

/**
 * The Image Maker's choices (bibley_imagemaker_v1, IMG_DEF + imgPrefs()): background, font, alignment, size 70-140 %,
 * format (lock, home, wall 9:16, square), the Bibley mark, text shadow and text colour (auto, light, dark).
 */
internal data class ImgPrefs(val bg: String = "midnight", val font: String = "classic", val align: String = "center", val size: Int = 100,
                             val format: String = "wall", val mark: Boolean = true, val shadow: Boolean = true, val text: String = "auto") {
    companion object {
        const val KEY = "bibley_imagemaker_v1"
        val FORMATS = listOf("lock" to "Lock screen", "home" to "Home screen", "wall" to "9:16", "square" to "Square")

        fun of(raw: String?): ImgPrefs {
            val o = obj(raw); val d = ImgPrefs()
            return ImgPrefs(o.str("bg")?.takeIf { Backgrounds.byId.containsKey(it) } ?: d.bg,
                o.str("font")?.takeIf { it in setOf("classic", "book", "italic", "modern") } ?: d.font,
                o.str("align")?.takeIf { it in setOf("left", "center", "right") } ?: d.align,
                (o.num("size") ?: 100.0).let { if (it.isNaN() || it == 0.0) 100 else it.roundToInt() }.coerceIn(70, 140),
                o.str("format")?.takeIf { it in setOf("lock", "home", "wall", "square") } ?: d.format,
                o.bool("mark") ?: d.mark, o.bool("shadow") ?: d.shadow,
                o.str("text")?.takeIf { it in setOf("auto", "light", "dark") } ?: d.text)
        }

        /** save(K_IMG, o): every choice written back, with fields the web may add later kept. */
        suspend fun save(kv: KvStore, p: ImgPrefs) {
            val o = LinkedHashMap<String, JsonElement>(obj(kv.get(KEY)))
            o["bg"] = JsonPrimitive(p.bg); o["font"] = JsonPrimitive(p.font); o["align"] = JsonPrimitive(p.align); o["size"] = JsonPrimitive(p.size)
            o["format"] = JsonPrimitive(p.format); o["mark"] = JsonPrimitive(p.mark); o["shadow"] = JsonPrimitive(p.shadow); o["text"] = JsonPrimitive(p.text)
            kv.put(KEY, JsonObject(o).text())
        }
    }
    val phone get() = format == "lock" || format == "home"
}

internal object VerseImage {
    private val ZONES = mapOf("wall" to (.30 to .76), "square" to (.14 to .74), "lock" to (.36 to .80), "home" to (.10 to .46))

    /** phoneSize(): the screen in pixels, or 1080 x 2400 for tablets and odd shapes, at most 3200 tall. */
    fun phoneSize(screenW: Int, screenH: Int, density: Float): Pair<Int, Int> {
        val dpr = min(4f, density); val sw = min(screenW, screenH) / density; val sh = max(screenW, screenH) / density
        var w = (sw * dpr).roundToInt(); var h = (sh * dpr).roundToInt()
        if (h.toFloat() / w < 1.6f || w < 640 || sw > 600) { w = 1080; h = 2400 }
        val k = min(1f, 3200f / h); return (w * k).roundToInt() to (h * k).roundToInt()
    }

    /** SIZES[format]: the output size in pixels. */
    fun size(format: String, phone: Pair<Int, Int>): Pair<Int, Int> = when (format) {
        "square" -> 1080 to 1080
        "lock", "home" -> phone
        else -> 1080 to 1920
    }

    /** fileName(d, o) */
    fun fileName(ref: String, format: String): String =
        (ref.replace(Regex("[^a-zA-Z0-9]+"), "-").trim('-').ifEmpty { "verse" }) + "-" + (mapOf("wall" to "wallpaper", "lock" to "lock-screen", "home" to "home-screen")[format] ?: "square") + ".png"

    /** wrapLines(ctx, text, maxW): words (and CJK characters one by one) onto lines that fit. */
    fun wrapLines(measure: (String) -> Float, text: String, maxW: Float): List<String> {
        val toks = Regex("[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]|[^\\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]+|\\s+").findAll(text).map { it.value }.toList()
        val lines = ArrayList<String>(); var line = ""; var gap = false
        for (w in toks) {
            if (w.isBlank()) { gap = true; continue }
            val t = if (line.isNotEmpty()) line + (if (gap) " " else "") + w else w; gap = false
            if (measure(t) > maxW && line.isNotEmpty()) { lines += line; line = w } else line = t
        }
        if (line.isNotEmpty()) lines += line
        return lines
    }

    /**
     * renderImage(canvas, d, o): draws the picture into a new bitmap of [outW] x [outH] pixels ([scale] shrinks it for the
     * preview). [measurer] must use density 1 so font sizes are pixels, as on the web's canvas.
     */
    fun render(d: VerseArt, o: ImgPrefs, outW: Int, outH: Int, fonts: Fonts, measurer: TextMeasurer, versionName: (String) -> String,
               scale: Float = 1f, zones: Boolean = false): ImageBitmap {
        val sc = scale * outW / 1080f
        val W = 1080.0; val H = outH * 1080.0 / outW
        val bmp = ImageBitmap(max(1, (W * sc).roundToInt()), max(1, (H * sc).roundToInt()))
        val canvas = Canvas(bmp)
        canvas.scale(sc, sc)
        val ctx = Ctx2D(canvas, measurer)
        draw(ctx, d, o, W, H, fonts, versionName, zones)
        return bmp
    }

    fun draw(ctx: Ctx2D, d: VerseArt, o: ImgPrefs, W: Double, H: Double, fonts: Fonts, versionName: (String) -> String, zones: Boolean): Unit = with(ctx) {
        val bg0 = Backgrounds.byId[o.bg] ?: Backgrounds.byId.getValue("midnight")
        val tc = o.text
        var light = bg0.light; var ink = bg0.ink; var accent = bg0.accent; var scrim = bg0.scrim
        if (tc == "dark") { light = true; ink = "#1f1a14"; accent = "#7a5418" }
        if (tc == "light") { light = false; ink = "#fffaf2"; accent = "#f3d8a0" }
        if (tc != "auto" && bg0.light != light) scrim = max(bg0.scrim ?: .5, .55)
        val font = fonts.of(o.font)
        save(); bg0.draw(this, W, H); restore(); globalAlpha = 1f
        val z = ZONES[o.format] ?: ZONES.getValue("wall")
        val padX = 110.0; val top = H * z.first; val bottom = H * z.second; val maxW = W - padX * 2
        val text = "\u201c" + d.text.trim().replace(Regex("^[\"\u201c]+|[\"\u201d]+$"), "") + "\u201d"
        val maxPx = (((if (o.format == "square") 70 else if (o.format == "home") 74 else 84) * o.size) / 100.0).roundToInt(); val minPx = 26
        var px = maxPx; var lines = listOf<String>(); var lh = 0.0
        while (px >= minPx) {
            this.font = CFont(font.family, font.weight, font.italic, px.toFloat())
            lines = wrapLines({ measureText(it) }, text, maxW.toFloat()); lh = px * 1.38
            if (lines.size * lh <= bottom - top) break
            px -= 2
        }
        // Like the web's for-loop, a verse too long for the smallest size ends one step below it.
        val blockH = lines.size * lh
        val x = when (o.align) { "left" -> padX; "right" -> W - padX; else -> W / 2 }
        textAlign = o.align
        val y0 = top + (bottom - top - blockH) / 2
        val sa = scrim ?: if (light) .55 else .42
        fillStyle = if (light) rad(W / 2, y0 + blockH / 2, 10, max(maxW, blockH) * .75, 0 to "rgba(255,255,255,$sa)", 1 to "rgba(255,255,255,0)")
            else rad(W / 2, y0 + blockH / 2, 10, max(maxW, blockH) * .75, 0 to "rgba(0,0,0,$sa)", 1 to "rgba(0,0,0,0)")
        fillRect(0, 0, W, H)
        if (bg0.classic && o.mark) {
            save(); fillStyle = accent; textAlign = "center"; this.font = CFont(fonts.fraunces, FontWeight.SemiBold, false, 30f)
            fillText("\u2726  BIBLEY  \u2726".toCharArray().joinToString("\u200a"), W / 2, max(150.0, y0 - max(70.0, px * 1.1))); restore()
        }
        fillStyle = ink; this.font = CFont(font.family, font.weight, font.italic, px.toFloat())
        val sh = o.shadow
        shadowColor = if (light) "rgba(255,255,255,.6)" else "rgba(0,0,0,.45)"; shadowBlur = if (sh) 18f else 0f; shadowOffsetY = if (sh) 2f else 0f
        var y = y0 + px
        for (l in lines) { fillText(l, x, y); y += lh }
        val refY = y0 + blockH + max(70.0, px * .9)
        shadowBlur = if (sh) 10f else 0f; fillStyle = accent
        val lineX = when (o.align) { "left" -> padX; "right" -> W - padX - 90; else -> W / 2 - 45 }
        fillRect(lineX, refY - max(46.0, px * .7), 90, 4)
        this.font = CFont(fonts.fraunces, FontWeight.SemiBold, false, max(40.0, px * .62).roundToInt().toFloat())
        fillText(d.ref, x, refY + 12)
        if (d.version.isNotEmpty()) {
            globalAlpha = .82f; fillStyle = ink; this.font = CFont(fonts.serif, FontWeight.Normal, false, max(28.0, px * .4).roundToInt().toFloat())
            fillText(versionName(d.version), x, refY + 12 + max(50.0, px * .62)); globalAlpha = 1f
        }
        if (o.mark && !bg0.classic) {
            shadowBlur = 0f; globalAlpha = .6f; fillStyle = accent; textAlign = "center"; this.font = CFont(fonts.fraunces, FontWeight.SemiBold, false, 28f)
            fillText("B I B L E Y", W / 2, if (o.format == "home") H * .52 else H - (if (o.format == "square") 70.0 else if (o.format == "lock") H * .14 else 150.0)); globalAlpha = 1f
        }
        shadowColor = Color.Transparent; shadowBlur = 0f; shadowOffsetY = 0f
        if (zones && o.phone) {
            save(); fillStyle = "rgba(0,0,0,.28)"; strokeStyle = "rgba(255,255,255,.55)"; lineWidth = 3f
            fun box(by: Double, bh: Double, label: String) {
                fillStyle = "rgba(0,0,0,.28)"; fillRect(0, by, W, bh)
                setLineDash(floatArrayOf(14f, 12f)); strokeRect(24, by + 12, W - 48, bh - 24); setLineDash(null)
                fillStyle = "rgba(255,255,255,.85)"; this.font = CFont(fonts.sans, FontWeight.Medium, false, 34f); textAlign = "center"; fillText(label, W / 2, by + bh / 2 + 12)
            }
            if (o.format == "lock") { box(H * .06, H * .24, "Clock"); box(H * .86, H * .12, "Shortcuts") }
            else { box(0.0, H * .07, "Status bar"); box(H * .54, H * .30, "App icons"); box(H * .86, H * .14, "Dock") }
            restore()
        }
        Unit
    }

    /** A background swatch (the picker's 90 x 120 thumbnails): the background drawn at the 1080 x 1920 size, shrunk. */
    fun swatch(bg: Bg, w: Int, h: Int, measurer: TextMeasurer): ImageBitmap {
        val bmp = ImageBitmap(w, h); val c = Canvas(bmp)
        c.scale(w / 1080f, h / 1920f)
        val ctx = Ctx2D(c, measurer); ctx.save(); bg.draw(ctx, 1080.0, 1920.0); ctx.restore()
        return bmp
    }
}
