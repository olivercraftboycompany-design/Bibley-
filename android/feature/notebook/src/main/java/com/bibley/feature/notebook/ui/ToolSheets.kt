package com.bibley.feature.notebook.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.notebook.data.FoundVerse
import com.bibley.feature.notebook.data.Grammar
import com.bibley.feature.notebook.data.NoteExport
import com.bibley.feature.notebook.data.NotebookState
import com.bibley.feature.notebook.data.PAPERS
import com.bibley.feature.notebook.data.VerseQuotes
import com.bibley.feature.notebook.data.WriteHelp
import com.bibley.feature.notebook.live.FsUser
import com.bibley.feature.notebook.openVerse
import kotlinx.coroutines.launch

/** The notebook's tool sheets: passcode, find and replace, contents, grammar, writing helper, proverb, sharing, verse pop-up. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ToolSheets(c0: NotebookController, s: NotebookState, nav: Navigator, platform: NotebookPlatform) {
    when (val sh = c0.sheet) {
        is NbSheet.Passcode -> PasscodeSheet(c0, sh)
        NbSheet.FindReplace -> FindReplaceSheet(c0)
        NbSheet.Contents -> ContentsSheet(c0)
        NbSheet.Grammar -> GrammarSheet(c0)
        NbSheet.Feedback -> FeedbackSheet(c0, nav, platform)
        NbSheet.Proverb -> ProverbSheet(c0, nav, platform)
        NbSheet.ShareLive -> ShareSheet(c0)
        is NbSheet.VersePop -> VersePopSheet(c0, sh, nav, platform)
        else -> {}
    }
}

@Composable
private fun SecretField(value: String, onChange: (String) -> Unit, label: String) {
    val c = Bibley.colors
    Text(label, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 10.dp, bottom = 4.dp))
    BasicTextField(value, { if (it.length <= 80) onChange(it) }, singleLine = true, visualTransformation = PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password), textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink), cursorBrush = SolidColor(c.gold),
        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(6.dp)).border(1.dp, c.border, RoundedCornerShape(6.dp)).background(c.surface).padding(12.dp).semantics { contentDescription = label })
}

/** The web's passcodeBox (lock, unlock, remove). */
@Composable
private fun PasscodeSheet(c0: NotebookController, sh: NbSheet.Passcode) {
    val c = Bibley.colors
    var pin by remember(sh) { mutableStateOf("") }
    var again by remember(sh) { mutableStateOf("") }
    var msg by remember(sh) { mutableStateOf("") }
    var busy by remember(sh) { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    BibleySheet(if (sh.setting) "Lock with a passcode" else if (sh.removing) "Remove passcode lock" else "Enter note passcode", { if (!busy) c0.sheet = null }) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
            if (sh.setting) Text(buildAnnotatedString {
                append("Bibley encrypts this note on your device with your passcode. Only the encrypted text is saved and synced; the title stays visible. ")
                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("If you forget the passcode, the note can't be recovered") }
                append(", not even by Bibley. Locked notes can't be shared live.")
            }, style = MaterialTheme.typography.bodySmall)
            else Text(sh.note.title.ifEmpty { "Untitled" }, style = MaterialTheme.typography.bodyMedium)
            SecretField(pin, { pin = it }, "Passcode")
            if (sh.setting) SecretField(again, { again = it }, "Confirm passcode")
            if (msg.isNotEmpty()) Text(msg, style = MaterialTheme.typography.bodySmall, color = if (busy) c.inkSoft else c.danger, modifier = Modifier.padding(top = 8.dp))
            Spacer(Modifier.height(12.dp))
            PillButton(if (sh.setting) "Lock note" else "Continue", {
                if (busy) return@PillButton
                busy = true; msg = if (sh.setting) "Encrypting\u2026" else "Checking\u2026"
                scope.launch {
                    val err = runCatching { c0.submitPasscode(sh, pin, again) }.getOrElse { "Passcode check failed on this device." }
                    busy = false; msg = err ?: ""
                }
            }, primary = true, small = false, modifier = Modifier.fillMaxWidth())
        }
    }
}

