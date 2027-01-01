package com.bibley.feature.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.settings.data.AiEngine
import com.bibley.feature.settings.data.Backup
import com.bibley.feature.settings.data.ChatQueries
import com.bibley.feature.settings.data.MemoryRepository
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

// ---------------- Data & backup ----------------

/** PAGES.data: Export (native file), Import (native picker, the web's own merge), Storage used. */
@Composable
internal fun DataPage(c: SettingsController, nav: Navigator) {
    var total by remember { mutableStateOf<Long?>(null) }
    var bad by remember { mutableStateOf(false) }
    var confirm by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { total = Backup.sizes(c.platform.storage()).sumOf { it.second } }
    val save = c.platform.rememberSaveFile("application/json") { ok -> Notice.show(if (ok) "Backup saved" else "Backup not saved") }
    val pick = c.platform.rememberPickFile(listOf("application/json", "text/plain", "*/*")) { bytes ->
        val t = bytes?.toString(Charsets.UTF_8)
        if (t == null) return@rememberPickFile
        if (Backup.check(t) == null) bad = true else confirm = t
    }
    SettingsPage("Data & backup", onBack = { nav.back() }) {
        Group {
            NavRow(SIcons.Data, "Export backup", "Highlights, notes, notebook, plans, settings") {
                scope.launch {
                    val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date())
                    val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
                    save("bibley-backup-$day.json", Backup.export(c.kv, iso).toByteArray())
                }
            }
            RowDivider()
            NavRow(SIcons.Refresh, "Import backup", "Restore from a Bibley backup file") { pick() }
            RowDivider()
            InfoRow(SIcons.Info, "Storage used", total?.let { Backup.kb(it) + " on this phone" } ?: "Checking\u2026")
        }
        Note("Importing adds the backup to what\u2019s already here: nothing on this phone is deleted.")
    }
    if (bad) BibleyDialog("Not a Bibley backup", "That file isn't a Bibley backup.", confirmLabel = "OK", dismissLabel = null, onConfirm = { bad = false }, onDismiss = { bad = false })
    confirm?.let { t ->
        BibleyDialog("Import this backup?", "Its highlights, notes, notebook, plans and memory verses are added to what's on this phone.", confirmLabel = "Import",
            onConfirm = {
                confirm = null
                scope.launch {
                    val response = c.webQuery(nav, { Backup.importJs(t, it) })
                    Notice.show(if (Backup.importAcknowledged(response)) "Bibley accepted the backup. Check your restored data."
                        else "Bibley couldn't confirm the import. Try again once the reader has loaded.")
                }
            }, onDismiss = { confirm = null })
    }
}

// ---------------- AI Engine ----------------

