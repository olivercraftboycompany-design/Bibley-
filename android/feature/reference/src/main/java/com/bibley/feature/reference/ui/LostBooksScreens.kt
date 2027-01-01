package com.bibley.feature.reference.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.RefRoutes
import com.bibley.feature.reference.data.LostBooks
import com.bibley.feature.reference.refGraph
import kotlinx.coroutines.launch

@Composable
private fun WithCatalog(title: String, nav: Navigator, body: LazyListScope.(LostBooks.Catalog) -> Unit) {
    val g = refGraph()
    val (st, retry) = load("lost-catalog") { g.lostBooks.catalog() }
    RefScreen(title, nav) {
        RefList {
            when (st) {
                Load.Loading -> item { Opening("Loading...") }
                is Load.Failed -> item { Failed("Lost Books", retry) }
                is Load.Ready -> body(st.value)
            }
        }
    }
}

@Composable
private fun LostBadge(text: String = "Lost to History") {
    Text(text, Modifier.background(Bibley.colors.inkSoft.copy(alpha = 0.15f), CircleShape).padding(horizontal = 8.dp, vertical = 2.dp), fontSize = 11.5.sp, color = Bibley.colors.inkSoft)
}

/** Lost Books (lostbooks.js): the warning first (once per session), then the library. */
@Composable
fun LostBooksScreen(nav: Navigator) {
    val g = refGraph()
    var accepted by rememberSaveable { mutableStateOf(g.lostWarningAccepted) }
    if (!accepted) {
        RefScreen("Lost Books", nav) {
            RefList {
                item {
                    Card {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                            Box(Modifier.size(48.dp).background(Bibley.colors.danger.copy(alpha = 0.12f), CircleShape), contentAlignment = Alignment.Center) {
                                Text("!", fontSize = 26.sp, color = Bibley.colors.danger, fontWeight = FontWeight.Bold)
                            }
                            Text("Warning", style = MaterialTheme.typography.headlineSmall)
                            Text("These writings are NOT part of the Protestant Bible.", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), textAlign = TextAlign.Center)
                            Text("Some of them are accepted by the Catholic, Orthodox or Ethiopian churches. Others were rejected by the early church.", style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center)
                            Text("Some contain ideas that contradict Scripture.", style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center)
                            Text("Read them as history, not as God's Word. Test everything against the Bible.", style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center)
                            Text("\u201cTest all things, and hold firmly that which is good.\u201d 1 Thessalonians 5:21", style = MaterialTheme.typography.bodyMedium, color = Bibley.colors.gold, textAlign = TextAlign.Center)
                            RefButton("I understand", primary = true, modifier = Modifier.fillMaxWidth()) { g.lostWarningAccepted = true; accepted = true }
                            RefButton("Go back", modifier = Modifier.fillMaxWidth()) { nav.back() }
                        }
                    }
                }
            }
        }
        return
    }
    val last by g.lostStore.observeLast().collectAsState(null)
    var q by rememberSaveable { mutableStateOf("") }
    var shelf by rememberSaveable { mutableStateOf("all") }
    WithCatalog("Lost Books", nav) { cat ->
        item {
            Column {
                Eyebrow("Outside the canon")
                Text("Lost Books", style = MaterialTheme.typography.headlineMedium)
                Muted("Ancient writings that are not in the Protestant Bible, kept apart from the rest of Bibley.")
                Muted("${cat.full} full texts \u00b7 ${cat.lost} lost-to-history reference entries")
                Spacer(Modifier.height(6.dp))
                RefButton("About these books and what is missing") { nav.open(RefRoutes.LOST_ABOUT) }
            }
        }
        last?.let { (id, c) ->
            cat.book(id)?.let { b -> item { ItemRow("Continue reading", if (b.lost) b.title else b.title + " " + b.parts.getOrElse(c) { "" }) { nav.open(RefRoutes.LOST_READ, mapOf("id" to b.id, "c" to c.toString())) } } }
        }
        item { SearchBox(q, "Search ${cat.books.size} books (title, topic, translator)", { q = it }) }
        item {
            ChipRow {
                Chip("All ${cat.books.size}", shelf == "all") { shelf = "all" }
                cat.groups.forEach { gname -> Chip(gname.replace(" (Reference Guide)", "") + " " + cat.books.count { it.group == gname }, shelf == gname) { shelf = gname } }
            }
        }
        val groups = cat.filter(q, shelf)
        if (groups.isEmpty()) item { Card { Text("No books match \u201c$q\u201d" + (if (shelf != "all") " on this shelf" else "") + ".", style = MaterialTheme.typography.bodyMedium) } }
        groups.forEach { (gname, books) ->
            item(key = "g-$gname") {
                Column(Modifier.padding(top = 8.dp)) {
                    Text("$gname  ${books.size}", style = MaterialTheme.typography.titleMedium)
                    Muted(cat.groupNote[gname].orEmpty())
                }
            }
            items(books, key = { it.id }) { b ->
                ItemRow(b.title, (if (b.lost) "Lost to History \u00b7 " else "") + b.partsLabel) { nav.open(RefRoutes.LOST_BOOK, mapOf("id" to b.id)) }
            }
        }
    }
}