/** The web's findReplace(). */
@Composable
private fun FindReplaceSheet(c0: NotebookController) {
    val d = c0.draft ?: return
    val c = Bibley.colors
    var find by remember { mutableStateOf("") }
    var with by remember { mutableStateOf("") }
    var exact by remember { mutableStateOf(false) }
    val n = remember(find, exact, d.body.text) { com.bibley.feature.notebook.data.FindReplace.hits(d.body.text, find, exact).size }
    BibleySheet("Find and replace", { c0.sheet = null }) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
            Text("Find in note", style = MaterialTheme.typography.labelMedium); Spacer(Modifier.height(4.dp))
            InputField(find, { find = it }, "Find in note")
            Spacer(Modifier.height(10.dp))
            Text("Replace with", style = MaterialTheme.typography.labelMedium); Spacer(Modifier.height(4.dp))
            InputField(with, { with = it }, "Replace with")
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { exact = !exact }.semantics { contentDescription = "Match case" }) {
                Checkbox(exact, { exact = it }, colors = CheckboxDefaults.colors(checkedColor = c.gold))
                Text("Match case", style = MaterialTheme.typography.bodyMedium)
            }
            if (find.isNotEmpty()) Text("$n ${if (n == 1) "match" else "matches"}", style = MaterialTheme.typography.bodySmall)
            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PillButton("Find next", {
                    val m = com.bibley.feature.notebook.data.FindReplace.next(d.body.text, find, exact, c0.findEnd) ?: return@PillButton
                    c0.findEnd = m.last + 1
                    c0.sheet = null
                    if (c0.mode == "preview") c0.setEditorMode("write")
                    d.body = d.body.copy(selection = TextRange(m.first, m.last + 1))
                })
                PillButton("Replace all", {
                    val (out, count) = com.bibley.feature.notebook.data.FindReplace.replaceAll(d.body.text, find, with, exact)
                    if (count == 0) return@PillButton
                    c0.sheet = null; c0.findEnd = 0
                    d.body = TextFieldValue(out, TextRange(0)); c0.onEdit()
                    c0.say("$count ${if (count == 1) "match" else "matches"} replaced")
                }, primary = true)
            }
        }
    }
}

