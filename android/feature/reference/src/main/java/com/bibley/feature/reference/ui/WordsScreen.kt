package com.bibley.feature.reference.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.RefRoutes
import com.bibley.feature.reference.data.OriginalWords
import com.bibley.feature.reference.refGraph

/** In this verse (bibley-words.js): each Hebrew or Greek word with its gloss, meaning and grammar; tap for the dictionary. */
@Composable
fun WordsScreen(nav: Navigator, b: Int, c: Int, v: Int, version: String) {
    val g = refGraph()
    val lang = if (b < 39) "Hebrew" else "Greek"
    val bn = Books.all.getOrNull(b)?.displayName ?: "this book"
    val (st, retry) = load(b, c, v, version) { g.words.verse(b, c, v, version) to g.words.morph() }
    RefScreen("$bn $c:$v \u00b7 $lang", nav) {
        RefList {
            item { Eyebrow("In this verse") }
            when (st) {
                Load.Loading -> item { Muted("Looking up the $lang words\u2026") }
                is Load.Failed -> item { Failed("the $lang words", retry) }
                is Load.Ready -> {
                    val (r, morph) = st.value
                    val he = r?.lang == "he"
                    if (r == null || (r.words.isEmpty() && r.title.isEmpty())) {
                        item { Muted(if (r?.none == true) "${version.uppercase()} $bn $c:$v has no matching verse in the $lang text behind KJV numbering, so there are no $lang words to show." else "No $lang words are listed for this verse.") }
                    } else {
                        item {
                            Column {
                                Muted(OriginalWords.EDITION[r.lang].orEmpty())
                                if (r.kjv.isNotEmpty()) Muted("${version.uppercase()} $bn $c:$v = $bn ${r.kjv} in the KJV numbering these words follow" + (if (r.heb.isNotEmpty()) " (Hebrew Bible ${r.heb})" else "") + ".")
                                else if (r.heb.isNotEmpty()) Muted("In the Hebrew Bible this is $bn ${r.heb}.")
                            }
                        }
                        if (r.title.isNotEmpty()) item { Eyebrow("Title") }
                        items(r.title + r.words) { w ->
                            val (main, root) = OriginalWords.meaning(w)
                            val gram = OriginalWords.grammar(w.morph, he, morph)
                            val id = if (w.strong > 0) (if (he) "H" else "G") + w.strong else ""
                            Card(padding = 12.dp, modifier = if (id.isNotEmpty()) Modifier.clickable { nav.open(RefRoutes.LEXICON_WORD, mapOf("id" to id)) } else Modifier) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(w.gl.ifEmpty { "\u2014" }, Modifier.weight(1f), fontFamily = BibleyFonts.Fraunces, fontSize = 16.sp, fontWeight = FontWeight.Medium, color = Bibley.colors.ink)
                                    Text(w.w, style = TextStyle(fontSize = 22.sp, color = Bibley.colors.ink))
                                }
                                Row {
                                    Text(w.xl, Modifier.weight(1f), fontStyle = FontStyle.Italic, fontSize = 13.5.sp, color = Bibley.colors.inkSoft)
                                    if (id.isNotEmpty()) Text(id, fontSize = 12.sp, color = Bibley.colors.gold)
                                }
                                if (main.isNotEmpty()) Text(main + if (root.isNotEmpty()) " \u00b7 $root" else "", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp))
                                if (gram.isNotEmpty()) Muted(gram)
                                if (id.isEmpty()) Muted(if (he) "Part of the Hebrew word" else "Part of the phrase")
                                else Text("Open dictionary \u203a", Modifier.padding(top = 4.dp), fontSize = 13.sp, color = Bibley.colors.gold)
                            }
                        }
                        item { RefButton("Open a word in Hebrew & Greek") { nav.open(RefRoutes.LEXICON) } }
                    }
                    item { Credit(OriginalWords.CREDIT) }
                }
            }
        }
    }
}
