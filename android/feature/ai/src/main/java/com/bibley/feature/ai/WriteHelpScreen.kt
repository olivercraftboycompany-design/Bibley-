package com.bibley.feature.ai

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts

/** What the writing helper needs from outside. */
class WriteHost(
    val ai: TextAi,
    val prefs: WritePrefs,
    /** KJV text of b c:v1-v2, or null when the reference doesn't exist. */
    val kjv: suspend (WRef) -> String?,
    /** KJV keyword search: verses that contain [word]. */
    val search: suspend (String) -> List<WRef>,
    /** The reader's version (the web's readerVersion()) and its text for a reference. */
    val readerVersion: suspend () -> String,
    val textIn: suspend (String, WRef) -> String,
    val openRef: (WRef) -> Unit,
    /** Set when an editor opened the helper and takes text back (the web's opts.onInsert); it also leaves the helper. */
    val onInsert: ((String) -> Unit)? = null,
)

enum class WriteMode { FEEDBACK, PROVERB }

/** bibley-writehelp.js feedback() / proverb() as a native screen, route [AiRoutes.WRITE]. */
@Composable
fun WriteHelpScreen(mode: WriteMode, text: String, title: String?, selection: Boolean, where: String, host: WriteHost, onBack: () -> Unit) {
    val col = Bibley.colors
    var prefs by remember { mutableStateOf<Pair<Boolean, Boolean>?>(null) }
    LaunchedEffect(Unit) { prefs = host.prefs.get() }
    Column(Modifier.fillMaxSize().background(col.background)) {
        ScreenHeader(if (mode == WriteMode.FEEDBACK) "Writing helper" else "Proverb maker", onBack,
            trailing = { androidx.compose.material3.Icon(if (mode == WriteMode.FEEDBACK) Ic2.Feedback else Ic2.Proverb, null, tint = col.gold) })
        val p = prefs
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            when {
                p == null -> Loading()
                mode == WriteMode.FEEDBACK && !p.first -> AiCard { Muted("Writing helper is off (Settings > Study & notes)") }
                mode == WriteMode.PROVERB && !p.second -> AiCard { Muted("Proverb maker is off (Settings > Study & notes)") }
                mode == WriteMode.FEEDBACK -> FeedbackBody(text, title, selection, where, host, onBack)
                else -> ProverbBody(text, selection, host, onBack)
            }
        }
    }
}

@Composable
private fun FeedbackBody(raw: String, title: String?, selection: Boolean, where: String, host: WriteHost, onBack: () -> Unit) {
    val col = Bibley.colors
    val clip = LocalClipboardManager.current
    val plain = remember(raw) { WriteHelp.plain(raw) }
    if (plain.replace(Regex("\\s"), "").length < 20) { AiCard { Muted("Write a few sentences first, then Get feedback") }; return }
    val cut = plain.length > WriteHelp.MAX_FB
    val text = if (cut) plain.take(WriteHelp.MAX_FB) else plain
    val what = if (where == "writings") "writing" else "note"
    var kind by remember { mutableStateOf("general") }
    val cache = remember { mutableStateMapOf<String, Feedback>() }
    var err by remember { mutableStateOf<String?>(null) }
    var run by remember { mutableIntStateOf(0) }
    var copied by remember { mutableStateOf(false) }

    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        WriteHelp.KINDS.forEach { (k, l) -> Pill(l, k == kind, { if (kind != k) { kind = k; err = null } }, Modifier.testTag("fb-$k")) }
    }
    Muted((if (selection) "Feedback on your selection" else "Feedback on the whole $what") + (if (cut) " (first ${"%,d".format(WriteHelp.MAX_FB)} characters)" else "") +
        ". Suggestions only: your text isn\u2019t changed.")
    LaunchedEffect(kind, run) {
        if (cache[kind] != null) return@LaunchedEffect
        err = null
        try {
            val r = host.ai.ask(WriteHelp.FB_SYS, WriteHelp.fbUser(text, kind, title), 700) { WriteHelp.parseFeedback(it).ok }
            val fb = WriteHelp.parseFeedback(r.text)
            if (!fb.ok) throw IllegalStateException("The AI's answer didn't look right")
            val checked = fb.scripture.mapNotNull { s -> host.kjv(s.ref)?.let { t -> s.copy(ref = s.ref.copy(text = t)) } }
            cache[kind] = fb.copy(scripture = checked, by = r.by)
        } catch (e: SafetyStop) { err = e.message } catch (e: Exception) { err = WriteHelp.errText(e, "The writing helper") }
    }
    val fb = cache[kind]
    when {
        err != null -> FailCard(err!!) { cache.remove(kind); err = null; run++ }
        fb == null -> Loading("Reading your $what\u2026")
        else -> {
            AiCard(Modifier.testTag("fb-overall")) { Eyebrow("Overall"); Text(fb.overall, style = MaterialTheme.typography.bodyMedium) }
            if (fb.unclear.isNotEmpty()) AiCard { Eyebrow("What\u2019s unclear or weak"); fb.unclear.forEach { Text("\u2022 $it", style = MaterialTheme.typography.bodyMedium) } }
            if (fb.suggestions.isNotEmpty()) AiCard {
                Eyebrow("Suggestions")
                fb.suggestions.forEach { s ->
                    Text("\u2022 $s", style = MaterialTheme.typography.bodyMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        SmallButton("Copy", { clip.setText(AnnotatedString(s)); copied = true }, icon = Ic2.Copy)
                        host.onInsert?.let { ins -> SmallButton("Insert", { ins("> [!NOTE] Suggestion: " + s.replace(Regex("\\n+"), " ")) }) }
                    }
                }
            }
            if (fb.scripture.isNotEmpty()) AiCard {
                Eyebrow("Scripture alignment")
                fb.scripture.forEach { s ->
                    Column(Modifier.fillMaxWidth().padding(vertical = 4.dp).testTag("fb-verse")) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(if (s.how == "challenges") "Challenges" else "Supports", style = MaterialTheme.typography.labelMedium,
                                color = if (s.how == "challenges") col.danger else col.gold)
                            Text(s.ref.label, style = MaterialTheme.typography.titleSmall, color = col.gold)
                        }
                        if (s.why.isNotEmpty()) Text(s.why, style = MaterialTheme.typography.bodySmall.copy(fontStyle = FontStyle.Italic))
                        Text("\u201c" + (if (s.ref.text.length > 170) s.ref.text.take(168) + "\u2026" else s.ref.text) + "\u201d KJV", style = MaterialTheme.typography.bodySmall)
                        SmallButton("Open ${s.ref.label}", { host.openRef(s.ref) })
                    }
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Muted(fb.by + " \u00b7 AI opinion, not a final word", Modifier.weight(1f))
                SmallButton("Ask again", { cache.remove(kind); run++ }, icon = Ic2.Redo)
            }
            if (copied) Muted("Copied")
        }
    }
}

