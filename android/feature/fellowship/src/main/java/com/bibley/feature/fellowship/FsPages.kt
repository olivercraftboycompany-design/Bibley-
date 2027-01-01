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
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/*
 * Round 2 pages and section lists, ported from bibley-fellowship.js: listFriends, listNotes, listDiscover, listSettings,
 * viewNewChat, viewAddServer, viewNewCommunity, viewNewChannel, viewJoinInvite, viewInvite, viewSrvSettings, the members
 * panel, viewNote (live), viewNewNote, viewSettings and the account form. No android.* imports (Kotlin Multiplatform rule).
 */

// ---------------------------------------------------------------- section lists (in the list column beside the rail)

@Composable
internal fun FriendsList(c: FellowshipController, fc: FsColors, onRead: (Reading) -> Unit) {
    val s = c.social
    val bc = Bibley.colors
    Column(Modifier.fillMaxSize().testTag("friends")) {
        SideHeaderBar("Friends")
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 12.dp)) {
            Text("ADD FRIEND", fontSize = 11.sp, letterSpacing = 1.2.sp, color = bc.inkSoft, fontFamily = BibleyFonts.Fraunces, modifier = Modifier.padding(top = 4.dp, bottom = 5.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                LabeledField("", s.searchQ, { s.searchQ = it }, "Search by @username", Modifier.weight(1f), max = 40, lower = true, tag = "friend-search", onDone = s::searchUsers)
                Spacer(Modifier.width(8.dp))
                SquareIcon(FsIcons.Search, "Search", fc, onClick = s::searchUsers)
            }
            s.search?.let { list ->
                Column(Modifier.testTag("search-results")) {
                    if (list.isEmpty()) EmptyRow("No one matches that username.")
                    list.forEach { u ->
                        ListRow(u.name, "@" + u.username, lead = { Avatar(u.name, u.username, false, 38.dp, fc) }) {
                            when {
                                u.relation == "none" -> FsButton("Add", BtnKind.GOLD, small = true, enabled = "send:${u.username}" !in s.busy, tag = "add-${u.username}") { s.sendRequest(u.username) }
                                u.relation == "incoming" && u.requestId != null -> FsButton("Accept", BtnKind.GOLDLINE, small = true) { s.acceptRequest(u.requestId) }
                                u.relation == "blocked" -> FsButton("Unblock", small = true) { s.unblock(u.username) }
                                else -> Tag(mapOf("friend" to "Friends", "outgoing" to "Request sent", "incoming" to "Wants to be friends")[u.relation] ?: "")
                            }
                        }
                    }
                }
            }
            FlashRow(c.ui, "friends")
            val d = s.friends
            if (d == null) { LoadState(c, fc); return@Column }
            val inc = d.incoming; val out = d.outgoing
            Row(Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("online" to "Online", "all" to "All", "pending" to "Pending" + if (inc.isNotEmpty()) " (${inc.size})" else "", "blocked" to "Blocked").forEach { (k, t) ->
                    Chip(t, s.friendsFilter == k) { s.friendsFilter = k }
                }
            }
            val f = s.friendsFilter
            if (f == "pending" || (f == "all" && inc.isNotEmpty())) {
                val n = if (f == "pending") inc.size + out.size else inc.size
                SecHead("Pending \u2014 $n")
                if (n == 0) EmptyRow("No pending requests.")
                inc.forEach { r ->
                    ListRow(r.name, "@${r.username} \u00b7 wants to be friends", lead = { Avatar(r.name, r.username, false, 38.dp, fc) }) {
                        FsButton("Accept", BtnKind.GOLDLINE, small = true, tag = "accept-${r.id}") { s.acceptRequest(r.id) }
                        FsButton("Decline", small = true) { s.declineRequest(r.id) }
                    }
                }
                if (f == "pending") out.forEach { r ->
                    ListRow(r.name, "@${r.username} \u00b7 request sent", lead = { Avatar(r.name, r.username, false, 38.dp, fc) }) { FsButton("Cancel", small = true) { s.cancelRequest(r.id) } }
                }
            }
            if (f == "online" || f == "all") {
                val on = d.friends.filter { it.online }; val off = d.friends.filter { !it.online }
                SecHead("Online \u2014 ${on.size}")
                if (on.isEmpty()) EmptyRow(if (d.friends.isNotEmpty()) "No friends are online right now." else "No friends yet. Search by @username above to send your first friend request.")
                on.forEach { FriendRow(c, it, fc, onRead) }
                if (f == "all" && off.isNotEmpty()) { SecHead("Offline \u2014 ${off.size}"); off.forEach { FriendRow(c, it, fc, onRead) } }
            }
            if (f == "blocked") {
                SecHead("Blocked \u2014 ${d.blocked.size}")
                if (d.blocked.isEmpty()) EmptyRow("You have not blocked anyone.")
                d.blocked.forEach { u -> ListRow(u.name, "@" + u.username, lead = { Avatar(u.name, u.username, false, 38.dp, fc) }) { FsButton("Unblock", small = true) { s.unblock(u.username) } } }
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun FriendRow(c: FellowshipController, u: Friend, fc: FsColors, onRead: (Reading) -> Unit) {
    val s = c.social
    val open = s.friendMenu == u.username
    Column(Modifier.testTag("friend-${u.username}")) {
        ListRow(u.name, u.status ?: "@${u.username}", lead = { Avatar(u.name, u.username, false, 38.dp, fc, online = u.online) }) {
            RoundIcon(FsIcons.Bubble, "Message ${u.name}", fc) { c.messageFriend(u.username) }
            RoundIcon(FsIcons.Call, "Call ${u.name}", fc) { c.calls.start(u.username) }
            RoundIcon(FsIcons.More, "More for ${u.name}", fc, on = open) { s.friendMenu = if (open) null else u.username }
        }
        u.reading?.let { ReadingLine(u.name, it, c.clockNow(), onRead) }
        if (open) Row(Modifier.padding(start = 50.dp, bottom = 8.dp).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FsButton("Shared Note", small = true) { s.noteForFriend(u.username) }
            FsButton("Remove Friend", small = true) { s.removeFriend(u.username) }
            FsButton("Block", BtnKind.CRIMSON, small = true) { s.block(u.username) }
        }
    }
}

/** "Currently on John 3:16 · 5m ago" (the web's readLine), which opens the passage. */
@Composable
internal fun ReadingLine(name: String, r: Reading, now: Long, onRead: (Reading) -> Unit) {
    val bc = Bibley.colors
    val ref = r.ref ?: return
    val w = if (r.at > 0) ago(r.at, now, ::monthDay) else ""
    Row(
        Modifier.padding(start = 50.dp, bottom = 6.dp).clip(RoundedCornerShape(999.dp)).background(bc.gold.copy(alpha = 0.10f)).clickable(role = Role.Button) { onRead(r) }
            .padding(horizontal = 9.dp, vertical = 3.dp).semantics { contentDescription = "$name is on $ref" + (if (w.isNotEmpty()) ", " + w + (if (w == "now") "" else " ago") else "") + ". Open in the Bible" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(FsIcons.Book, null, tint = bc.gold, modifier = Modifier.size(13.dp)); Spacer(Modifier.width(5.dp))
        Text(ref, fontSize = 12.5.sp, color = bc.gold, fontFamily = BibleyFonts.Fraunces)
        if (w.isNotEmpty()) { Spacer(Modifier.width(6.dp)); Text(if (w == "now") "now" else "$w ago", fontSize = 11.5.sp, color = bc.inkSoft) }
    }
}

@Composable
internal fun NotesList(c: FellowshipController, fc: FsColors, now: () -> Long) {
    val s = c.social
    Column(Modifier.fillMaxSize().testTag("notes")) {
        SideHeaderBar("Shared Notes") { SquareIcon(FsIcons.Plus, "New Shared Note", fc, gold = true) { c.ui.flash("newnote", null); c.ui.push(Page.NewNote()) } }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 12.dp)) {
            FlashRow(c.ui, "notes")
            val ns = s.notes
            if (ns == null) { LoadState(c, fc); return@Column }
            if (ns.isEmpty()) EmptyRow("No shared notes yet. Start one with a friend to study together.")
            val meU = c.me?.username
            ns.forEach { n ->
                ListRow(n.title, if (n.direct) "With " + (n.collaborators.firstOrNull { it.username != meU }?.name ?: "") else "Group \u00b7 ${n.collaborators.size} people",
                    preview = n.preview?.takeIf { it.isNotBlank() } ?: "Empty note", lead = { IconDisc(FsIcons.Note) }, modifier = Modifier.testTag("note-${n.id}"), onClick = { s.openNote(n.id) }) {
                    Text(ago(n.updated, now(), ::monthDay), fontSize = 12.sp, color = fc.faint)
                }
            }
        }
    }
}

@Composable
internal fun DiscoverList(c: FellowshipController, fc: FsColors) {
    val s = c.social
    Column(Modifier.fillMaxSize().testTag("discover")) {
        SideHeaderBar("Discover")
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                LabeledField("", s.pubQ, { s.pubQ = it }, "Search public servers", Modifier.weight(1f), max = 60, tag = "pub-search", onDone = s::searchPublic)
                Spacer(Modifier.width(8.dp)); SquareIcon(FsIcons.Search, "Search", fc, onClick = s::searchPublic)
            }
            ListRow("Have an invite?", "Join a server with an invite link or code", lead = { IconDisc(FsIcons.Link) }, onClick = { c.ui.flash("joincode", null); c.ui.push(Page.AddServer) }) {
                Icon(FsIcons.Chev, null, tint = fc.faint, modifier = Modifier.size(14.dp))
            }
            FlashRow(c.ui, "discover")
            val ks = s.pub
            if (ks == null) { LoadState(c, fc); return@Column }
            SecHead(if (s.pubQ.isNotBlank()) "Results" else "Popular public servers")
            if (ks.isEmpty()) EmptyRow(if (s.pubQ.isNotBlank()) "No public server matches." else "No public servers yet. Start the first one for your church, class or reading plan.")
            ks.forEach { k ->
                ListRow(k.name, "%,d".format(k.members) + (if (k.members == 1) " member" else " members") + " \u00b7 ${k.channels}" + if (k.channels == 1) " channel" else " channels",
                    preview = k.about, lead = { ServerIcon(k.id, k.name, Modifier.size(42.dp).clip(RoundedCornerShape(14.dp))) }, modifier = Modifier.testTag("pub-${k.id}"), onClick = { s.previewServer(k.id) }) {
                    if (k.joined) Tag("Joined", gold = true)
                }
            }
            SecHead("Community")
            ListRow("Join the Bibley Discord", "Chat with the Bibley community, share ideas and get help", lead = { IconDisc(FsIcons.Bubble) }, onClick = { c.platform.openUrl(DISCORD_URL) }) {
                Icon(FsIcons.Ext, null, tint = fc.faint, modifier = Modifier.size(14.dp))
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

internal const val DISCORD_URL = "https://discord.gg/caHK2bFAA"

@Composable
internal fun SettingsList(c: FellowshipController, nav: Navigator, fc: FsColors) {
    val u = c.me
    Column(Modifier.fillMaxSize().testTag("settings")) {
        SideHeaderBar("Settings")
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 12.dp)) {
            if (u != null) ListRow(u.name, "@${u.username}", lead = { Avatar(u.name, u.username, true, 42.dp, fc, online = true) })
            SecHead("User Settings")
            listOf(Triple("account", "My Account", FsIcons.User), Triple("privacy", "Privacy & Safety", FsIcons.Shield), Triple("calls", "Voice & Calls", FsIcons.Call), Triple("app", "Bibley Account & Sync", FsIcons.Gear)).forEach { (k, t, ic) ->
                ListRow(t, lead = { IconDisc(ic, 38) }, modifier = Modifier.testTag("set-$k"), onClick = {
                    if (k == "app") nav.openWeb(WebFs.settings()) else { c.social.loadProfile(); c.ui.push(Page.SettingsPage(k)) }
                }) { Icon(FsIcons.Chev, null, tint = fc.faint, modifier = Modifier.size(14.dp)) }
            }
            Spacer(Modifier.height(10.dp))
            ListRow("Back to Bible", lead = { IconDisc(FsIcons.Book, 38) }, onClick = { nav.open(com.bibley.core.ui.nav.Routes.READER) })
        }
    }
}

@Composable
internal fun SideHeaderBar(title: String, actions: @Composable () -> Unit = {}) {
    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(start = 18.dp, end = 10.dp, top = 10.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 22.sp, color = Bibley.colors.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { actions() }
    }
}

@Composable
internal fun SquareIcon(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, fc: FsColors, gold: Boolean = false, onClick: () -> Unit) {
    val bc = Bibley.colors
    Box(
        Modifier.size(44.dp).clip(RoundedCornerShape(12.dp)).background(if (gold) bc.gold else fc.surf2).clickable(role = Role.Button, onClickLabel = label, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = if (gold) bc.onGold else bc.ink, modifier = Modifier.size(19.dp)) }
}

@Composable
internal fun RoundIcon(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, fc: FsColors, on: Boolean = false, onClick: () -> Unit) {
    val bc = Bibley.colors
    Box(
        Modifier.size(38.dp).clip(CircleShape).background(if (on) fc.press else fc.surf2).clickable(role = Role.Button, onClickLabel = label, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = if (on) bc.gold else bc.ink, modifier = Modifier.size(17.dp)) }
}

// ---------------------------------------------------------------- pages

@Composable
internal fun PageView(c: FellowshipController, p: Page, nav: Navigator, fc: FsColors, now: () -> Long, onRead: (Reading) -> Unit, onVerse: (FsVerse) -> Unit) {
    val bc = Bibley.colors
    val back = { c.ui.pop(); Unit }
    Column(Modifier.fillMaxSize().background(bc.background).testTag("page")) {
        when (p) {
            Page.NewChat -> NewChatPage(c, fc, back)
            Page.AddServer -> AddServerPage(c, back)
            Page.CreateServer -> CreateServerPage(c, back)
            is Page.JoinInvite -> JoinInvitePage(c, p.code, back)
            is Page.NewChannel -> NewChannelPage(c, p.serverId, back)
            is Page.Invite -> InvitePage(c, p.serverId, fc, back)
            is Page.ServerSettings -> ServerSettingsPage(c, p.serverId, fc, back)
            is Page.Members -> MembersPage(c, p.serverId, fc, back, onRead)
            is Page.Note -> NotePage(c, p.id, fc, now, back)
            is Page.NewNote -> NewNotePage(c, p, fc, back)
            is Page.SettingsPage -> MySettingsPage(c, p.page, nav, fc, back)
            Page.Call -> CallRoom(c, fc, now, onVerse)
        }
    }
}

@Composable
private fun NewChatPage(c: FellowshipController, fc: FsColors, back: () -> Unit) {
    LaunchedEffect(Unit) { if (c.social.friends == null) c.social.loadFriends() }
    PageHead("New Message", "Message one friend. For a group, make a server.", back)
    PageBody {
        SecHead("Direct Message")
        val d = c.social.friends
        when {
            d == null -> LoadState(c, fc)
            d.friends.isEmpty() -> EmptyRow("No friends yet. Use Add Friends first.")
            else -> d.friends.forEach { u ->
                ListRow(u.name, "@" + u.username, lead = { Avatar(u.name, u.username, false, 38.dp, fc, online = u.online) }, modifier = Modifier.testTag("newdm-${u.username}"), onClick = { c.messageFriend(u.username) }) {
                    Icon(FsIcons.Chev, null, tint = fc.faint, modifier = Modifier.size(14.dp))
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        FsButton("Make a Server for a Group", BtnKind.QUIET) { c.ui.replace(Page.AddServer) }
    }
}

@Composable
private fun AddServerPage(c: FellowshipController, back: () -> Unit) {
    var code by remember { mutableStateOf("") }
    PageHead("Add a Server", "Your servers are where you read and pray together", back)
    PageBody {
        BigOption(FsIcons.Plus, "Create My Own", "For your church, small group, class or family", "create-own") { c.ui.flash("newcom", null); c.ui.push(Page.CreateServer) }
        SecHead("Have an invite already?")
        LabeledField("Invite link or code", code, { code = it }, inviteUrl("hTKzmak2"), max = 300, lower = true, tag = "join-code", onDone = { c.social.joinCode(code) })
        FlashRow(c.ui, "joincode")
        FsButton("Join Server", BtnKind.GOLD, tag = "join-code-go") { c.social.joinCode(code) }
        Spacer(Modifier.height(14.dp))
        BigOption(FsIcons.Compass, "Explore Public Servers", "Find a community in the Bibley directory", "explore") { c.ui.closeAll(); c.selectSection(Section.Discover) }
    }
}

@Composable
private fun BigOption(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, sub: String, tag: String, onClick: () -> Unit) {
    val bc = Bibley.colors
    val fc = FsColors(bc)
    Row(
        Modifier.fillMaxWidth().padding(vertical = 6.dp).clip(RoundedCornerShape(14.dp)).background(fc.surf).border(1.dp, fc.hair, RoundedCornerShape(14.dp)).clickable(onClick = onClick).padding(14.dp).testTag(tag),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconDisc(icon); Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) { Text(title, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 15.5.sp, color = bc.ink); Text(sub, fontSize = 13.sp, color = bc.inkSoft) }
        Icon(FsIcons.Chev, null, tint = fc.faint, modifier = Modifier.size(14.dp))
    }
}

@Composable
private fun CreateServerPage(c: FellowshipController, back: () -> Unit) {
    var name by remember { mutableStateOf("") }
    var about by remember { mutableStateOf("") }
    var vis by remember { mutableStateOf("invite") }
    PageHead("Create a Server", "Give it a name and choose who can find it", back)
    PageBody {
        LabeledField("Server Name", name, { name = it }, "Through the Bible in a Year", max = 60, serif = true, tag = "srv-name")
        LabeledField("About (optional)", about, { about = it }, "What you read and when", max = 500)
        Text("WHO CAN JOIN", fontSize = 11.sp, letterSpacing = 1.2.sp, color = Bibley.colors.inkSoft, fontFamily = BibleyFonts.Fraunces, modifier = Modifier.padding(top = 8.dp, bottom = 4.dp))
        RadioRow("Invite only", "Hidden from Discover. People join with an invite link from a member.", vis == "invite", FsIcons.Lock) { vis = "invite" }
        RadioRow("Public", "Listed in Discover, so anyone on Bibley can find and join it.", vis == "public", FsIcons.Globe) { vis = "public" }
        FlashRow(c.ui, "newcom")
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FsButton("Create Server", BtnKind.GOLD, tag = "srv-create") { c.social.createServer(name, about, vis) }
            FsButton("Cancel", onClick = back)
        }
    }
}

@Composable
private fun NewChannelPage(c: FellowshipController, id: String, back: () -> Unit) {
    var name by remember { mutableStateOf("") }
    var topic by remember { mutableStateOf("") }
    PageHead("Create Channel", null, back)
    PageBody {
        LabeledField("Channel Name", name, { name = it.lowercase().replace(' ', '-') }, "prayer-requests", max = 40, lower = true, tag = "chan-name")
        LabeledField("Topic (optional)", topic, { topic = it }, "What this channel is for", max = 120)
        FlashRow(c.ui, "newchan")
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FsButton("Create Channel", BtnKind.GOLD, tag = "chan-create") { c.social.addChannel(id, name, topic) }
            FsButton("Cancel", onClick = back)
        }
    }
}

@Composable
private fun JoinInvitePage(c: FellowshipController, code: String, back: () -> Unit) {
    val s = c.social
    val bc = Bibley.colors
    LaunchedEffect(code) { if (s.invitePreview == null && s.invitePreviewErr == null) s.loadInvitePreview(code) }
    PageHead("Join a Server", null, back)
    PageBody {
        val j = s.invitePreview
        val e = s.invitePreviewErr
        when {
            e != null -> { Text(e, color = bc.danger, fontSize = 14.sp); Spacer(Modifier.height(10.dp)); FsButton("Try Another Invite") { c.ui.replace(Page.AddServer) } }
            j == null -> Text("Loading\u2026", color = bc.inkSoft)
            else -> {
                val k = j["community"].obj() ?: JsonObject(emptyMap())
                val kid = k.s("id").orEmpty(); val nm = k.s("name") ?: "Server"; val members = (k.l("members") ?: 0).toInt()
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    ServerIcon(kid, nm, Modifier.size(72.dp).clip(RoundedCornerShape(22.dp)))
                    Spacer(Modifier.height(10.dp))
                    Text("YOU HAVE BEEN INVITED TO JOIN", fontSize = 11.sp, letterSpacing = 1.2.sp, color = bc.inkSoft, fontFamily = BibleyFonts.Fraunces)
                    Text(nm, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 24.sp, color = bc.ink, textAlign = TextAlign.Center)
                    k.s("about")?.takeIf { it.isNotBlank() }?.let { Text(it, color = bc.inkSoft, fontSize = 14.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp)) }
                    Text((if (k.s("visibility") == "invite") "Invite only" else "Public") + " \u00b7 " + "%,d".format(members) + if (members == 1) " member" else " members", color = bc.inkSoft, fontSize = 12.5.sp, modifier = Modifier.padding(top = 6.dp, bottom = 12.dp))
                    FlashRow(c.ui, "joininvite")
                    if (k.b("joined")) FsButton("Open Server", BtnKind.GOLD, modifier = Modifier.fillMaxWidth()) { c.openServer(kid) }
                    else FsButton("Accept Invite", BtnKind.GOLD, modifier = Modifier.fillMaxWidth(), tag = "accept-invite") { s.acceptInvite(j["invite"].obj()?.s("code") ?: code) }
                }
            }
        }
    }
}