/** PAGES.aiengine on a phone (NO_LOCAL): Cloud tier, the Bibley Cloud or Bibley API model, and Gemma's Model Manager. */
@Composable
internal fun AiEnginePage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val raw by c.raw(AiEngine.KEY).collectAsState(initial = null)
    val cfg = AiEngine.config(raw)
    val bst = AiEngine.bcStatus(s.account, c.platform.online)
    val pickTier = if (cfg.tier == "auto") AiEngine.cloudTier(cfg, bst == "ok") else cfg.tier
    fun set(p: Map<String, String>, msg: String) = c.writeThen(nav, "(function(){try{window.BibleyLocalAI.setConfig({})}catch(e){}return true})()") {
        AiEngine.set(c.kv, p); Notice.show(msg)
    }
    SettingsPage("AI Engine", onBack = { nav.back() }) {
        Group("Engine") {
            Column(Modifier.fillMaxWidth().padding(14.dp)) {
                Label("Cloud")
                Segmented(listOf("bcloud" to "Bibley Cloud", "api" to "Bibley API"), pickTier) { v ->
                    set(mapOf("mode" to "cloud", "tier" to v), if (v == "bcloud") (if (bst == "ok") AiEngine.bcName(cfg.bc) + " is on" else "Bibley Cloud needs an account on Bibley's new server") else AiEngine.cloudName(cfg.cloud) + " is on")
                }
                if (pickTier == "bcloud") {
                    Label("Bibley Cloud model")
                    Segmented(listOf("bc4" to "Bibley Cloud 4.0", "bc3" to "Bibley Cloud 3.0", "bcl" to "Bibley Xeon"), cfg.bc) { v -> set(mapOf("mode" to "cloud", "tier" to "bcloud", "bc" to v), AiEngine.bcName(v) + " is on") }
                    if (bst == "tab") Banner(SIcons.Sync, "Bibley is moving your account to its new server by itself. Bibley Cloud works as soon as that finishes.", "Account") { SettingsRoutes.open(nav, "account", "acct") }
                    if (bst == "signedout") Banner(SIcons.User, "Sign in or make a free account to use Bibley Cloud", "Sign in") { SettingsRoutes.open(nav, "account", "acct") }
                    Note((when (cfg.bc) { "bc3" -> "Bibley Cloud 3.0: quick, lighter answers."; "bcl" -> "Bibley Xeon: Bibley's own AI, built on Google's Gemma 4. Careful answers that can take up to a minute. If it's busy, Bibley Cloud 3.0 answers."; else -> "Bibley Cloud 4.0: fuller answers with verses." }) +
                        " Runs on Bibley's own server. Everyone gets 100 Bibley Cloud replies a day (3.0, 4.0 and Xeon together); after that, or when you're offline, Bibley 3.0 on this device answers. Other AI features (writing helper, verse finder, calls) use Bibley API.")
                } else {
                    Label("Bibley API model")
                    Segmented(listOf("groq" to "Bibley Pro", "gemini" to "Bibley Flash", "qwen" to "Bibley Plus"), cfg.cloud) { v ->
                        set(mapOf("mode" to "cloud", "tier" to "api", "cloud" to v), AiEngine.cloudName(v) + " is main, " + AiEngine.backupName(v) + " backs it up")
                    }
                    Note(AiEngine.cloudName(cfg.cloud) + " is main and " + AiEngine.backupName(cfg.cloud) + " backs it up. Every AI feature uses it, Study Assistant and voice calls included. If Bibley API can't be reached, or you're offline, Bibley 3.0 on this device answers.")
                }
            }
            Note("On-device AI is off on phones and tablets, so Bibley uses its cloud AI here. Verse look-ups, word meanings and Hebrew and Greek still work offline.")
        }
        Group("Offline AI \u00b7 Gemma") {
            NavRow(SIcons.Chip, "Model Manager", "Download Google Gemma to answer on this device, offline") { nav.open(Routes.AI_MODELS) }
        }
    }
}

@Composable
private fun Label(t: String) = Text(t.uppercase(), style = MaterialTheme.typography.labelMedium.copy(fontSize = 11.5.sp, letterSpacing = 1.2.sp),
    color = Bibley.colors.inkSoft, modifier = Modifier.padding(start = 4.dp, top = 10.dp, bottom = 6.dp))

// ---------------- Chat history ----------------

/** when(ts): Today, 3:05 PM / Yesterday, … / Dec 3, … */
internal fun whenText(ts: Long, now: Long = System.currentTimeMillis()): String {
    val t = DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(ts))
    val a = Calendar.getInstance().apply { timeInMillis = ts }; val b = Calendar.getInstance().apply { timeInMillis = now }
    fun same(x: Calendar, y: Calendar) = x.get(Calendar.YEAR) == y.get(Calendar.YEAR) && x.get(Calendar.DAY_OF_YEAR) == y.get(Calendar.DAY_OF_YEAR)
    if (same(a, b)) return "Today, $t"
    b.add(Calendar.DAY_OF_YEAR, -1)
    if (same(a, b)) return "Yesterday, $t"
    return SimpleDateFormat("MMM d", Locale.getDefault()).format(Date(ts)) + ", " + t
}

