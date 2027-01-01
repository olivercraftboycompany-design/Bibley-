package com.bibley.feature.reader

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.bibley.core.bible.HighlightLegend
import com.bibley.core.bible.VersionCatalog
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyIcons

/** A full-height Bibley sheet (the web's .fx-sheet look): title, close button, body. */
@Composable
fun BibleySheet(title: String, onDismiss: () -> Unit, content: @Composable () -> Unit) {
    val c = Bibley.colors
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxWidth().fillMaxHeight(0.92f), color = c.background, shape = RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp),
            border = BorderStroke(1.dp, c.border)) {
            Column {
                Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 6.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                    Box(Modifier.size(44.dp).clip(CircleShape).clickable(onClick = onDismiss), contentAlignment = Alignment.Center) {
                        Icon(BibleyIcons.Close, "Close", tint = c.inkSoft, modifier = Modifier.size(20.dp))
                    }
                }
                HorizontalDivider(color = c.border)
                content()
            }
        }
    }
}

@Composable
private fun SearchField(value: String, placeholder: String, onChange: (String) -> Unit, onGo: () -> Unit = {}) {
    val c = Bibley.colors
    Box(Modifier.fillMaxWidth().padding(14.dp).clip(RoundedCornerShape(50)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(50))
        .padding(horizontal = 16.dp, vertical = 11.dp)) {
        if (value.isEmpty()) Text(placeholder, style = MaterialTheme.typography.bodyMedium, color = c.inkSoft)
        BasicTextField(value, onChange, singleLine = true, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink),
            cursorBrush = SolidColor(c.gold), keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { onGo() }), modifier = Modifier.fillMaxWidth())
    }
}