/** The web's noteContents(): headings 1–3; a tap shows the note in Preview. */
@Composable
private fun ContentsSheet(c0: NotebookController) {
    val d = c0.draft ?: return
    val heads = remember(d.body.text) { NoteExport.headings(d.body.text) }
    BibleySheet("Table of contents", { c0.sheet = null }) {
        if (heads.isEmpty()) Text("Add a Heading 1, 2 or 3 to see it here.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
        heads.forEach { (level, title) ->
            Text(title, style = if (level == 1) MaterialTheme.typography.titleMedium else MaterialTheme.typography.bodyMedium,
                modifier = Modifier.fillMaxWidth().clickable {
                    c0.sheet = null
                    if (d.imported == null) c0.setEditorMode("preview")
                    val at = d.body.text.indexOf(title).coerceAtLeast(0)
                    d.body = d.body.copy(selection = TextRange(at))
                }.padding(start = (20 + (level - 1) * 16).dp, end = 20.dp, top = 10.dp, bottom = 10.dp))
        }
    }
}

/** The web's grammar() + gReview(): masks quoted verses, asks the AI part by part, shows the changes to apply or discard. */
@Composable
private fun GrammarSheet(c0: NotebookController) {
    val d = c0.draft ?: return
    val c = Bibley.colors
    data class G(val orig: String, val out: String, val s: Int, val e: Int, val sel: Boolean)
    var result by remember { mutableStateOf<G?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var view by remember { mutableStateOf("diff") }
    LaunchedEffect(d) {
        val ai = c0.ai ?: run { error = "The AI isn't available here"; return@LaunchedEffect }
        var s = minOf(d.body.selection.min, d.body.text.length); var e = minOf(d.body.selection.max, d.body.text.length)
        val sel = e > s && d.body.text.substring(s, e).isNotBlank()
        if (!sel) { s = 0; e = d.body.text.length }
        val orig = d.body.text.substring(s, e)
        if (orig.isBlank()) { c0.sheet = null; c0.say("Write something first to check grammar"); return@LaunchedEffect }
        if (orig.length > 12000) { c0.sheet = null; c0.say("That's a long note: select a part (up to 12,000 characters) to check"); return@LaunchedEffect }
        val (masked, q) = Grammar.mask(orig)
        if (masked.replace(Regex("\\[\\[Q\\d+]]"), "").isBlank()) { c0.sheet = null; c0.say("Only Bible quotes here: nothing to check"); return@LaunchedEffect }
        try {
            val fixed = StringBuilder()
            for (p in Grammar.parts(masked)) {
                if (p.isBlank() || Grammar.onlyQuotes(p)) { fixed.append(p); continue }
                val lead = Regex("^\\s*").find(p)!!.value; val tail = Regex("\\s*$").find(p)!!.value; val core = p.trim()
                val raw = ai.raw(Grammar.SYS, Grammar.user(core), Grammar.maxTokens(core)) { it.isNotBlank() }
                val t = Grammar.clean(raw)
                if (t.isEmpty() || !Grammar.ok(core, t)) throw Exception("The AI's answer didn't look right. Try again, or select a smaller part.")
                fixed.append(lead).append(t).append(tail)
            }
            result = G(orig, Grammar.unmask(fixed.toString(), q), s, e, sel)
        } catch (x: Exception) {
            val m = x.message ?: x.toString()
            error = if (Regex("offline", RegexOption.IGNORE_CASE).containsMatchIn(m)) "You're offline. Grammar Fix needs the internet (or an on-device model that's already loaded)." else "Couldn't check grammar: " + m.take(140)
        }
    }
    BibleySheet("Grammar Check", { c0.sheet = null }) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
            val r = result
            when {
                error != null -> { Text(error!!, style = MaterialTheme.typography.bodyMedium, color = c.danger); Spacer(Modifier.height(10.dp)); PillButton("Close", { c0.sheet = null }) }
                r == null -> Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 12.dp)) {
                    CircularProgressIndicator(Modifier.size(18.dp), color = c.gold, strokeWidth = 2.dp); Spacer(Modifier.width(10.dp)); Text("Checking grammar\u2026", style = MaterialTheme.typography.bodyMedium)
                }
                r.out.trimEnd() == r.orig.trimEnd() -> {
                    Row(verticalAlignment = Alignment.CenterVertically) { Icon(NotesIcons.Tick, null, tint = c.gold); Spacer(Modifier.width(8.dp)); Text("Looks great \u2014 no grammar issues found!", style = MaterialTheme.typography.titleSmall) }
                    Text((if (r.sel) "Checked your selection" else "Checked the whole note") + " \u00b7 Bibley 3.0", style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(10.dp)); PillButton("Done", { c0.sheet = null }, primary = true)
                }
                else -> {
                    val diff = remember(r) { Grammar.diff(r.orig, r.out) }
                    val n = Grammar.changes(diff)
                    Text("$n change${if (n == 1) "" else "s"} suggested", style = MaterialTheme.typography.titleSmall)
                    Text((if (r.sel) "Your selection" else "Whole note") + " \u00b7 Bibley 3.0 \u00b7 Bible quotes left as they are", style = MaterialTheme.typography.bodySmall)
                    Segmented(listOf("diff" to "Changes", "fixed" to "Corrected", "orig" to "Original"), view, { view = it }, Modifier.padding(vertical = 8.dp).fillMaxWidth())
                    Text(when (view) {
                        "orig" -> buildAnnotatedString { append(r.orig) }
                        "fixed" -> buildAnnotatedString { append(r.out) }
                        else -> buildAnnotatedString {
                            diff.forEach { (op, t) -> when (op) {
                                '+' -> withStyle(SpanStyle(background = Color(0x3358A55C), fontWeight = FontWeight.SemiBold)) { append(t) }
                                '-' -> withStyle(SpanStyle(textDecoration = TextDecoration.LineThrough, color = c.danger)) { append(t) }
                                else -> append(t)
                            } }
                        }
                    }, style = MaterialTheme.typography.bodyMedium)
                    Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PillButton("Discard", { c0.sheet = null; c0.say("Kept your note as it was") })
                        PillButton("Apply Changes", {
                            c0.sheet = null
                            val now = d.body.text
                            if (r.e > now.length || now.substring(r.s, r.e) != r.orig) { c0.say("The note changed while checking: run Grammar again"); return@PillButton }
                            val next = now.substring(0, r.s) + r.out + now.substring(r.e)
                            d.body = TextFieldValue(next, if (r.sel) TextRange(r.s, r.s + r.out.length) else TextRange(0)); c0.onEdit()
                            c0.say("$n change${if (n == 1) "" else "s"} applied")
                        }, primary = true, icon = NotesIcons.Tick)
                    }
                }
            }
        }
    }
}

