package com.bibley.feature.settings

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.settings.data.TimeWithGod
import com.bibley.feature.settings.data.Votd
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive

/** The verse of the day for the Time with God screen (votd()), loaded once per screen. */
@Composable
internal fun rememberVotd(c: SettingsController): Votd.Verse? {
    var v by remember { mutableStateOf<Votd.Verse?>(null) }
    LaunchedEffect(Unit) {
        val ver = c.kv.get(WebKeys.VERSION_A)?.trim('"')?.takeIf { it.isNotEmpty() }
        v = Votd.load(c.kv, { version, b, ch, vs -> c.platform.verseText(version, b, ch, vs) }, ver)
    }
    return v
}

/** openRef(ref): saves the reading position (bible_last_pos_v1, as the web's jumpTo) and opens the reader there. */
internal fun openRef(c: SettingsController, nav: Navigator, ref: String) {
    val p = Votd.parse(ref) ?: return
    c.scope.launch {
        runCatching {
            val pos = ReadingPositionRepository(c.kv)
            pos.save(p.first, p.second, pos.versionA()?.trim('"')?.takeIf { it.isNotEmpty() } ?: pos.get()?.version ?: "kjv", p.third.takeIf { it > 0 }, System.currentTimeMillis())
        }
        nav.open(Routes.READER, buildMap { put("book", "${p.first}"); put("chapter", "${p.second}"); if (p.third > 0) put("verse", "${p.third}"); put("ref", ref) })
    }
}

internal const val TWG_WHY = "So nothing interrupts your Time with God, Bibley can switch on your phone's Do Not Disturb when you start a session and switch it back off when it ends."

/** The web's explainDnd(): why Bibley asks for Do Not Disturb access, then Android's own page for it. */
@Composable
internal fun DndExplainDialog(c: SettingsController, why: String = TWG_WHY, onDone: () -> Unit) {
    BibleyDialog("Let Bibley turn on Do Not Disturb", why + "\n\n" +
            "Android asks you to allow this once. On the next screen, find Bibley, turn it on, then come back.",
        confirmLabel = "Open settings", dismissLabel = "Not now",
        onConfirm = { onDone(); c.scope.launch { TimeWithGod.setDev(c.kv, "dndExplained", JsonPrimitive(true)) }; c.platform.openDndAccess() }, onDismiss = onDone)
}

/**
 * Time with God (bibley-device.js showFocus/render/renderRunning/renderDone): today's verse and a prayer timer in a calm
 * screen. The phone's timer, alarm and Do Not Disturb go through [DeviceStore] exactly as BibleyDeviceNative does, and
 * the session is also kept in bibley_focus_v1 for the web. [ticking] off freezes the clock (screenshots).
 */
@Composable
internal fun TimeWithGodPage(c: SettingsController, nav: Navigator, ticking: Boolean = true, now0: (() -> Long)? = null) {
    val col = Bibley.colors
    val clock = now0 ?: System::currentTimeMillis
    val devRaw by c.raw(TimeWithGod.K_DEV).collectAsState(initial = null)
    val focusRaw by c.raw(TimeWithGod.K_FOCUS).collectAsState(initial = null)
    val dev = TimeWithGod.dev(devRaw)
    val ds by c.deviceState.collectAsState()
    var now by remember { mutableLongStateOf(clock()) }
    var tick by remember { mutableIntStateOf(0) }
    var done by remember { mutableStateOf<Pair<TimeWithGod.Session?, Boolean>?>(null) }
    var explain by remember { mutableStateOf(false) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { c.refreshDevice(); now = clock(); tick++ }
    @Suppress("UNUSED_VARIABLE") val t = tick
    val session = c.device.focus() ?: TimeWithGod.webSession(focusRaw, now)
    val votd = rememberVotd(c)

    fun stop(completed: Boolean, s: TimeWithGod.Session?) {
        c.device.stopFocus(completed)
        c.scope.launch { TimeWithGod.save(c.kv, null); nav.runWeb(REFRESH_JS) }
        if (completed && s?.chime == true) c.platform.chime()
        done = s to completed; tick++
    }

    if (session != null && done == null && ticking) LaunchedEffect(session.endAt) {
        while (true) {
            now = clock()
            if (session.endAt - now <= 0) { stop(true, session); break }
            delay(1000L - now % 1000L)
        }
    }

    Box(Modifier.fillMaxSize().background(col.background)) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 22.dp, vertical = 18.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.widthIn(max = 480.dp).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                val d = done
                when {
                    d != null -> DoneView(d.first, d.second, c.device.focus() != null || d.first?.native == true, now) { done = null; nav.back() }
                    session != null -> RunningView(session, now, votd) { stop(false, session) }
                    else -> SetupView(c, nav, dev, ds.dndAccess, votd, onAllow = { explain = true }) {
                        val mins = TimeWithGod.clamp(dev.minutes)
                        val t0 = clock()
                        val s = c.device.startFocus(mins, dev.dnd, dev.chime) ?: TimeWithGod.Session(t0 + mins * 60_000L, t0, mins, dev.chime)
                        if (s.native && dev.dnd && !s.dnd && ds.dndAccess) Notice.show("Your phone was already in Do Not Disturb")
                        c.scope.launch { TimeWithGod.save(c.kv, s); nav.runWeb(REFRESH_JS) }
                        done = null; now = t0; tick++
                    }
                }
            }
        }
        if (done == null) Box(Modifier.align(Alignment.TopEnd).padding(8.dp).size(44.dp).clip(CircleShape)
            .clickable(role = Role.Button) { nav.back() }.semantics { contentDescription = if (session != null) "Hide (the session keeps going)" else "Close" },
            contentAlignment = Alignment.Center) { Icon(SIcons.Close, null, tint = col.inkSoft, modifier = Modifier.size(22.dp)) }
        NoticeHost(Modifier.align(Alignment.BottomCenter))
    }
    if (explain) DndExplainDialog(c) { explain = false }
}

