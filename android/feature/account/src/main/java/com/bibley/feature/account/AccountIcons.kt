package com.bibley.feature.account

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

/** The web's line icons used on the Account and Friends pages (bibley-settings.js IC, bibley-friends.js I). */
internal object AIcons {
    private fun line(vararg d: String): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        d.forEach { b.addPath(PathParser().parsePathString(it).toNodes(), stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f,
            strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round) }
        return b.build()
    }
    private fun circle(cx: Float, cy: Float, r: Float) = "M${cx - r} ${cy}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0"
    private fun rect(x: Float, y: Float, w: Float, h: Float, r: Float) =
        "M${x + r} ${y}h${w - 2 * r}a$r $r 0 0 1 $r ${r}v${h - 2 * r}a$r $r 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a$r $r 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a$r $r 0 0 1 $r ${-r}z"

    val Back = line("M14.5 6l-6 6 6 6")
    val Chevron = line("M9.5 6l6 6-6 6")
    val User = line(circle(12f, 8.5f, 3.8f), "M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6")
    val Sync = line("M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 4 4 0 0 1-.5 7.5z", "M10 13.5l2-2 2 2M12 11.5v5")
    val Lock = line(rect(5f, 10.5f, 14f, 10f, 2f), "M8 10.5V7.5a4 4 0 0 1 8 0v3")
    val Trash = line("M5 7h14M10 7V5h4v2M7 7l.8 12h8.4L17 7")
    val Data = line("M4.5 6a7.5 2.8 0 1 0 15 0a7.5 2.8 0 1 0 -15 0z",
        "M4.5 6v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-6")
    val Refresh = line("M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4")
    val Chip = line(rect(6.5f, 6.5f, 11f, 11f, 2f), "M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3")
    val Shield = line("M12 3.5l7 3v5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5v-5z")
    val Users = line(circle(9f, 9f, 3.2f), "M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6", circle(16.5f, 8f, 2.6f), "M16 13c2.4 0 4 1.3 4.5 3.8")
    val Heart = line("M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z")
    val Send = line("M4 12l16-8-6 16-2.5-6.5z", "M11.5 13.5L20 4")
    val X = line("M6 6l12 12M18 6L6 18")
    val Group = line(rect(3.5f, 5f, 17f, 14f, 2.5f), "M3.5 9.5h17M8 3v4M16 3v4", "M8 13.5h3M8 16h6")
}
