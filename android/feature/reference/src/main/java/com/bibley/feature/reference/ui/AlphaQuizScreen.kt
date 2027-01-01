package com.bibley.feature.reference.ui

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.memory.MemSched
import com.bibley.core.model.memory.SchedClock
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.data.Alphabets
import com.bibley.feature.reference.data.DeviceSchedClock
import com.bibley.feature.reference.data.Letter
import com.bibley.feature.reference.refGraph
import kotlinx.coroutines.launch
import kotlin.random.Random

/** One question: the letter asked for, whether it shows the name (reverse) or the letter, and the four choices. */
internal data class AlphaQuestion(val letter: Letter, val reverse: Boolean, val options: List<Letter>)

/** quiz() in bibley-lexicon.js: 35% of questions show the name and ask for the letter; three wrong choices from the same alphabet. */
internal fun alphaQuestion(l: Letter, pool: List<Letter>, rnd: Random): AlphaQuestion {
    val rev = rnd.nextDouble() < 0.35
    val opts = (listOf(l) + pool.filter { it != l }.shuffled(rnd).take(3)).shuffled(rnd)
    return AlphaQuestion(l, rev, opts)
}

/**
 * The Hebrew / Greek alphabet quiz (bibley-lexicon.js quiz): due letters first, then up to six new ones a day; each answer
 * is graded Good or Again with the memory-verse scheduler and saved to bibley_alpha_v1, so the web shows the same cards.
 * A wrong letter comes back at the end of the round (up to 60 questions).
 */
@Composable
fun AlphaQuizScreen(
    nav: Navigator, lang: String,
    clock: SchedClock = remember { DeviceSchedClock() },
    now: () -> Long = System::currentTimeMillis,
    rnd: Random = remember { Random.Default },
) {
    val g = refGraph()
    val scope = rememberCoroutineScope()
    val sched = remember(clock) { MemSched(clock) }
    val langId = if (lang == "gr") "gr" else "he"
    val pool = remember(langId) { Alphabets.of(langId) }
    val queue = remember(langId) { mutableStateListOf<Letter>() }
    var loaded by remember(langId) { mutableStateOf(false) }
    var i by remember(langId) { mutableIntStateOf(0) }
    var right by remember(langId) { mutableIntStateOf(0) }
    var picked by remember(langId) { mutableStateOf<Int?>(null) }
    LaunchedEffect(langId) {
        val t = now()
        queue.clear(); queue.addAll(g.alpha.queue(langId, sched, t, clock.day(t)))
        loaded = true
    }
    val q = remember(langId, loaded, i) { if (loaded && i < queue.size) alphaQuestion(queue[i], pool, rnd) else null }

    val c = Bibley.colors
    RefScreen((if (langId == "he") "Hebrew" else "Greek") + " quiz", nav) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            Column(Modifier.widthIn(max = 560.dp).fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp)) {
                when {
                    !loaded -> Opening()
                    queue.isEmpty() -> Empty(null, "All caught up for today", "Your letters will come back when they're due.")
                    i >= queue.size -> {
                        Empty(null, "Well done", "$right of ${queue.size} right. Your letters will come back when they're due.")
                        RefButton("Done", primary = true, modifier = Modifier.fillMaxWidth()) { nav.back() }
                    }
                    else -> q?.let { qq ->
                        val l = qq.letter
                        Muted("${i + 1} of ${queue.size}")
                        Box(Modifier.padding(top = 6.dp, bottom = 18.dp).fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.border)) {
                            Box(Modifier.fillMaxHeight().fillMaxWidth(i.toFloat() / queue.size).clip(RoundedCornerShape(3.dp)).background(c.gold))
                        }
                        Muted(if (qq.reverse) "Which letter is" else "What is this letter called?")
                        Text(if (qq.reverse) l.name else l.ch, Modifier.fillMaxWidth().padding(vertical = 14.dp), textAlign = TextAlign.Center,
                            fontSize = if (qq.reverse) 34.sp else 72.sp, lineHeight = if (qq.reverse) 40.sp else 84.sp,
                            fontFamily = if (qq.reverse) BibleyFonts.Fraunces else null, color = c.ink)
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            qq.options.chunked(2).forEachIndexed { row, pair ->
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    pair.forEachIndexed { k, o ->
                                        val idx = row * 2 + k
                                        val done = picked != null
                                        val isRight = o == l
                                        val border = when { done && isRight -> c.gold; done && idx == picked -> Color(0xFFD0573F); else -> c.border }
                                        Box(
                                            Modifier.weight(1f).clip(RoundedCornerShape(22.dp)).background(if (done && isRight) c.action else c.surface)
                                                .border(1.dp, border, RoundedCornerShape(22.dp))
                                                .clickable(enabled = !done, role = Role.Button) {
                                                    picked = idx
                                                    val ok = isRight
                                                    if (ok) right++
                                                    val t = now()
                                                    scope.launch { g.alpha.grade(l, ok, sched, t, clock.day(t)) }
                                                }
                                                .padding(vertical = 14.dp, horizontal = 8.dp),
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Text(if (qq.reverse) o.ch else o.name, fontSize = if (qq.reverse) 28.sp else 16.sp, fontFamily = if (qq.reverse) null else BibleyFonts.Fraunces,
                                                color = if (done && isRight) c.onGold else c.ink, maxLines = 1)
                                        }
                                    }
                                }
                            }
                        }
                        picked?.let { p ->
                            val ok = qq.options[p] == l
                            Column(Modifier.padding(top = 16.dp).semantics { liveRegion = LiveRegionMode.Polite }) {
                                Text((if (ok) "Right! " else "It's ") + l.name + " \u00b7 " + l.sound, fontSize = 17.sp, fontWeight = FontWeight.Medium,
                                    fontFamily = BibleyFonts.SourceSerif, color = c.ink)
                                Spacer(Modifier.height(10.dp))
                                RefButton("Next", primary = true, modifier = Modifier.fillMaxWidth()) {
                                    if (!ok && queue.size < 60) queue.add(l)
                                    picked = null
                                    i++
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
