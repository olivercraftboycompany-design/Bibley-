package com.bibley.feature.grow.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.grow.data.Calendars
import com.bibley.feature.grow.data.Dates
import com.bibley.feature.grow.data.Fast
import com.bibley.feature.grow.data.Fasts
import com.bibley.feature.grow.data.GrowKeys
import kotlinx.coroutines.delay

/** bibley-fasting.js: start a fast, watch the timer, keep notes, and look back at finished fasts. */
@Composable
fun FastingScreen(nav: Navigator, env: GrowEnv) {
    val raw by env.watch(GrowKeys.FASTS)
    val active = remember(raw) { env.fasting.active(raw) }
    val history = remember(raw) { env.fasting.history(raw) }
    var detail by remember { mutableStateOf<Fast?>(null) }

    detail?.let { f ->
        BackHandler { detail = null }
        FastDetail(nav, env, f) { detail = null }
        return
    }

    GrowPage("Fasting", { nav.back() }) {
        Scroller {
            if (active != null) ActiveFast(nav, env, active) else StartFast(nav, env)

            val (ref, text) = Fasts.verseFor(env.clock.day())
            ListRow(ref, text, { Calendars.parseRef(ref)?.let { env.openPassage(nav, it.b, it.c, it.v) } })

            Eyebrow("Your fasts")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Tile("${history.size}", "completed")
                Tile(history.maxOfOrNull { it.lasted }?.takeIf { it > 0 }?.let(Fasts::hours) ?: "\u2013", "longest")
                Tile(history.sumOf { it.lasted }.takeIf { it > 0 }?.let(Fasts::hours) ?: "\u2013", "in all")
            }
            if (history.isEmpty()) Soft("Fasts you finish show here.")
            history.take(60).forEach { f ->
                val goal = if (f.goal <= 0) "" else if (f.lasted >= f.goal * 3_600_000L) " \u2713" else " of ${f.goal} h"
                ListRow(
                    "${Fasts.kindName(f.kind)} · ${Fasts.hours(f.lasted)}$goal",
                    listOf(f.focus, f.notes).filter { it.isNotEmpty() }.joinToString(" · ").ifEmpty { "No notes" },
                    { detail = f },
                    right = Dates.label(env.clock.day(f.start), 3, short = true),
                )
            }
        }
    }
}

@Composable
private fun ActiveFast(nav: Navigator, env: GrowEnv, a: Fast) {
    var notes by remember(a.id) { mutableStateOf(a.notes) }
    var now by remember { mutableStateOf(env.clock.now()) }
    var confirmCancel by remember { mutableStateOf(false) }
    val latest by rememberUpdatedState(notes)
    val stored by rememberUpdatedState(a.notes)

    LaunchedEffect(a.id) { while (true) { now = env.clock.now(); delay(1000) } }
    // Notes changed on another device while this screen is open show up, unless there's unsaved typing here.
    var seen by remember(a.id) { mutableStateOf(a.notes) }
    LaunchedEffect(a.notes) { if (notes == seen) notes = a.notes; seen = a.notes }
    LaunchedEffect(notes) {
        if (notes != stored) { delay(600); env.save(nav) { env.fasting.saveNotes(a.id, notes) } }
    }
    DisposableEffect(a.id) {
        onDispose { if (latest != stored) env.save(nav) { env.fasting.saveNotes(a.id, latest) } }
    }

    val ms = now - a.start
    Card {
        Eyebrow(Fasts.kindName(a.kind))
        val startDay = env.clock.day(a.start)
        Soft("since " + env.clock.time(a.start) + if (startDay != env.clock.day()) ", " + Dates.label(startDay, short = true) else "")
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Ring(if (a.goal > 0) (ms / (a.goal * 3_600_000.0)).toFloat().coerceIn(0f, 1f) else 0f)
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(Fasts.hms(ms), style = MaterialTheme.typography.headlineMedium)
                Soft(if (a.goal > 0) "goal ${a.goal} h" else "no goal")
            }
        }
        if (a.focus.isNotEmpty()) Text("Praying for: ${a.focus}", Modifier.fillMaxWidth(), style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center)
        Field("Notes and prayers", notes, { notes = it }, "What is God showing you?", lines = 3)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Btn("End the fast", { env.save(nav) { env.fasting.end(a.id, latest) } }, primary = true)
            Btn("Cancel it", { confirmCancel = true })
        }
    }
    if (confirmCancel) BibleyDialog(
        "Cancel this fast?", "It won't be kept in your history.", confirmLabel = "Cancel fast", dismissLabel = "Keep fasting", danger = true,
        onConfirm = { confirmCancel = false; env.save(nav) { env.fasting.delete(a.id) } },
        onDismiss = { confirmCancel = false },
    )
}

@Composable
private fun Ring(progress: Float) {
    val c = Bibley.colors
    Canvas(Modifier.size(190.dp)) {
        val w = 12.dp.toPx()
        val inset = androidx.compose.ui.geometry.Offset(w / 2, w / 2)
        val arc = androidx.compose.ui.geometry.Size(size.width - w, size.height - w)
        drawArc(c.border, 0f, 360f, false, inset, arc, style = Stroke(w))
        if (progress > 0f) drawArc(c.gold, -90f, 360f * progress, false, inset, arc, style = Stroke(w, cap = StrokeCap.Round))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StartFast(nav: Navigator, env: GrowEnv) {
    var kind by remember { mutableStateOf("meal") }
    var goal by remember { mutableStateOf(16) }
    var focus by remember { mutableStateOf("") }
    Card {
        Eyebrow("Start a fast")
        Soft("Kind")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Fasts.KINDS.forEach { (v, label) -> Chip(label, kind == v, { kind = v }) }
        }
        Soft("Goal")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Fasts.GOALS.forEach { g -> Chip("$g h", goal == g, { goal = g }) }
            Chip("No goal", goal == 0, { goal = 0 })
        }
        Field("What are you praying about? (optional)", focus, { focus = it.take(120) }, "Guidance, a friend, our church\u2026")
        Btn("Start now", {
            if (goal > 0) env.askNotifications()
            env.save(nav) { env.fasting.start(kind, goal, focus) }
        }, Modifier.fillMaxWidth(), primary = true)
        Soft("If you are pregnant, have a medical condition or take medication, talk with your doctor before fasting from food.")
    }
}

@Composable
private fun FastDetail(nav: Navigator, env: GrowEnv, f: Fast, onClose: () -> Unit) {
    var confirm by remember { mutableStateOf(false) }
    GrowPage(Fasts.kindName(f.kind), onClose) {
        Column(Modifier.fillMaxSize()) {
            Scroller {
                Text(Fasts.hours(f.lasted) + if (f.goal > 0) " (goal ${f.goal} h)" else "", style = MaterialTheme.typography.titleMedium)
                Soft(Dates.label(env.clock.day(f.start), 9, year = true) + ", " + env.clock.time(f.start) + " to " + env.clock.time(f.end))
                if (f.focus.isNotEmpty()) Text("Praying for: ${f.focus}", style = MaterialTheme.typography.bodyMedium)
                if (f.notes.isNotEmpty()) Text(f.notes, style = MaterialTheme.typography.bodyMedium)
                Btn("Delete", { confirm = true }, danger = true)
            }
        }
    }
    if (confirm) BibleyDialog(
        "Delete fast?", "Delete this fast from your history?", confirmLabel = "Delete", danger = true,
        onConfirm = { confirm = false; env.save(nav) { env.fasting.delete(f.id) }; onClose() },
        onDismiss = { confirm = false },
    )
}
