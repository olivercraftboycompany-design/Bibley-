package com.bibley.feature.fellowship

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import kotlinx.coroutines.launch

/*
 * Bottom sheets, dialogs and the toast, drawn inside Fellowship in Bibley's style (the web's .fx-sheet, BibleyDialog and
 * toast): message actions, the emoji picker, who reacted, reporting, a member's options, the role editor and the server
 * menu. No platform dialogs (and no android.* imports).
 */

/** Scrim + sheet at the bottom; tapping the scrim or × closes it. */
@Composable
internal fun SheetFrame(title: String, onClose: () -> Unit, tag: String = "sheet", content: @Composable () -> Unit) {
    val bc = Bibley.colors
    Box(Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.42f)).clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClickLabel = "Close", onClick = onClose))
        Column(
            Modifier.align(Alignment.BottomCenter).fillMaxWidth().heightIn(max = 640.dp).clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).background(bc.surface)
                .border(1.dp, bc.border, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {}.testTag(tag),
        ) {
            Box(Modifier.align(Alignment.CenterHorizontally).padding(top = 8.dp).width(38.dp).height(4.dp).clip(RoundedCornerShape(2.dp)).background(bc.border))
            Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 8.dp, top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(title, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 18.sp, color = bc.ink, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClose).semantics { contentDescription = "Close" }, contentAlignment = Alignment.Center) {
                    Icon(FsIcons.X, null, tint = bc.inkSoft, modifier = Modifier.size(18.dp))
                }
            }
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 20.dp)) { content() }
        }
    }
}

/** One action row in a sheet (the web's xrow). */
@Composable
internal fun XRow(icon: ImageVector, label: String, danger: Boolean = false, tag: String? = null, onClick: () -> Unit) {
    val bc = Bibley.colors
    Row(
        Modifier.fillMaxWidth().heightIn(min = 50.dp).clip(RoundedCornerShape(22.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 10.dp).let { if (tag != null) it.testTag(tag) else it },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, null, tint = if (danger) bc.danger else bc.gold, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(14.dp))
        Text(label, fontSize = 15.5.sp, color = if (danger) bc.danger else bc.ink, fontFamily = BibleyFonts.SourceSerif)
    }
}

@Composable
internal fun SheetHost(c: FellowshipController, fc: FsColors, onVerse: (FsVerse) -> Unit) {
    val sh = c.ui.sheet ?: return
    val close = { c.ui.sheet = null }
    when (sh) {
        is Sheet.Message -> MessageSheet(c, sh, close)
        is Sheet.Who -> WhoSheet(c, sh, fc, close)
        is Sheet.Report -> ReportSheet(c, sh, close)
        is Sheet.MemberSheet -> MemberSheet(c, sh, fc, close)
        is Sheet.RoleEditor -> RoleEditorSheet(c, sh, close)
        is Sheet.ServerMenu -> ServerMenuSheet(c, sh.serverId, close)
        Sheet.CallMore -> CallMoreSheet(c, close, onVerse)
    }
}

