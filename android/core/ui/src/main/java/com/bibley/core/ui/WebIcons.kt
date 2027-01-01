package com.bibley.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp

/** The website's own icons, path for path, so the app draws the same shapes. */
object WebIcons {
    private fun icon(name: String, vararg paths: String, width: Float = 1.7f, filled: Boolean = false): ImageVector =
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).apply {
            paths.forEach {
                addPath(
                    addPathNodes(it), fill = if (filled) SolidColor(Color.Black) else null,
                    stroke = if (filled) null else SolidColor(Color.Black), strokeLineWidth = width,
                    strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round,
                )
            }
        }.build()

    private fun dot(x: Float, y: Float, r: Float) = "M${x - r} ${y}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0z"

    val Books by lazy { icon("books", "M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z", "M12 6.5v14") }
    val Back by lazy { icon("back", "M19 12H5", "M11 6l-6 6 6 6") }
    val Study by lazy { icon("study", "M12 3.5l1.9 4.6 4.6 1.9-4.6 1.9L12 16.5l-1.9-4.6L5.5 10l4.6-1.9z", "M18.5 15.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z") }
    val ChevronDown by lazy { icon("chevronDown", "M6 9l6 6 6-6", width = 2.4f) }
    val SectionChevron by lazy { icon("sectionChevron", "M6 9l6 6 6-6", width = 1.8f) }
    val Search by lazy { icon("search", dot(11f, 11f, 6.5f), "M20 20l-4.2-4.2") }
    val Menu by lazy { icon("menu", dot(12f, 5.5f, 1.1f), dot(12f, 12f, 1.1f), dot(12f, 18.5f, 1.1f)) }
    val Listen by lazy { icon("listen", "M4 9.5h3.5L12 5.5v13l-4.5-4H4z", "M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11", width = 1.8f) }
    val Previous by lazy { icon("previous", "M14.5 6l-6 6 6 6") }
    val Next by lazy { icon("next", "M9.5 6l6 6-6 6") }
    val Today by lazy { icon("today", dot(12f, 12f, 4f), "M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4") }
    val Scroll by lazy { icon("scroll", "M8.5 3.5h7a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5h-7a2.5 2.5 0 0 1-2.5-2.5v-12a2.5 2.5 0 0 1 2.5-2.5z", "M10.5 9.5l3.5 2.5-3.5 2.5z") }
    val MyBible by lazy { icon("myBible", "M6.5 3.5h11v17l-5.5-4-5.5 4z") }
    val Fellowship by lazy { icon("fellowship", "M9 3.2h3.6a7 7 0 0 1 7 7V12a7 7 0 0 1-7 7H9a7 7 0 0 1-7-7v-1.8a7 7 0 0 1 7-7z M13.7 16.9a4.1 4.1 0 1 1 8.2 0a4.1 4.1 0 1 1-8.2 0z", filled = true) }
    val Plans by lazy { icon("plans", "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z") }
    val Notes by lazy { icon("notes", "M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z", "M6 3v18", "M10 8h6M10 12h6M10 16h4") }
    val More by lazy { icon("more", dot(5.5f, 12f, 1.2f), dot(12f, 12f, 1.2f), dot(18.5f, 12f, 1.2f)) }
}

/** The website's speaker button beside the chapter title (.bd-listen): a small outlined pill with the icon only. */
@Composable
fun ListenPill(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    Box(modifier.size(width = 38.dp, height = 34.dp).clip(CircleShape).background(c.pill).border(1.dp, c.pillLine, CircleShape).clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center) {
        Icon(WebIcons.Listen, contentDescription = "Listen to this chapter", tint = c.goldSoft, modifier = Modifier.size(12.dp))
    }
}
