package com.bibley.feature.ai

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import kotlinx.coroutines.launch

enum class StudyTool(val web: String, val title: String) {
    WORDS("words", "Word study"), XREF("xref", "Cross-references"), FATHERS("fathers", "Fathers"), COMMENTARY("comm", "Commentary");
    companion object { fun of(s: String?) = entries.firstOrNull { it.web == s } ?: XREF }
}

/** What the study tools need from outside: verse previews, the reader, the Fathers library, the word card. */
class StudyHost(
    val data: StudyData,
    val prefs: StudyPrefs,
    val verseText: suspend (version: String, b: Int, c: Int, v: Int) -> String,
    val openRef: (b: Int, c: Int, v: Int) -> Unit,
    val openFather: (FatherCite) -> Unit,
    /** The web's version picker for "Open in KJV" (word study needs the KJV). */
    val openInKjv: (StudyVerse) -> Unit,
)

/** Study tools for one verse (the web's study sheets), route [AiRoutes.STUDY]. */
@Composable
fun StudyToolsScreen(tool: StudyTool, verse: StudyVerse, host: StudyHost, onBack: () -> Unit) {
    var t by remember { mutableStateOf(tool) }
    val title = when (t) { StudyTool.COMMENTARY -> refOf(verse.bookIdx, verse.chapter) + " \u00b7 Commentary"; else -> verse.ref + " \u00b7 " + t.title }
    Column(Modifier.fillMaxSize().background(Bibley.colors.background)) {
        ScreenHeader(title, onBack)
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 14.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            StudyTool.entries.forEach { x -> Pill(x.title, x == t, { t = x }, Modifier.testTag("tool-${x.web}")) }
        }
        when (t) {
            StudyTool.WORDS -> WordStudy(verse, host)
            StudyTool.XREF -> Xrefs(verse, host)
            StudyTool.FATHERS -> FathersOnVerse(verse, host)
            StudyTool.COMMENTARY -> Commentary(verse, host)
        }
    }
}

private sealed interface Load<out T> { data object Busy : Load<Nothing>; data class Ok<T>(val v: T) : Load<T>; data class Off(val why: String) : Load<Nothing>; data class Fail(val why: String) : Load<Nothing> }

