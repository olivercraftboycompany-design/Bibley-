package com.bibley.feature.notebook.ui

import androidx.compose.foundation.background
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.notebook.openVerse
import com.bibley.feature.notebook.writings.Loaded
import com.bibley.feature.notebook.writings.WKind
import com.bibley.feature.notebook.writings.WState
import com.bibley.feature.notebook.writings.WUser
import com.bibley.feature.notebook.writings.Writing
import com.bibley.feature.notebook.writings.WritingsClient
import com.bibley.feature.notebook.writings.WritingsController
import com.bibley.feature.notebook.writings.WritingsError
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

/**
 * Writings (bibley-writings.js): studies and reflections people post from their notebooks. List with All / Mine / Shared
 * with me and search, a reader with comments and editors, and Edit in Notebook. Sharing a link stays on the web.
 */
@Composable
fun WritingsScreen(w: WritingsController, nav: Navigator, platform: NotebookPlatform, openId: String?, onWrite: () -> Unit, onEditInNotebook: (Writing) -> Unit) {
    val c = Bibley.colors
    var reading by remember(openId) { mutableStateOf(openId) }
    var sheet by remember { mutableStateOf<String?>(null) } // "menu" | "editors" | "delete"
    LaunchedEffect(openId) { openId?.let { w.fetch(it) } }
    NotebookBackHandler(enabled = reading != null || sheet != null) { if (sheet != null) sheet = null else reading = null }
    Box(Modifier.fillMaxSize().background(c.background)) {
        val id = reading
        if (id == null) WritingsList(w, nav, onWrite, onOpen = { reading = it; w.fetch(it) })
        else WritingReader(w, nav, id, onBack = { reading = null }, onEdit = onEditInNotebook, onMenu = { sheet = "menu" }, onEditors = { sheet = "editors" })
        val loaded = (id?.let { w.cache[it] } as? Loaded.Ok)?.w
        if (loaded != null) when (sheet) {
            "menu" -> BibleySheet(loaded.title.ifEmpty { "Writing" }, { sheet = null }) {
                val auth = loaded.isAuthor || w.isMe(loaded.author)
                if (loaded.canEdit) LinkRow(NotesIcons.Edit, "Edit in Notebook") { sheet = null; onEditInNotebook(loaded) }
                if (auth) LinkRow(NotesIcons.People, "Editors (friends who can edit)") { sheet = "editors" }
                LinkRow(NotesIcons.Copy, "Copy text") { sheet = null; platform.copy(w.copyText(loaded)); w.say("Copied") }
                LinkRow(NotesIcons.Share, "Share") { sheet = null; platform.share(loaded.title.ifEmpty { "Writing" }, w.copyText(loaded)) }
                LinkRow(NotesIcons.Cloud, "Refresh") { sheet = null; w.fetch(loaded.id) }
                if (auth) LinkRow(NotesIcons.Trash, "Delete writing") { sheet = "delete" }
            }
            "editors" -> EditorsSheet(w, loaded) { sheet = null }
            "delete" -> {
                val scope = rememberCoroutineScope()
                BibleyDialog("Delete this writing?", "\u201c${loaded.title.ifEmpty { "Untitled" }}\u201d and its comments will be removed for everyone. Your note in the Study Notebook stays.",
                    confirmLabel = "Delete", danger = true,
                    onConfirm = { sheet = null; scope.launch { if (w.delete(loaded)) reading = null } }, onDismiss = { sheet = null })
            }
        }
        NoticeBar(w.notice, Modifier.align(Alignment.BottomCenter))
    }
}

