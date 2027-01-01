package com.bibley.feature.plans.ui

import com.bibley.core.ui.pillOutline
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.plans.data.MemCard
import com.bibley.feature.plans.data.MemStats
import com.bibley.feature.plans.data.MemText
import com.bibley.feature.plans.data.MemoryVerses
import com.bibley.feature.plans.data.MemoryVerses.Companion.plural
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.ReviewSession
import com.bibley.feature.plans.data.parseRef
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import java.text.SimpleDateFormat
import java.util.Locale

private const val DOT = "\u00b7"

@Composable
private fun rememberDeck(env: PlansEnv) = env.watch(PlanKeys.MEMVERSES)

/** Stat tiles + goal line (statTiles/goalLine). */
@Composable
private fun StatTiles(s: MemStats) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf(Triple(s.due, "Due today", s.due > 0), Triple(s.fresh + s.learning, "Learning", false), Triple(s.learned, "Learned", false), Triple(s.mastered, "Mastered", false))
            .forEach { (n, l, hot) ->
                Column(Modifier.weight(1f).clip(RoundedCornerShape(24.dp)).border(1.dp, c.border, RoundedCornerShape(24.dp)).background(c.surface.copy(alpha = 0.5f))
                    .padding(vertical = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("$n", fontFamily = BibleyFonts.Fraunces, fontSize = 22.sp, color = if (hot) PlanColors.goldSoft() else c.ink)
                    Text(l, fontSize = 11.5.sp, color = c.inkSoft, maxLines = 1, fontFamily = BibleyFonts.SourceSerif)
                }
            }
    }
    GoalLine(s)
}

@Composable
private fun GoalLine(s: MemStats) {
    val c = Bibley.colors
    if (s.goal == 0 && s.today == 0 && s.streak == 0) return
    Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        if (s.goal > 0) Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
            GoldBar(minOf(100, Math.round(s.today * 100.0 / s.goal).toInt()), Modifier.width(100.dp), height = 6.dp)
            Spacer(Modifier.width(8.dp))
            Muted("${minOf(s.today, 999)} of ${s.goal} today")
            if (s.today >= s.goal) Icon(PlanIcons.Check, null, tint = c.gold, modifier = Modifier.size(14.dp))
        } else if (s.today > 0) Muted(plural(s.today, "review") + " today")
        if (s.streak > 0) Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(PlanIcons.Flame, null, tint = Color(0xFFE8833A), modifier = Modifier.size(14.dp)); Spacer(Modifier.width(4.dp))
            Muted(plural(s.streak, "day") + " in a row")
        }
    }
}

/** Memory verses list (openList/renderList). */
@Composable
fun MemoryListScreen(nav: Navigator, env: PlansEnv = rememberPlansEnv()) {
    val c = Bibley.colors
    val toast = rememberToast()
    val deckRaw by rememberDeck(env)
    val prefsRaw by env.watch(PlanKeys.MEMVERSES_PREFS)
    LaunchedEffect(Unit) { env.memory.importOld() }
    val now = env.clock.now()
    val d = MemoryVerses.deck(deckRaw)
    val s = env.memory.stats(d, MemoryVerses.prefs(prefsRaw), now)
    val cs = MemoryVerses.live(d)
    PlanPage("Memory verses", onBack = { nav.back() }, toast = toast) {
        if (cs.isEmpty()) {
            Column(Modifier.fillMaxWidth().padding(vertical = 18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.size(56.dp).clip(RoundedCornerShape(24.dp)).background(c.gold.copy(alpha = 0.12f)), contentAlignment = Alignment.Center) {
                    Icon(PlanIcons.Brain, null, tint = c.gold, modifier = Modifier.size(28.dp))
                }
                Spacer(Modifier.height(10.dp))
                Text("Hide God's word in your heart", fontFamily = BibleyFonts.Fraunces, fontSize = 17.sp, color = c.ink)
                Spacer(Modifier.height(6.dp))
                Muted("Tap a verse in the reader (or several), then tap Memorize. Each verse comes back for review right before you'd forget it.", align = TextAlign.Center)
            }
            AddForm(env, toast)
            return@PlanPage
        }
        StatTiles(s)
        PlanButton(if (s.due > 0) "Review " + plural(s.due, "verse") else "All done for today", { nav.open(PlanRoutes.REVIEW) },
            icon = PlanIcons.Play, primary = true, block = true, enabled = s.due > 0)
        if (s.due == 0) Muted((if (s.next > 0) "Next review " + env.memory.whenText(s.next, now) + "." else "") + " You can still practise any verse below.", Modifier.padding(top = 8.dp))
        Spacer(Modifier.height(10.dp))
        val order = cs.sortedWith { a, b ->
            val da = env.memory.sched.isDueToday(a.raw, now); val db = env.memory.sched.isDueToday(b.raw, now)
            val x = (if (db) 1 else 0) - (if (da) 1 else 0)
            if (x != 0) x else if (a.due != b.due) a.due.compareTo(b.due) else b.added.compareTo(a.added)
        }
        order.forEach { card ->
            val k = env.memory.sched.kind(card.raw); val due = env.memory.sched.isDueToday(card.raw, now)
            MemRow(card.ref, if (due) "Due today" else "Next " + env.memory.whenText(card.due, now), k) { nav.open(PlanRoutes.MEMORY_CARD, mapOf("id" to card.id)) }
        }
        Spacer(Modifier.height(12.dp))
        AddForm(env, toast)
    }
}

