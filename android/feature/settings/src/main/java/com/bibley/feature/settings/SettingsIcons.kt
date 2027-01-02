package com.bibley.feature.settings

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

/** bibley-settings.js IC: the same line icons (24x24, 1.7 stroke), circles and rects written as paths. */
internal object SIcons {
    private fun line(vararg d: String, filled: Boolean = false): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        d.forEach { path ->
            val nodes = PathParser().parsePathString(path).toNodes()
            if (filled) b.addPath(nodes, fill = SolidColor(Color.Black))
            else b.addPath(nodes, stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
        }
        return b.build()
    }

    private fun c(cx: Float, cy: Float, r: Float) = "M${cx - r} ${cy}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0"
    private fun e(cx: Float, cy: Float, rx: Float, ry: Float) = "M${cx - rx} ${cy}a$rx $ry 0 1 0 ${2 * rx} 0a$rx $ry 0 1 0 ${-2 * rx} 0"
    private fun r(x: Float, y: Float, w: Float, h: Float, rr: Float) =
        "M${x + rr} ${y}h${w - 2 * rr}a$rr $rr 0 0 1 $rr ${rr}v${h - 2 * rr}a$rr $rr 0 0 1 ${-rr} ${rr}h${-(w - 2 * rr)}a$rr $rr 0 0 1 ${-rr} ${-rr}v${-(h - 2 * rr)}a$rr $rr 0 0 1 $rr ${-rr}z"

    val Palette = line("M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5H17a3.5 3.5 0 0 0 3.5-3.5c0-4.3-3.8-7.7-8.5-7.7z", c(7.8f, 11f, 1f), c(10.5f, 7.3f, 1f), c(15f, 7.6f, 1f))
    val Book = line("M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z", "M12 6.5v14")
    val Modes = line(c(8f, 8f, 3.5f), c(16f, 16f, 3.5f), "M14 4.5h5.5V10M4.5 14V19.5H10")
    val Grid = line(r(4f, 4f, 7f, 7f, 1.5f), r(13f, 4f, 7f, 7f, 1.5f), r(4f, 13f, 7f, 7f, 1.5f), r(13f, 13f, 7f, 7f, 1.5f))
    val Phone = line(r(6.5f, 2.5f, 11f, 19f, 2.5f), "M10.5 18.5h3")
    val Moon = line("M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z")
    val Notes = line("M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z", "M6 3v18", "M10 8h6M10 12h6M10 16h4")
    val Audio = line("M4 9.5h3.5L12 5.5v13l-4.5-4H4z", "M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11")
    val Data = line(e(12f, 6f, 7.5f, 2.8f), "M4.5 6v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-6")
    val Lock = line(r(5f, 10.5f, 14f, 10f, 2f), "M8 10.5V7.5a4 4 0 0 1 8 0v3")
    val Info = line(c(12f, 12f, 8.5f), "M12 11v5.5M12 7.6v.1")
    val Flask = line("M9.5 3.5h5M10 3.5v6L4.8 18a1.8 1.8 0 0 0 1.6 2.5h11.2a1.8 1.8 0 0 0 1.6-2.5L14 9.5v-6", "M7.5 14.5h9")
    val Chevron = line("M9.5 6l6 6-6 6")
    val Back = line("M14.5 6l-6 6 6 6")
    val Close = line("M6 6l12 12M18 6L6 18")
    val Search = line(c(11f, 11f, 6.5f), "M20 20l-4.2-4.2")
    val Eye = line("M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z", c(12f, 12f, 2.8f))
    val Focus = line("M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", c(12f, 12f, 2.5f))
    val Bulb = line("M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z")
    val Study = line("M3 8.5L12 4l9 4.5-9 4.5z", "M7 10.5v5c1.5 1.5 3 2 5 2s3.5-.5 5-2v-5M21 8.5v5.5")
    val Sun = line(c(12f, 12f, 4f), "M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4")
    val Flame = line("M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z")
    val Chip = line(r(6.5f, 6.5f, 11f, 11f, 2f), "M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3")
    val Chat = line("M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8.5L6 20.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z", "M8 10h8M8 13.2h5")
    val Memory = line("M12 4.5a7.5 7.5 0 1 0 7.5 7.5", "M12 8v4.2l2.8 1.7", "M16.5 4.8l3 .3-.3 3")
    val Shield = line("M12 3.5l7 3v5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5v-5z")
    val Star = line("M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z")
    val Refresh = line("M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4")
    val User = line(c(12f, 8.5f, 3.8f), "M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6")
    val Wheel = line(e(12f, 19f, 8.5f, 2f), "M9 16.8c-1.6-1.4-2.5-3.3-2.5-5.3 0-1.7.9-3 2.2-3.8.5-.3.8-.8.8-1.4V4.5h5v1.8c0 .6.3 1.1.8 1.4 1.3.8 2.2 2.1 2.2 3.8 0 2-.9 3.9-2.5 5.3", "M9.5 4.5h5")
    val Map = line("M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z", "M9 4.5v13M15 6.5v13")
    val Discord = line("M8.6 6.9a13.5 13.5 0 0 1 6.8 0l.7-1.3a11.8 11.8 0 0 1 3.4 1.1c1.8 2.7 2.6 5.8 2.3 9.2a12.4 12.4 0 0 1-3.8 1.9l-1-1.5",
        "M8.6 6.9l-.7-1.3a11.8 11.8 0 0 0-3.4 1.1C2.7 9.4 1.9 12.5 2.2 15.9a12.4 12.4 0 0 0 3.8 1.9l1-1.5", "M6.6 15.3c3.4 1.6 7.4 1.6 10.8 0", "M9 11.4v1.2M15 11.4v1.2")
    val External = line("M14 4.5h5.5V10M19.5 4.5L11 13M17 14v5.5H4.5V7H10")
    val Bell = line("M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z", "M10 20.5a2 2 0 0 0 4 0")
    val Play = line("M7 4.5v15l12-7.5z", filled = true)
    val Scroll = line("M8.5 3.5h7a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 18V6a2.5 2.5 0 0 1 2.5-2.5z", "M10.5 9.5l3.5 2.5-3.5 2.5z")
    val Heart = line("M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z")
    val Bookmark = line("M6.5 3.5h11v17l-5.5-4-5.5 4z")
    val Compare = line(r(3.5f, 4.5f, 17f, 15f, 2f), "M12 4.5v15")
    val Print = line("M7 9V3.5h10V9", r(3.5f, 9f, 17f, 8f, 2f), "M7 14.5h10v6H7z")
    val Full = line("M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5")
    val Gear = line(c(12f, 12f, 3f), "M12 2.5v2.2M12 19.3v2.2M4.7 4.7l1.6 1.6M17.7 17.7l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.7 19.3l1.6-1.6M17.7 6.3l1.6-1.6")
    val Check = line("M5 12.5l4.5 4.5L19 7.5")
    val Calendar = line(r(3.5f, 5f, 17f, 15.5f, 2f), "M3.5 10h17M8 3v4M16 3v4")

