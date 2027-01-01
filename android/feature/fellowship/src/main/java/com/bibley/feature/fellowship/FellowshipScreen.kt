package com.bibley.feature.fellowship

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyColors
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/** Fellowship's own colours on top of Bibley's (bibley-fellowship.css: --bf-rail-bg, --bf-badge, --bf-online …). */
internal class FsColors(c: BibleyColors) {
    val rail = lerp(c.background, Color.Black, if (c.isDark) 0.22f else 0.10f)
    val surf = if (c.isDark) Color.White.copy(alpha = 0.03f) else c.surface
    val surf2 = if (c.isDark) Color.White.copy(alpha = 0.05f) else c.surface.copy(alpha = 0.7f)
    val press = c.gold.copy(alpha = 0.12f)
    val hair = c.border
    val faint = c.inkSoft.copy(alpha = 0.78f)
    val badge = Color(0xFFE5484D)
    val online = Color(0xFF5FA86A)
    val ok = Color(0xFF3BA55D)
    val mine = lerp(if (c.isDark) Color(0xFF16213A) else c.surface, c.gold, 0.14f)
}

/*
 * Shared UI: no android.* imports here (Kotlin Multiplatform rule). Platform calls (Context, back button, the
 * reader's position store) live in FellowshipFeature.kt; dates use java.text, available on Android and desktop JVM.
 */

/**
 * The native Fellowship tab. Mobile layout of the web's Fellowship: a rail (Direct Messages, Friends, Shared Notes,
 * servers, add/discover, back to the Bible) beside the list (conversations or a server's channels); a chat or
 * channel opens full screen with live messages and a composer.
 */
