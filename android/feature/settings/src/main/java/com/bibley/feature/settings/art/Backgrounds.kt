package com.bibley.feature.settings.art

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/*
 * The Image Maker's backgrounds (bibley-studio.js OLD_BGS, NEW_BGS, PATTERN_BGS), line for line on [Ctx2D], with the
 * same seeded random numbers so each picture comes out the same as on the web.
 */

/** rng(seed): the web's xorshift32, 0 <= r() < 1. */
internal fun rng(seed: Int): () -> Double {
    var s = if (seed == 0) 1 else seed
    return {
        s = s xor (s shl 13); s = s xor (s ushr 17); s = s xor (s shl 5)
        (s.toLong() and 0xFFFFFFFFL) / 4294967296.0
    }
}

private const val TAU = PI * 2

internal fun Ctx2D.fillAll(w: Double, h: Double, style: Any) { fillStyle = style; fillRect(0, 0, w, h) }

private fun Ctx2D.stars(w: Double, h: Double, n: Int, seed: Int, maxR: Double, alpha: Double) {
    val r = rng(seed)
    for (i in 0 until n) {
        val x = r() * w; val y = r() * h; val s = r() * maxR + .4
        globalAlpha = ((r() * .7 + .3) * alpha).toFloat(); fillStyle = "#fff"; beginPath(); arc(x, y, s, 0.0, TAU); fill()
    }
    globalAlpha = 1f
}

private fun Ctx2D.ridge(w: Double, h: Double, baseY: Double, amp: Double, seed: Int, color: String, steps: Int = 9) {
    val r = rng(seed); fillStyle = color; beginPath(); moveTo(0, h); lineTo(0, baseY)
    var prev = baseY
    for (i in 1..steps) {
        val x = w * i / steps; val y = baseY - r() * amp + amp * .35
        quadraticCurveTo(x - w / steps / 2, min(prev, y) - r() * amp * .5, x, y); prev = y
    }
    lineTo(w, h); closePath(); fill()
}

private fun Ctx2D.vignette(w: Double, h: Double, a: Double) =
    fillAll(w, h, rad(w / 2, h / 2, min(w, h) * .35, max(w, h) * .8, 0 to "rgba(0,0,0,0)", 1 to "rgba(0,0,0,$a)"))

/** The web's 192 px grain tile (rng(1234) grey noise), made once and tiled with an overlay blend like grain(). */
private val grainTile: androidx.compose.ui.graphics.ImageBitmap by lazy {
    val n = 96; val bmp = androidx.compose.ui.graphics.ImageBitmap(n * 2, n * 2); val c = androidx.compose.ui.graphics.Canvas(bmp)
    val r = rng(1234); val p = androidx.compose.ui.graphics.Paint()
    for (y in 0 until n) for (x in 0 until n) {
        val v = (r() * 255).toInt(); p.color = androidx.compose.ui.graphics.Color(v, v, v)
        c.drawRect(x * 2f, y * 2f, x * 2f + 2f, y * 2f + 2f, p)
    }
    bmp
}

private fun Ctx2D.grain(w: Double, h: Double, a: Double) {
    save(); overlay = true; globalAlpha = a.toFloat()
    val t = grainTile; var y = 0.0
    while (y < h) { var x = 0.0; while (x < w) { drawImage(t, x, y); x += t.width }; y += t.height }
    restore()
}

private class Classic(val bg0: String, val bg1: String, val gold: String, val glow: String)

private fun Ctx2D.classic(s: Classic, w: Double, h: Double) {
    fillAll(w, h, lin(0, 0, w * .4, h, 0 to s.bg0, 1 to s.bg1))
    val rr = 700 * max(1.0, h / 1350)
    fillAll(w, h, rad(w * .8, h * .15, 20, rr, 0 to s.glow, 1 to "rgba(0,0,0,0)"))
    strokeStyle = s.gold; globalAlpha = .55f; lineWidth = 3f; strokeRect(46, 46, w - 92, h - 92)
    globalAlpha = .25f; lineWidth = 1.5f; strokeRect(62, 62, w - 124, h - 124); globalAlpha = 1f
}