@Composable
private fun MemRow(ref: String, sub: String, kind: String, onClick: () -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).clickable(role = Role.Button, onClick = onClick).padding(vertical = 10.dp, horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(ref, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = c.ink)
            Muted(sub)
        }
        val tag = when (kind) { "new" -> "New"; "learning" -> "Learning"; "mastered" -> "Mastered"; else -> "Learned" }
        val shape = RoundedCornerShape(24.dp)
        Text(tag, Modifier.clip(shape).background(if (kind == "mastered") c.action else Color.Transparent)
            .border(1.dp, if (kind == "new" || kind == "mastered") c.gold.copy(alpha = 0.5f) else c.border, shape).padding(horizontal = 8.dp, vertical = 3.dp),
            fontSize = 11.sp, fontFamily = BibleyFonts.SourceSerif,
            color = when (kind) { "mastered" -> c.onGold; "new" -> PlanColors.goldSoft(); "learned" -> c.ink; else -> c.inkSoft })
        Spacer(Modifier.width(6.dp))
        Icon(PlanIcons.Chevron, null, tint = c.inkSoft, modifier = Modifier.size(16.dp))
    }
}

@Composable
internal fun BibleyField(value: String, onChange: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier, minLines: Int = 1, onDone: (() -> Unit)? = null) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(24.dp)
    BasicTextField(value, onChange, modifier.clip(shape).background(pillFill()).pillOutline(shape).padding(horizontal = 12.dp, vertical = 10.dp),
        textStyle = TextStyle(color = c.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif), cursorBrush = SolidColor(c.gold), minLines = minLines,
        singleLine = minLines == 1,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = if (onDone != null) ImeAction.Done else ImeAction.Default),
        keyboardActions = KeyboardActions(onDone = { onDone?.invoke() }),
        decorationBox = { inner -> Box { if (value.isEmpty()) Text(placeholder, color = c.inkSoft, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif); inner() } })
}

/** "Add by reference, like Psalm 119:11" (addForm). */
@Composable
private fun AddForm(env: PlansEnv, toast: ToastState) {
    val scope = rememberCoroutineScope()
    var text by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val verA by env.watch(PlanKeys.VERSION_A)
    fun submit() {
        val v = text.trim(); if (v.isEmpty() || busy) return
        val r = parseRef(v)
        if (r == null) { toast.show("Type a reference like John 3:16 or Psalm 23:1-3"); return }
        val vs = (r.from..minOf(r.to, r.from + 29)).toList()
        val ver = env.readerVersion(verA)
        busy = true
        scope.launch {
            val tmp = MemCard(kotlinx.serialization.json.JsonObject(mapOf("id" to JsonPrimitive(MemoryVerses.cardId(r.b, r.c, vs)), "b" to JsonPrimitive(r.b), "c" to JsonPrimitive(r.c),
                "vs" to kotlinx.serialization.json.JsonArray(vs.map(::JsonPrimitive)), "ver" to JsonPrimitive(ver))))
            val (t, usedVer, _) = env.memory.text(tmp, env.verses, ver)
            busy = false
            if (t.isEmpty()) { toast.show("Couldn't find " + MemoryVerses.refOf(r.b, r.c, vs) + ". Check the reference, or add it from the reader."); return@launch }
            val out = env.memory.add(r.b, r.c, vs, t, usedVer) ?: return@launch
            toast.show(if (out.second) out.first.ref + " is already in Memory verses" else "Added " + out.first.ref)
            text = ""
        }
    }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        BibleyField(text, { text = it }, "Add by reference, like Psalm 119:11", Modifier.weight(1f), onDone = ::submit)
        Spacer(Modifier.width(8.dp))
        PlanButton("Add", ::submit, icon = PlanIcons.Plus, small = true, enabled = !busy)
    }
}

