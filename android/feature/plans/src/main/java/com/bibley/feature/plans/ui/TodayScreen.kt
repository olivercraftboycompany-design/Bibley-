package com.bibley.feature.plans.ui

import kotlin.math.roundToInt
import com.bibley.feature.plans.data.Recap
import com.bibley.feature.grow.data.Church
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.border
import androidx.compose.foundation.background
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
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.plans.data.MemoryVerses
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.PlanLogic
import com.bibley.feature.plans.data.PlanState
import com.bibley.feature.plans.data.PlansSnapshot
import com.bibley.feature.plans.data.Progress
import com.bibley.feature.plans.data.Votd
import com.bibley.feature.plans.data.Wisdom
import com.bibley.feature.plans.data.chKey
import com.bibley.feature.plans.data.objOf
import com.bibley.feature.plans.data.parseRef
import com.bibley.feature.plans.data.refOf
import com.bibley.feature.plans.data.truthy
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Locale

@Composable
internal fun rememberPlansSnapshot(env: PlansEnv): PlansSnapshot {
    val plan by env.watch(PlanKeys.PLAN); val read by env.watch(PlanKeys.READ); val act by env.watch(PlanKeys.ACTIVITY)
    val my by env.watch(PlanKeys.MY_PLANS); val stash by env.watch(PlanKeys.STASH)
    return PlansSnapshot(plan, read, act, my, stash)
}

private fun greeting(hour: Int) = if (hour < 12) "Good morning" else if (hour < 18) "Good afternoon" else "Good evening"

/** The Today tab (todaySheet in bibley-features.js), native. */
@Composable
fun TodayScreen(nav: Navigator, env: PlansEnv = rememberPlansEnv()) {
    // The day and the greeting come from the clock, which nothing observes: look again each time the app comes back,
    // and rebuild the page (verse, wisdom, streak, greeting) when either one has moved on.
    fun stamp() = env.clock.day() + "|" + greeting(env.clock.hour())
    var shown by remember { mutableStateOf(stamp()) }
    LifecycleResumeEffect(env) {
        shown = stamp()
        onPauseOrDispose {}
    }
    key(shown) { TodayPage(nav, env) }
}

@Composable
private fun TodayPage(nav: Navigator, env: PlansEnv) {
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val snap = rememberPlansSnapshot(env)
    val streak = PlanLogic.streak(snap, env.clock)
    val greet = greeting(env.clock.hour())
    val today = env.clock.day()
    LaunchedEffect(today) {
        // the web opens its own Today sheet once a day unless this is set; it is seen now
        env.kv.put(PlanKeys.TODAY_SEEN, today)
        // the Plan maker's first run: a fresh install with no data gets "Help me build a plan" once
        if (com.bibley.feature.plans.data.PlanMaker.firstRunDue(env.kv, today)) nav.open(PlanRoutes.PLAN_QUIZ, mapOf("first" to "1"))
    }
    PlanPage(greet, onBack = null, toast = toast, trailing = { StreakPill(streak.n) { nav.open(Routes.PLANS) } }) {
        VotdCard(nav, env, toast)
        WisdomCard(nav, env, toast)
        ContinueReading(nav, env)
        Spacer(Modifier.height(12.dp))
        TimeWithGodCard(nav, env)
        Spacer(Modifier.height(12.dp))
        PlanCard {
            StreakRow(streak.n, streak.today)
            val st = PlanLogic.state(snap)
            if (st != null) { Spacer(Modifier.height(12.dp)); PlanToday(st, snap, env, nav) { msg -> toast.show(msg) } }
            else {
                Muted("Pick a reading plan to build a daily habit.", Modifier.padding(vertical = 10.dp))
                PlanButton("Start a reading plan", { nav.open(Routes.PLANS) }, icon = PlanIcons.Flame, block = true)
            }
            RecapButton(nav, env)
            ProgressCard(nav, env)
        }
        RecapStoryTodayCard(nav, env)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PlanButton("My Bible", { nav.open(Routes.MY_BIBLE) }, Modifier.weight(1f), icon = PlanIcons.Bookmark, small = true)
            PlanButton("Plans", { nav.open(Routes.PLANS) }, Modifier.weight(1f), icon = PlanIcons.Flame, small = true)
            PlanButton("Settings", { nav.open(Routes.web("settings")) }, Modifier.weight(1f), icon = PlanIcons.Type, small = true)
        }
        MemoryTodayCard(nav, env, plans = false)
        Spacer(Modifier.height(12.dp))
        WeekCard(nav, env)
        SeasonCard(nav, env)
    }
    LaunchedEffect(Unit) { scope.launch { if (env.memory.prefs().on) env.memory.importOld() } }
}