private fun Ctx2D.glowStars(w: Double, h: Double, n: Int, seed: Int) {
    val r = rng(seed)
    for (i in 0 until n) {
        val x = r() * w; val y = r() * h; val s = 2 + r() * 2.5
        fillStyle = rad(x, y, 0, s * 7, 0 to "rgba(255,255,255,.9)", .15 to "rgba(220,230,255,.35)", 1 to "rgba(220,230,255,0)")
        fillRect(x - s * 7, y - s * 7, s * 14, s * 14)
        strokeStyle = "rgba(255,255,255,.55)"; lineWidth = 1.2f; beginPath(); moveTo(x - s * 5, y); lineTo(x + s * 5, y); moveTo(x, y - s * 5); lineTo(x, y + s * 5); stroke()
    }
}

private fun Ctx2D.hill(w: Double, h: Double, baseY: Double, amp: Double, f: Double, ph: Double, color: String) {
    fillStyle = color; beginPath(); moveTo(0, h)
    var x = 0.0
    while (x <= w + 10) { lineTo(x, baseY - sin(x / w * PI * f + ph) * amp - sin(x / w * PI * f * 3.1 + ph * 2) * amp * .18); x += 10 }
    lineTo(w, h); closePath(); fill()
}

private fun Ctx2D.pine(x: Double, b: Double, h: Double, color: String) {
    fillStyle = color; val w = h * .32; beginPath(); moveTo(x, b - h)
    for (k in 0 until 4) { val yy = b - h + h * (k + 1) / 4.3; val ww = w * (k + 1) / 4; lineTo(x + ww, yy); lineTo(x + ww * .45, yy) }
    lineTo(x + w * .12, b); lineTo(x - w * .12, b)
    for (k in 3 downTo 0) { val yy = b - h + h * (k + 1) / 4.3; val ww = w * (k + 1) / 4; lineTo(x - ww * .45, yy); lineTo(x - ww, yy) }
    closePath(); fill()
}

private fun Ctx2D.cloud(x: Double, y: Double, s: Double, col: String, a: Double, seed: Int) {
    val r = rng(seed)
    for (i in 0 until 9) {
        val cx = x + (r() - .5) * s * 2.2; val cy = y + (r() - .6) * s * .55; val rr = s * (.35 + r() * .45)
        fillStyle = rad(cx, cy, 0, rr, 0 to "rgba($col,$a)", .6 to "rgba($col,${a * .75})", 1 to "rgba($col,0)"); beginPath(); arc(cx, cy, rr, 0.0, TAU); fill()
    }
}

private fun Ctx2D.rays(cx: Double, cy: Double, n: Int, len: Double, col: String, seed: Int) {
    val r = rng(seed)
    for (i in 0 until n) {
        val a = r() * TAU; val w = .02 + r() * .05
        fillStyle = lin(cx, cy, cx + cos(a) * len, cy + sin(a) * len, 0 to "rgba($col,${.10 + r() * .1})", 1 to "rgba($col,0)")
        beginPath(); moveTo(cx, cy); lineTo(cx + cos(a - w) * len, cy + sin(a - w) * len); lineTo(cx + cos(a + w) * len, cy + sin(a + w) * len); closePath(); fill()
    }
}

private fun Ctx2D.streak(x: Double, y: Double, w: Double, h: Double, col: String, a: Double) {
    save(); translate(x, y); scale(w / h, 1)
    fillStyle = rad(0, 0, 0, h, 0 to "rgba($col,$a)", .5 to "rgba($col,${a * .5})", 1 to "rgba($col,0)"); beginPath(); arc(0, 0, h, 0.0, TAU); fill(); restore()
}

private fun Ctx2D.peaks(w: Double, baseY: Double, amp: Double, seed: Int, n: Int, color: String) {
    val r = rng(seed); fillStyle = color; beginPath(); moveTo(0, baseY + 2)
    var x = 0.0; lineTo(0, baseY - r() * amp * .5)
    while (x < w) { val step = w / n * (.5 + r()); x += step / 2; lineTo(x, baseY - amp * (.45 + r() * .55)); x += step / 2; lineTo(x, baseY - amp * (.1 + r() * .35)) }
    lineTo(w + 10, baseY + 2); closePath(); fill()
}

/** One background: its name, text colours, and how it draws at W x H (the web's logical 1080-wide canvas). */
internal class Bg(val id: String, val name: String, val ink: String, val accent: String, val light: Boolean = false, val classic: Boolean = false,
                  val isNew: Boolean = false, val scrim: Double? = null, val draw: Ctx2D.(Double, Double) -> Unit)

