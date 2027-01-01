package com.bibley.feature.settings.art

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.LinearGradientShader
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.PaintingStyle
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.RadialGradientShader
import androidx.compose.ui.graphics.Shader
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextPainter
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** A CSS colour the web's canvas code uses: #rgb(a), #rrggbb(aa), rgb(), rgba(), transparent. */
internal fun cssColor(s: String): Color {
    val t = s.trim()
    if (t == "transparent") return Color.Transparent
    if (t.startsWith("#")) {
        val h = t.drop(1)
        val full = if (h.length == 3 || h.length == 4) h.map { "$it$it" }.joinToString("") else h
        val r = full.substring(0, 2).toInt(16); val g = full.substring(2, 4).toInt(16); val b = full.substring(4, 6).toInt(16)
        val a = if (full.length >= 8) full.substring(6, 8).toInt(16) / 255f else 1f
        return Color(r, g, b, (a * 255).toInt())
    }
    val m = Regex("rgba?\\(([^)]*)\\)").find(t) ?: return Color.Black
    val p = m.groupValues[1].split(",").map { it.trim() }
    return Color(p[0].toFloat() / 255f, p[1].toFloat() / 255f, p[2].toFloat() / 255f, (p.getOrNull(3)?.toFloat() ?: 1f).coerceIn(0f, 1f))
}

/** A canvas gradient (createLinearGradient / createRadialGradient with concentric circles). */
internal sealed class Grad {
    abstract fun shader(): Shader
    class Lin(val x0: Float, val y0: Float, val x1: Float, val y1: Float, val stops: List<Pair<Float, Color>>) : Grad() {
        override fun shader() = LinearGradientShader(Offset(x0, y0), Offset(x1, y1), stops.map { it.second }, stops.map { it.first })
    }
    class Rad(val x: Float, val y: Float, val r0: Float, val r1: Float, val stops: List<Pair<Float, Color>>) : Grad() {
        override fun shader(): Shader {
            val r = maxOf(r1, 0.01f); val k = r0 / r
            val s = ArrayList<Pair<Float, Color>>()
            if (k > 0f) s += 0f to stops.first().second
            stops.forEach { (o, c) -> s += (k + o * (1 - k)) to c }
            return RadialGradientShader(Offset(x, y), r, s.map { it.second }, s.map { it.first })
        }
    }
}

/** The web's font strings, as Compose fonts: family, weight, italic, size in px. */
internal data class CFont(val family: FontFamily, val weight: FontWeight, val italic: Boolean, val px: Float)

/**
 * A small HTML-canvas 2D context over Compose's multiplatform Canvas (the same seam feature:plans uses for its image
 * maker; one copy per module until the KMP conversion gives them a shared home), so the web's verse-image and recap drawing
 * code (bibley-studio.js, bibley-recap-story.js) ports line for line. Shadows on paths are not drawn (Compose has
 * no cross-platform path shadow); text shadows are.
 */
internal class Ctx2D(val canvas: Canvas, private val measurer: TextMeasurer) {
    private class St(var fill: Any = Color.Black, var stroke: Any = Color.Black, var lineWidth: Float = 1f, var alpha: Float = 1f, var cap: StrokeCap = StrokeCap.Butt,
                     var font: CFont? = null, var align: String = "start", var shadowColor: Color = Color.Transparent, var shadowBlur: Float = 0f, var shadowY: Float = 0f,
                     var dash: FloatArray? = null, var blend: BlendMode = BlendMode.SrcOver) {
        fun copy() = St(fill, stroke, lineWidth, alpha, cap, font, align, shadowColor, shadowBlur, shadowY, dash, blend)
    }
    private var st = St()
    private val stack = ArrayList<St>()
    private var path = Path()
    private var hasPoint = false

    var fillStyle: Any get() = st.fill; set(v) { st.fill = if (v is String) cssColor(v) else v }
    var strokeStyle: Any get() = st.stroke; set(v) { st.stroke = if (v is String) cssColor(v) else v }
    var lineWidth: Float get() = st.lineWidth; set(v) { st.lineWidth = v }
    var globalAlpha: Float get() = st.alpha; set(v) { st.alpha = v.coerceIn(0f, 1f) }
    var lineCapRound: Boolean get() = st.cap == StrokeCap.Round; set(v) { st.cap = if (v) StrokeCap.Round else StrokeCap.Butt }
    var font: CFont? get() = st.font; set(v) { st.font = v }
    var textAlign: String get() = st.align; set(v) { st.align = v }
    var shadowColor: Any get() = st.shadowColor; set(v) { st.shadowColor = if (v is String) cssColor(v) else v as Color }
    var shadowBlur: Float get() = st.shadowBlur; set(v) { st.shadowBlur = v }
    var shadowOffsetY: Float get() = st.shadowY; set(v) { st.shadowY = v }
    var overlay: Boolean get() = st.blend == BlendMode.Overlay; set(v) { st.blend = if (v) BlendMode.Overlay else BlendMode.SrcOver }
    fun setLineDash(d: FloatArray?) { st.dash = d?.takeIf { it.isNotEmpty() } }

    fun lin(x0: Number, y0: Number, x1: Number, y1: Number, vararg stops: Pair<Number, String>) =
        Grad.Lin(x0.toFloat(), y0.toFloat(), x1.toFloat(), y1.toFloat(), stops.map { it.first.toFloat() to cssColor(it.second) })
    fun rad(x: Number, y: Number, r0: Number, r1: Number, vararg stops: Pair<Number, String>) =
        Grad.Rad(x.toFloat(), y.toFloat(), r0.toFloat(), r1.toFloat(), stops.map { it.first.toFloat() to cssColor(it.second) })