/** bibley-writehelp.js feedback(): four sections, kinds, verses checked against the KJV. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FeedbackSheet(c0: NotebookController, nav: Navigator, platform: NotebookPlatform) {
    val d = c0.draft ?: return
    val c = Bibley.colors
    val src = remember(d) {
        val s = minOf(d.body.selection.min, d.body.text.length); val e = minOf(d.body.selection.max, d.body.text.length)
        val sel = e > s && d.body.text.substring(s, e).isNotBlank()
        (if (sel) d.body.text.substring(s, e) else d.body.text) to sel
    }
    val text0 = remember(src) { WriteHelp.plain(src.first) }
    val cut = text0.length > WriteHelp.MAX_FB
    val text = text0.take(WriteHelp.MAX_FB)
    var kind by remember { mutableStateOf("general") }
    var attempt by remember { mutableStateOf(0) }
    val cache = remember { mutableMapOf<String, WriteHelp.Feedback>() }
    var fb by remember { mutableStateOf<WriteHelp.Feedback?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { if (text.replace(Regex("\\s"), "").length < 20) { c0.sheet = null; c0.say("Write a few sentences first, then Get feedback") } }
    LaunchedEffect(kind, attempt) {
        cache[kind]?.takeIf { attempt == 0 }?.let { fb = it; return@LaunchedEffect }
        fb = null; error = null
        val ai = c0.ai ?: run { error = "The AI isn't available here yet. Try again in a moment."; return@LaunchedEffect }
        try {
            val raw = ai.raw(WriteHelp.FB_SYS, WriteHelp.fbUser(text, kind, d.title.text), 480) { WriteHelp.parseFeedback(it).ok }
            val f = WriteHelp.parseFeedback(raw)
            if (!f.ok) throw Exception("The AI's answer didn't look right")
            val checked = f.scripture.mapNotNull { sn ->
                val vs = runCatching { c0.verses?.chapter("kjv", sn.r.b, sn.r.c) }.getOrNull() ?: return@mapNotNull null
                val pick = vs.filter { it.first in sn.r.v1..sn.r.v2 }
                if (pick.isEmpty() || pick[0].first != sn.r.v1) null else sn.copy(text = pick.joinToString(" ") { it.second })
            }
            val done = f.copy(scripture = checked); cache[kind] = done; fb = done
        } catch (x: Exception) { error = WriteHelp.errText(x, "The writing helper") }
    }
    BibleySheet("Writing helper", { c0.sheet = null }) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                WriteHelp.KINDS.forEach { (k, l) -> Chip(l, kind == k, { if (kind != k) { kind = k; attempt = 0 } }) }
            }
            Text((if (src.second) "Feedback on your selection" else "Feedback on the whole note") + (if (cut) " (first 6,000 characters)" else "") + ". Suggestions only: your text isn\u2019t changed.",
                style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(vertical = 8.dp))
            val f = fb
            when {
                error != null -> { Text(error!!, style = MaterialTheme.typography.bodyMedium, color = c.danger); PillButton("Try again", { cache.remove(kind); attempt++ }) }
                f == null -> Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 10.dp)) {
                    CircularProgressIndicator(Modifier.size(18.dp), color = c.gold, strokeWidth = 2.dp); Spacer(Modifier.width(10.dp)); Text("Reading your note\u2026", style = MaterialTheme.typography.bodyMedium)
                }
                else -> {
                    SectionLabel("Overall"); Text(f.overall, style = MaterialTheme.typography.bodyMedium)
                    if (f.unclear.isNotEmpty()) { SectionLabel("What\u2019s unclear or weak"); f.unclear.forEach { Text("\u2022 $it", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(vertical = 2.dp)) } }
                    if (f.suggestions.isNotEmpty()) {
                        SectionLabel("Suggestions")
                        f.suggestions.forEach { sug ->
                            Text("\u2022 $sug", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 2.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(bottom = 4.dp)) {
                                PillButton("Copy", { platform.copy(sug); c0.say("Copied") }, icon = NotesIcons.Copy)
                                PillButton("Insert", { c0.sheet = null; c0.appendBlock("> [!NOTE] Suggestion: " + sug.replace(Regex("\\n+"), " ")); c0.say("Suggestion added at the end of your text") }, icon = NotesIcons.Plus)
                            }
                        }
                    }
                    if (f.scripture.isNotEmpty()) {
                        SectionLabel("Scripture alignment")
                        f.scripture.forEach { sn ->
                            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(6.dp)).clickable { c0.sheet = null; nav.openVerse(sn.r.ref) }.padding(vertical = 6.dp)) {
                                Text((if (sn.how == "challenges") "Challenges" else "Supports") + " \u00b7 " + sn.r.label, style = MaterialTheme.typography.labelMedium, color = c.gold)
                                if (sn.why.isNotEmpty()) Text(sn.why, style = MaterialTheme.typography.bodySmall)
                                Text("\u201c" + (if (sn.text.length > 170) sn.text.take(168) + "\u2026" else sn.text) + "\u201d KJV", style = MaterialTheme.typography.bodySmall.copy(fontStyle = FontStyle.Italic))
                            }
                        }
                    }
                    Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("Bibley 3.0 \u00b7 AI opinion, not a final word", style = MaterialTheme.typography.labelSmall, modifier = Modifier.weight(1f))
                        PillButton("Ask again", { cache.remove(kind); attempt++ })
                    }
                }
            }
        }
    }
}

/** bibley-writehelp.js proverb(): related verses, then one saying drawing them together; insert or copy. */
@Composable
private fun ProverbSheet(c0: NotebookController, nav: Navigator, platform: NotebookPlatform) {
    val d = c0.draft ?: return
    val c = Bibley.colors
    val para = remember(d) { WriteHelp.paragraphAt(d.body.text, minOf(d.body.selection.min, d.body.text.length), minOf(d.body.selection.max, d.body.text.length)) }
    val text = remember(para) { WriteHelp.plain(para.text).take(WriteHelp.MAX_PARA) }
    val md0 = remember(d) { d.body.text }
    var verses by remember { mutableStateOf<List<FoundVerse>?>(null) }
    var lines by remember { mutableStateOf<List<String>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var stage by remember { mutableStateOf("Finding related verses\u2026") }
    var attempt by remember { mutableStateOf(0) }
    LaunchedEffect(Unit) { if (text.replace(Regex("\\s"), "").length < 12) { c0.sheet = null; c0.say("Write a paragraph first (or select some text), then tap Proverb") } }
    LaunchedEffect(attempt) {
        error = null; lines = null
        try {
            if (verses == null) {
                stage = "Finding related verses\u2026"
                val q = text.replace(Regex("\\s+"), " ").trim().take(400)
                val found = runCatching { c0.verses?.search("kjv", q, 8) }.getOrNull().orEmpty().distinctBy { "${it.b}.${it.c}.${it.v}" }.take(6)
                if (found.isEmpty()) { error = "Couldn't find verses related to this paragraph. Try a paragraph with a clearer theme, or select a few sentences."; return@LaunchedEffect }
                verses = found
            }
            val vs = verses!!
            stage = if (attempt > 0) "Writing another saying\u2026" else "Writing a proverb from ${vs.size} verse${if (vs.size == 1) "" else "s"}\u2026"
            val ai = c0.ai ?: throw Exception("no-ai")
            val raw = ai.raw(WriteHelp.PV_SYS, WriteHelp.pvUser(text, vs), 220) { WriteHelp.parseProverb(it) != null }
            lines = WriteHelp.parseProverb(raw) ?: throw Exception("The AI's answer didn't look right")
        } catch (x: Exception) { error = WriteHelp.errText(x, "Proverb maker") }
    }
    BibleySheet("Proverb maker", { c0.sheet = null }) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
            Text("From " + (if (para.sel) "your selection" else "the paragraph you're in") + ": \u201c" + (if (text.length > 110) text.take(108) + "\u2026" else text) + "\u201d", style = MaterialTheme.typography.bodySmall)
            val ls = lines; val vs = verses
            when {
                error != null -> { Text(error!!, style = MaterialTheme.typography.bodyMedium, color = c.danger, modifier = Modifier.padding(vertical = 8.dp)); if (vs != null) PillButton("Try again", { attempt++ }) }
                ls == null || vs == null -> Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 10.dp)) {
                    CircularProgressIndicator(Modifier.size(18.dp), color = c.gold, strokeWidth = 2.dp); Spacer(Modifier.width(10.dp)); Text(stage, style = MaterialTheme.typography.bodyMedium)
                }
                else -> {
                    BCard(Modifier.padding(vertical = 8.dp)) {
                        ls.forEach { Text(it, style = MaterialTheme.typography.bodyLarge.copy(fontStyle = FontStyle.Italic)) }
                        Text("AI-written saying inspired by these verses \u00b7 not Scripture", style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 6.dp))
                    }
                    vs.forEach { v ->
                        Column(Modifier.fillMaxWidth().clickable { c0.sheet = null; nav.openVerse(com.bibley.feature.notebook.data.Ref(v.b, v.c, v.v)) }.padding(vertical = 4.dp)) {
                            Text(v.ref, style = MaterialTheme.typography.labelMedium, color = c.gold)
                            Text("\u201c" + (if (v.text.length > 150) v.text.take(148) + "\u2026" else v.text) + "\u201d KJV", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PillButton("Regenerate", { attempt++ })
                        PillButton("Copy", { platform.copy(ls.joinToString("\n") + "\n\u2014 AI-written saying inspired by " + vs.joinToString("; ") { it.ref } + " (not Scripture)"); c0.say("Copied") }, icon = NotesIcons.Copy)
                        PillButton("Insert into note", {
                            c0.sheet = null
                            val md = WriteHelp.proverbMd(ls, vs)
                            val at = if (d.body.text == md0) para.end else d.body.text.trimEnd().length
                            d.body = d.body.copy(selection = TextRange(minOf(at, d.body.text.length))); c0.insertBlock(md)
                            c0.say("Proverb added to your note")
                        }, primary = true, icon = NotesIcons.Plus)
                    }
                }
            }
        }
    }
}

