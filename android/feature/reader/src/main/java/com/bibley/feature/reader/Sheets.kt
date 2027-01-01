package com.bibley.feature.reader

import androidx.compose.ui.platform.LocalConfiguration
import com.bibley.core.ui.BibleyFonts
import androidx.compose.ui.unit.sp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.style.TextAlign
import com.bibley.core.ui.pillOutline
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
import com.bibley.core.bible.VersionCatalog
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyIconButton
import com.bibley.core.ui.BibleyIcons

/** A full-height Bibley sheet (the web's .fx-sheet look): title, close button, body. */
@Composable
fun BibleySheet(title: String, onDismiss: () -> Unit, content: @Composable () -> Unit) {
    val c = Bibley.colors
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxWidth().fillMaxHeight(0.92f), color = c.background, shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)) {
            Column {
                // the web sheet's grab bar (looks only)
                Box(Modifier.padding(top = 10.dp).align(Alignment.CenterHorizontally).size(width = 36.dp, height = 4.dp).clip(CircleShape).background(c.inkSoft.copy(alpha = 0.35f)))
                Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 16.dp, top = 12.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(title, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.weight(1f))
                    BibleyIconButton(BibleyIcons.Close, "Close", onDismiss)
                }
                content()
            }
        }
    }
}

@Composable
private fun SearchField(value: String, placeholder: String, onChange: (String) -> Unit, onGo: () -> Unit = {}) {
    val c = Bibley.colors
    Box(Modifier.fillMaxWidth().padding(14.dp).clip(RoundedCornerShape(50)).background(c.pill).pillOutline(RoundedCornerShape(50))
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
                    Text(name.uppercase(), style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 18.dp, top = 16.dp, bottom = 6.dp))
                }
                items(vs, key = { "v:${name}:${it.id}" }) { v ->
                    val on = v.id == current
                    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp).clip(CircleShape).background(if (on) c.action else c.background).clickable { onPick(v.id) }.padding(horizontal = 12.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Text(versionLabel(v.label, if (on) c.onAction else c.gold), style = MaterialTheme.typography.bodyMedium.copy(fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal, color = if (on) c.onAction else c.ink), modifier = Modifier.weight(1f))
                        if (on) Text("\u2713", color = c.onAction)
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
                    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp).clip(CircleShape).background(if (i == currentBook) c.pill else c.background).pillOutline(CircleShape).clickable { book = i }.padding(horizontal = 12.dp, vertical = 12.dp)) {
                        Text(b.displayName, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                        Text("${b.chapters}", style = MaterialTheme.typography.bodySmall)
                    }
                    if (i == 38) Text("NEW TESTAMENT", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 18.dp, top = 16.dp, bottom = 6.dp))
                }
            }
        } else {
            FlowRow(Modifier.padding(14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                (1..Books[book].chapters).forEach { ch ->
                    Box(Modifier.size(52.dp).clip(CircleShape).background(c.pill).pillOutline(CircleShape)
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
/** "KJV — King James Version" with the short name picked out, as in the Ember translation list. */
private fun versionLabel(label: String, accent: Color): AnnotatedString = buildAnnotatedString {
    val cut = label.indexOf(" \u2014 ")
    if (cut > 0) withStyle(SpanStyle(color = accent, fontWeight = FontWeight.Bold)) { append(label.substring(0, cut)) }
    append(if (cut > 0) label.substring(cut) else label)
}

/** The verse sheet: docked at the bottom, colour dots with their names, then a grid of actions. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun VerseActions(ref: String, color: String?, onColor: (String?) -> Unit, onMore: () -> Unit, onDismiss: () -> Unit,
                 actions: List<Pair<String, () -> Unit>> = emptyList()) {
    val c = Bibley.colors
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().clickable(interactionSource = null, indication = null, onClick = onDismiss), contentAlignment = Alignment.BottomCenter) {
            Surface(Modifier.fillMaxWidth().clickable(interactionSource = null, indication = null) {},
                shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), color = c.float, border = BorderStroke(1.dp, c.border)) {
                Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 20.dp)) {
                    Box(Modifier.align(Alignment.CenterHorizontally).size(width = 36.dp, height = 4.dp).clip(CircleShape).background(c.inkSoft.copy(alpha = 0.35f)))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(ref, style = MaterialTheme.typography.titleMedium.copy(fontSize = 18.sp), modifier = Modifier.weight(1f))
                        BibleyIconButton(BibleyIcons.Close, "Close", onDismiss)
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        HighlightNames.forEach { n ->
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(Modifier.size(36.dp).clip(CircleShape).background(highlightColor(n, c.copy(isDark = false)))
                                    .border(if (n == color) 2.dp else 1.dp, if (n == color) c.action else c.border, CircleShape)
                                    .clickable { onColor(if (n == color) null else n) }
                                    .semantics { contentDescription = "${n.replaceFirstChar { it.uppercase() }} highlight" })
                                Text(mapOf("yellow" to "Favorite", "green" to "Promise", "blue" to "Teaching", "pink" to "Prayer", "purple" to "Prophecy").getValue(n), style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 4.dp))
                            }
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    // five to a row, as on the website; the last row keeps the same column width
                    val tiles = actions + listOfNotNull(("Remove highlight" to { onColor(null) }).takeIf { color != null }, "More\u2026" to onMore)
                    val cols = if (LocalConfiguration.current.screenWidthDp < 400) 4 else 5
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        tiles.chunked(cols).forEach { row ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                row.forEach { (label, go) -> ActionTile(label, Modifier.weight(1f), go) }
                                repeat(cols - row.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ActionTile(text: String, modifier: Modifier, onClick: () -> Unit) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(22.dp)
    Box(modifier.height(48.dp).clip(shape).background(c.float).pillOutline(shape).clickable(onClick = onClick).padding(horizontal = 2.dp), contentAlignment = Alignment.Center) {
        Text(text, style = MaterialTheme.typography.bodySmall.copy(color = c.ink, fontFamily = BibleyFonts.Sans, fontSize = 11.sp, lineHeight = 13.sp), textAlign = TextAlign.Center, maxLines = 2)
    }
}
