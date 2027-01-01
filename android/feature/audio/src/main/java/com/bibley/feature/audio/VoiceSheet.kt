package com.bibley.feature.audio

import com.bibley.core.ui.pillOutline
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import kotlinx.coroutines.launch

/** The Voice sheet (bibley-drama.js openVoices / renderVoices): the six Bibley voices with Use and Play, and the download. */
@Composable
fun VoiceSheet(narrator: Narrator, prefs: AudioPrefs, nav: Navigator, onDismiss: () -> Unit) {
    AudioSheet("Voice", onDismiss) { VoiceList(narrator, prefs) }
}

/** The sheet's list, wired to the player and Bibley Voice on this device (also the "audio" screen's top part). */
@Composable
internal fun VoiceList(narrator: Narrator, prefs: AudioPrefs) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val voice = remember { NativeAudio.voice(ctx) }
    val scope = rememberCoroutineScope()
    val vp by prefs.voice().collectAsState(initial = null)
    val model by voice.model.collectAsState()
    var previewing by remember { mutableStateOf<String?>(null) }
    val p = vp ?: return
    VoiceSheetBody(
        prefs = p, model = model, previewing = previewing, supported = NativeAudio.naturalSupported,
        onUse = { id -> scope.launch { prefs.useVoice(id); narrator.voiceChanged() } },
        onTry = { id -> previewing = id; narrator.sample(voice = id) { scope.launch { if (previewing == id) previewing = null } } },
        onDownload = { voice.download() },
    )
}

@Composable
internal fun VoiceSheetBody(
    prefs: VoicePrefs, model: VoiceModelState, previewing: String?,
    onUse: (String) -> Unit, onTry: (String) -> Unit, onDownload: () -> Unit, supported: Boolean = true,
) {
    val c = Bibley.colors
    val bc = barColors(c)
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Note("One voice reads the narration and every character, made right here on your device.")
        Note(if (supported) stateLine(prefs, model) else "Bibley Voice can't run on this device, so your device's best English voice reads everything.")
        if (supported && prefs.natural && !model.cached && !model.ready) {
            if (model.stage == VoiceStage.DOWNLOADING || model.stage == VoiceStage.LOADING) {
                Box(Modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(2.dp)).background(bc.track).testTag("voice-progress")) {
                    Box(Modifier.fillMaxWidth(model.pct / 100f).height(4.dp).background(c.gold))
                }
            } else {
                Box(Modifier.padding(vertical = 2.dp)) {
                    Pill("Download Bibley Voice (about ${com.bibley.feature.audio.kokoro.BibleyVoiceModel.TOTAL_MB} MB)", filled = true, tag = "voice-download", onClick = onDownload)
                }
            }
        }
        BibleyVoices.forEach { v ->
            val on = v.id == prefs.voice
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(bc.bg).pillOutline(RoundedCornerShape(22.dp))
                .border(1.dp, if (on) c.gold else c.border, RoundedCornerShape(22.dp)).padding(horizontal = 10.dp, vertical = 9.dp).testTag("voice-${v.id}"),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.size(10.dp).clip(CircleShape).background(if (on) c.gold else c.inkSoft.copy(alpha = 0.6f)))
                Column(Modifier.weight(1f)) {
                    Text(v.name + if (v.id == DEFAULT_VOICE) " \u00b7 recommended" else "", fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold,
                        fontSize = 15.sp, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(v.description, fontFamily = BibleyFonts.SourceSerif, fontSize = 12.sp, color = c.inkSoft)
                }
                Pill(if (on) "Chosen" else "Use", filled = false, tag = "use-${v.id}") { onUse(v.id) }
                Pill(if (previewing == v.id) "\u2026" else "Play", filled = previewing == v.id, tag = "play-${v.id}") { onTry(v.id) }
            }
        }
    }
}

