package com.bibley.feature.plans.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Playback
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.PlanLogic
import com.bibley.feature.plans.data.Progress
import com.bibley.feature.plans.data.RAgg
import com.bibley.feature.plans.data.RIndex
import com.bibley.feature.plans.data.RItem
import com.bibley.feature.plans.data.RListDay
import com.bibley.feature.plans.data.Recap
import com.bibley.feature.plans.data.RecapKeys
import com.bibley.feature.plans.data.RecapStory
import com.bibley.feature.plans.data.chKey
import com.bibley.feature.plans.ui.image.RecapImage
import kotlinx.coroutines.launch

/** Every key Recap reads, watched, so the screen follows web and native writes. */
@Composable
internal fun rememberRecapRaw(env: PlansEnv): Map<String, String?> {
    val m = LinkedHashMap<String, String?>()
    RecapKeys.ALL.forEach { k -> val v by env.watch(k); m[k] = v }
    return m
}

/** A TextMeasurer at 1 px per unit, for drawing images with [com.bibley.feature.plans.ui.image.Ctx2D]. */
@Composable
internal fun rememberPixelMeasurer(): TextMeasurer {
    val r = LocalFontFamilyResolver.current
    return remember(r) { TextMeasurer(r, Density(1f), LayoutDirection.Ltr) }
}

/** The Recap sheet (bibley-recap.js): Day / Week / Month / Year, the picker, Play, hymns, the views, Copy / Share image. */
@Composable
fun RecapScreen(nav: Navigator, args: Map<String, String>, env: PlansEnv = rememberPlansEnv()) {
    val toast = rememberToast(); val scope = rememberCoroutineScope(); val r = env.recap
    val raw = rememberRecapRaw(env)
    val ws = r.weekStart(raw[RecapKeys.PREF])
    val idx = remember(raw) { r.buildIndex(raw) }
    val today = r.today()
    var p by remember { mutableStateOf<Recap.Period?>(null) }
    var pick by remember { mutableStateOf(false) }
    var pickYear by remember { mutableStateOf(today.take(4)) }
    var story by remember { mutableStateOf<Recap.Period?>(null) }
    val measurer = rememberPixelMeasurer()
    LaunchedEffect(Unit) {
        r.notePlanDone(env.kv)
        val base = Recap.Period("day", today, r.weekOf(today, ws), r.monthOf(today), today.take(4))
        val tab = args["tab"]; val day = args["day"]?.takeIf { r.isDay(it) }
        var q = if (tab == null && day == null) r.defaultPeriod(r.buildIndex(r.load(env.kv)), ws) else base.copy(tab = tab ?: "day")
        if (day != null) q = q.copy(day = day, week = r.weekOf(day, ws), month = r.monthOf(day), year = day.take(4))
        args["month"]?.takeIf { Regex("^\\d{4}-\\d{2}$").matches(it) }?.let { q = q.copy(month = it, year = it.take(4)) }
        args["year"]?.takeIf { Regex("^\\d{4}$").matches(it) }?.let { q = q.copy(year = it) }
        p = q; pickYear = q.year
        if (args["story"] == "1") story = q
    }
    PlanPage("Recap", onBack = { nav.back() }, toast = toast) {
        val per = p ?: return@PlanPage
        val c = Bibley.colors
        val from = per.from(r); val to = per.to(r)
        fun canMove(dir: Int) = if (dir > 0) to < today else idx.first != null && from > idx.first
        fun move(dir: Int) {
            if (!canMove(dir)) return
            p = when (per.tab) { "day" -> per.copy(day = r.addDays(per.day, dir)); "week" -> per.copy(week = r.addDays(per.week, 7 * dir)); "year" -> per.copy(year = (per.year.toInt() + dir).toString())
                else -> per.copy(month = r.shiftMonth(per.month, dir)) }
            pick = false
        }
        fun showDay(d: String) { p = per.copy(tab = "day", day = d, week = r.weekOf(d, ws), month = r.monthOf(d), year = d.take(4)); pick = false }
        fun showMonth(m: String) { p = per.copy(tab = "month", month = m, year = m.take(4)); pick = false }
        val (main, sub) = r.labels(per, ws)
        val a = remember(idx, per) { r.aggregate(idx, from, to) }
        SegRow(listOf("day" to "Day", "week" to "Week", "month" to "Month", "year" to "Year"), per.tab) { p = per.copy(tab = it); pick = false }
        Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            val names = mapOf("day" to ("Previous day" to "Next day"), "week" to ("Previous week" to "Next week"), "month" to ("Previous month" to "Next month"), "year" to ("Previous year" to "Next year"))[per.tab]!!
            Arrow(PlanIcons.Prev, names.first, canMove(-1)) { move(-1) }
            Column(Modifier.weight(1f).clip(RoundedCornerShape(20.dp)).clickable(role = Role.Button) { pick = !pick; pickYear = if (per.tab == "month") per.month.take(4) else per.year }
                .padding(vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(main, color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 19.sp)
                if (sub.isNotEmpty()) Text(sub, color = c.inkSoft, fontSize = 12.sp, fontFamily = BibleyFonts.SourceSerif)
            }
            Arrow(PlanIcons.Next, names.second, canMove(1)) { move(1) }
        }
        if (pick) Picker(r, idx, per, pickYear, { pickYear = it }, env, onDay = { d -> if (per.tab == "day") showDay(d) else { p = per.copy(week = r.weekOf(d, ws), day = d); pick = false } },
            onMonth = ::showMonth, onYear = { y -> p = per.copy(tab = "year", year = y); pick = false })
        if (a.any) PlanButton("Play \u00b7 " + when (per.tab) { "day" -> main; "week" -> "Week"; "year" -> per.year; else -> main }, { story = per }, icon = PlanIcons.Play, primary = true, block = true)
        Playback.Hymns(Modifier.fillMaxWidth().padding(vertical = 8.dp))
        Column(Modifier.fillMaxWidth().pointerInput(per) {
            var dx = 0f
            detectHorizontalDragGestures(onDragStart = { dx = 0f }, onDragEnd = { if (kotlin.math.abs(dx) > 60) move(if (dx < 0) 1 else -1) }) { _, d -> dx += d }
        }) {
            RecapView(r, idx, per, a, ws, env, nav, onDay = ::showDay, onMonth = ::showMonth)
            RecapMore(r, a, per.tab, raw, env, nav)
        }
        Gap(10)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PlanButton("Copy", { toast.show(if (env.actions.copy(r.recapText(idx, per, ws))) "Recap copied" else "Couldn't copy") }, Modifier.weight(1f), icon = PlanIcons.Copy)
            if (a.any) PlanButton("Share image", { scope.launch { shareRecapImage(env, r, idx, per, measurer, c, toast) } }, Modifier.weight(1f), icon = PlanIcons.Image)
        }
        TextLink("How Recap counts") { nav.openWeb(WebScripts.tip("Recap counts")) }
    }
    story?.let { sp -> RecapStoryOverlay(env, nav, r, idx, sp, measurer, onClose = { story = null }, onToast = toast::show) }
}