internal object Backgrounds {
    private val NEW = listOf(
        Bg("night", "Night", "#efe7d4", "#d8b673", classic = true, scrim = .3) { w, h -> classic(Classic("#1b2440", "#0b1020", "#d8b673", "#c9a86733"), w, h) },
        Bg("dawn", "Dawn", "#fff7ec", "#ffe2a8", classic = true, scrim = .45) { w, h -> classic(Classic("#3a2a5e", "#e08a5b", "#ffe2a8", "#ffd9a044"), w, h) },
        Bg("paper", "Parchment", "#3b2f22", "#8a6420", classic = true, light = true, scrim = .5) { w, h -> classic(Classic("#f7efdc", "#e9dcbc", "#8a6420", "#8a642022"), w, h) },
        Bg("moonlight", "Moonlight", "#f4f1ff", "#e9dcaa", isNew = true) { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#03061a", .45 to "#0d1b40", .8 to "#25386a", 1 to "#3b4a7a"))
            fillAll(w, h, rad(w * .5, h * 1.05, 10, h * .7, 0 to "rgba(120,140,220,.35)", 1 to "rgba(120,140,220,0)"))
            stars(w, h * .8, 320, 61, 1.5, .85); glowStars(w, h * .6, 9, 62)
            val mx = w * .72; val my = h * .15; val mr = min(w, h) * .1
            fillAll(w, h, rad(mx, my, mr * .8, mr * 5, 0 to "rgba(240,230,190,.38)", .3 to "rgba(200,200,240,.12)", 1 to "rgba(200,200,240,0)"))
            save(); beginPath(); arc(mx, my, mr, 0.0, TAU); clip()
            fillAll(w, h, rad(mx - mr * .3, my - mr * .3, 2, mr * 1.3, 0 to "#fffbe8", 1 to "#e6dcb6"))
            val cr = rng(8)
            for (i in 0 until 9) { fillStyle = "rgba(170,160,130,${.12 + cr() * .12})"; beginPath(); arc(mx + (cr() - .5) * mr * 1.6, my + (cr() - .5) * mr * 1.6, mr * (.06 + cr() * .14), 0.0, TAU); fill() }
            fillStyle = "rgba(12,22,56,.9)"; beginPath(); arc(mx - mr * .45, my - mr * .2, mr * .95, 0.0, TAU); fill(); restore()
            fillAll(w, h, lin(0, h * .72, 0, h * .86, 0 to "rgba(150,170,230,0)", .6 to "rgba(150,170,230,.18)", 1 to "rgba(150,170,230,0)"))
            hill(w, h, h * .84, h * .035, 1.6, .4, "#141c3c"); hill(w, h, h * .9, h * .03, 2.3, 2.1, "#0a1028")
            val pr = rng(19)
            for (i in 0 until 14) { val x = pr() * w; val b = h * (.885 + pr() * .02); pine(x, b, h * (.05 + pr() * .05), "#060a1c") }
            fillStyle = lin(0, h * .93, 0, h, 0 to "#060a1c", 1 to "#03050f"); fillRect(0, h * .93, w, h * .07); grain(w, h, .06)
        },
        Bg("lakeside", "Lakeside", "#fff8f0", "#ffd9a0", isNew = true, scrim = .5) { w, h ->
            val hy = h * .7
            val scene = {
                fillAll(w, h, lin(0, 0, 0, hy, 0 to "#1c1846", .35 to "#5a2d6e", .65 to "#c8506a", .85 to "#f5875a", 1 to "#ffc978"))
                fillAll(w, h, rad(w * .5, hy, 10, w * .75, 0 to "rgba(255,236,190,.95)", .18 to "rgba(255,200,130,.55)", 1 to "rgba(255,170,120,0)"))
                fillStyle = "#fff3d6"; beginPath(); arc(w * .5, hy - 4, min(w, h) * .07, PI, TAU); fill()
                streak(w * .25, hy * .5, w * .5, h * .012, "255,180,160", .35); streak(w * .7, hy * .36, w * .6, h * .016, "255,160,170", .3)
                streak(w * .6, hy * .66, w * .45, h * .01, "255,215,170", .4); streak(w * .15, hy * .78, w * .4, h * .008, "255,220,180", .35)
                peaks(w, hy, h * .09, 23, 7, "#6b3a62"); peaks(w, hy, h * .05, 29, 11, "#3f2148")
                fillStyle = "#2a1636"; fillRect(0, hy - 6, w, h)
            }
            save(); beginPath(); rect(0, 0, w, hy); clip(); scene(); restore()
            save(); beginPath(); rect(0, hy, w, h - hy); clip(); translate(0, hy * 2); scale(1, -1); scene(); restore()
            fillStyle = lin(0, hy, 0, h, 0 to "rgba(30,16,50,.35)", 1 to "rgba(14,8,28,.9)"); fillRect(0, hy, w, h - hy)
            val r = rng(31)
            for (i in 0 until 70) {
                val y = hy + 8 + r().pow(1.6) * (h - hy); val t = (y - hy) / (h - hy)
                val ww = (20 + r() * 160) * (1 + t); val x = w * .5 + (r() - .5) * w * .5 * (1 + t)
                fillStyle = "rgba(255,220,170,${(.08 + r() * .25) * (1 - t * .6)})"; fillRect(x - ww / 2, y, ww, 2 + r() * 2)
            }
            fillAll(w, h, lin(0, hy - 3, 0, hy + 3, 0 to "rgba(255,230,190,0)", .5 to "rgba(255,230,190,.45)", 1 to "rgba(255,230,190,0)")); grain(w, h, .05)
        },
        Bg("field", "Golden Field", "#fffaf0", "#fff0c2", isNew = true, scrim = .5) { w, h ->
            val hy = h * .72; val sx = w * .5; val sy = hy - h * .015
            fillAll(w, h, lin(0, 0, 0, hy, 0 to "#3e5f8a", .4 to "#9c8db0", .75 to "#f2a65a", 1 to "#ffd892"))
            rays(sx, sy, 26, h * .9, "255,236,180", 12)
            fillAll(w, h, rad(sx, sy, 4, w * .9, 0 to "rgba(255,250,225,1)", .06 to "rgba(255,240,190,.9)", .25 to "rgba(255,200,120,.35)", 1 to "rgba(255,190,110,0)"))
            streak(w * .75, hy * .22, w * .55, h * .014, "255,230,205", .45); streak(w * .2, hy * .12, w * .45, h * .011, "255,240,220", .4); streak(w * .4, hy * .4, w * .6, h * .01, "255,215,170", .35)
            ridge(w, h, hy, h * .02, 51, "rgba(120,90,80,.55)", 12)
            fillStyle = lin(0, hy, 0, h, 0 to "#d9a24a", .35 to "#b07524", 1 to "#4a2a0c"); fillRect(0, hy, w, h - hy)
            fillAll(w, h, rad(sx, hy, 4, w * .8, 0 to "rgba(255,230,160,.55)", 1 to "rgba(255,230,160,0)"))
            val r = rng(77)
            for (layer in 0 until 3) {
                val n = intArrayOf(220, 150, 70)[layer]; val y0 = hy + (h - hy) * doubleArrayOf(.15, .45, .75)[layer]
                val len = (h - hy) * doubleArrayOf(.18, .32, .55)[layer]; val lw = doubleArrayOf(1.5, 2.5, 4.0)[layer]
                for (i in 0 until n) {
                    val x = r() * w; val b = y0 + r() * (h - y0); val l = len * (.6 + r() * .6); val bend = (r() - .4) * l * .35; val lit = r() < .35
                    strokeStyle = if (lit) "rgba(255,214,130,${.5 + layer * .15})" else "rgba(${60 - layer * 15},${35 - layer * 10},10,${.55 + layer * .15})"
                    lineWidth = lw.toFloat(); beginPath(); moveTo(x, b); quadraticCurveTo(x + bend * .3, b - l * .6, x + bend, b - l); stroke()
                    if (layer > 0 && r() < .5) { fillStyle = if (lit) "rgba(255,220,140,.85)" else "rgba(70,40,12,.85)"; beginPath(); ellipse(x + bend, b - l, lw * 1.6, lw * 5, atan2(bend, l) * .8); fill() }
                }
            }
            fillAll(w, h, lin(0, h * .9, 0, h, 0 to "rgba(30,15,5,0)", 1 to "rgba(30,15,5,.7)")); grain(w, h, .06)
        },
        Bg("neon", "Neon", "#ffffff", "#7ff3ff", isNew = true, scrim = .38) { w, h ->
            val hy = h * .62
            val sky = lin(0, 0, 0, hy, 0 to "#0a0220", .5 to "#2c0b52", .85 to "#8a1a7a", 1 to "#ff3d8b"); fillAll(w, h, sky)
            stars(w, hy * .7, 160, 91, 1.4, .8)
            val sr = min(w, h) * .2; val scy = hy - sr * .45
            fillAll(w, h, rad(w / 2, scy, sr * .5, sr * 2.6, 0 to "rgba(255,80,160,.45)", 1 to "rgba(255,80,160,0)"))
            save(); beginPath(); arc(w / 2, scy, sr, 0.0, TAU); clip()
            fillAll(w, h, lin(0, scy - sr, 0, scy + sr, 0 to "#ffe66d", .5 to "#ff9a3d", 1 to "#ff2e88"))
            fillStyle = sky; for (k in 0 until 7) { val y = scy + sr * (.05 + k * .14); val th = 3 + k * 3.2; fillRect(w / 2 - sr, y, sr * 2, th) }
            restore()
            hill(w, h, hy, h * .05, 2.2, 1.2, "#1a0633")
            strokeStyle = "rgba(255,90,200,.8)"; lineWidth = 3f; beginPath()
            var x = 0.0
            while (x <= w + 10) { val y = hy - sin(x / w * PI * 2.2 + 1.2) * h * .05 - sin(x / w * PI * 2.2 * 3.1 + 2.4) * h * .009; if (x != 0.0) lineTo(x, y) else moveTo(x, y); x += 10 }
            stroke()
            fillStyle = lin(0, hy, 0, h, 0 to "#1a0436", 1 to "#05010f"); fillRect(0, hy, w, h - hy)
            save(); beginPath(); rect(0, hy, w, h - hy); clip(); strokeStyle = "rgba(255,60,200,.7)"; lineWidth = 2.5f
            for (k in -14..14) { beginPath(); moveTo(w / 2 + k * w * .02, hy); lineTo(w / 2 + k * w * .32, h); stroke() }
            for (k in 0 until 14) { val t = (k / 13.0).pow(2.1); val y = hy + t * (h - hy); globalAlpha = (.35 + t * .65).toFloat(); beginPath(); moveTo(0, y); lineTo(w, y); stroke() }
            restore(); globalAlpha = 1f
            fillAll(w, h, lin(0, hy - h * .02, 0, hy + h * .06, 0 to "rgba(255,80,180,0)", .4 to "rgba(255,80,180,.35)", 1 to "rgba(255,80,180,0)")); grain(w, h, .05)
        },
        Bg("marble", "Marble", "#26221e", "#9a7230", light = true, isNew = true, scrim = .6) { w, h ->
            fillAll(w, h, lin(0, 0, w, h, 0 to "#fbfaf7", .5 to "#efece6", 1 to "#e4e0d8"))
            val r = rng(2024)
            fun vein(x0: Double, y0: Double, ang0: Double, len: Double, steps: Int, col: String, lw: Double) {
                var x = x0; var y = y0; var ang = ang0
                save(); strokeStyle = col; lineWidth = lw.toFloat(); lineCapRound = true; beginPath(); moveTo(x, y)
                for (i in 0 until steps) {
                    ang += (r() - .5) * .38; val d = len / steps
                    val nx = x + cos(ang) * d; val ny = y + sin(ang) * d
                    quadraticCurveTo(x + cos(ang + (r() - .5)) * d * .5, y + sin(ang + (r() - .5)) * d * .5, nx, ny); x = nx; y = ny
                }
                stroke(); restore()
            }
            for (i in 0 until 10) { val x = r() * w; val y = r() * h; val rr = w * (.2 + r() * .35); fillAll(w, h, rad(x, y, 0, rr, 0 to "rgba(150,148,160,${.04 + r() * .05})", 1 to "rgba(150,148,160,0)")) }
            for (i in 0 until 16) vein(r() * w, r() * h, .6 + (r() - .5) * .8, h * (.4 + r() * .5), 22, "rgba(110,108,118,${.07 + r() * .1})", 3 + r() * 14)
            for (i in 0 until 22) vein(r() * w, r() * h, .8 + (r() - .5) * 1.2, h * (.15 + r() * .3), 14, "rgba(90,88,96,${.08 + r() * .1})", .8 + r() * 1.5)
            for (i in 0 until 3) { val x = w * (.1 + i * .38); val y = h * (.05 + r() * .2); vein(x, y, 1.1 + (r() - .5) * .5, h * .9, 30, "rgba(196,150,62,.35)", 7.0) }
            for (i in 0 until 3) { val x = w * (.1 + i * .38) + 3; val y = h * (.05 + rng(7 + i)() * .2); vein(x, y, 1.1, h * .9, 30, "rgba(176,128,40,.55)", 2.0) }
            fillAll(w, h, rad(w * .5, h * .45, 10, max(w, h) * .7, 0 to "rgba(255,255,255,.35)", 1 to "rgba(255,255,255,0)")); grain(w, h, .05)
        },
        Bg("clouds", "Heaven", "#2e2450", "#7a4f9e", light = true, isNew = true, scrim = .6) { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#7fb6f2", .4 to "#b9b4f0", .7 to "#f0c4e4", 1 to "#ffe1d0"))
            rays(w * .5, -h * .05, 30, h * 1.2, "255,255,240", 5)
            fillAll(w, h, rad(w * .5, 0, 10, w * .9, 0 to "rgba(255,252,235,.85)", 1 to "rgba(255,252,235,0)"))
            listOf(doubleArrayOf(.15, .16, .2, 1.0), doubleArrayOf(.85, .24, .24, 2.0), doubleArrayOf(.5, .08, .15, 3.0), doubleArrayOf(.1, .9, .35, 4.0),
                doubleArrayOf(.6, .95, .4, 5.0), doubleArrayOf(.95, .85, .3, 6.0), doubleArrayOf(.35, .82, .25, 7.0), doubleArrayOf(.8, .7, .16, 8.0)).forEach { (x, y, s, sd) ->
                cloud(w * x + 6, h * y + 14, w * s, "180,150,200", .25, sd.toInt()); cloud(w * x, h * y, w * s, "255,255,255", .8, sd.toInt())
            }
            grain(w, h, .04)
        },
    )

