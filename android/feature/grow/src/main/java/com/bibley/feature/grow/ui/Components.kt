package com.bibley.feature.grow.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyIcons

/** Header (back, title, action) over the screen's body; [overlay] covers it (an editor or a detail page). */
@Composable
internal fun GrowPage(
    title: String,
    onBack: () -> Unit,
    actionLabel: String? = null,
    onAction: () -> Unit = {},
    body: @Composable ColumnScope.() -> Unit,
) {
    val c = Bibley.colors
    Column(Modifier.fillMaxSize().background(c.background)) {
        GrowHeader(title, onBack, actionLabel, onAction)
        body()
    }
}

@Composable
internal fun GrowHeader(title: String, onBack: () -> Unit, actionLabel: String? = null, onAction: () -> Unit = {}) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        IconTap(BibleyIcons.Back, "Back", onBack)
        Text(title, Modifier.weight(1f).padding(start = 6.dp), style = MaterialTheme.typography.headlineSmall)
        if (actionLabel != null) Box(
            Modifier.heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onAction).padding(horizontal = 12.dp),
            contentAlignment = Alignment.Center,
        ) { Text(actionLabel, color = Bibley.colors.gold, style = MaterialTheme.typography.titleSmall) }
    }
}

@Composable
internal fun IconTap(icon: ImageVector, label: String, onClick: () -> Unit) {
    Box(
        Modifier.size(44.dp).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, Modifier.size(22.dp), tint = Bibley.colors.ink) }
}

@Composable
internal fun Scroller(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        content = content,
    )
}

@Composable
internal fun Card(modifier: Modifier = Modifier, edge: Color? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = Bibley.colors
    Surface(modifier.fillMaxWidth(), shape = RoundedCornerShape(24.dp), color = c.surface, border = BorderStroke(1.dp, edge ?: c.pillLine)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
}

@Composable
internal fun Eyebrow(text: String, modifier: Modifier = Modifier) =
    Text(text.uppercase(), modifier, style = MaterialTheme.typography.labelMedium, color = Bibley.colors.gold)

@Composable
internal fun Soft(text: String, modifier: Modifier = Modifier) =
    Text(text, modifier, style = MaterialTheme.typography.bodySmall)

@Composable
internal fun Btn(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, primary: Boolean = false, danger: Boolean = false) {
    val c = Bibley.colors
    val shape = androidx.compose.foundation.shape.CircleShape
    Box(
        modifier.clip(shape).background(if (primary) c.action else c.pill).border(1.dp, if (primary) c.action else c.pillLine, shape)
            .clickable(role = Role.Button, onClick = onClick).heightIn(min = 40.dp).padding(horizontal = 14.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) { Text(text, style = MaterialTheme.typography.titleSmall, color = if (primary) c.onGold else if (danger) c.danger else c.ink) }
}

@Composable
internal fun Chip(text: String, on: Boolean, onClick: () -> Unit, color: Color? = null) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(999.dp)
    Box(
        Modifier.clip(shape).background(if (on) c.gold.copy(alpha = 0.18f) else Color.Transparent).border(1.dp, if (on) c.gold else c.border, shape)
            .clickable(role = Role.Button, onClick = onClick).heightIn(min = 36.dp).padding(horizontal = 12.dp, vertical = 6.dp),
        contentAlignment = Alignment.Center,
    ) { Text(text, style = MaterialTheme.typography.bodySmall, color = color ?: c.ink) }
}

@Composable
internal fun Field(label: String, value: String, onChange: (String) -> Unit, placeholder: String = "", lines: Int = 1) {
    val c = Bibley.colors
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Soft(label)
        OutlinedTextField(value, onChange, Modifier.fillMaxWidth(), singleLine = lines == 1, minLines = lines,
            textStyle = MaterialTheme.typography.bodyMedium,
            placeholder = if (placeholder.isEmpty()) null else ({ Text(placeholder, style = MaterialTheme.typography.bodyMedium, color = c.inkSoft) }))
    }
}

/** A tappable list row: title, detail lines, and an optional label on the right. */
@Composable
internal fun ListRow(title: String, detail: String, onClick: () -> Unit, right: String = "", extra: String = "") {
    val c = Bibley.colors
    val shape = RoundedCornerShape(22.dp)
    Row(
        Modifier.fillMaxWidth().clip(shape).background(c.surface).border(1.dp, c.border, shape)
            .clickable(role = Role.Button, onClick = onClick).padding(12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            if (detail.isNotEmpty()) Soft(detail)
            if (extra.isNotEmpty()) Text(extra, style = MaterialTheme.typography.bodySmall, color = c.gold)
        }
        if (right.isNotEmpty()) Soft(right)
    }
}

@Composable
internal fun RowScope.Tile(value: String, label: String) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(24.dp)
    Column(Modifier.weight(1f).border(1.dp, c.border, shape).padding(12.dp)) {
        Text(value, style = MaterialTheme.typography.headlineSmall, color = c.gold)
        Soft(label)
    }
}