/** One memory verse (openCard). */
@Composable
fun MemoryCardScreen(nav: Navigator, id: String, env: PlansEnv = rememberPlansEnv()) {
    val c = Bibley.colors
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val deckLoaded by env.watchLoaded(PlanKeys.MEMVERSES)
    val deckRaw = deckLoaded?.value
    val verA by env.watch(PlanKeys.VERSION_A)
    var ask by remember { mutableStateOf<Ask?>(null) }
    val d = MemoryVerses.deck(deckRaw)
    val card = env.memory.get(d, id)
    var loaded by remember(id) { mutableStateOf<Triple<String, String, String>?>(null) }
    LaunchedEffect(id, card != null, verA) { if (card != null) loaded = env.memory.text(card, env.verses, env.readerVersion(verA)) }
    PlanPage(card?.ref ?: "Memory verse", onBack = { nav.back() }, toast = toast) {
        if (card == null) { if (deckLoaded != null) Muted("This verse isn't in your memory verses any more."); return@PlanPage }
        val now = env.clock.now(); val k = env.memory.sched.kind(card.raw); val due = env.memory.sched.isDueToday(card.raw, now)
        PlanCard(gold = true) {
            val l = loaded
            Text(if (l == null) "Loading…" else l.first.ifEmpty { "Couldn't load this verse right now." }, fontFamily = BibleyFonts.SourceSerif, fontSize = 18.sp, lineHeight = 29.sp,
                color = if (l == null) c.inkSoft else c.ink)
            if (l != null) Muted(env.vname(l.second) + when (l.third) { "kjv" -> " (your translation didn't load, so this is the KJV)"; "saved" -> " (saved copy, you're offline)"; else -> "" }, Modifier.padding(top = 6.dp))
        }
        val facts = listOf(
            "Status" to when (k) { "new" -> "New"; "learning" -> "Learning"; "mastered" -> "Mastered"; else -> "Learned" },
            "Next review" to if (due) "Today" else env.memory.whenText(card.due, now),
            "Interval" to if (card.state == "review") plural(card.ivl, "day") else "\u2014",
            "Reviews" to "${card.reps}" + if (card.lapses > 0) " $DOT forgot " + plural(card.lapses, "time") else "",
            "Added" to runCatching { SimpleDateFormat("MMM d, yyyy", Locale.getDefault()).apply { timeZone = env.clock.zone() }.format(card.added) }.getOrDefault(""),
        )
        facts.forEach { (a, b) ->
            Row(Modifier.fillMaxWidth().padding(vertical = 5.dp)) { Muted(a, Modifier.weight(1f)); Text(b, color = c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold) }
        }
        Spacer(Modifier.height(10.dp))
        PlanButton(if (due) "Review now" else "Practise now", { nav.open(PlanRoutes.REVIEW, mapOf("ids" to card.id, "practice" to (!due).toString())) },
            icon = PlanIcons.Play, primary = true, block = true)
        Spacer(Modifier.height(10.dp))
        ButtonRow {
            PlanButton("Open in reader", { env.openReader(nav, card.b, card.c, card.vs.firstOrNull()) }, icon = PlanIcons.Book, small = true)
            PlanButton("All memory verses", { nav.open(PlanRoutes.MEMORY) }, icon = PlanIcons.Brain, small = true)
            PlanButton("Start over", {
                ask = Ask("Start over?", "Start ${card.ref} over as a new verse? Its review history is cleared.", "Start over",
                    onOk = { scope.launch { env.memory.reset(card.id); toast.show("Starting ${card.ref} over") } })
            }, small = true)
            PlanButton("Remove", {
                ask = Ask("Remove verse?", "Remove ${card.ref} from your memory verses?", "Remove",
                    onOk = { scope.launch { env.memory.remove(card.id); nav.back() } })
            }, icon = PlanIcons.Trash, small = true, danger = true)
        }
    }
    ask?.let { a -> BibleyDialog(a.title, a.message, confirmLabel = a.ok, dismissLabel = a.cancel, danger = a.ok == "Remove",
        onConfirm = { ask = null; a.onOk() }, onDismiss = { ask = null }) }
}

