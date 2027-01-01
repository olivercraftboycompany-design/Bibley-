package com.bibley.feature.plans.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.Wisdom
import com.bibley.feature.plans.data.long
import com.bibley.feature.plans.data.str
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import java.text.SimpleDateFormat
import java.util.Locale

/**
 * Daily dose of wisdom: past 7 days and saved passages (pastSheet in bibley-wisdom.js). This is the app's one wisdom
 * screen: Today's "Past days" opens it, and so does the Study tools list (route [WISDOM_HUB_ROUTE], feature:reference's
 * web:reference-wisdom), which adds a Today tab since it has no Today card above it.
 */
@Composable
fun WisdomPastScreen(nav: Navigator, env: PlansEnv = rememberPlansEnv(), startTab: String = "past", showToday: Boolean = false) {
    val c = Bibley.colors
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    var tab by remember { mutableStateOf(if (startTab == "today" && !showToday) "past" else startTab.takeIf { it in setOf("today", "past", "saved") } ?: "past") }
    val daysRaw by env.watch(PlanKeys.WISDOM_DAYS)
    val savedRaw by env.watch(PlanKeys.WISDOM_SAVED)
    val saved = Wisdom.saved(savedRaw)
    val today = env.clock.day()
    val opened = Wisdom.days(daysRaw)

    fun label(day: String): String = when (day) {
        today -> "Today"; env.clock.addDays(today, -1) -> "Yesterday"
        else -> runCatching { SimpleDateFormat("EEE, MMM d", Locale.getDefault()).apply { timeZone = env.clock.zone() }.format(env.clock.startOf(day) + 12 * 3_600_000L) }.getOrDefault(day)
    }

    PlanPage("Daily dose of wisdom", onBack = { nav.back() }, toast = toast) {
        val savedList = saved.values.mapNotNull { it as? JsonObject }.sortedByDescending { it.long("at") ?: 0L }
        Row(Modifier.fillMaxWidth().padding(bottom = 12.dp).clip(RoundedCornerShape(22.dp)).border(1.dp, c.border, RoundedCornerShape(22.dp)).padding(3.dp)) {
            ((if (showToday) listOf("today" to "Today") else emptyList()) +
                listOf("past" to "Past 7 days", "saved" to "Saved (${savedList.size})")).forEach { (v, l) ->
                val on = tab == v
                Box(Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).background(if (on) c.gold.copy(alpha = 0.16f) else Color.Transparent)
                    .clickable(role = Role.Tab) { tab = v }.padding(vertical = 9.dp), contentAlignment = Alignment.Center) {
                    Text(l, color = if (on) c.gold else c.inkSoft, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif)
                }
            }
        }
        if (tab == "today") {
            val w = remember(today) { env.wisdom.pick(today) }
            androidx.compose.runtime.LaunchedEffect(today) { Wisdom.markOpened(env.kv, today) }
            val isSaved = saved[w.passage.ref] != null
            PlanCard {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Eyebrow("Daily dose of wisdom", PlanIcons.Lamp, Modifier.weight(1f))
                    WisdomStreak(Wisdom.streak(daysRaw, env.clock))
                }
                WisdomPassage(w.passage) { openRef(env, nav, w.passage.ref) }
                Spacer(Modifier.height(10.dp))
                ButtonRow {
                    PlanButton("Share", { env.actions.share("Daily Dose of Wisdom", Wisdom.shareText(w.passage)) }, icon = PlanIcons.Share, small = true)
                    PlanButton(if (isSaved) "Saved" else "Save", {
                        scope.launch { toast.show(if (Wisdom.toggleSave(env.kv, w, env.clock.now())) "Saved ✓" else "Removed from saved") }
                    }, icon = if (isSaved) PlanIcons.Saved else PlanIcons.Save, small = true, highlighted = isSaved)
                }
            }
        } else {
            data class Item(val w: Wisdom.Daily, val label: String, val seen: Boolean)
            val items = if (tab == "past") (0 until 7).map { i -> val d = env.clock.addDays(today, -i); Item(env.wisdom.pick(d), label(d), d in opened) }
            else savedList.map { s ->
                val day = s.str("day")
                Item(Wisdom.Daily(Wisdom.Passage(s.str("ref") ?: "", s.str("text") ?: "", s.str("note") ?: ""), day ?: ""), if (day != null) "From " + label(day) else "Saved", false)
            }
            if (items.isEmpty()) Muted("Nothing saved yet. Tap Save on a daily dose to keep it here.", Modifier.fillMaxWidth().padding(vertical = 18.dp), align = TextAlign.Center)
            items.forEach { it ->
                val isSaved = saved[it.w.passage.ref] != null
                PlanCard {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text(it.label, Modifier.weight(1f), fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp, color = PlanColors.goldSoft())
                        if (tab == "past") Muted(if (it.seen) "Opened" else "Missed")
                    }
                    WisdomPassage(it.w.passage) { openRef(env, nav, it.w.passage.ref) }
                    Spacer(Modifier.height(10.dp))
                    ButtonRow {
                        PlanButton("Share", { env.actions.share("Daily Dose of Wisdom", Wisdom.shareText(it.w.passage)) }, icon = PlanIcons.Share, small = true)
                        PlanButton(if (isSaved) "Saved" else "Save", {
                            scope.launch { toast.show(if (Wisdom.toggleSave(env.kv, it.w, env.clock.now())) "Saved ✓" else "Removed from saved") }
                        }, icon = if (isSaved) PlanIcons.Saved else PlanIcons.Save, small = true, highlighted = isSaved)
                    }
                }
            }
        }
        if (!showToday) PlanButton("Back to Today", { nav.back() }, block = true)
    }
}

/** feature:reference's route for its Daily dose of wisdom entry (RefRoutes.WISDOM); plans draws it (one wisdom screen). */
const val WISDOM_HUB_ROUTE = "web:reference-wisdom"
