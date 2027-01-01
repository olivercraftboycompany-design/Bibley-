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

    // round 2 (same paths as bibley-fellowship.js I.* and X.*)
    private fun rect(x: Float, y: Float, w: Float, h: Float, r: Float) = "M${x + r} ${y}h${w - 2 * r}a$r $r 0 0 1 $r ${r}v${h - 2 * r}a$r $r 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a$r $r 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a$r $r 0 0 1 $r ${-r}z"
    private fun dot(cx: Float, cy: Float, r: Float) = circle(cx, cy, r)
    val More = icon(dot(5.5f, 12f, 1.4f), dot(12f, 12f, 1.4f), dot(18.5f, 12f, 1.4f), filled = true)
    val X = icon("M6 6l12 12M18 6L6 18")
    val Chev = icon("M9 6l6 6-6 6")
    val Share = icon("M12 4v11M7.5 8.5L12 4l4.5 4.5M5 13v7h14v-7")
    val Link = icon("M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2", "M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2")
    val Shield = icon("M12 3.5l7 3v5.5c0 4.3-3 7.6-7 8.5-4-.9-7-4.2-7-8.5V6.5z")
    val User = icon(circle(12f, 8.5f, 4f), "M4.5 20.5c.6-4 3.6-6.3 7.5-6.3s6.9 2.3 7.5 6.3")
    val Mic = icon(rect(9f, 3.5f, 6f, 11f, 3f), "M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7")
    val MicOff = icon(rect(9f, 3.5f, 6f, 11f, 3f), "M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7", "M4 3.5l16 17")
    val Deaf = icon("M4 15v-2.5a8 8 0 0 1 16 0V15", rect(3.5f, 14f, 4f, 6.5f, 1.6f), rect(16.5f, 14f, 4f, 6.5f, 1.6f))
    val DeafOff = icon("M4 15v-2.5a8 8 0 0 1 16 0V15", rect(3.5f, 14f, 4f, 6.5f, 1.6f), rect(16.5f, 14f, 4f, 6.5f, 1.6f), "M3.5 3.5l17 17")
    val Cam = icon(rect(3f, 6.5f, 12.5f, 11f, 2f), "M15.5 10.5l5-3v9l-5-3z")
    val CamOff = icon(rect(3f, 6.5f, 12.5f, 11f, 2f), "M15.5 10.5l5-3v9l-5-3z", "M3 3l18 18")
    val Speaker = icon("M4 9.5h3.5L12 5.5v13l-4.5-4H4z", "M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11")
    val Clean = icon("M3 12h1.5M6.5 9v6M9.5 6.5v11M12.5 10v4", "M18 3.5l1 2.6 2.5 1-2.5 1-1 2.6-1-2.6-2.5-1 2.5-1zM17 14.5l.7 1.7 1.8.8-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.8z")
    val Minimize = icon("M4 8h16M8 4v4M16 4v4", rect(4f, 11f, 16f, 9f, 2f))
    val Hang = icon("M2.6 14.2c5.2-5.1 13.6-5.1 18.8 0 .5.5.5 1.2.1 1.7l-1.8 2a1.2 1.2 0 0 1-1.5.2l-2.6-1.4a1.2 1.2 0 0 1-.6-1.2l.3-2a11 11 0 0 0-6.6 0l.3 2a1.2 1.2 0 0 1-.6 1.2l-2.6 1.4a1.2 1.2 0 0 1-1.5-.2l-1.8-2c-.4-.5-.4-1.2.1-1.7z", filled = true)
    val PhoneF = icon("M6.6 3.5c.5-.3 1.2-.2 1.6.3l2.1 2.7c.4.5.4 1.2 0 1.7L9 9.7a.9.9 0 0 0-.1 1 12.6 12.6 0 0 0 4.4 4.4.9.9 0 0 0 1-.1l1.5-1.3c.5-.4 1.2-.4 1.7 0l2.7 2.1c.5.4.6 1.1.3 1.6l-1.2 2c-.6 1-1.8 1.5-3 1.2C9.7 19.3 4.7 14.3 3.4 8.6c-.3-1.2.2-2.4 1.2-3z", filled = true)
    val MoreF = icon(dot(5.5f, 12f, 2f), dot(12f, 12f, 2f), dot(18.5f, 12f, 2f), filled = true)
    val NoteC = icon("M6 3.5h10.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6z", "M6 3.5v17M9.5 8h5.5M9.5 11.5h5.5M9.5 15h3.5")
    val React = icon(circle(12f, 12f, 8.5f), "M8.5 14.2a4.4 4.4 0 0 0 7 0", "M9.2 9.6v.01M14.8 9.6v.01")
    val PlusE = icon("M19.6 10.2A8.5 8.5 0 1 1 13.8 3.7", "M8.5 14.2a4.4 4.4 0 0 0 7 0", "M9.2 9.6v.01M14.8 9.6v.01M18.5 2.5v5M16 5h5")
    val Edit = icon("M4.5 19.5l1-4L15.8 5.2a2 2 0 0 1 2.9 0l.1.1a2 2 0 0 1 0 2.9L8.5 18.5z", "M13.8 7.2l3 3")
    val TrashX = icon("M4.5 7h15M10 4h4M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5")
    val Copy = icon(rect(8.5f, 8.5f, 11f, 11f, 2f), "M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5")
    val Flag = icon("M5.5 21V4.5M5.5 4.5h11l-2 4 2 4h-11")
    val At = icon(circle(12f, 12f, 3.6f), "M15.6 12v1.4a2.6 2.6 0 0 0 5.2 0V12a8.8 8.8 0 1 0-3.4 6.9")
    val Kick = icon(circle(9f, 8f, 4f), "M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M15.5 11h6")
    val Ban = icon(circle(12f, 12f, 8.5f), "M6 6l12 12")
    val Up = icon("M6 15l6-6 6 6")
    val Down = icon("M6 9l6 6 6-6")
    val Star = icon("M12 3.5l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.9l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z")
    val Check = icon("M5 12.5l4.5 4.5L19 7.5")
    val Discord = icon("M8.6 6.9a13.5 13.5 0 0 1 6.8 0l.7-1.3a11.8 11.8 0 0 1 3.4 1.1c1.8 2.7 2.6 5.8 2.3 9.2a12.4 12.4 0 0 1-3.8 1.9l-1-1.5",
        "M8.6 6.9l-.7-1.3a11.8 11.8 0 0 0-3.4 1.1C2.7 9.4 1.9 12.5 2.2 15.9a12.4 12.4 0 0 0 3.8 1.9l1-1.5", "M6.6 15.3c3.4 1.6 7.4 1.6 10.8 0", "M9 11.4v1.2M15 11.4v1.2")
    val Ext = icon("M14 4.5h5.5V10M19.5 4.5L11 13M17 14v5.5H4.5V7H10")
}