@Composable
private fun InvitePage(c: FellowshipController, id: String, fc: FsColors, back: () -> Unit) {
    val s = c.social
    val bc = Bibley.colors
    val k = s.community(id)
    val name = k?.name ?: "my server"
    PageHead("Invite People", k?.name, back)
    PageBody {
        FlashRow(c.ui, "invite")
        Text("SEND A SERVER INVITE LINK", fontSize = 11.sp, letterSpacing = 1.2.sp, color = bc.inkSoft, fontFamily = BibleyFonts.Fraunces, modifier = Modifier.padding(bottom = 5.dp))
        val inv = s.invite
        if (s.inviteErr != null) Text(s.inviteErr!!, color = bc.danger, fontSize = 14.sp)
        else Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f).heightIn(min = 46.dp).clip(RoundedCornerShape(12.dp)).background(fc.surf2).border(1.dp, fc.hair, RoundedCornerShape(12.dp)).padding(12.dp), contentAlignment = Alignment.CenterStart) {
                Text(inv?.let { inviteUrl(it.code) } ?: "Making your link...", fontSize = 14.sp, color = if (inv != null) bc.ink else fc.faint, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.testTag("invite-link"))
            }
            Spacer(Modifier.width(8.dp))
            FsButton("Copy", BtnKind.GOLD, enabled = inv != null, tag = "invite-copy") { s.copyInvite() }
        }
        inv?.let { i ->
            Text((i.expires?.let { "Expires " + stamp(it, now = c.clockNow()) } ?: "Never expires") + if (i.maxUses > 0) " \u00b7 ${i.maxUses}" + (if (i.maxUses == 1) " use" else " uses") else "", fontSize = 12.5.sp, color = bc.inkSoft, modifier = Modifier.padding(top = 5.dp))
        }
        Row(Modifier.padding(vertical = 10.dp).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FsButton("Share", small = true, enabled = inv != null) { s.shareInvite(name) }
            FsButton("New Link", small = true) { s.newInvite(id, 0, 0) }
            FsButton("24-Hour Link", small = true) { s.newInvite(id, 24, 0) }
            FsButton("One-Use Link", small = true) { s.newInvite(id, 0, 1) }
        }
        SecHead("Invite Friends")
        val fr = s.friends?.friends
        when {
            fr == null -> LoadState(c, fc)
            fr.isEmpty() -> EmptyRow("No friends yet. Copy the link and send it anywhere.")
            else -> fr.forEach { u ->
                ListRow(u.name, "@" + u.username, lead = { Avatar(u.name, u.username, false, 38.dp, fc, online = u.online) }) {
                    if (u.username in s.invSent) Tag("Sent") else FsButton("Invite", BtnKind.GOLDLINE, small = true, enabled = inv != null, tag = "invite-${u.username}") { s.inviteFriend(u.username, name) }
                }
            }
        }
        if (k?.isOwner == true) FsButton("Manage Invites in Server Settings", BtnKind.QUIET, modifier = Modifier.padding(top = 12.dp)) { c.ui.replace(Page.ServerSettings(id)); s.loadSettings(id) }
    }
}