/** The web's shareModal(): pick Fellowship friends; they can open the page and edit it live. */
@Composable
private fun ShareSheet(c0: NotebookController) {
    val d = c0.draft ?: return
    val c = Bibley.colors
    var friends by remember { mutableStateOf<List<FsUser>?>(null) }
    var have by remember { mutableStateOf<Set<String>>(emptySet()) }
    var picked by remember { mutableStateOf<Set<String>>(emptySet()) }
    var msg by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) {
        val api = c0.fellowship
        if (api == null || !api.hasAccount()) { c0.sheet = null; c0.say("Sign in to Fellowship to share notes with friends"); return@LaunchedEffect }
        try {
            friends = api.friends()
            d.sharedId?.let { sid -> have = runCatching { api.note(sid).collaborators.map { it.username }.toSet() }.getOrDefault(emptySet()) }
        } catch (e: Exception) { c0.sheet = null; c0.say(e.message ?: "Couldn't load your friends") }
    }
    BibleySheet(if (d.sharedId != null) "Shared page" else "Share this page", { if (!busy) c0.sheet = null }) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
            Text(if (d.sharedId != null) "Everyone listed can open this page in their Notebook and edit it with you, live." else "Friends you pick get a message with an Open in Notebook button, and can edit this page with you live.",
                style = MaterialTheme.typography.bodySmall)
            SectionLabel("Friends")
            val fl = friends
            when {
                fl == null -> CircularProgressIndicator(Modifier.size(18.dp), color = c.gold, strokeWidth = 2.dp)
                fl.isEmpty() -> Text("No friends yet. Add friends in Fellowship.", style = MaterialTheme.typography.bodySmall)
                else -> fl.forEach { u ->
                    val already = u.username in have
                    Row(Modifier.fillMaxWidth().clickable(enabled = !already) { picked = if (u.username in picked) picked - u.username else picked + u.username }.semantics { contentDescription = "Share with ${u.name}" },
                        verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(already || u.username in picked, { if (!already) picked = if (it) picked + u.username else picked - u.username }, enabled = !already, colors = CheckboxDefaults.colors(checkedColor = c.gold))
                        Column { Text(u.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold); Text("@" + u.username + if (already) " \u00b7 already editing" else "", style = MaterialTheme.typography.bodySmall) }
                    }
                }
            }
            Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(msg, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                PillButton(if (d.sharedId != null) "Add" else "Share", {
                    if (busy) return@PillButton
                    busy = true; msg = "Sharing\u2026"
                    scope.launch { val err = c0.shareWith(picked.toList()); busy = false; msg = err ?: "" }
                }, primary = true)
            }
        }
    }
}