    private val PATTERN = listOf(
        Bg("tiles", "Tiles", "#fbf4e2", "#e8c987", isNew = true, scrim = .5) { w, h ->
            fillAll(w, h, lin(0, 0, w, h, 0 to "#13304a", 1 to "#0a1a2c"))
            val s = 120.0; save(); strokeStyle = "rgba(232,201,135,.22)"; lineWidth = 3f
            var y = -s
            while (y < h + s) {
                var x = -s
                while (x < w + s) {
                    val cx = x + (if (((y / s) % 2).let { abs(it) } != 0.0) s / 2 else 0.0); val cy = y
                    beginPath(); for (k in 0 until 8) { val a = k * PI / 4; val rr = if (k % 2 == 1) s * .2 else s * .45; lineTo(cx + cos(a) * rr, cy + sin(a) * rr) }; closePath(); stroke()
                    beginPath(); arc(cx, cy, s * .09, 0.0, TAU); stroke()
                    x += s
                }
                y += s
            }
            restore(); vignette(w, h, .55); grain(w, h, .05)
        },
        Bg("olive", "Olive", "#2c3220", "#5f6b2c", light = true, isNew = true, scrim = .6) { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#f4f1e4", 1 to "#e4e0c8"))
            val r = rng(4242)
            fun leaf(x: Double, y: Double, a: Double, l: Double) { save(); translate(x, y); rotate(a); beginPath(); moveTo(0, 0); quadraticCurveTo(l * .5, -l * .22, l, 0); quadraticCurveTo(l * .5, l * .22, 0, 0); fill(); restore() }
            for (i in 0 until 26) {
                val x0 = r() * w; val y0 = r() * h; val a0 = r() * TAU; val len = 160 + r() * 140
                strokeStyle = "rgba(95,107,44,.28)"; lineWidth = 3f; beginPath(); moveTo(x0, y0); val x1 = x0 + cos(a0) * len; val y1 = y0 + sin(a0) * len; lineTo(x1, y1); stroke()
                for (k in 1 until 7) { val t = k / 7.0; val px = x0 + (x1 - x0) * t; val py = y0 + (y1 - y0) * t; fillStyle = "rgba(${95 + (r() * 30).toInt()},107,44,${.16 + r() * .14})"; leaf(px, py, a0 + (if (k % 2 == 1) .9 else -.9), 38 + r() * 20) }
                if (r() < .4) { fillStyle = "rgba(60,64,30,.3)"; beginPath(); ellipse(x1, y1, 9, 12, a0); fill() }
            }
            fillAll(w, h, rad(w / 2, h / 2, 10, max(w, h) * .6, 0 to "rgba(255,255,248,.55)", 1 to "rgba(255,255,248,0)")); grain(w, h, .04)
        },
    )