@Composable
private fun ServerSettingsPage(c: FellowshipController, id: String, fc: FsColors, back: () -> Unit) {
    val s = c.social
    val bc = Bibley.colors
    val k = s.community(id)
    val me = k?.me ?: SrvMe.of(null, false)
    PageHead("Server Settings", (k?.name ?: "") + (me.label ?: if (me.role == "owner") "Owner" else "").let { if (it.isNotEmpty()) " \u00b7 $it" else "" }, back)
    PageBody(Modifier.testTag("srv-settings")) {
        if (k == null) { Text("Loading\u2026", color = bc.inkSoft); return@PageBody }
        FlashRow(c.ui, "srvset")
        val anything = me.boss || me.can("roles") || me.can("ban") || me.can("chans")
        if (!anything) { FsButton("Leave Server", BtnKind.CRIMSON) { s.leaveServer(id) }; return@PageBody }
        if (me.boss) {
            var name by remember(k.id, k.name) { mutableStateOf(k.name) }
            var about by remember(k.id, k.about) { mutableStateOf(k.about.orEmpty()) }
            var vis by remember(k.id, k.inviteOnly) { mutableStateOf(if (k.inviteOnly) "invite" else "public") }
            val dirty = name != k.name || about != k.about.orEmpty() || vis != (if (k.inviteOnly) "invite" else "public")
            FormSection("Overview") {
                LabeledField("Server Name", name, { name = it }, max = 60, serif = true, tag = "set-name")
                LabeledField("About", about, { about = it }, max = 500)
            }
            FormSection("Who Can Join") {
                RadioRow("Invite only", "Hidden from Discover. People need an invite link.", vis == "invite", FsIcons.Lock) { vis = "invite" }
                RadioRow("Public", "Listed in Discover for everyone on Bibley.", vis == "public", FsIcons.Globe) { vis = "public" }
            }
            FsButton("Save Changes", BtnKind.GOLD, enabled = dirty, tag = "set-save") { s.saveServer(id, name, about, vis) }
        }
        val R = s.srvRoles
        if (me.can("roles") && R != null) RolesSection(c, id, R, fc)
        if (me.can("ban")) FormSection("Bans") {
            val bans = s.srvBans
            if (bans.isNullOrEmpty()) Text("No one is banned.", color = bc.inkSoft, fontSize = 13.sp)
            bans?.forEach { b ->
                ListRow(b.name, "@${b.username}" + (b.by?.let { " \u00b7 by @$it" } ?: "") + " \u00b7 " + ago(b.at, c.clockNow(), ::monthDay) + (b.reason?.let { " \u00b7 $it" } ?: ""), lead = { Avatar(b.name, b.username, false, 34.dp, fc) }) {
                    FsButton("Unban", BtnKind.QUIET, small = true) { s.unban(id, b.username) }
                }
            }
        }
        if (me.can("chans")) FormSection("Channels") {
            k.channels.forEach { ch -> Column(Modifier.padding(vertical = 4.dp)) { Text("# " + ch.name, fontFamily = BibleyFonts.Fraunces, fontSize = 14.5.sp, color = bc.ink); ch.topic?.takeIf { it.isNotBlank() }?.let { Text(it, fontSize = 12.5.sp, color = bc.inkSoft) } } }
            FsButton("Create Channel", small = true, modifier = Modifier.padding(top = 6.dp)) { c.ui.flash("newchan", null); c.ui.push(Page.NewChannel(id)) }
        }
        if (me.boss) FormSection("Invites") {
            val invs = s.srvInvites
            if (invs.isNullOrEmpty()) Text("No invite links yet.", color = bc.inkSoft, fontSize = 13.sp)
            invs?.forEach { i ->
                ListRow(i.code, "by @${i.by} \u00b7 ${i.uses}" + (if (i.maxUses > 0) "/${i.maxUses}" else "") + " uses" + (i.expires?.let { " \u00b7 " + if (it < c.clockNow()) "expired" else "expires " + stamp(it, c.clockNow()) } ?: ""), lead = { IconDisc(FsIcons.Link, 34) }) {
                    FsButton("Revoke", BtnKind.QUIET, small = true, tag = "revoke-${i.code}") { s.revokeInvite(id, i.code) }
                }
            }
        }
        if (me.role == "owner") FormSection("Delete Server") {
            Text("Deletes every channel and post. This cannot be undone.", color = bc.inkSoft, fontSize = 13.sp)
            FsButton("Delete Server", BtnKind.CRIMSON, modifier = Modifier.padding(top = 8.dp), tag = "srv-delete") { s.deleteServer(id) }
        } else FsButton("Leave Server", BtnKind.CRIMSON, modifier = Modifier.padding(top = 14.dp), tag = "srv-leave") { s.leaveServer(id) }
        Spacer(Modifier.height(20.dp))
    }
}

