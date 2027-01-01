package com.bibley.feature.audio

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyColors
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyPalettes
import com.bibley.core.ui.nav.Navigator

/** The player's own icons, from bibley-drama.js IC (24x24, 1.8 stroke; play / pause / skip heads filled). */
internal object AudioIcons {
    private fun icon(stroke: List<String>, fill: List<String> = emptyList()): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        stroke.forEach { b.addPath(PathParser().parsePathString(it).toNodes(), stroke = SolidColor(Color.Black), strokeLineWidth = 1.8f,
            strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round) }
        fill.forEach { b.addPath(PathParser().parsePathString(it).toNodes(), fill = SolidColor(Color.Black)) }
        return b.build()
    }
    private fun circle(cx: Float, cy: Float, r: Float) = "M${cx - r} ${cy}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0"

    val Play = icon(emptyList(), listOf("M8 5.5v13l11-6.5z"))
    val Pause = icon(emptyList(), listOf("M7.7 5h1.6a1.2 1.2 0 0 1 1.2 1.2v11.6a1.2 1.2 0 0 1-1.2 1.2H7.7a1.2 1.2 0 0 1-1.2-1.2V6.2A1.2 1.2 0 0 1 7.7 5z",
        "M14.7 5h1.6a1.2 1.2 0 0 1 1.2 1.2v11.6a1.2 1.2 0 0 1-1.2 1.2h-1.6a1.2 1.2 0 0 1-1.2-1.2V6.2A1.2 1.2 0 0 1 14.7 5z"))
    val Prev = icon(listOf("M6.5 5.5v13", "M18 6l-8.5 6 8.5 6z"), listOf("M18 6l-8.5 6 8.5 6z"))
    val Next = icon(listOf("M17.5 5.5v13", "M6 6l8.5 6L6 18z"), listOf("M6 6l8.5 6L6 18z"))
    val Voice = icon(listOf(circle(10f, 8.5f, 3.5f), "M3.5 20c.6-3.6 3.2-5.6 6.5-5.6s5.9 2 6.5 5.6", "M17.5 6.5a4 4 0 0 1 0 5M19.8 4.5a7 7 0 0 1 0 9"))
    val Close = icon(listOf("M6.5 6.5l11 11M17.5 6.5l-11 11"))
    val Music = icon(listOf("M9 18V5.5l11-2V16", circle(6.5f, 18f, 2.5f), circle(17.5f, 16f, 2.5f)))
    val Listen = icon(listOf("M4 9.5h3.5L12 5.5v13l-4.5-4H4z", "M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"))
}

/** bibley-drama.css colours per look: --bd-bg (the header colour), --bd-btn, --bd-track. */
internal data class BarColors(val bg: Color, val btn: Color, val track: Color)

internal fun barColors(c: BibleyColors): BarColors = when (c) {
    BibleyPalettes.Light -> BarColors(Color(0xFFF1EDE4), Color(0xFFE9E3D6), Color(0xFFDDD5C4))
    BibleyPalettes.Sepia -> BarColors(Color(0xFFEBDFC3), Color(0xFFE2D4B4), Color(0xFFD8C7A1))
    else -> if (c.isDark) BarColors(Color(0xFF0F1524), Color(0xFF1A2440), Color(0xFF222C47)) else BarColors(Color(0xFFF1EDE4), Color(0xFFE9E3D6), Color(0xFFDDD5C4))
}

/** The chapter heading's "Listen" button (bibley-drama.js .bd-listen; icon-only at phone width, as the web at < 560 px). */
@Composable
fun ListenButton(narrator: Narrator, version: String, bookIdx: Int, chapter: Int, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    val bc = barColors(c)
    val s by narrator.state.collectAsState()
    val here = s.active && s.version == version && s.bookIdx == bookIdx && s.chapter == chapter && s.status != PlayStatus.STOPPED
    Box(modifier, contentAlignment = Alignment.BottomEnd) {
        Box(Modifier.padding(bottom = 4.dp).size(38.dp).clip(CircleShape).background(bc.btn).border(1.dp, c.border, CircleShape)
            .clickable { if (here) narrator.toggle() else narrator.play(version, bookIdx, chapter, 0) }
            .testTag("listen"), contentAlignment = Alignment.Center) {
            Icon(AudioIcons.Listen, contentDescription = "Listen to this chapter", tint = c.gold, modifier = Modifier.size(18.dp))
        }
    }
}