/** The review session (startReview / drawCard / doGrade / undo / drawDone), four practice modes. */
@Composable
fun ReviewScreen(nav: Navigator, args: Map<String, String>, env: PlansEnv = rememberPlansEnv()) {
    val c = Bibley.colors
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val deckLoaded by env.watchLoaded(PlanKeys.MEMVERSES)
    val deckRaw = deckLoaded?.value
    val prefsRaw by env.watch(PlanKeys.MEMVERSES_PREFS)
    val verA by env.watch(PlanKeys.VERSION_A)
    val prefs = MemoryVerses.prefs(prefsRaw)
    var session by remember(args) { mutableStateOf<ReviewSession?>(null) }
    var tick by remember { mutableIntStateOf(0) }
    LaunchedEffect(args) {
        val d = env.memory.deck(); val now = env.clock.now()
        val ids = args["ids"]?.split(",")?.filter { it.isNotEmpty() && env.memory.get(d, it) != null } ?: env.memory.queue(d, now)
        session = ReviewSession(ids, args["practice"] == "true")
    }
    val d = MemoryVerses.deck(deckRaw)
    val sess = session
    val now = env.clock.now()
    // nextId drops ids whose card is gone, so it only runs once the deck has loaded
    val curId = remember(sess, tick, deckLoaded) { if (deckLoaded == null) null else sess?.nextId(d, env.memory, now) }
    val card = curId?.let { env.memory.get(d, it) }
    var text by remember(curId, tick) { mutableStateOf<Triple<String, String, String>?>(null) }
    var revealed by remember(curId, tick) { mutableStateOf(false) }
    var suggest by remember(curId, tick) { mutableIntStateOf(0) }
    var frac by remember(curId, tick) { mutableStateOf(card?.let(env.memory::blankFrac) ?: 0.25) }
    var typed by remember(curId, tick) { mutableStateOf("") }
    var checked by remember(curId, tick) { mutableStateOf<MemText.Result?>(null) }
    var peeked by remember(curId, tick) { mutableStateOf(setOf<Int>()) }
    LaunchedEffect(curId, tick) { if (card != null) text = env.memory.text(card, env.verses, env.readerVersion(verA)) }

    fun grade(g: Int) {
        val s = sess ?: return; val id = curId ?: return
        if (!revealed && text?.first?.isNotEmpty() == true) return
        scope.launch {
            val t = env.clock.now()
            val r = env.memory.grade(id, g, t) ?: return@launch
            s.graded(id, r.first, r.second, g, t); tick++
        }
    }

    PlanPage("Review", onBack = { nav.back() }, toast = toast) {
        if (sess == null || deckLoaded == null) return@PlanPage
        val left = sess.ids.size.let { if (curId == null) 0 else it }
        Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            GoldBar(if (curId == null) 100 else Math.round(sess.done * 100.0 / maxOf(1, sess.done + left)).toInt(), Modifier.weight(1f), height = 6.dp)
            Spacer(Modifier.width(10.dp))
            Muted(if (left > 0) "$left left" + (if (sess.done > 0) " $DOT ${sess.done} done" else "") else "${sess.done} done")
        }
        // mode picker (.mv-modes)
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).border(1.dp, c.border, RoundedCornerShape(22.dp)).padding(3.dp)) {
            MemoryVerses.MODES.forEach { (m, label) ->
                val on = prefs.mode == m
                Box(Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).background(if (on) c.gold.copy(alpha = 0.16f) else Color.Transparent)
                    .clickable(role = Role.Tab) { scope.launch { env.memory.setPrefs(mapOf("mode" to JsonPrimitive(m))) } }.padding(vertical = 8.dp),
                    contentAlignment = Alignment.Center) {
                    Text(label, fontSize = 12.5.sp, color = if (on) c.gold else c.inkSoft, fontFamily = BibleyFonts.SourceSerif, maxLines = 1, textAlign = TextAlign.Center)
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        if (curId == null || card == null) {
            ReviewDone(nav, env, sess)
            return@PlanPage
        }
        PlanCard(gold = true) {
            Text(card.ref, fontFamily = BibleyFonts.Fraunces, fontSize = 19.sp, color = PlanColors.goldSoft())
            val t = text
            if (t != null) Muted(env.vname(t.second) + when (t.third) { "kjv" -> " (KJV: your translation didn't load)"; "saved" -> " (saved copy)"; else -> "" })
            Spacer(Modifier.height(10.dp))
            val verse = t?.first.orEmpty()
            when {
                t == null -> Muted("Loading…")
                verse.isEmpty() -> Text("Couldn\u2019t load this verse. Check your connection and try again.", color = c.ink, fontSize = 16.sp, fontFamily = BibleyFonts.SourceSerif)
                revealed && checked != null -> TypedResult(verse, checked!!)
                revealed -> VerseText(verse)
                prefs.mode == "letters" -> {
                    VerseText(MemText.firstLetters(verse))
                    Spacer(Modifier.height(10.dp))
                    PlanButton("Show the verse", { revealed = true }, icon = PlanIcons.Eye, block = true)
                }
                prefs.mode == "blanks" -> {
                    val ws = MemText.words(verse); val hid = MemText.hiddenSet(verse, frac, card.id)
                    val annotated = buildAnnotatedString {
                        ws.forEachIndexed { i, w ->
                            if (i > 0) append(" ")
                            if (i !in hid || i in peeked) { if (i in peeked) withStyle(SpanStyle(color = c.gold)) { append(w) } else append(w) }
                            else {
                                val m = Regex("^([^A-Za-z0-9\u00c0-\u024f]*)([\\s\\S]*?)([^A-Za-z0-9\u00c0-\u024f]*)$").find(w)
                                val core = m?.groupValues?.get(2)?.ifEmpty { w } ?: w
                                append(m?.groupValues?.get(1) ?: "")
                                withStyle(SpanStyle(color = c.gold, textDecoration = TextDecoration.None)) { append("_".repeat(core.length.coerceIn(2, 10))) }
                                append(m?.groupValues?.get(3) ?: "")
                            }
                        }
                    }
                    Text(annotated, Modifier.clickable { peeked = peeked + hid }, fontFamily = BibleyFonts.SourceSerif, fontSize = 18.sp, lineHeight = 30.sp, color = c.ink)
                    Spacer(Modifier.height(10.dp))
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        PlanButton("Show more", { frac = maxOf(0.25, Math.round((frac - 0.25) * 4) / 4.0) }, small = true, enabled = frac > 0.25)
                        val pct = Math.round(frac * 100).toInt()
                        Muted(if (pct >= 100) "Every word hidden" else "$pct% hidden", Modifier.weight(1f), align = TextAlign.Center)
                        PlanButton("Hide more", { frac = minOf(1.0, Math.round((frac + 0.25) * 4) / 4.0) }, small = true, enabled = frac < 1)
                    }
                    Spacer(Modifier.height(8.dp))
                    PlanButton("Show the verse", { revealed = true }, icon = PlanIcons.Eye, block = true)
                }
                prefs.mode == "type" -> {
                    BibleyField(typed, { typed = it }, "Type the verse from memory…", Modifier.fillMaxWidth(), minLines = 4)
                    Spacer(Modifier.height(10.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PlanButton("Check", {
                            if (typed.isBlank()) { toast.show("Type what you remember first"); return@PlanButton }
                            val r = MemText.compare(verse, typed); checked = r; revealed = true; suggest = MemText.suggest(r.pct)
                        }, Modifier.weight(1f), icon = PlanIcons.Check, primary = true)
                        PlanButton("Show it", { revealed = true; suggest = 1 })
                    }
                }
                else -> {
                    Column(Modifier.fillMaxWidth().heightIn(min = 140.dp).clip(RoundedCornerShape(24.dp)).border(1.dp, c.border, RoundedCornerShape(24.dp))
                        .clickable(role = Role.Button) { revealed = true }.padding(18.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                        Icon(PlanIcons.Eye, null, tint = c.gold, modifier = Modifier.size(26.dp))
                        Spacer(Modifier.height(8.dp))
                        Text("Say it from memory", fontFamily = BibleyFonts.Fraunces, fontSize = 17.sp, color = c.ink)
                        Muted("Tap to check")
                    }
                }
            }
        }
        if (revealed || text?.first?.isEmpty() == true) {
            val labels = env.memory.sched.labels(card.raw, now)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                MemoryVerses.GRADES.forEachIndexed { i, (g, name) ->
                    val sug = suggest == g
                    val shape = RoundedCornerShape(22.dp)
                    Column(Modifier.weight(1f).clip(shape).border(if (sug) 2.dp else 1.dp, if (sug) c.gold else c.border, shape)
                        .clickable(role = Role.Button) { grade(g) }.padding(vertical = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(name, fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp, color = PlanColors.grade(g))
                        Text(labels[i], fontSize = 12.sp, color = c.inkSoft, fontFamily = BibleyFonts.SourceSerif)
                    }
                }
            }
        }
        if (sess.hist.isNotEmpty()) {
            Row(Modifier.padding(top = 12.dp).clip(RoundedCornerShape(16.dp)).clickable(role = Role.Button) {
                val u = sess.undo() ?: return@clickable
                scope.launch { env.memory.undoGrade(u.prev); tick++ }
            }.padding(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(PlanIcons.Undo, null, tint = c.inkSoft, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Muted("Undo")
            }
        }
    }
}

@Composable
private fun VerseText(t: String) = Text(t, fontFamily = BibleyFonts.SourceSerif, fontSize = 18.sp, lineHeight = 30.sp, color = Bibley.colors.ink)

@Composable
private fun TypedResult(verse: String, r: MemText.Result) {
    val c = Bibley.colors
    val msg = if (r.pct >= 100) "Word perfect!" else if (r.pct >= 90) "Nearly perfect." else if (r.pct >= 70) "Close. The missed words are marked." else "Keep at it. The missed words are marked."
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text("${r.pct}%", fontFamily = BibleyFonts.Fraunces, fontSize = 26.sp, color = if (r.pct >= 90) PlanColors.grade(3) else PlanColors.goldSoft())
        Spacer(Modifier.width(10.dp))
        Muted("${r.hit} of ${r.total} words $DOT $msg", Modifier.weight(1f))
    }
    Spacer(Modifier.height(8.dp))
    var k = 0
    val annotated = buildAnnotatedString {
        MemText.words(verse).forEachIndexed { i, w ->
            if (i > 0) append(" ")
            val isWord = MemText.norm(w).isNotEmpty(); val good = if (isWord) r.ok.getOrElse(k++) { false } else true
            if (good) withStyle(SpanStyle(color = c.ink)) { append(w) }
            else withStyle(SpanStyle(color = PlanColors.grade(1), textDecoration = TextDecoration.Underline)) { append(w) }
        }
    }
    Text(annotated, fontFamily = BibleyFonts.SourceSerif, fontSize = 18.sp, lineHeight = 30.sp)
}

@Composable
private fun ReviewDone(nav: Navigator, env: PlansEnv, sess: ReviewSession) {
    val c = Bibley.colors
    val deckRaw by rememberDeck(env)
    val prefsRaw by env.watch(PlanKeys.MEMVERSES_PREFS)
    val now = env.clock.now()
    val s = env.memory.stats(MemoryVerses.deck(deckRaw), MemoryVerses.prefs(prefsRaw), now)
    Column(Modifier.fillMaxWidth().padding(vertical = 18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(56.dp).clip(RoundedCornerShape(24.dp)).background(c.gold.copy(alpha = 0.12f)), contentAlignment = Alignment.Center) {
            Icon(PlanIcons.Check, null, tint = c.gold, modifier = Modifier.size(28.dp))
        }
        Spacer(Modifier.height(10.dp))
        Text(if (sess.practice) "Practice done" else "All caught up", fontFamily = BibleyFonts.Fraunces, fontSize = 19.sp, color = c.ink)
        Spacer(Modifier.height(6.dp))
        Muted(plural(sess.done, "verse") + " reviewed" + (if (s.next > 0) " $DOT next review " + env.memory.whenText(s.next, now) else "") + ".", align = TextAlign.Center)
        Spacer(Modifier.height(8.dp))
        GoalLine(s)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PlanButton("Memory verses", { nav.open(PlanRoutes.MEMORY) }, icon = PlanIcons.Brain)
            if (s.due > 0) PlanButton("Review ${s.due} more", { nav.open(PlanRoutes.REVIEW, mapOf("again" to now.toString())) }, icon = PlanIcons.Play, primary = true)
        }
    }
}