@Composable
internal fun FormSection(title: String, content: @Composable () -> Unit) {
    val bc = Bibley.colors
    val fc = FsColors(bc)
    Column(Modifier.fillMaxWidth().padding(vertical = 8.dp).clip(RoundedCornerShape(14.dp)).background(fc.surf).border(1.dp, fc.hair, RoundedCornerShape(14.dp)).padding(14.dp)) {
        Text(title, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = bc.ink, modifier = Modifier.padding(bottom = 6.dp))
        content()
    }
}

@Composable
private fun RolesSection(c: FellowshipController, id: String, R: Roles, fc: FsColors) {
    val bc = Bibley.colors
    val s = c.social
    val myRank = R.me.rank
    fun desc(p: List<String>) = if (p.isEmpty()) "No extra permissions" else p.joinToString(", ") { permLabel(it) }
    FormSection("Roles") {
        Text("Higher roles manage the people below them. Nobody can act on someone with an equal or higher role.", color = bc.inkSoft, fontSize = 12.5.sp, lineHeight = 17.sp)
        R.builtin.filter { it.key != "member" }.forEach { b ->
            RoleRow(b.label, b.color, "Built-in \u00b7 " + if (b.key == "owner") "Everything; can't be kicked or banned" else desc(b.perms))
        }
        R.roles.forEachIndexed { i, r ->
            val can = myRank > r.rank
            RoleRow(r.name, r.color, "${r.members}" + (if (r.members == 1) " member" else " members") + " \u00b7 " + desc(r.perms)) {
                if (can) {
                    if (i > 0 && myRank > R.roles[i - 1].rank) RoundIcon(FsIcons.Up, "Move ${r.name} up", fc) { s.moveRole(id, r.id, true) }
                    if (i < R.roles.size - 1) RoundIcon(FsIcons.Down, "Move ${r.name} down", fc) { s.moveRole(id, r.id, false) }
                    FsButton("Edit", small = true) { c.ui.flash("role", null); c.ui.sheet = Sheet.RoleEditor(id, r.id) }
                }
            }
        }
        RoleRow("Members", null, "Everyone \u00b7 " + desc(R.memberPerms))
        FsButton("Create Role", BtnKind.GOLDLINE, small = true, modifier = Modifier.padding(vertical = 8.dp), tag = "role-new") { c.ui.flash("role", null); c.ui.sheet = Sheet.RoleEditor(id, null) }
        Text("WHAT EVERY MEMBER CAN DO", fontSize = 11.sp, letterSpacing = 1.2.sp, color = bc.inkSoft, fontFamily = BibleyFonts.Fraunces, modifier = Modifier.padding(top = 6.dp))
        SwitchRow("Mention everyone", "Members can use @everyone and @here.", "everyone" in R.memberPerms) { s.setMemberPerm(id, "everyone", it) }
        SwitchRow("Create invites", "Members can make invite links.", "invites" in R.memberPerms) { s.setMemberPerm(id, "invites", it) }
    }
}

