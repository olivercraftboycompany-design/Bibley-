package com.bibley.feature.audio

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.unit.dp
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.data.BibleyData
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Playback
import com.bibley.core.ui.nav.PlaybackUi

/**
 * Native audio: the reader's Listen button and player bar (through [Playback]) with the recorded BSB / WEB narration,
 * Bibley Voice (on-device Kokoro) and the device voice, the dramatised Audio Bible's speaker labels, the background
 * service with lock-screen controls, the Voice sheet with Bibley Voice's download and samples, and Recap's hymns.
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

    @Composable override fun Hymns(modifier: Modifier) = HymnsRow(modifier)

    /** Other read-aloud (a note) is starting: pause the Bible, keeping the verse (Playback.otherSpeech). */
    override fun pause() { NativeAudio.peek()?.pause() }
}

@Composable
private fun VoiceScreen(nav: Navigator) {
    val ctx = LocalContext.current
    val narrator = remember { NativeAudio.get(ctx) }
    val prefs = remember { AudioPrefs(BibleyData.get(ctx).kv) }
    Column(Modifier.fillMaxSize().background(Bibley.colors.background)) {
        AudioHeader("Voice") { nav.back() }
        Column(Modifier.weight(1f)) { VoiceList(narrator, prefs) }
        Text("Recap music", style = MaterialTheme.typography.titleSmall, color = Bibley.colors.inkSoft, modifier = Modifier.padding(start = 16.dp, top = 4.dp, bottom = 6.dp))
        HymnsRow(Modifier.padding(start = 14.dp, end = 14.dp, bottom = 14.dp).navigationBarsPadding())
    }
}
