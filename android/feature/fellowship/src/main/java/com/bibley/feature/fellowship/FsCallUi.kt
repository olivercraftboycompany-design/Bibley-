package com.bibley.feature.fellowship

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import kotlinx.coroutines.delay

/*
 * The call UI, ported from bibley-fellowship.js (viewCall, callDock, callMore, renderRing, renderBar): the call room with
 * tiles (camera video when on), the screen-share stage, the floating control bar (camera, mute, deafen, notebook, more,
 * hang up), the "more" sheet (speaker, add friend, sync scripture, clean my voice, call notebook), the incoming-call card
 * and the in-call pill. No android.* imports: video is drawn through CallMedia.video.
 */

private val CallGreen = Color(0xFF3BA55D)
private val CallRed = Color(0xFFE5484D)

/** A clock that ticks every second while a call shows (the web's startTimers tick). */
@Composable
internal fun rememberTicker(now: () -> Long): Long {
    var t by remember { mutableLongStateOf(now()) }
    LaunchedEffect(Unit) { while (true) { t = now(); delay(1000) } }
    return t
}

@Composable
internal fun CallRoom(c: FellowshipController, fc: FsColors, now: () -> Long, onVerse: (FsVerse) -> Unit) {
    val k = c.calls
    val bc = Bibley.colors
    @Suppress("UNUSED_VARIABLE") val redraw = k.tick
    val t = rememberTicker(now)
    if (!k.active) {
        PageHead("Call Room", null, onBack = { c.ui.pop() })
        EmptyRow("There is no call right now.")
        return
    }
    val me = c.me?.username.orEmpty()
    Column(Modifier.fillMaxSize().testTag("call-room")) {
        PageHead(k.title.ifEmpty { k.otherName() }, mmss(t - k.startedAt) + " \u00b7 ${k.people.size}" + if (k.people.size == 1) " participant" else " participants", onBack = k::minimize) {
            RoundIcon(FsIcons.Minimize, "Minimize to Top Bar", fc) { k.minimize() }
        }
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(14.dp)) {
            val scr = k.screen()
            if (scr != null) {
                val v = k.media.video
                Column(Modifier.fillMaxWidth().padding(bottom = 12.dp)) {
                    Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(14.dp)).background(Color.Black)) { if (v != null) v(scr.second, false, Modifier.fillMaxSize()) }
                    val sp = k.people.firstOrNull { it.username == scr.first }
                    Text((sp?.name ?: "@" + scr.first) + " is sharing their screen", fontSize = 12.5.sp, color = bc.inkSoft, modifier = Modifier.padding(top = 5.dp))
                }
            }
            val tiles = k.people.map { it to false } + k.ringing.map { CallPerson(it.username, it.name, "", false) to true }
            tiles.chunked(2).forEach { row ->
                Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEach { (p, ringing) -> Tile(c, p, ringing, me, fc, Modifier.weight(1f)) }
                    if (row.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            if (k.addOpen) CallRowBox("Add Friend to Call") {
                val a = k.addable
                when {
                    a == null -> Text("Loading\u2026", color = bc.inkSoft, fontSize = 13.sp)
                    a.isEmpty() -> Text("Every friend is already in the call.", color = bc.inkSoft, fontSize = 13.sp)
                    else -> Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) { a.forEach { f -> FsButton(f.name, small = true, tag = "calladd-${f.username}") { k.addFriend(f.username) } } }
                }
            }
            if (k.outOpen) CallRowBox("Play Call Audio On") {
                val outs = k.outputs()
                if (outs.isEmpty()) Text("No other speakers were found.", color = bc.inkSoft, fontSize = 13.sp)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    outs.forEach { o -> FsButton(o.label, if (o.id == k.media.output()) BtnKind.GOLD else BtnKind.PLAIN, small = true) { k.setOutput(o) } }
                }
            }
            if (k.syncOpen) CallRowBox("Sync Scripture Passage") {
                LabeledField("", k.syncRef, { k.syncRef = it }, "John 3:16", max = 60, tag = "sync-ref", onDone = { k.syncPassage(k.syncRef) })
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { FsButton("Send to All", BtnKind.GOLD, small = true, tag = "sync-send") { k.syncPassage(k.syncRef) } }
            }
            k.synced?.let { sy ->
                CallRowBox(if (sy.from != me) "Passage from @${sy.from}" else "Passage shared with everyone") {
                    Text(sy.ref, fontFamily = BibleyFonts.Fraunces, fontSize = 17.sp, color = bc.gold, modifier = Modifier.clickable(role = Role.Button) { if (sy.b != null) onVerse(FsVerse(sy.ref, null, null, sy.b, sy.c ?: 1, sy.v)) }.padding(vertical = 4.dp).testTag("synced"))
                }
            }
            if (k.micState == "denied") CallRowBox(null) {
                Text(k.micStatus(), color = bc.inkSoft, fontSize = 13.sp)
                FsButton("Try the Microphone Again", small = true, modifier = Modifier.padding(top = 6.dp)) { k.retryMic() }
            }
            k.flash?.let { f -> Text(f.msg, color = if (f.err) bc.danger else bc.gold, fontSize = 13.5.sp, modifier = Modifier.padding(vertical = 6.dp).testTag("call-flash")) }
        }
        CallDock(c, fc)
    }
}