    fun save() { stack += st.copy(); canvas.save() }
    fun restore() { if (stack.isNotEmpty()) { st = stack.removeAt(stack.size - 1); canvas.restore() } }
    fun translate(x: Number, y: Number) = canvas.translate(x.toFloat(), y.toFloat())
    fun scale(x: Number, y: Number) = canvas.scale(x.toFloat(), y.toFloat())
    fun rotate(a: Number) = canvas.rotate((a.toDouble() * 180 / PI).toFloat())

    fun beginPath() { path = Path(); hasPoint = false }
    fun moveTo(x: Number, y: Number) { path.moveTo(x.toFloat(), y.toFloat()); hasPoint = true }
    fun lineTo(x: Number, y: Number) { if (!hasPoint) moveTo(x, y) else path.lineTo(x.toFloat(), y.toFloat()) }
    @Suppress("DEPRECATION")
    fun quadraticCurveTo(cx: Number, cy: Number, x: Number, y: Number) { if (!hasPoint) moveTo(cx, cy); path.quadraticBezierTo(cx.toFloat(), cy.toFloat(), x.toFloat(), y.toFloat()) }
    fun closePath() { path.close() }
    fun rect(x: Number, y: Number, w: Number, h: Number) { path.addRect(Rect(x.toFloat(), y.toFloat(), x.toFloat() + w.toFloat(), y.toFloat() + h.toFloat())); hasPoint = true }

    /** arc(x, y, r, a0, a1), clockwise, joined to the current point like canvas. */
    fun arc(x: Number, y: Number, r: Number, a0: Double, a1: Double) {
        val xf = x.toFloat(); val yf = y.toFloat(); val rf = r.toFloat()
        var sweep = a1 - a0
        if (sweep >= 2 * PI - 1e-9) { if (hasPoint) path.lineTo(xf + rf * cos(a0).toFloat(), yf + rf * sin(a0).toFloat()); path.addOval(Rect(xf - rf, yf - rf, xf + rf, yf + rf)); hasPoint = true; return }
        while (sweep < 0) sweep += 2 * PI
        path.arcTo(Rect(xf - rf, yf - rf, xf + rf, yf + rf), (a0 * 180 / PI).toFloat(), (sweep * 180 / PI).toFloat(), !hasPoint)
        hasPoint = true
    }

    /** ellipse(x, y, rx, ry, rotation, 0, 2π). */
    fun ellipse(x: Number, y: Number, rx: Number, ry: Number, rot: Double) {
        val n = 40; val cr = cos(rot); val sr = sin(rot)
        for (i in 0..n) {
            val t = 2 * PI * i / n; val ex = rx.toDouble() * cos(t); val ey = ry.toDouble() * sin(t)
            val px = (x.toDouble() + ex * cr - ey * sr).toFloat(); val py = (y.toDouble() + ex * sr + ey * cr).toFloat()
            if (i == 0) { if (hasPoint) path.lineTo(px, py) else path.moveTo(px, py) } else path.lineTo(px, py)
        }
        path.close(); hasPoint = true
    }

    private fun paint(style: Any, stroke: Boolean): Paint = Paint().apply {
        isAntiAlias = true
        when (style) {
            is Color -> { color = style.copy(alpha = style.alpha * st.alpha) }
            is Grad -> { shader = style.shader(); alpha = st.alpha }
        }
        blendMode = st.blend
        if (stroke) { this.style = PaintingStyle.Stroke; strokeWidth = st.lineWidth; strokeCap = st.cap; st.dash?.let { pathEffect = PathEffect.dashPathEffect(it, 0f) } }
    }

    fun fill() = canvas.drawPath(path, paint(st.fill, false))
    fun stroke() = canvas.drawPath(path, paint(st.stroke, true))
    fun clip() = canvas.clipPath(path)
    fun fillRect(x: Number, y: Number, w: Number, h: Number) = canvas.drawRect(Rect(x.toFloat(), y.toFloat(), x.toFloat() + w.toFloat(), y.toFloat() + h.toFloat()), paint(st.fill, false))
    fun strokeRect(x: Number, y: Number, w: Number, h: Number) = canvas.drawRect(Rect(x.toFloat(), y.toFloat(), x.toFloat() + w.toFloat(), y.toFloat() + h.toFloat()), paint(st.stroke, true))
    fun drawImage(img: ImageBitmap, x: Number, y: Number) = canvas.drawImage(img, Offset(x.toFloat(), y.toFloat()), paint(Color.White, false))

    private fun style(f: CFont, color: Color, withShadow: Boolean) = TextStyle(
        fontFamily = f.family, fontWeight = f.weight, fontStyle = if (f.italic) FontStyle.Italic else FontStyle.Normal, fontSize = f.px.sp, color = color,
        shadow = if (withShadow && st.shadowBlur > 0f && st.shadowColor.alpha > 0f) Shadow(st.shadowColor, Offset(0f, st.shadowY), st.shadowBlur) else null,
    )

    fun measureText(text: String): Float { val f = st.font ?: return 0f; return measurer.measure(text, style(f, Color.Black, false), softWrap = false, maxLines = 1).size.width.toFloat() }

    fun fillText(text: String, x: Number, y: Number) {
        val f = st.font ?: return
        val c = (st.fill as? Color) ?: Color.White
        val r = measurer.measure(text, style(f, c.copy(alpha = c.alpha * st.alpha), true), softWrap = false, maxLines = 1)
        val w = r.size.width.toFloat()
        val dx = when (st.align) { "center" -> -w / 2; "right", "end" -> -w; else -> 0f }
        canvas.save(); canvas.translate(x.toFloat() + dx, y.toFloat() - r.firstBaseline)
        TextPainter.paint(canvas, r)
        canvas.restore()
    }
}
