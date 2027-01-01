package com.bibley.feature.scroll.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

/** The web's line icons from bibley-scroll.js (24 x 24, 1.7 stroke). */
internal object ScrollIcons {
    private const val HEART_PATH = "M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"
    private const val BOOKMARK_PATH = "M6.5 3.5h11v17l-5.5-4-5.5 4z"

    private fun icon(vararg paths: String, filled: Boolean = false): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        paths.forEach {
            b.addPath(
                PathParser().parsePathString(it).toNodes(), fill = if (filled) SolidColor(Color.Black) else null,
                stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round,
            )
        }
        return b.build()
    }

    val Back = icon("M14.5 6l-6 6 6 6")
    val Explain = icon("M9.5 18h5M10.5 21h3", "M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z")
    val Heart = icon(HEART_PATH)
    val HeartFilled = icon(HEART_PATH, filled = true)
    val Bookmark = icon(BOOKMARK_PATH)
    val BookmarkFilled = icon(BOOKMARK_PATH, filled = true)
    val Share = icon("M12 15V3.8M8 7.5l4-4 4 4", "M5.5 12.5v6a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-6")
    val Copy = icon(
        "M10.5 8.5h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z",
        "M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3",
    )
    val Remove = icon("M6 6l12 12M18 6L6 18")
}
