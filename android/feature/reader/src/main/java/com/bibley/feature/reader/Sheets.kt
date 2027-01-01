package com.bibley.feature.reader

import androidx.compose.ui.platform.LocalConfiguration
import com.bibley.core.ui.BibleyFonts
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.SearchRow
import com.bibley.core.ui.nav.SearchSources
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
import androidx.compose.foundation.layout.ColumnScope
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
fun SearchSheet(rc: ReaderController, onOpen: (Int, Int, Int) -> Unit, onDismiss: () -> Unit, onOpenRow: (SearchRow) -> Unit = {}) {
    val c = Bibley.colors
    val ctx = LocalContext.current
    var q by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf(SearchFilter.ALL) }
    // What the results on screen were searched for (the field may have changed since).
    var asked by remember { mutableStateOf("") }
    val v = if (rc.catalog[rc.versionA] != null && rc.versionA.let { id -> rc.catalog[id]!!.source.name.let { it == "BUNDLED" || it == "REMOTE_FILE" } }) rc.versionA else "kjv"
    fun go() {
        if (q.isBlank()) return
        asked = q
        rc.search(q, filter, notes = { SearchSources.notes?.invoke(ctx, it).orEmpty() }, dictionary = { SearchSources.dictionary?.invoke(ctx, it).orEmpty() })
    }
    SearchPage(onDismiss) {
        Row(Modifier.fillMaxWidth().padding(start = 10.dp, end = 12.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            BibleyIconButton(BibleyIcons.Back, "Close search", onDismiss)
            SearchBar(q, when (filter) {
                SearchFilter.NOTES -> "Search your notes"
                SearchFilter.DICTIONARY -> "Look up a name or word"
                else -> "Words to find in ${rc.catalog.shortName(v)}"
            }, { q = it }, ::go, Modifier.weight(1f))
        }
        FilterChips(filter) { filter = it; rc.clearSearch(); go() }
        val res = rc.searchResults
        val notes = rc.noteResults
        val dict = rc.dictionaryResults
        when {
            rc.searching -> Note("Searching\u2026")
            res == null -> Note("Type a word or phrase, like shepherd or love your neighbour. Tap a result to open it.")
            res.isEmpty() && notes.isEmpty() && dict.isEmpty() -> Note(when (filter) {
                SearchFilter.NOTES -> "No matching notes."
                SearchFilter.DICTIONARY -> "No dictionary entry for that."
                else -> "No verses found."
            })
            else -> LazyColumn(Modifier.fillMaxSize().testTag("searchResults")) {
                // Under "All", a few notes and entries sit above the verses; their own chips show the rest.
                val few = filter == SearchFilter.ALL
                if (notes.isNotEmpty()) {
                    item { ResultsLabel("Your notes") }
                    items(if (few) notes.take(3) else notes) { r -> ResultCard(r.title, r.snippet, asked) { onOpenRow(r) } }
                }
                if (dict.isNotEmpty()) {
                    item { ResultsLabel("Bible dictionary") }
                    // The website's chips under "All"; the Dictionary filter lists every entry.
                    if (few) item { DictionaryChips(dict.take(3), onOpenRow) }
                    else items(dict) { r -> ResultCard(r.title, r.snippet, asked) { onOpenRow(r) } }
                }
                if (res.isNotEmpty()) {
                    item { ResultsLabel("${res.size}${if (res.size >= 300) "+" else ""} verses") }
                    items(res) { h -> ResultCard("${Books[h.bookIdx].displayName} ${h.chapter}:${h.verse}", h.text, asked) { onOpen(h.bookIdx, h.chapter, h.verse) } }
                }
            }
        }
    }
}

/** Full screen, as the website's search. */
@Composable
private fun SearchPage(onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize(), color = Bibley.colors.background) { Column(content = content) }
    }
}