@Composable
private fun QuickBar(onReact: (String) -> Unit, onMore: (() -> Unit)?) {
    val bc = Bibley.colors
    val fc = FsColors(bc)
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        QUICK.forEach { e ->
            Box(Modifier.size(46.dp).clip(CircleShape).background(fc.surf2).clickable(role = Role.Button, onClick = { onReact(e) }).semantics { contentDescription = "React with $e" }.testTag("quick-$e"),
                contentAlignment = Alignment.Center) { Text(e, fontSize = 22.sp) }
        }
        if (onMore != null) Box(Modifier.size(46.dp).clip(CircleShape).background(fc.surf2).clickable(role = Role.Button, onClick = onMore).semantics { contentDescription = "More reactions" }, contentAlignment = Alignment.Center) {
            Icon(FsIcons.PlusE, null, tint = bc.gold, modifier = Modifier.size(22.dp))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MessageSheet(c: FellowshipController, sh: Sheet.Message, close: () -> Unit) {
    val m = c.findMsg(sh.id) ?: run { LaunchedEffect(Unit) { close() }; return }
    var picker by remember(sh.id) { mutableStateOf(sh.picker) }
    val mine = m.sender.username == c.me?.username
    SheetFrame(if (picker) "Add Reaction" else "Message", close, tag = if (picker) "picker" else "msg-sheet") {
        if (picker) {
            QuickBar({ close(); c.toggleReaction(m.id, it) }, null)
            EMOJI.forEach { (t, list) ->
                SecHead(t)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    list.forEach { e ->
                        Box(Modifier.size(44.dp).clip(RoundedCornerShape(20.dp)).clickable(role = Role.Button) { close(); c.toggleReaction(m.id, e) }.semantics { contentDescription = "React with $e" }, contentAlignment = Alignment.Center) {
                            Text(e, fontSize = 22.sp)
                        }
                    }
                }
            }
        } else {
            QuickBar({ close(); c.toggleReaction(m.id, it) }) { picker = true }
            XRow(FsIcons.Reply, "Reply", tag = "x-reply") { close(); c.startReply(m.id) }
            if (mine && !m.hasAtt) XRow(FsIcons.Edit, "Edit Message", tag = "x-edit") { close(); c.startEdit(m.id) }
            if (m.text.isNotEmpty()) XRow(FsIcons.Copy, "Copy Text", tag = "x-copy") { close(); c.ui.toast(if (c.platform.copy(m.text)) "Copied" else "Couldn't copy that") }
            if (!mine) XRow(FsIcons.At, "Mention @${m.sender.username}", tag = "x-mention") { close(); c.insertMention(m.sender.username) }
            if (!mine) XRow(FsIcons.Flag, "Report Message", tag = "x-report") { c.ui.sheet = Sheet.Report(m.id, m.sender.username, null) }
            if (mine || c.canModDelete(m)) XRow(FsIcons.TrashX, "Delete Message", danger = true, tag = "x-delete") { close(); c.deleteMessage(m.id) }
        }
    }
}

@Composable
private fun WhoSheet(c: FellowshipController, sh: Sheet.Who, fc: FsColors, close: () -> Unit) {
    val bc = Bibley.colors
    var list by remember(sh.id) { mutableStateOf<List<Pair<String, List<FsUser>>>?>(null) }
    var err by remember(sh.id) { mutableStateOf<String?>(null) }
    LaunchedEffect(sh.id) {
        try { list = c.whoReacted(sh.id).sortedBy { if (it.first == sh.first) 0 else 1 } } catch (e: FsError) { err = e.message }
    }
    SheetFrame("Reactions", close, tag = "who-sheet") {
        when {
            err != null -> Text(err!!, color = bc.danger)
            list == null -> Text("Loading\u2026", color = bc.inkSoft, fontSize = 13.sp)
            list!!.isEmpty() -> EmptyRow("No reactions yet.")
            else -> list!!.forEach { (e, users) ->
                Row(Modifier.padding(top = 12.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) { Text(e, fontSize = 20.sp); Spacer(Modifier.width(8.dp)); Text("${users.size}", color = bc.inkSoft, fontSize = 14.sp) }
                users.forEach { u -> ListRow(u.name, "@" + u.username, lead = { Avatar(u.name, u.username, u.username == c.me?.username, 34.dp, fc) }) }
            }
        }
    }
}

@Composable
private fun ReportSheet(c: FellowshipController, sh: Sheet.Report, close: () -> Unit) {
    val bc = Bibley.colors
    val scope = rememberCoroutineScope()
    var reason by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    val fc = FsColors(bc)
    SheetFrame(if (sh.messageId != null) "Report Message" else "Report @${sh.username}", close, tag = "report-sheet") {
        err?.let { Text(it, color = bc.danger, fontSize = 13.5.sp, modifier = Modifier.padding(vertical = 4.dp)) }
        Text((if (sh.messageId != null) "What's wrong with this message from @${sh.username}?" else "What's wrong with @${sh.username}?") + " Reports go to Bibley's team, and @${sh.username} isn't told who sent it.",
            color = bc.inkSoft, fontSize = 13.5.sp, lineHeight = 19.sp)
        SecHead("Reason")
        REASONS.forEach { (k, t) ->
            Row(Modifier.fillMaxWidth().clickable(role = Role.RadioButton) { reason = k }.padding(vertical = 9.dp).testTag("reason-$k"), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(20.dp).clip(CircleShape).border(2.dp, if (reason == k) bc.gold else fc.faint, CircleShape).padding(4.dp)) { if (reason == k) Box(Modifier.fillMaxSize().clip(CircleShape).background(bc.gold)) }
                Spacer(Modifier.width(12.dp)); Text(t, fontSize = 15.sp, color = bc.ink)
            }
        }
        Text("ANYTHING ELSE? (OPTIONAL)", fontSize = 11.sp, letterSpacing = 1.2.sp, color = bc.inkSoft, fontFamily = BibleyFonts.Fraunces, modifier = Modifier.padding(top = 10.dp, bottom = 5.dp))
        BasicTextField(note, { note = it.take(1000) }, Modifier.fillMaxWidth().heightIn(min = 80.dp).clip(RoundedCornerShape(22.dp)).background(fc.surf2).border(1.dp, fc.hair, RoundedCornerShape(22.dp)).padding(12.dp),
            textStyle = TextStyle(color = bc.ink, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif), cursorBrush = SolidColor(bc.gold),
            decorationBox = { inner -> Box { if (note.isEmpty()) Text("What happened", color = fc.faint, fontSize = 15.sp); inner() } })
        Spacer(Modifier.height(12.dp))
        FsButton("Send Report", BtnKind.GOLD, enabled = !busy, tag = "report-send") {
            if (reason.isEmpty()) { err = "Choose a reason."; return@FsButton }
            busy = true
            scope.launch {
                try {
                    val already = c.report(reason, note, sh.messageId, sh.username, sh.community)
                    close(); c.ui.toast(if (already) "You already reported this. Bibley's team will look at it." else "Thanks. Your report went to Bibley's team.")
                } catch (e: FsError) { err = e.message } finally { busy = false }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MemberSheet(c: FellowshipController, sh: Sheet.MemberSheet, fc: FsColors, close: () -> Unit) {
    val bc = Bibley.colors
    val s = c.social
    val ms = s.members?.takeIf { it.first == sh.serverId }?.second
    val m = ms?.members?.firstOrNull { it.username == sh.username }
    if (ms != null && m == null) { LaunchedEffect(Unit) { close(); c.ui.toast("@${sh.username} isn't in this server anymore.") }; return }
    if (m == null) { LaunchedEffect(Unit) { s.loadMembers(sh.serverId) }; SheetFrame(sh.username, close) { Text("Loading\u2026", color = bc.inkSoft) }; return }
    val me = ms!!.me
    val self = m.username == c.me?.username
    val above = !self && me.rank > m.rank
    val inChannel = c.room?.serverId == sh.serverId
    SheetFrame(m.name, close, tag = "member-sheet") {
        ListRow(m.name, "@" + m.username, lead = { Avatar(m.name, m.username, self, 44.dp, fc, online = m.online) }, titleColor = roleColor(m.color))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            if (m.roleKey != "member") RoleChip(m.role, m.color)
            m.roles.forEach { RoleChip(it.name, it.color) }
        }
        Spacer(Modifier.height(6.dp))
        if (!self) XRow(FsIcons.Bubble, "Message") { close(); c.messageFriend(m.username) }
        if (inChannel && !self) XRow(FsIcons.At, "Mention @${m.username}") { close(); c.ui.remove { it is Page.Members }; c.insertMention(m.username) }
        if (!self) XRow(FsIcons.Flag, "Report @${m.username}") { c.ui.sheet = Sheet.Report(null, m.username, sh.serverId) }
        if (me.can("roles") && above && m.roleKey != "owner") {
            SecHead("Role")
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(Triple("admin", "Admin", 900), Triple("mod", "Moderator", 500), Triple("member", "Member", 0)).filter { it.third < me.rank }.forEach { (k, t, _) ->
                    Chip(t, m.roleKey == k) { if (m.roleKey != k) s.setRole(sh.serverId, m.username, k) }
                }
            }
        }
        val roles = s.srvRoles
        if (me.can("roles") && (above || self) && roles != null) {
            val ok = roles.roles.filter { it.rank < me.rank }
            if (ok.isNotEmpty()) {
                SecHead("Custom roles")
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    ok.forEach { r ->
                        val has = m.roles.any { it.id == r.id }
                        RoleChip(r.name, r.color, on = has) { s.toggleRole(sh.serverId, m.username, r.id, !has) }
                    }
                }
            }
        }
        val kick = me.can("kick") && above && m.roleKey != "owner"
        val ban = me.can("ban") && above && m.roleKey != "owner"
        if (kick || ban) {
            SecHead("Moderation")
            if (kick) XRow(FsIcons.Kick, "Kick @${m.username}", danger = true, tag = "x-kick") { s.kick(sh.serverId, m.username) }
            if (ban) XRow(FsIcons.Ban, "Ban @${m.username}", danger = true, tag = "x-ban") { s.ban(sh.serverId, m.username) }
        }
    }
}

@Composable
private fun RoleChip(name: String, color: String?, on: Boolean? = null, onClick: (() -> Unit)? = null) {
    val bc = Bibley.colors
    val col = roleColor(color) ?: bc.inkSoft
    Row(
        Modifier.clip(RoundedCornerShape(999.dp)).background(if (on == true) col.copy(alpha = 0.18f) else FsColors(bc).surf2)
            .border(1.dp, if (on == true) col else Color.Transparent, RoundedCornerShape(999.dp)).let { if (onClick != null) it.clickable(role = Role.Checkbox, onClick = onClick) else it }
            .padding(horizontal = 10.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) { Box(Modifier.size(8.dp).clip(CircleShape).background(col)); Spacer(Modifier.width(6.dp)); Text(name, fontSize = 13.sp, color = bc.ink) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RoleEditorSheet(c: FellowshipController, sh: Sheet.RoleEditor, close: () -> Unit) {
    val bc = Bibley.colors
    val s = c.social
    val R = s.srvRoles
    val r = sh.roleId?.let { id -> R?.roles?.firstOrNull { it.id == id } }
    val owner = R?.me?.role == "owner"
    val mine = R?.me?.perms.orEmpty()
    var name by remember(sh) { mutableStateOf(r?.name.orEmpty()) }
    var color by remember(sh) { mutableStateOf(r?.color ?: "sage") }
    var perms by remember(sh) { mutableStateOf(r?.perms.orEmpty().toSet()) }
    SheetFrame(if (r != null) "Edit Role" else "Create Role", close, tag = "role-sheet") {
        FlashRow(c.ui, "role")
        LabeledField("Role name", name, { name = it }, "Prayer Team", max = 30, serif = true, tag = "role-name")
        SecHead("Colour")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            ROLE_COLORS.forEach { k ->
                val col = roleColor(k) ?: bc.inkSoft
                Box(Modifier.size(34.dp).clip(CircleShape).background(col).border(3.dp, if (k == color) bc.ink else Color.Transparent, CircleShape).clickable(role = Role.RadioButton) { color = k }
                    .semantics { contentDescription = k.replaceFirstChar { it.uppercase() } })
            }
        }
        SecHead("Permissions")
        PERMS.forEach { (k, t, sub) ->
            val off = !owner && k !in mine
            SwitchRow(t, if (off) "$sub (you don't have this yourself)" else sub, k in perms, enabled = !off) { on -> perms = if (on) perms + k else perms - k }
        }
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FsButton(if (r != null) "Save Role" else "Create Role", BtnKind.GOLD, tag = "role-save") { s.saveRole(sh.serverId, r?.id, name, color, PERMS.map { it.first }.filter { it in perms }, close) }
            if (r != null) FsButton("Delete Role", BtnKind.CRIMSON) { s.deleteRole(sh.serverId, r, close) }
        }
    }
}

@Composable
private fun ServerMenuSheet(c: FellowshipController, id: String, close: () -> Unit) {
    val s = c.social
    val k = s.community(id)
    val me = k?.me ?: SrvMe.of(null, false)
    SheetFrame(k?.name ?: "Server", close, tag = "server-menu") {
        if (k?.joined == true) XRow(FsIcons.AddUser, "Invite People", tag = "m-invite") { close(); s.openInvite(id) }
        XRow(FsIcons.Gear, "Server Settings", tag = "m-settings") { close(); s.openSettings(id) }
        if (me.can("chans")) XRow(FsIcons.Plus, "Create Channel", tag = "m-newchan") { close(); c.ui.flash("newchan", null); c.ui.push(Page.NewChannel(id)) }
        XRow(FsIcons.Users, "Members", tag = "m-members") { close(); s.openMembers(id) }
        if (k?.joined == true && me.role != "owner") XRow(FsIcons.Kick, "Leave Server", danger = true, tag = "m-leave") { close(); s.leaveServer(id) }
    }
}

/** Bibley's confirm / prompt (the web's BibleyDialog look), drawn in place. */
@Composable
internal fun DialogHost(ui: FsUi) {
    val d = ui.dialog ?: return
    val bc = Bibley.colors
    val fc = FsColors(bc)
    var text by remember(d) { mutableStateOf("") }
    Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.45f)).clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { ui.dialog = null }, contentAlignment = Alignment.Center) {
        Column(
            Modifier.padding(24.dp).widthIn(max = 420.dp).fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(bc.surface).border(1.dp, bc.border, RoundedCornerShape(10.dp))
                .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {}.padding(20.dp).testTag("dialog"),
        ) {
            Text(d.title, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 18.sp, color = bc.ink)
            Spacer(Modifier.height(8.dp))
            Text(d.message, fontSize = 14.5.sp, lineHeight = 21.sp, color = bc.inkSoft, fontFamily = BibleyFonts.SourceSerif)
            if (d.prompt) {
                Spacer(Modifier.height(10.dp))
                BasicTextField(text, { text = it.take(300) }, Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(fc.surf2).border(1.dp, fc.hair, RoundedCornerShape(20.dp)).padding(12.dp).testTag("dialog-input"),
                    textStyle = TextStyle(color = bc.ink, fontSize = 15.sp), cursorBrush = SolidColor(bc.gold), singleLine = true,
                    decorationBox = { inner -> Box { if (text.isEmpty()) Text(d.placeholder, color = fc.faint, fontSize = 15.sp); inner() } })
            }
            Spacer(Modifier.height(16.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                DialogBtn("Cancel", bc.inkSoft) { ui.dialog = null }
                DialogBtn(d.okLabel, if (d.danger) bc.danger else bc.gold, "dialog-ok") { ui.dialog = null; d.onOk(text) }
            }
        }
    }
}

@Composable
private fun DialogBtn(label: String, color: Color, tag: String? = null, onClick: () -> Unit) {
    Box(Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(16.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp).let { if (tag != null) it.testTag(tag) else it }, contentAlignment = Alignment.Center) {
        Text(label, color = color, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 14.5.sp)
    }
}

/** The web's toast: a small pill above the bottom edge. */
@Composable
internal fun BoxScope.ToastHost(ui: FsUi) {
    val t = ui.toastText ?: return
    val bc = Bibley.colors
    Box(
        Modifier.align(Alignment.BottomCenter).padding(bottom = 90.dp, start = 24.dp, end = 24.dp).clip(RoundedCornerShape(999.dp)).background(bc.ink.copy(alpha = 0.92f))
            .padding(horizontal = 18.dp, vertical = 10.dp).semantics { contentDescription = t }.testTag("toast"),
    ) { Text(t, color = bc.background, fontSize = 14.sp) }
}
