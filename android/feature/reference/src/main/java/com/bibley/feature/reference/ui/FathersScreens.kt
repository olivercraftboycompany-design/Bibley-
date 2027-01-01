package com.bibley.feature.reference.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.RefRoutes
import com.bibley.feature.reference.data.FathersLibrary
import com.bibley.feature.reference.data.FathersLibrary.Para
import com.bibley.feature.reference.data.FathersStore
import com.bibley.feature.reference.refGraph
import kotlinx.coroutines.launch

/** Loads the three library indexes, then draws [body]; shows the web's "Could not open the library" with retry. */
@Composable
private fun WithIndex(title: String, nav: Navigator, body: LazyListScope.(FathersLibrary.Index) -> Unit) {
    val g = refGraph()
    val (st, retry) = load("fathers-index") { g.fathers.index() }
    RefScreen(title, nav) {
        RefList {
            when (st) {
                Load.Loading -> item { Opening("Opening the library\u2026") }
                is Load.Failed -> item { Failed("the library", retry) }
                is Load.Ready -> body(st.value)
            }
        }
    }
}

private fun go(nav: Navigator, h: FathersLibrary.Hit) = when (h) {
    is FathersLibrary.Hit.FatherHit -> nav.open(RefRoutes.FATHERS_FATHER, mapOf("f" to h.id))
    is FathersLibrary.Hit.WorkHit -> nav.open(RefRoutes.FATHERS_WORK, mapOf("w" to h.id))
    is FathersLibrary.Hit.ReadHit -> nav.open(RefRoutes.FATHERS_READ, mapOf("w" to h.id, "s" to h.s.toString()))
    is FathersLibrary.Hit.QuestionHit -> nav.open(RefRoutes.FATHERS_QUESTION, mapOf("p" to h.p, "q" to h.q))
    is FathersLibrary.Hit.ArticleHit -> nav.open(RefRoutes.FATHERS_ARTICLE, mapOf("p" to h.p, "q" to h.q, "a" to h.a.toString()))
}