@Composable
private fun RoleRow(name: String, color: String?, sub: String, actions: @Composable () -> Unit = {}) {
    val bc = Bibley.colors
    val col = roleColor(color)
    Row(Modifier.fillMaxWidth().padding(vertical = 7.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(col ?: bc.inkSoft.copy(alpha = 0.5f)))
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) { Text(name, fontFamily = BibleyFonts.Fraunces, fontSize = 14.5.sp, color = col ?: bc.ink); Text(sub, fontSize = 12.sp, color = bc.inkSoft, lineHeight = 16.sp) }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) { actions() }
    }
}

@Composable
private fun MembersPage(c: FellowshipController, id: String, fc: FsColors, back: () -> Unit, onRead: (Reading) -> Unit) {
    val s = c.social
    val bc = Bibley.colors
    val ms = s.members?.takeIf { it.first == id }?.second
    PageHead("Members" + (ms?.let { " \u2014 ${it.members.size}" } ?: ""), s.community(id)?.name, back)
    PageBody(Modifier.testTag("members")) {
        if (s.members?.first == id && ms == null) { Text("Couldn't load the members.", color = bc.inkSoft, fontSize = 13.sp); return@PageBody }
        if (ms == null) { LoadState(c, fc); return@PageBody }
        val meU = c.me?.username
        ms.groups().forEach { g ->
            Text(g.label.uppercase() + " \u2014 " + g.list.size, fontFamily = BibleyFonts.Fraunces, fontSize = 11.sp, letterSpacing = 1.3.sp, color = roleColor(g.color) ?: bc.inkSoft, modifier = Modifier.padding(top = 12.dp, bottom = 4.dp))
            g.list.forEach { m ->
                ListRow(m.name + if (m.username == meU) " (you)" else "", "@" + m.username, lead = { Avatar(m.name, m.username, false, 36.dp, fc, online = m.online) }, titleColor = roleColor(m.color),
                    modifier = Modifier.testTag("member-${m.username}").semantics { contentDescription = m.name + ", " + m.role + (m.top?.let { ", " + it.name } ?: "") + ". Open options" },
                    onClick = { c.ui.sheet = Sheet.MemberSheet(id, m.username) })
                m.reading?.let { ReadingLine(m.name, it, c.clockNow(), onRead) }
            }
        }
    }
}