/** The player bar under the reader (bibley-drama.js .bd-bar): progress, who/where/engine, then the controls. */
@Composable
fun PlayerBar(narrator: Narrator, nav: Navigator, voicePrefs: VoicePrefs, onVoices: () -> Unit) {
    val s by narrator.state.collectAsState()
    if (!s.active) return
    PlayerBarContent(s, voicePrefs,
        onPlay = narrator::toggle, onPrev = narrator::prevVerse, onNext = narrator::nextVerse,
        onSpeed = narrator::cycleSpeed, onVoices = onVoices, onClose = narrator::dismiss, onUseDevice = narrator::useDeviceVoice)
}

@Composable
internal fun PlayerBarContent(
    s: PlayerState, voicePrefs: VoicePrefs,
    onPlay: () -> Unit, onPrev: () -> Unit, onNext: () -> Unit, onSpeed: () -> Unit, onVoices: () -> Unit, onClose: () -> Unit,
    onUseDevice: () -> Unit = {},
) {
    val c = Bibley.colors
    val bc = barColors(c)
    Column(Modifier.fillMaxWidth()) {
    // the Bibley Voice download pill, just above the bar (bibley-voice.js showPill / .bv-pill)
    if (s.engine == Engine.NATURAL && s.wait != null && s.status == PlayStatus.PLAYING) DownloadPill(s.wait, onUseDevice)
    Column(Modifier.fillMaxWidth().background(bc.bg).testTag("player-bar")) {
        // .bd-prog: a 3 dp track on the top edge, gold up to the verse being read
        Box(Modifier.fillMaxWidth().height(3.dp).background(bc.track)) {
            Box(Modifier.fillMaxWidth(s.progress.coerceIn(0f, 1f)).height(3.dp).background(c.gold))
        }
        HorizontalDivider(color = c.border)
        Column(Modifier.padding(start = 10.dp, end = 10.dp, top = 6.dp, bottom = 8.dp)) {
            Row(Modifier.fillMaxWidth().height(24.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val status = when {
                    s.error != null -> s.error
                    s.notice != null -> s.notice
                    s.status == PlayStatus.LOADING -> "Getting the chapter ready\u2026"
                    else -> s.name
                }
                val waiting = s.status == PlayStatus.LOADING || (s.engine == Engine.NATURAL && s.wait != null) || (s.engine == Engine.RECORDED && !s.started && s.playing)
                val dot = if (waiting) c.gold else Drama.colorOf(s.name)?.let { Color(it) } ?: c.inkSoft.copy(alpha = 0.6f)
                Box(Modifier.size(10.dp).clip(CircleShape).background(dot).testTag("speaker-dot"))
                Text(status, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = c.ink,
                    maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Text(s.ref, fontFamily = BibleyFonts.SourceSerif, fontSize = 13.sp, color = c.inkSoft, maxLines = 1)
                Text(engineLabel(s, voicePrefs).uppercase(), fontFamily = BibleyFonts.SourceSerif, fontSize = 11.sp, letterSpacing = 0.66.sp,
                    color = c.gold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 150.dp))
            }
            Spacer(Modifier.height(4.dp))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                BarButton(AudioIcons.Voice, "Voice", onVoices)
                BarButton(AudioIcons.Prev, "Previous verse", onPrev)
                val playing = s.status == PlayStatus.PLAYING || s.status == PlayStatus.LOADING
                Box(Modifier.size(width = 52.dp, height = 46.dp).clip(RoundedCornerShape(16.dp)).background(c.gold).clickable(onClick = onPlay).testTag("bar-play"),
                    contentAlignment = Alignment.Center) {
                    Icon(if (playing) AudioIcons.Pause else AudioIcons.Play, contentDescription = if (playing) "Pause" else "Play", tint = bc.bg, modifier = Modifier.size(26.dp))
                }
                BarButton(AudioIcons.Next, "Next verse", onNext)
                Box(Modifier.size(width = 52.dp, height = 40.dp).clip(RoundedCornerShape(12.dp)).background(bc.btn).border(1.dp, c.border, RoundedCornerShape(12.dp))
                    .clickable(onClick = onSpeed).testTag("bar-speed"), contentAlignment = Alignment.Center) {
                    Text(speedFor(s.rate).second, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = c.ink)
                }
                BarButton(AudioIcons.Close, "Stop reading", onClose)
            }
        }
    }
    }
}

