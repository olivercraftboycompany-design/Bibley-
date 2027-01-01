package com.bibley.feature.grow.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.grow.data.CalEvent
import com.bibley.feature.grow.data.Calendars
import com.bibley.feature.grow.data.Church
import com.bibley.feature.grow.data.Dates
import com.bibley.feature.grow.data.GrowKeys
import com.bibley.feature.grow.data.PlanOnDay
import kotlinx.coroutines.delay

private val FEAST = Color(0xFFE9CF7A)
private val PLAN = Color(0xFF93ABD0)
private val PLAN_DONE = Color(0xFF6FA577)

/** bibley-calendar.js: a month with church seasons and feasts, the reading plan and the user's events. */
@Composable
fun CalendarScreen(nav: Navigator, env: GrowEnv, startDay: String? = null) {
    val today = env.clock.day()
    var sel by remember { mutableStateOf(startDay ?: today) }
    var month by remember { mutableStateOf((startDay ?: today).take(7)) }
    var editing by remember { mutableStateOf<CalEvent?>(null) }
    val eventsRaw by env.watch(GrowKeys.CALENDAR)
    val prefsRaw by env.watch(GrowKeys.CALENDAR_PREFS)
    val planRaw by env.watch(GrowEnv.PLAN_KEY)
    val myPlansRaw by env.watch(GrowEnv.MY_PLANS_KEY)
    val events = remember(eventsRaw) { env.calendar.events(eventsRaw) }
    val plan = remember(planRaw, myPlansRaw) { env.plan(planRaw, myPlansRaw) }
    val orthodox = env.calendar.orthodox(prefsRaw)
    val newEvent = { editing = CalEvent(null, date = sel) }

    editing?.let { e ->
        BackHandler { editing = null }
        EventEditor(nav, env, e, onDone = { day ->
            if (day != null) { sel = day; month = day.take(7) }
            editing = null
        })
        return
    }

    GrowPage("Calendar", { nav.back() }, actionLabel = "+ Add", onAction = newEvent) {
        Scroller {
            val year = month.take(4).toInt()
            val mon = month.drop(5).toInt()
            val season = Church.seasonOn(sel)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Btn("\u2039", { month = Dates.addMonths(month, -1) }, Modifier.semantics { contentDescription = "Previous month" })
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("${Dates.MONTHS[mon - 1]} $year", style = MaterialTheme.typography.titleMedium)
                    if (season != null) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Dot(Color(season.color), 8)
                        Soft(season.name)
                    }
                }
                Btn("\u203a", { month = Dates.addMonths(month, 1) }, Modifier.semantics { contentDescription = "Next month" })
            }

            Column(
                Modifier.pointerInput(Unit) {
                    var dx = 0f
                    detectHorizontalDragGestures(
                        onDragStart = { dx = 0f },
                        onDragEnd = { if (kotlin.math.abs(dx) > 60.dp.toPx()) month = Dates.addMonths(month, if (dx < 0) 1 else -1) },
                    ) { _, d -> dx += d }
                },
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(Modifier.fillMaxWidth()) {
                    Dates.WEEKDAYS.forEach { Box(Modifier.weight(1f), contentAlignment = Alignment.Center) { Soft(it.take(1)) } }
                }
                val lead = Dates.weekday("$month-01")
                val cells = List(lead) { 0 } + (1..Dates.daysIn(year, mon)).toList()
                cells.chunked(7).forEach { week ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        week.forEach { d ->
                            if (d == 0) Box(Modifier.weight(1f)) else {
                                val day = "$month-${Dates.pad(d)}"
                                val feasts = Church.feastsOn(day, orthodox)
                                val count = Calendars.eventsOn(events, day).size
                                val reading = Calendars.planOn(plan, day) as? PlanOnDay.Reading
                                DayCell(
                                    Modifier.weight(1f), d, Church.seasonOn(day)?.color, day == today, day == sel,
                                    listOfNotNull(
                                        FEAST.takeIf { feasts.isNotEmpty() },
                                        reading?.let { if (it.done) PLAN_DONE else PLAN },
                                        Bibley.colors.gold.takeIf { count > 0 },
                                    ),
                                    Dates.label(day, 9) + (if (feasts.isNotEmpty()) ", " + feasts.joinToString(", ") else "") +
                                        (if (count > 0) ", $count event" + (if (count > 1) "s" else "") else ""),
                                ) { sel = day }
                            }
                        }
                        repeat(7 - week.size) { Box(Modifier.weight(1f)) }
                    }
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                listOf(FEAST to "Feast", PLAN to "Plan reading", Bibley.colors.gold to "Your events").forEach { (color, label) ->
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) { Dot(color); Soft(label) }
                }
                Box(Modifier.weight(1f))
                if (month != today.take(7)) Btn("Today", { sel = today; month = today.take(7) })
            }

            DayPanel(nav, env, sel, orthodox, events, plan?.let { Calendars.planOn(it, sel) }, onEdit = { editing = it }, onAdd = newEvent)

            Row(
                Modifier.fillMaxWidth().clickable(role = Role.Checkbox) { env.save(nav) { env.calendar.setOrthodox(!orthodox) } },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Checkbox(orthodox, null, Modifier.padding(end = 8.dp), colors = CheckboxDefaults.colors(checkedColor = Bibley.colors.gold))
                Soft("Also show Orthodox Easter")
            }
            Soft("Church seasons follow the Western calendar, worked out for each year (Easter by the Gregorian computus). Traditions differ in some dates and colours.")
        }
    }
}