@Composable
private fun NotePage(c: FellowshipController, id: String, fc: FsColors, now: () -> Long, back: () -> Unit) {
    val s = c.social
    val bc = Bibley.colors
    val n = s.note?.takeIf { it.id == id }
    val meU = c.me?.username
    val close = { s.closeNote(); back() }
    val other = n?.collaborators?.firstOrNull { it.username != meU }
    PageHead("Shared Note", n?.let { if (it.direct) "1-on-1 with " + (other?.name ?: "") else "Group \u00b7 ${it.collaborators.size} collaborators" }, close) {
        n?.chatId?.let { cid -> RoundIcon(FsIcons.Bubble, "Open Chat", fc) { s.closeNote(); c.ui.closeAll(); c.openChat(cid) } }
        RoundIcon(FsIcons.Users, "Collaborators", fc, on = s.noteInfo) { s.noteInfo = !s.noteInfo }
    }
    if (s.noteErr != null) { PageBody { Text(s.noteErr!!, color = bc.danger) }; return }
    if (n == null) { PageBody { Text("Loading\u2026", color = bc.inkSoft) }; return }
    if (s.noteInfo) { NoteInfo(c, n, fc); return }
    Column(Modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 10.dp).testTag("note-editor")) {
        BasicTextField(s.noteTitle, { s.editNote(title = it) }, Modifier.fillMaxWidth().testTag("note-title"), singleLine = true,
            textStyle = TextStyle(fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 22.sp, color = bc.ink), cursorBrush = SolidColor(bc.gold))
        Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Last edited by " + (n.updatedBy ?: "") + " \u00b7 " + stamp(n.updated, now()), fontSize = 12.sp, color = bc.inkSoft, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(s.noteStatus, fontSize = 12.sp, color = bc.gold, modifier = Modifier.testTag("note-status"))
        }
        if (s.notePeers.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()).padding(bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            s.notePeers.forEach { p ->
                val col = Color.hsl(hue(p.username).toFloat(), 0.45f, if (bc.isDark) 0.62f else 0.42f)
                Row(Modifier.clip(RoundedCornerShape(999.dp)).background(col.copy(alpha = 0.14f)).padding(horizontal = 8.dp, vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(16.dp).clip(CircleShape).background(col), contentAlignment = Alignment.Center) { Text(p.name.take(1).uppercase(), color = Color.White, fontSize = 10.sp) }
                    Spacer(Modifier.width(5.dp)); Text(p.name + if (p.typing) " is typing\u2026" else " is here", fontSize = 12.sp, color = col)
                }
            }
        }
        HorizontalDivider(color = fc.hair)
        Box(Modifier.weight(1f).fillMaxWidth()) {
            BasicTextField(s.noteBody, { s.editNote(body = it) }, Modifier.fillMaxSize().padding(top = 10.dp).testTag("note-body"),
                textStyle = TextStyle(fontFamily = BibleyFonts.SourceSerif, fontSize = 16.sp, lineHeight = 25.sp, color = bc.ink), cursorBrush = SolidColor(bc.gold),
                decorationBox = { inner -> Box { if (s.noteBody.text.isEmpty()) Text("Write together. Everyone here can edit, live.", color = fc.faint, fontSize = 16.sp, fontStyle = FontStyle.Italic); inner() } })
        }
    }
}

