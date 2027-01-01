package com.bibley.feature.notes.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIconButton
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.pillFill
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.notes.WebLinks
import com.bibley.feature.notes.data.HighlightColors
import com.bibley.feature.notes.data.MyBibleItem
import com.bibley.feature.notes.data.MyBibleRepository
import com.bibley.feature.notes.data.MyBibleState
import com.bibley.feature.notes.data.Refs
import com.bibley.feature.notes.data.SavedBible
import com.bibley.feature.notes.openVerse
import kotlinx.coroutines.launch

/** My Bible (bibley-features.js myBible): highlights, verse notes and bookmarks in one searchable list. */
@Composable
fun MyBibleScreen(
    nav: Navigator, repo: MyBibleRepository, initialFilter: String = "all", initialColor: String? = null,
    saved: List<SavedBible> = emptyList(),
) {
    val state by repo.observe().collectAsState(initial = null)
    var filter by rememberSaveable { mutableStateOf(initialFilter) }
    var color by rememberSaveable { mutableStateOf(initialColor) }
    var q by rememberSaveable { mutableStateOf("") }
    var legend by remember { mutableStateOf(false) }
    var remove by remember { mutableStateOf<MyBibleItem?>(null) }
    val scope = rememberCoroutineScope()
    val s = state ?: return
    val counts = s.counts
    val items = s.filtered(filter, color, q)
    val jump = Refs.parseJump(q)

    LazyColumn(Modifier.fillMaxSize(), contentPadding = ListPadding) {
        item {
            ScreenTitle("My Bible", trailing = { BibleyIconButton(BibleyIcons.Close, "Close", { nav.back() }, size = 36.dp) })
            SearchField(q, { q = it }, "Search highlights, notes, bookmarks\u2026 or type a reference")
            FilterRow(listOf("all" to "All", "hl" to "Highlights", "notes" to "Notes", "bm" to "Bookmarks", "offline" to "Offline"),
                filter, counts + ("offline" to saved.size)) { filter = it; color = null }
            if (filter == "hl") Legend(s, color, onColor = { color = if (color == it) null else it }, onRename = { legend = true })
        }
        if (jump != null) item {
            BCard(onClick = { nav.openVerse(jump) }) { Text("\u21aa Go to ${jump.label}", style = MaterialTheme.typography.titleSmall) }
        }
        if (filter == "offline") {
            val shown = saved.filter { it.name.contains(q.trim(), ignoreCase = true) }
            item {
                SectionLabel("Bibles saved on this phone")
                if (shown.isEmpty()) Empty(if (saved.isEmpty()) "No Bibles saved yet." else "Nothing matches \u201c$q\u201d.")
            }
            items(shown, key = { "bible:" + it.id }) { SavedBibleRow(it) }
        } else if (items.isEmpty()) item {
            if (s.items.isEmpty()) Empty("Nothing saved yet.", "Tap any verse while you read to highlight it, add a note, or bookmark it.")
            else Empty("Nothing matches \u201c$q\u201d.")
        }
        if (filter != "offline") items(items, key = { it.key ?: "ch:${it.b}:${it.c}" }) { i -> MyBibleRow(i, s, onOpen = { nav.openVerse(i.readerRef, i.verses) }, onRemove = {
            if (i.chapterOnly) scope.launch { repo.remove(i) } else remove = i
        }) }
        item {
            Spacer(Modifier.height(8.dp))
            BCard {
                Text("BACKUP", style = MaterialTheme.typography.labelMedium)
                Text("Save or restore a backup file.", style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp), modifier = Modifier.padding(top = 4.dp, bottom = 10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PillButton("Export backup", { nav.openWeb(WebLinks.MY_BIBLE_EXPORT) }, icon = NotesIcons.Download)
                    PillButton("Import backup", { nav.openWeb(WebLinks.MY_BIBLE_BACKUP) }, icon = NotesIcons.Upload)
                }
            }
        }
    }

    if (legend) LegendSheet(s, repo, onDismiss = { legend = false }, onShow = { c -> legend = false; filter = "hl"; color = c })
    remove?.let { i ->
        val label = listOfNotNull(i.color?.let { "highlight" }, i.note?.let { "note" }, if (i.bookmarked) "bookmark" else null).joinToString(" + ")
        BibleyDialog("Remove $label?", "Remove the $label on ${i.ref}?", confirmLabel = "Remove", danger = true,
            onConfirm = { remove = null; scope.launch { repo.remove(i) } }, onDismiss = { remove = null })
    }
}

/** Design spec 4.10: one scrollable row of pill chips; the picked one is solid. */
@Composable
private fun FilterRow(options: List<Pair<String, String>>, selected: String, counts: Map<String, Int>, onSelect: (String) -> Unit) {
    val c = Bibley.colors
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 6.dp).selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        options.forEach { (k, label) ->
            val on = k == selected
            Row(
                Modifier.height(36.dp).clip(CircleShape).background(if (on) c.action else pillFill())
                    .border(1.dp, if (on) c.actionRing else c.pillLine, CircleShape)
                    .selectable(selected = on, role = Role.Tab) { onSelect(k) }.testTag("mybible-chip-$k").padding(horizontal = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(label, color = if (on) c.onAction else c.ink, fontFamily = BibleyFonts.Sans, fontSize = 13.sp, maxLines = 1,
                    fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal)
                counts[k]?.let { Text(" $it", color = if (on) c.onAction else c.inkSoft, fontFamily = BibleyFonts.Sans, fontSize = 11.5.sp, maxLines = 1) }
            }
        }
    }
}