/** PAGES.history: every chat and call with its last line; open or delete. The list comes from the web's chat store. */
@Composable
internal fun HistoryPage(c: SettingsController, nav: Navigator) {
    val col = Bibley.colors
    var rows by remember { mutableStateOf<List<ChatQueries.Row>?>(null) }
    var failed by remember { mutableStateOf(false) }
    var reload by remember { mutableIntStateOf(0) }
    var del by remember { mutableStateOf<ChatQueries.Row?>(null) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(reload) {
        val a = c.webQuery(nav, { ChatQueries.listJs(it) })
        val r = a?.let { ChatQueries.rows(it) }
        if (r == null) failed = true else { rows = r; failed = false }
    }
    SettingsPage("Chat history", onBack = { nav.back() }) {
        val r = rows
        when {
            r == null && failed -> {
                Group { InfoRow(null, "Chat history isn't available right now", "Bibley's chat store is still loading.") }
                BlockButton("Open chat history on the web", SIcons.Chat) { nav.openWeb(WebScripts.settings("history")) }
            }
            r == null -> Group { InfoRow(null, "Loading\u2026") }
            r.isEmpty() -> Group { InfoRow(null, "No chats yet", "Ask the Study Assistant something or tap Call.") }
            else -> Group {
                r.forEachIndexed { i, row ->
                    if (i > 0) RowDivider()
                    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp), verticalAlignment = Alignment.CenterVertically) {
                        Row(Modifier.weight(1f).clickable(role = Role.Button) { nav.open(SettingsRoutes.CHAT, mapOf("id" to row.id)) }.padding(start = 14.dp, top = 10.dp, bottom = 10.dp),
                            verticalAlignment = Alignment.CenterVertically) {
                            Icon(if (row.kind == "call") SIcons.Call else SIcons.Chat, null, tint = col.gold, modifier = Modifier.size(22.dp))
                            Column(Modifier.weight(1f).padding(start = 16.dp)) {
                                Text(row.title, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 16.sp), maxLines = 1)
                                Text(whenText(row.updatedAt) + " \u00b7 " + row.snip, style = MaterialTheme.typography.bodySmall, maxLines = 2)
                            }
                        }
                        Box(Modifier.size(48.dp).clickable(role = Role.Button) { del = row }.semantics { contentDescription = "Delete chat" }, contentAlignment = Alignment.Center) {
                            Icon(SIcons.Trash, null, tint = col.inkSoft, modifier = Modifier.size(20.dp))
                        }
                    }
                }
            }
        }
    }
    del?.let { row ->
        BibleyDialog("Delete this chat?", "This can't be undone.", confirmLabel = "Delete", danger = true, onDismiss = { del = null }, onConfirm = {
            del = null
            scope.launch {
                val ok = c.webQuery(nav, { ChatQueries.deleteJs(it, row.id) })?.let { it["ok"] != null } == true
                if (ok) { rows = rows?.filter { it.id != row.id }; Notice.show("Chat deleted") } else Notice.show("Couldn't delete the chat")
            }
        })
    }
}

/** PAGES.chatview: the whole chat, Continue in the Study Assistant, Delete. */
@Composable
internal fun ChatViewPage(c: SettingsController, nav: Navigator, id: String) {
    val col = Bibley.colors
    var v by remember { mutableStateOf<ChatQueries.View?>(null) }
    var failed by remember { mutableStateOf(false) }
    var del by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(id) { val a = c.webQuery(nav, { ChatQueries.viewJs(it, id) }); v = a?.let { ChatQueries.view(it) }; failed = v == null }
    val view = v
    SettingsPage(view?.title ?: "Chat", onBack = { nav.back() }) {
        if (view == null) { Group { InfoRow(null, if (failed) "This chat couldn't be opened" else "Loading\u2026") }; return@SettingsPage }
        Note((if (view.kind == "call") "Call" else "Chat") + " \u00b7 " + whenText(view.createdAt))
        val bubble = Modifier.padding(bottom = 8.dp).clip(RoundedCornerShape(22.dp))
        if (view.summary.isNotEmpty()) Column(bubble.fillMaxWidth().background(col.surface).border(1.dp, col.border, RoundedCornerShape(22.dp)).padding(12.dp)) {
            Text("Earlier in this chat", style = MaterialTheme.typography.labelSmall); Text(view.summary, style = MaterialTheme.typography.bodyMedium)
        }
        view.msgs.forEach { m ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = if (m.mine) Arrangement.End else Arrangement.Start) {
                Text(m.text, style = MaterialTheme.typography.bodyMedium, color = if (m.mine) col.onGold else col.ink,
                    modifier = bubble.then(if (m.mine) Modifier.background(col.action) else Modifier.background(col.surface).border(1.dp, col.border, RoundedCornerShape(22.dp))).padding(12.dp))
            }
        }
        BlockButton(if (view.kind == "call") "Continue in chat" else "Open in Study Assistant", SIcons.Chat, primary = true) {
            nav.openWeb("(function(){try{window.BibleyCore.openConvo(" + (if (id.startsWith("\"") || id.firstOrNull()?.isDigit() == true || id.startsWith("-")) id else "'" + id.replace("'", "\\'") + "'") + ")}catch(e){}return true})()")
        }
        BlockButton("Delete this chat", SIcons.Trash) { del = true }
    }
    if (del) BibleyDialog("Delete this chat?", "This can't be undone.", confirmLabel = "Delete", danger = true, onDismiss = { del = false }, onConfirm = {
        del = false
        scope.launch { val ok = c.webQuery(nav, { ChatQueries.deleteJs(it, id) })?.let { it["ok"] != null } == true; if (ok) nav.back() else Notice.show("Couldn't delete the chat") }
    })
}

