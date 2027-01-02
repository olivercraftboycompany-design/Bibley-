package com.bibley.feature.plans.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.plans.data.Days
import com.bibley.feature.plans.data.PlanCatalog
import com.bibley.feature.plans.data.PlanCfg
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.PlanLogic
import com.bibley.feature.plans.data.PlanMaker
import com.bibley.feature.plans.data.PlansJson
import com.bibley.feature.plans.data.Progress
import com.bibley.feature.plans.data.objOf
import com.bibley.feature.plans.data.truthy
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject

/** Leaves the plan screens the way the web's P.open() returns to Plans: back [pop] screens, with a toast there. */
private fun done(nav: Navigator, pop: Int, toast: String?) { if (toast != null) PendingToast.set(toast); repeat(maxOf(1, pop)) { nav.back() } }

/** The builder (bibley-planmaker.js open / drawBuilder): Ask AI, name, what to read, pace, start, rest days, preview. */
@Composable
fun PlanMakerScreen(nav: Navigator, args: Map<String, String>, env: PlansEnv = rememberPlansEnv()) {
    val toast = rememberToast(); val scope = rememberCoroutineScope(); val clock = env.clock
    val snap = rememberPlansSnapshot(env)
    val pop = args["pop"]?.toIntOrNull() ?: 1
    var editing by remember { mutableStateOf<JsonObject?>(null) }
    var cfg by remember { mutableStateOf<PlanCfg?>(null) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    LaunchedEffect(Unit) {
        val id = args["id"]
        val rec = id?.let { i -> PlanMaker.list(env.kv.get(PlanKeys.MY_PLANS)).firstOrNull { PlanMaker.idOf(it) == i } }
        var c = if (rec != null) { editing = rec; PlanMaker.cfgFor(rec, clock) }
            else args["cfg"]?.let { runCatching { PlanCfg.fromJson(objOf(it), clock) }.getOrNull() } ?: PlanCfg.def(clock)
        if (!Days.isDay(c.start) || (c.start < clock.day() && rec == null)) c = c.copy(start = clock.day())
        cfg = c
    }
    val title = if (args["id"] != null) "Edit plan" else "Make your own plan"
    PlanPage(title, onBack = { nav.back() }, toast = toast) {
        val c0 = cfg ?: return@PlanPage
        var aiq by remember { mutableStateOf(args["aiq"] ?: "") }
        var aiMsg by remember { mutableStateOf("Every reference is checked against the KJV. You can edit the plan before saving.") }
        var aiErr by remember { mutableStateOf(false) }
        var busy by remember { mutableStateOf(false) }
        var shown by remember { mutableStateOf(c0) }
        LaunchedEffect(c0) { delay(140); shown = c0 }
        val b = remember(shown) { PlanMaker.build(shown, clock) }
        fun set(f: (PlanCfg) -> PlanCfg) { cfg = f(cfg!!) }
        fun runAI() {
            val q = aiq.trim(); if (q.isEmpty() || busy) return
            busy = true; aiMsg = "Asking the AI and checking every reference\u2026"; aiErr = false
            scope.launch {
                try {
                    val r = PlanMaker.aiBuild(q, env.ai)
                    set { it.copy(src = "daylist", daylist = r.daylist, name = if (it.name.isEmpty() || editing == null) r.name.ifEmpty { PlanMaker.clip(q, 60) } else it.name, ai = q) }
                    aiMsg = "Built ${r.days.size} days" + (if (r.dropped > 0) ", dropped ${r.dropped} reference" + (if (r.dropped == 1) "" else "s") + " that aren't in the KJV" else "") + ". Edit below, then save."
                } catch (e: Exception) { aiMsg = PlanMaker.aiErr(e); aiErr = true } finally { busy = false }
            }
        }
        fun doSave(startIt: Boolean) = scope.launch {
            var c = cfg!!; val bb = PlanMaker.build(c, clock)
            if (bb.days.isEmpty()) { toast.show("Nothing to read yet"); return@launch }
            if (c.name.isBlank()) { c = c.copy(name = PlanMaker.defaultName(c, bb)); cfg = c }
            val rec = PlanMaker.save(env.kv, PlanMaker.toRecord(c, bb, editing, clock))
            val act = PlanLogic.state(env.plans.snapshot()); val isActive = act != null && act.def.id == PlanMaker.idOf(rec)
            if (editing != null) {
                editing = rec; val msg = if (isActive) "Plan saved. Your progress is kept." else "Plan saved"
                if (!isActive && startIt) ask = Ask("Start plan?", "Start this plan now?", "Start", "Not now",
                    onOk = { scope.launch { done(nav, pop, env.plans.start(PlanMaker.idOf(rec)) ?: msg) } }, onCancel = { done(nav, pop, msg) })
                else done(nav, pop, msg)
                return@launch
            }
            if (startIt) {
                val cur = act
                if (cur != null && cur.def.id != PlanMaker.idOf(rec)) {
                    ask = Ask("Switch reading plan?", "Start \"${rec.str("name")}\" now? Your current plan's progress is kept so you can resume it later.", "Switch plan", "Just save",
                        onOk = { scope.launch { done(nav, pop, env.plans.start(PlanMaker.idOf(rec))) } }, onCancel = { done(nav, pop, "Saved to My plans") })
                    return@launch
                }
                done(nav, pop, env.plans.start(PlanMaker.idOf(rec)))
            } else done(nav, pop, "Saved to My plans")
        }
        val c = c0; val wd = PlanMaker.wdays(c)

        PlanCard {
            Eyebrow("Ask AI to build it")
            Gap(8)
            Row(verticalAlignment = Alignment.CenterVertically) {
                BibleyField(aiq, { aiq = it.take(400) }, "30 days on prayer \u00b7 Paul's letters in a month", Modifier.weight(1f), onDone = { runAI() })
                Spacer(Modifier.width(8.dp))
                PlanButton(if (busy) "Building\u2026" else "Build", { runAI() }, primary = true, enabled = !busy)
            }
            Gap(6)
            Text(aiMsg, color = if (aiErr) Bibley.colors.danger else Bibley.colors.inkSoft, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif)
            Gap(8)
            PlanButton("Help me build a plan", { nav.open(PlanRoutes.PLAN_QUIZ) }, small = true)
        }
        FieldLabel("Plan name")
        BibleyField(c.name, { v -> set { it.copy(name = v.take(60)) } }, "My reading plan", Modifier.fillMaxWidth())
        FieldLabel("What to read")
        ChipFlow { PlanMaker.SOURCES.forEach { (k, t) -> ToggleChip(t, c.src == k) { set { it.copy(src = k) } } } }
        Gap(10)
        when (c.src) {
            "books" -> BooksPicker(c.books) { v -> set { it.copy(books = v) } }
            "passages" -> { BibleyField(c.passages, { v -> set { it.copy(passages = v) } }, "John 1-5, Romans 8, Psalm 23, Matthew 5:1-12", Modifier.fillMaxWidth(), minLines = 3)
                Gap(6); Muted("Books, chapters (John 1-5) or verses (Matthew 5:1-12), separated by commas. They are shared out over the days in this order.") }
            "daylist" -> { BibleyField(c.daylist, { v -> set { it.copy(daylist = v) } }, "DAY 1: Ask | Matthew 6:5-15\nDAY 2: Keep asking | Luke 11:1-13; Psalm 5", Modifier.fillMaxWidth(), minLines = 8)
                Gap(6); Muted("One line per day: DAY 1: title | John 1; Psalm 23 (the title is optional). Paste a plan someone shared here too.") }
            "mix" -> { Muted("Each day gets some of every part you pick, like one Old Testament + one New Testament chapter + one psalm."); Gap(6)
                ChipFlow { PlanMaker.TRACKS.forEach { (k, n) -> ToggleChip(n, k in c.tracks) { set { it.copy(tracks = if (k in it.tracks) it.tracks - k else it.tracks + k) } } } } }
        }
        if (c.src != "daylist") {
            FieldLabel("Pace")
            SegRow(listOf("days" to "Days", "cpd" to "Chapters a day", "end" to "End date"), c.pace) { p ->
                set { if (p == "end" && !Days.isDay(it.end)) it.copy(pace = p, end = clock.addDays(it.start.ifEmpty { clock.day() }, 29)) else it.copy(pace = p) }
            }
            Gap(8)
            when (c.pace) {
                "days" -> { Row(verticalAlignment = Alignment.CenterVertically) { NumberField(num(c.days, 30.0), { v -> set { it.copy(days = v.toDoubleOrNull() ?: Double.NaN) } }); Spacer(Modifier.width(8.dp)); Muted("reading days") }
                    Gap(6); ChipFlow { listOf(7, 30, 90, 180, 365).forEach { n -> ToggleChip("$n", false) { set { it.copy(days = n.toDouble()) } } } } }
                "cpd" -> { Row(verticalAlignment = Alignment.CenterVertically) { NumberField(num(c.cpd, 3.0), { v -> set { it.copy(cpd = v.toDoubleOrNull() ?: Double.NaN) } }); Spacer(Modifier.width(8.dp)); Muted(if (c.src == "mix") "of each part a day" else "chapters a day") }
                    Gap(6); ChipFlow { listOf(1, 2, 3, 4, 5).forEach { n -> ToggleChip("$n", false) { set { it.copy(cpd = n.toDouble()) } } } } }
                else -> Row(verticalAlignment = Alignment.CenterVertically) { Muted("Finish by"); Spacer(Modifier.width(8.dp))
                    DateField(c.end.ifEmpty { clock.addDays(c.start.ifEmpty { clock.day() }, 29) }, clock, "Finish by") { d -> set { it.copy(end = d) } } }
            }
        }
        FieldLabel("Start")
        DateField(c.start, clock, "Start", min = if (editing == null) clock.day() else null) { d -> set { it.copy(start = if (Days.isDay(d)) d else clock.day()) } }
        FieldLabel("Read on")
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            PlanMaker.ALLWD.forEach { i ->
                val on = i in wd; val cc = Bibley.colors
                Box(Modifier.size(38.dp).clip(CircleShape).background(if (on) cc.gold else Color.Transparent).border(1.dp, if (on) cc.gold else cc.border, CircleShape)
                    .clickable(role = Role.Checkbox) {
                        if (on && wd.size == 1) { toast.show("Keep at least one reading day"); return@clickable }
                        set { it.copy(weekdays = if (on) wd - i else (wd + i).sorted()) }
                    }, contentAlignment = Alignment.Center) {
                    Text(PlanMaker.WD1[i], color = if (on) cc.onGold else cc.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold)
                }
            }
        }
        Gap(6)
        Muted(if (wd.size == 7) "Every day" else "${7 - wd.size} rest day" + (if (7 - wd.size == 1) "" else "s") + " a week (" + PlanMaker.ALLWD.filter { it !in wd }.joinToString(", ") { PlanMaker.WD[it] } + "): skipped, and they don't break your streak.")
        Gap(12)
        PlanCard(gold = true) { Preview(b, shown, env, isMaker = true) }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (editing == null) PlanButton("Save", { doSave(false) }, Modifier.weight(1f), enabled = b.days.isNotEmpty())
            PlanButton(if (editing != null) "Save changes" else "Save & start", { doSave(true) }, Modifier.weight(1f), primary = true, enabled = b.days.isNotEmpty())
        }
    }
    ask?.let { a -> BibleyDialog(a.title, a.message, confirmLabel = a.ok, dismissLabel = a.cancel, onConfirm = { ask = null; a.onOk() }, onDismiss = { ask = null; a.onCancel() }) }
}

