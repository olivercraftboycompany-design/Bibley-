package com.bibley.feature.reference.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.RefRoutes
import com.bibley.feature.reference.data.AlphaStore
import com.bibley.feature.reference.data.Alphabets
import com.bibley.feature.reference.data.Letter
import com.bibley.feature.reference.refGraph
import java.time.LocalDate
import java.time.ZoneId

/** Hebrew & Greek (bibley-lexicon.js): Strong's word search and the two alphabets. */
@Composable
fun LexiconScreen(nav: Navigator, startTab: String) {
    var tab by rememberSaveable { mutableStateOf(startTab) }
    RefScreen("Hebrew & Greek", nav) {
        RefList {
            item { Segmented(listOf("words" to "Words", "alpha" to "Alphabet"), tab, { tab = it }) }
            if (tab == "words") lexWords(nav) else alphabet(nav)
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.lexWords(nav: Navigator) {
    item(key = "lexwords") {
        val g = refGraph()
        var q by rememberSaveable { mutableStateOf("") }
        var lang by rememberSaveable { mutableStateOf("all") }
        val dq = rememberDebounced(q, 200).trim()
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            SearchBox(q, "love, shepherd, agape, H430", { q = it })
            Segmented(listOf("all" to "Both", "H" to "Hebrew (OT)", "G" to "Greek (NT)"), lang, { lang = it })
            if (dq.isEmpty()) Empty(RefIcons.Lang, "Find the words behind your Bible", "Search by English meaning, by the Hebrew or Greek word, or by a Strong's number like H7462 or G4166.")
            else {
                val (st, retry) = load(dq, lang) { g.lexicon.search(dq, lang, 60) }
                when (st) {
                    Load.Loading -> Muted("Searching\u2026")
                    is Load.Failed -> Failed("the dictionaries", retry)
                    is Load.Ready -> if (st.value.isEmpty()) Empty(BibleyIcons.Search, "No words found", "Try a simpler English word.")
                    else st.value.forEach { w ->
                        ItemRow(w.lemma + " \u00b7 " + w.xl, w.def.take(160).ifEmpty { w.kjv.take(120) }, w.id + "\n" + if (w.hebrew) "Hebrew" else "Greek") {
                            nav.open(RefRoutes.LEXICON_WORD, mapOf("id" to w.id))
                        }
                    }
                }
            }
            Credit("Strong's Hebrew and Greek dictionaries (public domain), from the Open Scriptures Strong's data (CC BY-SA).")
        }
    }
}

/** One word: the web's study-tools word card (lemma, transliteration, meaning, KJV renderings, where it appears). */
@Composable
fun LexiconWordScreen(nav: Navigator, id: String) {
    val g = refGraph()
    val pre = id.take(1).uppercase()
    val n = id.drop(1).toIntOrNull() ?: 0
    val (st, retry) = load(id) { val w = g.lexicon.word(pre, n); w to w?.let { runCatching { g.lexicon.usage(it) }.getOrNull() } }
    val w = (st as? Load.Ready)?.value?.first
    RefScreen(if (w != null) "${w.id} \u00b7 ${w.xl}" else id, nav) {
        RefList {
            when (st) {
                Load.Loading -> item { Opening() }
                is Load.Failed -> item { Failed("the dictionaries", retry) }
                is Load.Ready -> {
                    val (word, usage) = st.value
                    if (word == null) item { Card { Text("$id isn't in the dictionary.", style = MaterialTheme.typography.bodyMedium) } }
                    else {
                        item {
                            Card {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(word.lemma, Modifier.weight(1f), style = TextStyle(fontSize = 34.sp, color = Bibley.colors.ink,
                                        textDirection = if (word.hebrew) TextDirection.Rtl else TextDirection.Ltr, textAlign = TextAlign.Start))
                                    Pill(word.id)
                                }
                                Spacer(Modifier.height(4.dp))
                                Text(buildString {
                                    append(word.translit)
                                    if (word.pron.isNotEmpty()) append(" (").append(word.pron).append(")")
                                    append(" \u00b7 ").append(if (word.hebrew) "Hebrew" else "Greek")
                                }, style = MaterialTheme.typography.bodyMedium, color = Bibley.colors.inkSoft)
                                if (word.def.isNotEmpty()) Text(word.def.trimStart(' ', ';', ',', ':'), Modifier.padding(top = 10.dp), style = MaterialTheme.typography.bodyMedium.copy(fontSize = 17.sp, lineHeight = 26.sp))
                                if (word.kjv.isNotEmpty()) Text("KJV renders it  " + word.kjv, Modifier.padding(top = 8.dp), style = MaterialTheme.typography.bodyMedium, color = Bibley.colors.ink)
                                if (word.der.isNotEmpty()) Text(word.der, Modifier.padding(top = 8.dp), style = MaterialTheme.typography.bodySmall)
                                Spacer(Modifier.height(10.dp))
                                val cnt = usage?.count ?: 0
                                val vs = usage?.verses?.size ?: 0
                                Muted(if (cnt > 0) "Appears $cnt time${if (cnt == 1) "" else "s"} in $vs verse${if (vs == 1) "" else "s"} of the KJV" else "Not found elsewhere in the KJV")
                            }
                        }
                        val verses = usage?.verses.orEmpty()
                        if (verses.isNotEmpty()) {
                            item { Eyebrow("Verses") }
                            item {
                                var shown by remember(id) { mutableIntStateOf(25) }
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    ChipFlow { verses.take(shown).forEach { r -> Chip(r.label) { openVerse(g, nav, r) } } }
                                    if (shown < verses.size) RefButton("Show more (${verses.size - shown} left)") { shown += 25 }
                                }
                            }
                        }
                        item { Credit("Strong's Hebrew and Greek dictionaries (public domain), from the Open Scriptures Strong's data (CC BY-SA).") }
                    }
                }
            }
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.alphabet(nav: Navigator) {
    item(key = "alpha") {
        val g = refGraph()
        var alang by rememberSaveable { mutableStateOf("he") }
        val cards by g.alpha.observe().collectAsState(emptyMap())
        var sheet by remember { mutableStateOf<Letter?>(null) }
        val list = Alphabets.of(alang)
        val today = LocalDate.now()
        val end = today.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() - 1
        val n = AlphaStore.toPractice(alang, cards, end, today.toString())
        val seen = list.count { cards[it.id] != null }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Segmented(listOf("he" to "Hebrew", "gr" to "Greek"), alang, { alang = it })
            Card {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Eyebrow("Practice", Modifier.weight(1f))
                    Pill("$seen of ${list.size} learned")
                }
                Text(if (n > 0) "$n letter${if (n == 1) "" else "s"} to practice" else "All caught up for today", style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Medium, fontSize = 20.sp))
                Muted((if (alang == "he") "Hebrew reads right to left." else "Greek shows capital and small letters.") +
                    " New letters come ${AlphaStore.NEW_PER_DAY} a day; each comes back just before you'd forget it.")
                Spacer(Modifier.height(10.dp))
                // The quiz grades with the memory-verse scheduler, which lives in the web app for now.
                RefButton("Start the quiz", primary = true, enabled = n > 0) {
                    nav.openWeb("(function(){if(window.BibleyLexicon){BibleyLexicon.open({tab:'alpha'});setTimeout(function(){var b=document.querySelector('.bt-root [data-a=\"quiz\"]');if(b)b.click()},350);return true}return false})()")
                }
            }
            val rtl = alang == "he"
            androidx.compose.runtime.CompositionLocalProvider(LocalLayoutDirection provides if (rtl) LayoutDirection.Rtl else LayoutDirection.Ltr) {
                list.chunked(4).forEach { row ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        row.forEach { l -> LetterTile(l, cards[l.id]?.kind, Modifier.weight(1f)) { sheet = l } }
                        repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
            Credit("Number values are the traditional ones used for counting in Hebrew and Greek.")
        }
        sheet?.let { l ->
            BibleyDialog(
                title = l.name,
                message = "${l.ch}${if (l.fin.isNotEmpty()) "  (final ${l.fin})" else ""}\nSound: ${l.sound}\nNumber: ${l.value}" +
                    if (l.fin.isNotEmpty()) "\nAt the end of a word ${l.name} is written ${l.fin}." else "",
                confirmLabel = "Done", dismissLabel = null, onConfirm = { sheet = null }, onDismiss = { sheet = null },
            )
        }
    }
}

@Composable
private fun LetterTile(l: Letter, kind: String?, modifier: Modifier, onClick: () -> Unit) {
    val c = Bibley.colors
    val tint = when (kind) { "mastered" -> c.gold; "learned" -> c.gold.copy(alpha = 0.6f); "learning", "new" -> c.inkSoft; else -> c.border }
    Column(
        modifier.background(c.surface, RoundedCornerShape(14.dp)).border(1.dp, tint, RoundedCornerShape(14.dp)).clickable(onClick = onClick).padding(vertical = 10.dp, horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(l.ch, fontSize = 26.sp, color = c.ink, maxLines = 1)
        Text(l.name, fontFamily = BibleyFonts.Fraunces, fontSize = 12.5.sp, fontWeight = FontWeight.Medium, color = c.ink, maxLines = 1)
        Text(l.sound, fontSize = 11.sp, lineHeight = 13.sp, color = c.inkSoft, maxLines = 2, textAlign = TextAlign.Center)
    }
}

