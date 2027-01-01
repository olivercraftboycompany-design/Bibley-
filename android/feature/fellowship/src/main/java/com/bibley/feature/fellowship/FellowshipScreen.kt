package com.bibley.feature.fellowship

import com.bibley.core.ui.pillOutline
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
import androidx.compose.foundation.selection.selectable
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
import androidx.compose.runtime.rememberCoroutineScope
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
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/** Fellowship's own colours on top of Bibley's (bibley-fellowship.css: --bf-rail-bg, --bf-badge, --bf-online …). */
internal class FsColors(c: BibleyColors) {
    val rail = lerp(c.background, Color.Black, if (c.isDark) 0.22f else 0.10f)
    val surf = c.surface
    val surf2 = c.pill
    val press = c.gold.copy(alpha = 0.12f)
    val hair = c.border
    val faint = c.inkSoft.copy(alpha = 0.78f)
    val badge = Color(0xFFE5484D)
    val online = Color(0xFF5FA86A)
    val ok = Color(0xFF3BA55D)
    val mine = lerp(c.surface, c.gold, 0.08f)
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
    val onRead: (Reading) -> Unit = { r -> onOpenPassage(FsVerse(r.ref.orEmpty(), null, r.version, r.b, r.chapter, r.verse)) }
    val page = c.ui.page
    Box(Modifier.fillMaxSize().background(bc.background).testTag("fellowship")) {
        when {
            !c.started -> Unit
            // signed out: the website keeps the rail (messages, Back to Bible) and the title beside the form
            c.gate != null -> Row(Modifier.fillMaxSize()) {
                Rail(c, nav, fc)
                Column(Modifier.weight(1f).fillMaxHeight()) {
                    SideHeader("Fellowship")
                    if (c.gate == Gate.NO_ACCOUNT) AccountForm(c, nav, fc) else GateView(c.gate!!, nav, fc)
                }
            }
            page != null -> PageView(c, page, nav, fc, now, onRead, onOpenPassage) // system back pops it: see FellowshipRoute
            c.room != null -> RoomView(c, c.room!!, nav, fc, onOpenPassage, now) // system back closes it: see FellowshipRoute
            else -> Column(Modifier.fillMaxSize()) {
                CallStrip(c, fc, now)
                FellowshipTabs(c, nav)
                Row(Modifier.weight(1f)) {
                    Rail(c, nav, fc)
                    Column(Modifier.weight(1f).fillMaxHeight()) {
                        Box(Modifier.weight(1f)) {
                            when (val s = c.section) {
                                Section.Home -> HomeList(c, nav, fc, now)
                                Section.Friends -> FriendsList(c, fc, onRead)
                                Section.Notes -> NotesList(c, fc, now)
                                Section.Discover -> DiscoverList(c, fc)
                                Section.Settings -> SettingsList(c, nav, fc)
                                is Section.Server -> ServerList(c, s.id, nav, fc)
                            }
                        }
                        MeBar(c, nav, fc)
                    }
                }
            }
        }
        if (c.gate == null && c.started) {
            if (c.calls.incoming && (c.social.pref("popup") || c.room != null || page != null)) IncomingCard(c, fc)
            SheetHost(c, fc, onOpenPassage)
        }
        DialogHost(c.ui)
        ToastHost(c.ui)
    }
}

/** The ring card and the running call's pill, for [FellowshipCallOverlay]. */
@Composable
internal fun CallOverlayContent(c: FellowshipController, now: () -> Long = System::currentTimeMillis) {
    val bc = Bibley.colors
    val fc = remember(bc) { FsColors(bc) }
    Box(Modifier.fillMaxSize()) {
        if (c.calls.active) Box(Modifier.align(Alignment.BottomCenter).background(bc.background)) { CallPill(c, fc, now) }
        // Pop-up off means ring only, as on the web; it is answered in Fellowship.
        if (c.calls.incoming && c.social.pref("popup")) IncomingCard(c, fc)
        ToastHost(c.ui)
    }
}

/** Above the lists and rooms: the ringing call (pop-up off) or the running call's pill (the web's bar), when the call room isn't shown. */
@Composable
internal fun CallStrip(c: FellowshipController, fc: FsColors, now: () -> Long) {
    val k = c.calls
    when {
        k.incoming && !c.social.pref("popup") -> CallBar(k.caller?.name ?: k.title.ifEmpty { "Someone" }, fc) { k.accept() }
        k.active && c.ui.page != Page.Call -> CallPill(c, fc, now)
    }
}

// ---------------------------------------------------------------- gate