@Composable
private fun <T> loader(key: Any, block: suspend () -> Load<T>): Pair<Load<T>, () -> Unit> {
    var state by remember(key) { mutableStateOf<Load<T>>(Load.Busy) }
    var tick by remember(key) { mutableIntStateOf(0) }
    LaunchedEffect(key, tick) {
        state = Load.Busy
        state = try { block() } catch (e: Exception) { Load.Fail("Couldn't load this. Check your connection and try again.") }
    }
    return state to { tick++ }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WordStudy(v: StudyVerse, host: StudyHost) {
    val col = Bibley.colors
    if (!v.version.equals("kjv", true)) {
        Column(Modifier.padding(14.dp)) {
            AiCard {
                Text("Open in KJV to study words", style = MaterialTheme.typography.titleSmall)
                Muted("Word study uses the King James Version, where every word is linked to the Greek or Hebrew word behind it (Strong's numbers).")
                SmallButton("Open in KJV", { host.openInKjv(v) }, primary = true)
            }
        }
        return
    }
    val (st, retry) = loader(v) {
        if (!host.prefs.get().words) Load.Off("Word study is turned off in Settings") else host.data.wordVerse(v)?.let { Load.Ok(StudyText.tagged(it)) } ?: Load.Off("No word data for this verse.")
    }
    var picked by remember(v) { mutableStateOf<TaggedPiece?>(null) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        when (val s = st) {
            Load.Busy -> item { Loading() }
            is Load.Off -> item { AiCard { Muted(s.why) } }
            is Load.Fail -> item { FailCard(s.why, retry) }
            is Load.Ok -> {
                val pre = if (v.bookIdx < 39) "H" else "G"
                item {
                    Eyebrow("KJV \u00b7 tap a word")
                    FlowRow(Modifier.padding(top = 6.dp).testTag("word-verse")) {
                        s.v.forEach { p ->
                            // Plain text is split into words so the line wraps between words, not as one block.
                            if (p.nums.isEmpty()) Regex("\\S+\\s*|\\s+").findAll(p.text).forEach { w ->
                                Text(w.value, style = MaterialTheme.typography.bodyLarge.copy(fontFamily = BibleyFonts.SourceSerif))
                            }
                            else Text(p.text, style = MaterialTheme.typography.bodyLarge.copy(fontFamily = BibleyFonts.SourceSerif,
                                textDecoration = TextDecoration.Underline, fontWeight = if (picked == p) FontWeight.Bold else FontWeight.Normal),
                                color = if (picked == p) col.gold else col.ink, modifier = Modifier.clickable { picked = p }.testTag("word"))
                        }
                    }
                }
                val p = picked
                if (p == null) item { Muted("Tap an underlined word to see the ${if (pre == "H") "Hebrew" else "Greek"} word behind it.") }
                else items(p.nums) { n -> WordCard(pre, n, p.text.trim(), v, host) }
                item { Credit(StudyText.WORD_CREDIT) }
            }
        }
    }
}

/** bibley-studytools.js wordCard + wireConc: the dictionary entry and the other verses it appears in. */
@Composable
internal fun WordCard(pre: String, n: Int, word: String, here: StudyVerse?, host: StudyHost) {
    val col = Bibley.colors
    val (st, retry) = loader(pre + n) { Load.Ok(host.data.lex(pre, n) to host.data.conc(pre, n)) }
    when (val s = st) {
        Load.Busy -> Loading("Looking it up\u2026")
        is Load.Fail -> FailCard(s.why, retry)
        is Load.Off -> {}
        is Load.Ok -> {
            val (lex, conc) = s.v
            val id = pre + n
            if (lex == null) { AiCard { Text("$id isn't in the dictionary.") }; return }
            AiCard(Modifier.testTag("word-card")) {
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text(lex.lemma, style = MaterialTheme.typography.headlineSmall.copy(fontSize = 26.sp))
                    Text(id, style = MaterialTheme.typography.labelSmall, color = col.inkSoft)
                }
                Text(buildAnnotatedString {
                    withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(if (pre == "G") StudyText.greekXlit(lex.translit) else lex.translit) }
                    withStyle(SpanStyle(color = col.inkSoft)) {
                        if (lex.pron.isNotEmpty()) append(" (${lex.pron})")
                        append(" \u00b7 " + (if (pre == "H") "Hebrew" else "Greek") + if (word.isNotEmpty()) " for \u201c$word\u201d" else "")
                    }
                }, style = MaterialTheme.typography.bodyMedium)
                if (lex.def.isNotEmpty()) Text(lex.def, style = MaterialTheme.typography.bodyMedium)
                if (lex.kjv.isNotEmpty()) Text(buildAnnotatedString { withStyle(SpanStyle(color = col.inkSoft)) { append("KJV renders it ") }; append(lex.kjv) }, style = MaterialTheme.typography.bodySmall)
                if (lex.der.isNotEmpty()) Muted(lex.der)
                val verses = conc?.verseIds.orEmpty()
                Text(if (conc != null && conc.count > 0) "Appears ${conc.count} time${if (conc.count == 1) "" else "s"} in ${verses.size} verse${if (verses.size == 1) "" else "s"} of the KJV" else "Not found elsewhere in the KJV",
                    style = MaterialTheme.typography.labelMedium, color = col.gold)
                val hereId = here?.let { (it.bookIdx + 1) * 1_000_000 + it.chapter * 1000 + it.verse }
                val others = verses.filter { it != hereId }
                if (others.isNotEmpty()) ConcList(others, host)
            }
        }
    }
}