@Composable
private fun CallRowBox(label: String?, content: @Composable () -> Unit) {
    val bc = Bibley.colors
    val fc = FsColors(bc)
    Column(Modifier.fillMaxWidth().padding(bottom = 10.dp).clip(RoundedCornerShape(12.dp)).background(fc.surf).border(1.dp, fc.hair, RoundedCornerShape(12.dp)).padding(12.dp)) {
        if (label != null) Text(label.uppercase(), fontSize = 11.sp, letterSpacing = 1.2.sp, color = bc.inkSoft, fontFamily = BibleyFonts.Fraunces, modifier = Modifier.padding(bottom = 6.dp))
        content()
    }
}

@Composable
private fun Tile(c: FellowshipController, p: CallPerson, ringing: Boolean, me: String, fc: FsColors, modifier: Modifier) {
    val k = c.calls
    val bc = Bibley.colors
    val speaking = k.speaking == p.username
    val cam = if (ringing) null else k.camOf(p.username)
    val st = if (p.username == me || ringing) "" else when (k.peerState(p.username)) { "connected" -> ""; "failed" -> " \u00b7 No audio"; else -> " \u00b7 Connecting" }
    val muted = k.isMuted(p)
    Column(
        modifier.clip(RoundedCornerShape(16.dp)).background(fc.surf).border(2.dp, if (speaking) CallGreen else fc.hair, RoundedCornerShape(16.dp)).padding(10.dp)
            .semantics { contentDescription = p.name + (if (speaking) ", speaking" else "") + (if (ringing) ", ringing" else if (muted) ", muted" else "") }.testTag("tile-${p.username}"),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        val v = k.media.video
        if (cam != null && v != null) Box(Modifier.fillMaxWidth().aspectRatio(4f / 3f).clip(RoundedCornerShape(12.dp)).background(Color.Black)) { v(cam, p.username == me, Modifier.fillMaxSize()) }
        else Box(Modifier.padding(vertical = 8.dp)) { Avatar(p.name, p.username, p.username == me, 64.dp, fc) }
        Text(p.name, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 14.5.sp, color = bc.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp))
        Text("@${p.username}" + (if (p.username == me) " \u00b7 You" else "") + st, fontSize = 11.5.sp, color = bc.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
        Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(if (ringing) "Ringing..." else p.role, fontSize = 11.5.sp, color = bc.gold, modifier = Modifier.weight(1f), maxLines = 1)
            if (!ringing) {
                if (k.peerDeaf(p.username)) Icon(FsIcons.DeafOff, "Deafened", tint = bc.inkSoft, modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(4.dp))
                Icon(if (muted) FsIcons.MicOff else FsIcons.Mic, if (muted) "Muted" else "Mic on", tint = if (muted) CallRed else bc.inkSoft, modifier = Modifier.size(15.dp))
            }
        }
    }
}

