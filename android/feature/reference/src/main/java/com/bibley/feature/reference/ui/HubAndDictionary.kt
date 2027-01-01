package com.bibley.feature.reference.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.RefRoutes
import com.bibley.feature.reference.data.DictHit
import com.bibley.feature.reference.data.EastonDictionary
import com.bibley.feature.reference.data.Span
import com.bibley.feature.reference.data.WebsterDictionary
import com.bibley.feature.reference.refGraph

/** Study tools: one list of the reference tools (the web shows them in More). */
@Composable
fun ReferenceHubScreen(nav: Navigator) {
    val g = refGraph()
    val shelves by g.fathersStore.observeShelves().collectAsState(true to true)
    val fathersLabel = when { shelves.first && shelves.second -> "Church Fathers & Summa"; shelves.first -> "Church Fathers"; else -> "Summa Theologica" }
    data class Tool(val icon: ImageVector, val title: String, val sub: String, val route: String)
    val tools = buildList {
        add(Tool(RefIcons.Dict, "Bible dictionary", "People, places, customs and words of the Bible", RefRoutes.DICTIONARY))
        add(Tool(RefIcons.Lang, "Hebrew & Greek", "Strong's words and the two alphabets", RefRoutes.LEXICON))
        add(Tool(RefIcons.Tree, "Family tree", "Adam to Jesus, through Matthew 1 and Luke 3", RefRoutes.FAMILY))
        if (shelves.first || shelves.second) add(Tool(RefIcons.Columns, fathersLabel, "Historic writings of the church", RefRoutes.FATHERS))
        add(Tool(RefIcons.Scrolls, "Lost Books", "Outside the canon", RefRoutes.LOST_BOOKS))
        add(Tool(RefIcons.Lamp, "Daily dose of wisdom", "Today's proverb, past days and saved", RefRoutes.WISDOM))
        add(Tool(RefIcons.Map, "Bible maps", "Places and journeys", RefRoutes.MAPS))
    }
    RefScreen("Study tools", nav) {
        RefList {
            items(tools, key = { it.route }) { t ->
                ItemRow(t.title, t.sub, leading = { Icon(t.icon, null, tint = Bibley.colors.gold, modifier = Modifier.size(24.dp)) }) {
                    if (t.route == RefRoutes.MAPS) nav.openWeb(RefRoutes.webScripts.getValue(RefRoutes.MAPS)) else nav.open(t.route)
                }
            }
        }
    }
}