@Composable
private fun ConcList(ids: List<Int>, host: StudyHost) {
    var shown by remember(ids) { mutableIntStateOf(minOf(25, ids.size)) }
    val previews = remember(ids) { mutableStateMapOf<Int, String>() }
    LaunchedEffect(ids, shown) {
        ids.take(shown).forEach { n -> if (n !in previews) { val (b, c, v) = StudyText.vidRef(n); previews[n] = host.verseText("kjv", b, c, v) } }
    }
    Eyebrow("Other verses", Modifier.padding(top = 6.dp))
    ids.take(shown).forEach { n ->
        val (b, c, v) = StudyText.vidRef(n)
        RefRow(refOf(b, c, v), previews[n] ?: "\u2026") { host.openRef(b, c, v) }
    }
    if (shown < ids.size) SmallButton("Show more (${ids.size - shown} left)", { shown = minOf(ids.size, shown + 25) })
}

@Composable
internal fun RefRow(label: String, preview: String, onClick: () -> Unit) {
    Column(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 6.dp).testTag("ref-row")) {
        Text(label, style = MaterialTheme.typography.titleSmall, color = Bibley.colors.gold)
        if (preview.isNotEmpty()) Text(preview, style = MaterialTheme.typography.bodySmall, maxLines = 3)
    }
}

@Composable
private fun Xrefs(v: StudyVerse, host: StudyHost) {
    val version = v.version
    val (st, retry) = loader(v) { if (!host.prefs.get().xref) Load.Off("Cross-references are turned off in Settings") else Load.Ok(host.data.xrefs(v)) }
    val previews = remember(v) { mutableStateMapOf<Int, String>() }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        when (val s = st) {
            Load.Busy -> item { Loading() }
            is Load.Off -> item { AiCard { Muted(s.why) } }
            is Load.Fail -> item { FailCard(s.why, retry) }
            is Load.Ok -> {
                if (s.v.isEmpty()) item { AiCard { Muted("No cross-references for this verse.") } }
                else {
                    item { Eyebrow("${s.v.size} related verse${if (s.v.size == 1) "" else "s"} \u00b7 most relevant first") }
                    items(s.v.size) { i ->
                        val x = s.v[i]
                        LaunchedEffect(x) {
                            if (i !in previews) {
                                var t = host.verseText(version, x.b, x.c, x.v)
                                if (x.v2 > x.v) { for (n in x.v + 1..minOf(x.v2, x.v + 2)) t += " " + host.verseText(version, x.b, x.c, n); if (x.v2 > x.v + 2) t += " \u2026" }
                                previews[i] = t
                            }
                        }
                        RefRow(x.label, previews[i] ?: "\u2026") { host.openRef(x.b, x.c, x.v) }
                    }
                }
                item { Credit(StudyText.XREF_CREDIT) }
            }
        }
    }
}

@Composable
private fun FathersOnVerse(v: StudyVerse, host: StudyHost) {
    val (st, retry) = loader(v) {
        val p = host.prefs.get(); val (fa, su) = host.prefs.library()
        if (!p.fathers || (!fa && !su)) Load.Off("Fathers on this verse is turned off in Settings")
        else { val (list, more) = host.data.fathers(v, fa, su); Load.Ok(Triple(list, more, host.data.fatherWorks())) }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        when (val s = st) {
            Load.Busy -> item { Loading() }
            is Load.Off -> item { AiCard { Muted(s.why) } }
            is Load.Fail -> item { FailCard(s.why, retry) }
            is Load.Ok -> {
                val (list, more, works) = s.v
                if (list.isEmpty()) item {
                    AiCard {
                        Text("No passage in the library quotes ${v.ref} by reference.")
                        Muted("Bibley looks for places where a father or Aquinas cites this exact verse. Try a nearby verse, or the Commentary.")
                    }
                } else {
                    item { Eyebrow("${list.size}${if (more > list.size) " of $more" else ""} passage${if (list.size == 1) "" else "s"} citing this verse") }
                    if (v.bookIdx == 18) item { Muted("Some writers number the Psalms by the old Greek and Latin Psalter, so a citation can be one psalm or verse off.") }
                    items(list) { f ->
                        val (who, what) = if (f.kind == "f") (works[f.work] ?: ("Church Father" to f.work)) else ("Thomas Aquinas" to "Summa ${f.part}, Q. ${f.question}, Art. ${f.article}")
                        AiCard(Modifier.testTag("father-cite"), onClick = { host.openFather(f) }) {
                            Text(who, style = MaterialTheme.typography.titleSmall)
                            Muted(what)
                            Text(f.excerpt, style = MaterialTheme.typography.bodySmall, maxLines = 6)
                        }
                    }
                }
                item { Credit(StudyText.FATHERS_CREDIT) }
            }
        }
    }
}

