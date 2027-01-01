package com.bibley.feature.reader

import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIconButton
import com.bibley.core.ui.BibleyIcons

/** One button of the verse panel. */
class VerseTile(val label: String, val icon: ImageVector, val on: Boolean = false, val go: () -> Unit)

/** The web's highlight names; Settings can rename them (bibley_hl_labels_v1). */
internal val DefaultColorNames = mapOf("yellow" to "Favorite", "green" to "Promise", "blue" to "Teaching", "pink" to "Prayer", "purple" to "Prophecy")

/**
 * The tapped verse's panel, where the website has it (.fx-selbar): docked over the foot of the page, the text still
 * readable and tappable above it. Reference and close, the highlight dots with their names and the clear dot, then the
 * buttons in the website's order, four to a row on a narrow phone and five on a wider one.
 */
@Composable
fun VersePanel(
    ref: String, version: String, color: String?, names: Map<String, String>, onColor: (String?) -> Unit,
    tiles: List<VerseTile>, onDismiss: () -> Unit, modifier: Modifier = Modifier,
) {
    val c = Bibley.colors
    Surface(
        // Taps on the panel's blank parts stay on the panel.
        modifier.fillMaxWidth().testTag("versePanel").pointerInput(Unit) {},
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), color = c.float, border = BorderStroke(1.dp, c.border), shadowElevation = 12.dp,
    ) {
        Column(Modifier.padding(start = 12.dp, end = 12.dp, top = 10.dp, bottom = 12.dp)) {
            Row(Modifier.padding(start = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(ref, style = MaterialTheme.typography.titleMedium.copy(fontSize = 18.sp, fontWeight = FontWeight.Bold))
                    Text(version, style = MaterialTheme.typography.bodySmall)
                }
                BibleyIconButton(BibleyIcons.Close, "Close", onDismiss)
            }
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                HighlightNames.forEach { n ->
                    val name = n.replaceFirstChar { it.uppercase() }
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(Modifier.size(36.dp).clip(CircleShape).background(highlightColor(n, c.copy(isDark = false)).copy(alpha = if (c.isDark) 0.85f else 1f))
                            .border(if (n == color) 2.dp else 1.dp, if (n == color) c.action else c.border, CircleShape)
                            .clickable { onColor(if (n == color) null else n) }
                            .semantics { contentDescription = "$name highlight" })
                        Text(names[n] ?: name, style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(top = 4.dp))
                    }
                }
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(36.dp).clip(CircleShape).border(1.dp, c.inkSoft.copy(alpha = 0.4f), CircleShape)
                        .clickable(role = Role.Button) { onColor(null) }.semantics { contentDescription = "Remove highlight" },
                        contentAlignment = Alignment.Center) { Text("\u2298", color = c.inkSoft, fontSize = 17.sp) }
                }
            }
            Spacer(Modifier.height(10.dp))
            val perRow = if (LocalConfiguration.current.screenWidthDp < 400) 4 else 5
            tiles.chunked(perRow).forEach { row ->
                Row(Modifier.fillMaxWidth().padding(bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    row.forEach { t -> Tile(t, Modifier.weight(1f)) }
                    repeat(perRow - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@Composable
private fun Tile(t: VerseTile, modifier: Modifier) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(18.dp)
    Column(
        modifier.height(52.dp).clip(shape).background(if (t.on) c.action else c.float).border(1.dp, c.pillLine, shape)
            .clickable(role = Role.Button, onClick = t.go),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Icon(t.icon, contentDescription = null, tint = if (t.on) c.onAction else c.gold, modifier = Modifier.size(19.dp))
        Text(t.label, fontFamily = BibleyFonts.Sans, fontSize = 10.5.sp, lineHeight = 13.sp, color = if (t.on) c.onAction else c.ink, maxLines = 1,
            textAlign = TextAlign.Center, modifier = Modifier.padding(top = 3.dp))
    }
}

/** The website's line icons for these buttons (24 x 24, 1.7 stroke). */
internal object VerseIcons {
    private fun line(vararg paths: String): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        paths.forEach {
            b.addPath(PathParser().parsePathString(it).toNodes(), stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
        }
        return b.build()
    }

    val bookmark = line("M6.5 3.5h11v17l-5.5-4-5.5 4z")
    val copy = line("M8.5 8.5h11.5v11.5h-11.5z", "M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5")
    val share = line("M12 15V3.5M8 7.5l4-4 4 4", "M6 11H5v9.5h14V11h-1")
    val image = line("M4 5h16v14H4z", "M4 16l5-5 5 5 2-2 4 4", "M14.5 9.5h1.5")
    val memorize = line("M12 5a3 3 0 0 0-5.6-1.5A3 3 0 0 0 4 8a3 3 0 0 0 0 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1z", "M12 5a3 3 0 0 1 5.6-1.5A3 3 0 0 1 20 8a3 3 0 0 1 0 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1")
    val explain = line("M9.5 18h5M10.5 21h3", "M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3z")
    val study = line("M11 4l1.7 5.3L18 11l-5.3 1.7L11 18l-1.7-5.3L4 11l5.3-1.7z", "M18.5 16v5M16 18.5h5")
    val notebook = line("M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z", "M6 3v18", "M10 8h6M10 12h6M10 16h4")
    val friends = line("M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z", "M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5", "M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c2 .8 3.2 2.6 3.5 5.2")
    val fellowship = line("M4 5h11v8H8l-4 3z", "M15 9h5v10l-4-3H10v-3")
    val xref = line("M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.6 1.6", "M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.6-1.6")
    val fathers = line("M3 9l9-5 9 5z", "M5 10v8M9.5 10v8M14.5 10v8M19 10v8", "M3 20h18")
    val commentary = line("M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z", "M12 6.5v14")
    val words = line("M4 18l4.5-12L13 18M5.6 14h5.8", "M15.5 11.2c.6-.8 1.5-1.2 2.5-1.2 1.6 0 2.5.9 2.5 2.5V18")
    val places = line("M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21z", "M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z")
}
