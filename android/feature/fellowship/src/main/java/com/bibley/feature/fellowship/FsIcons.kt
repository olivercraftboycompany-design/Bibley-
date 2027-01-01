package com.bibley.feature.fellowship

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

/** Fellowship's icons, from the same SVG path data as bibley-fellowship.js (24 viewBox, 1.7 stroke, round caps). */
internal object FsIcons {
    private fun icon(vararg d: String, filled: Boolean = false, evenOdd: Boolean = false): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        d.forEach { p ->
            val nodes = PathParser().parsePathString(p).toNodes()
            if (filled) b.addPath(nodes, fill = SolidColor(Color.Black), pathFillType = if (evenOdd) PathFillType.EvenOdd else PathFillType.NonZero)
            else b.addPath(nodes, stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
        }
        return b.build()
    }
    private fun circle(cx: Float, cy: Float, r: Float) = "M${cx - r} ${cy}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0"

    private const val BUBBLE = "M9 3.2h3.6a7 7 0 0 1 7 7V12a7 7 0 0 1-7 7H9a7 7 0 0 1-7-7v-1.8a7 7 0 0 1 7-7z M13.7 16.9a4.1 4.1 0 1 1 8.2 0a4.1 4.1 0 1 1-8.2 0z"
    private const val PLUS_HOLE = "M9.85 10.15 7.2 10.15 7.2 12.05 9.85 12.05 9.85 14.7 11.75 14.7 11.75 12.05 14.4 12.05 14.4 10.15 11.75 10.15 11.75 7.5 9.85 7.5z"

    val Bubble = icon(BUBBLE, filled = true)
    val BubblePlus = icon("$BUBBLE $PLUS_HOLE", filled = true) // the plus is wound the other way: a hole under nonzero, like the web
    val Friends = icon(circle(9f, 8.5f, 3.5f), "M3 20c.5-3.3 2.8-5.2 6-5.2s5.5 1.9 6 5.2", "M15.5 5.2a3.4 3.4 0 0 1 0 6.6M17.5 14.9c1.9.6 3.2 2.3 3.5 5.1")
    val Note = icon("M5 3.5h10l4 4v13H5z", "M15 3.5v4h4M8 11h8M8 14.5h8M8 18h5")
    val Plus = icon("M12 5v14M5 12h14")
    val Compass = icon(circle(12f, 12f, 8.5f), "M15.5 8.5l-2 5-5 2 2-5z")
    val Book = icon("M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z", "M12 6.5v14")
    val Search = icon(circle(11f, 11f, 6.5f), "M16 16l4.5 4.5")
    val AddUser = icon(circle(9f, 8f, 4f), "M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M18 8v6M15 11h6")
    val Gear = icon(circle(12f, 12f, 3f), "M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z")
    val Hash = icon("M9.5 4l-2 16M16.5 4l-2 16M4.5 9h16M3.5 15h16")
    val Lock = icon("M5 10.5h14v10H5z", "M8 10.5V7.5a4 4 0 0 1 8 0v3")
    val Globe = icon(circle(12f, 12f, 8.5f), "M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5z")
    val Call = icon("M5 4h4l1.5 4.5-2.3 1.4a11 11 0 0 0 5.9 5.9l1.4-2.3L20 15v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z")
    val Users = icon(circle(7.5f, 8f, 3.5f), "M2.5 20c.4-3.2 2.6-5 5-5s4.6 1.8 5 5M15 6h6M15 10h6M15 14h5")
    val Send = icon("M3.4 3.9a.8.8 0 0 1 1-.9l16.4 8.2a.9.9 0 0 1 0 1.6L4.4 21a.8.8 0 0 1-1-.9l1.5-6.6 8.3-1.5-8.3-1.5z", filled = true)
    val Back = icon("M15 6l-6 6 6 6")
    val ChevDown = icon("M6 9l6 6 6-6")
    val Reply = icon("M9.5 8L4.5 12.5l5 4.5", "M5 12.5h9a5.5 5.5 0 0 1 5.5 5.5v1")
    val Trash = icon("M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13")
}
