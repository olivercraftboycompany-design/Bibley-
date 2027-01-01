package com.bibley.feature.plans.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.foundation.BorderStroke
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.feature.plans.data.Days
import com.bibley.feature.plans.data.PlansClock
import java.util.Calendar
import java.util.TimeZone

/** A toast shown by the next screen (the web's toast that stays up after a sheet closes). */
object PendingToast {
    @Volatile private var msg: String? = null
    fun set(m: String) { msg = m }
    fun take(): String? = msg.also { msg = null }
}

/** .pm-lab: a small label over a field. */
@Composable
fun FieldLabel(text: String, modifier: Modifier = Modifier) {
    Text(text, modifier.padding(top = 10.dp, bottom = 6.dp), color = Bibley.colors.inkSoft, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold)
}

/** .fx-seg: a row of options, one on. */
@Composable
fun SegRow(options: List<Pair<String, String>>, selected: String?, modifier: Modifier = Modifier, onSelect: (String) -> Unit) {
    val c = Bibley.colors
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, c.border, RoundedCornerShape(12.dp)).padding(3.dp)) {
        options.forEach { (v, l) ->
            val on = v == selected
            Box(Modifier.weight(1f).clip(RoundedCornerShape(9.dp)).background(if (on) c.gold.copy(alpha = 0.16f) else Color.Transparent)
                .clickable(role = Role.Tab) { onSelect(v) }.padding(vertical = 9.dp, horizontal = 2.dp), contentAlignment = Alignment.Center) {
                Text(l, color = if (on) c.gold else c.inkSoft, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif, maxLines = 1)
            }
        }
    }
}

/** .fx-chip / .fx-tab that toggles (aria-pressed). */
@Composable
fun ToggleChip(text: String, on: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(999.dp)
    Text(text, modifier.clip(shape).background(if (on) c.gold.copy(alpha = 0.16f) else Color.Transparent)
        .border(1.dp, if (on) c.gold else c.border, shape).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 12.dp, vertical = 7.dp),
        color = if (on) c.gold else c.ink, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ChipFlow(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    FlowRow(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { content() }
}

/** A whole-number field (type=number). */
@Composable
fun NumberField(value: String, onChange: (String) -> Unit, modifier: Modifier = Modifier) {
    val c = Bibley.colors; val shape = RoundedCornerShape(10.dp)
    BasicTextField(value, { t -> onChange(t.filter { it.isDigit() || it == '.' }.take(6)) },
        modifier.width(92.dp).clip(shape).border(1.dp, c.border, shape).background(c.surface.copy(alpha = 0.6f)).padding(horizontal = 12.dp, vertical = 10.dp),
        textStyle = TextStyle(color = c.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif), cursorBrush = SolidColor(c.gold), singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
}

/** A date field (type=date): shows the day, opens a Bibley-styled calendar. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DateField(day: String, clock: PlansClock, label: String, modifier: Modifier = Modifier, min: String? = null, max: String? = null, onPick: (String) -> Unit) {
    val c = Bibley.colors; val shape = RoundedCornerShape(10.dp)
    var open by remember { mutableStateOf(false) }
    Text(if (Days.isDay(day)) com.bibley.feature.plans.data.PlanMaker.fmtDay(clock, day, long = true) else "Pick a date",
        modifier.clip(shape).border(1.dp, c.border, shape).background(c.surface.copy(alpha = 0.6f)).clickable(role = Role.Button) { open = true }
            .padding(horizontal = 12.dp, vertical = 10.dp), color = c.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif)
    if (open) {
        val utc = TimeZone.getTimeZone("UTC")
        fun toMs(d: String): Long? { val p = Days.parts(d) ?: return null; return Calendar.getInstance(utc).apply { clear(); set(p.first, p.second - 1, p.third) }.timeInMillis }
        val minMs = min?.let(::toMs); val maxMs = max?.let(::toMs)
        val state = rememberDatePickerState(initialSelectedDateMillis = toMs(day),
            selectableDates = object : androidx.compose.material3.SelectableDates { override fun isSelectableDate(utcTimeMillis: Long) = (minMs == null || utcTimeMillis >= minMs) && (maxMs == null || utcTimeMillis <= maxMs) })
        Dialog(onDismissRequest = { open = false }) {
            Surface(shape = RoundedCornerShape(6.dp), color = c.surface, border = BorderStroke(1.dp, c.border)) {
                Column(Modifier.padding(bottom = 8.dp)) {
                    DatePicker(state, title = { Text(label, Modifier.padding(start = 20.dp, top = 16.dp), color = c.ink, fontFamily = BibleyFonts.Fraunces) }, showModeToggle = false,
                        colors = DatePickerDefaults.colors(containerColor = c.surface, selectedDayContainerColor = c.gold, selectedDayContentColor = c.onGold, todayDateBorderColor = c.gold,
                            todayContentColor = c.gold, dayContentColor = c.ink, weekdayContentColor = c.inkSoft, navigationContentColor = c.ink, yearContentColor = c.ink, subheadContentColor = c.inkSoft,
                            headlineContentColor = c.ink, titleContentColor = c.ink, currentYearContentColor = c.gold, selectedYearContainerColor = c.gold, selectedYearContentColor = c.onGold))
                    Row(Modifier.fillMaxWidth().padding(end = 12.dp), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = { open = false }) { Text("Cancel", color = c.inkSoft) }
                        TextButton(onClick = {
                            state.selectedDateMillis?.let { ms -> val cal = Calendar.getInstance(utc).apply { timeInMillis = ms }
                                onPick(Days.fmt(cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.DAY_OF_MONTH))) }
                            open = false
                        }) { Text("OK", color = c.gold) }
                    }
                }
            }
        }
    }
}

/** The step dots at the top of the quiz (.pm-dots). */
@Composable
fun Dots(n: Int, on: Int) {
    val c = Bibley.colors
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        repeat(n) { i -> Box(Modifier.size(8.dp).clip(CircleShape).background(if (i <= on) c.gold else c.border)) }
    }
}

@Composable fun Gap(h: Int = 8) = Spacer(Modifier.height(h.dp))

/** An underlined text button (the web's .fx-muted link buttons). */
@Composable
fun TextLink(text: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Text(text, modifier.clickable(role = Role.Button, onClick = onClick).padding(vertical = 6.dp), color = Bibley.colors.inkSoft, fontSize = 13.sp,
        fontFamily = BibleyFonts.SourceSerif, textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline)
}