/** Bible dictionary (bibley-dictionary.js): Easton's entries, plus Webster's for English words. */
@Composable
fun DictionaryScreen(nav: Navigator) {
    val g = refGraph()
    var src by rememberSaveable { mutableStateOf("easton") }
    var q by rememberSaveable { mutableStateOf("") }
    var letter by rememberSaveable { mutableStateOf("") }
    var full by rememberSaveable { mutableStateOf(false) }
    val dq = rememberDebounced(q, 180)
    RefScreen("Bible dictionary", nav) {
        RefList {
            item { Segmented(listOf("easton" to "Bible (Easton)", "webster" to "English (Webster)"), src, { src = it }) }
            item {
                SearchBox(q, if (src == "easton") "Search: Abraham, ark, Pharisees, Bethlehem" else "Search an English word: grace, mercy", { q = it; letter = "" })
            }
            if (src == "easton") {
                item {
                    ChipRow { ('A'..'Z').forEach { L -> Chip(L.toString(), letter == L.toString()) { letter = if (letter == L.toString()) "" else L.toString(); q = "" } } }
                }
                item {
                    Row(Modifier.toggleable(full, role = Role.Checkbox) { full = it }, verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(full, null, colors = CheckboxDefaults.colors(checkedColor = Bibley.colors.gold, uncheckedColor = Bibley.colors.border))
                        Muted("Also search inside the entries")
                    }
                }
                eastonResults(dq.trim(), letter, full, g.easton) { nav.open(RefRoutes.DICTIONARY_ENTRY, mapOf("term" to it)) }
                item { Credit("Easton's Bible Dictionary (1897, public domain). Verse links from Theographic Bible Metadata (CC BY-SA 4.0).") }
            } else {
                websterResults(dq.trim(), g.webster)
                item { Credit("Webster's dictionary (public domain).") }
            }
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.eastonResults(q: String, letter: String, full: Boolean, d: EastonDictionary, open: (String) -> Unit) {
    item(key = "easton-results-$q-$letter-$full") {
        val text = if (letter.isNotEmpty() && q.isEmpty()) letter else q
        if (text.isEmpty()) {
            Empty(RefIcons.Dict, "Look up a word", "People, places, customs and words of the Bible, with the verses that mention them.")
            return@item
        }
        val (st, retry) = load(text, full, letter) {
            if (letter.isNotEmpty() && q.isEmpty()) d.byLetter(letter[0]) else d.search(text, full)
        }
        when (st) {
            Load.Loading -> Muted("Searching\u2026")
            is Load.Failed -> Failed("the dictionary", retry)
            is Load.Ready -> if (st.value.isEmpty()) Empty(BibleyIcons.Search, "No entries found", if (full) "Try a shorter word." else "Try \u201cAlso search inside the entries\u201d.")
            else Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                st.value.forEach { h: DictHit -> ItemRow(h.term, if (h.inText) "Mentioned in this entry" else null, h.kindLabel) { open(h.term) } }
            }
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.websterResults(q: String, d: WebsterDictionary) {
    item(key = "webster-$q") {
        if (q.isEmpty()) { Empty(RefIcons.Dict, "Look up an English word", "Webster's definitions, for the older words in the KJV."); return@item }
        val (st, retry) = load(q) { d.search(q, 40) }
        var open by remember(q) { mutableStateOf<String?>(null) }
        when (st) {
            Load.Loading -> Muted("Searching\u2026")
            is Load.Failed -> Failed("the dictionary", retry)
            is Load.Ready -> if (st.value.isEmpty()) Empty(BibleyIcons.Search, "No words found", "Try a simpler form of the word.")
            else Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                st.value.forEachIndexed { i, h ->
                    if (open == h.word || (open == null && i == 0 && h.word == com.bibley.feature.reference.data.fold(q))) {
                        Card {
                            Text(h.word.replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.headlineSmall)
                            Spacer(Modifier.height(6.dp))
                            WebsterDictionary.senses(h.def).forEach { Text(it, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(bottom = 6.dp)) }
                        }
                    } else ItemRow(h.word, h.def) { open = h.word }
                }
            }
        }
    }
}

@Composable
fun DictionaryEntryScreen(nav: Navigator, term: String) {
    val g = refGraph()
    val (st, retry) = load(term) { g.easton.entry(term) }
    val title = (st as? Load.Ready)?.value?.term ?: term
    RefScreen(title, nav) {
        RefList {
            item {
                when (st) {
                    Load.Loading -> Opening()
                    is Load.Failed -> Failed("this entry", retry)
                    is Load.Ready -> {
                        val e = st.value
                        if (e == null) Empty(RefIcons.Dict, "Not in the dictionary", term)
                        else Column {
                            Text(e.term, style = MaterialTheme.typography.headlineMedium.copy(fontSize = 26.sp, fontWeight = FontWeight.Medium))
                            if (e.kind != 0) Row(Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                if (e.kind and 1 != 0) Pill("Person")
                                if (e.kind and 2 != 0) Pill("Place")
                            }
                            EastonDictionary.paragraphs(e.body).forEach { par ->
                                LinkedText(par.map { s -> when (s) { is Span.Text -> s.text to null; is Span.Link -> s.text to s.ref } },
                                    MaterialTheme.typography.bodyMedium.copy(fontSize = 17.sp, lineHeight = 27.sp, color = Bibley.colors.ink)) { openVerse(g, nav, it) }
                                Spacer(Modifier.height(10.dp))
                            }
                            val inTree = g.family.find(e.term)
                            if (inTree != null) RefButton("See ${e.term} in the family tree") { nav.open(RefRoutes.FAMILY, mapOf("focus" to inTree.id)) }
                            Credit("Easton's Bible Dictionary (1897).")
                        }
                    }
                }
            }
        }
    }
}