/** The floating control bar (the web's callDock on a phone: camera, mute, deafen, notebook, more, hang up). */
@Composable
private fun CallDock(c: FellowshipController, fc: FsColors) {
    val k = c.calls
    val bc = Bibley.colors
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp).clip(RoundedCornerShape(22.dp)).background(fc.rail).padding(horizontal = 8.dp, vertical = 8.dp).testTag("call-dock"),
        horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically,
    ) {
        if (k.media.available) DockBtn(if (k.camOn) FsIcons.Cam else FsIcons.CamOff, if (k.camOn) "Turn Off Camera" else "Turn On Camera", on = k.camOn, pressed = k.camOn) { k.toggleCamera() }
        DockBtn(if (k.muted) FsIcons.MicOff else FsIcons.Mic, if (k.muted) "Unmute" else "Mute", off = k.muted, pressed = k.muted) { k.toggleMute() }
        DockBtn(if (k.deafened) FsIcons.DeafOff else FsIcons.Deaf, if (k.deafened) "Undeafen" else "Deafen", off = k.deafened, pressed = k.deafened) { k.setDeaf(!k.deafened) }
        DockBtn(FsIcons.NoteC, "Call Notebook") { k.minimize(); k.callNotebook(monthDay(c.clockNow())) }
        DockBtn(FsIcons.MoreF, "More Call Controls", on = c.ui.sheet == Sheet.CallMore) { c.ui.sheet = Sheet.CallMore }
        Box(
            Modifier.size(50.dp).clip(CircleShape).background(CallRed).clickable(role = Role.Button, onClickLabel = "End Call") { k.end() }.semantics { contentDescription = "End Call" }.testTag("call-end"),
            contentAlignment = Alignment.Center,
        ) { Icon(FsIcons.Hang, null, tint = Color.White, modifier = Modifier.size(26.dp)) }
    }
}

@Composable
private fun DockBtn(icon: ImageVector, label: String, on: Boolean = false, off: Boolean = false, pressed: Boolean? = null, onClick: () -> Unit) {
    val bc = Bibley.colors
    val fc = FsColors(bc)
    Box(
        Modifier.size(46.dp).clip(CircleShape).background(if (off) CallRed.copy(alpha = 0.16f) else if (on) bc.gold.copy(alpha = 0.2f) else fc.surf2)
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick).semantics { contentDescription = label; if (pressed != null) stateDescription = if (pressed) "On" else "Off" },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = if (off) CallRed else if (on) bc.gold else bc.ink, modifier = Modifier.size(22.dp)) }
}

/** The "more" sheet above the bar (the web's callMore). */
@Composable
internal fun CallMoreSheet(c: FellowshipController, close: () -> Unit, onVerse: (FsVerse) -> Unit) {
    val k = c.calls
    SheetFrame("More Call Controls", close, tag = "call-more") {
        XRow(FsIcons.Speaker, "Speaker \u00b7 " + k.outLabel, tag = "cm-speaker") { close(); k.outOpen = !k.outOpen }
        XRow(FsIcons.AddUser, "Add Friend to Call", tag = "cm-add") { close(); k.openAdd() }
        XRow(FsIcons.Book, "Sync Scripture Passage", tag = "cm-sync") { close(); k.syncOpen = !k.syncOpen }
        SwitchRow("Clean my voice", "Removes background noise from your microphone before friends hear it.", k.clean, tag = "cm-clean") { k.toggleClean() }
        XRow(FsIcons.NoteC, "Open Call Notebook in Notebook", tag = "cm-notebook") { close(); k.minimize(); k.callNotebook(monthDay(c.clockNow())) }
    }
}