@Composable
fun LostBookScreen(nav: Navigator, id: String) {
    val g = refGraph()
    val (cs, _) = load("lost-catalog") { g.lostBooks.catalog() }
    WithCatalog((cs as? Load.Ready)?.value?.book(id)?.title ?: "Lost Books", nav) { cat ->
        val b = cat.book(id) ?: run { item { Empty(null, "Not in the library.") }; return@WithCatalog }
        item {
            Card {
                Eyebrow(b.group)
                if (b.lost) LostBadge()
                Text(b.title, style = MaterialTheme.typography.headlineSmall)
                Text(b.intro, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 6.dp))
                if (b.lost) Muted("This book no longer survives. What follows is a short reference guide (where it is cited and what is known), not an ancient text.", Modifier.padding(top = 6.dp))
                Credit(b.credit)
            }
        }
        if (b.parts.size == 1) item { RefButton(if (b.lost) "Open reference entry" else "Start reading", primary = true) { nav.open(RefRoutes.LOST_READ, mapOf("id" to b.id, "c" to "0")) } }
        else {
            item { Eyebrow(if (b.chapterLabel == "Chapter") "Chapters" else "Parts") }
            item {
                ChipFlow { b.parts.forEachIndexed { i, n -> Chip(n) { nav.open(RefRoutes.LOST_READ, mapOf("id" to b.id, "c" to i.toString())) } } }
            }
        }
    }
}

@Composable
fun LostReadScreen(nav: Navigator, id: String, c: Int) {
    val g = refGraph()
    val scope = rememberCoroutineScope()
    val size by g.lostStore.size.observe().collectAsState(0)
    val (cs, _) = load("lost-catalog") { g.lostBooks.catalog() }
    val title = (cs as? Load.Ready)?.value?.book(id)?.let { it.label(c.coerceIn(0, it.parts.size - 1)) } ?: "Lost Books"
    WithCatalog(title, nav) { cat ->
        val b = cat.book(id) ?: run { item { Empty(null, "Not in the library.") }; return@WithCatalog }
        val ci = c.coerceIn(0, b.parts.size - 1)
        item(key = "lr-$id-$ci") {
            val (st, retry) = load(id, ci) { g.lostBooks.chapter(b, ci) }
            when (st) {
                Load.Loading -> Opening("Loading...")
                is Load.Failed -> Column { Muted("Could not load this book. Check your connection and try again."); RefButton("Try again", onClick = retry) }
                is Load.Ready -> {
                    val ch = st.value
                    if (ch == null) Card { Text("This part could not be found.", style = MaterialTheme.typography.bodyMedium) }
                    else {
                        LaunchedEffect(id, ci) { g.lostStore.setLast(b.id, ci) }
                        val one = ch.verses.size == 1
                        val c0 = Bibley.colors
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.weight(1f)) { if (b.lost) LostBadge("Lost to history \u2014 reference entry") else LostBadge("Outside the canon") }
                                SizeButtons { by -> scope.launch { g.lostStore.size.step(by) } }
                            }
                            Text(b.label(ci), style = MaterialTheme.typography.headlineSmall)
                            if (ch.heading.isNotEmpty()) Muted(ch.heading)
                            if (ch.pre.isNotEmpty()) Text(ch.pre, style = MaterialTheme.typography.bodyMedium.copy(color = c0.inkSoft))
                            val fs = (19 + size * 2).sp
                            Text(buildAnnotatedString {
                                ch.verses.forEach { v ->
                                    if (v.heading.isNotEmpty()) { withStyle(SpanStyle(fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, color = c0.gold)) { append("\n" + v.heading + "\n") } }
                                    if (!one && v.n.isNotEmpty()) withStyle(SpanStyle(fontSize = fs * 0.6f, baselineShift = BaselineShift.Superscript, color = c0.gold)) { append(v.n) }
                                    append(v.text); append(" ")
                                }
                            }, style = TextStyle(fontFamily = BibleyFonts.SourceSerif, fontSize = fs, lineHeight = fs * 1.6f, color = c0.ink))
                            Credit(b.credit)
                            Pager(ci > 0, ci < b.parts.size - 1, if (b.parts.size == 1) "" else "${ci + 1} / ${b.parts.size}", prevLabel = "Prev", nextLabel = "Next",
                                onPrev = { nav.open(RefRoutes.LOST_READ, mapOf("id" to b.id, "c" to (ci - 1).toString())) },
                                onNext = { nav.open(RefRoutes.LOST_READ, mapOf("id" to b.id, "c" to (ci + 1).toString())) })
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun LostBooksAboutScreen(nav: Navigator) {
    WithCatalog("About Lost Books", nav) { cat ->
        item {
            Card {
                Text("About these books", style = MaterialTheme.typography.headlineSmall)
                Text("These are ancient Jewish and early Christian writings that did not make it into the Protestant Bible. Some are in Catholic, Orthodox or Ethiopian Bibles; others were never accepted by any church. They are here to read as history.",
                    style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 8.dp))
                Text("Every text is a public domain translation (credits are on each book): the World English Bible for the Apocrypha, R. H. Charles (1900-1917), J. B. Lightfoot (1891), the Ante-Nicene Fathers (1885-1896), W. R. Morfill (1896), G. H. Box (1919), M. R. James (1924), F. C. Conybeare (1898), M. S. Terry (1899), G. R. S. Mead (1921), R. H. Connolly (1929), H. T. Andrews and L. S. A. Wells (1913), J. Rendel Harris and R. H. Platt's Forgotten Books of Eden (1926-27), and the modern translations Mark M. Mattison and Samuel Zinner gave to the public domain.",
                    style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 8.dp))
                Text("The Lost to History shelf is a reference guide to books named in the Bible or by early church writers that no longer survive. Those entries are marked with a badge and contain no ancient text.",
                    style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 8.dp))
            }
        }
        item {
            Card {
                Text("Not included", style = MaterialTheme.typography.titleMedium)
                cat.skipped.forEach { (t, why) ->
                    Text(t, style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(top = 10.dp))
                    Muted(why)
                }
            }
        }
    }
}