@Composable
private fun NoteInfo(c: FellowshipController, n: SharedNote, fc: FsColors) {
    val s = c.social
    val meU = c.me?.username
    LaunchedEffect(Unit) { if (s.friends == null) s.loadFriends() }
    PageBody {
        SecHead("Collaborators")
        n.collaborators.forEach { m ->
            ListRow(m.name, "@" + m.username, lead = { Avatar(m.name, m.username, m.username == meU, 34.dp, fc) }) {
                if (m.username == meU) Tag("You") else if (n.isOwner) FsButton("Remove", BtnKind.QUIET, small = true) { s.removeCollaborator(m.username) }
            }
        }
        SecHead("Add Collaborator")
        val can = s.friends?.friends.orEmpty().filter { f -> n.collaborators.none { it.username == f.username } }
        if (can.isEmpty()) EmptyRow("Every friend is already a collaborator.")
        can.forEach { f -> ListRow(f.name, "@" + f.username, lead = { Avatar(f.name, f.username, false, 34.dp, fc) }) { FsButton("Add", small = true) { s.addCollaborator(f.username) } } }
        Spacer(Modifier.height(14.dp))
        FsButton(if (n.isOwner) "Delete Note" else "Leave Note", BtnKind.CRIMSON, modifier = Modifier.fillMaxWidth()) { s.deleteNote() }
        FsButton("Close", BtnKind.QUIET, modifier = Modifier.padding(top = 6.dp)) { s.noteInfo = false }
    }
}

@Composable
private fun NewNotePage(c: FellowshipController, p: Page.NewNote, fc: FsColors, back: () -> Unit) {
    val s = c.social
    var title by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf(p.with.toSet()) }
    LaunchedEffect(Unit) { if (s.friends == null) s.loadFriends() }
    PageHead("New Shared Note", "One friend makes a 1-on-1 note; more makes a group note", back)
    PageBody {
        LabeledField("Note Title", title, { title = it }, "Romans 8 study notes", max = 140, serif = true, tag = "newnote-title")
        Text("SHARE WITH", fontSize = 11.sp, letterSpacing = 1.2.sp, color = Bibley.colors.inkSoft, fontFamily = BibleyFonts.Fraunces, modifier = Modifier.padding(top = 8.dp))
        val fr = s.friends?.friends
        when {
            fr == null -> LoadState(c, fc)
            fr.isEmpty() -> EmptyRow("No friends yet. Add friends first.")
            else -> fr.forEach { u -> SwitchRow(u.name, "@" + u.username, u.username in picked, tag = "pick-${u.username}") { on -> picked = if (on) picked + u.username else picked - u.username } }
        }
        FlashRow(c.ui, "newnote")
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FsButton("Create Note", BtnKind.GOLD, tag = "newnote-create") { s.createNote(title, picked.toList(), p.chatId) }
            FsButton("Cancel", onClick = back)
        }
    }
}

