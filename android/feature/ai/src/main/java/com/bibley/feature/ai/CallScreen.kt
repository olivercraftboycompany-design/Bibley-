package com.bibley.feature.ai

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import kotlinx.coroutines.delay

private fun fmt(ms: Long): String { val s = (ms / 1000).coerceAtLeast(0); return "${s / 60}:" + (s % 60).toString().padStart(2, '0') }

/** The call screen (bibley-call.js .bc-wrap): Bibley's avatar and state, live captions, Mute and Hang up. Route [AiRoutes.CALL]. */
@Composable
fun CallScreen(c: CallController, onMinimize: () -> Unit, onEnded: () -> Unit, animate: Boolean = true) {
    val col = Bibley.colors
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(c.active) { while (c.active) { now = System.currentTimeMillis(); delay(500) } }
    LaunchedEffect(c.state) { if (c.state == "ended") { delay(250); onEnded() } }
    val list = rememberLazyListState()
    LaunchedEffect(c.captions.size) { if (c.captions.isNotEmpty()) list.animateScrollToItem(c.captions.size - 1) }
    val tap = remember { MutableInteractionSource() }

    Column(Modifier.fillMaxSize().background(col.background)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).clickable(onClick = onMinimize).semantics { contentDescription = "Minimize call" }, contentAlignment = Alignment.Center) {
                Text("\u2304", style = MaterialTheme.typography.titleLarge, color = col.ink)
            }
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Bibley", style = MaterialTheme.typography.titleMedium.copy(fontFamily = BibleyFonts.Fraunces))
                Text(if (c.started > 0) fmt(now - c.started) else "0:00", style = MaterialTheme.typography.labelMedium, color = col.inkSoft, modifier = Modifier.testTag("call-timer"))
            }
            Spacer(Modifier.size(44.dp))
        }
        Column(Modifier.fillMaxWidth().weight(1f).clickable(interactionSource = tap, indication = null) { c.tapStage() }.testTag("call-stage"),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Spacer(Modifier.height(24.dp))
            Avatar(c.state, animate)
            Spacer(Modifier.height(14.dp))
            Text(c.label, style = MaterialTheme.typography.titleSmall, color = col.inkSoft, modifier = Modifier.testTag("call-state"))
            Spacer(Modifier.height(16.dp))
            LazyColumn(Modifier.fillMaxWidth().weight(1f).padding(horizontal = 18.dp), state = list, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(c.captions, key = { it.key }) { cp ->
                    Column(Modifier.fillMaxWidth().testTag("cap-${cp.who}"), horizontalAlignment = if (cp.who == "you") Alignment.End else Alignment.Start) {
                        Text(if (cp.who == "you") "You" else "Bibley", style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold), color = col.gold)
                        Text(cp.text, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 16.sp), color = if (cp.live) col.inkSoft else col.ink)
                    }
                }
            }
            c.message?.let { m ->
                AiCard(Modifier.padding(horizontal = 18.dp, vertical = 6.dp).testTag("call-msg")) {
                    Text(m, style = MaterialTheme.typography.bodySmall)
                    c.retryLabel?.let { SmallButton(it, { c.retry() }) }
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 28.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
            CtrlButton(if (c.muted) "Unmute" else "Mute", if (c.muted) Ic2.MicOff else Ic2.Mic, if (c.muted) col.ink else col.surface, if (c.muted) col.background else col.ink, "call-mute") { c.toggleMute() }
            CtrlButton("Hang up", Ic2.HangUp, Color(0xFFD64545), Color.White, "call-end") { c.hangUp() }
        }
    }
}

@Composable
private fun Avatar(state: String, animate: Boolean) {
    val col = Bibley.colors
    val pulse = if (animate && (state == "listening" || state == "speaking")) {
        val t = rememberInfiniteTransition(label = "ring")
        t.animateFloat(1f, 1.18f, infiniteRepeatable(tween(if (state == "speaking") 700 else 1400), RepeatMode.Reverse), label = "s").value
    } else 1f
    Box(contentAlignment = Alignment.Center, modifier = Modifier.size(170.dp)) {
        Box(Modifier.size(150.dp).scale(pulse).border(2.dp, col.gold.copy(alpha = if (state == "speaking") 0.55f else 0.3f), CircleShape))
        Box(Modifier.size(128.dp).scale(if (pulse > 1f) 1f + (pulse - 1f) / 2 else 1f).border(2.dp, col.gold.copy(alpha = 0.2f), CircleShape))
        Box(Modifier.size(112.dp).background(col.action, CircleShape), contentAlignment = Alignment.Center) {
            Text("B", style = MaterialTheme.typography.displayMedium.copy(fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold), color = col.onGold)
        }
    }
}

@Composable
private fun CtrlButton(label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, bg: Color, fg: Color, tag: String, onClick: () -> Unit) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(66.dp).background(bg, CircleShape).border(1.dp, Bibley.colors.border, CircleShape).clickable(onClick = onClick)
            .semantics { contentDescription = label }.testTag(tag), contentAlignment = Alignment.Center) {
            Icon(icon, null, tint = fg, modifier = Modifier.size(28.dp))
        }
        Spacer(Modifier.height(6.dp))
        Text(label, style = MaterialTheme.typography.labelMedium)
    }
}
