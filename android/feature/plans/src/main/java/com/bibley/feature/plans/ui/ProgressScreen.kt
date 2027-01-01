package com.bibley.feature.plans.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.Progress
import com.bibley.feature.plans.data.ProgressMarks
import kotlinx.coroutines.launch

/** The Reading progress screen (bibley-progress.js): home, "Mark what I've read", a book's chapters, a chapter's verses. */
@Composable
fun ProgressScreen(nav: Navigator, args: Map<String, String>, env: PlansEnv = rememberPlansEnv()) {
    val toast = rememberToast(); val scope = rememberCoroutineScope()
    val prog by env.watch(PlanKeys.PROGRESS); val read by env.watch(PlanKeys.READ); val log by env.watch(ProgressMarks.DAYLOG)
    val prefs by env.watchLoaded(PlanKeys.PROGRESS_PREFS)
    val startBook = args["book"]?.toIntOrNull()?.takeIf { it in 0 until 66 }
    var view by remember { mutableStateOf(if (startBook != null) (if (args["chapter"]?.toIntOrNull() != null) "chapter" else "book") else if (args["mark"] == "1") "mark" else "home") }
    var tab by remember { mutableStateOf(if ((startBook ?: 0) >= ProgressMarks.OT_N) "nt" else "ot") }
    var b by remember { mutableStateOf(startBook ?: 0) }
    var ch by remember { mutableStateOf(args["chapter"]?.toIntOrNull()?.takeIf { startBook != null && it in 1..Progress.VC[startBook].size } ?: 1) }
    var from by remember { mutableStateOf("mark") }
    var mode by remember { mutableStateOf("mark") }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val s = remember(prog, read) { ProgressMarks.snap(prog, read) }
    val st = remember(prog, read) { Progress.stats(prog, read) }
    val books = remember(s) { ProgressMarks.books(s) }
    fun backView() { when (view) { "chapter" -> view = "book"; "book" -> view = from; "mark" -> view = "home"; else -> nav.back() } }

    PlanPage(if (view == "home") "Reading progress" else ProgressMarks.MARK_T, onBack = { if (view == "home") nav.back() else backView() }, toast = toast) {
        if (prefs != null && !Progress.visible(prefs!!.value)) { Muted("Reading progress is off in Settings"); return@PlanPage }
        val c = Bibley.colors
        @Composable fun sub(title: String, subt: String) {
            Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(38.dp).clip(CircleShape).clickable(role = Role.Button) { backView() }.semantics { contentDescription = "Back" }, contentAlignment = Alignment.Center) {
                    Icon(PlanIcons.Prev, null, tint = c.ink, modifier = Modifier.size(20.dp)) }
                Spacer(Modifier.width(6.dp))
                Column { Text(title, color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 17.sp); Muted(subt) }
            }
        }
        @Composable fun bar(p: Double, modifier: Modifier = Modifier) = GoldBar(minOf(100.0, p).toInt().let { if (p > 0 && it == 0) 1 else it }, modifier, 6.dp)
        @Composable fun tabs() = SegRow(listOf("ot" to "Old Testament", "nt" to "New Testament"), tab) { tab = it }
        @Composable fun bookList(withChk: Boolean) {
            tabs(); Gap(6)
            var last = ""
            books.forEach { x ->
                if ((tab == "ot") != (x.b < ProgressMarks.OT_N)) return@forEach
                val g = ProgressMarks.GROUPS[Books[x.b].group] ?: ""
                if (g != last) { last = g; Text(g.uppercase(), Modifier.padding(top = 12.dp, bottom = 4.dp), color = c.gold, fontSize = 11.sp, letterSpacing = 1.5.sp, fontFamily = BibleyFonts.Fraunces) }
                val full = x.v >= x.of
                Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (withChk) {
                        Box(Modifier.size(30.dp).clip(CircleShape).background(if (full) c.gold else if (x.v > 0) c.gold.copy(alpha = 0.25f) else Color.Transparent)
                            .border(1.5.dp, if (x.v > 0) c.gold else c.border, CircleShape).clickable(role = Role.Checkbox) {
                                val name = PlanMakerNames.bname(x.b)
                                if (full) {
                                    val un = { scope.launch { env.progress.setBook(x.b, false); toast.show("$name marked not read") }; Unit }
                                    if (x.chs > 1) ask = Ask("Mark as not read?", "Mark $name as not read?", "Mark not read", onOk = un) else un()
                                } else scope.launch { env.progress.setBook(x.b, true); toast.show("$name marked read \u2713") }
                            }.semantics { contentDescription = PlanMakerNames.bname(x.b) + if (full) " read" else " not read" }, contentAlignment = Alignment.Center) {
                            if (x.v > 0) Icon(PlanIcons.Check, null, tint = if (full) c.onGold else c.gold, modifier = Modifier.size(16.dp))
                        }
                        Spacer(Modifier.width(10.dp))
                    }
                    Row(Modifier.weight(1f).clip(RoundedCornerShape(20.dp)).clickable(role = Role.Button) { from = if (view == "home") "home" else "mark"; b = x.b; view = "book" }
                        .padding(vertical = 8.dp, horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(PlanMakerNames.bname(x.b), color = c.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif)
                            Text((if (x.ch > 0) "${x.ch} of " else "") + x.chs + (if (x.chs == 1) " chapter" else " chapters") + (if (x.part > 0) " \u00b7 ${x.part} part" else ""),
                                color = c.inkSoft, fontSize = 12.sp, fontFamily = BibleyFonts.SourceSerif)
                        }
                        bar(x.pct, Modifier.width(70.dp)); Spacer(Modifier.width(8.dp))
                        Text(Progress.pctWhole(x.pct), Modifier.width(38.dp), color = c.inkSoft, fontSize = 12.sp)
                        Icon(PlanIcons.Chevron, null, tint = c.inkSoft, modifier = Modifier.size(14.dp))
                    }
                }
            }
        }
        when (view) {
            "home" -> {
                val opened = remember(s, log) { ProgressMarks.openedNotRead(s, log) }
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 8.dp)) {
                    Box(contentAlignment = Alignment.Center) { Ring(st.pct, 132.dp, 11.dp); Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(Progress.pctText(st.pct), color = PlanColors.goldSoft(), fontSize = 28.sp, fontFamily = BibleyFonts.Fraunces); Muted("read") } }
                    Spacer(Modifier.width(16.dp))
                    Column {
                        Text(if (st.pct >= 100) "You've read the whole Bible" else "of the Bible read", color = c.ink, fontSize = 17.sp, fontFamily = BibleyFonts.Fraunces)
                        Muted(Progress.fmt(st.ch) + " of " + Progress.fmt(st.chOf) + " chapters" + (if (st.part > 0) " \u00b7 ${st.part} part read" else ""))
                        Muted(Progress.fmt(st.v) + " of " + Progress.fmt(st.of) + " verses")
                    }
                }
                Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    listOf(Triple("ot", "Old Testament", st.ot), Triple("nt", "New Testament", st.nt)).forEach { (k, t, x) ->
                        val shape = RoundedCornerShape(24.dp)
                        Column(Modifier.weight(1f).clip(shape).border(1.dp, if (tab == k) c.gold else c.border, shape).background(if (tab == k) c.gold.copy(alpha = 0.08f) else Color.Transparent)
                            .clickable(role = Role.Tab) { tab = k }.padding(12.dp)) {
                            Text(t, color = c.inkSoft, fontSize = 12.sp, fontFamily = BibleyFonts.SourceSerif)
                            Text(Progress.pctText(x.pct), color = PlanColors.goldSoft(), fontSize = 22.sp, fontFamily = BibleyFonts.Fraunces)
                            bar(x.pct); Gap(4)
                            Text(Progress.fmt(x.ch) + " of " + Progress.fmt(x.chOf) + " chapters", color = c.inkSoft, fontSize = 12.sp)
                        }
                    }
                }
                RowCard(ProgressMarks.MARK_T, ProgressMarks.MARK_S, onClick = { view = "mark" }, highlighted = true) { Icon(PlanIcons.Check, null, tint = c.gold, modifier = Modifier.size(22.dp)) }
                if (opened.isNotEmpty()) {
                    PlanCard(Modifier.padding(top = 10.dp)) {
                        Text("You opened ${opened.size}" + (if (opened.size == 1) " chapter" else " chapters") + " you haven't marked read.", color = c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif)
                        Gap(8)
                        PlanButton("Mark read", {
                            val names = opened.take(8).joinToString(", ") { (bb, cc) -> ProgressMarks.chName(bb, cc) } + (if (opened.size > 8) " and ${opened.size - 8} more" else "")
                            ask = Ask("Mark these as read?", names, "Mark read", onOk = { scope.launch { env.progress.markRead(opened); toast.show("${opened.size}" + (if (opened.size == 1) " chapter" else " chapters") + " marked read \u2713") } })
                        }, icon = PlanIcons.Check, small = true)
                    }
                }
                Text("BOOKS", Modifier.padding(top = 16.dp, bottom = 6.dp), color = c.gold, fontSize = 11.sp, letterSpacing = 1.5.sp, fontFamily = BibleyFonts.Fraunces)
                bookList(false)
                Gap(14)
                TextLink("How progress is counted") { nav.openWeb(WebScripts.tip("progress is counted")) }
            }
            "mark" -> {
                sub("Read outside the app", ProgressMarks.MARK_S)
                Row(verticalAlignment = Alignment.CenterVertically) { bar(st.pct, Modifier.weight(1f)); Spacer(Modifier.width(10.dp)); Muted(Progress.pctText(st.pct) + " of the Bible read") }
                Gap(8); Muted("Tap the circle to mark a whole book. Tap a book to pick chapters or verses."); Gap(6)
                bookList(true)
            }
            "book" -> {
                val n = Progress.VC[b].size
                var bv = 0; var bc = 0; val states = (1..n).map { cc -> ProgressMarks.chState(s, b, cc).also { bv += it.n; if (it.full) bc++ } }
                val p = Progress.pct(bv, ProgressMarks.bookVerses(b))
                sub(PlanMakerNames.bname(b), Progress.pctWhole(p) + " \u00b7 $bc of $n" + (if (n == 1) " chapter" else " chapters"))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PlanButton("Mark all", { scope.launch { env.progress.setBook(b, true); toast.show(PlanMakerNames.bname(b) + " marked read \u2713") } }, icon = PlanIcons.All, small = true)
                    PlanButton("Clear", {
                        val clr = { scope.launch { env.progress.setBook(b, false) }; Unit }
                        if (bv > 0) ask = Ask("Clear marks?", "Clear every mark in ${PlanMakerNames.bname(b)}?", "Clear", onOk = clr) else clr()
                    }, icon = PlanIcons.Close, small = true)
                }
                Gap(10)
                SegRow(listOf("mark" to "Chapters", "verses" to "Verses"), mode) { mode = it }
                Gap(6); Muted(if (mode == "verses") "Tap a chapter to pick the verses you've read." else "Tap a chapter to mark it read. Hold it to pick verses."); Gap(8)
                Grid(states.mapIndexed { i, x -> Cell((i + 1).toString(), x.full, if (x.part) x.n.toFloat() / x.of else 0f,
                    ProgressMarks.chName(b, i + 1) + if (x.full) ", read" else if (x.part) ", ${x.n} of ${x.of} verses" else ", not read") },
                    onTap = { i -> if (mode == "verses") { ch = i + 1; view = "chapter" } else scope.launch { env.progress.setChapter(b, i + 1, !states[i].full) } },
                    onHold = { i -> ch = i + 1; view = "chapter" })
                Gap(10)
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    listOf(Triple("Read", c.gold, 1f), Triple("Part read", c.gold.copy(alpha = 0.35f), 1f), Triple("Not yet", Color.Transparent, 1f)).forEach { (t, col, _) ->
                        Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.size(12.dp).clip(RoundedCornerShape(3.dp)).background(col).border(1.dp, c.border, RoundedCornerShape(3.dp))); Spacer(Modifier.width(5.dp)); Muted(t) }
                    }
                }
            }
            "chapter" -> {
                val x = ProgressMarks.chState(s, b, ch)
                val bits = if (x.full) IntArray(x.of) { 1 } else x.bits ?: IntArray(x.of)
                sub(ProgressMarks.chName(b, ch), (if (x.full) "Read \u00b7 " else if (x.n > 0) "Part read \u00b7 " else "") + "${x.n} of ${x.of} verses")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PlanButton("Mark all", { scope.launch { env.progress.setChapter(b, ch, true) } }, icon = PlanIcons.All, small = true)
                    PlanButton("Clear", { scope.launch { env.progress.setChapter(b, ch, false) } }, icon = PlanIcons.Close, small = true)
                    PlanButton("Open", { env.openReader(nav, b, ch) }, icon = PlanIcons.OpenBook, small = true)
                }
                Gap(8)
                Muted("Tap the verses you've read." + when (x.src) { "reader" -> " This chapter is marked read in the reader."; "group" -> " Marked done in a reading group."; else -> "" })
                Gap(8)
                Grid((1..x.of).map { v -> Cell(v.toString(), bits[v - 1] != 0, 0f, "Verse $v") }, onTap = { i -> scope.launch { env.progress.toggleVerse(b, ch, i + 1) } }, onHold = null)
            }
        }
    }
    ask?.let { a -> BibleyDialog(a.title, a.message, confirmLabel = a.ok, dismissLabel = a.cancel, danger = a.ok == "Clear", onConfirm = { ask = null; a.onOk() }, onDismiss = { ask = null; a.onCancel() }) }
}

