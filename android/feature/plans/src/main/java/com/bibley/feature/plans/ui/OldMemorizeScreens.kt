package com.bibley.feature.plans.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.plans.data.OldMemorize
import com.bibley.feature.plans.data.PlanKeys
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive

/** The older Memorize tool (memorize): six steps from reading it to all hidden, peek at blanks, and "Test me". */
@Composable
fun OldMemorizeScreen(nav: Navigator, args: Map<String, String>, env: PlansEnv = rememberPlansEnv()) {
    val toast = rememberToast(); val scope = rememberCoroutineScope(); val c = Bibley.colors
    var verse by remember { mutableStateOf<OldMemorize.Verse?>(null) }
    var level by remember { mutableStateOf(0) }
    var testing by remember { mutableStateOf(false) }
    var typed by remember { mutableStateOf("") }
    var score by remember { mutableStateOf<OldMemorize.Score?>(null) }
    var peek by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(Unit) {
        val key = args["key"] ?: OldMemorize.keyOf(args["ref"].orEmpty())
        val existing = OldMemorize.get(env.kv, key)
        val d = existing ?: OldMemorize.Verse(key, args["ref"].orEmpty(), args["text"].orEmpty(), args["version"].orEmpty(), args["b"]?.toIntOrNull(), args["c"]?.toIntOrNull(), args["v"]?.toIntOrNull())
        if (d.text.isEmpty()) { toast.show("Pick a verse first"); return@LaunchedEffect }
        val rec = OldMemorize.put(env.kv, d, emptyMap(), env.clock.now())
        verse = rec; level = minOf(rec.level, 5)
    }
    LaunchedEffect(peek) { if (peek != null) { delay(1600); peek = null } }
    val v = verse
    PlanPage(if (v != null) "Memorize \u00b7 ${v.ref}" else "Memorize", onBack = { nav.back() }, toast = toast) {
        if (v == null) return@PlanPage
        fun setLevel(l: Int) { level = l.coerceIn(0, 5); scope.launch { val cur = OldMemorize.get(env.kv, v.key) ?: v; if (level > cur.level) verse = OldMemorize.put(env.kv, cur, mapOf("level" to JsonPrimitive(level)), env.clock.now()) } }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            OldMemorize.LEVELS.forEachIndexed { i, l ->
                Box(Modifier.weight(1f).height(8.dp).clip(RoundedCornerShape(4.dp)).background(if (i <= level) c.gold else c.border)
                    .border(if (i == level) 1.dp else 0.dp, if (i == level) c.ink else Color.Transparent, RoundedCornerShape(4.dp))
                    .clickable(role = Role.Button) { setLevel(i) }.semantics { contentDescription = "Level ${i + 1}: $l" })
            }
        }
        Gap(8)
        Text("Step ${level + 1} of 6 \u00b7 ${OldMemorize.LEVELS[level]}", color = c.gold, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif)
        Gap(10)
        MaskedText(v, if (testing) 5 else level, peek) { peek = it }
        Gap(8)
        if (!testing) {
            Muted("Say it out loud. Tap a blank to peek.")
            Gap(8)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PlanButton("Show more", { setLevel(level - 1) }, Modifier.weight(1f), enabled = level > 0)
                PlanButton("Hide more", { setLevel(level + 1) }, Modifier.weight(1f), primary = true, enabled = level < 5)
            }
            Gap(10)
            PlanButton("Test me: type it from memory", { testing = true; score = null }, icon = PlanIcons.Check, block = true)
        } else {
            BibleyField(typed, { typed = it }, "Type the verse from memory...", Modifier.fillMaxWidth(), minLines = 4)
            Gap(8)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PlanButton("Check", {
                    if (typed.isBlank()) { toast.show("Type what you remember first"); return@PlanButton }
                    val s = OldMemorize.score(v.text, typed); score = s
                    scope.launch {
                        val cur = OldMemorize.get(env.kv, v.key) ?: v; val best = maxOf(cur.best, s.pct)
                        verse = OldMemorize.put(env.kv, cur, mapOf("best" to JsonPrimitive(best), "tries" to JsonPrimitive(cur.tries + 1), "lastScore" to JsonPrimitive(s.pct),
                            "practiced" to JsonPrimitive(env.clock.now()), "mastered" to JsonPrimitive(best >= 90 || cur.raw["mastered"].let { it is JsonPrimitive && it.content == "true" })), env.clock.now())
                        if (s.pct >= 90) toast.show("Memorized \u00b7 ${v.ref}")
                    }
                }, Modifier.weight(1f), primary = true)
                PlanButton("Back", { testing = false }, Modifier.weight(1f))
            }
            score?.let { s ->
                Gap(10)
                PlanCard(gold = s.pct >= 90) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("${s.pct}%", color = PlanColors.goldSoft(), fontSize = 28.sp, fontFamily = BibleyFonts.Fraunces); Spacer(Modifier.width(10.dp))
                        Muted("${s.hit} of ${s.total} words \u00b7 " + OldMemorize.message(s.pct))
                    }
                    Gap(8)
                    DiffText(v.text, s)
                }
            }
        }
        Gap(8)
        Muted(if (v.best > 0) "Best test score: ${v.best}%" + (if (v.best >= 90) " \u00b7 memorized!" else "") else "Not tested yet")
        Gap(10)
        PlanButton("My memory verses", { nav.open(PlanRoutes.MEMORIZE_LIST) }, icon = PlanIcons.Brain, small = true, block = true)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MaskedText(v: OldMemorize.Verse, level: Int, peek: Int?, onPeek: (Int) -> Unit) {
    val c = Bibley.colors
    val words = remember(v.text, level) { OldMemorize.masked(v.text, level, v.key) }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        words.forEachIndexed { i, w ->
            if (w.core == null) Text(w.text, color = c.ink, fontSize = 20.sp, fontFamily = BibleyFonts.SourceSerif)
            else Row {
                if (w.pre.isNotEmpty()) Text(w.pre, color = c.ink, fontSize = 20.sp, fontFamily = BibleyFonts.SourceSerif)
                Text(if (peek == i) w.core else w.blank, Modifier.clip(RoundedCornerShape(4.dp)).background(if (peek == i) c.gold.copy(alpha = 0.2f) else Color.Transparent)
                    .clickable(role = Role.Button) { onPeek(i) }.semantics { contentDescription = "Hidden word, tap to peek" },
                    color = if (peek == i) c.ink else c.gold, fontSize = 20.sp, fontFamily = BibleyFonts.SourceSerif)
                if (w.post.isNotEmpty()) Text(w.post, color = c.ink, fontSize = 20.sp, fontFamily = BibleyFonts.SourceSerif)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DiffText(text: String, s: OldMemorize.Score) {
    val c = Bibley.colors; var k = 0
    FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        OldMemorize.words(text).forEach { w ->
            val isWord = OldMemorize.norm(w).isNotEmpty(); val good = if (isWord) s.ok.getOrElse(k++) { false } else true
            Text(w, color = if (good) PlanColors.doneInk() else c.danger, fontSize = 16.sp, fontFamily = BibleyFonts.SourceSerif, fontWeight = if (good) FontWeight.Normal else FontWeight.SemiBold)
        }
    }
}

/** "My memory verses" (memoryList) of the older tool. */
@Composable
fun OldMemorizeListScreen(nav: Navigator, env: PlansEnv = rememberPlansEnv()) {
    val toast = rememberToast(); val scope = rememberCoroutineScope(); val c = Bibley.colors
    val raw by env.watchLoaded(PlanKeys.MEMORIZE_OLD)
    var ask by remember { mutableStateOf<Ask?>(null) }
    PlanPage("My memory verses", onBack = { nav.back() }, toast = toast) {
        val all = OldMemorize.list((raw ?: return@PlanPage).value)
        if (all.isEmpty()) { PlanCard { Muted("No memory verses yet. Tap any verse in the reader, then tap Memorize.") }; return@PlanPage }
        val done = all.count { it.best >= 90 }
        Muted("${all.size} verse" + (if (all.size == 1) "" else "s") + " \u00b7 $done memorized"); Gap(10)
        all.forEach { r ->
            PlanCard(onClick = { nav.open(PlanRoutes.MEMORIZE, mapOf("key" to r.key)) }) {
                Row(verticalAlignment = Alignment.Top) {
                    Column(Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(r.ref, color = c.gold, fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp)
                            if (r.best >= 90) { Spacer(Modifier.width(6.dp)); Icon(PlanIcons.Check, "Memorized", tint = PlanColors.doneInk(), modifier = Modifier.size(16.dp)) }
                        }
                        Text(r.text, color = c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif, maxLines = 3)
                        Gap(6); GoldBar(Math.round(r.level / 5.0 * 100).toInt(), height = 6.dp); Gap(4)
                        Muted("Step ${r.level + 1}/6" + (if (r.best > 0) " \u00b7 best ${r.best}%" else ""))
                    }
                    Box(Modifier.size(36.dp).clip(CircleShape).clickable(role = Role.Button) {
                        ask = Ask("Remove verse?", "Remove ${r.ref} from your memory verses?", "Remove", onOk = { scope.launch { OldMemorize.remove(env.kv, r.key) } })
                    }.semantics { contentDescription = "Remove ${r.ref}" }, contentAlignment = Alignment.Center) { Text("\u00d7", color = c.inkSoft, fontSize = 22.sp) }
                }
            }
        }
    }
    ask?.let { a -> BibleyDialog(a.title, a.message, confirmLabel = a.ok, dismissLabel = a.cancel, danger = true, onConfirm = { ask = null; a.onOk() }, onDismiss = { ask = null }) }
}