@Composable
internal fun GateView(g: Gate, nav: Navigator, fc: FsColors) {
    val bc = Bibley.colors
    val msg = when (g) {
        Gate.MOVING -> "Your Bibley account is still moving to the new server. Open Settings to finish, then come back."
        Gate.EXPIRED -> "Your Bibley sign-in has ended. Sign in again to use Fellowship."
        Gate.NO_ACCOUNT -> "Choose a @username to start reading, praying and studying with friends."
    }
    Column(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Kicker("Bibley"); Text("Fellowship", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(18.dp))
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(fc.surf).border(1.dp, fc.hair, RoundedCornerShape(24.dp)).padding(horizontal = 18.dp, vertical = 22.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(msg, color = bc.inkSoft, fontSize = 15.sp, lineHeight = 22.sp, textAlign = TextAlign.Center, fontFamily = BibleyFonts.SourceSerif)
            Spacer(Modifier.height(14.dp))
            GoldButton(if (g == Gate.NO_ACCOUNT) "Choose a Username" else "Open Account Settings") { nav.open(FellowshipRoutes.ACCOUNT) }
        }
    }
}

@Composable
internal fun Kicker(t: String) = Text(t.uppercase(), color = Bibley.colors.gold, fontSize = 11.sp, letterSpacing = 2.sp, fontFamily = BibleyFonts.Fraunces)

@Composable
internal fun GoldButton(label: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val bc = Bibley.colors
    Box(
        modifier.heightIn(min = 44.dp).clip(CircleShape).background(bc.action).border(1.dp, bc.actionRing, CircleShape).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, color = bc.onAction, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 14.5.sp) }
}

// ---------------------------------------------------------------- call bar (calls stay on the web)

@Composable
internal fun CallBar(name: String, fc: FsColors, onOpen: () -> Unit) {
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

// ---------------------------------------------------------------- Feed | Groups | Shared Notes

/**
 * The spec's pill tab switcher (4.12). Feed and Groups open the website's Friends feed and groups, as the native Friends
 * screen does; Shared Notes is Fellowship's own section. No tab is lit on the other sections.
 */
@Composable
internal fun FellowshipTabs(c: FellowshipController, nav: Navigator) {
    val bc = Bibley.colors
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp).clip(CircleShape).background(bc.surface).pillOutline().padding(4.dp).testTag("fs-tabs"),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        FellowshipTab("Feed", false, "fs-tab-feed", Modifier.weight(1f)) { nav.openWeb(WebFs.friends("feed")) }
        FellowshipTab("Groups", false, "fs-tab-groups", Modifier.weight(1f)) { nav.openWeb(WebFs.friends("groups")) }
        FellowshipTab("Shared Notes", c.section == Section.Notes, "fs-tab-notes", Modifier.weight(1f)) { c.selectSection(Section.Notes) }
    }
}