/** The sheet's state line (bibley-drama.js stateLine()). */
internal fun stateLine(p: VoicePrefs, m: VoiceModelState): String = when {
    !p.natural -> "Settings > Audio is set to your device voice. Choose Bibley Voice there to use it."
    m.stage == VoiceStage.READY -> "Ready on this device. Works offline."
    m.stage == VoiceStage.DOWNLOADING -> "Downloading Bibley Voice ${m.pct}%\u2026"
    m.stage == VoiceStage.LOADING -> "Getting Bibley Voice ready\u2026"
    m.stage == VoiceStage.ERROR -> "Bibley Voice couldn't load here, so your device's best English voice reads instead."
    m.cached -> "Downloaded. Works offline."
    else -> "Downloads once (about ${com.bibley.feature.audio.kokoro.BibleyVoiceModel.TOTAL_MB} MB) the first time you listen, then works offline."
}

@Composable
private fun Note(t: String) {
    Text(t, fontFamily = BibleyFonts.SourceSerif, fontSize = 13.sp, lineHeight = 19.sp, color = Bibley.colors.inkSoft, modifier = Modifier.padding(horizontal = 2.dp))
}

@Composable
private fun Pill(label: String, filled: Boolean, tag: String, onClick: () -> Unit) {
    val c = Bibley.colors
    val bc = barColors(c)
    Box(Modifier.height(34.dp).clip(RoundedCornerShape(50)).background(if (filled) c.action else bc.btn)
        .border(1.dp, if (filled) c.action else c.border, RoundedCornerShape(50)).clickable(onClick = onClick).padding(horizontal = 12.dp).testTag(tag),
        contentAlignment = Alignment.Center) {
        Text(label, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = 12.5.sp, color = if (filled) bc.bg else c.gold)
    }
}

/** A Bibley sheet from the bottom (the web's .fx-sheet): title, close, body. */
@Composable
internal fun AudioSheet(title: String, onDismiss: () -> Unit, content: @Composable () -> Unit) {
    val c = Bibley.colors
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().clickable(onClick = onDismiss), contentAlignment = Alignment.BottomCenter) {
            Surface(Modifier.fillMaxWidth().clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {}, color = c.background,
                shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp), border = BorderStroke(1.dp, c.border)) {
                Column(Modifier.navigationBarsPadding()) {
                    Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 6.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        Box(Modifier.size(44.dp).clip(CircleShape).clickable(onClick = onDismiss), contentAlignment = Alignment.Center) {
                            Icon(AudioIcons.Close, "Close", tint = c.inkSoft, modifier = Modifier.size(20.dp))
                        }
                    }
                    HorizontalDivider(color = c.border)
                    content()
                }
            }
        }
    }
}

/** Plays a Bibley Voice sample in the web app (BibleyVoice.preview). Only the six known ids get through. */
fun webPreviewScript(id: String): String {
    val safe = BibleyVoices.firstOrNull { it.id == id }?.id ?: DEFAULT_VOICE
    return "(function(){var BV=window.BibleyVoice;if(BV&&BV.preview){try{BV.preview('$safe')}catch(e){}}})()"
}

/** Opens the web reader on this chapter and reads it there from verse index [idx] (Bibley Voice / recorded narration). */
fun webListenScript(bookIdx: Int, chapter: Int, idx: Int): String =
    "(function(){var C=window.BibleyCore;if(!C)return;try{C.goTo($bookIdx,$chapter)}catch(e){}var n=0;" +
        "(function go(){var T=C.tts,vs=null;try{vs=C.paneVerses&&C.paneVerses('a')}catch(e){}" +
        "if(T&&vs&&vs.length){T.speak('a',$idx)}else if(++n<80)setTimeout(go,100)})()})()"

@Composable
internal fun AudioHeader(title: String, onBack: () -> Unit) {
    val c = Bibley.colors
    Column {
        Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(40.dp).clip(CircleShape).clickable(onClick = onBack), contentAlignment = Alignment.Center) {
                Icon(com.bibley.core.ui.BibleyIcons.Back, "Back", tint = c.inkSoft, modifier = Modifier.size(20.dp))
            }
            Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(horizontal = 6.dp))
        }
        HorizontalDivider(color = c.border)
    }
}
