package com.bibley.feature.ai

import com.bibley.core.ui.pillFill
import com.bibley.core.ui.LocalInCard
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyIcons

/** Line icons for round 2 (same path data as the web's SVGs). */
internal object Ic2 {
    private fun line(vararg d: String): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        d.forEach { b.addPath(PathParser().parsePathString(it).toNodes(), stroke = SolidColor(Color.Black), strokeLineWidth = 1.8f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round) }
        return b.build()
    }
    // bibley-call.js IC
    val CallPhone = line("M5 4.5h3.2l1.6 4-2 1.3a10.5 10.5 0 0 0 6.4 6.4l1.3-2 4 1.6v3.2a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 6.1 1.5 1.5 0 0 1 5 4.5z")
    val Mic = line("M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3z", "M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3")
    val MicOff = line("M9 9v2.5a3 3 0 0 0 5.1 2.1M15 10.5V6.5a3 3 0 0 0-5.7-1.3", "M5.5 11.5a6.5 6.5 0 0 0 10.8 4.9M18.5 11.5a6.4 6.4 0 0 1-.6 2.7M12 18v3M4 4l16 16")
    val HangUp = line("M3.2 13.6c4.9-4.4 12.7-4.4 17.6 0l-1.9 2.6-3.4-1.2v-2.3a10.6 10.6 0 0 0-7 0V15l-3.4 1.2z")
    // bibley-writehelp.js IC
    val Feedback = line("M5 5.5h14v10H10l-4 3.5v-3.5H5z", "M9 9.5h6M9 12.5h4")
    val Proverb = line("M5 4.5h9.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z", "M17.5 19.5a2 2 0 0 0 2-2V6", "M9 9h5M9 12h4")
    val Copy = line("M10.5 8.5h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z", "M15.5 8.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h3.5")
    val Redo = line("M19 8.5A7.5 7.5 0 1 0 19.5 15", "M19.5 4v4.5H15")
    // bibley-studytools.js IC
    val Words = line("M4 19h4M6 19V7l-2.5 3M11 7h4.5a2.5 2.5 0 0 1 0 5H11zM11 12h5a3 3 0 0 1 0 6h-5zM11 7v11")
    val Xref = line("M9.5 14.5l5-5M10.5 6.5l1.8-1.8a4 4 0 0 1 5.7 5.7l-1.8 1.8M13.5 17.5l-1.8 1.8a4 4 0 0 1-5.7-5.7l1.8-1.8")
    val Fathers = line("M4 20.5h16M5.5 20.5V10M9.8 20.5V10M14.2 20.5V10M18.5 20.5V10M3.5 10h17L12 4z")
    val Comm = line("M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6zM15 8h2.5M15 11h2.5")
    // bibley-gemma.js IC
    val Pause = line("M9 5v14M15 5v14")
    val Play = line("M8 5.5v13l10-6.5z")
    val X = line("M6 6l12 12M18 6L6 18")
    val Trash = line("M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13")
    val Check = line("M5 12.5l4.5 4.5L19 7.5")
    val Dl = line("M12 3v12M7 10l5 5 5-5", "M5 21h14")
}

@Composable
internal fun ScreenHeader(title: String, onBack: () -> Unit, subtitle: String? = null, trailing: @Composable () -> Unit = {}) {
    val col = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 12.dp, top = 8.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(44.dp).clickable(onClick = onBack).semantics { contentDescription = "Back" }, contentAlignment = Alignment.Center) {
            Icon(BibleyIcons.Back, null, tint = col.ink)
        }
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 2)
            if (!subtitle.isNullOrEmpty()) Text(subtitle, style = MaterialTheme.typography.labelSmall, color = col.inkSoft)
        }
        trailing()
    }
}

@Composable
internal fun AiCard(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val col = Bibley.colors
    Surface(shape = RoundedCornerShape(28.dp), color = col.surface, border = BorderStroke(1.dp, col.pillLine),
        modifier = modifier.fillMaxWidth().let { if (onClick != null) it.clickable(onClick = onClick) else it }) {
        CompositionLocalProvider(LocalInCard provides true) { Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp), content = content) }
    }
}

@Composable
internal fun Eyebrow(text: String, modifier: Modifier = Modifier) {
    Text(text.uppercase(), style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold), color = Bibley.colors.inkSoft, modifier = modifier)
}

@Composable
internal fun Muted(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = Bibley.colors.inkSoft, modifier = modifier)
}

@Composable
internal fun Credit(text: String) {
    Text(text, style = MaterialTheme.typography.labelSmall, color = Bibley.colors.inkSoft, modifier = Modifier.padding(top = 10.dp, bottom = 24.dp))
}

@Composable
internal fun Loading(text: String = "Opening\u2026") {
    Row(Modifier.fillMaxWidth().padding(20.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Bibley.colors.gold)
        Spacer(Modifier.width(10.dp))
        Muted(text)
    }
}

/** A small outlined (or filled, when [primary]) button like the web's .fx-btn.small. */
@Composable
internal fun SmallButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, icon: ImageVector? = null, primary: Boolean = false, enabled: Boolean = true) {
    val col = Bibley.colors
    Surface(shape = CircleShape, color = if (primary) col.action else pillFill(),
        border = BorderStroke(1.dp, if (primary) col.actionRing else col.pillLine),
        modifier = modifier.clickable(enabled = enabled, onClick = onClick).semantics { contentDescription = label }) {
        Row(Modifier.padding(horizontal = 10.dp, vertical = 7.dp), verticalAlignment = Alignment.CenterVertically) {
            if (icon != null) { Icon(icon, null, tint = if (primary) col.onAction else col.ink, modifier = Modifier.size(15.dp)); Spacer(Modifier.width(5.dp)) }
            Text(label, style = MaterialTheme.typography.titleSmall, color = if (primary) col.onAction else if (enabled) col.ink else col.inkSoft)
        }
    }
}

@Composable
internal fun FailCard(message: String, onRetry: (() -> Unit)?) {
    AiCard(Modifier.testTag("fail-card")) {
        Muted(message)
        if (onRetry != null) SmallButton("Try again", onRetry)
    }
}

@Composable
internal fun Pill(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val col = Bibley.colors
    Text(text, style = MaterialTheme.typography.titleSmall, color = if (selected) col.onAction else col.ink,
        modifier = modifier.background(if (selected) col.action else pillFill(), CircleShape)
            .border(1.dp, if (selected) col.gold else col.border, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick).padding(horizontal = 12.dp, vertical = 6.dp))
}