/** After a session starts or ends, the page's Today card and Settings row re-read it. */
private const val REFRESH_JS = "(function(){try{window.BibleyDevice&&window.BibleyDevice.refresh()}catch(e){}return true})()"

@Composable
private fun Eyebrow(icon: ImageVector, text: String) {
    val col = Bibley.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, tint = col.gold, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp))
        Text(text.uppercase(), fontSize = 11.5.sp, letterSpacing = 1.4.sp, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, color = col.gold)
    }
}

@Composable
private fun VerseCard(text: String, ref: String, soft: Boolean = false, onRead: (() -> Unit)? = null) {
    val col = Bibley.colors
    Column(Modifier.fillMaxWidth().padding(vertical = 14.dp).clip(RoundedCornerShape(22.dp))
        .background(if (soft) col.surface.copy(alpha = 0.6f) else col.surface).border(1.dp, col.border, RoundedCornerShape(22.dp)).padding(18.dp)) {
        Text(text, fontFamily = BibleyFonts.SourceSerif, fontStyle = FontStyle.Italic, fontSize = if (soft) 17.sp else 19.sp, lineHeight = if (soft) 26.sp else 29.sp,
            color = col.ink, textAlign = if (soft) TextAlign.Center else TextAlign.Start, modifier = Modifier.fillMaxWidth())
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = if (soft) Arrangement.Center else Arrangement.SpaceBetween) {
            Text(ref, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = col.gold)
            if (onRead != null) Row(Modifier.clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button, onClick = onRead).padding(4.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(SIcons.Book, null, tint = col.gold, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(4.dp))
                Text("Read in context", fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif, color = col.gold)
            }
        }
    }
}

private fun quote(t: String) = "\u201c$t\u201d"

@Composable
private fun SetupView(c: SettingsController, nav: Navigator, dev: TimeWithGod.Dev, dndAccess: Boolean, votd: Votd.Verse?, onAllow: () -> Unit, onBegin: () -> Unit) {
    val col = Bibley.colors
    Spacer(Modifier.height(30.dp))
    Eyebrow(SIcons.Moon, "Time with God")
    Text(TimeWithGod.TITLE, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 25.sp, lineHeight = 31.sp, color = col.ink,
        textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp, bottom = 4.dp))
    val hasText = votd != null && votd.text.isNotEmpty()
    val ref = if (votd == null) Votd.ref(Votd.day()) else if (hasText) votd.ref else TimeWithGod.BE_STILL_R
    VerseCard(if (votd == null) "\u00a0" else quote(if (hasText) votd.text else TimeWithGod.BE_STILL_T), ref) { openRef(c, nav, ref) }
    Text("Prayer timer", style = MaterialTheme.typography.titleSmall, color = col.ink, modifier = Modifier.fillMaxWidth().padding(start = 4.dp, bottom = 8.dp, top = 4.dp))
    val custom = dev.minutes !in TimeWithGod.PRESETS
    var customOpen by remember { mutableStateOf(custom) }
    var box by remember { mutableStateOf(if (custom) dev.minutes.toString() else "45") }
    Segmented(TimeWithGod.PRESETS.map { "$it" to "$it min" } + ("c" to "Custom"), if (custom || customOpen) "c" else "${dev.minutes}") { v ->
        if (v == "c") { customOpen = true; c.scope.launch { TimeWithGod.setMinutes(c.kv, TimeWithGod.custom(box) ?: 45) } }
        else { customOpen = false; c.scope.launch { TimeWithGod.setMinutes(c.kv, v.toInt()) } }
    }
    if (custom || customOpen) Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        BasicTextField(box, { v -> box = v.filter { it.isDigit() }.take(3); TimeWithGod.custom(box)?.let { m -> c.scope.launch { TimeWithGod.setMinutes(c.kv, m) } } },
            singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            textStyle = MaterialTheme.typography.bodyLarge.copy(color = col.ink, textAlign = TextAlign.Center), cursorBrush = SolidColor(col.gold),
            modifier = Modifier.width(90.dp).clip(RoundedCornerShape(16.dp)).background(col.surface).border(1.dp, col.border, RoundedCornerShape(16.dp))
                .padding(horizontal = 10.dp, vertical = 10.dp).semantics { contentDescription = "Minutes" })
        Text("minutes", style = MaterialTheme.typography.bodyMedium, color = col.inkSoft, modifier = Modifier.padding(start = 10.dp))
    }
    Spacer(Modifier.height(16.dp))
    Group {
        SwitchRow(SIcons.Bell, "Gentle chime at the end", null, dev.chime) { on -> c.scope.launch { TimeWithGod.setDev(c.kv, "chime", JsonPrimitive(on)) } }
        RowDivider()
        if (dndAccess) SwitchRow(SIcons.Phone, "Phone Do Not Disturb", "On for the session, then back to normal", dev.dnd) { on ->
            c.scope.launch { TimeWithGod.setDev(c.kv, "dnd", JsonPrimitive(on)) } }
        else InfoRow(SIcons.Phone, "Phone Do Not Disturb", "Needs a one-time permission") { SmallButton("Allow", onClick = onAllow) }
    }
    Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(SIcons.Bell, null, tint = col.inkSoft, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(8.dp))
        Text("Bibley\u2019s own notifications are muted while you pray.", style = MaterialTheme.typography.bodySmall, color = col.inkSoft)
    }
    Spacer(Modifier.height(16.dp))
    BlockButton("Begin", primary = true, onClick = onBegin)
}

