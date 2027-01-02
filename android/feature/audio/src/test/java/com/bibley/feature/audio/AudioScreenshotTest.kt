package com.bibley.feature.audio

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Playback
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** The player bar (with the verse being read marked the way the reader marks it) and the Voice sheet, 411 dp. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
@OptIn(com.github.takahirom.roborazzi.ExperimentalRoborazziApi::class)
class AudioScreenshotTest {
    @get:Rule val compose = createComposeRule()
    private val repoRoot = File("../../..")

    private val playing = PlayerState(PlayStatus.PLAYING, "kjv", 42, 3, idx = 15, count = 36, verse = 16, rate = 0.95)
    private val prefs = VoicePrefs("natural", "am_michael", true)
    private val john = listOf(
        15 to "That whosoever believeth in him should not perish, but have eternal life.",
        16 to "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.",
        17 to "For God sent not his Son into the world to condemn the world; but that the world through him might be saved.",
    )

    private fun shot(name: String) = compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path)

    private fun bar(name: String, look: BibleyLook, s: PlayerState) {
        compose.setContent {
            BibleyTheme(look) {
                val c = Bibley.colors
                Column(Modifier.fillMaxWidth().background(c.background)) {
                    Text("John 3", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.padding(start = 20.dp, top = 18.dp, bottom = 10.dp))
                    Text(buildAnnotatedString {
                        john.forEach { (n, t) ->
                            withStyle(SpanStyle(color = c.gold)) { append("$n\u2009") }
                            withStyle(SpanStyle(background = if (n == s.verse) Playback.readingColor(c) else androidx.compose.ui.graphics.Color.Unspecified)) { append(t) }
                            append(" ")
                        }
                    }, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.padding(horizontal = 20.dp))
                    Box(Modifier.height(24.dp))
                    PlayerBarContent(s, prefs, {}, {}, {}, {}, {}, {})
                }
            }
        }
        compose.waitForIdle()
        shot(name)
    }

    private fun voices(name: String, look: BibleyLook, p: VoicePrefs, m: VoiceModelState, previewing: String? = null) {
        compose.setContent {
            BibleyTheme(look) {
                Column(Modifier.fillMaxWidth().background(Bibley.colors.background)) {
                    AudioHeader("Voice") {}
                    VoiceSheetBody(p, m, previewing, {}, {}, {})
                    Text("Recap music", style = MaterialTheme.typography.titleSmall, color = Bibley.colors.inkSoft, modifier = Modifier.padding(start = 16.dp, top = 4.dp, bottom = 6.dp))
                    HymnsRowContent(HymnState(previewing != null, 0), {}, {}, Modifier.padding(horizontal = 14.dp))
                }
            }
        }
        compose.waitForIdle()
        shot(name)
    }

    @Test fun barLight() = bar("audio-bar-light", BibleyLook.LIGHT, playing)
    @Test fun barDark() = bar("audio-bar-dark", BibleyLook.DARK, playing)
    @Test fun barSepiaPausedFast() = bar("audio-bar-sepia-paused", BibleyLook.SEPIA, playing.copy(status = PlayStatus.PAUSED, rate = 1.35))
    @Test fun barDarkLoading() = bar("audio-bar-dark-loading", BibleyLook.DARK, playing.copy(status = PlayStatus.LOADING, idx = 0, verse = 0, count = 0))
    @Test fun voicesLight() = voices("audio-voices-light", BibleyLook.LIGHT, prefs, VoiceModelState())
    @Test fun voicesDark() = voices("audio-voices-dark", BibleyLook.DARK, prefs, VoiceModelState())
    @Test fun voicesDownloadingLight() = voices("audio-voices-downloading-light", BibleyLook.LIGHT, prefs, VoiceModelState(VoiceStage.DOWNLOADING, 42))
    @Test fun voicesReadyDark() = voices("audio-voices-ready-dark", BibleyLook.DARK, prefs, VoiceModelState(VoiceStage.READY, 100, true), previewing = "am_michael")
    @Test fun voicesDeviceModeDark() = voices("audio-voices-device-dark", BibleyLook.DARK, VoicePrefs("device", "af_heart", true), VoiceModelState())

    private val recorded = playing.copy(engine = Engine.RECORDED, version = "bsb", reader = "Barry Hays")
    private val natural = playing.copy(engine = Engine.NATURAL, speaker = "Jesus", voiceName = "Michael")
    @Test fun barRecordedLight() = bar("audio-bar-recorded-light", BibleyLook.LIGHT, recorded)
    @Test fun barRecordedDark() = bar("audio-bar-recorded-dark", BibleyLook.DARK, recorded)
    @Test fun barBibleyVoiceLight() = bar("audio-bar-bibleyvoice-light", BibleyLook.LIGHT, natural)
    @Test fun barBibleyVoiceDark() = bar("audio-bar-bibleyvoice-dark", BibleyLook.DARK, natural)
    @Test fun barDownloadingLight() = bar("audio-bar-downloading-light", BibleyLook.LIGHT, natural.copy(wait = "Downloading voice 18%"))
    @Test fun barDownloadingDark() = bar("audio-bar-downloading-dark", BibleyLook.DARK, natural.copy(wait = "Downloading voice 18%"))

    private fun ask(name: String, look: BibleyLook) {
        compose.setContent { BibleyTheme(look) { Box(Modifier.fillMaxWidth().height(600.dp).background(Bibley.colors.background)) { AskBibleyVoice {} } } }
        compose.waitForIdle()
        com.github.takahirom.roborazzi.captureScreenRoboImage(File(repoRoot, "android/build/shots/$name.png").path)
    }
    @Test fun askLight() = ask("audio-ask-light", BibleyLook.LIGHT)
    @Test fun askDark() = ask("audio-ask-dark", BibleyLook.DARK)
}
