package com.bibley.feature.notebook.ui

import kotlinx.coroutines.launch

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyIcons
import com.bibley.feature.notebook.data.FoundVerse
import com.bibley.feature.notebook.data.Refs
import com.bibley.feature.notebook.data.VerseQuotes
import kotlinx.coroutines.delay

/** The web's insertVerse(): a reference or keywords, KJV / ASV, pick a result to insert it as a quote. */
@Composable
internal fun InsertVersePanel(c0: NotebookController, tr0: String) {
    val c = Bibley.colors
    var q by remember { mutableStateOf("") }
    var tr by remember { mutableStateOf(tr0) }
    var found by remember { mutableStateOf<List<List<FoundVerse>>>(emptyList()) }
    var msg by remember { mutableStateOf("Type a reference or keywords.") }
    LaunchedEffect(q, tr) {
        val v = q.trim()
        if (v.isEmpty()) { found = emptyList(); msg = "Type a reference or keywords."; return@LaunchedEffect }
        delay(220)
        msg = "Opening the " + (if (tr == "asv") "American Standard Version" else "King James Bible") + "\u2026"
        try {
            val src = c0.verses ?: throw Exception("The Bible text isn't available here")
            val r = Refs.parseJump(v.replaceFirstChar { it.uppercase() }) ?: Refs.find(v.replaceFirstChar { it.uppercase() }).firstOrNull()?.ref
            val g: List<List<FoundVerse>> = if (r != null) {
                val ch = src.chapter(tr, r.b, r.c)
                val v1 = r.v ?: 1; val v2 = if (r.v != null) minOf(r.ve ?: r.v, v1 + 40) else v1 + 2
                val got = ch.filter { it.first in v1..v2 }.map { FoundVerse(r.b, r.c, it.first, Books[r.b].name + " ${r.c}:${it.first}", it.second) }
                if (got.isNotEmpty()) listOf(got) else emptyList()
            } else if (v.length < 3) emptyList()
            else src.search(tr, v, 8).map { listOf(it) }
            found = g
            msg = if (g.isEmpty()) "No verses found. Try \"John 3:16\" or a word like \"shepherd\"." else ""
        } catch (e: Exception) { found = emptyList(); msg = "Couldn't open the Bible text (${(e.message ?: "").take(80)})." }
    }
    Column(Modifier.fillMaxWidth().background(c.surface).padding(horizontal = 14.dp, vertical = 8.dp).semantics { contentDescription = "Insert verse" }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            SearchField(q, { q = it }, "John 3:16, Psalm 23:1-3 or a word like peace", Modifier.weight(1f))
            IconBtn(BibleyIcons.Close, "Close", { c0.insertOpen = false })
        }
        Segmented(listOf("kjv" to "KJV", "asv" to "ASV"), tr, { tr = it; c0.scope.launch0 { c0.repo.setMeta("insTr", it) } }, Modifier.width(140.dp).padding(vertical = 4.dp))
        if (msg.isNotEmpty()) Text(msg, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(vertical = 4.dp))
        found.forEach { vs ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable {
                c0.insertOpen = false
                c0.insertBlock(VerseQuotes.quote(vs, tr))
                c0.say("Inserted " + VerseQuotes.label(vs))
            }.padding(vertical = 6.dp).semantics { contentDescription = "Insert " + VerseQuotes.label(vs) }) {
                Text(VerseQuotes.label(vs), style = MaterialTheme.typography.labelLarge, color = c.gold)
                Text(vs.joinToString(" ") { it.text }.take(220), style = MaterialTheme.typography.bodySmall, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
        }
    }
    HorizontalDivider(color = c.border)
}

/** The web's dictation panel: Start mic, live words, a transcript to review, Add to note / Clear & close. */
@Composable
internal fun DictationPanel(c0: NotebookController) {
    val c = Bibley.colors
    val d = c0.draft ?: return
    val dict = c0.dictation
    var listening by remember { mutableStateOf(false) }
    var partial by remember { mutableStateOf("") }
    var transcript by remember { mutableStateOf("") }
    var status by remember { mutableStateOf("") }
    var micLevel by remember { mutableStateOf(0f) }
    val at = remember(d) { if (d.body.selection.collapsed && d.body.selection.max > 0) d.body.selection.max else d.body.text.length }
    val bodyAtStart = remember(d) { d.body.text }
    DisposableEffect(Unit) { onDispose { dict?.stop() } }
    val phrases = remember { Books.all.map { it.name } + listOf("Melchizedek", "Gethsemane", "Nebuchadnezzar", "Mephibosheth", "Pharisees", "Sadducees", "Beatitudes") }
    Column(Modifier.fillMaxWidth().background(c.surface).padding(horizontal = 16.dp, vertical = 10.dp).semantics { contentDescription = "Voice dictation" }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Voice dictation", style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
            IconBtn(BibleyIcons.Close, "Hide dictation", { dict?.stop(); c0.dictationOpen = false })
        }
        Text("Your device may process audio online. Bibley doesn't store the audio.", style = MaterialTheme.typography.bodySmall)
        Row(Modifier.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (dict == null || !dict.available) Text("Dictation isn't available on this device.", style = MaterialTheme.typography.bodySmall, color = c.danger)
            else PillButton(if (listening) "Stop mic" else "Start mic", {
                if (listening) { dict.stop(); listening = false; status = "Stopped."; return@PillButton }
                listening = true; status = "Listening\u2026"; partial = ""
                dict.start(phrases, object : Dictation.Listener {
                    override fun onPartial(text: String) { partial = text }
                    override fun onFinal(text: String) { partial = ""; transcript = (transcript.trimEnd() + " " + text).trim() }
                    override fun onLevel(level: Float) { micLevel = level }
                    override fun onError(message: String) { status = message }
                    override fun onEnd() { listening = false; if (status == "Listening\u2026") status = "" }
                })
            }, icon = NotesIcons.Mic)
            if (listening) LinearProgressIndicator(progress = { micLevel }, modifier = Modifier.padding(start = 12.dp).width(90.dp), color = c.gold)
        }
        if (status.isNotEmpty()) Text(status, style = MaterialTheme.typography.bodySmall)
        if (partial.isNotEmpty()) Text(partial, style = MaterialTheme.typography.bodySmall, color = c.inkSoft)
        Text("Review transcript", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 6.dp, bottom = 4.dp))
        InputField(transcript, { transcript = it }, "Review transcript", "Your words appear here.", singleLine = false, minHeight = 60)
        Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PillButton("Add to note", { if (transcript.isNotBlank()) { dict?.stop(); c0.insertDictation(transcript.trim(), at, d.body.text == bodyAtStart) } }, primary = true)
            PillButton("Clear & close", { dict?.stop(); c0.dictationOpen = false })
        }
    }
    HorizontalDivider(color = c.border)
}


