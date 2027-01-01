package com.bibley.feature.reader

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

/** The line icons of the 3-dot menu: the same paths as the Settings icons (the reader cannot depend on that module). */
internal object MenuIcons {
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

    val Scroll = line("M8.5 3.5h7a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 18V6a2.5 2.5 0 0 1 2.5-2.5z", "M10.5 9.5l3.5 2.5-3.5 2.5z")
    val Heart = line("M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z")
    val Bookmark = line("M6.5 3.5h11v17l-5.5-4-5.5 4z")
    val Compare = line(r(3.5f, 4.5f, 17f, 15f, 2f), "M12 4.5v15")
    val Print = line("M7 9V3.5h10V9", r(3.5f, 9f, 17f, 8f, 2f), "M7 14.5h10v6H7z")
    val Full = line("M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5")
    val Focus = line("M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", c(12f, 12f, 2.5f))
    val Audio = line("M4 9.5h3.5L12 5.5v13l-4.5-4H4z", "M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11")
    val Book = line("M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z", "M12 6.5v14")
    val Study = line("M3 8.5L12 4l9 4.5-9 4.5z", "M7 10.5v5c1.5 1.5 3 2 5 2s3.5-.5 5-2v-5M21 8.5v5.5")
    val Search = line(c(11f, 11f, 6.5f), "M20 20l-4.2-4.2")
    val User = line(c(12f, 8.5f, 3.8f), "M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6")
    val Palette = line("M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5H17a3.5 3.5 0 0 0 3.5-3.5c0-4.3-3.8-7.7-8.5-7.7z", c(7.8f, 11f, 1f), c(10.5f, 7.3f, 1f), c(15f, 7.6f, 1f))
    val Map = line("M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z", "M9 4.5v13M15 6.5v13")
    val Calendar = line(r(3.5f, 5f, 17f, 15.5f, 2f), "M3.5 10h17M8 3v4M16 3v4")
    val Sun = line(c(12f, 12f, 4f), "M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4")
    val Flame = line("M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z")
    val Check = line("M5 12.5l4.5 4.5L19 7.5")
    val Wheel = line(e(12f, 19f, 8.5f, 2f), "M9 16.8c-1.6-1.4-2.5-3.3-2.5-5.3 0-1.7.9-3 2.2-3.8.5-.3.8-.8.8-1.4V4.5h5v1.8c0 .6.3 1.1.8 1.4 1.3.8 2.2 2.1 2.2 3.8 0 2-.9 3.9-2.5 5.3", "M9.5 4.5h5")
    val Phone = line(r(6.5f, 2.5f, 11f, 19f, 2.5f), "M10.5 18.5h3")
    val Gear = line(c(12f, 12f, 3f), "M12 2.5v2.2M12 19.3v2.2M4.7 4.7l1.6 1.6M17.7 17.7l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.7 19.3l1.6-1.6M17.7 6.3l1.6-1.6")
    val Bulb = line("M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z")
    val Notes = line("M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z", "M6 3v18", "M10 8h6M10 12h6M10 16h4")
    val Chip = line(r(6.5f, 6.5f, 11f, 11f, 2f), "M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3")
    val Comm = line("M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6zM15 8h2.5M15 11h2.5")
    val Fathers = line("M4 20.5h16M5.5 20.5V10M9.8 20.5V10M14.2 20.5V10M18.5 20.5V10M3.5 10h17L12 4z")
    val Prophecy = line("M6 4h11a2 2 0 0 1 2 2v12", "M6 4a2 2 0 0 0-2 2v1h4V6a2 2 0 0 0-2-2z", "M8 7v11a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-1H12v1a2 2 0 0 1-2 2", "M13 8.2l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z")
    val Dictionary = line("M5 4.5h10.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z", "M5 16.5a3 3 0 0 1 3-3h10.5M9 8h6")
    val Languages = line("M4 5.5h9M8.5 3.5v2M6 5.5c.5 3 2.5 5.5 5 6.5M11 5.5c-.5 3.5-3 6.5-6.5 8", "M12.5 20.5l4-9 4 9M14 17.5h5")
    val Pencil = line("M4 19.5l4-1 10.5-10.5a2.1 2.1 0 0 0-3-3L5 15.5z", "M13.5 6.5l3 3M4 21h16")
    val Memory = line("M12 5a3 3 0 0 0-5.6-1.5A3 3 0 0 0 4 8a3 3 0 0 0 0 5 3 3 0 0 0 3 4.5A3 3 0 0 0 12 19z", "M12 5a3 3 0 0 1 5.6-1.5A3 3 0 0 1 20 8a3 3 0 0 1 0 5 3 3 0 0 1-3 4.5A3 3 0 0 1 12 19z", "M12 5v14")
    val Tick = line("M5 12.5l4.2 4.2L19 7")
    val Family = line(c(12f, 4.8f, 2f), c(6f, 12f, 2f), c(18f, 12f, 2f), c(6f, 19.2f, 2f), c(18f, 19.2f, 2f), "M12 6.8v2.4M6 10V9.2h12V10M6 14v3.2M18 14v3.2")
    val Pin = line("M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z", c(12f, 10f, 2.3f))
    val Timeline = line("M12 3.5v17", "M14 7h5.5M4.5 13H10", c(12f, 7f, 1.8f), c(12f, 13f, 1.8f), c(12f, 19f, 1.4f))
    val Recap = line("M4 20h16", r(5.5f, 11f, 3f, 6f, 1f), r(10.5f, 6.5f, 3f, 10.5f, 1f), r(15.5f, 13f, 3f, 4f, 1f))
    val Pie = line(c(12f, 12f, 8.5f), "M12 3.5a8.5 8.5 0 0 1 8.5 8.5H12z")
    val Agenda = line(r(3.5f, 5f, 17f, 15.5f, 2f), "M3.5 9.5h17M8 3v4M16 3v4", "M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h2M11 16.5h2")
    val Stopwatch = line(c(12f, 13f, 7.5f), "M12 9v4l2.5 1.5M10 2.5h4M12 2.5v3")
    val Friends = line(c(9f, 9f, 3.2f), "M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6", c(16.5f, 8f, 2.6f), "M16 13c2.4 0 4 1.3 4.5 3.8")
    val Wallpaper = line(r(6.5f, 2.5f, 11f, 19f, 2.5f), "M10.5 18.5h3", "M9 8.5h6M9 11.5h6")
    val SettingsGear = line(c(12f, 12f, 3f), "M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2", c(12f, 12f, 6.3f))
}