@Composable
private fun SavedBibleRow(b: SavedBible) {
    BCard {
        Text(b.name, style = MaterialTheme.typography.titleSmall)
        Text(if (b.builtIn) "Built into the app \u00b7 works offline" else "Downloaded \u00b7 works offline", style = MaterialTheme.typography.bodySmall)
    }
}

/** bibley-legend.js legendHtml(): one button per colour with its name and count, plus Rename. */
@Composable
fun Legend(s: MyBibleState, active: String?, onColor: (String) -> Unit, onRename: () -> Unit) {
    val n = s.colorCounts
    ChipFlow {
        HighlightColors.ALL.forEach { c -> Chip(s.label(c), active == c, { onColor(c) }, dot = Color(HighlightColors.hex(c)), count = n[c]) }
        Chip("Rename", false, onRename, icon = NotesIcons.Edit)
    }
}

@Composable
private fun MyBibleRow(i: MyBibleItem, s: MyBibleState, onOpen: () -> Unit, onRemove: () -> Unit) {
    val c = Bibley.colors
    val stripe = when {
        i.chapterOnly -> c.inkSoft.copy(alpha = .5f)
        i.color != null -> Color(HighlightColors.hex(i.color))
        i.note != null -> c.gold
        else -> c.border
    }
    BCard(onClick = onOpen, stripe = stripe, inset = true) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                Text(i.ref, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                if (i.color != null) { Spacer(Modifier.width(6.dp)); Pill(s.label(i.color)) }
                if (i.bookmarked) { Spacer(Modifier.width(6.dp)); Icon(BibleyIcons.Bookmark, "Bookmarked", tint = c.gold, modifier = Modifier.size(14.dp)) }
                if (i.note != null) { Spacer(Modifier.width(6.dp)); Icon(NotesIcons.Edit, "Has a note", tint = c.gold, modifier = Modifier.size(14.dp)) }
            }
            Box(Modifier.size(32.dp).clip(CircleShape).clickable(onClickLabel = "Remove", onClick = onRemove).semantics { contentDescription = "Remove" }, contentAlignment = Alignment.Center) {
                Icon(BibleyIcons.Close, null, tint = c.inkSoft, modifier = Modifier.size(16.dp))
            }
        }
        if (i.text.isNotEmpty()) Text(i.text, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.sp, lineHeight = 22.sp),
            color = if (i.chapterOnly) c.inkSoft else c.ink, maxLines = 4, overflow = TextOverflow.Ellipsis)
        if (i.note != null) Text(i.note, style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp, lineHeight = 20.sp, fontStyle = FontStyle.Italic),
            maxLines = 4, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp))
    }
}

/** The web's .bt-pill: the colour's name beside a highlighted verse. */
@Composable
fun Pill(label: String) {
    val c = Bibley.colors
    Surface(shape = RoundedCornerShape(999.dp), color = c.surface, border = BorderStroke(1.dp, c.border)) {
        Text(label, color = c.inkSoft, fontSize = 11.sp, fontFamily = BibleyFonts.SourceSerif, maxLines = 1, modifier = Modifier.padding(horizontal = 7.dp, vertical = 1.dp))
    }
}

/** bibley-legend.js openSheet(): name each colour; "N verses" shows them; "Use the suggested names". */
@Composable
fun LegendSheet(s: MyBibleState, repo: MyBibleRepository, onDismiss: () -> Unit, onShow: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val names = remember { mutableStateMapOf<String, String>().apply { HighlightColors.ALL.forEach { put(it, s.label(it)) } } }
    fun saveAll() = scope.launch { HighlightColors.ALL.forEach { k -> val v = names[k].orEmpty(); if (v != s.label(k)) repo.setLabel(k, v) } }
    BibleySheet("Highlight colours", { saveAll(); onDismiss() }) {
        LegendContent(s, names,
            onShow = { k -> saveAll(); onShow(k) },
            onReset = { HighlightColors.ALL.forEach { names[it] = HighlightColors.DEFAULT_NAMES.getValue(it) }; scope.launch { repo.resetLabels() } },
            onDone = { saveAll(); onDismiss() })
    }
}

/** The legend sheet's body (kept apart from the dialog so it can be shown and tested on its own). */
@Composable
fun LegendContent(s: MyBibleState, names: MutableMap<String, String>, onShow: (String) -> Unit, onReset: () -> Unit, onDone: () -> Unit) {
    val c = Bibley.colors
    Column {
        Text("Give each colour a meaning. The names show when you highlight a verse and in My Bible.", style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp),
            modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp))
        val n = s.colorCounts
        HighlightColors.ALL.forEach { k ->
            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(26.dp).clip(RoundedCornerShape(10.dp)).background(Color(HighlightColors.hex(k))))
                Spacer(Modifier.width(10.dp))
                Box(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).border(1.dp, c.border, RoundedCornerShape(10.dp)).background(c.background).padding(horizontal = 10.dp, vertical = 9.dp)) {
                    if (names[k].isNullOrEmpty()) Text(HighlightColors.DEFAULT_NAMES.getValue(k), color = c.inkSoft, style = MaterialTheme.typography.bodyMedium)
                    BasicTextField(names[k].orEmpty(), { if (it.length <= 24) names[k] = it }, singleLine = true,
                        textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink), cursorBrush = SolidColor(c.gold),
                        modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Name for $k" })
                }
                Spacer(Modifier.width(8.dp))
                PillButton("${n[k] ?: 0} verse${if (n[k] == 1) "" else "s"}", { onShow(k) })
            }
        }
        Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            PillButton("Use the suggested names", onReset)
            Spacer(Modifier.weight(1f))
            PillButton("Done", onDone, primary = true)
        }
    }
}