private fun num(d: Double, def: Double): String = if (d.isNaN()) "" else (if (d == 0.0) def else d).let { if (it == Math.floor(it)) it.toLong().toString() else it.toString() }
private fun JsonObject.str(k: String) = (this[k] as? kotlinx.serialization.json.JsonPrimitive)?.content ?: ""

/** The preview card: summary, the first five days, warnings and errors. */
@Composable
private fun Preview(b: PlanMaker.Built, cfg: PlanCfg, env: PlansEnv, isMaker: Boolean, name: String? = null, note: String = "") {
    val clock = env.clock
    Eyebrow(name ?: "Preview")
    Gap(6)
    if (b.days.isNotEmpty()) {
        Text(PlanMaker.summaryLine(b, clock), color = Bibley.colors.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif)
        Gap(6)
        b.days.take(5).forEachIndexed { i, d ->
            Column(Modifier.padding(vertical = 4.dp)) {
                Text("Day ${i + 1} \u00b7 " + PlanMaker.fmtDay(clock, b.dates.getOrElse(i) { "" }), color = Bibley.colors.gold, fontSize = 12.sp, fontFamily = BibleyFonts.SourceSerif)
                if (d.title.isNotEmpty()) Text(d.title, color = Bibley.colors.ink, fontSize = 14.sp, fontFamily = BibleyFonts.Fraunces)
                Text(PlanMaker.dayText(d), color = Bibley.colors.inkSoft, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif)
            }
        }
        if (b.days.size > 5) Muted(if (isMaker) "\u2026 and ${b.days.size - 5} more day" + (if (b.days.size - 5 == 1) "" else "s") + ", ending with " + PlanMaker.dayText(b.days.last()) else "\u2026 and ${b.days.size - 5} more days")
    } else Muted("Pick what to read and a pace to see your plan.")
    val warns = ArrayList<String>()
    if (!isMaker && b.minutes > 60) warns += "That's about ${b.minutes} minutes a day. Edit it for a longer plan or fewer books."
    if (b.warn.isNotEmpty()) warns += b.warn
    if (isMaker && b.minutes > 90) warns += "That's a lot each day. More days or fewer chapters makes it easier to keep going."
    if (note.isNotEmpty()) warns += note
    warns.forEach { Gap(6); Text(it, color = Bibley.colors.gold, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif) }
    if (isMaker && b.errors.isNotEmpty()) {
        Gap(6)
        b.errors.take(6).forEach { Text("\u26a0 $it" + (if (cfg.src == "daylist" || cfg.src == "passages") " (left out)" else ""), color = Bibley.colors.danger, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif) }
        if (b.errors.size > 6) Text("\u2026 ${b.errors.size - 6} more", color = Bibley.colors.danger, fontSize = 13.sp)
    }
}

