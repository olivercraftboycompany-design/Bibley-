package com.bibley.feature.account

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.nav.Navigator

/** Friends (bibley-friends.js): the Friends tab is native; Feed and Groups open the web's own tabs. */
@Composable
fun FriendsScreen(c: FriendsController, nav: Navigator) {
    var removing by remember { mutableStateOf<FriendUser?>(null) }
    Page("Friends", onBack = { nav.back() }, notice = c.notice, onNoticeShown = { c.notice = null }) {
        if (!c.loaded) return@Page
        val a = c.account
        if (a != null) Text("@" + a.user.username, style = MaterialTheme.typography.bodySmall, color = Bibley.colors.inkSoft, modifier = Modifier.padding(start = 4.dp, bottom = 10.dp))
        when {
            !c.friendsOn -> EmptyState(AIcons.Users, "Friends & groups are turned off", "Turn them on in Settings \u203a Maps, images & friends.", null) {}
            a == null -> EmptyState(AIcons.Users, "Sign in to use Friends", "Add friends, see what they're reading, send encouragement and read together in groups. " +
                "Nothing is shared unless you choose to share it.", "Sign in") { nav.open(AccountFeature.ACCOUNT) }
            else -> {
                Segmented(listOf("feed" to "Feed", "friends" to "Friends", "groups" to "Groups"), "friends", { t -> if (t != "friends") nav.openWeb(AccountWeb.friends(t)) },
                    badges = mapOf("feed" to (c.counts["encouragements"] ?: 0), "friends" to (c.counts["requests"] ?: 0), "groups" to (c.counts["invites"] ?: 0)),
                    modifier = Modifier.padding(bottom = 16.dp))
                FriendsTab(c, nav, onRemove = { removing = it })
            }
        }
    }
    removing?.let { f ->
        BibleyDialog("Remove friend?", "Remove @${f.username} from your friends? You'll stop seeing each other's activity.", confirmLabel = "Remove", danger = true,
            onConfirm = { removing = null; c.remove(f.username) }, onDismiss = { removing = null })
    }
}

@Composable
private fun FriendsTab(c: FriendsController, nav: Navigator, onRemove: (FriendUser) -> Unit) {
    val col = Bibley.colors
    var name by rememberSaveable { mutableStateOf("") }
    Card {
        Text("Add a friend by username", style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(bottom = 8.dp))
        Row(verticalAlignment = Alignment.Top) {
            InputField("Friend\u2019s username", name, { name = it.take(40) }, placeholder = "username", username = true, modifier = Modifier.weight(1f).padding(end = 8.dp), labelHidden = true)
            Button("Send", primary = true, icon = AIcons.Send, enabled = !c.sending) { c.add(name) { name = "" } }
        }
        Text("They\u2019ll see your request in their Friends tab. You\u2019ll only see each other\u2019s activity once they accept.",
            style = MaterialTheme.typography.bodySmall, color = col.inkSoft)
    }
    val e = c.error
    val f = c.list
    if (f == null) {
        if (e != null) EmptyState(null, e.message.orEmpty(), null, if (e.signedOut) "Sign in" else "Try again") { if (e.signedOut) nav.open(AccountFeature.ACCOUNT) else c.refresh() }
        else Note("Loading\u2026")
        return
    }
    if (f.incoming.isNotEmpty()) {
        Section("Friend requests")
        f.incoming.forEach { r ->
            Person(r.user, "@${r.user.username} \u00b7 ${c.ago(r.createdAt)}") {
                Button("Accept", primary = true, small = true, enabled = "a:${r.id}" !in c.busy) { c.accept(r) }
                Spacer(Modifier.width(6.dp))
                Button("Decline", small = true, enabled = "d:${r.id}" !in c.busy) { c.decline(r) }
            }
        }
    }
    if (f.outgoing.isNotEmpty()) {
        Section("Waiting for them")
        f.outgoing.forEach { r ->
            Person(r.user, "@${r.user.username} \u00b7 asked ${c.ago(r.createdAt)}") {
                Button("Cancel", small = true, enabled = "c:${r.id}" !in c.busy) { c.cancel(r) }
            }
        }
    }
    Section("Your friends" + if (f.friends.isNotEmpty()) " \u00b7 ${f.friends.size}" else "")
    if (f.friends.isEmpty()) Note("No friends yet. Ask a friend for their Bibley username (it\u2019s in their Settings \u203a Account & Cloud Sync) and add them above.")
    f.friends.forEach { u ->
        Person(u, "@${u.username}") {
            Button("Encourage", small = true, icon = AIcons.Heart, modifier = Modifier.semantics { contentDescription = "Encourage ${u.name}" }) { nav.openWeb(AccountWeb.friends("friends")) }
            Box(Modifier.size(36.dp).clip(CircleShape).clickable(role = Role.Button, enabled = "r:${u.username}" !in c.busy) { onRemove(u) }
                .semantics { contentDescription = "Remove ${u.name}" }, contentAlignment = Alignment.Center) {
                Icon(AIcons.X, null, tint = col.inkSoft, modifier = Modifier.size(18.dp))
            }
        }
    }
    Spacer(Modifier.height(24.dp))
}

@Composable
private fun Card(content: @Composable () -> Unit) {
    val c = Bibley.colors
    Column(Modifier.fillMaxWidth().padding(bottom = 10.dp).clip(RoundedCornerShape(20.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(20.dp)).padding(14.dp)) { content() }
}

@Composable
private fun Section(text: String) = Text(text.uppercase(), style = MaterialTheme.typography.labelMedium.copy(fontSize = 11.5.sp, letterSpacing = 1.2.sp),
    color = Bibley.colors.inkSoft, modifier = Modifier.padding(start = 4.dp, top = 12.dp, bottom = 6.dp))

@Composable
private fun Person(u: FriendUser, sub: String, actions: @Composable () -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp).clip(RoundedCornerShape(20.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(20.dp))
        .padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Avatar(u.initial)
        Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
            Text(u.name, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 16.sp), maxLines = 1)
            Text(sub, style = MaterialTheme.typography.bodySmall, color = c.inkSoft, maxLines = 1)
        }
        Row(horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) { actions() }
    }
}

@Composable
private fun EmptyState(icon: androidx.compose.ui.graphics.vector.ImageVector?, title: String, body: String?, action: String?, onAction: () -> Unit) {
    val c = Bibley.colors
    Column(Modifier.fillMaxWidth().padding(vertical = 28.dp, horizontal = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        if (icon != null) Icon(icon, null, tint = c.gold, modifier = Modifier.size(34.dp).padding(bottom = 4.dp))
        Text(title, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 6.dp))
        if (body != null) Text(body, style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
        if (action != null) { Spacer(Modifier.height(14.dp)); Button(action, primary = true, onClick = onAction) }
        if (action == "Sign in") Text("Settings \u203a Account & Cloud Sync", style = MaterialTheme.typography.bodySmall, color = c.inkSoft, modifier = Modifier.padding(top = 8.dp))
    }
}
