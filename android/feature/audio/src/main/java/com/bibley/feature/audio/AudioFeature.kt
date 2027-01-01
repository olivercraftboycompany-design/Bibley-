package com.bibley.feature.audio

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.data.BibleyData
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Playback
import com.bibley.core.ui.nav.PlaybackUi
import kotlinx.coroutines.launch

/**
 * Native read-aloud: the reader's Listen button and player bar (through [Playback]), the device voice, the background
 * service with lock-screen controls, and the Voice sheet. Bibley Voice (on-device Kokoro), the recorded BSB / WEB
 * narration and hymns still play in the web app, which the Voice sheet hands over to.
 */
object AudioFeature : Feature {
    /** "audio": the Voice screen on its own (the same list as the sheet), for any screen that wants to open it. */
    const val ROUTE = "audio"

    init { Playback.ui = AudioPlaybackUi }

    override val screens: List<NativeScreen> = listOf(
        NativeScreen(ROUTE) { nav, _ -> VoiceScreen(nav) },
    )
}

internal object AudioPlaybackUi : PlaybackUi {
    @Composable override fun ListenButton(version: String, bookIdx: Int, chapter: Int, modifier: Modifier) {
        val ctx = LocalContext.current
        val n = remember { NativeAudio.get(ctx) }
        com.bibley.feature.audio.ListenButton(n, version, bookIdx, chapter, modifier)
    }

    @Composable override fun Bar(nav: Navigator) = ReaderPlayer(nav)
}

@Composable
private fun VoiceScreen(nav: Navigator) {
    val ctx = LocalContext.current
    val narrator = remember { NativeAudio.get(ctx) }
    val prefs = remember { AudioPrefs(BibleyData.get(ctx).kv) }
    val scope = rememberCoroutineScope()
    val vp by prefs.voice().collectAsState(initial = null)
    Column(Modifier.fillMaxSize().background(Bibley.colors.background)) {
        AudioHeader("Voice") { nav.back() }
        val p = vp ?: return@Column
        VoiceSheetBody(p, onUse = { scope.launch { prefs.useVoice(it) } },
            onTry = { narrator.pause(); nav.openWeb(webPreviewScript(it)) }, onBibleyVoice = null)
    }
}