/** Every version the web offers, in its groups (languages sorted as on the web), with a filter box. */
@Composable
fun VersionPicker(catalog: VersionCatalog, current: String, onPick: (String) -> Unit, onDismiss: () -> Unit) {
    val c = Bibley.colors
    var q by remember { mutableStateOf("") }
    BibleySheet("Versions", onDismiss) {
        SearchField(q, "Search ${catalog.all.size} versions or languages", { q = it })
        val needle = q.trim().lowercase()
        val groups = catalog.groups.mapNotNull { g ->
            val vs = if (needle.isEmpty() || g.name.lowercase().contains(needle)) g.versions else g.versions.filter { it.label.lowercase().contains(needle) || it.id.contains(needle) }
            if (vs.isEmpty()) null else g.name to vs
        }
        LazyColumn(Modifier.fillMaxSize().testTag("versionList")) {
            groups.forEach { (name, vs) ->
                item(key = "g:$name") {
                    Text(name.uppercase(), style = MaterialTheme.typography.labelMedium, color = c.gold, modifier = Modifier.padding(start = 18.dp, top = 16.dp, bottom = 6.dp))
                }
                items(vs, key = { "v:${name}:${it.id}" }) { v ->
                    val on = v.id == current
                    Row(Modifier.fillMaxWidth().clickable { onPick(v.id) }.background(if (on) c.surface else c.background).padding(horizontal = 18.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Text(v.label, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal), modifier = Modifier.weight(1f))
                        if (on) Text("\u2713", color = c.gold)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BookPicker(currentBook: Int, onPick: (Int, Int) -> Unit, onDismiss: () -> Unit) {
    val c = Bibley.colors
    var book by remember { mutableIntStateOf(-1) }
    BibleySheet(if (book < 0) "Books" else Books[book].displayName, onDismiss = { if (book >= 0) book = -1 else onDismiss() }) {
        if (book < 0) {
            LazyColumn(Modifier.fillMaxSize()) {
                items(Books.all.indices.toList()) { i ->
                    val b = Books[i]
                    Row(Modifier.fillMaxWidth().clickable { book = i }.background(if (i == currentBook) c.surface else c.background).padding(horizontal = 18.dp, vertical = 12.dp)) {
                        Text(b.displayName, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                        Text("${b.chapters}", style = MaterialTheme.typography.bodySmall)
                    }
                    if (i == 38) Text("NEW TESTAMENT", style = MaterialTheme.typography.labelMedium, color = c.gold, modifier = Modifier.padding(start = 18.dp, top = 16.dp, bottom = 6.dp))
                }
            }
        } else {
            FlowRow(Modifier.padding(14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                (1..Books[book].chapters).forEach { ch ->
                    Box(Modifier.size(52.dp).clip(RoundedCornerShape(8.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(8.dp))
                        .clickable { onPick(book, ch) }, contentAlignment = Alignment.Center) {
                        Text("$ch", style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
    }
}

@Composable
fun SearchSheet(rc: ReaderController, onOpen: (Int, Int, Int) -> Unit, onDismiss: () -> Unit) {
    val c = Bibley.colors
    var q by remember { mutableStateOf("") }
    val v = if (rc.catalog[rc.versionA] != null && rc.versionA.let { id -> rc.catalog[id]!!.source.name.let { it == "BUNDLED" || it == "REMOTE_FILE" } }) rc.versionA else "kjv"
    BibleySheet("Search the Bible", onDismiss) {
        SearchField(q, "Words to find in ${rc.catalog.shortName(v)}", { q = it }) { if (q.isNotBlank()) rc.search(q) }
        val res = rc.searchResults
        when {
            rc.searching -> Text("Searching\u2026", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, modifier = Modifier.padding(18.dp))
            res == null -> Unit
            res.isEmpty() -> Text("No verses found.", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, modifier = Modifier.padding(18.dp))
            else -> {
                Text("${res.size}${if (res.size >= 300) "+" else ""} verses", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 18.dp))
                LazyColumn(Modifier.fillMaxSize()) {
                    items(res) { h ->
                        Column(Modifier.fillMaxWidth().clickable { onOpen(h.bookIdx, h.chapter, h.verse) }.padding(horizontal = 18.dp, vertical = 10.dp)) {
                            Text("${Books[h.bookIdx].displayName} ${h.chapter}:${h.verse}", style = MaterialTheme.typography.titleSmall, color = c.gold)
                            Text(h.text, style = MaterialTheme.typography.bodyMedium)
                        }
                        HorizontalDivider(color = c.border)
                    }
                }
            }
        }
    }
}

/**
 * Tapped verse: highlight colours (same five as the web), native actions ([actions]: label to action, e.g. a study
 * note, the original words, the places on the map), and "More" for the web's full verse sheet.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun VerseActions(ref: String, color: String?, onColor: (String?) -> Unit, onMore: () -> Unit, onDismiss: () -> Unit,
                 actions: List<Pair<String, () -> Unit>> = emptyList(),
                 names: Map<String, String> = HighlightLegend.SUGGESTED, onLegend: () -> Unit = {}) {
    val c = Bibley.colors
    Dialog(onDismissRequest = onDismiss) {
        Surface(shape = RoundedCornerShape(10.dp), color = c.surface, border = BorderStroke(1.dp, c.border)) {
            Column(Modifier.padding(18.dp)) {
                Text(ref, style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(12.dp))
                // The swatches with their names (the legend); tap a name to rename the colours, as on the web's verse bar.
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    HighlightNames.forEach { n ->
                        Column(Modifier.width(54.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Box(Modifier.size(38.dp).clip(CircleShape).background(highlightColor(n, c.copy(isDark = false)))
                                .border(if (n == color) 2.dp else 1.dp, if (n == color) c.gold else c.border, CircleShape)
                                .clickable { onColor(if (n == color) null else n) }
                                .semantics { contentDescription = "${n.replaceFirstChar { it.uppercase() }} highlight" })
                            Text(names[n].orEmpty(), style = MaterialTheme.typography.labelSmall, maxLines = 2, overflow = TextOverflow.Ellipsis,
                                textAlign = TextAlign.Center, modifier = Modifier.clickable(onClickLabel = "Rename highlight colours", onClick = onLegend).padding(top = 4.dp))
                        }
                    }
                }
                Spacer(Modifier.height(14.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (color != null) PillButton("Remove highlight") { onColor(null) }
                    actions.forEach { (label, go) -> PillButton(label, go) }
                    PillButton("More\u2026", onMore)
                }
            }
        }
    }
}

/** "Highlight colours": name each colour, see how many verses use it. Names save as you type. */
@Composable
fun LegendSheet(names: Map<String, String>, counts: Map<String, Int>, onRename: (String, String) -> Unit, onSuggested: () -> Unit,
                onShow: (String) -> Unit, onDismiss: () -> Unit) {
    val c = Bibley.colors
    val typed = remember { mutableStateMapOf<String, String>() }
    BibleySheet("Highlight colours", onDismiss) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Give each colour a meaning. The names show when you highlight a verse and in My Bible.", style = MaterialTheme.typography.bodySmall)
            HighlightNames.forEach { n ->
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Box(Modifier.size(22.dp).clip(CircleShape).background(highlightColor(n, c.copy(isDark = false))))
                    BasicTextField(
                        typed[n] ?: names[n].orEmpty(), { typed[n] = it.take(HighlightLegend.MAX_NAME); onRename(n, typed.getValue(n)) }, singleLine = true,
                        textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink), cursorBrush = SolidColor(c.gold),
                        modifier = Modifier.weight(1f).border(1.dp, c.border, RoundedCornerShape(8.dp)).padding(horizontal = 12.dp, vertical = 9.dp)
                            .semantics { contentDescription = "Name for $n" },
                    )
                    val count = counts[n] ?: 0
                    PillButton("$count verse${if (count == 1) "" else "s"}") { onShow(n) }
                }
            }
            PillButton("Use the suggested names") { typed.putAll(HighlightLegend.SUGGESTED); onSuggested() }
        }
    }
}

@Composable
private fun PillButton(text: String, onClick: () -> Unit) {
    val c = Bibley.colors
    Box(Modifier.clip(RoundedCornerShape(50)).border(1.dp, c.border, RoundedCornerShape(50)).clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 9.dp)) {
        Text(text, style = MaterialTheme.typography.bodyMedium)
    }
}