@Composable
private fun RunningView(s: TimeWithGod.Session, now: Long, votd: Votd.Verse?, onEnd: () -> Unit) {
    val col = Bibley.colors
    Spacer(Modifier.height(30.dp))
    Eyebrow(SIcons.Moon, "Time with God")
    Box(Modifier.padding(vertical = 22.dp).size(240.dp), contentAlignment = Alignment.Center) {
        val p = TimeWithGod.progress(s, now)
        Canvas(Modifier.fillMaxSize().semantics { contentDescription = "Time remaining" }) {
            val w = 7.dp.toPx(); val r = size.minDimension / 2 - w
            val tl = Offset(center.x - r, center.y - r)
            drawCircle(col.border, r, center, style = Stroke(w))
            drawArc(col.gold, -90f, 360f * (1f - p), false, tl, Size(r * 2, r * 2), style = Stroke(w, cap = StrokeCap.Round))
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(TimeWithGod.clock(s.endAt - now), fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 46.sp, color = col.ink)
            Text("remaining", style = MaterialTheme.typography.bodySmall, color = col.inkSoft)
        }
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(if (s.dnd) SIcons.Phone else SIcons.Bell, null, tint = col.gold, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
        Text(if (s.dnd) "Phone Do Not Disturb is on" else "Bibley notifications are muted", style = MaterialTheme.typography.bodyMedium, color = col.inkSoft)
    }
    val has = votd != null && votd.text.isNotEmpty()
    VerseCard(quote(if (has) votd!!.text else TimeWithGod.BE_STILL_T), if (has) votd!!.ref else TimeWithGod.BE_STILL_R, soft = true)
    Spacer(Modifier.height(8.dp))
    BlockButton("End session", onClick = onEnd)
}

@Composable
private fun DoneView(s: TimeWithGod.Session?, completed: Boolean, native: Boolean, now: Long, onOk: () -> Unit) {
    val col = Bibley.colors
    Spacer(Modifier.height(80.dp))
    Box(Modifier.size(64.dp).clip(CircleShape).background(col.gold.copy(alpha = 0.16f)), contentAlignment = Alignment.Center) {
        Icon(SIcons.Check, null, tint = col.gold, modifier = Modifier.size(30.dp))
    }
    Text(if (completed) "Amen." else "Session ended", fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 28.sp, color = col.ink,
        modifier = Modifier.padding(top = 16.dp, bottom = 8.dp))
    val line = TimeWithGod.doneLine(TimeWithGod.spent(s, now), native).trim()
    if (line.isNotEmpty()) Text(line, style = MaterialTheme.typography.bodyLarge, color = col.inkSoft, textAlign = TextAlign.Center)
    Text("\u201cThe Lord bless you, and keep you.\u201d  Numbers 6:24", fontFamily = BibleyFonts.SourceSerif, fontStyle = FontStyle.Italic, fontSize = 15.sp,
        color = col.inkSoft, textAlign = TextAlign.Center, modifier = Modifier.padding(vertical = 18.dp))
    BlockButton("Done", primary = true, onClick = onOk)
}