/** Verse of the day card (votdCard). */
@Composable
internal fun VotdCard(nav: Navigator, env: PlansEnv, toast: ToastState) {
    val c = Bibley.colors
    val scope = rememberCoroutineScope()
    val verA by env.watch(PlanKeys.VERSION_A)
    val version = env.readerVersion(verA)
    val day = env.clock.day()
    val ref = Votd.ref(day)
    var attempt by remember { mutableIntStateOf(0) }
    var state by remember(day, version, attempt) { mutableStateOf<VotdUi>(VotdUi.Loading) }
    LaunchedEffect(day, version, attempt) {
        state = Votd.load(env.kv, env.verses, env.clock, version)?.let { VotdUi.Ready(it) } ?: VotdUi.Failed
    }
    PlanCard(gold = true) {
        Eyebrow("Verse of the day", PlanIcons.Sun)
        when (val s = state) {
            VotdUi.Loading -> {
                Spacer(Modifier.height(12.dp))
                Box(Modifier.fillMaxWidth().height(16.dp).clip(RoundedCornerShape(10.dp)).background(c.inkSoft.copy(alpha = 0.15f)))
                Spacer(Modifier.height(8.dp))
                Box(Modifier.fillMaxWidth(0.7f).height(16.dp).clip(RoundedCornerShape(10.dp)).background(c.inkSoft.copy(alpha = 0.15f)))
                Spacer(Modifier.height(10.dp))
                Text(ref, fontFamily = BibleyFonts.Fraunces, color = c.gold, fontSize = 15.sp)
            }
            VotdUi.Failed -> {
                Text(ref, Modifier.padding(top = 8.dp), fontFamily = BibleyFonts.Fraunces, color = c.gold, fontSize = 15.sp)
                Muted("Couldn't load today's verse right now. It loads when you're back online.", Modifier.padding(vertical = 8.dp))
                PlanButton("Try again", { attempt++ }, small = true)
            }
            is VotdUi.Ready -> {
                val v = s.verse
                Text("\u201c${v.text}\u201d", Modifier.padding(top = 10.dp, bottom = 8.dp), fontFamily = BibleyFonts.SourceSerif, fontSize = 19.sp, lineHeight = 30.8.sp, color = c.ink)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(v.ref, fontFamily = BibleyFonts.Fraunces, color = c.gold, fontSize = 14.sp)
                    Muted(" · " + env.vname(v.version))
                }
                Spacer(Modifier.height(12.dp))
                ButtonRow {
                    PlanButton("Make image", { nav.open(PlanRoutes.IMAGE_MAKER, mapOf("text" to v.text, "ref" to v.ref, "version" to v.version)) }, icon = PlanIcons.Image, small = true)
                    PlanButton("Memorize", {
                        scope.launch {
                            val r = parseRef(v.ref) ?: return@launch
                            if (!env.memory.prefs().on) { nav.open(PlanRoutes.MEMORIZE, mapOf("text" to v.text, "ref" to v.ref, "version" to v.version, "b" to r.b.toString(), "c" to r.c.toString(), "v" to r.from.toString())); return@launch }
                            val (card, existed) = env.memory.add(r.b, r.c, (r.from..r.to).toList(), v.text, v.version) ?: return@launch
                            if (existed) nav.open(PlanRoutes.MEMORY_CARD, mapOf("id" to card.id))
                            else toast.show("Added ${card.ref} to Memory verses · due today")
                        }
                    }, icon = PlanIcons.Brain, small = true)
                    PlanButton("Copy", { toast.show(if (env.actions.copy("\"${v.text}\" — ${v.ref} (${env.vname(v.version)})")) "Copied ✓" else "Couldn't copy") }, icon = PlanIcons.Copy, small = true)
                    PlanButton("Read chapter", { parseRef(v.ref)?.let { env.openReader(nav, it.b, it.c, it.from) } }, icon = PlanIcons.Book, small = true)
                }
            }
        }
    }
}

internal sealed interface VotdUi { data object Loading : VotdUi; data object Failed : VotdUi; data class Ready(val verse: Votd.Verse) : VotdUi }