internal object PlanMakerNames { fun bname(b: Int) = Books[b].displayName }

private data class Cell(val label: String, val full: Boolean, val part: Float, val desc: String)

@OptIn(ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
private fun Grid(cells: List<Cell>, onTap: (Int) -> Unit, onHold: ((Int) -> Unit)?) {
    val c = Bibley.colors; val haptic = LocalHapticFeedback.current
    FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        cells.forEachIndexed { i, x ->
            val shape = RoundedCornerShape(16.dp)
            Box(Modifier.size(44.dp).clip(shape).background(if (x.full) c.action else Color.Transparent).border(1.dp, if (x.full || x.part > 0) c.action else c.border, shape)
                .combinedClickable(onClick = { onTap(i) }, onLongClick = onHold?.let { h -> { haptic.performHapticFeedback(HapticFeedbackType.LongPress); h(i) } })
                .semantics { contentDescription = x.desc }, contentAlignment = Alignment.Center) {
                if (x.part > 0) Box(Modifier.fillMaxWidth().fillMaxHeight(x.part).align(Alignment.BottomCenter).background(c.gold.copy(alpha = 0.35f)))
                Text(x.label, color = if (x.full) c.onGold else c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif, fontWeight = if (x.full) FontWeight.SemiBold else FontWeight.Normal)
            }
        }
    }
}
