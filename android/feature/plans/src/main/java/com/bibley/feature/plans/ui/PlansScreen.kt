package com.bibley.feature.plans.ui

import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.plans.data.PlanCatalog
import com.bibley.feature.plans.data.PlanDef
import com.bibley.feature.plans.data.PlanLogic
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Locale

/** A confirm the screen is asking (bConfirm on the web), shown as a BibleyDialog. */
internal data class Ask(val title: String, val message: String, val ok: String, val cancel: String = "Cancel", val onOk: () -> Unit, val onCancel: () -> Unit = {})

private enum class PlanTab(val label: String) { ACTIVE("Active"), DISCOVER("Discover"), COMPLETED("Completed") }

/** The Plans tab (plansSheet in bibley-features.js), native. */
@Composable
fun PlansScreen(nav: Navigator, env: PlansEnv = rememberPlansEnv()) {
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val snap = rememberPlansSnapshot(env)
    val streak = PlanLogic.streak(snap, env.clock)
    val st = PlanLogic.state(snap)
    var ask by remember { mutableStateOf<Ask?>(null) }

    fun afterStart(def: PlanDef) {
        if (!def.advent) return
        scope.launch {
            val i = env.plans.adventCatchUpDay(); if (i <= 0) return@launch
            val start = env.plans.adventStartDay()
            val whenText = SimpleDateFormat("MMM d", Locale.getDefault()).apply { timeZone = env.clock.zone() }.format(env.clock.startOf(start) + 12 * 3_600_000L)
            ask = Ask("Catch up on Advent?", "Advent began $whenText. Start at today's reading (Day ${i + 1}) and skip the days before?\n\n\"Start at Day 1\" reads from the beginning.",
                "Start at Day ${i + 1}", "Start at Day 1", onOk = { scope.launch { env.plans.adventSkipTo(i) } })
        }
    }

    fun start(def: PlanDef, resume: Boolean) {
        scope.launch { env.plans.start(def.id, resume)?.let(toast::show); if (!resume) afterStart(def) }
    }

    PlanPage("Reading plans", onBack = null, toast = toast, trailing = { StreakPill(streak.n) }) {
        PlanCard {
            StreakRow(streak.n, streak.today)
            RecapButton(nav, env)
            ProgressCard(nav, env)
            MemoryTodayCard(nav, env, plans = true)
        }
        if (st != null) PlanCard(gold = true, tinted = true) { PlanToday(st, snap, env, nav) { toast.show(it) } }
        Eyebrow(if (st != null) "Switch plan" else "Pick a plan", modifier = Modifier.padding(top = 6.dp, bottom = 10.dp))
        // Side by side, sharing the width, as on the web page.
        Row(Modifier.fillMaxWidth().padding(bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PlanButton("+ Make your own plan", { nav.open(PlanRoutes.PLAN_MAKER) }, Modifier.weight(1f), primary = true)
            PlanButton("Help me build a plan", { nav.open(PlanRoutes.PLAN_QUIZ) }, Modifier.weight(1f))
        }
        val mine = PlanCatalog.myPlans(snap.myPlans).map(PlanCatalog::custom)
        var tab by rememberSaveable { mutableStateOf(PlanTab.DISCOVER) }
        // The web page has no tabs: they only filter the plan list, so every web button stays where the web has it.
        SegmentedTabs(PlanTab.entries.map { it.label }, tab.ordinal, { tab = PlanTab.entries[it] }, Modifier.padding(bottom = 12.dp))
        @Composable fun row(def: PlanDef, finished: Boolean = false) {
            val cur = st != null && st.def.id == def.id
            val paused = if (cur || finished) 0 else PlanLogic.pausedDays(snap, def.id)
            val res = paused > 0
            val blurb = (if (def.custom) def.blurb.ifEmpty { "${def.days.size} days" } else def.blurb) + (if (res) " · paused at day ${paused + 1}" else if (finished) " · completed" else "")
            PlanRow(def, blurb,
                progress = if (finished) 100 else if (res) paused * 100 / maxOf(1, def.days.size) else null,
                onEdit = if (def.custom) ({ nav.open(PlanRoutes.PLAN_MANAGE, mapOf("id" to def.id)) }) else null,
                onResume = if (res) ({ start(def, true) }) else null,
                startLabel = if (cur || res || finished) "Restart" else "Start", startPrimary = !(cur || res || finished),
                onStart = {
                    if (st == null && !res) start(def, false)
                    else if (cur || res) ask = Ask("Restart plan?", "Restart this plan from Day 1?", "Restart", onOk = { start(def, false) })
                    else ask = Ask("Switch reading plan?", "Switch to \"${def.name}\"? Your progress on the current plan is kept, so you can resume it later (your streak stays).",
                        "Switch plan", onOk = { start(def, false) })
                })
        }
        val all = mine + PlanCatalog.builtIn
        when (tab) {
            PlanTab.DISCOVER -> {
                if (mine.isNotEmpty()) {
                    Eyebrow("My plans", modifier = Modifier.padding(top = 6.dp, bottom = 10.dp))
                    mine.forEach { row(it) }
                    Eyebrow("Bibley plans", modifier = Modifier.padding(top = 6.dp, bottom = 10.dp))
                }
                PlanCatalog.builtIn.forEach { row(it) }
            }
            // the plan in progress and the ones set aside part way
            PlanTab.ACTIVE -> {
                val going = all.filter { !PlanLogic.isCompleted(snap, it) && (it.id == st?.def?.id || PlanLogic.pausedDays(snap, it.id) > 0) }
                if (going.isEmpty()) Muted("No plan in progress.")
                going.forEach { row(it) }
            }
            PlanTab.COMPLETED -> {
                val finished = all.filter { PlanLogic.isCompleted(snap, it) }
                if (finished.isEmpty()) Muted("Plans you finish show here.")
                finished.forEach { row(it, finished = true) }
            }
        }
    }
    ask?.let { a ->
        BibleyDialog(a.title, a.message, confirmLabel = a.ok, dismissLabel = a.cancel,
            onConfirm = { ask = null; a.onOk() }, onDismiss = { ask = null; a.onCancel() })
    }
}

@Composable
private fun PlanRow(def: PlanDef, blurb: String, progress: Int?, onEdit: (() -> Unit)?, onResume: (() -> Unit)?, startLabel: String, startPrimary: Boolean, onStart: () -> Unit) {
    val c = Bibley.colors
    PlanCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).clip(RoundedCornerShape(24.dp)).background(c.background), contentAlignment = Alignment.Center) {
                Icon(PlanIcons.plan(def.icon), null, tint = c.gold, modifier = Modifier.size(22.dp))
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(def.name, fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp, color = c.ink)
                Muted(blurb)
            }
            if (onEdit == null && onResume == null) { Spacer(Modifier.width(8.dp)); PlanButton(startLabel, onStart, small = true, primary = startPrimary) }
        }
        if (progress != null) { Spacer(Modifier.height(10.dp)); GoldBar(progress) }
        if (onEdit != null || onResume != null) {
            Spacer(Modifier.height(10.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                if (onEdit != null) PlanButton("Edit", onEdit, small = true)
                if (onResume != null) PlanButton("Resume", onResume, small = true, primary = true)
                PlanButton(startLabel, onStart, small = true, primary = startPrimary)
            }
        }
    }
}