/** The web's showPop(): the verse text (KJV), Jump to Chapter, Copy Verse, Insert, and Show beside the note. */
@Composable
private fun VersePopSheet(c0: NotebookController, sh: NbSheet.VersePop, nav: Navigator, platform: NotebookPlatform) {
    val r = sh.ref
    var vs by remember(r) { mutableStateOf<List<Pair<Int, String>>?>(null) }
    var err by remember(r) { mutableStateOf<String?>(null) }
    LaunchedEffect(r) {
        try {
            val all = c0.verses?.chapter("kjv", r.b, r.c) ?: throw Exception("Bible text isn't available")
            val v1 = r.v ?: 1; val v2 = if (r.v != null) (r.ve ?: r.v) else 5
            vs = all.filter { it.first in v1..v2 }
        } catch (e: Exception) { err = "Couldn't load the verse (" + (e.message ?: "").take(80) + ")." }
    }
    val canIns = c0.draft?.let { it.imported == null } == true
    BibleySheet(r.label + " \u00b7 KJV", { c0.sheet = null }) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
            val list = vs
            Text(when {
                err != null -> err!!
                list == null -> "Loading verse\u2026"
                list.isEmpty() -> "That verse isn't in the King James Bible."
                else -> list.joinToString(" ") { (if (list.size > 1) "${it.first} " else "") + it.second } + if (r.v == null) " \u2026" else ""
            }, style = MaterialTheme.typography.bodyMedium)
            Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PillButton("Jump to Chapter", { c0.sheet = null; c0.scope.launch { c0.commitNow(); nav.openVerse(r) } }, primary = true, icon = BibleyIcons.Book)
                PillButton("Copy Verse", { val l = list ?: return@PillButton; if (l.isEmpty()) return@PillButton; platform.copy("\"${l.joinToString(" ") { it.second }}\" \u2014 ${r.label} (KJV)"); c0.say("Copied") }, icon = NotesIcons.Copy)
                if (canIns) PillButton("Insert", {
                    val l = list ?: return@PillButton; if (l.isEmpty()) return@PillButton
                    c0.sheet = null
                    c0.insertBlock(VerseQuotes.quote(l.map { FoundVerse(r.b, r.c, it.first, com.bibley.core.model.Books[r.b].name + " ${r.c}:${it.first}", it.second) }))
                }, icon = NotesIcons.Plus)
            }
            PillButton("Show beside the note", { c0.sheet = null; c0.showInBible(r) }, icon = NotesIcons.BookOpen, modifier = Modifier.padding(top = 8.dp))
        }
    }
}

