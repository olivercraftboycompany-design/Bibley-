package com.bibley.feature.reader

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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIconButton
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.WebIcons

/** One button of the verse panel. */
class VerseTile(val label: String, val icon: ImageVector, val on: Boolean = false, val go: () -> Unit)

/** The web's highlight names; Settings can rename them (bibley_hl_labels_v1). */
internal val DefaultColorNames = mapOf("yellow" to "Favorite", "green" to "Promise", "blue" to "Teaching", "pink" to "Prayer", "purple" to "Prophecy")

/**
 * The tapped verse's panel, as the website's (.fx-selbar): docked over the foot of the page, the text still readable and
 * tappable above it. "1 selected" with the reference, the close button, the highlight dots and their names, then the
 * buttons in the website's order, four to a row on a narrow phone and five on a wider one.
 */
@Composable
fun VersePanel(
    ref: String, version: String, color: String?, names: Map<String, String>, onColor: (String?) -> Unit,
    tiles: List<VerseTile>, onDismiss: () -> Unit, modifier: Modifier = Modifier, onNames: () -> Unit = {},
) {
    val c = Bibley.colors
    val dim = TextStyle(fontFamily = BibleyFonts.SourceSerif, color = c.inkSoft)
    Surface(
        // Taps on the panel's blank parts stay on the panel.
        modifier.fillMaxWidth().testTag("versePanel").pointerInput(Unit) {},
        shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp), color = c.surface, border = BorderStroke(1.dp, c.border), shadowElevation = 12.dp,
    ) {
        Column(Modifier.padding(start = 13.dp, end = 13.dp, top = 11.dp, bottom = 11.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("1 selected", fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.Bold, fontSize = 15.sp, lineHeight = 19.sp, color = c.goldSoft)
                    Text("$ref \u00b7 $version", style = dim.copy(fontSize = 12.5.sp, lineHeight = 17.sp))
                }
                Box(Modifier.size(38.dp).clip(CircleShape).background(c.pill).border(1.dp, c.pillLine, CircleShape)
                    .clickable(role = Role.Button, onClick = onDismiss).semantics { contentDescription = "Close" }, contentAlignment = Alignment.Center) {
                    Text("\u00d7", color = c.inkSoft, fontSize = 22.sp, lineHeight = 22.sp)
                }
            }
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                HighlightNames.forEach { n ->
                    val name = n.replaceFirstChar { it.uppercase() }
                    Box(Modifier.size(36.dp).clip(CircleShape).background(highlightColor(n, c.copy(isDark = false)).copy(alpha = 1f))
                        .border(if (n == color) 3.dp else 1.dp, if (n == color) c.ink else Color.Black.copy(alpha = 0.15f), CircleShape)
                        .clickable { onColor(if (n == color) null else n) }
                        .semantics { contentDescription = "$name highlight" })
                }
                Box(Modifier.size(36.dp).clip(CircleShape)
                    .drawBehind {
                        drawCircle(c.inkSoft.copy(alpha = 0.5f), radius = size.minDimension / 2 - 1.dp.toPx(),
                            style = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))))
                    }
                    .clickable(role = Role.Button) { onColor(null) }.semantics { contentDescription = "Remove highlight" },
                    contentAlignment = Alignment.Center) { Text("\u2298", color = c.inkSoft, fontSize = 15.sp) }
            }
            // The names sit under the dots; tapping them renames the colours, as on the website.
            Row(Modifier.fillMaxWidth().padding(top = 6.dp).clickable(onClick = onNames)) {
                HighlightNames.forEach { n ->
                    Text(names[n] ?: n.replaceFirstChar { it.uppercase() }, style = dim.copy(fontSize = 11.5.sp, lineHeight = 16.sp),
                        textAlign = TextAlign.Center, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(70.3f))
                }
                Spacer(Modifier.weight(34.5f))
            }
            Spacer(Modifier.height(6.dp))
            val perRow = if (LocalConfiguration.current.screenWidthDp < 400) 4 else 5
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                tiles.chunked(perRow).forEach { row ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        row.forEach { t -> Tile(t, Modifier.weight(1f)) }
                        repeat(perRow - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Tile(t: VerseTile, modifier: Modifier) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(12.dp)
    Column(
        modifier.height(51.5.dp).clip(shape).background(if (t.on) c.gold else c.pill).border(1.dp, c.pillLine, shape)
            .clickable(role = Role.Button, onClick = t.go),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Icon(t.icon, contentDescription = null, tint = if (t.on) c.onGold else c.gold, modifier = Modifier.size(19.dp))
        // The website sets these in the phone's own sans face.
        Text(t.label, fontFamily = FontFamily.Default, fontSize = 9.5.sp, lineHeight = 10.5.sp, color = if (t.on) c.onGold else c.ink, maxLines = 1,
            textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp))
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

    val bookmark = WebIcons.MyBible
    val copy = line("M10.5 8.5h7.5a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-7.5a2 2 0 0 1-2-2v-7.5a2 2 0 0 1 2-2z", "M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5")
    val share = line("M12 3v12", "M7 8l5-5 5 5", "M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6")
    val image = line("M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z", "M6.9 8.5a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z", "M21 15l-5-5L5 21")
    val memorize = line("M12 5a3 3 0 0 0-5.6-1.5A3 3 0 0 0 4 8a3 3 0 0 0 0 5 3 3 0 0 0 3 4.5A3 3 0 0 0 12 19z", "M12 5a3 3 0 0 1 5.6-1.5A3 3 0 0 1 20 8a3 3 0 0 1 0 5 3 3 0 0 1-3 4.5A3 3 0 0 1 12 19z", "M12 5v14")
    val explain = line("M9.5 18h5M10.5 21h3", "M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z")
    val study = WebIcons.Study
    val notebook = line("M6 3h11a2 2 0 0 1 2 2v16H8a2 2 0 0 1-2-2V3zM6 17.5A2 2 0 0 1 8 16h11M10 8h5M10 11.5h5")
    val friends = line("M5.8 9a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0-6.4 0z", "M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6", "M13.9 8a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0z", "M16 13c2.4 0 4 1.3 4.5 3.8")
    val fellowship = WebIcons.Fellowship
    val xref = line("M9.5 14.5l5-5M10.5 6.5l1.8-1.8a4 4 0 0 1 5.7 5.7l-1.8 1.8M13.5 17.5l-1.8 1.8a4 4 0 0 1-5.7-5.7l1.8-1.8")
    val fathers = line("M4 20.5h16M5.5 20.5V10M9.8 20.5V10M14.2 20.5V10M18.5 20.5V10M3.5 10h17L12 4z")
    val commentary = line("M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6zM15 8h2.5M15 11h2.5")
}
