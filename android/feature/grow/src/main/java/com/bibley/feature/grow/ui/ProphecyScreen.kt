package com.bibley.feature.grow.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.grow.data.AiSearch
import com.bibley.feature.grow.data.Prophecies
import com.bibley.feature.grow.data.Prophecy
import com.bibley.feature.grow.data.Status
import com.bibley.feature.grow.data.VerseSpan
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive

private sealed interface Ai {
    data object Running : Ai
    data class Done(val result: AiSearch) : Ai
}

@Composable
private fun statusColor(s: Status): Color {
    val dark = Bibley.colors.isDark
    return Color(when (s) {
        Status.FULFILLED -> if (dark) 0xFF7FBF8E else 0xFF2F7A43
        Status.PARTLY -> if (dark) 0xFFD9B45F else 0xFF8A6412
        Status.FUTURE -> if (dark) 0xFF86A8E0 else 0xFF2F5AA0
        Status.DIFFER -> if (dark) 0xFFC59AD6 else 0xFF7A4590
    })
}

private fun aiErrorText(e: String) = when (e) {
    "offline" -> "You're offline, so the AI can't be reached."
    "no-ai" -> "The AI engine isn't available here."
    "safety" -> "Bibley showed help options instead of searching. You matter: in the US, call or text 988 any time."
    else -> if (e.contains("offline", ignoreCase = true)) "You're offline, so the AI can't be reached." else "Couldn't reach the AI right now."
}