/** "Note actions" (the web's moreMenu) with every group: writing tools, note tools, organization, export, notebook export, paper. */
@Composable
internal fun NoteMenuSheet(c0: NotebookController, s: NotebookState, nav: Navigator, platform: NotebookPlatform) {
    val d = c0.draft ?: return
    val imp = d.imported != null
    var postLabel by remember { mutableStateOf("Post to Writings") }
    LaunchedEffect(d.id) { d.id?.let { if (c0.writings.client.postedFor(it) != null) postLabel = "Update post in Writings" } }
    val prefs = rememberWritePrefs(c0)
    fun act(block: () -> Unit) { c0.sheet = null; block() }
    val ex = NoteExports(c0, s, platform)
    BibleySheet("Note actions", { c0.sheet = null }) {
        SectionLabel("Note actions")
        LinkRow(NotesIcons.Pin, if (d.pinned) "Unpin note" else "Pin note") { act { c0.togglePin() } }
        LinkRow(NotesIcons.Focus, "Focus mode") { act { c0.focus = true } }
        if (!imp) LinkRow(NotesIcons.Mic, "Voice dictation") { act { c0.dictationOpen = true } }
        if (!imp) LinkRow(NotesIcons.Plus, "New note from a template") { act { c0.sheet = NbSheet.Templates() } }
        if (!imp) {
            SectionLabel("Writing tools")
            LinkRow(NotesIcons.Spark, "Check spelling and grammar") { c0.sheet = NbSheet.Grammar }
            if (prefs.first) LinkRow(NotesIcons.Feedback, "Get feedback") { c0.sheet = NbSheet.Feedback }
            if (prefs.second) LinkRow(NotesIcons.Proverb, "Proverb maker") { c0.sheet = NbSheet.Proverb }
            if (!d.locked) LinkRow(NotesIcons.Share, postLabel) { act { c0.post() } }
        }
        SectionLabel("Note tools")
        if (!imp) LinkRow(NotesIcons.Search, "Find and replace") { c0.sheet = NbSheet.FindReplace }
        if (!imp) LinkRow(NotesIcons.Copy, "Duplicate note") { act { c0.duplicate() } }
        LinkRow(NotesIcons.Speaker, if (c0.speaking) "Stop reading aloud" else "Read note aloud") { act { c0.readAloud() } }
        LinkRow(NotesIcons.Contents, "Table of contents") { c0.sheet = NbSheet.Contents }
        LinkRow(NotesIcons.Open, "More in the web notebook", "Select several notes at once, import a .md or .txt file, text colour, size and font, tables and symbols") {
            act { c0.scope.launch { val id = c0.commitNow(); nav.openWeb(if (id != null && !d.isPage) com.bibley.feature.notebook.WebLinks.note(id) else com.bibley.feature.notebook.WebLinks.studyNotebook()) } }
        }
        if (!imp) {
            SectionLabel("Organization")
            LinkRow(BibleyIcons.Notes, "Move to notebook", s.notebook(d.notebook)?.name ?: "No notebook") { c0.sheet = NbSheet.MoveTo }
            LinkRow(NotesIcons.Tag, "Color label") { c0.sheet = NbSheet.ColorLabel }
            if (d.shared == null && d.id != null) LinkRow(NotesIcons.Lock, if (d.locked) "Remove passcode lock" else "Lock with a passcode") { c0.askLock() }
            LinkRow(NotesIcons.Archive, "Archive note") { act { c0.archive() } }
        }
        SectionLabel("Export & sharing")
        LinkRow(NotesIcons.Download, "Export as Markdown (.md)") { act { ex.markdown() } }
        LinkRow(NotesIcons.Download, "Export as text (.txt)") { act { ex.text() } }
        LinkRow(NotesIcons.Copy, "Copy formatted text") { act { platform.copy(c0.draftText()); c0.say("Copied") } }
        LinkRow(NotesIcons.Print, "Print / Save as PDF") { act { ex.print() } }
        LinkRow(NotesIcons.Share, "Share") { act { platform.share(d.title.text.ifEmpty { "Note" }, c0.draftText()) } }
        LinkRow(NotesIcons.Download, "Export to Word (.docx)") { act { ex.word() } }
        LinkRow(NotesIcons.Image, "Share as verse card image") { act { ex.card() } }
        val listNow = c0.listNow()
        SectionLabel("Notebook export")
        Text("${c0.listTitle} \u00b7 ${listNow.size} ${if (listNow.size == 1) "note" else "notes"}", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 20.dp))
        LinkRow(NotesIcons.Download, "Export notebook as Markdown") { act { ex.notebookMarkdown() } }
        LinkRow(NotesIcons.Download, "Export notebook as text") { act { ex.notebookText() } }
        LinkRow(NotesIcons.Print, "Print notebook") { act { ex.notebookPrint() } }
        SectionLabel("Appearance")
        Segmented(PAPERS, s.paper, { c0.setPaper(it) }, Modifier.padding(horizontal = 18.dp, vertical = 6.dp).fillMaxWidth())
        if (!imp && d.id != null) {
            SectionLabel("Destructive actions")
            LinkRow(NotesIcons.Trash, "Move to Trash", "You can restore it from Trash") { act { c0.askTrash() } }
        }
    }
}