@Composable
private fun WritingsList(w: WritingsController, nav: Navigator, onWrite: () -> Unit, onOpen: (String) -> Unit) {
    val c = Bibley.colors
    var q by remember { mutableStateOf(w.query) }
    val blocking = when { !w.signedIn && w.state == WState.SIGNED_OUT -> WState.SIGNED_OUT; w.state != WState.OK && w.state != WState.NONE -> w.state; else -> null }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconBtn(BibleyIcons.Back, "Back", { nav.back() })
            Column(Modifier.weight(1f)) {
                Text("Writings", style = MaterialTheme.typography.titleLarge)
                w.user?.let { Text("@" + it.username, style = MaterialTheme.typography.labelSmall) }
            }
            PillButton("Write", onWrite, primary = true, icon = NotesIcons.Plus)
            Spacer(Modifier.width(8.dp))
        }
        HorizontalDivider(color = c.border)
        if (blocking == null || blocking == WState.ERROR || blocking == WState.OFFLINE) {
            Segmented(listOf("all" to "All", "mine" to "Mine", "shared" to "Shared with me"), w.listScope, { w.setScope(it) }, Modifier.padding(horizontal = 16.dp, vertical = 10.dp))
            SearchField(q, { q = it; w.setQuery(it) }, "Search writings")
        }
        LazyColumn(Modifier.weight(1f), contentPadding = ListPadding) {
            if (blocking != null) item { StatePanel(blocking, w.error, onSignIn = { nav.open(Routes.web("account")) }, onRetry = { w.retry() }) }
            else if (w.items.isEmpty() && !w.loading && w.state == WState.OK) item {
                val (t, b) = when {
                    w.query.isNotEmpty() -> "Nothing matches \u201c${w.query}\u201d" to "Try another word, or look in All."
                    w.listScope == "mine" -> "You haven't posted anything yet" to "Open a note in your Study Notebook and tap Post, or tap Write here."
                    w.listScope == "shared" -> "Nothing shared with you yet" to "When a friend adds you as an editor, their writing shows up here."
                    else -> "No writings yet" to "Be the first: post a note from your Study Notebook."
                }
                Empty(t, b)
                if (w.listScope != "shared" && w.query.isEmpty()) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { PillButton("Open Study Notebook", onWrite) }
            } else {
                items(w.items, key = { it.id }) { item -> WritingCard(item, w, onClick = { onOpen(item.id) }) }
                item {
                    LaunchedEffect(w.items.size, w.done, w.loading) { if (!w.done && !w.loading && w.error == null && w.items.isNotEmpty()) w.loadMore() }
                    Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) {
                        when {
                            w.loading -> Text(if (w.items.isEmpty()) "Loading writings\u2026" else "Loading more\u2026", style = MaterialTheme.typography.bodySmall)
                            w.error != null && w.items.isNotEmpty() -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(w.error!!.text, style = MaterialTheme.typography.bodySmall); Spacer(Modifier.height(6.dp)); PillButton("Try again", { w.clearError() })
                            }
                            !w.done && w.items.isNotEmpty() -> PillButton("Load more", { w.loadMore() })
                            w.items.size > 4 -> Text("You\u2019re all caught up", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StatePanel(kind: WState, e: WritingsError?, onSignIn: () -> Unit, onRetry: () -> Unit) {
    val (icon, title, body) = when (kind) {
        WState.SIGNED_OUT -> Triple(NotesIcons.Lock, "Sign in to read and share Writings", "Writings are studies and reflections from people on Bibley. Sign in with your Bibley account to read them, comment, and post your own notes.")
        WState.NOT_READY -> Triple(NotesIcons.Pen, "Writings is almost ready", "Bibley's server is getting its Writings update. Your notes are safe in your notebook, and you'll be able to post and read writings here very soon.")
        WState.OFFLINE -> Triple(NotesIcons.Cloud, "You're offline", "Writings needs a connection. Your notebook still works offline.")
        else -> Triple(NotesIcons.Cloud, "Couldn't load Writings", e?.text ?: "Something went wrong.")
    }
    Column(Modifier.fillMaxWidth().padding(horizontal = 28.dp, vertical = 36.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(icon, null, tint = Bibley.colors.gold, modifier = Modifier.size(28.dp))
        Text(title, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
        Text(body, style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp, lineHeight = 20.sp), textAlign = TextAlign.Center)
        Spacer(Modifier.height(4.dp))
        when (kind) {
            WState.SIGNED_OUT -> { PillButton("Sign in", onSignIn, primary = true, small = false); Text("Settings \u203a Account & Cloud Sync", style = MaterialTheme.typography.labelSmall) }
            WState.NOT_READY -> PillButton("Check again", onRetry)
            else -> PillButton("Try again", onRetry)
        }
    }
}

@Composable
private fun Avatar(u: WUser?, size: Int = 26) {
    val c = Bibley.colors
    Box(Modifier.size(size.dp).clip(CircleShape).background(c.gold.copy(alpha = .22f)), contentAlignment = Alignment.Center) {
        Text(u?.initial ?: "?", color = c.gold, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = (size * .5).sp)
    }
}

@Composable
private fun WritingCard(x: Writing, w: WritingsController, onClick: () -> Unit) {
    val c = Bibley.colors
    val mine = w.isMe(x.author)
    val ex = WritingsClient.plain(x.excerpt).replace(Regex("\\s+"), " ").trim()
    BCard(Modifier.semantics { contentDescription = "Writing: " + x.title.ifEmpty { "Untitled" } }, onClick = onClick) {
        Text(x.title.ifEmpty { "Untitled" }, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
        if (ex.isNotEmpty()) Text(ex, style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp, lineHeight = 20.sp), maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp))
        Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Avatar(x.author, 22); Spacer(Modifier.width(7.dp))
            Text((if (mine) "You" else x.author?.name ?: "Someone") + " \u00b7 " + WritingsClient.ago(x.updatedAt, System.currentTimeMillis()), style = MaterialTheme.typography.labelSmall, modifier = Modifier.weight(1f), maxLines = 1)
            if (x.canEdit && !mine) Text("Editor", style = MaterialTheme.typography.labelSmall, color = c.gold, modifier = Modifier.padding(end = 8.dp))
            Icon(NotesIcons.Chat, null, tint = c.inkSoft, modifier = Modifier.size(15.dp)); Spacer(Modifier.width(3.dp))
            Text(x.commentCount.toString(), style = MaterialTheme.typography.labelSmall, modifier = Modifier.semantics { contentDescription = "${x.commentCount} comments" })
        }
    }
}

@Composable
private fun WritingReader(w: WritingsController, nav: Navigator, id: String, onBack: () -> Unit, onEdit: (Writing) -> Unit, onMenu: () -> Unit, onEditors: () -> Unit) {
    val c = Bibley.colors
    val loaded = w.cache[id]
    val x = (loaded as? Loaded.Ok)?.w
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconBtn(BibleyIcons.Back, "Back to Writings", onBack)
            Text("Writings", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, modifier = Modifier.weight(1f))
            if (x?.canEdit == true) PillButton("Edit in Notebook", { onEdit(x) }, icon = NotesIcons.Edit)
            if (x != null) IconBtn(BibleyIcons.More, "More", onMenu)
        }
        HorizontalDivider(color = c.border)
        when {
            loaded is Loaded.Failed && loaded.e.kind == WKind.NOT_FOUND -> Empty("This writing isn't here anymore", "Its author may have deleted it.")
            loaded is Loaded.Failed -> StatePanel(when (loaded.e.kind) { WKind.SIGNED_OUT -> WState.SIGNED_OUT; WKind.NOT_READY -> WState.NOT_READY; WKind.OFFLINE -> WState.OFFLINE; else -> WState.ERROR },
                loaded.e, onSignIn = { nav.open(Routes.web("account")) }, onRetry = { w.cache.remove(id); w.fetch(id) })
            x == null -> {
                val li = w.items.firstOrNull { it.id == id }
                Column(Modifier.padding(20.dp)) {
                    if (li != null) Text(li.title.ifEmpty { "Untitled" }, style = MaterialTheme.typography.headlineSmall)
                    Text("Loading\u2026", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 8.dp))
                }
            }
            else -> Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 16.dp)) {
                val auth = x.isAuthor || w.isMe(x.author)
                Text(x.title.ifEmpty { "Untitled" }, style = MaterialTheme.typography.headlineSmall)
                Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Avatar(x.author, 34); Spacer(Modifier.width(10.dp))
                    Column {
                        Text((x.author?.name ?: "Someone") + if (auth) "  \u00b7 You" else "", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                        Text("@" + (x.author?.username ?: "") + " \u00b7 " + fullDate(x.createdAt), style = MaterialTheme.typography.labelSmall)
                    }
                }
                val ub = x.updatedBy?.takeIf { it.username != x.author?.username }
                if ((x.updatedAt - x.createdAt > 60_000 && x.createdAt > 0) || ub != null)
                    Text("Edited " + WritingsClient.ago(x.updatedAt, System.currentTimeMillis()) + (ub?.let { " by ${it.name} (@${it.username})" } ?: ""),
                        style = MaterialTheme.typography.labelSmall.copy(fontStyle = FontStyle.Italic), modifier = Modifier.padding(top = 8.dp))
                Spacer(Modifier.height(14.dp))
                if (x.body.isBlank()) Text("Nothing written yet", style = MaterialTheme.typography.bodySmall)
                MarkdownView(x.body, onRef = { r -> nav.openVerse(r) })
                if (auth || x.editors.isNotEmpty()) Row(Modifier.padding(top = 18.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Icon(NotesIcons.People, null, tint = c.inkSoft, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
                    Text(if (x.editors.isNotEmpty()) "Editors: " + x.editors.joinToString(", ") { it.name } else "Only you can edit this", style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                    if (auth) PillButton(if (x.editors.isNotEmpty()) "Manage" else "Add a friend", onEditors)
                }
                HorizontalDivider(Modifier.padding(vertical = 18.dp), color = c.border)
                Text("Comments" + if (x.comments.isNotEmpty()) "  ${x.comments.size}" else "", style = MaterialTheme.typography.titleMedium)
                if (x.comments.isEmpty()) Text("No comments yet. Say something kind.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp))
                x.comments.forEach { cm ->
                    Row(Modifier.padding(top = 12.dp).fillMaxWidth(), verticalAlignment = Alignment.Top) {
                        Avatar(cm.author, 28); Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(if (w.isMe(cm.author)) "You" else cm.author?.name ?: "Someone", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                Spacer(Modifier.width(8.dp))
                                Text(WritingsClient.ago(cm.createdAt, System.currentTimeMillis()), style = MaterialTheme.typography.labelSmall, modifier = Modifier.weight(1f))
                            }
                            Text(cm.body, style = MaterialTheme.typography.bodyMedium)
                        }
                        if (cm.canDelete) IconBtn(NotesIcons.Trash, "Delete comment", { w.deleteComment(x, cm.id) })
                    }
                }
                var draft by remember(id) { mutableStateOf("") }
                var busy by remember(id) { mutableStateOf(false) }
                Spacer(Modifier.height(14.dp))
                InputField(draft, { if (it.length <= WritingsClient.MAX_COMMENT) draft = it }, "Add a comment", "Add a comment", singleLine = false, minHeight = 48)
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.End) {
                    PillButton(if (busy) "Posting\u2026" else "Post", { if (draft.isNotBlank() && !busy) { busy = true; scope.launch { if (w.comment(x, draft)) draft = ""; busy = false } } }, primary = draft.isNotBlank())
                }
            }
        }
    }
}