/** bibley-prophecy.js: the built-in library (works offline), status filters, and AI search with checked references. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProphecyScreen(nav: Navigator, env: GrowEnv, startQuery: String = "", startCat: String = "") {
    var lib by remember { mutableStateOf<Prophecies.Library?>(null) }
    var failed by remember { mutableStateOf(false) }
    var attempt by remember { mutableStateOf(0) }
    var input by remember { mutableStateOf(startQuery) }
    var query by remember { mutableStateOf(startQuery.trim()) }
    var cat by remember { mutableStateOf(startCat) }
    var status by remember { mutableStateOf<Status?>(null) }
    var shown by remember { mutableStateOf(Prophecies.PAGE) }
    var ai by remember { mutableStateOf<Ai?>(null) }
    var aiJob by remember { mutableStateOf<Job?>(null) }
    var notice by remember { mutableStateOf("") }
    val filled = remember { mutableStateMapOf<String, Prophecy>() }
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current

    LaunchedEffect(attempt) {
        failed = false
        try { lib = env.library() } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { failed = true }
    }
    // Typing searches the library at once (after a short pause), as the web does; the AI only on Find.
    LaunchedEffect(input) {
        delay(140)
        val v = input.replace(Regex("\\s+"), " ").trim()
        if (v != query) { query = v; aiJob?.cancel(); ai = null; shown = Prophecies.PAGE; status = null }
    }
    LaunchedEffect(notice) { if (notice.isNotEmpty()) { delay(3000); notice = "" } }

    fun runAi(q: String) {
        aiJob?.cancel()
        ai = Ai.Running
        aiJob = scope.launch {
            val r = env.finder.find(q, lib, env.kjv)
            ai = Ai.Done(r)
            if (r.safety) nav.openWeb("window.BibleySafety&&window.BibleySafety.intercept(" + JsonPrimitive(q).toString() + ")")
        }
    }
    fun search(q: String) {
        val v = q.replace(Regex("\\s+"), " ").trim()
        input = v; query = v; status = null; shown = Prophecies.PAGE; focus.clearFocus()
        if (v.isNotEmpty()) runAi(v) else { aiJob?.cancel(); ai = null }
    }
    LaunchedEffect(lib) { if (lib != null && startQuery.isNotBlank() && ai == null) runAi(startQuery.trim()) }

    val library = lib
    val home = query.isEmpty() && cat.isEmpty()
    val base: List<Prophecy> = remember(library, query, cat) {
        when {
            library == null -> emptyList()
            query.isNotEmpty() -> Prophecies.search(library, query)
            cat.isNotEmpty() -> library.inCategory(cat)
            else -> emptyList()
        }
    }
    val aiResult = (ai as? Ai.Done)?.result?.takeIf { query.isNotEmpty() }
    val aiExtra = aiResult?.results?.filter { r -> r.ai || base.none { it.id == r.id } }.orEmpty()
    fun byStatus(l: List<Prophecy>) = if (status == null) l else l.filter { it.status == status }
    val list = byStatus(base)
    val page = list.take(shown)
    val aiList = byStatus(aiExtra)

    // Verse texts and fulfilment passages load for the rows on screen.
    LaunchedEffect(page.map { it.id }, aiList.map { it.id }) {
        (page + aiList.filter { !it.ai }).forEach { if (it.id !in filled) filled[it.id] = Prophecies.fill(it, env.kjv) }
    }

    fun go(v: VerseSpan) = env.openPassage(nav, v.b, v.c, v.v1)
    fun copy(o: Prophecy) { notice = if (env.copy(Prophecies.copyText(o))) "Copied ${o.p.label}" else "Couldn't copy" }

    GrowPage("Prophecy Finder", { nav.back() }) {
        Column(Modifier.padding(horizontal = 16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    input, { input = it }, Modifier.weight(1f), singleLine = true, textStyle = MaterialTheme.typography.bodyMedium,
                    placeholder = { Text("Topic, person, event or passage", style = MaterialTheme.typography.bodyMedium, color = Bibley.colors.inkSoft) },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { search(input) }),
                )
                Btn("Find", { search(input) }, primary = true)
            }
            if (notice.isNotEmpty()) Soft(notice, Modifier.padding(top = 4.dp))
        }

        if (library == null) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (failed) {
                    Text("Couldn't open the prophecy library.", style = MaterialTheme.typography.titleSmall)
                    Btn("Try again", { attempt++ }, primary = true)
                } else Soft("Opening the prophecy library\u2026")
            }
            return@GrowPage
        }

        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (home) {
                item {
                    Soft("${library.items.size} prophecies in Bibley's library, with where Scripture records them fulfilled. Type to search them instantly (works offline); tap Find to ask the AI for more.")
                }
                item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Prophecies.EXAMPLES.forEach { x -> Chip(x, false, { search(x) }) }
                    }
                }
                item { ListRow("All prophecies", "Every entry in the library", { cat = "all"; status = null; shown = Prophecies.PAGE }, right = "${library.items.size}") }
                items(library.cats.filter { c -> library.items.any { it.cat == c.id } }) { c ->
                    ListRow(c.name, c.desc, { cat = c.id; status = null; shown = Prophecies.PAGE }, right = "${library.items.count { it.cat == c.id }}")
                }
                return@LazyColumn
            }
            if (query.isEmpty()) item {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Btn("\u2039 Categories", { cat = ""; status = null })
                    Text(if (cat == "all") "All prophecies" else library.catName(cat), style = MaterialTheme.typography.titleMedium)
                }
            }
            item {
                val all = base + aiExtra
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Chip("All ${all.size}", status == null, { status = null; shown = Prophecies.PAGE })
                    Status.entries.forEach { s ->
                        val n = all.count { it.status == s }
                        if (n > 0 || status == s) Chip("${s.label} $n", status == s, { status = s; shown = Prophecies.PAGE }, statusColor(s))
                    }
                }
            }
            if (query.isNotEmpty()) item { Eyebrow("In Bibley's library \u2014 ${list.size} " + if (list.size == 1) "match" else "matches") }
            items(page, key = { "lib-" + it.id }) { ProphecyCard(filled[it.id] ?: it, ::go, ::copy) }
            if (list.isEmpty() && query.isNotEmpty()) item {
                Soft("No library entries match \u201c$query\u201d" + (if (status != null) " with this status" else "") + ".")
            }
            if (list.size > page.size) item { Btn("Show more (${list.size - page.size})", { shown += Prophecies.PAGE }) }
            if (query.isNotEmpty()) {
                item { Eyebrow("More from AI search") }
                val state = ai
                when {
                    state == null -> item { Btn("Search with AI for anything the library misses", { env.finder.forget(query); runAi(query) }, primary = true) }
                    state is Ai.Running -> item {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            CircularProgressIndicator(Modifier.size(18.dp), color = Bibley.colors.gold, strokeWidth = 2.dp)
                            Soft("Searching the prophets with AI\u2026")
                        }
                    }
                    aiResult?.error != null -> item {
                        Card {
                            Text(aiErrorText(aiResult.error), style = MaterialTheme.typography.titleSmall)
                            Soft("The library above works offline.")
                            Btn("Try again", { runAi(query) }, primary = true)
                        }
                    }
                    aiExtra.isEmpty() -> item { Soft(if (aiResult?.none == true) "The AI found no prophecies about this." else "The AI found nothing beyond the library.") }
                    else -> {
                        items(aiList, key = { "ai-" + it.id }) { ProphecyCard(if (it.ai) it else filled[it.id] ?: it, ::go, ::copy) }
                        if (aiList.isEmpty()) item { Soft("No AI results with this status.") }
                        item { Soft("Found by AI" + (aiResult?.provider?.let { " ($it)" } ?: "") + "; entries also in the library are shown from the library.") }
                    }
                }
            }
            item {
                Soft("Every reference is checked against the Bible text; verse text from the King James Version. Dates are traditional and approximate." +
                    (if (aiExtra.any { it.ai }) " Speakers, dates and summaries marked AI are written by the AI." else "") +
                    " Christians differ on many prophecies, especially about the end times.")
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ProphecyCard(o: Prophecy, go: (VerseSpan) -> Unit, copy: (Prophecy) -> Unit) {
    val c = Bibley.colors
    Card {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(o.p.label + if (o.p.text.isNotEmpty()) "  KJV" else "", Modifier.weight(1f).clickable { go(o.p) },
                style = MaterialTheme.typography.titleMedium, color = c.gold)
            if (o.ai) Text("AI", style = MaterialTheme.typography.labelMedium)
            Text(o.status.label, style = MaterialTheme.typography.labelMedium, color = statusColor(o.status))
        }
        if (o.who.isNotEmpty()) Soft(o.who)
        if (o.summary.isNotEmpty()) Text(o.summary, style = MaterialTheme.typography.bodyMedium)
        if (o.p.text.isNotEmpty()) Text(o.p.text + if (o.p.more) " \u2026" else "", Modifier.clickable { go(o.p) },
            style = MaterialTheme.typography.bodyMedium, color = c.inkSoft)
        if (o.ful.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Soft(if (o.status == Status.FULFILLED) "Fulfilled in" else "See", Modifier.align(Alignment.CenterVertically))
                o.ful.forEach { r -> Chip(r.label, false, { go(r) }) }
            }
            val first = o.ful.first()
            if (first.text.isNotEmpty()) {
                val t = first.text.replace(Regex("\\s+"), " ").trim()
                Soft((if (t.length > 220) t.take(219).replace(Regex("\\s+\\S*$"), "") + "\u2026" else t) + " \u2014 " + first.label)
            }
        } else Soft(when (o.status) {
            Status.FULFILLED -> if (o.fulRefs.isEmpty()) "Fulfilled in history; no Bible passage records it" else "Fulfilled in " + o.fulRefs.joinToString("; ") { "${it.name} ${it.c}:${it.v1}" }
            Status.FUTURE -> "Still awaited"
            Status.PARTLY -> "Part of it is still awaited"
            Status.DIFFER -> "No fulfillment passage named"
        })
        if (o.endTimes && o.status != Status.FULFILLED) Soft("Christians read the timing and details of this differently.")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Btn("Open", { go(o.p) }, primary = true)
            Btn("Copy", { copy(o) })
        }
    }
}