/** The incoming-call card (the web's renderRing .bf-ring). */
@Composable
internal fun IncomingCard(c: FellowshipController, fc: FsColors) {
    val k = c.calls
    val bc = Bibley.colors
    val u = k.caller
    Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.35f)), contentAlignment = Alignment.TopCenter) {
        Row(
            Modifier.padding(16.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(bc.surface).border(1.dp, bc.border, RoundedCornerShape(20.dp)).padding(14.dp)
                .semantics { contentDescription = "Incoming call" }.testTag("ring-card"),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.size(56.dp).clip(CircleShape).border(3.dp, CallGreen.copy(alpha = 0.5f), CircleShape).padding(4.dp)) { Avatar(u?.name ?: "A friend", u?.username, false, 48.dp, fc) }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(u?.name ?: "A friend", fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = bc.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(if (k.kind == "group") "Group call \u00b7 ${k.title}" else "@${u?.username.orEmpty()} \u00b7 Voice call", fontSize = 12.5.sp, color = bc.inkSoft, maxLines = 1)
                Text("Incoming call\u2026", fontSize = 12.sp, color = CallGreen)
            }
            Box(Modifier.size(48.dp).clip(CircleShape).background(CallRed).clickable(role = Role.Button, onClickLabel = "Decline call") { k.decline() }.semantics { contentDescription = "Decline call" }.testTag("call-decline"), contentAlignment = Alignment.Center) {
                Icon(FsIcons.Hang, null, tint = Color.White, modifier = Modifier.size(24.dp))
            }
            Spacer(Modifier.width(10.dp))
            Box(Modifier.size(48.dp).clip(CircleShape).background(CallGreen).clickable(role = Role.Button, onClickLabel = "Accept call") { k.accept() }.semantics { contentDescription = "Accept call" }.testTag("call-accept"), contentAlignment = Alignment.Center) {
                Icon(FsIcons.PhoneF, null, tint = Color.White, modifier = Modifier.size(24.dp))
            }
        }
    }
}

/** The in-call pill outside the call room (the web's renderBar): who, the timer, the status, mute, deafen, hang up. */
@Composable
internal fun CallPill(c: FellowshipController, fc: FsColors, now: () -> Long) {
    val k = c.calls
    val bc = Bibley.colors
    @Suppress("UNUSED_VARIABLE") val redraw = k.tick
    val t = rememberTicker(now)
    val other = k.otherName()
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp).clip(RoundedCornerShape(999.dp)).background(if (k.speaking != null && k.speaking != c.me?.username) CallGreen.copy(alpha = 0.22f) else CallGreen.copy(alpha = 0.14f))
            .clickable(role = Role.Button, onClickLabel = "Return to the call with $other") { k.expand() }.padding(start = 6.dp, end = 6.dp, top = 5.dp, bottom = 5.dp)
            .semantics { contentDescription = "Return to the call with $other" }.testTag("call-pill"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Avatar(other, k.otherUser(), false, 34.dp, fc)
        Spacer(Modifier.width(8.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(other, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = bc.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                Spacer(Modifier.width(6.dp)); Text(mmss(t - k.startedAt), fontSize = 12.sp, color = CallGreen)
            }
            Text(k.status(), fontSize = 12.sp, color = bc.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        PillBtn(if (k.muted) FsIcons.MicOff else FsIcons.Mic, if (k.muted) "Unmute" else "Mute", k.muted) { k.toggleMute() }
        PillBtn(if (k.deafened) FsIcons.DeafOff else FsIcons.Deaf, if (k.deafened) "Undeafen" else "Deafen", k.deafened) { k.setDeaf(!k.deafened) }
        Box(Modifier.size(38.dp).clip(CircleShape).background(CallRed).clickable(role = Role.Button, onClickLabel = "Hang up") { k.end() }.semantics { contentDescription = "Hang up" }, contentAlignment = Alignment.Center) {
            Icon(FsIcons.Hang, null, tint = Color.White, modifier = Modifier.size(20.dp))
        }
    }
}

@Composable
private fun PillBtn(icon: ImageVector, label: String, off: Boolean, onClick: () -> Unit) {
    val bc = Bibley.colors
    Box(Modifier.size(38.dp).clip(CircleShape).clickable(role = Role.Button, onClickLabel = label, onClick = onClick).semantics { contentDescription = label }, contentAlignment = Alignment.Center) {
        Icon(icon, null, tint = if (off) CallRed else bc.ink, modifier = Modifier.size(19.dp))
    }
}