internal suspend fun shareRecapImage(env: PlansEnv, r: Recap, idx: RIndex, per: Recap.Period, m: TextMeasurer, c: com.bibley.core.ui.BibleyColors, toast: ToastState) {
    val o = RecapStory.periodOf(r, per); val x = RecapStory.collect(r, idx, o)
    val favText = x.fav?.let { f -> f.q.ifEmpty { env.verseText(f.ref, "kjv") } } ?: ""
    val img = runCatching { RecapImage.render(r, x, favText, m, RecapImage.Theme.of(c)) }.getOrNull() ?: run { toast.show("Couldn't make the image"); return }
    val name = "bibley-recap-" + (if (o.tab == "year") o.from.take(4) else if (o.tab == "month") o.from.take(7) else o.from) + ".png"
    if (!env.actions.shareImage(img, name, "Bibley recap", "My Bibley recap: " + x.tt.short)) {
        toast.show(if (env.actions.saveImage(img, name)) "Recap image saved to Downloads" else "Couldn't make the image")
    }
}

@Composable
private fun Arrow(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, enabled: Boolean, onClick: () -> Unit) {
    val c = Bibley.colors
    Box(Modifier.size(40.dp).clip(CircleShape).border(1.dp, c.border, CircleShape).clickable(enabled = enabled, role = Role.Button, onClick = onClick)
        .semantics { contentDescription = label }, contentAlignment = Alignment.Center) {
        Icon(icon, null, tint = if (enabled) c.ink else c.inkSoft.copy(alpha = 0.35f), modifier = Modifier.size(18.dp))
    }
}

