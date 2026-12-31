package com.bibley.feature.reference.ui

import android.content.Intent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.data.VerseRef
import com.bibley.feature.reference.data.WisdomStore
import com.bibley.feature.reference.refGraph
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Daily dose of wisdom (bibley-wisdom.js): today's passage and streak, the past 7 days, and the saved list. */
@Composable
fun WisdomScreen(nav: Navigator, startTab: String, today: LocalDate = LocalDate.now()) {
    val g = refGraph()
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    var tab by rememberSaveable { mutableStateOf(startTab) }
    val days by g.wisdom.observeDays().collectAsState(emptySet())
    val saved by g.wisdom.observeSaved().collectAsState(emptyList())
    val (st, retry) = load("wisdom") { g.wisdomItems() }
    val savedRefs = saved.map { it.item.ref }.toSet()
    fun share(w: WisdomStore.Item) {
        val t = "\u201c${w.text}\u201d \u2014 ${w.ref} (WEB)\n\nReflection: ${w.note}\n\nDaily Dose of Wisdom \u00b7 Bibley"
        ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t).putExtra(Intent.EXTRA_TITLE, "Daily Dose of Wisdom"), null)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    val toggle: (WisdomStore.Item) -> Unit = { w -> scope.launch { g.wisdom.toggle(w, System.currentTimeMillis()) } }
    RefScreen("Daily dose of wisdom", nav) {
        RefList {
            item { Segmented(listOf("today" to "Today", "past" to "Past 7 days", "saved" to "Saved (${saved.size})"), tab, { tab = it }) }
            when (st) {
                Load.Loading -> item { Opening() }
                is Load.Failed -> item { Failed("the daily dose", retry) }
                is Load.Ready -> {
                    val items = st.value
                    fun pick(d: LocalDate) = items[WisdomStore.pickIndex(d, items.size)].copy(date = d.toString())
                    when (tab) {
                        "today" -> item {
                            val w = pick(today)
                            LaunchedEffect(w.date) { g.wisdom.markOpened(w.date) }
                            val n = WisdomStore.streak(days + w.date, today)
                            WisdomCard(w, "Daily dose of wisdom", "$n-day streak", w.ref in savedRefs, nav, { share(w) }, { toggle(w) })
                        }
                        "past" -> (0 until 7).forEach { i ->
                            val d = today.minusDays(i.toLong())
                            item(key = "past-$d") {
                                val w = pick(d)
                                WisdomCard(w, dayLabel(d, today), if (d.toString() in days) "Opened" else "Missed", w.ref in savedRefs, nav, { share(w) }, { toggle(w) })
                            }
                        }
                        else -> {
                            if (saved.isEmpty()) item { Muted("Nothing saved yet. Tap Save on a daily dose to keep it here.", Modifier.padding(vertical = 18.dp)) }
                            saved.forEach { s ->
                                item(key = "saved-${s.item.ref}") {
                                    val label = if (s.item.date.isNotEmpty()) "From " + runCatching { dayLabel(LocalDate.parse(s.item.date), today) }.getOrDefault(s.item.date) else "Saved"
                                    WisdomCard(s.item, label, null, true, nav, { share(s.item) }, { toggle(s.item) })
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun dayLabel(d: LocalDate, today: LocalDate): String = when (d) {
    today -> "Today"
    today.minusDays(1) -> "Yesterday"
    else -> d.format(DateTimeFormatter.ofPattern("EEE, MMM d", Locale.getDefault()))
}

@Composable
private fun WisdomCard(w: WisdomStore.Item, head: String, badge: String?, isSaved: Boolean, nav: Navigator, onShare: () -> Unit, onSave: () -> Unit) {
    val c = Bibley.colors
    val g = refGraph()
    Card {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(RefIcons.Lamp, null, tint = c.gold, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp))
            Eyebrow(head, Modifier.weight(1f))
            if (badge != null) Muted(badge)
        }
        Text("\u201c${w.text}\u201d", Modifier.padding(top = 8.dp), fontFamily = BibleyFonts.Fraunces, fontSize = 20.sp, lineHeight = 29.sp, color = c.ink, fontStyle = FontStyle.Normal)
        Text(w.ref + "  \u00b7 WEB", Modifier.padding(top = 8.dp).clickable {
            Regex("^(.+?)\\s+(\\d+):(\\d+)").find(w.ref)?.let { m -> VerseRef.parse("${m.groupValues[1]} ${m.groupValues[2]}:${m.groupValues[3]}")?.let { openVerse(g, nav, it) } }
        }, color = c.gold, style = MaterialTheme.typography.titleSmall)
        Column(Modifier.padding(top = 10.dp)) {
            Eyebrow("Reflection")
            Text(w.note, style = MaterialTheme.typography.bodyMedium)
        }
        Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            RefButton("Share", onClick = onShare)
            RefButton(if (isSaved) "Saved" else "Save", primary = isSaved, onClick = onSave)
        }
    }
}