/** "Choose books": Old and New Testament checkboxes with All / None. */
@Composable
private fun BooksPicker(sel: List<Int>, onChange: (List<Int>) -> Unit) {
    val c = Bibley.colors
    listOf(Triple("Old Testament", 0, 38), Triple("New Testament", 39, 65)).forEach { (t, a, z) ->
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp, bottom = 6.dp)) {
            Text(t, Modifier.weight(1f), color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp)
            PlanButton("All", { onChange((sel.filter { it !in a..z } + (a..z)).sorted()) }, small = true); Spacer(Modifier.width(6.dp))
            PlanButton("None", { onChange(sel.filter { it !in a..z }) }, small = true)
        }
        ChipFlow {
            (a..z).forEach { b ->
                val on = b in sel
                ToggleChip(PlanMaker.bname(b) + "  " + Progress.VC[b].size, on) { onChange(if (on) sel - b else (sel + b).sorted()) }
            }
        }
    }
}

/** A saved plan's page (manage): rename, start / resume / restart, edit, share as text, delete, all days. */
@Composable
fun PlanManageScreen(nav: Navigator, id: String, env: PlansEnv = rememberPlansEnv()) {
    val toast = rememberToast(); val scope = rememberCoroutineScope(); val clock = env.clock
    val snap = rememberPlansSnapshot(env)
    var ask by remember { mutableStateOf<Ask?>(null) }
    val rec = PlanMaker.list(snap.myPlans).firstOrNull { PlanMaker.idOf(it) == id }
    val def = rec?.let(PlanCatalog::custom)
    PlanPage(def?.name ?: "My plan", onBack = { nav.back() }, toast = toast) {
        if (rec == null || def == null) { if (snap.myPlans != null) Muted("This plan was deleted."); return@PlanPage }
        val st = PlanLogic.state(snap); val active = st != null && st.def.id == id
        val saved = PlanLogic.stash(snap)[id] as? JsonObject
        val savedDone = saved?.get("done") as? JsonObject
        val doneN = if (active) st!!.doneCount else savedDone?.size ?: 0
        val wd = def.weekdays?.takeIf { it.size < 7 }?.joinToString(" ") { PlanMaker.WD[it] } ?: "Every day"
        var name by remember(id) { mutableStateOf(def.name) }
        PlanCard {
            FieldLabel("Name")
            Row(verticalAlignment = Alignment.CenterVertically) {
                BibleyField(name, { name = it.take(60) }, "My reading plan", Modifier.weight(1f)); Spacer(Modifier.width(8.dp))
                PlanButton("Rename", { val v = PlanMaker.clip(name, 60); if (v.isNotEmpty()) scope.launch { PlanMaker.rename(env.kv, id, v, clock.now()); toast.show("Renamed") } })
            }
            Gap(8)
            Muted(def.blurb.ifEmpty { "${def.days.size} days" } + "\n${def.days.size} days \u00b7 $wd" + (if (doneN > 0) " \u00b7 $doneN done" + (if (active) "" else " (paused)") else "") +
                (if (def.start != null && def.start > clock.day()) " \u00b7 starts " + PlanMaker.fmtDay(clock, def.start) else ""))
        }
        ButtonRow {
            if (!active) {
                if (saved != null) PlanButton("Resume", { scope.launch { done(nav, 1, env.plans.start(id, resume = true)) } }, primary = true)
                else PlanButton("Start", {
                    if (st != null) ask = Ask("Switch reading plan?", "Start \"${def.name}\"? Your current plan's progress is kept so you can resume it later.", "Switch plan",
                        onOk = { scope.launch { done(nav, 1, env.plans.start(id)) } })
                    else scope.launch { done(nav, 1, env.plans.start(id)) }
                }, primary = true)
            }
            PlanButton("Edit readings", { nav.open(PlanRoutes.PLAN_MAKER, mapOf("id" to id, "pop" to "2")) })
            if (active || saved != null) PlanButton("Restart from Day 1", { ask = Ask("Restart plan?", "Restart this plan from Day 1? Your streak stays.", "Restart", onOk = { scope.launch { done(nav, 1, env.plans.start(id)) } }) })
            PlanButton("Share as text", {
                val t = PlanMaker.exportText(rec)
                runCatching { env.actions.share(def.name, t) }.onFailure { toast.show(if (env.actions.copy(t)) "Plan copied. Paste it anywhere; paste it into Day by day to import it." else "Couldn't copy") }
            })
            PlanButton("Delete", {
                ask = Ask("Delete plan?", "Delete \"${def.name}\"?" + (if (active) " It's your current plan; its progress goes too (your streak stays)." else ""), "Delete",
                    onOk = { scope.launch { PlanMaker.remove(env.kv, id); done(nav, 1, "Plan deleted") } })
            }, danger = true)
        }
        Gap(12)
        PlanCard {
            Eyebrow("All days")
            Gap(6)
            def.days.forEachIndexed { i, d ->
                val isDone = if (active) st!!.done[i.toString()].truthy() else savedDone?.get(i.toString()).truthy()
                Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.Top) {
                    Text((if (isDone) "\u2713 " else "") + "Day ${i + 1}", Modifier.width(74.dp), color = if (isDone) PlanColors.doneInk() else Bibley.colors.gold, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif)
                    Column(Modifier.weight(1f)) {
                        def.titles?.getOrNull(i)?.takeIf { it.isNotEmpty() }?.let { Text(it, color = Bibley.colors.ink, fontSize = 14.sp, fontFamily = BibleyFonts.Fraunces) }
                        Text(def.labels?.getOrNull(i)?.takeIf { it.isNotEmpty() } ?: PlanCatalog.summarize(d), color = Bibley.colors.inkSoft, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif)
                    }
                }
            }
        }
    }
    ask?.let { a -> BibleyDialog(a.title, a.message, confirmLabel = a.ok, dismissLabel = a.cancel, danger = a.ok == "Delete", onConfirm = { ask = null; a.onOk() }, onDismiss = { ask = null; a.onCancel() }) }
}