/** Daily dose of wisdom card (BibleyWisdom.render). */
@Composable
internal fun WisdomCard(nav: Navigator, env: PlansEnv, toast: ToastState) {
    val scope = rememberCoroutineScope()
    val day = env.clock.day()
    val w = remember(day) { env.wisdom.pick(day) }
    val days by env.watch(PlanKeys.WISDOM_DAYS)
    val saved by env.watch(PlanKeys.WISDOM_SAVED)
    LaunchedEffect(day) { Wisdom.markOpened(env.kv, day) }
    val isSaved = Wisdom.saved(saved)[w.passage.ref] != null
    PlanCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Eyebrow("Daily dose of wisdom", PlanIcons.Lamp, Modifier.weight(1f))
            WisdomStreak(Wisdom.streak(days, env.clock))
        }
        WisdomPassage(w.passage) { openRef(env, nav, w.passage.ref) }
        Spacer(Modifier.height(10.dp))
        ButtonRow {
            PlanButton("Share", { env.actions.share("Daily Dose of Wisdom", Wisdom.shareText(w.passage)) }, icon = PlanIcons.Share, small = true)
            PlanButton(if (isSaved) "Saved" else "Save", {
                scope.launch { toast.show(if (Wisdom.toggleSave(env.kv, w, env.clock.now())) "Saved ✓" else "Removed from saved") }
            }, icon = if (isSaved) PlanIcons.Saved else PlanIcons.Save, small = true, highlighted = isSaved)
            PlanButton("Past days", { nav.open(PlanRoutes.WISDOM) }, icon = PlanIcons.Past, small = true)
        }
    }
}

@Composable
internal fun WisdomStreak(n: Int) {
    Row(Modifier.clip(CircleShape).border(1.dp, Bibley.colors.pillLine, CircleShape).padding(horizontal = 10.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("$n", color = Bibley.colors.goldSoft, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif)
        Muted("-day streak")
    }
}

@Composable
internal fun WisdomPassage(p: Wisdom.Passage, onRef: () -> Unit) {
    val c = Bibley.colors
    Text("\u201c${p.text}\u201d", Modifier.padding(top = 10.dp, bottom = 6.dp), fontFamily = BibleyFonts.SourceSerif, fontSize = 18.sp, lineHeight = 28.8.sp, color = c.ink)
    Row(Modifier.clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button, onClick = onRef).padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(p.ref, fontFamily = BibleyFonts.Fraunces, color = c.gold, fontSize = 15.sp)
        Muted(" · WEB")
    }
    val note = RoundedCornerShape(12.dp)
    Column(Modifier.fillMaxWidth().padding(top = 8.dp).clip(note).background(c.gold.copy(alpha = 0.04f)).border(1.dp, c.gold.copy(alpha = 0.27f), note)
        .padding(horizontal = 12.dp, vertical = 10.dp)) {
        Text("REFLECTION", color = c.ink.copy(alpha = 0.4f), fontSize = 10.sp, lineHeight = 15.sp, letterSpacing = 1.4.sp, fontFamily = BibleyFonts.Fraunces)
        Spacer(Modifier.height(2.dp))
        Text(p.note, color = c.inkSoft, fontSize = 14.sp, lineHeight = 21.7.sp, fontFamily = BibleyFonts.SourceSerif)
    }
}

internal fun openRef(env: PlansEnv, nav: Navigator, ref: String) {
    val m = Regex("^(.+?)\\s+(\\d+):(\\d+)").find(ref) ?: return
    val b = Books.all.indexOfFirst { it.key == m.groupValues[1] || it.name == m.groupValues[1] || (m.groupValues[1] == "Psalm" && it.key == "Psalms") }
    if (b >= 0) env.openReader(nav, b, m.groupValues[2].toInt(), m.groupValues[3].toInt())
}

/** "Continue reading" (the reader's last position, bible_last_pos_v1). */
@Composable
internal fun ContinueReading(nav: Navigator, env: PlansEnv) {
    val c = Bibley.colors
    val pos by env.watch(PlanKeys.LAST_POSITION)
    val verA by env.watch(PlanKeys.VERSION_A)
    // lastPos(): the saved position when its book exists, else the reader's start (Genesis 1)
    val o = objOf(pos)
    val saved = (o["bookIdx"] as? kotlinx.serialization.json.JsonPrimitive)?.content?.toDoubleOrNull()?.toInt()?.takeIf { it in Books.all.indices }
    val b = saved ?: 0
    val ch = if (saved != null) (o["chapter"] as? kotlinx.serialization.json.JsonPrimitive)?.content?.toDoubleOrNull()?.toInt() ?: 1 else 1
    val shape = RoundedCornerShape(14.dp)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 64.dp).clip(shape).background(c.gold).clickable(role = Role.Button) { env.openReader(nav, b, ch) }
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(38.dp).clip(RoundedCornerShape(10.dp)).background(Color.Black.copy(alpha = 0.12f)), contentAlignment = Alignment.Center) {
            Icon(PlanIcons.Book, null, tint = c.onGold, modifier = Modifier.size(19.dp))
        }
        Spacer(Modifier.width(8.dp))
        Column(Modifier.weight(1f)) {
            Text("Continue reading", color = c.onGold, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, lineHeight = 19.sp, fontFamily = BibleyFonts.Fraunces)
            Text(refOf(b, ch) + " \u00b7 " + env.vname(env.readerVersion(verA)), color = c.onGold.copy(alpha = 0.8f), fontSize = 12.sp, lineHeight = 16.sp, fontFamily = BibleyFonts.SourceSerif)
        }
        Text("\u2192", color = c.onGold, fontSize = 14.sp)
    }
}