@Composable
private fun Dot(color: Color, size: Int = 6) = Box(Modifier.size(size.dp).clip(CircleShape).background(color))

@Composable
private fun DayCell(modifier: Modifier, day: Int, season: Long?, today: Boolean, selected: Boolean, dots: List<Color>, label: String, onClick: () -> Unit) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(10.dp)
    Column(
        modifier.heightIn(min = 52.dp).clip(shape).background(c.surface).border(if (selected) 2.dp else 1.dp, if (selected) c.gold else c.border, shape)
            .clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label },
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        Box(Modifier.fillMaxWidth().height(3.dp).background(season?.let { Color(it) } ?: Color.Transparent))
        Box(Modifier.size(24.dp).clip(CircleShape).background(if (today) c.gold else Color.Transparent), contentAlignment = Alignment.Center) {
            Text("$day", style = MaterialTheme.typography.bodySmall, color = if (today) c.onGold else c.ink)
        }
        Row(Modifier.height(8.dp), horizontalArrangement = Arrangement.spacedBy(3.dp)) { dots.forEach { Dot(it) } }
    }
}

@Composable
private fun DayPanel(
    nav: Navigator,
    env: GrowEnv,
    sel: String,
    orthodox: Boolean,
    events: List<CalEvent>,
    plan: PlanOnDay?,
    onEdit: (CalEvent) -> Unit,
    onAdd: () -> Unit,
) {
    val season = Church.seasonOn(sel)
    val feasts = Church.feastsOn(sel, orthodox)
    Eyebrow(Dates.label(sel, 9, year = true))
    if (season != null) Card(edge = Color(season.color)) {
        Eyebrow(season.name)
        if (feasts.isNotEmpty()) Text(feasts.joinToString(" · "), style = MaterialTheme.typography.titleSmall)
        Soft(season.about)
        Btn("Read ${Calendars.refOf(season.book, season.chapter)}", { env.openPassage(nav, season.book, season.chapter) })
    }
    when (plan) {
        is PlanOnDay.Rest -> Card { Eyebrow(plan.name); Soft("A rest day in your plan.") }
        is PlanOnDay.Reading -> Card {
            Eyebrow(plan.name)
            Text("Day ${plan.day}: ${plan.info.label}" + if (plan.done) " \u2713" else "", style = MaterialTheme.typography.titleMedium)
            plan.info.chapters.firstOrNull()?.let { (b, c) -> Btn("Start reading", { env.openPassage(nav, b, c) }) }
        }
        null -> {}
    }
    Calendars.eventsOn(events, sel).forEach { e -> ListRow(e.title.ifEmpty { "Event" }, e.subtitle(), { onEdit(e) }, extra = e.ref) }
    Btn("+ Add an event or reminder", onAdd)
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
internal fun EventEditor(nav: Navigator, env: GrowEnv, initial: CalEvent, onDone: (day: String?) -> Unit) {
    var e by remember(initial) { mutableStateOf(initial) }
    var error by remember { mutableStateOf("") }
    var pickDate by remember { mutableStateOf(false) }
    var pickTime by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val isNew = initial.id == null
    LaunchedEffect(error) { if (error.isNotEmpty()) { delay(4000); error = "" } }

    val save = {
        when {
            e.title.isBlank() -> error = "Give the event a title"
            e.ref.isNotBlank() && Calendars.parseRef(e.ref) == null -> error = "That verse doesn't look like a reference"
            else -> {
                val out = e.copy(date = e.date.ifEmpty { env.clock.day() })
                if (out.remind.isNotEmpty()) env.askNotifications()
                env.save(nav) { env.calendar.save(out) }
                onDone(out.date)
            }
        }
    }

    GrowPage(if (isNew) "New event" else "Edit event", { onDone(null) }, actionLabel = "Save", onAction = save) {
        Scroller {
            if (error.isNotEmpty()) Text(error, color = Bibley.colors.danger, style = MaterialTheme.typography.titleSmall)
            Field("Title", e.title, { e = e.copy(title = it.take(80)) }, "Bible study, prayer meeting, church\u2026")
            Soft("Date")
            Btn(Dates.label(e.date.ifEmpty { env.clock.day() }, 9, year = true), { pickDate = true }, Modifier.fillMaxWidth())
            Soft("Time (optional)")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Btn(if (e.time.isEmpty()) "All day" else Calendars.time12(e.time), { pickTime = true }, Modifier.weight(1f))
                if (e.time.isNotEmpty()) Btn("Clear", { e = e.copy(time = "") })
            }
            Soft("Reminder")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Calendars.REMIND.forEach { (v, label) -> Chip(label, e.remind == v, { e = e.copy(remind = v) }) }
            }
            Soft("Repeat")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Calendars.REPEAT.forEach { (v, label) -> Chip(label, e.repeat == v, { e = e.copy(repeat = v) }) }
            }
            Field("Verse (optional)", e.ref, { e = e.copy(ref = it) }, "Psalm 118:24")
            Field("Note", e.note, { e = e.copy(note = it) }, lines = 3)
            if (e.remind.isNotEmpty() && e.time.isEmpty()) Soft("Reminders for all-day events come at 8:00 AM.")
            else if (e.remind.isNotEmpty() && !env.notificationsAllowed()) Soft("Bibley will ask to show notifications so the reminder can reach you.")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Btn("Save", save, primary = true)
                if (!isNew) Btn("Delete", { confirmDelete = true }, danger = true)
            }
        }
    }

    if (pickDate) {
        val state = rememberDatePickerState(initialSelectedDateMillis = Dates.utcMillis(e.date.ifEmpty { env.clock.day() }))
        DatePickerDialog(
            onDismissRequest = { pickDate = false },
            confirmButton = { Btn("OK", { state.selectedDateMillis?.let { e = e.copy(date = Dates.ofUtcMillis(it)) }; pickDate = false }, primary = true) },
            dismissButton = { Btn("Cancel", { pickDate = false }) },
        ) { DatePicker(state) }
    }
    if (pickTime) {
        val parts = e.time.split(":")
        val state = rememberTimePickerState(parts.getOrNull(0)?.toIntOrNull() ?: 8, parts.getOrNull(1)?.toIntOrNull() ?: 0, is24Hour = false)
        Dialog(onDismissRequest = { pickTime = false }) {
            Surface(shape = RoundedCornerShape(14.dp), color = Bibley.colors.surface) {
                Column(Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    TimePicker(state)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Btn("Cancel", { pickTime = false })
                        Btn("OK", { e = e.copy(time = "${Dates.pad(state.hour)}:${Dates.pad(state.minute)}"); pickTime = false }, primary = true)
                    }
                }
            }
        }
    }
    if (confirmDelete) BibleyDialog(
        "Delete event?", "Delete this event from all your devices?", confirmLabel = "Delete", danger = true,
        onConfirm = { confirmDelete = false; env.save(nav) { env.calendar.delete(initial.id!!) }; onDone(null) },
        onDismiss = { confirmDelete = false },
    )
}
