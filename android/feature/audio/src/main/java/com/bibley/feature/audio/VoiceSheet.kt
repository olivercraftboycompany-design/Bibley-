package com.bibley.feature.audio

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

/** The Voice sheet (bibley-drama.js openVoices / renderVoices): the six Bibley voices with Use and Play. */
@Composable
fun VoiceSheet(narrator: Narrator, prefs: AudioPrefs, nav: Navigator, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    val vp by prefs.voice().collectAsState(initial = null)
    val st by narrator.state.collectAsState()
    AudioSheet("Voice", onDismiss) {
        val p = vp ?: return@AudioSheet
        VoiceSheetBody(
            prefs = p,
            onUse = { id -> scope.launch { prefs.useVoice(id) } },
            // Bibley Voice itself is made by the web's on-device model, so its sample plays there.
            onTry = { id -> narrator.pause(); onDismiss(); nav.openWeb(webPreviewScript(id)) },
            onBibleyVoice = if (st.active) ({
                val s = narrator.state.value
                narrator.dismiss(); onDismiss()
                nav.openWeb(webListenScript(s.bookIdx, s.chapter, s.idx))
            }) else null,
        )
    }
}

@Composable
internal fun VoiceSheetBody(prefs: VoicePrefs, onUse: (String) -> Unit, onTry: (String) -> Unit, onBibleyVoice: (() -> Unit)?) {
    val c = Bibley.colors
    val bc = barColors(c)
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Note("One voice reads the narration and every character, made right here on your device.")
        Note(stateLine(prefs))
        BibleyVoices.forEach { v ->
            val on = v.id == prefs.voice
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(bc.bg)
                .border(1.dp, if (on) c.gold else c.border, RoundedCornerShape(12.dp)).padding(horizontal = 10.dp, vertical = 9.dp).testTag("voice-${v.id}"),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.size(10.dp).clip(CircleShape).background(if (on) c.gold else c.inkSoft.copy(alpha = 0.6f)))
                Column(Modifier.weight(1f)) {
                    Text(v.name + if (v.id == DEFAULT_VOICE) " \u00b7 recommended" else "", fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold,
                        fontSize = 15.sp, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(v.description, fontFamily = BibleyFonts.SourceSerif, fontSize = 12.sp, color = c.inkSoft)
                }
                Pill(if (on) "Chosen" else "Use", filled = false, tag = "use-${v.id}") { onUse(v.id) }
                Pill("Play", filled = false, tag = "play-${v.id}") { onTry(v.id) }
            }
        }
        if (onBibleyVoice != null) {
            Box(Modifier.padding(top = 6.dp)) { Pill("Listen with Bibley Voice", filled = true, tag = "bibley-voice", onClick = onBibleyVoice) }
        }
    }
}

/** The sheet's state line for the native player (the web's stateLine(), with the device voice reading here). */
internal fun stateLine(p: VoicePrefs): String =
    if (!p.natural) "Settings > Audio is set to your device voice. Choose Bibley Voice there to use it."
    else "Here your device's best English voice reads for now. The voice you choose is the one Bibley Voice uses, and Play lets you hear it."

@Composable
private fun Note(t: String) {
    Text(t, fontFamily = BibleyFonts.SourceSerif, fontSize = 13.sp, lineHeight = 19.sp, color = Bibley.colors.inkSoft, modifier = Modifier.padding(horizontal = 2.dp))
}

@Composable
private fun Pill(label: String, filled: Boolean, tag: String, onClick: () -> Unit) {
    val c = Bibley.colors
    val bc = barColors(c)
    Box(Modifier.height(34.dp).clip(RoundedCornerShape(50)).background(if (filled) c.gold else bc.btn)
        .border(1.dp, if (filled) c.gold else c.border, RoundedCornerShape(50)).clickable(onClick = onClick).padding(horizontal = 12.dp).testTag(tag),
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
                shape = RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp), border = BorderStroke(1.dp, c.border)) {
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
