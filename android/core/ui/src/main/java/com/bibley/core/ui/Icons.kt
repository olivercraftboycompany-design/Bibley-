package com.bibley.core.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

/**
 * The web's line icons (24x24 viewBox, 1.7 stroke, round caps), from the same SVG path data, so native screens
 * look like the site. Circles/rects of the originals are written as paths.
 */
object BibleyIcons {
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

    val Today = line(circle(12f, 12f, 4f), "M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4")
    val Scroll = line("M8.5 3.5h7a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 18V6a2.5 2.5 0 0 1 2.5-2.5z", "M10.5 9.5l3.5 2.5-3.5 2.5z")
    val Bookmark = line("M6.5 3.5h11v17l-5.5-4-5.5 4z")
    val Fellowship = line("M9 3.2h3.6a7 7 0 0 1 7 7V12a7 7 0 0 1-7 7H9a7 7 0 0 1-7-7v-1.8a7 7 0 0 1 7-7z M13.7 16.9a4.1 4.1 0 1 1 8.2 0a4.1 4.1 0 1 1-8.2 0z", filled = true)
    val Flame = line("M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z")
    val Notes = line("M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z", "M6 3v18", "M10 8h6M10 12h6M10 16h4")
    val More = line(circle(12f, 5.5f, 1.1f), circle(12f, 12f, 1.1f), circle(12f, 18.5f, 1.1f))
    val Writings = line("M15 4.5l4.5 4.5L9 19.5H4.5V15z", "M12.5 7l4.5 4.5", "M13 19.5h6.5")
    val Progress = line("M4 20.5h16", "M5.5 12h3v6h-3z", "M10.5 7h3v11h-3z", "M15.5 3.5h3V18h-3z")
    val Calendar = line("M3.5 5h17v15.5h-17z", "M3.5 9.5h17M8 3v4M16 3v4")
    val Settings = line(circle(12f, 12f, 3f), "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z")
    val Book = line("M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z", "M12 6.5v14")
    val Search = line(circle(11f, 11f, 6.5f), "M20 20l-4.2-4.2")
    val Back = line("M14.5 6l-6 6 6 6")
    val Close = line("M6 6l12 12M18 6L6 18")
    val Chevron = line("M9.5 6l6 6-6 6")
    val Sparkle = line("M12 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z")
    val Compare = line("M5.5 4.5h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2z", "M12 4.5v15")
}