/** Today's plan reading (todayPlanHtml + wirePlanCard). */
@Composable
internal fun PlanToday(st: PlanState, snap: PlansSnapshot, env: PlansEnv, nav: Navigator, onToast: (String) -> Unit) {
    val c = Bibley.colors
    val scope = rememberCoroutineScope()
    val def = st.def
    if (st.complete) {
        Eyebrow(def.name)
        Text("Plan complete. You read all ${st.total} days.", Modifier.padding(vertical = 8.dp), color = c.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif)
        GoldBar(100)
        return
    }
    val rm = PlanLogic.readMap(snap)
    val label = def.labels?.getOrNull(st.idx); val title = def.titles?.getOrNull(st.idx)
    val today = env.clock.day()
    val note = when {
        st.started != null && st.started > today -> "Starts " + startsText(env, st.started) + ". You can read ahead."
        PlanLogic.restTest(snap, env.clock)(today) -> "Rest day today. Nothing scheduled; read ahead if you like."
        else -> null
    }
    Eyebrow("${def.name} · Day ${st.idx + 1} of ${st.total}")
    if (!title.isNullOrEmpty()) Muted(title, Modifier.padding(top = 4.dp))
    Text(label?.ifEmpty { null } ?: com.bibley.feature.plans.data.PlanCatalog.summarize(st.today), Modifier.padding(top = 6.dp),
        fontFamily = BibleyFonts.Fraunces, fontSize = 17.sp, color = PlanColors.goldSoft())
    if (note != null) Muted(note, Modifier.padding(top = 4.dp))
    ButtonRow(Modifier.padding(vertical = 10.dp)) {
        st.today.forEach { ch -> ChapterChip(refOf(ch.b, ch.c), rm[chKey(ch.b, ch.c)].truthy()) { env.openReader(nav, ch.b, ch.c) } }
    }
    GoldBar(st.pct)
    Spacer(Modifier.height(6.dp))
    Muted("${st.doneCount} of ${st.total} days · ${st.pct}%")
    Spacer(Modifier.height(12.dp))
    PlanButton("Mark today's reading done", { scope.launch { env.plans.completeDay()?.let(onToast) } }, icon = PlanIcons.Check, primary = true, block = true)
}

private fun startsText(env: PlansEnv, day: String): String =
    SimpleDateFormat("EEEE, MMM d", Locale.getDefault()).apply { timeZone = env.clock.zone() }.format(env.clock.startOf(day) + 12 * 3_600_000L)

/** BibleyRecap.renderToday: this week's active days and "Your recap". */
@Composable
internal fun RecapButton(nav: Navigator, env: PlansEnv = rememberPlansEnv()) = RecapTodayDots(nav, env)

/** Reading progress card (BibleyProgress.renderCard), opening the native Reading progress screen. */
@Composable
internal fun ProgressCard(nav: Navigator, env: PlansEnv) {
    val prefs by env.watch(PlanKeys.PROGRESS_PREFS)
    val prog by env.watch(PlanKeys.PROGRESS)
    val read by env.watch(PlanKeys.READ)
    if (!Progress.visible(prefs)) return
    val st = remember(prog, read) { Progress.stats(prog, read) }
    RowCard(Progress.cardTitle(st), Progress.cardSub(st), onClick = { nav.open(PlanRoutes.PROGRESS) }) { Ring(st.pct) }
}