@Composable
fun FathersHomeScreen(nav: Navigator) {
    val g = refGraph()
    val shelves by g.fathersStore.observeShelves().collectAsState(true to true)
    val last by g.fathersStore.observeLast().collectAsState(null)
    val (fOn, sOn) = shelves
    val label = when { fOn && sOn -> "Church Fathers & Summa"; fOn -> "Church Fathers"; else -> "Summa Theologica" }
    var q by rememberSaveable { mutableStateOf("") }
    val dq = rememberDebounced(q, 150)
    WithIndex(label, nav) { ix ->
        item {
            Column {
                Eyebrow("Historic writings")
                Text(label, style = MaterialTheme.typography.headlineMedium)
                Muted((if (fOn) "The great teachers of the early church, in their own words" else "") + (if (fOn && sOn) ", and " else "") +
                    (if (sOn) "St. Thomas Aquinas's Summa Theologica, complete" else "") + ". Public-domain translations; not Scripture.")
            }
        }
        last?.let { l -> item { ContinueRow(ix, l, nav) } }
        item { SearchBox(q, if (sOn) "Search, or try I q2 a3" else "Search fathers, works, chapters", { q = it }) }
        if (dq.isNotBlank()) {
            val hits = FathersLibrary.search(ix, dq).filter { h ->
                val summa = h is FathersLibrary.Hit.QuestionHit || h is FathersLibrary.Hit.ArticleHit || ((h as? FathersLibrary.Hit.WorkHit)?.id ?: (h as? FathersLibrary.Hit.ReadHit)?.id).orEmpty().startsWith("catena-")
                if (summa) sOn else fOn
            }
            if (hits.isEmpty()) item { Empty(null, "Nothing matches \u201c${dq.trim()}\u201d.") }
            items(hits.take(FathersLibrary.LIMIT)) { h -> ItemRow(h.title, h.sub, leading = { Portrait(h.img, h.title, 36.dp) }) { go(nav, h) } }
            if (hits.size > FathersLibrary.LIMIT) item { Muted("Showing the first ${FathersLibrary.LIMIT} matches. Add a word to narrow it down.") }
        } else {
            if (fOn) {
                item {
                    Column {
                        Text("Church Fathers", style = MaterialTheme.typography.headlineSmall, modifier = Modifier.padding(top = 10.dp))
                        Muted("${ix.fathers.size} fathers \u00b7 ${ix.totalWorks} works")
                        Muted("Bishops, teachers and martyrs of the first eight centuries, from Justin Martyr to John of Damascus.")
                    }
                }
                items(ix.fathers, key = { it.id }) { f ->
                    ItemRow(f.name, f.dates + " \u00b7 " + f.works.size + if (f.works.size == 1) " work" else " works", leading = { Portrait(f.img, f.name, 48.dp) }) {
                        nav.open(RefRoutes.FATHERS_FATHER, mapOf("f" to f.id))
                    }
                }
            }
            if (sOn) {
                item {
                    Column(Modifier.padding(top = 10.dp)) {
                        Text("Summa Theologica", style = MaterialTheme.typography.headlineSmall)
                        Spacer(Modifier.height(8.dp))
                        Card {
                            Row {
                                Portrait("portrait-aquinas.jpg", "Thomas Aquinas", 64.dp)
                                Spacer(Modifier.width(12.dp))
                                Column {
                                    Text("St. Thomas Aquinas", style = MaterialTheme.typography.titleMedium)
                                    Muted("1225\u20131274 \u00b7 Naples, Paris and Rome")
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                            Text("A Dominican friar and teacher at Paris. His Summa Theologica (1265\u20131274) works through Christian teaching in questions: each article states the objections, a text \"on the contrary\", Thomas's answer, and replies to each objection. He died before finishing it; the Supplement was completed by his students from his earlier writings.",
                                style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
                items(ix.parts, key = { "p-" + it.id }) { p ->
                    ItemRow(p.name, "${p.latin} \u00b7 ${p.questions.size} questions \u00b7 ${p.questions.sumOf { it.articles.size }} articles", leading = { IdBadge(p.id) }) {
                        nav.open(RefRoutes.FATHERS_PART, mapOf("p" to p.id))
                    }
                }
                item { Column { Eyebrow("Catena Aurea \u00b7 the Golden Chain"); Muted(ix.catenaIntro) } }
                items(ix.catena, key = { it.id }) { w ->
                    ItemRow(w.title, "${w.sections.size} chapters \u00b7 verse by verse", leading = { IdBadge(mapOf("Matthew" to "Mt", "Mark" to "Mk", "Luke" to "Lk", "John" to "Jn")[w.gospel] ?: w.gospel.take(2)) }) {
                        nav.open(RefRoutes.FATHERS_WORK, mapOf("w" to w.id))
                    }
                }
            }
            item { RefButton("Sources & image credits") { nav.open(RefRoutes.FATHERS_CREDITS) } }
        }
    }
}

@Composable
private fun IdBadge(text: String) {
    Text(text, Modifier.width(52.dp), fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp, color = Bibley.colors.gold, fontWeight = FontWeight.SemiBold)
}

@Composable
private fun ContinueRow(ix: FathersLibrary.Index, l: FathersStore.Last, nav: Navigator) {
    when (l) {
        is FathersStore.Last.Work -> {
            val (w, f) = ix.work(l.w) ?: return
            if (l.s !in w.sections.indices) return
            ItemRow(w.title, "Continue reading \u00b7 " + w.sections[l.s].first, leading = { Portrait(f.img, f.name, 40.dp) }) {
                nav.open(RefRoutes.FATHERS_READ, mapOf("w" to w.id, "s" to l.s.toString()))
            }
        }
        is FathersStore.Last.Summa -> {
            val p = ix.part(l.p) ?: return
            val q = p.questions.getOrNull(p.index(l.q)) ?: return
            ItemRow("Summa ${p.id}, Q. ${q.id}, Art. ${l.a + 1}", "Continue reading \u00b7 " + q.articles.getOrElse(l.a) { "" }, leading = { Portrait("portrait-aquinas.jpg", "Thomas Aquinas", 40.dp) }) {
                nav.open(RefRoutes.FATHERS_ARTICLE, mapOf("p" to p.id, "q" to q.id, "a" to l.a.toString()))
            }
        }
    }
}

@Composable
fun FathersFatherScreen(nav: Navigator, id: String) {
    val open = remember { mutableStateMapOf<String, Boolean>() }
    WithIndex("Church Fathers", nav) { ix ->
        val f = ix.father(id)
        if (f == null) { item { Empty(null, "Not in the library.") }; return@WithIndex }
        item {
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(bottom = 4.dp)) {
                Portrait(f.img, "Portrait of " + f.name, 112.dp)
                Spacer(Modifier.height(8.dp))
                Eyebrow("Church Fathers")
                Text(f.name, style = MaterialTheme.typography.headlineMedium)
                Muted(f.dates + " \u00b7 " + f.place)
            }
        }
        item { Card { Text(f.intro, style = MaterialTheme.typography.bodyMedium) } }
        if (f.cats.isEmpty()) {
            item { Eyebrow(if (f.works.size == 1) "Work" else "Works") }
            items(f.works, key = { it.id }) { w -> ItemRow(w.title, "${w.sections.size} " + if (w.sections.size == 1) "part" else "parts") { nav.open(RefRoutes.FATHERS_WORK, mapOf("w" to w.id)) } }
        } else {
            item { Eyebrow("${f.works.size} works \u00b7 ${f.cats.size} groups") }
            f.cats.forEachIndexed { ci, cat ->
                val ws = f.works.filter { it.cat == cat }
                if (ws.isEmpty()) return@forEachIndexed
                val isOpen = open[cat] ?: (ci == 0)
                item(key = "cat-$cat") {
                    ItemRow(cat, null, "${ws.size} " + (if (ws.size == 1) "work" else "works") + if (isOpen) "  \u25b4" else "  \u25be") { open[cat] = !isOpen }
                }
                if (isOpen) items(ws, key = { it.id }) { w ->
                    ItemRow(w.title, "${w.sections.size} " + if (w.sections.size == 1) "part" else "parts") { nav.open(RefRoutes.FATHERS_WORK, mapOf("w" to w.id)) }
                }
            }
        }
        item { Column { f.works.forEach { w -> Credit("${w.title}: ${w.credit}") } } }
    }
}

@Composable
fun FathersWorkScreen(nav: Navigator, id: String) {
    val g = refGraph()
    val (ixs, _) = load("fathers-index") { g.fathers.index() }
    val title = (ixs as? Load.Ready)?.value?.work(id)?.first?.title ?: "Church Fathers"
    WithIndex(title, nav) { ix ->
        val (w, f) = ix.work(id) ?: run { item { Empty(null, "Not in the library.") }; return@WithIndex }
        item {
            Card {
                ItemRow(f.name, f.dates, leading = { Portrait(f.img, f.name, 36.dp) }) {
                    if (f.id == "aquinas") nav.open(RefRoutes.FATHERS) else nav.open(RefRoutes.FATHERS_FATHER, mapOf("f" to f.id))
                }
                Spacer(Modifier.height(10.dp))
                Text(w.title, style = MaterialTheme.typography.headlineSmall)
                Credit(w.credit)
                Spacer(Modifier.height(10.dp))
                RefButton("Start reading", primary = true) { nav.open(RefRoutes.FATHERS_READ, mapOf("w" to w.id, "s" to "0")) }
            }
        }
        if (w.sections.size > 1) {
            item { Eyebrow("Contents \u00b7 ${w.sections.size} parts") }
            var lastG = -2
            w.sections.forEachIndexed { i, (t, gi) ->
                if (gi != lastG) { if (gi >= 0) { val gl = w.groups.getOrElse(gi) { "" }; item(key = "g$i") { Eyebrow(gl) } }; lastG = gi }
                item(key = "s$i") { ItemRow(t) { nav.open(RefRoutes.FATHERS_READ, mapOf("w" to w.id, "s" to i.toString())) } }
            }
        }
    }
}

/** A paragraph of the reader: Summa labels in bold, Catena excerpts with the father's name and citation. */
@Composable
private fun ParaText(p: Para, size: Int) {
    val c = Bibley.colors
    val base = TextStyle(fontFamily = BibleyFonts.SourceSerif, fontSize = (18 + size * 2).sp, lineHeight = ((18 + size * 2) * 1.6f).sp, color = c.ink)
    when (p) {
        is Para.Heading -> Text(p.text, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 8.dp))
        is Para.Text -> Text(buildAnnotatedString {
            if (p.label.isNotEmpty()) { withStyle(SpanStyle(fontWeight = FontWeight.SemiBold, color = c.gold)) { append(p.label) }; append(" ") }
            append(p.text)
        }, style = base)
        is Para.Excerpt -> Text(buildAnnotatedString {
            withStyle(SpanStyle(fontWeight = FontWeight.SemiBold, color = c.gold)) { append(p.who) }
            if (p.cite.isNotEmpty()) withStyle(SpanStyle(fontStyle = FontStyle.Italic, color = c.inkSoft, fontSize = base.fontSize * 0.8f)) { append(" " + p.cite) }
            append(" " + p.text)
        }, style = base)
    }
}

@Composable
fun FathersReadScreen(nav: Navigator, id: String, s: Int) {
    val g = refGraph()
    val scope = rememberCoroutineScope()
    val size by g.fathersStore.size.observe().collectAsState(0)
    val (ixs, _) = load("fathers-index") { g.fathers.index() }
    val title = (ixs as? Load.Ready)?.value?.work(id)?.first?.title ?: "Church Fathers"
    WithIndex(title, nav) { ix ->
        val (w, f) = ix.work(id) ?: run { item { Empty(null, "Not in the library.") }; return@WithIndex }
        val si = s.coerceIn(0, w.sections.size - 1)
        item(key = "read-$id-$si") {
            val (st, retry) = load(id, si) { g.fathers.section(w, si) ?: error("missing") }
            when (st) {
                Load.Loading -> Opening()
                is Load.Failed -> Failed("the library", retry)
                is Load.Ready -> {
                    LaunchedEffect(id, si) { g.fathersStore.setWork(w.id, si) }
                    val sec = st.value
                    val grp = w.sections[si].second.let { if (it >= 0) w.groups.getOrElse(it) { "" } else "" }
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Portrait(f.img, f.name, 28.dp); Spacer(Modifier.width(8.dp))
                            Muted(f.name, Modifier.weight(1f))
                            SizeButtons { by -> scope.launch { g.fathersStore.size.step(by) } }
                        }
                        Muted(w.title + if (grp.isNotEmpty()) " \u00b7 $grp" else "")
                        Text(sec.title, style = MaterialTheme.typography.headlineSmall)
                        if (sec.summary.isNotEmpty()) Muted(sec.summary)
                        sec.paras.forEach { ParaText(it, size) }
                        Pager(si > 0, si < w.sections.size - 1, "${si + 1} / ${w.sections.size}",
                            onPrev = { nav.open(RefRoutes.FATHERS_READ, mapOf("w" to w.id, "s" to (si - 1).toString())) },
                            onNext = { nav.open(RefRoutes.FATHERS_READ, mapOf("w" to w.id, "s" to (si + 1).toString())) })
                        Credit(w.credit)
                    }
                }
            }
        }
    }
}

@Composable
fun FathersPartScreen(nav: Navigator, p: String) {
    WithIndex("Summa $p", nav) { ix ->
        val part = ix.part(p) ?: run { item { Empty(null, "Not in the library.") }; return@WithIndex }
        item {
            Card {
                Text(part.name, style = MaterialTheme.typography.headlineSmall)
                Muted("${part.latin} \u00b7 ${part.questions.size} questions")
                Credit(ix.summaCredit)
            }
        }
        items(part.questions, key = { it.id }) { q ->
            ItemRow(q.title, "${q.articles.size} " + if (q.articles.size == 1) "article" else "articles", leading = { IdBadge(FathersLibrary.qShort(q)) }) {
                nav.open(RefRoutes.FATHERS_QUESTION, mapOf("p" to part.id, "q" to q.id))
            }
        }
    }
}

@Composable
fun FathersQuestionScreen(nav: Navigator, p: String, qid: String) {
    val g = refGraph()
    WithIndex("Summa $p, " + (if (qid.all { it.isDigit() }) "Q. $qid" else qid), nav) { ix ->
        val part = ix.part(p); val i = part?.index(qid) ?: -1
        if (part == null || i < 0) { item { Empty(null, "Not in the library.") }; return@WithIndex }
        val q = part.questions[i]
        item {
            Card {
                Muted("Summa Theologica \u00b7 ${part.name}")
                Text(FathersLibrary.qName(q), style = MaterialTheme.typography.headlineSmall)
                Text(q.title, style = MaterialTheme.typography.titleMedium)
                val (st, _) = load(p, qid) { g.fathers.question(part, q) }
                (st as? Load.Ready)?.value?.let { x -> x.let { it as? kotlinx.serialization.json.JsonObject }?.get("i")?.let { it as? kotlinx.serialization.json.JsonArray }?.forEach { Muted((it as? kotlinx.serialization.json.JsonPrimitive)?.content.orEmpty(), Modifier.padding(top = 6.dp)) } }
            }
        }
        item { Eyebrow("${q.articles.size} " + if (q.articles.size == 1) "article" else "articles") }
        items(q.articles.indices.toList()) { ai ->
            ItemRow(q.articles[ai], leading = { IdBadge("Art. ${ai + 1}") }) { nav.open(RefRoutes.FATHERS_ARTICLE, mapOf("p" to p, "q" to q.id, "a" to ai.toString())) }
        }
        item {
            Pager(i > 0, i < part.questions.size - 1, "${i + 1} / ${part.questions.size}",
                onPrev = { nav.open(RefRoutes.FATHERS_QUESTION, mapOf("p" to p, "q" to part.questions[i - 1].id)) },
                onNext = { nav.open(RefRoutes.FATHERS_QUESTION, mapOf("p" to p, "q" to part.questions[i + 1].id)) })
        }
    }
}

@Composable
fun FathersArticleScreen(nav: Navigator, p: String, qid: String, a: Int) {
    val g = refGraph()
    val scope = rememberCoroutineScope()
    val size by g.fathersStore.size.observe().collectAsState(0)
    WithIndex("Summa $p, " + (if (qid.all { it.isDigit() }) "Q. $qid" else qid) + ", Art. ${a + 1}", nav) { ix ->
        val part = ix.part(p); val i = part?.index(qid) ?: -1
        if (part == null || i < 0) { item { Empty(null, "Not in the library.") }; return@WithIndex }
        val q = part.questions[i]
        val ai = a.coerceIn(0, q.articles.size - 1)
        item(key = "art-$p-$qid-$ai") {
            val (st, retry) = load(p, qid, ai) { g.fathers.article(part, q, ai) ?: error("missing") }
            when (st) {
                Load.Loading -> Opening()
                is Load.Failed -> Failed("the library", retry)
                is Load.Ready -> {
                    LaunchedEffect(p, qid, ai) { g.fathersStore.setSumma(part.id, q.id, ai) }
                    val prevQ = part.questions.getOrNull(i - 1); val nextQ = part.questions.getOrNull(i + 1)
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Portrait("portrait-aquinas.jpg", "Thomas Aquinas", 28.dp); Spacer(Modifier.width(8.dp))
                            Muted("St. Thomas Aquinas", Modifier.weight(1f))
                            SizeButtons { by -> scope.launch { g.fathersStore.size.step(by) } }
                        }
                        Muted("Summa ${part.id} \u00b7 ${FathersLibrary.qName(q)}: ${q.title}")
                        Text("Article ${ai + 1}. ${q.articles[ai]}", style = MaterialTheme.typography.headlineSmall)
                        st.value.forEach { ParaText(it, size) }
                        Pager(ai > 0 || prevQ != null, ai < q.articles.size - 1 || nextQ != null, "Art. ${ai + 1} of ${q.articles.size}",
                            onPrev = {
                                if (ai > 0) nav.open(RefRoutes.FATHERS_ARTICLE, mapOf("p" to p, "q" to q.id, "a" to (ai - 1).toString()))
                                else if (prevQ != null) nav.open(RefRoutes.FATHERS_ARTICLE, mapOf("p" to p, "q" to prevQ.id, "a" to (prevQ.articles.size - 1).toString()))
                            },
                            onNext = {
                                if (ai < q.articles.size - 1) nav.open(RefRoutes.FATHERS_ARTICLE, mapOf("p" to p, "q" to q.id, "a" to (ai + 1).toString()))
                                else if (nextQ != null) nav.open(RefRoutes.FATHERS_ARTICLE, mapOf("p" to p, "q" to nextQ.id, "a" to "0"))
                            })
                        Credit(ix.summaCredit)
                    }
                }
            }
        }
    }
}