@Composable
private fun MySettingsPage(c: FellowshipController, page: String, nav: Navigator, fc: FsColors, back: () -> Unit) {
    val s = c.social
    val bc = Bibley.colors
    val title = mapOf("account" to "My Account", "privacy" to "Privacy & Safety", "calls" to "Voice & Calls")[page] ?: "Settings"
    LaunchedEffect(page) { s.loadPrefs() }
    PageHead(title, null, back)
    PageBody(Modifier.testTag("settings-$page")) {
        when (page) {
            "calls" -> {
                FormSection("Incoming Calls") {
                    SwitchRow("Ringtone", "Play a soft ring when a friend calls you, on any screen in Bibley.", s.pref("ring")) { s.setPref("ring", it) }
                    SwitchRow("Incoming call pop-up", "Show the caller over Fellowship with Answer and Decline.", s.pref("popup")) { s.setPref("popup", it) }
                    SwitchRow("Mute when I join", null, s.pref("muteJoin")) { s.setPref("muteJoin", it) }
                }
                FormSection("Your Voice") {
                    SwitchRow("Clean my voice", "Removes background noise from your microphone before friends hear it.", s.voiceClean, tag = "pref-clean") { s.switchVoiceClean(it) }
                    SwitchRow("Echo cancellation", null, s.pref("echo")) { s.setPref("echo", it) }
                    SwitchRow("Auto gain", null, s.pref("agc")) { s.setPref("agc", it) }
                }
            }
            "privacy" -> {
                val p = s.profile
                if (p == null) { Text("Loading\u2026", color = bc.inkSoft); return@PageBody }
                val b = { k: String, def: Boolean -> (p[k] as? JsonPrimitive)?.content?.let { it == "true" } ?: def }
                FormSection("Presence") {
                    SwitchRow("Show Online Status", "Friends see a green dot on your picture while you use Bibley.", b("showOnline", false)) { s.saveProfile(buildJsonObject { put("showOnline", it) }, "privacy", null) }
                }
                FormSection("Who Can Reach You") {
                    SwitchRow("Direct Messages from Server Members", "People in servers you joined can start a chat with you.", b("allowCommunityDM", false)) { s.saveProfile(buildJsonObject { put("allowCommunityDM", it) }, "privacy", null) }
                    SwitchRow("Voice Calls from Friends Only", "People who are not your friends cannot ring you.", b("callsFriendsOnly", false)) { s.saveProfile(buildJsonObject { put("callsFriendsOnly", it) }, "privacy", null) }
                }
                FormSection("Reading") {
                    SwitchRow("Share what I'm reading", "Friends and people in your servers see the verse you're on under your name, and can tap it to open it. Off clears it.", b("shareReading", true)) {
                        s.saveProfile(buildJsonObject { put("shareReading", it) }, "privacy", null)
                    }
                }
                FlashRow(c.ui, "privacy")
                Text("Changes save as you switch them.", fontSize = 12.5.sp, color = bc.inkSoft)
            }
            else -> {
                val p = s.profile
                if (p == null) { Text("Loading\u2026", color = bc.inkSoft); return@PageBody }
                var name by remember(p) { mutableStateOf(p.s("name").orEmpty()) }
                var status by remember(p) { mutableStateOf(p.s("status").orEmpty()) }
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 8.dp)) {
                    Avatar(p.s("name").orEmpty(), p.s("username"), true, 56.dp, fc, online = p.b("showOnline"))
                    Spacer(Modifier.width(12.dp))
                    Column { Text(p.s("name").orEmpty(), fontFamily = BibleyFonts.Fraunces, fontSize = 18.sp, color = bc.ink); Text("@" + p.s("username").orEmpty(), color = bc.inkSoft, fontSize = 13.sp) }
                }
                FsButton("Change Picture", BtnKind.GOLDLINE, small = true, modifier = Modifier.padding(bottom = 6.dp)) { nav.openWeb(WebFs.myAccount()) }
                FormSection("Profile") {
                    LabeledField("Display Name", name, { name = it }, max = 40, serif = true, tag = "profile-name")
                    Text("@USERNAME", fontSize = 11.sp, letterSpacing = 1.2.sp, color = bc.inkSoft, fontFamily = BibleyFonts.Fraunces, modifier = Modifier.padding(top = 6.dp))
                    Text("@" + p.s("username").orEmpty(), fontFamily = BibleyFonts.SourceSerif, fontSize = 15.sp, color = bc.ink)
                    Text("Friends find you by this name.", fontSize = 12.sp, color = bc.inkSoft)
                    LabeledField("Study Status", status, { status = it }, "Reading through Isaiah", max = 80, tag = "profile-status")
                }
                FsButton("Save Changes", BtnKind.GOLD, tag = "profile-save") { s.saveProfile(buildJsonObject { put("name", name.trim()); put("status", status.trim()) }, "profile", "Changes saved.") }
                FlashRow(c.ui, "profile")
                if (!p.b("hasPassword")) Text("Your account has no password yet. Set one in Bibley Account & Sync to sign in on another device.", fontSize = 12.5.sp, color = bc.inkSoft, modifier = Modifier.padding(top = 8.dp))
                FsButton("Bibley Account & Sync", BtnKind.QUIET, modifier = Modifier.padding(top = 8.dp)) { nav.openWeb(WebFs.settings()) }
            }
        }
    }
}

// ---------------------------------------------------------------- account setup (the web's accountFormHTML / claim)

@Composable
internal fun AccountForm(c: FellowshipController, nav: Navigator, fc: FsColors) {
    val bc = Bibley.colors
    var name by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp).testTag("account-form"), horizontalAlignment = Alignment.CenterHorizontally) {
        Spacer(Modifier.height(24.dp))
        Text("BIBLEY", color = bc.gold, fontSize = 11.sp, letterSpacing = 2.sp, fontFamily = BibleyFonts.Fraunces)
        Text("Fellowship", fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 30.sp, color = bc.ink)
        Box(Modifier.padding(vertical = 10.dp).width(48.dp).height(2.dp).background(bc.gold.copy(alpha = 0.6f)))
        Text("Read together. Pray together. Study together.", color = bc.inkSoft, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif, fontStyle = FontStyle.Italic, textAlign = TextAlign.Center)
        Spacer(Modifier.height(16.dp))
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(fc.surf).border(1.dp, fc.hair, RoundedCornerShape(14.dp)).padding(16.dp)) {
            LabeledField("Display Name", name, { name = it }, "Your name", max = 40, serif = true, tag = "claim-name")
            LabeledField("@username", username, { username = it.trim() }, "3 to 24 letters, numbers, _ or -", max = 25, lower = true, tag = "claim-username", onDone = { c.social.claim(name, username) })
            Spacer(Modifier.height(6.dp))
            FsButton(if (c.social.claiming) "Starting\u2026" else "Start Fellowship", BtnKind.GOLD, enabled = !c.social.claiming, modifier = Modifier.fillMaxWidth(), tag = "claim-go") { c.social.claim(name, username) }
            FlashRow(c.ui, "auth")
            Text("This becomes your Bibley account on this device, with no password needed. Add one later in Settings to use it on another device.", color = bc.inkSoft, fontSize = 12.5.sp, lineHeight = 17.sp, modifier = Modifier.padding(top = 8.dp))
            FsButton("I already have a Bibley account", BtnKind.QUIET, modifier = Modifier.fillMaxWidth().padding(top = 4.dp)) { nav.openWeb(WebFs.settings()) }
        }
    }
}