@Composable
private fun ProverbBody(raw: String, selection: Boolean, host: WriteHost, onBack: () -> Unit) {
    val clip = LocalClipboardManager.current
    val para0 = remember(raw) { WriteHelp.plain(raw) }
    if (para0.replace(Regex("\\s"), "").length < 12) { AiCard { Muted("Write a paragraph first (or select some text), then tap Proverb") }; return }
    val para = para0.take(WriteHelp.MAX_PARA)
    var verses by remember { mutableStateOf<List<WRef>?>(null) }
    var lines by remember { mutableStateOf<List<String>?>(null) }
    var by by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var stage by remember { mutableStateOf("") }
    var run by remember { mutableIntStateOf(0) }
    var version by remember { mutableStateOf("kjv") }
    var copied by remember { mutableStateOf(false) }

    Muted("From " + (if (selection) "your selection" else "the paragraph you're in") + ": \u201c" + (if (para.length > 110) para.take(108) + "\u2026" else para) + "\u201d")
    LaunchedEffect(run) {
        err = null; lines = null
        try {
            WriteHelp.requireSafe(para)
            if (verses == null) {
                stage = "Finding related verses\u2026"
                val found = LinkedHashMap<String, WRef>()
                for (w in WriteHelp.keywords(para)) {
                    host.search(w).take(3).forEach { r -> if (found.size < 6) found.putIfAbsent("${r.b}.${r.c}.${r.v1}", r) }
                    if (found.size >= 6) break
                }
                if (found.isEmpty()) throw NoVerses()
                version = host.readerVersion()
                verses = found.values.map { if (version == "kjv") it else it.copy(shown = host.textIn(version, it)) }
            }
            val vs = verses!!
            stage = if (run > 0) "Writing another saying\u2026" else "Writing a proverb from ${vs.size} verse${if (vs.size == 1) "" else "s"}\u2026"
            val r = host.ai.ask(WriteHelp.PV_SYS, WriteHelp.pvUser(para, vs), 220) { WriteHelp.parseProverb(it) != null }
            lines = WriteHelp.parseProverb(r.text) ?: throw IllegalStateException("The AI's answer didn't look right")
            by = r.by
        } catch (e: NoVerses) {
            err = "Couldn't find verses related to this paragraph. Try a paragraph with a clearer theme, or select a few sentences."
        } catch (e: SafetyStop) { err = e.message } catch (e: Exception) { err = WriteHelp.errText(e, "Proverb maker") }
    }
    val l = lines; val vs = verses
    when {
        err != null -> FailCard(err!!, if (err!!.startsWith("Couldn't find verses")) null else ({ run++; Unit }))
        l == null || vs == null -> Loading(stage.ifEmpty { "Finding related verses\u2026" })
        else -> {
            AiCard(Modifier.testTag("proverb")) {
                l.forEach { Text(it, style = MaterialTheme.typography.bodyLarge.copy(fontFamily = BibleyFonts.Fraunces, fontStyle = FontStyle.Italic)) }
                Muted("AI-written saying inspired by these verses \u00b7 not Scripture")
            }
            val vl = if (version == "kjv") "KJV" else version.uppercase()
            vs.forEach { v ->
                val t = v.shown.ifEmpty { v.text }
                RefRow(v.label, "\u201c" + (if (t.length > 150) t.take(148) + "\u2026" else t) + "\u201d " + vl) { host.openRef(v) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                SmallButton("Regenerate", { run++ }, icon = Ic2.Redo)
                SmallButton("Copy", { clip.setText(AnnotatedString(WriteHelp.proverbCopy(l, vs))); copied = true }, icon = Ic2.Copy)
                host.onInsert?.let { ins -> SmallButton("Insert into note", { ins(WriteHelp.proverbMd(l, vs)) }, primary = true) }
            }
            Muted(by + if (copied) " \u00b7 Copied" else "")
        }
    }
}

private class NoVerses : Exception("noverses")
