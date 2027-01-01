package com.bibley.feature.reference.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

/** The reference tools' line icons, same path data as the web (bibley-tools-hub.js IC, bibley-fathers.js, lostbooks.js). */
object RefIcons {
    private fun line(vararg d: String, filled: Boolean = false): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        d.forEach { path ->
            val nodes = PathParser().parsePathString(path).toNodes()
            if (filled) b.addPath(nodes, fill = SolidColor(Color.Black))
            else b.addPath(nodes, stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
        }
        return b.build()
    }
    private fun circle(cx: Float, cy: Float, r: Float) = "M${cx - r} ${cy}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0"

    val Dict = line("M5 4.5h10.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z", "M5 16.5a3 3 0 0 1 3-3h10.5M9 8h6")
    val Lang = line("M4 5.5h9M8.5 3.5v2M6 5.5c.5 3 2.5 5.5 5 6.5M11 5.5c-.5 3.5-3 6.5-6.5 8", "M12.5 20.5l4-9 4 9M14 17.5h5")
    val Tree = line(circle(12f, 4.8f, 2f), circle(6f, 12f, 2f), circle(18f, 12f, 2f), circle(6f, 19.2f, 2f), circle(18f, 19.2f, 2f), "M12 6.8v2.4M6 10V9.2h12V10M6 14v3.2M18 14v3.2")
    val Columns = line("M4 20.5h16M5.5 20.5V10M9.8 20.5V10M14.2 20.5V10M18.5 20.5V10M3.5 10h17L12 4z")
    val Scrolls = line("M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zm0 0v15")
    val Lamp = line("M9 18h6M10 21h4", "M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z")
    val Map = line("M9 4.5l-5 2v13l5-2 6 2 5-2v-13l-5 2z", "M9 4.5v13M15 6.5v13")
    val Plus = line("M12 5v14M5 12h14")
    val Minus = line("M5 12h14")
    val Share = line("M12 15V3.5M8 7.5l4-4 4 4", "M5 12v7.5h14V12")
    val Save = line("M6 3h12v18l-6-4-6 4z")
    val Saved = line("M6 3h12v18l-6-4-6 4z", filled = true)
    val Sparkle = line("M12 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z")
    // Bible maps (bibley-maps.js IC)
    val Pin = line("M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z", circle(12f, 10f, 2.3f))
    val Fit = line("M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5")
    val Info = line(circle(12f, 12f, 8.5f), "M12 11v5.5M12 7.8v.4")
    val MapBook = line("M5 4.5h9.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z", "M5 17a3 3 0 0 1 3-3h9.5")
}

/** The icons the maps screen uses. */
internal object MapIcons {
    val Map get() = RefIcons.Map
    val Plus get() = RefIcons.Plus
    val Minus get() = RefIcons.Minus
    val Pin get() = RefIcons.Pin
    val Fit get() = RefIcons.Fit
    val Info get() = RefIcons.Info
    val Book get() = RefIcons.MapBook
}