    private val OLD = listOf(
        Bg("midnight", "Midnight", "#f3ecda", "#e2c07e") { w, h ->
            fillAll(w, h, lin(0, 0, w * .3, h, 0 to "#1d2747", 1 to "#070b17")); fillAll(w, h, rad(w * .82, h * .12, 10, w * .9, 0 to "rgba(226,192,126,.30)", 1 to "rgba(226,192,126,0)")); stars(w, h * .55, 90, 7, 1.6, .7)
        },
        Bg("sunrise", "Sunrise", "#fffaf0", "#fff0c8") { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#2b1f4f", .45 to "#b2486b", .75 to "#f08a4b", 1 to "#ffd27a"))
            fillAll(w, h, rad(w * .5, h * .78, 10, w * .55, 0 to "rgba(255,240,200,.95)", .25 to "rgba(255,210,140,.55)", 1 to "rgba(255,180,120,0)"))
            ridge(w, h, h * .86, h * .05, 3, "rgba(60,20,50,.55)", 7); ridge(w, h, h * .92, h * .04, 9, "rgba(35,12,35,.75)", 6)
        },
        Bg("ocean", "Ocean", "#f2fbff", "#bfefff") { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#0b3d5c", .55 to "#0e6f8e", 1 to "#062a3f"))
            for (i in 0 until 7) {
                val y = h * (.62 + i * .06); strokeStyle = "rgba(255,255,255,${.10 - i * .01})"; lineWidth = 3f; beginPath()
                var x = 0.0
                while (x <= w) { val yy = y + sin(x / 90 + i) * 14; if (x != 0.0) lineTo(x, yy) else moveTo(x, yy); x += 20 }
                stroke()
            }
            fillAll(w, h, rad(w * .3, h * .18, 10, w * .7, 0 to "rgba(190,240,255,.22)", 1 to "rgba(190,240,255,0)"))
        },
        Bg("forest", "Forest", "#f4f7ee", "#d8e8b0") { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#c9d9b4", .35 to "#6f9a76", 1 to "#16301f"))
            ridge(w, h, h * .55, h * .1, 11, "rgba(60,100,75,.55)", 8); ridge(w, h, h * .66, h * .1, 21, "rgba(35,70,50,.75)", 10)
            val r = rng(5); fillStyle = "#0f2418"
            for (i in 0 until 26) { val x = r() * w; val b = h * (.78 + r() * .1); val th = h * (.12 + r() * .1); val tw = th * .28; beginPath(); moveTo(x, b - th); lineTo(x - tw, b); lineTo(x + tw, b); closePath(); fill() }
            fillRect(0, h * .86, w, h)
        },
        Bg("galaxy", "Galaxy", "#f6f0ff", "#d9c2ff") { w, h ->
            fillAll(w, h, lin(0, 0, w, h, 0 to "#140b2e", 1 to "#05030e")); fillAll(w, h, rad(w * .25, h * .3, 10, w * .8, 0 to "rgba(140,80,220,.45)", 1 to "rgba(140,80,220,0)"))
            fillAll(w, h, rad(w * .8, h * .7, 10, w * .7, 0 to "rgba(60,120,230,.35)", 1 to "rgba(60,120,230,0)")); stars(w, h, 260, 42, 1.8, .9)
        },
        Bg("dusk", "Desert", "#fff7ee", "#ffe0b3") { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#3c2f6b", .5 to "#c56b6b", 1 to "#f2b26b"))
            fillAll(w, h, rad(w * .7, h * .62, 10, w * .25, 0 to "rgba(255,236,190,1)", .5 to "rgba(255,220,160,.5)", 1 to "rgba(255,200,150,0)"))
            ridge(w, h, h * .74, h * .04, 13, "#a8584f", 4); ridge(w, h, h * .82, h * .05, 17, "#7a3c3f", 3); ridge(w, h, h * .9, h * .04, 19, "#4f2533", 3)
        },
        Bg("mountains", "Mountains", "#ffffff", "#ffe7b8") { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#f7c59f", .35 to "#9fb7d9", 1 to "#2c3e63"))
            ridge(w, h, h * .55, h * .16, 31, "rgba(110,135,175,.85)", 6); ridge(w, h, h * .66, h * .14, 37, "rgba(70,92,135,.9)", 7)
            ridge(w, h, h * .78, h * .1, 41, "rgba(40,55,90,.95)", 8); ridge(w, h, h * .9, h * .06, 47, "#1b2540", 9)
        },
        Bg("parchment", "Scroll", "#3a2d1f", "#8a6420", light = true) { w, h ->
            fillAll(w, h, lin(0, 0, w, h, 0 to "#f8f0dc", 1 to "#e6d5b0"))
            val r = rng(77); for (i in 0 until 1400) { fillStyle = "rgba(120,90,40,${r() * .06})"; fillRect(r() * w, r() * h, 2, 2) }
            fillAll(w, h, rad(w / 2, h / 2, min(w, h) * .3, max(w, h) * .75, 0 to "rgba(120,80,20,0)", 1 to "rgba(120,80,20,.28)"))
        },
        Bg("bokeh", "Glow", "#fff9ef", "#ffd79a") { w, h ->
            fillAll(w, h, lin(0, 0, w, h, 0 to "#2a1a10", 1 to "#0d0a14"))
            val r = rng(99); val cols = listOf("255,200,120", "255,150,90", "255,230,170", "200,160,255")
            for (i in 0 until 34) { val x = r() * w; val y = r() * h; val rr = 30 + r() * 120; val col = cols[i % 4]; fillAll(w, h, rad(x, y, 0, rr, 0 to "rgba($col,${.18 + r() * .25})", .7 to "rgba($col,.08)", 1 to "rgba($col,0)")) }
        },
        Bg("aurora", "Aurora", "#f0fff8", "#a8ffd8") { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#04121c", 1 to "#0a1f2c")); stars(w, h * .7, 120, 3, 1.4, .8)
            listOf(Triple("60,230,160", .30, 0.0), Triple("120,120,255", .55, 1.7), Triple("40,200,220", .42, 3.1)).forEach { (col, y0, ph) ->
                for (k in 0 until 18) {
                    strokeStyle = "rgba($col,0.05)"; lineWidth = (40 - k * 1.5).toFloat(); beginPath()
                    var x = -20.0
                    while (x <= w + 20) { val y = h * y0 + sin(x / 160 + ph) * 70 + sin(x / 57 + ph) * 18 + k * 6; if (x > -20) lineTo(x, y) else moveTo(x, y); x += 24 }
                    stroke()
                }
            }
            ridge(w, h, h * .9, h * .04, 5, "#020a10", 10)
        },
        Bg("light", "Clean", "#1d2230", "#8a6420", light = true) { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#ffffff", 1 to "#efe9dc")); strokeStyle = "rgba(138,100,32,.35)"; lineWidth = 3f; strokeRect(54, 54, w - 108, h - 108)
        },
        Bg("cross", "Cross", "#fbf5e6", "#f0cf8a") { w, h ->
            fillAll(w, h, lin(0, 0, 0, h, 0 to "#0d1222", 1 to "#1c1630")); val cx = w / 2; val cy = h * .2
            for (i in 0 until 24) {
                val a = (i / 24.0) * TAU; fillStyle = "rgba(240,207,138,${if (i % 2 == 1) .035 else .06})"
                beginPath(); moveTo(cx, cy); lineTo(cx + cos(a) * w * 2, cy + sin(a) * w * 2); lineTo(cx + cos(a + .13) * w * 2, cy + sin(a + .13) * w * 2); closePath(); fill()
            }
            fillAll(w, h, rad(cx, cy, 5, w * .5, 0 to "rgba(255,230,170,.55)", 1 to "rgba(255,230,170,0)"))
            val s = min(w, h) * .07; fillStyle = "rgba(255,240,210,.9)"; fillRect(cx - s * .13, cy - s, s * .26, s * 2.1); fillRect(cx - s * .65, cy - s * .45, s * 1.3, s * .26)
        },
    )

    /** BGS = Object.assign({}, NEW_BGS, PATTERN_BGS, OLD_BGS): the web's order. */
    val all: List<Bg> = NEW + PATTERN + OLD
    val byId: Map<String, Bg> = all.associateBy { it.id }
}