@Composable
private fun Commentary(v: StudyVerse, host: StudyHost) {
    val col = Bibley.colors
    var src by remember { mutableStateOf("mh") }
    var b by remember(v) { mutableIntStateOf(v.bookIdx) }
    var c by remember(v) { mutableIntStateOf(v.chapter) }
    val (st, retry) = loader(Triple(src, b, c)) {
        if (!host.prefs.get().comm) Load.Off("Commentaries are turned off in Settings") else host.data.commentary(src, b, c)?.let { Load.Ok(it) } ?: Load.Fail("Couldn't load this.")
    }
    val scope = rememberCoroutineScope()
    val S = StudyText.COMM.getValue(src)
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                StudyText.COMM.forEach { (k, x) -> Pill(x.second, k == src, { src = k }, Modifier.testTag("comm-$k")) }
            }
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                SmallButton("\u2039 Previous", {
                    scope.launch { if (c > 1) c-- else if (b > 0) { b--; c = Books[b].chapters } }
                }, enabled = !(b == 0 && c == 1))
                Text(refOf(b, c), style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(top = 6.dp))
                SmallButton("Next \u203a", {
                    scope.launch { if (c < Books[b].chapters) c++ else if (b < Books.all.size - 1) { b++; c = 1 } }
                }, enabled = !(b == Books.all.size - 1 && c == Books[b].chapters))
            }
        }
        when (val s = st) {
            Load.Busy -> item { Loading() }
            is Load.Off -> item { AiCard { Muted(s.why) } }
            is Load.Fail -> item { FailCard(s.why, retry) }
            is Load.Ok -> {
                val ch = s.v
                if (ch.intro.isNotEmpty()) item { AiCard { Eyebrow("About ${Books[b].displayName}"); ch.intro.forEach { Text(it, style = MaterialTheme.typography.bodyMedium) } } }
                if (ch.sections.isEmpty()) item { AiCard { Muted("${S.second} has no separate notes on ${refOf(b, c)}" + if (src == "mh") "; it covers this chapter together with the chapters around it." else ".") } }
                if (ch.outline.isNotEmpty()) item {
                    AiCard { Eyebrow("Chapter outline"); ch.outline.forEach { (t, r) -> Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text(t, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f)); if (r.isNotEmpty()) Text(r, style = MaterialTheme.typography.labelMedium, color = col.gold) } } }
                }
                items(ch.sections) { sec ->
                    val here = b == v.bookIdx && c == v.chapter && v.verse in sec.v1..maxOf(sec.v1, sec.v2) && sec.v1 > 0
                    Column(Modifier.fillMaxWidth().background(if (here) col.gold.copy(alpha = 0.10f) else col.background, RoundedCornerShape(16.dp)).padding(6.dp).testTag("comm-section")) {
                        Text(sec.head, style = MaterialTheme.typography.titleSmall, color = col.gold, modifier = Modifier.clickable { host.openRef(b, c, maxOf(1, sec.v1)) })
                        sec.paras.forEach { p ->
                            when (p) {
                                is CommPara.Head -> Text(p.t, style = MaterialTheme.typography.titleSmall)
                                is CommPara.Bold -> Text(buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(p.b) }; append(" " + p.t) }, style = MaterialTheme.typography.bodyMedium)
                                is CommPara.Text -> Text(p.t, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    }
                }
                item { Credit(S.third) }
            }
        }
    }
}