// ---------------- What Bibley remembers ----------------

/** PAGES.memory: the switch, the lines with Forget, the editor, Save and Clear. */
@Composable
internal fun MemoryPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    val raw by c.raw(MemoryRepository.K).collectAsState(initial = null)
    val lines = c.memory.lines(raw)
    var text by remember(raw) { mutableStateOf(lines.joinToString("\n")) }
    var askClear by remember { mutableStateOf(false) }
    val after = "(function(){try{window.dispatchEvent(new CustomEvent('bibley-memory'))}catch(e){}return true})()"
    SettingsPage("What Bibley remembers", onBack = { nav.back() }) {
        Group {
            SwitchRow(null, "Remember things about me", "When this is on, Bibley keeps a short list about you on this phone and sends it with your questions to Bibley API and Call Bibley. " +
                "After a chat, the chat goes to Bibley API (or Bibley on this device) to update the list. Never to the public backup services.", s.memoryOn) { on ->
                c.writeThen(nav, after) { c.memory.setEnabled(on) }
                Notice.show(if (on) "Bibley will remember things about you" else "Memory is off. Nothing about you is sent with your questions")
            }
        }
        Group {
            if (lines.isEmpty()) InfoRow(null, "Nothing yet", "Chat or call with Bibley and it will remember things like your name and favourite verses.")
            else lines.forEachIndexed { i, l ->
                if (i > 0) RowDivider()
                Row(Modifier.fillMaxWidth().padding(start = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(l, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f).padding(vertical = 12.dp))
                    Box(Modifier.size(48.dp).clickable(role = Role.Button) { c.writeThen(nav, after) { c.memory.remove(i) } }.semantics { contentDescription = "Forget this" },
                        contentAlignment = Alignment.Center) { Icon(SIcons.Close, null, tint = col.inkSoft, modifier = Modifier.size(18.dp)) }
                }
            }
        }
        Text("EDIT", style = MaterialTheme.typography.labelMedium.copy(fontSize = 11.5.sp, letterSpacing = 1.2.sp), color = col.inkSoft, modifier = Modifier.padding(start = 4.dp, bottom = 6.dp))
        Box(Modifier.fillMaxWidth().padding(bottom = 12.dp).heightIn(min = 150.dp).clip(RoundedCornerShape(20.dp)).background(col.surface).border(1.dp, col.border, RoundedCornerShape(20.dp)).padding(12.dp)) {
            if (text.isEmpty()) Text("One thing per line, like: Name is Sam", style = MaterialTheme.typography.bodyMedium, color = col.inkSoft)
            BasicTextField(text, { text = it }, textStyle = MaterialTheme.typography.bodyMedium.copy(color = col.ink), cursorBrush = SolidColor(col.gold),
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = "What Bibley remembers, one per line" })
        }
        BlockButton("Save", primary = true) { val t = text; c.writeThen(nav, after) { c.memory.set(t) }; Notice.show("Saved") }
        if (lines.isNotEmpty()) BlockButton("Clear memory", SIcons.Trash) { askClear = true }
    }
    if (askClear) BibleyDialog("Clear memory?", "Clear everything Bibley remembers about you? Your chat history stays.", confirmLabel = "Clear", danger = true,
        onConfirm = { askClear = false; c.writeThen(nav, after) { c.memory.clear() }; Notice.show("Memory cleared") }, onDismiss = { askClear = false })
}