@Composable
fun FathersCreditsScreen(nav: Navigator) {
    WithIndex("Sources & image credits", nav) { ix ->
        item {
            Card {
                Text("The texts", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(6.dp))
                Text("Church Fathers: the Ante-Nicene Fathers and the Nicene and Post-Nicene Fathers (edited by A. Roberts, J. Donaldson, P. Schaff and H. Wace, 1885\u20131900), public domain; text via New Advent. Every work's translator and source is listed on its page.", style = MaterialTheme.typography.bodyMedium)
                Credit(ix.summaCredit)
                Credit(ix.catenaCredit + " Father and writer abbreviations are expanded to full names; page numbers are removed.")
                Credit("These are historic writings for study, not Scripture. Test everything against the Bible.")
            }
        }
        item {
            Card {
                Text("Image credits", style = MaterialTheme.typography.titleMedium)
                Muted("Every portrait is a public-domain artwork (or a photo released into the public domain) from Wikimedia Commons.")
                val names = ix.fathers.associate { it.id to it.name } + ("aquinas" to "Thomas Aquinas")
                ix.credits.forEach { c ->
                    val id = (c as? kotlinx.serialization.json.JsonObject)?.get("id")?.let { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }.orEmpty()
                    fun f(k: String) = (c as? kotlinx.serialization.json.JsonObject)?.get(k)?.let { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }.orEmpty()
                    Row(Modifier.padding(top = 10.dp)) {
                        Portrait("portrait-$id.jpg", names[id] ?: id, 32.dp); Spacer(Modifier.width(10.dp))
                        Column {
                            Text(names[id] ?: id, style = MaterialTheme.typography.titleSmall)
                            Muted(f("a") + (if (f("d").isNotEmpty()) ", " + f("d") else "") + (if (f("desc").isNotEmpty()) ". " + f("desc") else "") + " \u00b7 " + f("lic") + " \u00b7 Wikimedia Commons")
                        }
                    }
                }
            }
        }
    }
}