@Composable
private fun FellowshipTab(label: String, on: Boolean, tag: String, modifier: Modifier, onClick: () -> Unit) {
    val bc = Bibley.colors
    Box(
        modifier.heightIn(min = 44.dp).clip(CircleShape).background(if (on) bc.action else Color.Transparent)
            .selectable(selected = on, role = Role.Tab, onClick = onClick).padding(horizontal = 6.dp).testTag(tag),
        contentAlignment = Alignment.Center,
    ) {
        Text(label, color = if (on) bc.onAction else bc.ink, fontFamily = BibleyFonts.Sans, fontWeight = FontWeight.SemiBold, fontSize = 13.sp,
            maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

// ---------------------------------------------------------------- rail

@Composable
internal fun Rail(c: FellowshipController, nav: Navigator, fc: FsColors) {
    val bc = Bibley.colors
    val home = c.section == Section.Home
    Column(Modifier.width(72.dp).fillMaxHeight().background(fc.rail).padding(vertical = 12.dp).testTag("rail"), horizontalAlignment = Alignment.CenterHorizontally) {
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            RailItem("Direct Messages", on = home, badge = c.unread, fc = fc, onClick = c::selectHome) { t -> Icon(FsIcons.Bubble, null, tint = t, modifier = Modifier.size(24.dp)) }
            if (c.gate == null) {
                RailItem("Friends", on = c.section == Section.Friends, badge = c.requests, badgeWord = "request", fc = fc, onClick = { c.selectSection(Section.Friends) }) { t -> Icon(FsIcons.Friends, null, tint = t, modifier = Modifier.size(22.dp)) }
                RailItem("Shared Notes", on = c.section == Section.Notes, fc = fc, onClick = { c.selectSection(Section.Notes) }) { t -> Icon(FsIcons.Note, null, tint = t, modifier = Modifier.size(22.dp)) }
                Box(Modifier.width(32.dp).height(2.dp).clip(RoundedCornerShape(1.dp)).background(fc.hair))
                c.servers.forEach { s ->
                    val on = c.section == Section.Server(s.id)
                    val unread = !on && serverUnread(s, c.seen) == true
                    RailItem(s.name, on = on, unread = unread, badge = c.mentions.servers[s.id] ?: 0, badgeWord = "mention", fc = fc, tag = "rail-server-${s.id}", onClick = { c.selectServer(s.id) }) { _ ->
                        ServerIcon(s.id, s.name, Modifier.fillMaxSize())
                    }
                }
                RailItem("Add a Server", fc = fc, onClick = { c.ui.flash("joincode", null); c.ui.push(Page.AddServer) }) { t -> Icon(FsIcons.Plus, null, tint = t, modifier = Modifier.size(24.dp)) }
                RailItem("Discover Public Servers", on = c.section == Section.Discover, fc = fc, onClick = { c.selectSection(Section.Discover) }) { t -> Icon(FsIcons.Compass, null, tint = t, modifier = Modifier.size(23.dp)) }
                RailItem("Join the Bibley Discord", fc = fc, onClick = { c.platform.openUrl(DISCORD_URL) }) { t -> Icon(FsIcons.Discord, null, tint = t, modifier = Modifier.size(23.dp)) }
            }
        }
        RailItem("Back to Bible", fc = fc, onClick = { nav.open(Routes.READER) }) { t -> Icon(FsIcons.Book, null, tint = t, modifier = Modifier.size(22.dp)) }
    }
}

@Composable
internal fun RailItem(
    label: String, fc: FsColors, on: Boolean = false, unread: Boolean = false, badge: Int = 0, badgeWord: String? = null,
    tint: Color = Bibley.colors.gold, onBg: Color? = null, onTint: Color? = null, tag: String? = null, onClick: () -> Unit,
    content: @Composable (Color) -> Unit,
) {
    val bc = Bibley.colors
    val desc = label + if (badge > 0) ", $badge " + (badgeWord?.let { it + if (badge == 1) "" else "s" } ?: "unread") else ""
    Box(Modifier.fillMaxWidth().height(48.dp)) {
        val pip = if (on) 40.dp else if (unread) 8.dp else 0.dp
        if (pip > 0.dp) Box(Modifier.align(Alignment.CenterStart).width(4.dp).height(pip).clip(RoundedCornerShape(topEnd = 6.dp, bottomEnd = 6.dp)).background(bc.ink))
        val shape = if (on) RoundedCornerShape(24.dp) else CircleShape
        val bg = if (on && onBg != null) onBg else fc.surf2
        Box(
            Modifier.align(Alignment.Center).size(48.dp).clip(shape).background(bg).pillOutline(shape)
                .clickable(role = Role.Tab, onClickLabel = label, onClick = onClick)
                .semantics { contentDescription = desc }.let { if (tag != null) it.testTag(tag) else it },
            contentAlignment = Alignment.Center,
        ) { content(if (on && onTint != null) onTint else tint) }
        if (badge > 0) Badge(badge, fc, Modifier.align(Alignment.BottomEnd).offset(x = (-10).dp, y = 3.dp), ring = fc.rail)
    }
}

@Composable
internal fun Badge(n: Int, fc: FsColors, modifier: Modifier = Modifier, ring: Color? = null, prefix: String = "") {
    val txt = prefix + if (n > 99) "99+" else n.toString()
    Box(
        modifier.let { if (ring != null) it.border(3.dp, ring, RoundedCornerShape(22.dp)).padding(3.dp) else it }
            .heightIn(min = 18.dp).widthIn(min = 18.dp).clip(RoundedCornerShape(16.dp)).background(fc.badge).padding(horizontal = 5.dp),
        contentAlignment = Alignment.Center,
    ) { Text(txt, color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold, lineHeight = 18.sp) }
}

@Composable
internal fun ServerIcon(id: String, name: String, modifier: Modifier = Modifier) {
    val bc = Bibley.colors
    val base = hsl(hue(id.ifEmpty { name }).toFloat(), 0.42f, 0.46f)
    Box(modifier.background(lerp(bc.surface, base, 0.62f)), contentAlignment = Alignment.Center) {
        Text(initials(name), color = Color.White, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
    }
}

internal fun hsl(h: Float, s: Float, l: Float): Color = Color.hsl(h, s, l)

// ---------------------------------------------------------------- avatars

@Composable
internal fun Avatar(name: String, key: String?, mine: Boolean, size: Dp, fc: FsColors, online: Boolean? = null, ring: Color = Bibley.colors.background) {
    val bc = Bibley.colors
    Box(Modifier.size(size)) {
        // monogram only: the design spec allows no profile pictures. Each name keeps its own colour, as in the mockups.
        val tone = hsl(hue(key?.ifEmpty { null } ?: name).toFloat(), 0.42f, 0.46f)
        Box(
            Modifier.fillMaxSize().clip(CircleShape).background(if (mine) bc.gold else lerp(bc.surface, tone, 0.62f)),
            contentAlignment = Alignment.Center,
        ) {
            Text(name.trim().take(1).uppercase().ifEmpty { "?" }, color = if (mine) bc.background else Color.White, fontFamily = BibleyFonts.Fraunces,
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
internal fun SideHeader(title: String, actions: @Composable () -> Unit = {}) {
    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(start = 18.dp, end = 10.dp, top = 10.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 22.sp, color = Bibley.colors.ink, maxLines = 1,
            overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { actions() }
    }
}

@Composable
internal fun SquareButton(icon: ImageVector, label: String, fc: FsColors, gold: Boolean = false, on: Boolean = false, size: Dp = 20.dp, onClick: () -> Unit) {
    val bc = Bibley.colors
    Box(
        Modifier.size(40.dp).clip(CircleShape).background(if (gold || on) bc.action else fc.surf2)
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = if (gold || on) bc.onAction else bc.ink, modifier = Modifier.size(size)) }
}

@Composable
internal fun OfflineLine(c: FellowshipController) {
    if (c.offline) Text("Offline. Showing what was saved on this device.", color = Bibley.colors.inkSoft, fontSize = 13.sp,
        modifier = Modifier.padding(horizontal = 18.dp, vertical = 4.dp).testTag("offline"))
}

@Composable
internal fun LoadState(c: FellowshipController, fc: FsColors) {
    val bc = Bibley.colors
    if (c.offline || c.loadFailed) {
        Column(Modifier.fillMaxWidth().padding(14.dp).clip(RoundedCornerShape(22.dp)).background(fc.surf).padding(14.dp)) {
            Text(if (c.offline) "You're offline. Fellowship needs a connection the first time." else "Couldn't load this.", color = bc.danger, fontSize = 14.sp)
            Spacer(Modifier.height(10.dp))
            GoldButton("Try Again", onClick = c::retry)
        }
    } else Column(Modifier.padding(14.dp).semantics { contentDescription = "Loading" }, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        repeat(5) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(42.dp).clip(CircleShape).background(fc.surf2)); Spacer(Modifier.width(12.dp))
                Column { Box(Modifier.width(120.dp).height(11.dp).clip(RoundedCornerShape(10.dp)).background(fc.surf2)); Spacer(Modifier.height(8.dp)); Box(Modifier.width(80.dp).height(11.dp).clip(RoundedCornerShape(10.dp)).background(fc.surf2)) }
            }
        }
    }
}

@Composable
internal fun HomeList(c: FellowshipController, nav: Navigator, fc: FsColors, now: () -> Long) {
    val bc = Bibley.colors
    var search by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize()) {
        SideHeader("Messages") {
            SquareButton(FsIcons.Search, "Search messages", fc, on = search, size = 19.dp) { search = !search; if (!search) query = "" }
            SquareButton(FsIcons.AddUser, "Add Friends", fc, size = 21.dp) { c.selectSection(Section.Friends) }
            SquareButton(FsIcons.BubblePlus, "New Message", fc) { c.ui.push(Page.NewChat) }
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
                            Modifier.width(56.dp).clickable { if (row != null) c.openChat(row.id) else c.messageFriend(f.username) }.semantics { contentDescription = "Message ${f.name}" },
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
internal fun ChatRowView(ch: ChatRow, c: FellowshipController, fc: FsColors, now: () -> Long) {
    val bc = Bibley.colors
    val mine = ch.lastFrom != null && ch.lastFrom == c.me?.username
    val ment = c.mentions.inRoom("chat:${ch.id}")
    val bold = ch.unread > 0
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 3.dp).fsCard().clickable { c.openChat(ch.id) }.padding(horizontal = 10.dp, vertical = 10.dp).testTag("chat-${ch.id}"),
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

internal fun monthDay(at: Long): String = SimpleDateFormat("MMM d", Locale.getDefault()).format(Date(at))

@Composable
internal fun ServerList(c: FellowshipController, id: String, nav: Navigator, fc: FsColors) {
    val bc = Bibley.colors
    val row = c.servers.firstOrNull { it.id == id }
    val k = c.community?.takeIf { it.id == id }
    Column(Modifier.fillMaxSize()) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 60.dp).clickable(onClickLabel = "Server menu") { c.ui.sheet = Sheet.ServerMenu(id) }.padding(start = 18.dp, end = 14.dp).testTag("server-menu-open"),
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
            if (k.joined) FsButton("Invite People", modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp)) { c.social.openInvite(id) }
            else Row(Modifier.fillMaxWidth().padding(bottom = 12.dp).clip(RoundedCornerShape(22.dp)).background(fc.press).padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("You are previewing this server.", fontSize = 13.5.sp, color = bc.inkSoft, modifier = Modifier.weight(1f))
                GoldButton("Join Server") { c.social.joinServer(id) }
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("TEXT CHANNELS", fontFamily = BibleyFonts.Fraunces, fontSize = 11.sp, letterSpacing = 1.5.sp, color = bc.inkSoft, modifier = Modifier.weight(1f).padding(start = 10.dp, top = 6.dp, bottom = 4.dp))
                if (k.me.can("chans")) Box(
                    Modifier.size(36.dp).clip(CircleShape).clickable(role = Role.Button, onClickLabel = "Create Channel") { c.ui.flash("newchan", null); c.ui.push(Page.NewChannel(id)) }.semantics { contentDescription = "Create Channel" },
                    contentAlignment = Alignment.Center,
                ) { Icon(FsIcons.Plus, null, tint = bc.inkSoft, modifier = Modifier.size(16.dp)) }
            }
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
internal fun MeBar(c: FellowshipController, nav: Navigator, fc: FsColors) {
    val bc = Bibley.colors
    val u = c.me ?: return
    Row(
        Modifier.fillMaxWidth().padding(start = 8.dp, end = 8.dp, bottom = 8.dp).clip(RoundedCornerShape(24.dp)).background(fc.rail).padding(start = 8.dp, top = 7.dp, bottom = 7.dp, end = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(Modifier.weight(1f).clickable { c.selectSection(Section.Settings) }, verticalAlignment = Alignment.CenterVertically) {
            Avatar(u.name, u.username, true, 34.dp, fc, online = true, ring = fc.rail)
            Spacer(Modifier.width(10.dp))
            Column {
                Text(u.name, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = bc.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(c.status ?: "@${u.username}", fontSize = 12.sp, color = bc.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        SquareButton(FsIcons.Gear, "Settings", fc, size = 19.dp, on = c.section == Section.Settings) { c.selectSection(Section.Settings) }
    }
}

@Composable
internal fun Field(value: String, onChange: (String) -> Unit, placeholder: String, fc: FsColors, modifier: Modifier = Modifier, round: Boolean = false, onDone: (() -> Unit)? = null) {
    val bc = Bibley.colors
    BasicTextField(
        value, { onChange(it.take(2000)) }, modifier.fillMaxWidth(), singleLine = !round, maxLines = 5,
        textStyle = TextStyle(color = bc.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif),
        cursorBrush = SolidColor(bc.gold),
        keyboardOptions = KeyboardOptions(imeAction = if (onDone != null) ImeAction.Send else ImeAction.Search),
        keyboardActions = KeyboardActions(onSend = { onDone?.invoke() }),
        decorationBox = { inner ->
            Box(
                Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(if (round) 22.dp else 22.dp)).background(fc.surf2)
                    .border(1.dp, if (round) Color.Transparent else fc.hair, RoundedCornerShape(if (round) 22.dp else 22.dp)).padding(horizontal = if (round) 18.dp else 12.dp, vertical = 11.dp),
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
internal fun RoomView(c: FellowshipController, r: Room, nav: Navigator, fc: FsColors, onOpenPassage: (FsVerse) -> Unit, now: () -> Long) {
    val bc = Bibley.colors
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().testTag("room")) {
        CallStrip(c, fc, now)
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
                RingButton(FsIcons.Call, "Start Voice Call", fc) { r.username?.let { c.calls.start(it) } }
                Spacer(Modifier.width(6.dp))
                RingButton(FsIcons.Note, "Shared Note", fc) { c.social.noteForChat(r.id) }
            } else {
                RingButton(FsIcons.Users, "Members", fc) { c.social.openMembers(r.serverId.orEmpty()) }
                if (r.canPost) { Spacer(Modifier.width(6.dp)); RingButton(FsIcons.AddUser, "Invite People", fc) { c.social.openInvite(r.serverId.orEmpty()) } }
            }
        }
        HorizontalDivider(color = fc.hair)
        val msgs = r.messages
        val list = rememberLazyListState()
        var flashN by remember(r.key) { mutableStateOf<Long?>(null) }
        LaunchedEffect(r.key, msgs.size) { if (msgs.isNotEmpty()) list.scrollToItem(msgs.size - 1) }
        val me = c.me?.username.orEmpty()
        Box(Modifier.weight(1f).fillMaxWidth()) {
            if (msgs.isEmpty()) {
                Text(
                    if (!r.loaded) "Loading\u2026" else if (r.isChat) "This is the beginning of your conversation with ${r.title}." else "Welcome to #${r.title}. This is the start of the channel.",
                    color = bc.inkSoft, fontSize = 14.sp, textAlign = TextAlign.Center, modifier = Modifier.align(Alignment.Center).padding(24.dp),
                )
            } else LazyColumn(Modifier.fillMaxSize().testTag("stream"), state = list, verticalArrangement = Arrangement.spacedBy(10.dp),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp)) {
                items(msgs, key = { "${it.n}" }) { m ->
                    MessageView(m, me, fc, now, onOpenPassage, flash = flashN == m.n, actions = MsgActions(
                        more = { c.ui.sheet = Sheet.Message(m.id) },
                        react = { e -> c.toggleReaction(m.id, e) },
                        who = { e -> c.ui.sheet = Sheet.Who(m.id, e) },
                        addReaction = { c.ui.sheet = Sheet.Message(m.id, picker = true) },
                        jump = { id ->
                            val i = msgs.indexOfFirst { it.id == id }
                            if (i < 0) c.ui.toast("That message is further back than what's loaded here.")
                            else scope.launch { list.animateScrollToItem(i); flashN = msgs[i].n; delay(2000); if (flashN == msgs[i].n) flashN = null }
                        },
                    ))
                }
            }
        }
        c.sendError?.let { Text(it, color = bc.danger, fontSize = 13.5.sp, modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp).testTag("send-error")) }
        if (c.acItems.isNotEmpty()) MentionList(c, fc)
        c.compose?.takeIf { it.key == r.key }?.let { ComposeBar(c, it, fc) }
        HorizontalDivider(color = fc.hair)
        if (r.canPost) Row(Modifier.fillMaxWidth().background(bc.surface).padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Field(c.draft, c::updateDraft, if (r.isChat) "Message @${r.username.orEmpty()}" else "Message #${r.title}", fc, Modifier.weight(1f).testTag("composer"), round = true, onDone = c::send)
            Spacer(Modifier.width(8.dp))
            val editing = c.compose?.let { it.key == r.key && it.edit != null } == true
            Box(
                Modifier.size(44.dp).clip(CircleShape).background(if (c.draft.isNotBlank() || editing) bc.action else fc.surf2)
                    .clickable(role = Role.Button, onClickLabel = if (editing) "Save" else "Send", onClick = c::send).semantics { contentDescription = if (editing) "Save" else "Send" }.testTag("send"),
                contentAlignment = Alignment.Center,
            ) { Icon(FsIcons.Send, null, tint = if (c.draft.isNotBlank() || editing) bc.onGold else bc.gold, modifier = Modifier.size(20.dp)) }
        } else Row(Modifier.fillMaxWidth().background(bc.surface).padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Join ${c.community?.name ?: "this server"} to post.", color = bc.inkSoft, fontSize = 14.sp, modifier = Modifier.weight(1f))
            GoldButton("Join") { c.social.joinServer(r.serverId.orEmpty()) }
        }
    }
}

/** The reply / edit bar over the composer (the web's cbarHTML). */
@Composable
internal fun ComposeBar(c: FellowshipController, cp: Compose, fc: FsColors) {
    val bc = Bibley.colors
    Row(Modifier.fillMaxWidth().background(fc.surf2).padding(start = 14.dp, end = 6.dp, top = 6.dp, bottom = 6.dp).testTag("compose-bar"), verticalAlignment = Alignment.CenterVertically) {
        Icon(if (cp.edit != null) FsIcons.Edit else FsIcons.Reply, null, tint = bc.gold, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(8.dp))
        Column(Modifier.weight(1f)) {
            if (cp.edit != null) {
                Text("Editing message", fontSize = 13.5.sp, color = bc.ink, fontWeight = FontWeight.SemiBold)
                Text("Send to save \u00b7 empty deletes", fontSize = 12.sp, color = bc.inkSoft)
            } else cp.reply?.let { rp ->
                Text(buildAnnotatedString { append("Replying to "); withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(rp.name) } }, fontSize = 13.5.sp, color = bc.ink, maxLines = 1)
                Text(rp.text, fontSize = 12.sp, color = bc.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        val rp = cp.reply
        if (cp.edit == null && rp != null && rp.username != c.me?.username) {
            Row(
                Modifier.clip(RoundedCornerShape(999.dp)).background(if (cp.ping) bc.gold.copy(alpha = 0.18f) else Color.Transparent).clickable(role = Role.Switch) { c.togglePing() }.padding(horizontal = 9.dp, vertical = 5.dp)
                    .semantics { contentDescription = if (cp.ping) "Mention on: @${rp.username} will be notified. Turn off" else "Mention off: @${rp.username} won't be notified. Turn on" }.testTag("cping"),
                verticalAlignment = Alignment.CenterVertically,
            ) { Icon(FsIcons.At, null, tint = if (cp.ping) bc.gold else bc.inkSoft, modifier = Modifier.size(15.dp)); Spacer(Modifier.width(3.dp)); Text(if (cp.ping) "On" else "Off", fontSize = 12.5.sp, color = if (cp.ping) bc.gold else bc.inkSoft) }
        }
        Box(Modifier.size(40.dp).clip(CircleShape).clickable(role = Role.Button) { c.cancelCompose() }.semantics { contentDescription = if (cp.edit != null) "Cancel editing" else "Cancel reply" }, contentAlignment = Alignment.Center) {
            Icon(FsIcons.X, null, tint = bc.inkSoft, modifier = Modifier.size(16.dp))
        }
    }
}

/** The @ autocomplete list over the composer (the web's .bf-ac). */
@Composable
internal fun MentionList(c: FellowshipController, fc: FsColors) {
    val bc = Bibley.colors
    Column(Modifier.fillMaxWidth().background(bc.surface).padding(horizontal = 8.dp, vertical = 4.dp).testTag("mention-list").semantics { contentDescription = "People to mention" }) {
        c.acItems.forEach { x ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).clickable { c.pickMention(x) }.padding(horizontal = 8.dp, vertical = 6.dp).testTag("ac-${x.username}"), verticalAlignment = Alignment.CenterVertically) {
                if (x.special) Box(Modifier.size(30.dp).clip(CircleShape).background(bc.gold.copy(alpha = 0.15f)), contentAlignment = Alignment.Center) { Icon(FsIcons.At, null, tint = bc.gold, modifier = Modifier.size(16.dp)) }
                else Avatar(x.name, x.username, false, 30.dp, fc)
                Spacer(Modifier.width(10.dp))
                Column {
                    Text(if (x.special) "@" + x.username else x.name, fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp, color = roleColor(x.color) ?: bc.ink)
                    Text(if (x.special) x.name else "@" + x.username + (x.role?.takeIf { it != "Member" }?.let { " \u00b7 $it" } ?: ""), fontSize = 12.sp, color = bc.inkSoft)
                }
            }
        }
    }
}

/** What a message's taps do: long-press for the sheet, a chip toggles (long-press: who reacted), + adds, a quote jumps. */
internal class MsgActions(val more: () -> Unit, val react: (String) -> Unit, val who: (String) -> Unit, val addReaction: () -> Unit, val jump: (String) -> Unit)

@Composable
internal fun RingButton(icon: ImageVector, label: String, fc: FsColors, onClick: () -> Unit) {
    Box(
        Modifier.size(40.dp).clip(CircleShape).background(fc.surf2).clickable(role = Role.Button, onClickLabel = label, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = Bibley.colors.ink, modifier = Modifier.size(19.dp)) }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun MessageView(m: FsMessage, me: String, fc: FsColors, now: () -> Long, onOpenPassage: (FsVerse) -> Unit, flash: Boolean = false, actions: MsgActions) {
    val bc = Bibley.colors
    val mine = m.sender.username == me && me.isNotEmpty()
    val ping = !mine && m.pings(me)
    val shape = if (mine) RoundedCornerShape(24.dp, 6.dp, 24.dp, 24.dp) else RoundedCornerShape(6.dp, 24.dp, 24.dp, 24.dp)
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start,
    ) {
        if (!mine) { Avatar(m.sender.name, m.sender.username, false, 32.dp, fc); Spacer(Modifier.width(10.dp)) }
        Column(
            Modifier.widthIn(max = 300.dp).testTag("msg-${m.n}").clip(shape)
                .background(if (flash) bc.gold.copy(alpha = 0.22f) else if (mine) fc.mine else if (ping) bc.gold.copy(alpha = 0.10f) else fc.surf)
                .border(BorderStroke(1.dp, if (mine || ping || flash) bc.gold.copy(alpha = 0.32f) else fc.hair), shape)
                .combinedClickable(onClickLabel = null, onLongClickLabel = "Message actions", onClick = {}, onLongClick = { if (!m.deleted) actions.more() })
                .padding(start = 13.dp, end = 13.dp, top = 9.dp, bottom = 10.dp),
        ) {
            m.replyTo?.let { rp ->
                Row(
                    Modifier.padding(bottom = 4.dp).let { if (!rp.deleted && rp.id != null) it.clickable(role = Role.Button, onClickLabel = "Show the original") { actions.jump(rp.id) } else it },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(FsIcons.Reply, null, tint = fc.faint, modifier = Modifier.size(14.dp)); Spacer(Modifier.width(4.dp))
                    Text(if (rp.deleted) "Original message deleted" else "@${rp.username.orEmpty()} ${rp.text.orEmpty()}", fontSize = 12.5.sp, color = fc.faint, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            Row(verticalAlignment = Alignment.Bottom) {
                Text(m.sender.name, fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp, color = roleColor(m.sender.color) ?: bc.ink,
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
                        richText(m, me, bc.gold, bc.gold.copy(alpha = 0.16f))
                        if (m.edited != null) withStyle(SpanStyle(fontSize = 12.sp, color = fc.faint)) { append(if (m.text.isEmpty()) "(edited)" else " (edited)") }
                    },
                    fontSize = 15.5.sp, lineHeight = 23.sp, color = bc.ink, fontFamily = BibleyFonts.SourceSerif, modifier = Modifier.padding(top = 3.dp),
                )
                m.verse?.let { v -> VerseBlock(v, fc) { onOpenPassage(v) } }
                m.noteTitle?.let { t ->
                    Row(Modifier.padding(top = 8.dp).clip(RoundedCornerShape(22.dp)).background(fc.surf2).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(FsIcons.Note, null, tint = bc.gold, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
                        Column { Text(t, fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp, color = bc.ink); Text("Shared note \u00b7 everyone here can edit", fontSize = 12.sp, color = bc.inkSoft) }
                    }
                }
                if (m.reactions.isNotEmpty()) Row(Modifier.padding(top = 8.dp).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    m.reactions.forEach { rx ->
                        val on = me.isNotEmpty() && me in rx.users
                        Row(
                            Modifier.clip(RoundedCornerShape(999.dp)).background(if (on) bc.gold.copy(alpha = 0.18f) else fc.surf2)
                                .border(1.dp, if (on) bc.gold.copy(alpha = 0.5f) else Color.Transparent, RoundedCornerShape(999.dp))
                                .combinedClickable(onLongClickLabel = "See who reacted", onClick = { actions.react(rx.emoji) }, onLongClick = { actions.who(rx.emoji) }).padding(horizontal = 8.dp, vertical = 3.dp)
                                .semantics { contentDescription = "${rx.emoji} ${rx.count} " + (if (rx.count == 1) "reaction" else "reactions") + (if (on) ", including yours" else "") + ". Long-press to see who reacted" }
                                .testTag("rx-${m.n}-${rx.emoji}"),
                        ) { Text(rx.emoji, fontSize = 13.sp); Spacer(Modifier.width(4.dp)); Text(rx.count.toString(), fontSize = 12.5.sp, color = bc.inkSoft) }
                    }
                    Box(
                        Modifier.clip(RoundedCornerShape(999.dp)).background(fc.surf2).clickable(role = Role.Button, onClick = actions.addReaction).padding(horizontal = 8.dp, vertical = 3.dp).semantics { contentDescription = "Add Reaction" },
                    ) { Icon(FsIcons.PlusE, null, tint = bc.inkSoft, modifier = Modifier.size(16.dp)) }
                }
            }
        }
    }
}

/** The web's richText: @names that really are mentions (and @everyone / @here) drawn as mention chips. */
internal fun androidx.compose.ui.text.AnnotatedString.Builder.richText(m: FsMessage, me: String, gold: Color, goldBg: Color) {
    val ms = m.raw["mentions"].obj()
    val set = ms?.get("users").strings().map { it.lowercase() }
    val re = Regex("(^|[^A-Za-z0-9_@])@([A-Za-z0-9_-]{3,24})(?![A-Za-z0-9_-])")
    var pos = 0
    for (x in re.findAll(m.text)) {
        val name = x.groupValues[2]; val l = name.lowercase()
        val hit = when (l) { "everyone" -> ms?.b("everyone") == true; "here" -> ms?.b("here") == true; else -> l in set }
        if (!hit) continue
        val at = x.range.first + x.groupValues[1].length
        append(m.text.substring(pos, at))
        val strong = l == me.lowercase() || l == "everyone" || l == "here"
        withStyle(SpanStyle(color = gold, background = if (strong) goldBg else Color.Transparent, fontWeight = FontWeight.SemiBold)) { append("@$name") }
        pos = x.range.last + 1
    }
    append(m.text.substring(pos))
}

@Composable
internal fun VerseBlock(v: FsVerse, fc: FsColors, onOpen: () -> Unit) {
    val bc = Bibley.colors
    Row(Modifier.padding(top = 8.dp, bottom = 2.dp).fillMaxWidth().height(IntrinsicSize.Min).clip(RoundedCornerShape(topEnd = 22.dp, bottomEnd = 22.dp)).background(fc.press)) {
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
internal fun cssColor(s: String): Color? = runCatching {
    val h = s.removePrefix("#")
    if (h.length != 6) null else Color(0xFF000000 or h.toLong(16))
}.getOrNull()