/** The web's Bible side view (readAside): a chapter in the reader's version beside the note, with previous / next. */
@Composable
internal fun BibleSidePanel(c0: NotebookController, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    val r = c0.side ?: return
    var verses by remember(r) { mutableStateOf<List<Pair<Int, String>>?>(null) }
    var err by remember(r) { mutableStateOf(false) }
    var version by remember { mutableStateOf("kjv") }
    var vname by remember { mutableStateOf("KJV") }
    var retry by remember { mutableStateOf(0) }
    LaunchedEffect(r, retry) {
        err = false; verses = null
        try {
            val src = c0.verses ?: throw Exception("no bible")
            version = src.readerVersion(); vname = src.versionName(version)
            val vs = src.chapter(version, r.b, r.c)
            if (vs.isEmpty()) throw Exception("empty chapter")
            verses = vs
        } catch (e: Exception) { err = true }
    }
    Column(modifier.background(c.background).semantics { contentDescription = "Bible" }) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconBtn(BibleyIcons.Back, "Previous chapter", { c0.stepBible(-1) })
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(Books[r.b].name + " " + r.c, style = MaterialTheme.typography.titleSmall)
                Text(vname, style = MaterialTheme.typography.labelSmall)
            }
            IconBtn(NotesIcons.Next, "Next chapter", { c0.stepBible(1) })
            IconBtn(BibleyIcons.Close, "Close Bible", { c0.side = null })
        }
        HorizontalDivider(color = c.border)
        val list = verses
        val scroll = rememberScrollState()
        Column(Modifier.weight(1f).verticalScroll(scroll).padding(horizontal = 16.dp, vertical = 10.dp)) {
            when {
                err -> { Text("Could not load this chapter in $vname.", style = MaterialTheme.typography.bodyMedium); PillButton("Retry", { retry++ }) }
                list == null -> Text("Loading chapter\u2026", style = MaterialTheme.typography.bodySmall)
                else -> list.forEach { (n, t) ->
                    val marked = r.v != null && n >= r.v && n <= (r.ve ?: r.v)
                    Text(buildAnnotatedString {
                        withStyle(SpanStyle(fontSize = 11.sp, baselineShift = BaselineShift.Superscript, color = c.gold)) { append("$n ") }
                        append(t)
                    }, style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 24.sp),
                        modifier = Modifier.padding(vertical = 3.dp).clip(RoundedCornerShape(4.dp)).background(if (marked) c.gold.copy(alpha = .16f) else Color.Transparent)
                            .clickable { c0.sheet = NbSheet.VersePop(com.bibley.feature.notebook.data.Ref(r.b, r.c, n)) })
                }
            }
        }
    }
}

/** The web's live bar: a dot, who is here (and on which line), and the sync status. */
@Composable
internal fun LiveBar(c0: NotebookController, body: String) {
    val c = Bibley.colors
    val l = c0.live ?: return
    Row(Modifier.fillMaxWidth().background(c.surface).padding(horizontal = 14.dp, vertical = 6.dp).semantics { contentDescription = "Shared: " + l.status }, verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(when (l.kind) { "err", "gone" -> c.danger; "ok" -> Color(0xFF58A55C); else -> c.gold }))
        Spacer(Modifier.width(8.dp))
        Text("Shared", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
        Spacer(Modifier.width(8.dp))
        Column(Modifier.weight(1f)) {
            if (l.peers.isEmpty()) Text("Only you right now", style = MaterialTheme.typography.bodySmall)
            l.peers.forEach { p ->
                val line = body.take(p.caret.coerceIn(0, body.length)).count { it == '\n' } + 1
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val hue = com.bibley.feature.notebook.data.Collab.hue(p.username)
                    Box(Modifier.size(18.dp).clip(CircleShape).background(Color.hsl(hue.toFloat(), .45f, .5f)), contentAlignment = Alignment.Center) {
                        Text(p.name.take(1).uppercase(), color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.width(6.dp))
                    Text("${p.name} ${if (p.typing) "is typing\u2026" else "is here"} \u00b7 line $line", style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
        Text(l.status, style = MaterialTheme.typography.labelSmall, color = if (l.kind == "err" || l.kind == "gone") c.danger else c.inkSoft, maxLines = 2)
    }
    HorizontalDivider(color = c.border)
}

private fun kotlinx.coroutines.CoroutineScope.launch0(block: suspend kotlinx.coroutines.CoroutineScope.() -> Unit) = launch(block = block)