/** Editors (friends who can edit): list with Remove, and add by username. */
@Composable
private fun EditorsSheet(w: WritingsController, x: Writing, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    var name by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf<String?>(null) }
    BibleySheet("Editors", onClose) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
            Text("Friends you add can edit this writing. Everyone with Bibley can still read it and comment.", style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(8.dp))
            if (x.editors.isEmpty()) Text("No editors yet.", style = MaterialTheme.typography.bodySmall.copy(fontStyle = FontStyle.Italic))
            x.editors.forEach { e ->
                Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Avatar(e); Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) { Text(e.name, style = MaterialTheme.typography.bodyMedium); Text("@" + e.username, style = MaterialTheme.typography.labelSmall) }
                    PillButton("Remove", { removing = e.username })
                }
            }
            Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                InputField(name, { if (it.length <= 25) name = it }, "Friend\u2019s username", "@ Friend\u2019s username", Modifier.weight(1f))
                Spacer(Modifier.width(8.dp))
                PillButton(if (busy) "Adding\u2026" else "Add", {
                    if (!busy) { busy = true; err = null; scope.launch { val e = w.addEditor(x, name); err = e; if (e == null) name = ""; busy = false } }
                }, primary = true)
            }
            err?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = Bibley.colors.danger, modifier = Modifier.padding(top = 6.dp)) }
        }
    }
    removing?.let { u ->
        BibleyDialog("Remove editor?", "Stop @$u from editing this?", confirmLabel = "Remove", danger = true,
            onConfirm = { removing = null; w.removeEditor(x, u) }, onDismiss = { removing = null })
    }
}

private fun fullDate(t: Long): String = if (t <= 0) "" else DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(t))