/** The memory-verses card on Today and Plans (BibleyMemVerse.renderToday). */
@Composable
internal fun MemoryTodayCard(nav: Navigator, env: PlansEnv, plans: Boolean) {
    val c = Bibley.colors
    val deckRaw by env.watch(PlanKeys.MEMVERSES)
    val prefsRaw by env.watch(PlanKeys.MEMVERSES_PREFS)
    val prefs = MemoryVerses.prefs(prefsRaw)
    if (!prefs.on) {
        if (!plans) PlanButton("My memory verses", { nav.open(PlanRoutes.MEMORIZE_LIST) }, icon = PlanIcons.Brain, small = true, block = true)
        return
    }
    val now = env.clock.now()
    val s = env.memory.stats(MemoryVerses.deck(deckRaw), prefs, now)
    if (s.total == 0) {
        if (plans) return
        RowCard("Memory verses", "Tap a verse, then Memorize, to start", { nav.open(PlanRoutes.MEMORY) }) {
            Icon(PlanIcons.Brain, null, tint = c.gold, modifier = Modifier.size(24.dp))
        }
        return
    }
    val rv = s.due - s.newDue
    val parts = buildList { if (s.newDue > 0) add("${s.newDue} new"); if (rv > 0) add("$rv to review") }
    val sub = if (s.due > 0) parts.joinToString(", ") + (if (s.goal > 0) " · ${minOf(s.today, s.goal)}/${s.goal} today" else if (s.streak > 0) " · " + MemoryVerses.plural(s.streak, "day") + " in a row" else "")
    else (if (s.next > 0) "Next review " + env.memory.whenText(s.next, now) else "All caught up") + " · ${s.mastered} mastered"
    RowCard(if (s.due > 0) "${s.due} due today" else "Memory verses", sub, onClick = {
        if (s.due > 0) nav.open(PlanRoutes.REVIEW) else nav.open(PlanRoutes.MEMORY)
    }, highlighted = s.due > 0) {
        if (s.due > 0) Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Text("${s.due}", fontFamily = BibleyFonts.Fraunces, fontSize = 20.sp, lineHeight = 22.sp, color = PlanColors.goldSoft())
            Text("due", fontSize = 11.sp, lineHeight = 13.sp, color = c.inkSoft, fontFamily = BibleyFonts.SourceSerif)
        } else Icon(PlanIcons.Check, null, tint = c.gold, modifier = Modifier.size(22.dp))
    }
}

/** "This week" (bibley-stats.js's Today card): chapters, time in Bibley and the streak over the last seven days. */
@Composable
internal fun WeekCard(nav: Navigator, env: PlansEnv) {
    val r = env.recap
    val raw = rememberRecapRaw(env)
    val idx = remember(raw) { r.buildIndex(raw) }
    val to = r.today()
    val a = remember(idx) { r.aggregate(idx, r.addDays(to, -6), to) }
    val streak = r.currentStreak(idx)
    PlanCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Eyebrow("This week", PlanIcons.Recap, Modifier.weight(1f))
            PlanButton("Progress", { nav.open(PlanRoutes.RECAP, mapOf("tab" to "week")) }, small = true)
        }
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            WeekTile(a.read.size.toString(), "chapters", Modifier.weight(1f))
            WeekTile(Recap.dur(a.secs), "in Bibley", Modifier.weight(1f))
            WeekTile(streak.n.toString(), "day streak", Modifier.weight(1f))
        }
    }
}

@Composable
private fun WeekTile(value: String, label: String, modifier: Modifier) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(14.dp)
    Column(modifier.clip(shape).background(cardFill()).border(1.dp, c.border, shape).padding(12.dp)) {
        Text(value, color = c.goldSoft, fontFamily = BibleyFonts.Fraunces, fontSize = 24.sp, lineHeight = 26.sp, maxLines = 1)
        Muted(label, Modifier.padding(top = 4.dp))
    }
}

/** The church season card (bibley-calendar.js's Today card). */
@Composable
internal fun SeasonCard(nav: Navigator, env: PlansEnv) {
    val c = Bibley.colors
    val day = env.clock.day()
    val season = Church.seasonOn(day) ?: return
    val year = day.take(4).toInt()
    val next = (Church.year(year).feasts + Church.year(year + 1).feasts).filter { it.first > day }.minByOrNull { it.first }
    PlanCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Eyebrow(Church.feastsOn(day).firstOrNull() ?: season.name, PlanIcons.Past, Modifier.weight(1f))
            PlanButton("Calendar", { nav.open(Routes.CALENDAR) }, small = true)
        }
        Muted(season.about, Modifier.padding(top = 6.dp, bottom = 4.dp))
        if (next != null) {
            // whole days between the two dates, counted in the phone's own calendar
            val n = ((env.clock.startOf(next.first) - env.clock.startOf(day)) / 3_600_000.0 / 24).roundToInt()
            val on = SimpleDateFormat("EEE, MMM d", Locale.US).apply { timeZone = env.clock.zone() }.format(env.clock.startOf(next.first) + 12 * 3_600_000L)
            Text("${next.second} in $n day" + (if (n == 1) "" else "s") + " \u00b7 $on", color = c.ink, fontSize = 14.sp, lineHeight = 20.sp, fontFamily = BibleyFonts.SourceSerif)
        }
    }
}