/** bibley_write_v1 {helper, proverb} (Settings > Study & notes), both on by default. */
@Composable
internal fun rememberWritePrefs(c0: NotebookController): Pair<Boolean, Boolean> {
    var p by remember { mutableStateOf(true to true) }
    LaunchedEffect(Unit) {
        val o = com.bibley.feature.notebook.data.obj(c0.repo.kv.get(WriteHelp.KEY))
        fun b(k: String) = (o[k] as? kotlinx.serialization.json.JsonPrimitive)?.content?.toBooleanStrictOrNull() ?: true
        p = b("helper") to b("proverb")
    }
    return p
}

/** The exports of the note menu (the web's download / printHtml / wordNote / imageNote). */
internal class NoteExports(private val c0: NotebookController, private val s: NotebookState, private val platform: NotebookPlatform) {
    private val titleOf: (String, String?) -> String = { id, label -> com.bibley.feature.notebook.data.NoteLinks.resolve(s, c0.purged, id, label).title }
    private val chipTitle: (String, String?) -> String? = { id, label -> s.note(id)?.title?.ifEmpty { "Untitled" } ?: label }

    private fun save(name: String, mime: String, bytes: ByteArray) {
        platform.saveFile(name, mime, bytes) { ok -> if (ok) c0.say("Saved $name") else { platform.shareFile(name, mime, bytes, name) } }
    }

    private fun md(n: com.bibley.feature.notebook.data.StudyNote) = NoteExport.markdown(n.title, s.notebookName(n.notebook), fmtDate(n.updated.takeIf { it > 0 } ?: c0.clock(), c0.clock()), n.body, n.tags,
        if (n.verseText.isNotEmpty() && n.ref0 != null) n.verseText to n.ref0.label else null, titleOf)

    fun markdown() { val n = c0.draftNote() ?: return; save(NoteExport.fileName(n.title, "md"), "text/markdown", md(n).toByteArray()) }
    fun text() { val n = c0.draftNote() ?: return; save(NoteExport.fileName(n.title, "txt"), "text/plain", c0.noteText(n, s).toByteArray()) }
    fun word() { val n = c0.draftNote() ?: return; save(NoteExport.fileName(n.title, "docx"), NoteExport.DOCX_MIME, NoteExport.docx(n.title, n.body, chipTitle)) }

    fun print() {
        val n = c0.draftNote() ?: return
        val html = NoteExport.printPage(n.title.ifEmpty { "Untitled" }, NoteExport.noteHtml(s.notebookName(n.notebook), fmtDate(n.updated, c0.clock()), n.verseText, n.body, chipTitle),
            "Bibley Study Notebook \u00b7 " + fmtToday(c0.clock()))
        if (!platform.print(n.title.ifEmpty { "Untitled" }, html)) c0.say("Printing isn't available here")
    }

    fun card() {
        val n = c0.draftNote() ?: return
        val card = NoteExport.card(n.title, n.body) ?: run { c0.say("This note is empty"); return }
        val png = platform.renderCard(card) ?: run { c0.say("Image export is unavailable here"); return }
        platform.shareFile(NoteExport.fileName(card.title, "png"), "image/png", png, card.title)
    }

    fun notebookMarkdown() {
        val list = c0.listNow(); if (list.isEmpty()) { c0.say("No notes to export"); return }
        val lt = c0.listTitle
        val text = (listOf("# $lt", "") + list.map { md(it).replaceFirst(Regex("^# "), "## ") }).joinToString("\n---\n\n")
        save(NoteExport.fileName(lt, "md"), "text/markdown", text.toByteArray())
    }

    fun notebookText() {
        val list = c0.listNow(); if (list.isEmpty()) { c0.say("No notes to export"); return }
        val lt = c0.listTitle
        val text = (listOf(lt.uppercase(), "") + list.joinToString("\n\n\u2014\u2014\u2014\n\n") { c0.noteText(it, s) }).joinToString("\n")
        save(NoteExport.fileName(lt, "txt"), "text/plain", text.toByteArray())
    }

    fun notebookPrint() {
        val list = c0.listNow(); if (list.isEmpty()) { c0.say("No notes to print"); return }
        val lt = c0.listTitle
        val inner = list.joinToString("<hr>") { n -> "<h2>" + n.title.ifEmpty { "Untitled" }.replace("<", "&lt;") + "</h2>" + NoteExport.noteHtml(s.notebookName(n.notebook), fmtDate(n.updated, c0.clock()), n.verseText, n.body, chipTitle) }
        if (!platform.print(lt, NoteExport.printPage(lt, inner, "Bibley Study Notebook \u00b7 " + fmtToday(c0.clock())))) c0.say("Printing isn't available here")
    }
}
