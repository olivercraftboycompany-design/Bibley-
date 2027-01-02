package com.bibley.feature.plans.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.Progress
import com.bibley.feature.plans.data.RIndex
import com.bibley.feature.plans.data.Recap
import com.bibley.feature.plans.data.RecapStory
import com.bibley.feature.plans.data.Votd
import com.bibley.feature.plans.data.objOf
import com.bibley.feature.plans.data.str
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlin.math.abs

/** The recap story (bibley-recap-story.js play): full-screen cards, tap or swipe to move, swipe down to close. */
@Composable
fun RecapStoryOverlay(env: PlansEnv, nav: Navigator, r: Recap, idx: RIndex, p: Recap.Period, measurer: TextMeasurer, onClose: () -> Unit, onToast: (String) -> Unit) {
    val c = Bibley.colors; val scope = rememberCoroutineScope()
    val o = remember(p) { RecapStory.periodOf(r, p) }
    val prog by env.watch(PlanKeys.PROGRESS); val read by env.watch(PlanKeys.READ); val pp by env.watchLoaded(PlanKeys.PROGRESS_PREFS)
    val overall = if (pp != null && Progress.visible(pp!!.value)) Progress.stats(prog, read).pct else null
    val x = remember(idx, o) { RecapStory.collect(r, idx, o) }
    val cards = remember(x, overall) { RecapStory.buildCards(r, x, 0, overall) }
    var at by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) { if (!x.a.any) { onToast("Nothing recorded for this period yet"); onClose() } }
    if (!x.a.any) return
    fun go(d: Int) { val n = at + d; if (n in cards.indices) at = n }
    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(c.background, lerpGold(c.background, c.gold, 0.18f), c.background)))
            .pointerInput(Unit) {
                var dx = 0f; var dy = 0f
                detectDragGestures(onDragStart = { dx = 0f; dy = 0f }, onDragEnd = {
                    if (abs(dx) > 50 && abs(dx) > abs(dy) * 1.4f) go(if (dx < 0) 1 else -1) else if (dy > 110 && abs(dy) > abs(dx) * 1.6f) onClose()
                }) { _, d -> dx += d.x; dy += d.y }
            }) {
            Column(Modifier.fillMaxSize().statusBarsPadding().padding(16.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    cards.indices.forEach { k -> Box(Modifier.weight(1f).height(3.dp).clip(RoundedCornerShape(2.dp)).background(if (k <= at) c.gold else c.border)) }
                }
                Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Bibley \u00b7 " + x.tt.short, Modifier.weight(1f), color = c.inkSoft, fontSize = 13.sp, fontFamily = BibleyFonts.Fraunces)
                    Box(Modifier.size(40.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClose).semantics { contentDescription = "Close" }, contentAlignment = Alignment.Center) {
                        Icon(PlanIcons.Close, null, tint = c.ink, modifier = Modifier.size(22.dp))
                    }
                }
                Box(Modifier.weight(1f).fillMaxWidth()) {
                    StoryCard(cards[at], env, r, o)
                    Row(Modifier.fillMaxSize()) {
                        Box(Modifier.weight(1f).fillMaxHeight().clickable(indication = null, interactionSource = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }) { go(-1) }.semantics { contentDescription = "Previous card" })
                        Box(Modifier.weight(1f).fillMaxHeight().then(if (at < cards.size - 1) Modifier.clickable(indication = null, interactionSource = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }) { go(1) }.semantics { contentDescription = "Next card" } else Modifier))
                    }
                    if (cards[at].end) Row(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        PlanButton("Share image", { scope.launch { val t = ToastState(); shareRecapImage(env, r, idx, p, measurer, c, t); t.message?.let(onToast) } }, Modifier.weight(1f), icon = PlanIcons.Image, primary = true)
                        PlanButton("Done", onClose, Modifier.weight(1f))
                    }
                }
            }
        }
    }
}

private fun lerpGold(a: Color, b: Color, t: Float) = Color(a.red + (b.red - a.red) * t, a.green + (b.green - a.green) * t, a.blue + (b.blue - a.blue) * t, 1f)