@Composable
fun FellowshipScreen(c: FellowshipController, nav: Navigator, onOpenPassage: (FsVerse) -> Unit = {}, now: () -> Long = System::currentTimeMillis) {
    val bc = Bibley.colors
    val fc = remember(bc) { FsColors(bc) }
    Box(Modifier.fillMaxSize().background(bc.background).testTag("fellowship")) {
        when {
            !c.started -> Unit
            c.gate != null -> GateView(c.gate!!, nav, fc)
            c.room != null -> RoomView(c, c.room!!, nav, fc, onOpenPassage, now) // system back closes it: see FellowshipRoute
            else -> Column(Modifier.fillMaxSize()) {
                c.incomingCall?.let { CallBar(it, fc) { nav.openWeb("") } }
                Row(Modifier.weight(1f)) {
                    Rail(c, nav, fc)
                    Column(Modifier.weight(1f).fillMaxHeight()) {
                        Box(Modifier.weight(1f)) {
                            when (val s = c.section) {
                                Section.Home -> HomeList(c, nav, fc, now)
                                is Section.Server -> ServerList(c, s.id, nav, fc)
                            }
                        }
                        MeBar(c, nav, fc)
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------- gate

@Composable
private fun GateView(g: Gate, nav: Navigator, fc: FsColors) {
    val bc = Bibley.colors
    val msg = when (g) {
        Gate.MOVING -> "Your Bibley account is still moving to the new server. Open Settings to finish, then come back."
        Gate.EXPIRED -> "Your Bibley sign-in has ended. Sign in again to use Fellowship."
        Gate.NO_ACCOUNT -> "Choose a @username to start reading, praying and studying with friends."
    }
    Column(Modifier.fillMaxSize().padding(20.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Kicker("Bibley"); Text("Fellowship", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(18.dp))
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(fc.surf).border(1.dp, fc.hair, RoundedCornerShape(14.dp)).padding(horizontal = 18.dp, vertical = 22.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(msg, color = bc.inkSoft, fontSize = 15.sp, lineHeight = 22.sp, textAlign = TextAlign.Center, fontFamily = BibleyFonts.SourceSerif)
            Spacer(Modifier.height(14.dp))
            GoldButton(if (g == Gate.NO_ACCOUNT) "Choose a Username" else "Open Account Settings") { nav.openWeb(WebFs.settings()) }
        }
    }
}

@Composable
private fun Kicker(t: String) = Text(t.uppercase(), color = Bibley.colors.gold, fontSize = 11.sp, letterSpacing = 2.sp, fontFamily = BibleyFonts.Fraunces)

@Composable
private fun GoldButton(label: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val bc = Bibley.colors
    Box(
        modifier.heightIn(min = 42.dp).clip(RoundedCornerShape(12.dp)).background(bc.gold).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, color = bc.onGold, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 14.5.sp) }
}

// ---------------------------------------------------------------- call bar (calls stay on the web)

@Composable
private fun CallBar(name: String, fc: FsColors, onOpen: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().background(fc.ok.copy(alpha = 0.16f)).clickable(onClick = onOpen).padding(horizontal = 14.dp, vertical = 10.dp).testTag("incoming-call"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(FsIcons.Call, null, tint = fc.ok, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(10.dp))
        Text("$name is calling", color = fc.ok, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 14.5.sp, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text("Answer", color = fc.ok, fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp)
    }
}

// ---------------------------------------------------------------- rail

@Composable
private fun Rail(c: FellowshipController, nav: Navigator, fc: FsColors) {
    val bc = Bibley.colors
    val home = c.section == Section.Home
    Column(
        Modifier.width(72.dp).fillMaxHeight().background(fc.rail).verticalScroll(rememberScrollState()).padding(vertical = 12.dp).testTag("rail"),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        RailItem("Direct Messages", on = home, badge = c.unread, fc = fc, onBg = bc.gold, onTint = bc.background, onClick = c::selectHome) { t -> Icon(FsIcons.Bubble, null, tint = t, modifier = Modifier.size(24.dp)) }
        RailItem("Friends", badge = c.requests, badgeWord = "request", fc = fc, onClick = { nav.openWeb(WebFs.addFriend()) }) { t -> Icon(FsIcons.Friends, null, tint = t, modifier = Modifier.size(22.dp)) }
        RailItem("Shared Notes", fc = fc, onClick = { nav.openWeb(WebFs.section("notes")) }) { t -> Icon(FsIcons.Note, null, tint = t, modifier = Modifier.size(22.dp)) }
        Box(Modifier.width(32.dp).height(2.dp).clip(RoundedCornerShape(1.dp)).background(fc.hair))
        c.servers.forEach { s ->
            val on = c.section == Section.Server(s.id)
            val unread = !on && serverUnread(s, c.seen) == true
            RailItem(s.name, on = on, unread = unread, badge = c.mentions.servers[s.id] ?: 0, badgeWord = "mention", fc = fc, tag = "rail-server-${s.id}", onClick = { c.selectServer(s.id) }) { _ ->
                ServerIcon(s.id, s.name, Modifier.fillMaxSize())
            }
        }
        RailItem("Add a Server", fc = fc, tint = fc.ok, onClick = { nav.openWeb(WebFs.addServer()) }) { t -> Icon(FsIcons.Plus, null, tint = t, modifier = Modifier.size(24.dp)) }
        RailItem("Discover Public Servers", fc = fc, tint = fc.ok, onClick = { nav.openWeb(WebFs.section("discover")) }) { t -> Icon(FsIcons.Compass, null, tint = t, modifier = Modifier.size(23.dp)) }
    }
}

@Composable
private fun RailItem(
    label: String, fc: FsColors, on: Boolean = false, unread: Boolean = false, badge: Int = 0, badgeWord: String? = null,
    tint: Color = Bibley.colors.gold, onBg: Color? = null, onTint: Color? = null, tag: String? = null, onClick: () -> Unit,
    content: @Composable (Color) -> Unit,
) {
    val bc = Bibley.colors
    val desc = label + if (badge > 0) ", $badge " + (badgeWord?.let { it + if (badge == 1) "" else "s" } ?: "unread") else ""
    Box(Modifier.fillMaxWidth().height(48.dp)) {
        val pip = if (on) 40.dp else if (unread) 8.dp else 0.dp
        if (pip > 0.dp) Box(Modifier.align(Alignment.CenterStart).width(4.dp).height(pip).clip(RoundedCornerShape(topEnd = 4.dp, bottomEnd = 4.dp)).background(bc.ink))
        val shape = if (on) RoundedCornerShape(16.dp) else CircleShape
        val bg = if (on && onBg != null) onBg else fc.surf2
        Box(
            Modifier.align(Alignment.Center).size(48.dp).clip(shape).background(bg)
                .clickable(role = Role.Tab, onClickLabel = label, onClick = onClick)
                .semantics { contentDescription = desc }.let { if (tag != null) it.testTag(tag) else it },
            contentAlignment = Alignment.Center,
        ) { content(if (on && onTint != null) onTint else tint) }
        if (badge > 0) Badge(badge, fc, Modifier.align(Alignment.BottomEnd).offset(x = (-10).dp, y = 3.dp), ring = fc.rail)
    }
}

@Composable
private fun Badge(n: Int, fc: FsColors, modifier: Modifier = Modifier, ring: Color? = null, prefix: String = "") {
    val txt = prefix + if (n > 99) "99+" else n.toString()
    Box(
        modifier.let { if (ring != null) it.border(3.dp, ring, RoundedCornerShape(12.dp)).padding(3.dp) else it }
            .heightIn(min = 18.dp).widthIn(min = 18.dp).clip(RoundedCornerShape(9.dp)).background(fc.badge).padding(horizontal = 5.dp),
        contentAlignment = Alignment.Center,
    ) { Text(txt, color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold, lineHeight = 18.sp) }
}

@Composable
private fun ServerIcon(id: String, name: String, modifier: Modifier = Modifier) {
    val bc = Bibley.colors
    val base = hsl(hue(id.ifEmpty { name }).toFloat(), 0.42f, 0.46f)
    Box(modifier.background(lerp(bc.surface, base, 0.62f)), contentAlignment = Alignment.Center) {
        Text(initials(name), color = Color.White, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
    }
}

private fun hsl(h: Float, s: Float, l: Float): Color = Color.hsl(h, s, l)

// ---------------------------------------------------------------- avatars

@Composable
private fun Avatar(name: String, key: String?, mine: Boolean, size: Dp, fc: FsColors, online: Boolean? = null, ring: Color = Bibley.colors.background) {
    val bc = Bibley.colors
    Box(Modifier.size(size)) {
        Box(
            Modifier.fillMaxSize().clip(CircleShape).background(if (mine) bc.gold else bc.gold.copy(alpha = 0.15f)),
            contentAlignment = Alignment.Center,
        ) {
            Text(name.trim().take(1).uppercase().ifEmpty { "?" }, color = if (mine) bc.background else bc.gold, fontFamily = BibleyFonts.Fraunces,
                fontWeight = FontWeight.SemiBold, fontSize = (size.value * 0.4f).sp)
        }
        if (online != null) {
            val d = (size.value * 0.34f).coerceIn(10f, 14f).dp
            Box(
                Modifier.align(Alignment.BottomEnd).offset(2.dp, 2.dp).size(d + 4.dp).clip(CircleShape).background(ring).padding(2.dp).clip(CircleShape)
                    .background(if (online) fc.online else ring).let { if (!online) it.border(3.dp, fc.faint, CircleShape) else it }
                    .semantics { if (online) contentDescription = "Online" },
            )
        }
    }
}

// ---------------------------------------------------------------- side lists

@Composable
private fun SideHeader(title: String, actions: @Composable () -> Unit = {}) {
    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(start = 18.dp, end = 10.dp, top = 10.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 22.sp, color = Bibley.colors.ink, maxLines = 1,
            overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { actions() }
    }
}

@Composable
private fun SquareButton(icon: ImageVector, label: String, fc: FsColors, gold: Boolean = false, on: Boolean = false, size: Dp = 20.dp, onClick: () -> Unit) {
    val bc = Bibley.colors
    Box(
        Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).background(if (gold) bc.gold else if (on) fc.press else fc.surf2)
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = if (gold) bc.onGold else if (on) bc.gold else bc.ink, modifier = Modifier.size(size)) }
}

@Composable
private fun OfflineLine(c: FellowshipController) {
    if (c.offline) Text("Offline. Showing what was saved on this device.", color = Bibley.colors.inkSoft, fontSize = 13.sp,
        modifier = Modifier.padding(horizontal = 18.dp, vertical = 4.dp).testTag("offline"))
}

@Composable
private fun LoadState(c: FellowshipController, fc: FsColors) {
    val bc = Bibley.colors
    if (c.offline || c.loadFailed) {
        Column(Modifier.fillMaxWidth().padding(14.dp).clip(RoundedCornerShape(12.dp)).background(fc.surf).padding(14.dp)) {
            Text(if (c.offline) "You're offline. Fellowship needs a connection the first time." else "Couldn't load this.", color = bc.danger, fontSize = 14.sp)
            Spacer(Modifier.height(10.dp))
            GoldButton("Try Again", onClick = c::retry)
        }
    } else Column(Modifier.padding(14.dp).semantics { contentDescription = "Loading" }, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        repeat(5) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(42.dp).clip(CircleShape).background(fc.surf2)); Spacer(Modifier.width(12.dp))
                Column { Box(Modifier.width(120.dp).height(11.dp).clip(RoundedCornerShape(6.dp)).background(fc.surf2)); Spacer(Modifier.height(8.dp)); Box(Modifier.width(80.dp).height(11.dp).clip(RoundedCornerShape(6.dp)).background(fc.surf2)) }
            }
        }
    }
}

@Composable
private fun HomeList(c: FellowshipController, nav: Navigator, fc: FsColors, now: () -> Long) {
    val bc = Bibley.colors
    var search by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize()) {
        SideHeader("Messages") {
            SquareButton(FsIcons.Search, "Search messages", fc, on = search, size = 19.dp) { search = !search; if (!search) query = "" }
            SquareButton(FsIcons.AddUser, "Add Friends", fc, size = 21.dp) { nav.openWeb(WebFs.addFriend()) }
            SquareButton(FsIcons.BubblePlus, "New Message", fc, gold = true) { nav.openWeb(WebFs.newMessage()) }
        }
        if (search) Field(query, { query = it }, "Find a conversation", fc, Modifier.padding(horizontal = 12.dp, vertical = 4.dp).testTag("dm-filter"))
        OfflineLine(c)
        val all = c.chats
        if (all == null) { LoadState(c, fc); return@Column }
        val q = query.trim().lowercase()
        val chats = if (q.isEmpty()) all else all.filter { (it.title + " " + it.username).lowercase().contains(q) }
        LazyColumn(Modifier.fillMaxSize().testTag("chat-list")) {
            if (q.isEmpty() && c.friendsOnline.isNotEmpty()) item {
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(start = 10.dp, end = 10.dp, top = 4.dp, bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    c.friendsOnline.take(12).forEach { f ->
                        val row = all.firstOrNull { it.username.equals(f.username, true) }
                        Column(
                            Modifier.width(56.dp).clickable { if (row != null) c.openChat(row.id) else nav.openWeb(WebFs.addFriend()) }.semantics { contentDescription = "Message ${f.name}" },
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            Avatar(f.name, f.username, false, 48.dp, fc, online = true)
                            Spacer(Modifier.height(4.dp))
                            Text(f.name.split(" ").first(), fontSize = 11.5.sp, color = bc.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
            if (chats.isEmpty()) item {
                Text(if (q.isNotEmpty()) "No conversation matches." else "No conversations yet. Tap the add-friend button to find friends, then message them here.",
                    color = bc.inkSoft, fontSize = 14.sp, modifier = Modifier.padding(18.dp))
            }
            items(chats, key = { it.id }) { ch -> ChatRowView(ch, c, fc, now) }
        }
    }
}

@Composable
private fun ChatRowView(ch: ChatRow, c: FellowshipController, fc: FsColors, now: () -> Long) {
    val bc = Bibley.colors
    val mine = ch.lastFrom != null && ch.lastFrom == c.me?.username
    val ment = c.mentions.inRoom("chat:${ch.id}")
    val bold = ch.unread > 0
    Row(
        Modifier.fillMaxWidth().clickable { c.openChat(ch.id) }.padding(horizontal = 12.dp, vertical = 10.dp).testTag("chat-${ch.id}"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Avatar(ch.title, ch.username, false, 38.dp, fc, online = ch.online)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(ch.title, fontFamily = BibleyFonts.Fraunces, fontSize = 15.5.sp, fontWeight = if (bold) FontWeight.SemiBold else FontWeight.Normal, color = bc.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(if (ch.lastText != null) (if (mine) "You: " else "") + ch.lastText else "@${ch.username}", fontSize = 13.5.sp,
                color = if (bold) bc.ink else bc.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Spacer(Modifier.width(8.dp))
        Column(horizontalAlignment = Alignment.End, modifier = Modifier.align(Alignment.Top).padding(top = 3.dp)) {
            Text(ago(ch.lastAt, now(), ::monthDay), fontSize = 12.sp, color = fc.faint)
            Spacer(Modifier.height(6.dp))
            when {
                ment > 0 -> Badge(ment, fc, Modifier.semantics { contentDescription = "$ment " + if (ment == 1) "mention" else "mentions" }, prefix = "@")
                ch.unread > 0 -> Badge(ch.unread, fc, Modifier.semantics { contentDescription = "${ch.unread} unread" })
            }
        }
    }
}

private fun monthDay(at: Long): String = SimpleDateFormat("MMM d", Locale.getDefault()).format(Date(at))

@Composable
private fun ServerList(c: FellowshipController, id: String, nav: Navigator, fc: FsColors) {
    val bc = Bibley.colors
    val row = c.servers.firstOrNull { it.id == id }
    val k = c.community?.takeIf { it.id == id }
    Column(Modifier.fillMaxSize()) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 60.dp).clickable { nav.openWeb(WebFs.server(id, action = "srvmenu")) }.padding(start = 18.dp, end = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(k?.name ?: row?.name ?: "Server", fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 20.sp, color = bc.ink,
                maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            if ((k?.inviteOnly ?: row?.inviteOnly) == true) { Spacer(Modifier.width(6.dp)); Icon(FsIcons.Lock, "Invite only", tint = bc.inkSoft, modifier = Modifier.size(15.dp)) }
            Spacer(Modifier.weight(1f))
            Icon(FsIcons.ChevDown, "Server menu", tint = bc.inkSoft, modifier = Modifier.size(16.dp))
        }
        OfflineLine(c)
        if (k == null) { LoadState(c, fc); return@Column }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 8.dp)) {
            k.about?.let { Text(it, fontSize = 14.sp, color = bc.inkSoft, lineHeight = 20.sp, modifier = Modifier.padding(start = 10.dp, end = 10.dp, top = 4.dp, bottom = 6.dp)) }
            Row(Modifier.padding(start = 10.dp, end = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(if (k.inviteOnly) FsIcons.Lock else FsIcons.Globe, null, tint = bc.inkSoft, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(6.dp))
                Text((if (k.inviteOnly) "Invite only" else "Public") + " · " + "%,d".format(k.members) + if (k.members == 1) " member" else " members", fontSize = 12.5.sp, color = bc.inkSoft)
            }
            if (k.joined) GoldButton("Invite People", Modifier.fillMaxWidth().padding(bottom = 12.dp)) { nav.openWeb(WebFs.server(id, k.channels.firstOrNull()?.id, "invite")) }
            else Row(Modifier.fillMaxWidth().padding(bottom = 12.dp).clip(RoundedCornerShape(12.dp)).background(fc.press).padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("You are previewing this server.", fontSize = 13.5.sp, color = bc.inkSoft, modifier = Modifier.weight(1f))
                GoldButton("Join Server") { nav.openWeb(WebFs.server(id, k.channels.firstOrNull()?.id, "joincom")) }
            }
            Text("TEXT CHANNELS", fontFamily = BibleyFonts.Fraunces, fontSize = 11.sp, letterSpacing = 1.5.sp, color = bc.inkSoft, modifier = Modifier.padding(start = 10.dp, top = 6.dp, bottom = 4.dp))
            if (k.channels.isEmpty()) Text("This server has no channels yet.", fontSize = 14.sp, color = bc.inkSoft, modifier = Modifier.padding(10.dp))
            k.channels.forEach { ch ->
                val mc = c.mentions.inRoom("channel:${ch.id}")
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { c.openChannel(id, ch.id) }.padding(horizontal = 14.dp)
                        .semantics { if (mc > 0) contentDescription = "${ch.name}, $mc " + if (mc == 1) "mention" else "mentions" }.testTag("channel-${ch.id}"),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(FsIcons.Hash, null, tint = fc.faint, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(ch.name, fontFamily = BibleyFonts.Fraunces, fontSize = 14.5.sp, color = if (mc > 0) bc.ink else bc.ink, fontWeight = if (mc > 0) FontWeight.SemiBold else FontWeight.Normal, modifier = Modifier.weight(1f))
                    if (mc > 0) Badge(mc, fc)
                }
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
private fun MeBar(c: FellowshipController, nav: Navigator, fc: FsColors) {
    val bc = Bibley.colors
    val u = c.me ?: return
    Row(
        Modifier.fillMaxWidth().padding(start = 8.dp, end = 8.dp, bottom = 8.dp).clip(RoundedCornerShape(16.dp)).background(fc.rail).padding(start = 8.dp, top = 7.dp, bottom = 7.dp, end = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(Modifier.weight(1f).clickable { nav.openWeb(WebFs.settings()) }, verticalAlignment = Alignment.CenterVertically) {
            Avatar(u.name, u.username, true, 34.dp, fc, online = true, ring = fc.rail)
            Spacer(Modifier.width(10.dp))
            Column {
                Text(u.name, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = bc.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(c.status ?: "@${u.username}", fontSize = 12.sp, color = bc.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        SquareButton(FsIcons.Gear, "Settings", fc, size = 19.dp) { nav.openWeb(WebFs.settings()) }
    }
}

@Composable
private fun Field(value: String, onChange: (String) -> Unit, placeholder: String, fc: FsColors, modifier: Modifier = Modifier, round: Boolean = false, onDone: (() -> Unit)? = null) {
    val bc = Bibley.colors
    BasicTextField(
        value, { onChange(it.take(2000)) }, modifier.fillMaxWidth(), singleLine = !round, maxLines = 5,
        textStyle = TextStyle(color = bc.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif),
        cursorBrush = SolidColor(bc.gold),
        keyboardOptions = KeyboardOptions(imeAction = if (onDone != null) ImeAction.Send else ImeAction.Search),
        keyboardActions = KeyboardActions(onSend = { onDone?.invoke() }),
        decorationBox = { inner ->
            Box(
                Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(if (round) 22.dp else 12.dp)).background(fc.surf2)
                    .border(1.dp, fc.hair, RoundedCornerShape(if (round) 22.dp else 12.dp)).padding(horizontal = if (round) 18.dp else 12.dp, vertical = 11.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                if (value.isEmpty()) Text(placeholder, color = fc.faint, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                inner()
            }
        },
    )
}

// ---------------------------------------------------------------- the open chat / channel

@Composable
private fun RoomView(c: FellowshipController, r: Room, nav: Navigator, fc: FsColors, onOpenPassage: (FsVerse) -> Unit, now: () -> Long) {
    val bc = Bibley.colors
    var more by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().testTag("room")) {
        c.incomingCall?.let { CallBar(it, fc) { nav.openWeb("") } }
        Row(Modifier.fillMaxWidth().height(60.dp).padding(start = 4.dp, end = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClickLabel = "Back") { c.closeRoom() }.semantics { contentDescription = "Back" },
                contentAlignment = Alignment.Center,
            ) { Icon(FsIcons.Back, null, tint = bc.gold, modifier = Modifier.size(18.dp)) }
            if (r.isChat) Avatar(r.title, r.username, false, 34.dp, fc, online = r.online)
            else Box(Modifier.width(28.dp), contentAlignment = Alignment.Center) { Icon(FsIcons.Hash, null, tint = fc.faint, modifier = Modifier.size(22.dp)) }
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(r.title, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 17.sp, color = bc.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (r.subtitle.isNotBlank()) Text(r.subtitle, fontSize = 12.5.sp, color = bc.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (r.isChat) {
                RingButton(FsIcons.Call, "Start Voice Call", fc) { nav.openWeb(WebFs.chat(r.id, "callchat")) }
                Spacer(Modifier.width(6.dp))
                RingButton(FsIcons.Note, "Shared Note", fc) { nav.openWeb(WebFs.chat(r.id, "chatnote")) }
            } else {
                RingButton(FsIcons.Users, "Members", fc) { nav.openWeb(WebFs.server(r.serverId.orEmpty(), r.id, "members")) }
                if (r.canPost) { Spacer(Modifier.width(6.dp)); RingButton(FsIcons.AddUser, "Invite People", fc) { nav.openWeb(WebFs.server(r.serverId.orEmpty(), r.id, "invite")) } }
            }
        }
        HorizontalDivider(color = fc.hair)
        val msgs = r.messages
        val list = rememberLazyListState()
        LaunchedEffect(r.key, msgs.size) { if (msgs.isNotEmpty()) list.scrollToItem(msgs.size - 1) }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            if (msgs.isEmpty()) {
                Text(
                    if (!r.loaded) "Loading…" else if (r.isChat) "This is the beginning of your conversation with ${r.title}." else "Welcome to #${r.title}. This is the start of the channel.",
                    color = bc.inkSoft, fontSize = 14.sp, textAlign = TextAlign.Center, modifier = Modifier.align(Alignment.Center).padding(24.dp),
                )
            } else LazyColumn(Modifier.fillMaxSize().testTag("stream"), state = list, verticalArrangement = Arrangement.spacedBy(10.dp),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp)) {
                items(msgs, key = { "${it.n}" }) { m -> MessageView(m, c.me?.username.orEmpty(), fc, now, onOpenPassage) { more = true } }
            }
        }
        c.sendError?.let { Text(it, color = bc.danger, fontSize = 13.5.sp, modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp).testTag("send-error")) }
        HorizontalDivider(color = fc.hair)
        if (r.canPost) Row(Modifier.fillMaxWidth().background(bc.surface).padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Field(c.draft, { c.draft = it }, if (r.isChat) "Message @${r.username.orEmpty()}" else "Message #${r.title}", fc, Modifier.weight(1f).testTag("composer"), round = true, onDone = c::send)
            Spacer(Modifier.width(8.dp))
            Box(
                Modifier.size(44.dp).clip(CircleShape).background(if (c.draft.isNotBlank()) bc.gold else fc.surf2)
                    .clickable(role = Role.Button, onClickLabel = "Send", onClick = c::send).semantics { contentDescription = "Send" }.testTag("send"),
                contentAlignment = Alignment.Center,
            ) { Icon(FsIcons.Send, null, tint = if (c.draft.isNotBlank()) bc.onGold else bc.gold, modifier = Modifier.size(20.dp)) }
        } else Row(Modifier.fillMaxWidth().background(bc.surface).padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Join ${c.community?.name ?: "this server"} to post.", color = bc.inkSoft, fontSize = 14.sp, modifier = Modifier.weight(1f))
            GoldButton("Join") { nav.openWeb(WebFs.server(r.serverId.orEmpty(), r.id, "joincom")) }
        }
    }
    if (more) BibleyDialog(
        title = "More in Fellowship",
        message = "Reactions, replies, edits and reports open in Bibley's full Fellowship.",
        confirmLabel = "Open", onConfirm = { more = false; nav.openWeb(WebFs.room(r)) }, onDismiss = { more = false },
    )
}

@Composable
private fun RingButton(icon: ImageVector, label: String, fc: FsColors, onClick: () -> Unit) {
    Box(
        Modifier.size(40.dp).clip(CircleShape).background(fc.surf2).clickable(role = Role.Button, onClickLabel = label, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = Bibley.colors.gold, modifier = Modifier.size(19.dp)) }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun MessageView(m: FsMessage, me: String, fc: FsColors, now: () -> Long, onOpenPassage: (FsVerse) -> Unit, onMore: () -> Unit) {
    val bc = Bibley.colors
    val mine = m.sender.username == me && me.isNotEmpty()
    val ping = !mine && m.mentionsMe(me)
    val shape = if (mine) RoundedCornerShape(16.dp, 4.dp, 16.dp, 16.dp) else RoundedCornerShape(4.dp, 16.dp, 16.dp, 16.dp)
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start,
    ) {
        if (!mine) { Avatar(m.sender.name, m.sender.username, false, 32.dp, fc); Spacer(Modifier.width(10.dp)) }
        Column(
            Modifier.widthIn(max = 300.dp).testTag("msg-${m.n}").clip(shape)
                .background(if (mine) fc.mine else if (ping) bc.gold.copy(alpha = 0.10f) else fc.surf)
                .border(BorderStroke(1.dp, if (mine || ping) bc.gold.copy(alpha = 0.32f) else fc.hair), shape)
                .combinedClickable(onClick = {}, onLongClick = { if (!m.deleted) onMore() })
                .padding(start = 13.dp, end = 13.dp, top = 9.dp, bottom = 10.dp),
        ) {
            m.replyTo?.let { rp ->
                Row(Modifier.padding(bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(FsIcons.Reply, null, tint = fc.faint, modifier = Modifier.size(14.dp)); Spacer(Modifier.width(4.dp))
                    Text(if (rp.deleted) "Original message deleted" else "@${rp.username.orEmpty()} ${rp.text.orEmpty()}", fontSize = 12.5.sp, color = fc.faint, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            Row(verticalAlignment = Alignment.Bottom) {
                Text(m.sender.name, fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp, color = m.sender.color?.let(::cssColor) ?: bc.gold,
                    maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                Spacer(Modifier.width(12.dp))
                Text(stamp(m.at, now()), fontSize = 11.5.sp, color = fc.faint, maxLines = 1)
            }
            if (m.deleted) Row(Modifier.padding(top = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(FsIcons.Trash, null, tint = fc.faint, modifier = Modifier.size(14.dp)); Spacer(Modifier.width(5.dp))
                Text("Message deleted", fontSize = 14.sp, fontStyle = FontStyle.Italic, color = fc.faint)
            } else {
                if (m.text.isNotEmpty() || m.edited != null) Text(
                    buildAnnotatedString {
                        append(m.text)
                        if (m.edited != null) withStyle(SpanStyle(fontSize = 12.sp, color = fc.faint)) { append(if (m.text.isEmpty()) "(edited)" else " (edited)") }
                    },
                    fontSize = 15.5.sp, lineHeight = 23.sp, color = bc.ink, fontFamily = BibleyFonts.SourceSerif, modifier = Modifier.padding(top = 3.dp),
                )
                m.verse?.let { v -> VerseBlock(v, fc) { onOpenPassage(v) } }
                m.noteTitle?.let { t ->
                    Row(Modifier.padding(top = 8.dp).clip(RoundedCornerShape(12.dp)).background(fc.surf2).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(FsIcons.Note, null, tint = bc.gold, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
                        Column { Text(t, fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp, color = bc.ink); Text("Shared note · everyone here can edit", fontSize = 12.sp, color = bc.inkSoft) }
                    }
                }
                if (m.reactions.isNotEmpty()) Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    m.reactions.take(8).forEach { rx ->
                        val on = me.isNotEmpty() && me in rx.users
                        Row(
                            Modifier.clip(RoundedCornerShape(999.dp)).background(if (on) bc.gold.copy(alpha = 0.18f) else fc.surf2)
                                .border(1.dp, if (on) bc.gold.copy(alpha = 0.5f) else Color.Transparent, RoundedCornerShape(999.dp))
                                .clickable(onClick = onMore).padding(horizontal = 8.dp, vertical = 3.dp)
                                .semantics { contentDescription = "${rx.emoji} ${rx.count} " + (if (rx.count == 1) "reaction" else "reactions") + if (on) ", including yours" else "" },
                        ) { Text(rx.emoji, fontSize = 13.sp); Spacer(Modifier.width(4.dp)); Text(rx.count.toString(), fontSize = 12.5.sp, color = bc.inkSoft) }
                    }
                }
            }
        }
    }
}

@Composable
private fun VerseBlock(v: FsVerse, fc: FsColors, onOpen: () -> Unit) {
    val bc = Bibley.colors
    Row(Modifier.padding(top = 8.dp, bottom = 2.dp).fillMaxWidth().height(IntrinsicSize.Min).clip(RoundedCornerShape(topEnd = 12.dp, bottomEnd = 12.dp)).background(fc.press)) {
        Box(Modifier.width(2.dp).fillMaxHeight().background(bc.gold))
        Column(Modifier.padding(horizontal = 12.dp, vertical = 9.dp)) {
            Text(buildAnnotatedString {
                append(v.ref)
                v.version?.takeIf { it.isNotBlank() }?.let { withStyle(SpanStyle(fontSize = 10.5.sp, color = bc.inkSoft, letterSpacing = 1.sp)) { append("  " + it.uppercase()) } }
            }, fontFamily = BibleyFonts.Fraunces, fontSize = 14.5.sp, color = bc.gold)
            v.text?.takeIf { it.isNotBlank() }?.let { Text(it, fontStyle = FontStyle.Italic, fontSize = 15.sp, lineHeight = 23.sp, color = bc.ink, modifier = Modifier.padding(top = 4.dp, bottom = 6.dp)) }
            if (v.b != null) Text("Open passage", color = bc.gold, fontSize = 13.5.sp, modifier = Modifier.clickable(role = Role.Button, onClick = onOpen).padding(vertical = 2.dp))
        }
    }
}

/** "Today 3:04 PM", "Yesterday 9:10 AM", else "Dec 3 3:04 PM" (the web's stamp()). */
internal fun stamp(at: Long, now: Long, locale: Locale = Locale.getDefault()): String {
    if (at <= 0) return ""
    val tm = DateFormat.getTimeInstance(DateFormat.SHORT, locale).format(Date(at))
    val d = Calendar.getInstance().apply { timeInMillis = at }
    val n = Calendar.getInstance().apply { timeInMillis = now }
    fun same(a: Calendar, b: Calendar) = a.get(Calendar.YEAR) == b.get(Calendar.YEAR) && a.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR)
    if (same(d, n)) return "Today $tm"
    n.add(Calendar.DAY_OF_YEAR, -1)
    if (same(d, n)) return "Yesterday $tm"
    return SimpleDateFormat("MMM d", locale).format(Date(at)) + " " + tm
}

/** A role colour from the Worker ("#rrggbb"). */
private fun cssColor(s: String): Color? = runCatching {
    val h = s.removePrefix("#")
    if (h.length != 6) null else Color(0xFF000000 or h.toLong(16))
}.getOrNull()