/** "Help me build a plan" (quiz): goal, topic, experience, minutes, days a week, length, then the result. */
@Composable
fun PlanQuizScreen(nav: Navigator, firstRun: Boolean, env: PlansEnv = rememberPlansEnv()) {
    val toast = rememberToast(); val scope = rememberCoroutineScope(); val clock = env.clock
    val a = remember { PlanMaker.QuizAnswers() }
    val steps = listOf("goal", "topic", "exp", "mins", "dpw", "len")
    var i by remember { mutableStateOf(if (firstRun) -1 else 0) }
    var tick by remember { mutableStateOf(0) }
    var phase by remember { mutableStateOf("ask") } // ask | building | failed | result
    var failMsg by remember { mutableStateOf("") }
    var result by remember { mutableStateOf<Pair<PlanCfg, String>?>(null) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    var customLen by remember { mutableStateOf(false) }
    var lenText by remember { mutableStateOf("60") }
    var topicText by remember { mutableStateOf("") }

    fun skip() { scope.launch { PlanMaker.markQuiz(env.kv, "skipped", clock.day()); nav.back() } }
    fun finish() {
        scope.launch {
            PlanMaker.markQuiz(env.kv, "done", clock.day())
            if (a.goal == "topic") {
                phase = "building"
                val (req, readDays) = PlanMaker.topicRequest(a, clock)
                try {
                    val r = PlanMaker.aiBuild(req, env.ai)
                    var note = if (r.dropped > 0) "Dropped ${r.dropped} reference" + (if (r.dropped == 1) "" else "s") + " that aren't in the KJV." else ""
                    if (a.len > 120) note = (if (note.isNotEmpty()) "$note " else "") + "Topic plans are up to 120 days."
                    result = PlanCfg.def(clock).copy(src = "daylist", daylist = r.daylist, name = r.name.ifEmpty { a.topic + ": " + readDays + " days" }, start = clock.day(),
                        weekdays = PlanMaker.WD_FOR[a.dpw] ?: PlanMaker.ALLWD, ai = req) to note
                } catch (e: Exception) { failMsg = PlanMaker.aiErr(e); phase = "failed"; return@launch }
            } else result = PlanMaker.quizCfg(a, clock) to ""
            phase = "result"
        }
    }
    fun next() { i++; while (steps.getOrNull(i) == "topic" && a.goal != "topic") i++; if (i >= steps.size) finish() else tick++ }
    fun back() { i--; while (steps.getOrNull(i) == "topic" && a.goal != "topic") i--; if (i < 0 && !firstRun) i = 0; tick++ }

    PlanPage(if (phase == "result") "Your plan" else "Help me build a plan", onBack = { nav.back() }, toast = toast) {
        val cc = Bibley.colors
        @Composable fun hi(icon: String, title: String, sub: String) {
            Column(Modifier.fillMaxWidth().padding(vertical = 18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(icon, fontSize = 34.sp); Gap(8)
                Text(title, color = cc.ink, fontSize = 20.sp, fontFamily = BibleyFonts.Fraunces, textAlign = TextAlign.Center); Gap(6)
                Muted(sub, align = TextAlign.Center)
            }
        }
        @Composable fun q(t: String) { Text(t, Modifier.padding(vertical = 10.dp), color = cc.ink, fontSize = 19.sp, fontFamily = BibleyFonts.Fraunces) }
        @Composable fun opt(t: String, on: Boolean, onClick: () -> Unit) {
            val shape = RoundedCornerShape(12.dp)
            Text(t, Modifier.fillMaxWidth().padding(bottom = 8.dp).clip(shape).background(if (on) cc.gold.copy(alpha = 0.14f) else Color.Transparent)
                .border(1.dp, if (on) cc.gold else cc.border, shape).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp, vertical = 12.dp),
                color = if (on) cc.gold else cc.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif)
        }
        when (phase) {
            "building" -> hi("\u2728", "Building your plan\u2026", "Choosing passages on ${a.topic.lowercase()} and checking every reference.")
            "failed" -> {
                hi("", "Couldn't build a topic plan", failMsg)
                PlanButton("Try again", { finish() }, primary = true, block = true); Gap()
                PlanButton("Make a \"Just get started\" plan instead", { a.goal = "start"; finish() }, block = true); Gap()
                PlanButton("Skip", { nav.back() }, block = true)
            }
            "result" -> {
                val (rc, note) = result!!
                val c = remember(rc) { rc }; val b = remember(rc) { PlanMaker.build(c, clock) }
                PlanCard(gold = true) { Preview(b, c, env, isMaker = false, name = c.name, note = note) }
                PlanButton("Start this plan", {
                    if (b.days.isEmpty()) { toast.show("Nothing to read yet"); return@PlanButton }
                    scope.launch {
                        val go: () -> Unit = { scope.launch { val rec = PlanMaker.save(env.kv, PlanMaker.toRecord(c, b, null, clock)); done(nav, 1, env.plans.start(PlanMaker.idOf(rec))) } }
                        if (PlanLogic.state(env.plans.snapshot()) != null) ask = Ask("Switch reading plan?", "Start \"${c.name}\"? Your current plan's progress is kept so you can resume it later.", "Switch plan", onOk = go)
                        else go()
                    }
                }, primary = true, block = true); Gap()
                PlanButton("Edit in the plan maker", { nav.open(PlanRoutes.PLAN_MAKER, mapOf("cfg" to PlansJson.encodeToString(JsonObject.serializer(), c.toJson()), "pop" to "2")) }, block = true); Gap()
                PlanButton("Skip", { nav.back() }, block = true)
            }
            else -> {
                @Suppress("UNUSED_EXPRESSION") tick
                if (i < 0) {
                    hi("\u2728", "Welcome to Bibley", "Want a reading plan made just for you? A few quick taps and it's ready. You can change it any time.")
                    PlanButton("Let's build my plan", { i = 0; tick++ }, primary = true, block = true); Gap()
                    PlanButton("Skip for now", { skip() }, block = true)
                    return@PlanPage
                }
                val s = steps[i]; val dots = steps.filter { it != "topic" || a.goal == "topic" }
                Row(Modifier.fillMaxWidth().padding(bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.weight(1f)) { if (i > 0) PlanButton("\u2190 Back", { back() }, small = true) }
                    Dots(dots.size, dots.indexOf(s))
                    Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) { PlanButton("Skip", { skip() }, small = true) }
                }
                when (s) {
                    "goal" -> { q("What would you like to do?"); PlanMaker.GOALS.forEach { (v, t) -> opt(t, a.goal == v) { a.goal = v; if (v == "bible" && a.len == 30) a.len = 365; next() } } }
                    "topic" -> {
                        q("Which topic?")
                        ChipFlow { PlanMaker.TOPICS.forEach { t -> ToggleChip(t, a.topic == t) { a.topic = t; next() } } }
                        Gap(10)
                        BibleyField(topicText, { topicText = it.take(120) }, "Or type your own: patience, marriage, purpose\u2026", Modifier.fillMaxWidth())
                        Gap(10)
                        PlanButton("Next", { val v = topicText.trim(); if (v.isNotEmpty()) a.topic = PlanMaker.clip(v, 120); if (a.topic.isEmpty()) toast.show("Pick or type a topic") else next() }, primary = true, block = true)
                        Gap(6); Muted("Topic plans are made by the AI (needs a connection), and every reference is checked against the KJV.")
                    }
                    "exp" -> { q("How well do you know the Bible?"); PlanMaker.EXP.forEach { (v, t) -> opt(t, a.exp == v) { a.exp = v; next() } } }
                    "mins" -> { q("How many minutes a day?"); PlanMaker.MINS.forEach { m -> opt(if (m == 30) "30+ min" else "$m min", a.mins == m) { a.mins = m; next() } } }
                    "dpw" -> { q("How many days a week?"); PlanMaker.DPW.forEach { (v, t) -> opt(t, a.dpw == v) { a.dpw = v; next() } }
                        Muted("Days off are rest days: they're skipped and don't break your streak.") }
                    "len" -> {
                        q("How long should it take?")
                        val isPreset = PlanMaker.LEN.any { it.first == a.len && it.first != 0 } && !customLen
                        PlanMaker.LEN.forEach { (v, t) -> opt(t, if (v == 0) !isPreset else a.len == v && isPreset) {
                            if (v == 0) { customLen = true; a.len = lenText.toIntOrNull() ?: 60 } else { customLen = false; a.len = v; next() }
                        } }
                        if (!isPreset) Row(verticalAlignment = Alignment.CenterVertically) {
                            NumberField(lenText, { lenText = it }); Spacer(Modifier.width(8.dp)); Muted("days"); Spacer(Modifier.width(8.dp))
                            PlanButton("Next", { val v = lenText.toDoubleOrNull()?.let { Math.round(it).toInt() } ?: 0; if (v !in 3..1500) toast.show("Choose 3 to 1500 days") else { a.len = v; next() } }, primary = true, small = true)
                        }
                        if (a.goal == "bible" && a.len in 1 until 180) { Gap(6); Muted("The whole Bible in under six months is a lot each day; a year is a gentler pace.") }
                    }
                }
            }
        }
    }
    ask?.let { x -> BibleyDialog(x.title, x.message, confirmLabel = x.ok, dismissLabel = x.cancel, onConfirm = { ask = null; x.onOk() }, onDismiss = { ask = null; x.onCancel() }) }
}