@Composable
private fun StoryCard(card: RecapStory.Card, env: PlansEnv, r: Recap, o: RecapStory.O) {
    val c = Bibley.colors
    var fetched by remember(card) { mutableStateOf<String?>(null) }
    var votd by remember(card) { mutableStateOf<Pair<String, String>?>(null) }
    LaunchedEffect(card) {
        card.fetchRef?.let { fetched = env.verseText(it, "kjv") }
        if (card.votd) {
            val day = o.from; val ref = Votd.ref(day); var txt = ""; var ver = "kjv"
            objOf(env.kv.get(PlanKeys.VOTD)).forEach { (k, v) -> val e = v as? JsonObject; if (txt.isEmpty() && k.startsWith("$day|") && !e?.str("text").isNullOrEmpty()) { txt = e!!.str("text")!!; ver = e.str("version") ?: ver } }
            if (txt.isEmpty()) txt = env.verseText(ref, "kjv")
            votd = (if (txt.isNotEmpty()) "$ref (${env.vname(ver)})" else ref) to txt
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 8.dp, vertical = 12.dp), verticalArrangement = Arrangement.Center) {
        Text(card.eyebrow.uppercase(), color = c.gold, fontSize = 12.sp, letterSpacing = 2.sp, fontFamily = BibleyFonts.Fraunces); Gap(10)
        card.hero?.let { Text(it, color = PlanColors.goldSoft(), fontSize = 52.sp, lineHeight = 56.sp, fontFamily = BibleyFonts.Fraunces) }
        card.title?.let { Text(it, color = PlanColors.goldSoft(), fontSize = 32.sp, lineHeight = 38.sp, fontFamily = BibleyFonts.Fraunces) }
        card.big?.let { Row(verticalAlignment = Alignment.Bottom) { Text(it.big, color = PlanColors.goldSoft(), fontSize = 64.sp, fontFamily = BibleyFonts.Fraunces); Spacer(Modifier.width(10.dp))
            Text(it.label, Modifier.padding(bottom = 14.dp), color = c.ink, fontSize = 18.sp, fontFamily = BibleyFonts.SourceSerif) } }
        card.sub?.let { Gap(6); Text(it, color = c.inkSoft, fontSize = 16.sp, fontFamily = BibleyFonts.SourceSerif) }
        card.lead?.let { Gap(14); Text(buildAnnotatedString { it.forEach { (t, em) -> if (em) withStyle(SpanStyle(color = PlanColors.goldSoft(), fontWeight = FontWeight.SemiBold)) { append(t) } else append(t) } },
            color = c.ink, fontSize = 20.sp, lineHeight = 28.sp, fontFamily = BibleyFonts.SourceSerif) }
        card.pair?.let { ps -> Gap(14); Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) { ps.forEach { s -> Column {
            Text(s.big, color = PlanColors.goldSoft(), fontSize = 30.sp, fontFamily = BibleyFonts.Fraunces); Text(s.label, color = c.inkSoft, fontSize = 14.sp) } } } }
        if (card.rows.isNotEmpty()) { Gap(14); card.rows.forEach { row -> Row(Modifier.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(PlanIcons.named(row.icon), null, tint = c.gold, modifier = Modifier.size(22.dp)); Spacer(Modifier.width(12.dp))
            Column { Text(row.title, color = c.ink, fontSize = 17.sp, fontFamily = BibleyFonts.SourceSerif); if (row.sub.isNotEmpty()) Muted(row.sub) } } } }
        if (card.books.isNotEmpty()) { Gap(14); card.books.forEachIndexed { i, (b, n, fin) -> Row(Modifier.padding(vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("${i + 1}", Modifier.width(22.dp), color = c.gold, fontFamily = BibleyFonts.Fraunces, fontSize = 16.sp)
            Text(Recap.bookName(b) + if (fin) " \u2713" else "", Modifier.width(130.dp), color = c.ink, fontSize = 16.sp, maxLines = 1)
            GoldBar(maxOf(8, Math.round(n.toDouble() / card.booksMax * 100).toInt()), Modifier.weight(1f), 10.dp)
            Text(RecapStory.nf(n), Modifier.padding(start = 8.dp), color = c.ink, fontSize = 15.sp) } } }
        if (card.grid.isNotEmpty()) { Gap(14); card.grid.chunked(3).forEach { row -> Row(Modifier.fillMaxWidth().padding(vertical = 6.dp)) { row.forEach { (ic, n, l) ->
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) { Icon(PlanIcons.named(ic), null, tint = c.gold, modifier = Modifier.size(22.dp))
                Text(RecapStory.nf(n), color = PlanColors.goldSoft(), fontSize = 26.sp, fontFamily = BibleyFonts.Fraunces); Text(l, color = c.inkSoft, fontSize = 13.sp, textAlign = TextAlign.Center) } }
            repeat(3 - row.size) { Spacer(Modifier.weight(1f)) } } } }
        if (card.bars.isNotEmpty()) { Gap(14); val hi = maxOf(1, card.bars.maxOf { it.second })
            Row(Modifier.fillMaxWidth().height(110.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) { card.bars.forEachIndexed { i, (m, n) ->
                Column(Modifier.weight(1f).fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.BottomCenter) { if (n > 0) Box(Modifier.fillMaxWidth(0.7f).fillMaxHeight(maxOf(6, Math.round(n.toDouble() / hi * 100).toInt()) / 100f)
                        .clip(RoundedCornerShape(3.dp)).background(if (i == card.barTop) c.gold else c.gold.copy(alpha = 0.4f))) }
                    Text(m, color = c.inkSoft, fontSize = 11.sp) } } } }
        val quote = card.quote ?: fetched?.takeIf { it.isNotEmpty() }?.let { "\u201c$it\u201d" } ?: votd?.second?.takeIf { it.isNotEmpty() }?.let { "\u201c$it\u201d" }
        val hl = card.quoteColor?.let { RecapStory.HL_HEX[it] }
        if (quote != null || card.fetchRef != null || card.votd) {
            Gap(14)
            Row { Box(Modifier.width(4.dp).height(80.dp).background(hl?.let { Color(it) } ?: c.gold)); Spacer(Modifier.width(14.dp))
                Text(quote ?: "\u2026", color = c.ink, fontSize = 22.sp, lineHeight = 31.sp, fontStyle = FontStyle.Italic, fontFamily = BibleyFonts.SourceSerif) }
            (card.quoteRef ?: votd?.first)?.let { Gap(8); Text(it, color = c.gold, fontSize = 16.sp, fontFamily = BibleyFonts.Fraunces) }
        }
        card.note?.let { Gap(12); Muted(it) }
        card.hint?.let { Gap(24); Text(it, color = c.inkSoft.copy(alpha = 0.7f), fontSize = 13.sp) }
        if (card.end) Gap(80)
    }
}