@Composable
private fun Picker(r: Recap, idx: RIndex, per: Recap.Period, pickYear: String, setYear: (String) -> Unit, env: PlansEnv, onDay: (String) -> Unit, onMonth: (String) -> Unit, onYear: (String) -> Unit) {
    val c = Bibley.colors; val today = r.today()
    PlanCard {
        when (per.tab) {
            "day", "week" -> { FieldLabel("Pick a day"); DateField(if (per.tab == "day") per.day else per.week, env.clock, "Pick a day", min = idx.first ?: today, max = today) { d -> if (r.isDay(d) && d <= today) onDay(d) } }
            "month" -> {
                val y = pickYear.toInt(); val cur = today.take(4).toInt(); val first = idx.first?.take(4)?.toInt() ?: cur
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Arrow(PlanIcons.Prev, "Previous year", y > first) { setYear((y - 1).toString()) }
                    Text("$y", Modifier.weight(1f), color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 17.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    Arrow(PlanIcons.Next, "Next year", y < cur) { setYear((y + 1).toString()) }
                }
                Gap(8)
                (1..12).chunked(4).forEach { row ->
                    Row(Modifier.fillMaxWidth().padding(bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        row.forEach { m ->
                            val mo = "$y-" + "%02d".format(m); val fut = r.monthStart(mo) > today; val ag = if (fut) null else r.aggregate(idx, r.monthStart(mo), r.monthEnd(mo))
                            val on = mo == per.month; val shape = RoundedCornerShape(20.dp)
                            Column(Modifier.weight(1f).clip(shape).background(if (on) c.gold.copy(alpha = 0.16f) else if (ag?.any == true) c.gold.copy(alpha = 0.06f) else Color.Transparent)
                                .border(1.dp, if (on) c.gold else c.border, shape).clickable(enabled = !fut, role = Role.Button) { onMonth(mo) }.padding(vertical = 6.dp),
                                horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(r.fmtDay("$mo-01", "MMM"), color = if (fut) c.inkSoft.copy(alpha = 0.4f) else c.ink, fontSize = 13.sp)
                                Text(if (ag != null && ag.read.isNotEmpty()) ag.read.size.toString() else if (ag?.any == true) "\u2713" else "", color = c.gold, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
            else -> {
                FieldLabel("Pick a year")
                val cur = today.take(4).toInt(); val first = idx.first?.take(4)?.toInt() ?: cur
                (cur downTo first).forEach { y ->
                    val ag = r.aggregate(idx, "$y-01-01", "$y-12-31")
                    if (y == cur || ag.any) Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(if ("$y" == per.year) c.gold.copy(alpha = 0.12f) else Color.Transparent)
                        .clickable { onYear("$y") }.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("$y", color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 16.sp); Spacer(Modifier.width(10.dp))
                        Muted(if (ag.any) Recap.plural(ag.read.size, "{n} chapter", "{n} chapters") + " \u00b7 " + Recap.plural(ag.active, "{n} day", "{n} days") else "Nothing recorded")
                    }
                }
            }
        }
    }
}

// ---- the views ----

@Composable
private fun RecapView(r: Recap, idx: RIndex, per: Recap.Period, a: RAgg, ws: Int, env: PlansEnv, nav: Navigator, onDay: (String) -> Unit, onMonth: (String) -> Unit) {
    val today = r.today(); val c = Bibley.colors
    val plansSnap = rememberPlansSnapshot(env)
    val planNow = PlanLogic.state(plansSnap)
    val openRef: (RItem) -> Unit = { x -> x.b?.let { b -> env.openReader(nav, b, x.c ?: 1, x.v) } }
    @Composable fun empty(title: String) {
        val isToday = if (per.tab == "day") per.day == today else per.to(r) >= today
        Column(Modifier.fillMaxWidth().padding(vertical = 18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(PlanIcons.OpenBook, null, tint = c.gold, modifier = Modifier.size(30.dp)); Gap(8)
            Text(title, color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 16.sp); Gap(4)
            Muted("Mark a chapter read, highlight a verse or write a note and it shows up here.", align = androidx.compose.ui.text.style.TextAlign.Center)
            if (isToday) { Gap(8); PlanButton("Continue reading", { nav.back() }, icon = PlanIcons.OpenBook, small = true) }
        }
    }
    when (per.tab) {
        "day" -> {
            val isToday = per.day == today
            if (!a.any) { empty(if (isToday) "Nothing recorded for today yet" else "Nothing recorded for this day"); if (isToday) StreakLine(r, idx); return }
            val s = if (isToday) r.currentStreak(idx) else null
            Headline(r, a, true); Lede(r.lede(idx, a, true, isToday))
            if (a.read.isNotEmpty() || a.openedOnly.isNotEmpty()) ChipFlow(Modifier.padding(vertical = 8.dp)) {
                a.readChs.sortedWith(compareBy({ it.first }, { it.second })).forEach { (b, cc) -> ChapterChip(Recap.refOf(b, cc), true) { env.openReader(nav, b, cc) } }
                a.openedOnly.take(12).forEach { (b, cc) -> ChapterChip(Recap.refOf(b, cc), false) { env.openReader(nav, b, cc) } }
            }
            Tiles(listOf(Tile(PlanIcons.OpenBook, "${a.read.size}", "Chapters read"), Tile(PlanIcons.Clock, Recap.durShort(a.secs), "Time in Bibley"), Tile(PlanIcons.Highlight, "${a.marks}", "Study marks"),
                if (s != null) Tile(PlanIcons.Flame, Recap.plural(s.n, "{n} day", "{n} days"), "Streak") else Tile(PlanIcons.Check, "${a.opened.size}", "Chapters opened")))
            val pl = if (isToday) planNow else null
            PlanCard {
                if (pl != null || a.plan.isNotEmpty()) RRing(if (pl != null) pl.pct.toDouble() else 0.0, if (pl != null) "${pl.pct}%" else "${a.plan.size}", pl?.def?.name ?: Recap.PLAN_NAMES[idx.planId] ?: "Reading plan",
                    listOf(if (pl != null) "Day ${pl.idx + 1} of ${pl.total}" else "", if (a.plan.isNotEmpty()) a.plan.sorted().joinToString(", ") { "Day $it completed" } else "").filter { it.isNotEmpty() }.joinToString(" \u00b7 "))
                Eyebrow("This week"); Gap(6)
                val wk = r.weekOf(per.day, ws); WeekSquares(r, r.aggregate(idx, wk, r.addDays(wk, 6)), per.day, onDay)
            }
            val ev = ArrayList<Pair<String, RItem>>()
            listOf("Highlighted" to a.hls, "Note" to a.notes, "Saved" to a.saved, "Liked" to a.likes, "Memorizing" to a.memAdded, "Practised" to a.memPr).forEach { (l, xs) -> xs.forEach { ev += l to it } }
            if (ev.isNotEmpty()) {
                Sec("Through the day")
                ev.sortedBy { it.second.t }.forEach { (l, x) ->
                    val q = Recap.quoteOf(x)
                    Row(Modifier.padding(vertical = 6.dp)) {
                        Text(java.text.SimpleDateFormat("h:mm a", java.util.Locale.getDefault()).apply { timeZone = env.clock.zone() }.format(x.t), Modifier.width(70.dp), color = c.gold, fontSize = 13.sp)
                        Column(Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) { Muted("$l \u00b7 "); RefLink(x, openRef) }
                            if (q.isNotEmpty()) Text("\u201c$q\u201d", color = c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif, fontStyle = FontStyle.Italic)
                            if (l == "Note" && !x.body.isNullOrEmpty()) Muted(x.body)
                        }
                    }
                }
            }
            StudySec(a); ExtrasSec(a)
        }
        "week" -> {
            if (!a.any) { empty("Nothing recorded this week"); Rhythm(r, idx, a, ws, onDay); return }
            val prev = r.aggregate(idx, r.addDays(per.week, -7), r.addDays(per.week, -1)).takeIf { it.any }
            Headline(r, a, false); Lede(r.lede(idx, a, false, false)); PeriodTiles(a, prev)
            PlanCard { PeriodRings(r, idx, a, prev, "week", planNow); WeekSquares(r, a, null, onDay) }
            Timeline(r, a, onDay); BooksTable(a, 3); KeptVerses(r, a, 4, openRef); StudySec(a); ExtrasSec(a); Rhythm(r, idx, a, ws, onDay)
        }
        "month" -> {
            val cal: @Composable () -> Unit = { PlanCard { MonthCal(r, a, ws, onDay) } }
            if (!a.any) { cal(); empty("Nothing recorded this month"); return }
            val pm = r.shiftMonth(per.month, -1); val prev = r.aggregate(idx, r.monthStart(pm), r.monthEnd(pm)).takeIf { it.any }
            Headline(r, a, false); Lede(r.lede(idx, a, false, false)); PeriodTiles(a, prev)
            PlanCard { PeriodRings(r, idx, a, prev, "month", planNow) }
            cal()
            Sec("Week by week")
            var w = r.weekOf(a.from, ws)
            while (w <= a.to) {
                val f = if (w < a.from) a.from else w; val t = if (r.addDays(w, 6) > a.to) a.to else r.addDays(w, 6)
                if (f > today) break
                val wa = r.aggregate(idx, f, t)
                Row(Modifier.fillMaxWidth().clickable { onDay(f) }.padding(vertical = 6.dp)) {
                    Text(f.takeLast(2).toInt().toString() + (if (f != t) "\u2013" + t.takeLast(2).toInt() else ""), Modifier.width(64.dp), color = if (wa.any) c.gold else c.inkSoft, fontSize = 14.sp, fontFamily = BibleyFonts.Fraunces)
                    Column(Modifier.weight(1f)) {
                        if (wa.any) {
                            Text(Recap.plural(wa.read.size, "{n} chapter", "{n} chapters") + " \u00b7 ${wa.active} of ${wa.total} active days", color = c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif)
                            if (wa.top.isNotEmpty()) Muted(wa.top.take(3).joinToString(" \u00b7 ") { (b, n) -> Recap.bookName(b) + " " + n })
                        } else Muted("Nothing recorded")
                    }
                }
                w = r.addDays(w, 7)
            }
            BooksTable(a, 5); KeptVerses(r, a, 6, openRef); StudySec(a); ExtrasSec(a)
        }
        else -> {
            val months = (1..12).map { m -> val mo = per.year + "-" + "%02d".format(m); Triple(mo, a.months[mo] ?: 0, r.monthStart(mo) > today) }
            val hi = maxOf(1, months.maxOf { it.second })
            val act = HashMap<String, Int>(); a.list.forEach { d -> if (d.active) act[d.day.take(7)] = (act[d.day.take(7)] ?: 0) + 1 }
            val bars: @Composable () -> Unit = {
                PlanCard {
                    Eyebrow("Month by month"); Gap(8)
                    Row(Modifier.fillMaxWidth().height(120.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        months.forEach { (mo, n, fut) ->
                            val ac = act[mo] ?: 0
                            Column(Modifier.weight(1f).fillMaxHeight().clickable(enabled = !fut) { onMonth(mo) }, horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(if (n > 0) "$n" else "", color = c.inkSoft, fontSize = 10.sp)
                                Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.BottomCenter) {
                                    val hpct = if (n > 0) maxOf(8, Math.round(n.toDouble() / hi * 100).toInt()) else if (ac > 0) 4 else 0
                                    if (hpct > 0) Box(Modifier.fillMaxWidth(0.7f).fillMaxHeight(hpct / 100f).clip(RoundedCornerShape(3.dp)).background(if (ac > 0) c.gold else c.gold.copy(alpha = 0.4f)))
                                }
                                Text(r.fmtDay("$mo-01", "MMMMM"), color = if (fut) c.inkSoft.copy(alpha = 0.4f) else c.inkSoft, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
            if (!a.any) { bars(); empty("Nothing recorded this year"); return }
            val py = (per.year.toInt() - 1).toString(); val prev = r.aggregate(idx, "$py-01-01", "$py-12-31").takeIf { it.any }
            Headline(r, a, false); Lede(r.lede(idx, a, false, false)); PeriodTiles(a, prev)
            PlanCard {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Box(Modifier.weight(1f)) { RRing(if (a.total > 0) a.active * 100.0 / a.total else 0.0, "${a.active}/${a.total}", "Active days", prev?.let { "${it.active} of ${it.total} \u00b7 $py" } ?: "") }
                    Box(Modifier.weight(1f)) { val v = a.verses; RRing(if (v != null) v * 100.0 / Recap.TOTAL_VERSES else 0.0, if (v != null) Recap.pctStr(v * 100.0 / Recap.TOTAL_VERSES) + "%" else "\u2013", "Verses read", v?.let { Progress.fmt(it) } ?: "") }
                }
            }
            bars(); BooksTable(a, 5); KeptVerses(r, a, 6, openRef); StudySec(a); ExtrasSec(a)
        }
    }
}

@Composable private fun Sec(title: String, small: String? = null) {
    Row(Modifier.padding(top = 14.dp, bottom = 6.dp), verticalAlignment = Alignment.Bottom) {
        Text(title, color = Bibley.colors.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 16.sp)
        if (small != null) { Spacer(Modifier.width(8.dp)); Muted(small) }
    }
}

@Composable private fun Headline(r: Recap, a: RAgg, isDay: Boolean) {
    val c = Bibley.colors
    Text(buildAnnotatedString { r.headline(a, isDay).forEach { (t, em) -> if (em) withStyle(SpanStyle(color = PlanColors.goldSoft(), fontStyle = FontStyle.Italic)) { append(t) } else append(t) } },
        Modifier.padding(top = 6.dp, bottom = 4.dp), color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 21.sp, lineHeight = 28.sp)
}

@Composable private fun Lede(t: String) { if (t.isNotEmpty()) Text(t, Modifier.padding(bottom = 8.dp), color = Bibley.colors.inkSoft, fontSize = 15.sp, lineHeight = 22.sp, fontFamily = BibleyFonts.SourceSerif) }

private data class Tile(val icon: androidx.compose.ui.graphics.vector.ImageVector, val n: String, val label: String, val delta: Int? = null)

@Composable private fun Tiles(ts: List<Tile>) {
    val c = Bibley.colors
    ts.chunked(2).forEach { row ->
        Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            row.forEach { t ->
                val shape = RoundedCornerShape(22.dp)
                Row(Modifier.weight(1f).clip(shape).border(1.dp, c.border, shape).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(t.icon, null, tint = c.gold, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(8.dp))
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(t.n, color = PlanColors.goldSoft(), fontFamily = BibleyFonts.Fraunces, fontSize = 18.sp)
                            if (t.delta != null && t.delta != 0) Text(" " + (if (t.delta > 0) "\u2191" else "\u2193") + kotlin.math.abs(t.delta), color = if (t.delta > 0) PlanColors.doneInk() else c.danger, fontSize = 12.sp)
                        }
                        Text(t.label, color = c.inkSoft, fontSize = 12.sp, fontFamily = BibleyFonts.SourceSerif)
                    }
                }
            }
            if (row.size == 1) Spacer(Modifier.weight(1f))
        }
    }
}

@Composable private fun PeriodTiles(a: RAgg, p: RAgg?) = Tiles(listOf(Tile(PlanIcons.OpenBook, "${a.read.size}", "Chapters read", p?.let { a.read.size - it.read.size }),
    Tile(PlanIcons.Clock, Recap.durShort(a.secs), "Time in Bibley"), Tile(PlanIcons.Flame, Recap.plural(a.best, "{n} day", "{n} days"), "Best streak"),
    Tile(PlanIcons.Highlight, "${a.marks}", "Study marks", p?.let { a.marks - it.marks })))

@Composable private fun RRing(pct: Double, big: String, label: String, sub: String) {
    val c = Bibley.colors
    Row(Modifier.padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(64.dp), contentAlignment = Alignment.Center) {
            Canvas(Modifier.size(64.dp)) {
                val sw = 7.dp.toPx(); val inset = sw / 2; val sz = Size(size.width - sw, size.height - sw)
                drawArc(c.border, 0f, 360f, false, Offset(inset, inset), sz, style = Stroke(sw))
                drawArc(c.gold, -90f, (360 * pct.coerceIn(0.0, 100.0) / 100).toFloat(), false, Offset(inset, inset), sz, style = Stroke(sw, cap = StrokeCap.Round))
            }
            Text(big, color = PlanColors.goldSoft(), fontFamily = BibleyFonts.Fraunces, fontSize = if (big.length > 5) 12.sp else 15.sp)
        }
        Spacer(Modifier.width(10.dp))
        Column { Text(label, color = c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif); if (sub.isNotEmpty()) Muted(sub) }
    }
}

@Composable private fun PeriodRings(r: Recap, idx: RIndex, a: RAgg, p: RAgg?, kind: String, planNow: com.bibley.feature.plans.data.PlanState?) {
    val pl = if (a.to >= r.today()) planNow else null
    RRing(if (a.total > 0) a.active * 100.0 / a.total else 0.0, "${a.active}/${a.total}", "Active days",
        p?.let { (if (kind == "week") "Last week: " else "Last month: ") + "${it.active} of ${it.total}" } ?: "")
    if (pl != null) RRing(pl.pct.toDouble(), "${pl.pct}%", "Reading plan", "Day ${pl.idx + 1} of ${pl.total}")
    else if (a.plan.isNotEmpty()) RRing(if (a.total > 0) a.plan.size * 100.0 / a.total else 0.0, "${a.plan.size}", "Plan days", idx.planId?.let { Recap.PLAN_NAMES[it] } ?: "")
}

@Composable private fun lvlColor(l: Int): Color { val g = Bibley.colors.gold; return when (l) { 0 -> Bibley.colors.border.copy(alpha = 0.5f); 1 -> g.copy(alpha = 0.18f); 2 -> g.copy(alpha = 0.4f); 3 -> g.copy(alpha = 0.7f); else -> g } }

@Composable private fun WeekSquares(r: Recap, a: RAgg, sel: String?, onDay: (String) -> Unit) {
    val c = Bibley.colors; val today = r.today()
    Row(Modifier.fillMaxWidth().padding(bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        a.list.forEach { d ->
            val l = r.lvlOf(d); val shape = RoundedCornerShape(20.dp)
            Column(Modifier.weight(1f).clip(shape).background(lvlColor(l)).border(if (d.day == sel || d.day == today) 1.5.dp else 0.dp, if (d.day == sel) c.ink else if (d.day == today) c.gold else Color.Transparent, shape)
                .clickable(enabled = !d.future) { onDay(d.day) }.semantics { contentDescription = r.dayTip(d) }.padding(vertical = 5.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(r.fmtDay(d.day, "EEE").take(1), color = if (l >= 3) c.onGold else c.inkSoft, fontSize = 10.sp)
                Text(if (d.n > 0) "${d.n}" else if (d.active) "\u2713" else "", color = if (l >= 3) c.onGold else c.ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                Text(d.day.takeLast(2).toInt().toString(), color = if (l >= 3) c.onGold else c.inkSoft, fontSize = 10.sp)
            }
        }
    }
}

@Composable private fun Timeline(r: Recap, a: RAgg, onDay: (String) -> Unit) {
    val c = Bibley.colors; val today = r.today()
    Sec("Day by day")
    a.list.filter { !it.future }.forEach { d ->
        val (read, meta) = r.dayLine(d)
        Row(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
            Column(Modifier.width(48.dp).clip(RoundedCornerShape(16.dp)).clickable { onDay(d.day) }, horizontalAlignment = Alignment.CenterHorizontally) {
                Text(r.fmtDay(d.day, "EEE"), color = c.inkSoft, fontSize = 11.sp)
                Text(d.day.takeLast(2).toInt().toString(), color = if (d.active) c.gold else c.inkSoft, fontSize = 17.sp, fontFamily = BibleyFonts.Fraunces, fontWeight = if (d.day == today) FontWeight.SemiBold else FontWeight.Normal)
            }
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                if (read != null) Text(read, color = if (read.startsWith("Also")) c.inkSoft else c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif)
                if (meta.isNotEmpty()) Muted(meta)
            }
        }
    }
}

@Composable private fun BooksTable(a: RAgg, max: Int) {
    if (a.top.isEmpty()) return
    val c = Bibley.colors; val hi = a.top[0].second; val tot = a.read.size
    Sec("Most read", Recap.plural(a.top.size, "{n} book", "{n} books"))
    a.top.take(max).forEach { (b, n) ->
        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(Recap.bookName(b) + if (b in a.finished) " \u2713" else "", Modifier.width(120.dp), color = c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif, maxLines = 1)
            GoldBar(maxOf(6, Math.round(n.toDouble() / hi * 100).toInt()), Modifier.weight(1f), 8.dp)
            Text("$n", Modifier.width(34.dp).padding(start = 6.dp), color = c.ink, fontSize = 13.sp)
            Text("${Math.round(n.toDouble() / tot * 100)}%", Modifier.width(40.dp), color = c.inkSoft, fontSize = 12.sp)
        }
    }
    if (a.finished.isNotEmpty()) Muted("\u2713 Finished: " + a.finished.joinToString(", ") { Recap.bookName(it) })
}

@Composable private fun RefLink(x: RItem, open: (RItem) -> Unit) {
    val c = Bibley.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        x.color?.let { col -> RecapStory.HL_HEX[col]?.let { Box(Modifier.size(9.dp).clip(CircleShape).background(Color(it))); Spacer(Modifier.width(4.dp)) } }
        Text(x.ref, Modifier.then(if (x.b != null) Modifier.clickable { open(x) } else Modifier), color = if (x.b != null) c.gold else c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif)
    }
}

@Composable private fun KeptVerses(r: Recap, a: RAgg, max: Int, open: (RItem) -> Unit) {
    val list = r.keptVerses(a, max); if (list.isEmpty()) return
    val c = Bibley.colors
    Sec("Verses you kept")
    list.forEach { x ->
        val q = Recap.quoteOf(x); val body = if (x.f == "notes") x.body else null
        val hl = x.color?.let { RecapStory.HL_HEX[it] }
        PlanCard(onClick = if (x.b != null) ({ open(x) }) else null) {
            if (q.isNotEmpty()) Text("\u201c$q\u201d", Modifier.then(if (hl != null) Modifier.background(Color(hl).copy(alpha = 0.3f)) else Modifier), color = c.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif, fontStyle = FontStyle.Italic)
            if (!body.isNullOrEmpty()) Muted(body)
            Row(verticalAlignment = Alignment.CenterVertically) { Text(x.ref, color = c.gold, fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp); Spacer(Modifier.width(8.dp)); Muted(r.KIND[x.f] ?: "") }
        }
    }
}

@Composable private fun StudySec(a: RAgg) {
    if (a.marks == 0 && a.plan.isEmpty() && a.openedOnly.isEmpty()) return
    val c = Bibley.colors
    Sec("Study", if (a.openedOnly.isNotEmpty()) Recap.plural(a.openedOnly.size, "{n} chapter opened", "{n} chapters opened") else null)
    val it = listOf(Triple(PlanIcons.Note, a.notes.size, "Notes"), Triple(PlanIcons.Highlight, a.hls.size, "Highlights"), Triple(PlanIcons.Mark, a.saved.size, "Saved verses"),
        Triple(PlanIcons.Heart, a.likes.size, "Liked verses"), Triple(PlanIcons.Brain, a.memAdded.size, "Memory verses"), Triple(PlanIcons.PlanDays, a.plan.size, "Plan days"))
    it.chunked(3).forEach { row ->
        Row(Modifier.fillMaxWidth().padding(bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            row.forEach { (ic, n, l) ->
                val alpha = if (n > 0) 1f else 0.45f; val shape = RoundedCornerShape(22.dp)
                Column(Modifier.weight(1f).clip(shape).border(1.dp, c.border, shape).padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(ic, null, tint = c.gold.copy(alpha = alpha), modifier = Modifier.size(18.dp))
                    Text("$n", color = c.ink.copy(alpha = alpha), fontFamily = BibleyFonts.Fraunces, fontSize = 17.sp)
                    Text(l, color = c.inkSoft.copy(alpha = alpha), fontSize = 11.sp, maxLines = 1)
                }
            }
        }
    }
}

@Composable private fun ExtrasSec(a: RAgg) {
    val l = ArrayList<Triple<androidx.compose.ui.graphics.vector.ImageVector, String, String>>()
    if (a.fo > 0 || a.fs >= 60) l += Triple(PlanIcons.OpenBook, "Church Fathers & Summa", listOf(if (a.fo > 0) Recap.plural(a.fo, "{n} section read", "{n} sections read") else "", if (a.fs >= 60) Recap.dur(a.fs) else "").filter { it.isNotEmpty() }.joinToString(" \u00b7 "))
    if (a.wr > 0) l += Triple(PlanIcons.Note, Recap.plural(a.wr, "{n} writing posted", "{n} writings posted"), "")
    if (a.im > 0) l += Triple(PlanIcons.Image, Recap.plural(a.im.toInt(), "{n} verse image made", "{n} verse images made"), "")
    a.pf.forEach { t -> val id = t.substringBefore("@"); l += Triple(PlanIcons.PlanDays, "Plan finished", Recap.PLAN_NAMES[id] ?: id) }
    if (l.isEmpty()) return
    val c = Bibley.colors
    Sec("Also")
    l.forEach { (ic, t, s) -> Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(ic, null, tint = c.gold, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
        Column { Text(t, color = c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif); if (s.isNotEmpty()) Muted(s) } } }
}

@Composable private fun Legend(left: String) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Muted(left, Modifier.weight(1f)); Muted("Less "); (0..4).forEach { Box(Modifier.padding(horizontal = 1.dp).size(10.dp).clip(RoundedCornerShape(2.dp)).background(lvlColor(it))) }; Muted(" More")
    }
}

@Composable private fun Rhythm(r: Recap, idx: RIndex, a: RAgg, ws: Int, onDay: (String) -> Unit) {
    val weeks = 18
    Sec("Last $weeks weeks")
    val end = r.addDays(r.weekOf(a.to, ws), 6); val start = r.addDays(r.weekOf(a.to, ws), -7 * (weeks - 1)); val h = r.aggregate(idx, start, end); val today = r.today()
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth()) {
        Column(Modifier.width(16.dp)) { (0 until 7).forEach { i -> Box(Modifier.height(14.dp)) { if (i % 2 == 0) Text(r.fmtDay(r.addDays(start, i), "EEE").take(1), color = c.inkSoft, fontSize = 9.sp) } } }
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            h.list.chunked(7).forEach { wk ->
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    wk.forEach { d ->
                        val inP = d.day >= a.from && d.day <= a.to
                        Box(Modifier.fillMaxWidth().height(12.dp).clip(RoundedCornerShape(2.dp)).background(if (d.future) Color.Transparent else lvlColor(r.lvlOf(d)))
                            .border(if (d.day == today) 1.dp else if (inP) 0.5.dp else 0.dp, if (d.day == today) c.ink else if (inP) c.gold else Color.Transparent, RoundedCornerShape(2.dp))
                            .clickable(enabled = !d.future) { onDay(d.day) }.semantics { contentDescription = r.dayTip(d) })
                    }
                }
            }
        }
    }
    Legend(r.fmtDay(start, "MMM d"))
}

@Composable private fun MonthCal(r: Recap, a: RAgg, ws: Int, onDay: (String) -> Unit) {
    val c = Bibley.colors; val today = r.today(); val lead = (r.clock.weekday(a.from) - ws + 7) % 7
    Eyebrow("Your month"); Gap(8)
    Row(Modifier.fillMaxWidth()) { (0 until 7).forEach { i -> Text(java.text.DateFormatSymbols.getInstance().shortWeekdays[((ws + i) % 7) + 1].take(1), Modifier.weight(1f), color = c.inkSoft, fontSize = 11.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center) } }
    val cells: List<RListDay?> = List(lead) { null } + a.list
    cells.chunked(7).forEach { row ->
        Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            row.forEach { d ->
                if (d == null) Spacer(Modifier.weight(1f).aspectRatio(1f)) else {
                    val l = r.lvlOf(d); val shape = RoundedCornerShape(16.dp)
                    Column(Modifier.weight(1f).aspectRatio(1f).clip(shape).background(if (d.future) Color.Transparent else lvlColor(l)).border(if (d.day == today) 1.5.dp else 0.dp, if (d.day == today) c.gold else Color.Transparent, shape)
                        .clickable(enabled = !d.future) { onDay(d.day) }.semantics { contentDescription = r.dayTip(d) }, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                        Text(d.day.takeLast(2).toInt().toString(), color = if (l >= 3) c.onGold else c.ink, fontSize = 12.sp)
                        if (d.n > 0) Text("${d.n}", color = if (l >= 3) c.onGold else c.gold, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
            repeat(7 - row.size) { Spacer(Modifier.weight(1f)) }
        }
    }
    Legend("Tap a day to see it.")
}

@Composable private fun StreakLine(r: Recap, idx: RIndex) {
    val s = r.currentStreak(idx); val c = Bibley.colors
    PlanCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(PlanIcons.Flame, null, tint = if (s.n > 0) (if (c.isDark) c.gold else Color(0xFFE8833A)) else c.inkSoft, modifier = Modifier.size(26.dp)); Spacer(Modifier.width(10.dp))
            Column {
                Text(if (s.n > 0) "${s.n}-day streak" else "No streak yet", color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 16.sp)
                Muted(if (s.n > 0) (if (s.today) "You read today" else "Read today to keep it going") else "Mark a chapter read to start one")
            }
        }
    }
}

/** "More from this …" (BibleyRecapMore in bibley-stats.js). */
@Composable
private fun RecapMore(r: Recap, a: RAgg, tab: String, raw: Map<String, String?>, env: PlansEnv, nav: Navigator) {
    val m = remember(a, raw[RecapKeys.FAST], raw[RecapKeys.HL_LABELS]) { RecapStory.more(r, a, raw[RecapKeys.FAST], raw[RecapKeys.HL_LABELS]) } ?: return
    val c = Bibley.colors
    Sec("More from this " + (mapOf("day" to "day", "week" to "week", "month" to "month", "year" to "year")[tab] ?: "period"))
    Tiles(listOf(Tile(PlanIcons.Clock, Recap.dur(m.secs), "time in Bibley" + (m.perDay?.let { " \u00b7 " + Recap.dur(it) + " a day" } ?: "")),
        Tile(PlanIcons.Note, "${m.notes}", "note" + (if (m.notes == 1) "" else "s") + " written"), Tile(PlanIcons.Highlight, "${m.hls}", "highlight" + (if (m.hls == 1) "" else "s")),
        Tile(PlanIcons.Flame, "${m.fasts}", "fast" + (if (m.fasts == 1) "" else "s"))))
    if (m.colors.isNotEmpty()) ChipFlow { m.colors.forEach { (col, label, n) ->
        Row(Modifier.clip(RoundedCornerShape(999.dp)).border(1.dp, c.border, RoundedCornerShape(999.dp)).padding(horizontal = 10.dp, vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(10.dp).clip(CircleShape).background(Color(RecapStory.HL_HEX[col] ?: 0xFFCCCCCC))); Spacer(Modifier.width(6.dp))
            Text(label, color = c.ink, fontSize = 13.sp); Spacer(Modifier.width(4.dp)); Text("$n", color = c.inkSoft, fontSize = 12.sp)
        } } }
    if (m.top.isNotEmpty()) {
        Sec("Top verses")
        m.top.forEach { x -> PlanCard(onClick = { x.b?.let { b -> env.openReader(nav, b, x.c ?: 1, x.v) } }) {
            Text(x.ref, color = c.gold, fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp); if (x.q.isNotEmpty()) Muted(x.q) } }
    }
    if (m.themes.isNotEmpty() || m.genres.isNotEmpty()) {
        Sec("Themes")
        ChipFlow { m.themes.forEach { ToggleChip(it, false) {} }; m.genres.forEach { ToggleChip("Read most: $it", false) {} } }
    }
}

/** Recap on Today (renderToday): this week's dots and "Your recap"; the story rows card (BibleyRecapStory.renderToday). */
@Composable
internal fun RecapTodayDots(nav: Navigator, env: PlansEnv) {
    val r = env.recap; val raw = rememberRecapRaw(env); val ws = r.weekStart(raw[RecapKeys.PREF])
    val idx = remember(raw) { r.buildIndex(raw) }; val today = r.today(); val w = r.weekOf(today, ws); val a = remember(idx) { r.aggregate(idx, w, r.addDays(w, 6)) }
    val c = Bibley.colors
    Gap(12)
    androidx.compose.material3.HorizontalDivider(color = c.border)
    Gap(12)
    Row(verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).padding(end = 12.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            a.list.forEach { d -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.size(12.dp).clip(CircleShape).background(if (d.active) c.gold else Color.Transparent).border(1.dp, if (d.day == today) c.gold else c.border, CircleShape))
                Text(r.fmtDay(d.day, "EEE").take(1), color = if (d.future) c.inkSoft.copy(alpha = 0.4f) else c.inkSoft, fontSize = 10.sp)
            } }
        }
        PlanButton("Your recap", { nav.open(PlanRoutes.RECAP, mapOf("tab" to "week")) }, icon = PlanIcons.Recap, small = true)
    }
}

@Composable
internal fun RecapStoryTodayCard(nav: Navigator, env: PlansEnv) {
    val r = env.recap; val raw = rememberRecapRaw(env)
    if (!RecapStory.todayOn(raw[RecapKeys.PREF])) return
    val ws = r.weekStart(raw[RecapKeys.PREF]); val idx = remember(raw) { r.buildIndex(raw) }
    val rows = remember(idx) { RecapStory.todayRows(r, idx, ws) }
    if (rows.isEmpty()) return
    val c = Bibley.colors
    PlanCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Eyebrow("Recap", modifier = Modifier.weight(1f))
            TextLink("See all") { val p = rows[0].p; nav.open(PlanRoutes.RECAP, mapOf("tab" to p.tab, "day" to p.day, "month" to p.month, "year" to p.year)) }
        }
        rows.forEach { row ->
            Row(Modifier.fillMaxWidth().padding(top = 8.dp).clip(RoundedCornerShape(22.dp)).border(1.dp, if (row.strong) c.gold else c.border, RoundedCornerShape(22.dp))
                .clickable { nav.open(PlanRoutes.RECAP, mapOf("tab" to row.p.tab, "day" to row.p.day, "month" to row.p.month, "year" to row.p.year, "story" to "1")) }
                .padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(PlanIcons.named(row.icon), null, tint = c.gold, modifier = Modifier.size(22.dp)); Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) { Text(row.title, color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp); Muted(row.sub) }
                Icon(PlanIcons.Play, "Play", tint = c.gold, modifier = Modifier.size(18.dp))
            }
        }
    }
}