/** The 48 dp pill search bar. */
@Composable
private fun SearchBar(value: String, placeholder: String, onChange: (String) -> Unit, onGo: () -> Unit, modifier: Modifier) {
    val c = Bibley.colors
    Row(modifier.height(48.dp).clip(CircleShape).background(c.surface).border(1.dp, c.border, CircleShape).padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Icon(BibleyIcons.Search, contentDescription = null, tint = c.inkSoft, modifier = Modifier.size(17.dp))
        Box(Modifier.weight(1f).padding(start = 10.dp)) {
            if (value.isEmpty()) Text(placeholder, style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, maxLines = 1)
            BasicTextField(value, onChange, singleLine = true, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink),
                cursorBrush = SolidColor(c.gold), keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { onGo() }), modifier = Modifier.fillMaxWidth())
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DictionaryChips(rows: List<SearchRow>, onOpen: (SearchRow) -> Unit) {
    val c = Bibley.colors
    FlowRow(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        rows.forEach { r ->
            Box(Modifier.height(36.dp).clip(CircleShape).background(c.pill).pillOutline(CircleShape).clickable(role = Role.Button) { onOpen(r) }
                .padding(horizontal = 16.dp), contentAlignment = Alignment.Center) {
                Text(r.title, fontFamily = BibleyFonts.Sans, fontSize = 13.sp, color = c.ink)
            }
        }
    }
}

/** The scrollable pill filter chips under the search bar. */
@Composable
private fun FilterChips(selected: SearchFilter, onPick: (SearchFilter) -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SearchFilter.entries.forEach { f ->
            val on = f == selected
            Box(Modifier.height(36.dp).clip(CircleShape).background(if (on) c.action else c.pill).pillOutline(CircleShape)
                .selectable(selected = on, role = Role.Tab) { onPick(f) }.padding(horizontal = 16.dp), contentAlignment = Alignment.Center) {
                Text(f.label, fontFamily = BibleyFonts.Sans, fontWeight = FontWeight.Medium, fontSize = 13.sp, color = if (on) c.onAction else c.ink)
            }
        }
    }
}

@Composable
private fun Note(text: String) = Text(text, style = MaterialTheme.typography.bodyMedium, color = Bibley.colors.inkSoft, modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp))

@Composable
private fun ResultsLabel(text: String) =
    Text(text.uppercase(), style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 20.dp, top = 8.dp, bottom = 8.dp))

@Composable
private fun ResultCard(title: String, text: String, query: String, onClick: () -> Unit) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(20.dp)
    Column(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 8.dp).clip(shape).background(c.surface).pillOutline(shape)
        .clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 12.dp)) {
        Text(title, style = MaterialTheme.typography.titleSmall, color = c.gold)
        if (text.isNotEmpty()) Text(marked(text, query, c.gold.copy(alpha = 0.24f)), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 2.dp))
    }
}

/** [text] with each searched word tinted; case and accents ignored, as the search does. */
internal fun marked(text: String, query: String, tint: Color): AnnotatedString {
    // One folded char per char, so positions in the folded copy are positions in the text.
    fun fold(s: String) = String(CharArray(s.length) { java.text.Normalizer.normalize(s[it].toString(), java.text.Normalizer.Form.NFD)[0].lowercaseChar() })
    val hay = fold(text)
    return buildAnnotatedString {
        append(text)
        fold(query).split(Regex("\\s+")).filter { it.isNotEmpty() }.forEach { w ->
            var i = hay.indexOf(w)
            while (i >= 0) { addStyle(SpanStyle(background = tint), i, i + w.length); i = hay.indexOf(w, i + w.length) }
        }
    }
}

/** "KJV — King James Version" with the short name picked out, as in the Ember translation list. */
private fun versionLabel(label: String, accent: Color): AnnotatedString = buildAnnotatedString {
    val cut = label.indexOf(" \u2014 ")
    if (cut > 0) withStyle(SpanStyle(color = accent, fontWeight = FontWeight.Bold)) { append(label.substring(0, cut)) }
    append(if (cut > 0) label.substring(cut) else label)
}