@Composable
private fun DownloadPill(text: String, onUseDevice: () -> Unit) {
    val c = Bibley.colors
    val bc = barColors(c)
    Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp).clip(RoundedCornerShape(50)).background(bc.btn)
        .border(1.dp, c.border, RoundedCornerShape(50)).padding(start = 12.dp, end = 4.dp, top = 4.dp, bottom = 4.dp).testTag("voice-pill"),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(c.gold))
        Text(pillText(text), fontFamily = BibleyFonts.SourceSerif, fontSize = 12.5.sp, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        Box(Modifier.height(30.dp).clip(RoundedCornerShape(50)).clickable(onClick = onUseDevice).padding(horizontal = 10.dp).testTag("use-device"), contentAlignment = Alignment.Center) {
            Text("Use device voice", fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = 12.sp, color = c.gold)
        }
    }
}

/** The pill's words for the bar's status (bibley-voice.js: "Downloading Bibley Voice 12% · one time, then it works offline"). */
internal fun pillText(wait: String): String = when {
    wait.startsWith("Downloading voice ") -> "Downloading Bibley Voice " + wait.removePrefix("Downloading voice ") + " \u00b7 one time, then it works offline"
    wait.startsWith("Downloading") -> "Downloading Bibley Voice 0% \u00b7 one time, then it works offline"
    else -> "Getting Bibley Voice ready\u2026"
}



@Composable
private fun BarButton(icon: ImageVector, label: String, onClick: () -> Unit) {
    val c = Bibley.colors
    Box(Modifier.size(width = 42.dp, height = 40.dp).clip(RoundedCornerShape(12.dp)).clickable(onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = label, tint = c.gold, modifier = Modifier.size(22.dp))
    }
}

/** The bar plus its Voice sheet, as the reader shows it (Playback.Bar). */
@Composable
fun ReaderPlayer(nav: Navigator) {
    val ctx = LocalContext.current
    val narrator = remember { NativeAudio.get(ctx) }
    val prefs = remember { AudioPrefs(com.bibley.core.data.BibleyData.get(ctx).kv) }
    val vp by prefs.voice().collectAsState(initial = VoicePrefs("natural", DEFAULT_VOICE, false))
    var voices by remember { mutableStateOf(false) }
    val st by narrator.state.collectAsState()
    PlayerBar(narrator, nav, vp) { voices = true }
    if (voices) VoiceSheet(narrator, prefs, nav, onDismiss = { voices = false })
    if (st.ask) AskBibleyVoice(narrator::answerAsk)
}

/** bibley-voice.js askNatural(): asked once, before Bibley Voice's one-time download. */
@Composable
internal fun AskBibleyVoice(onAnswer: (Boolean) -> Unit) {
    com.bibley.core.ui.BibleyDialog(
        title = "Use Bibley Voice?",
        message = "It reads in a natural, human-sounding voice and runs on your phone.\n\nIt's a one-time download of about " +
            com.bibley.feature.audio.kokoro.BibleyVoiceModel.TOTAL_MB + " MB. \"Use device voice\" keeps your phone's own voice (you can switch in Settings > Audio).",
        confirmLabel = "Download Bibley Voice",
        dismissLabel = "Use device voice",
        onConfirm = { onAnswer(true) },
        onDismiss = { onAnswer(false) },
    )
}

/** The bar's engine line (bibley-drama.js engLabel): the recording's reader, the Bibley Voice reading, or the device voice. */
internal fun engineLabel(s: PlayerState, p: VoicePrefs): String = when (s.engine) {
    Engine.RECORDED -> "Recorded \u00b7 " + s.reader.ifEmpty { "human narration" }
    Engine.NATURAL -> "Bibley Voice \u00b7 " + p.voiceName
    Engine.DEVICE -> "Device voice"
}