    // round 2 (same IC paths)
    val Sunset = line("M3 18.5h18M6.5 18.5a5.5 5.5 0 0 1 11 0M12 4.5v3M4.9 9.9l1.8 1.8M19.1 9.9l-1.8 1.8")
    val Child = line(c(12f, 6f, 2.5f), "M8 21v-6.5L6 11l3-1.5h6l3 1.5-2 3.5V21M12 14.5V21")
    val Pray = line("M12 3.5c-1 2-1.5 4-1.5 6.5L7 15.5 8.5 20h4l2.5-4.5V10c0-2.5-1-4.5-3-6.5z", "M12 3.5c1 2 1.5 4 1.5 6.5")
    val CloudOff = line("M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 4 4 0 0 1-.5 7.5z", "M4 4l16 16")
    val Access = line(c(12f, 4.8f, 1.8f), "M5 8.5l7 1.5 7-1.5M12 10v4.5M12 14.5L9 21M12 14.5l3 6.5")
    val Up = line("M6.5 14.5L12 9l5.5 5.5")
    val Down = line("M6.5 9.5L12 15l5.5-5.5")
    val Trash = line("M5 7h14M10 7V5h4v2M7 7l.8 12h8.4L17 7")
    val Plus = line("M12 5v14M5 12h14")
    val Call = line("M6.6 4.5h2.6l1.3 3.6-1.8 1.2a10 10 0 0 0 5.9 5.9l1.2-1.8 3.6 1.3v2.6a1.8 1.8 0 0 1-1.9 1.8C10.8 18.6 5.4 13.2 4.8 6.4a1.8 1.8 0 0 1 1.8-1.9z")
    val Sync = line("M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 4 4 0 0 1-.5 7.5z", "M10 13.5l2-2 2 2M12 11.5v5")
    val Image = line(r(3f, 3f, 18f, 18f, 3f), c(8.5f, 8.5f, 1.6f), "M21 15l-5-5L5 21")
}
