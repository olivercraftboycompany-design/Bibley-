package com.bibley.feature.audio

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.BibleyTheme
import kotlinx.coroutines.runBlocking
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class AudioInteractionTest {
    @get:Rule val compose = createComposeRule()

    @Test fun barButtonsDoWhatTheySay() {
        val hits = mutableListOf<String>()
        compose.setContent {
            BibleyTheme {
                PlayerBarContent(PlayerState(PlayStatus.PLAYING, "kjv", 42, 3, 0, 36, 1), VoicePrefs("natural", DEFAULT_VOICE, true),
                    onPlay = { hits += "play" }, onPrev = { hits += "prev" }, onNext = { hits += "next" },
                    onSpeed = { hits += "speed" }, onVoices = { hits += "voices" }, onClose = { hits += "close" })
            }
        }
        compose.onNodeWithContentDescription("Pause").performClick()
        compose.onNodeWithContentDescription("Previous verse").performClick()
        compose.onNodeWithContentDescription("Next verse").performClick()
        compose.onNodeWithTag("bar-speed").performClick()
        compose.onNodeWithContentDescription("Voice").performClick()
        compose.onNodeWithContentDescription("Stop reading").performClick()
        compose.onNodeWithText("John 3:1").assertExists()
        compose.onNodeWithText("DEVICE VOICE").assertExists()
        assertEquals(listOf("play", "prev", "next", "speed", "voices", "close"), hits)
    }

    @Test fun barShowsWhoIsSpeakingAndTheRecordingsReader() {
        var s by androidx.compose.runtime.mutableStateOf(PlayerState(PlayStatus.PLAYING, "bsb", 42, 3, 2, 36, 3, engine = Engine.RECORDED, reader = "Barry Hays", started = false))
        val hits = mutableListOf<String>()
        compose.setContent {
            BibleyTheme { PlayerBarContent(s, VoicePrefs("natural", "bf_emma", true), {}, {}, {}, {}, {}, {}, onUseDevice = { hits += "device" }) }
        }
        compose.onNodeWithText("Starting the recording\u2026").assertExists()
        compose.onNodeWithText("RECORDED \u00b7 BARRY HAYS").assertExists()
        s = s.copy(started = true)
        compose.onNodeWithText("Narrator").assertExists()
        s = PlayerState(PlayStatus.PLAYING, "kjv", 42, 3, 2, 36, 3, engine = Engine.NATURAL, speaker = "Jesus")
        compose.onNodeWithText("Jesus").assertExists()
        compose.onNodeWithText("BIBLEY VOICE \u00b7 EMMA").assertExists()
        s = s.copy(wait = "Downloading voice 40%")
        compose.onNodeWithText("Downloading voice 40%").assertExists()
        compose.onNodeWithText("Downloading Bibley Voice 40% \u00b7 one time, then it works offline").assertExists()
        compose.onNodeWithTag("use-device").performClick()
        assertEquals(listOf("device"), hits)
    }

    @Test fun askBeforeTheDownload() {
        val answers = mutableListOf<Boolean>()
        compose.setContent { BibleyTheme { AskBibleyVoice { answers += it } } }
        compose.onNodeWithText("Use Bibley Voice?").assertExists()
        compose.onNodeWithText("Use device voice").performClick()
        assertEquals(listOf(false), answers)
    }

    @Test fun hymnRowPlaysAndSkips() {
        val hits = mutableListOf<String>()
        compose.setContent { BibleyTheme { HymnsRowContent(HymnState(false, 1), { hits += "play" }, { hits += "next" }) } }
        compose.onNodeWithText("New Britain").assertExists()
        compose.onNodeWithText("Amazing Grace").assertExists()
        compose.onNodeWithContentDescription("Play music").performClick()
        compose.onNodeWithContentDescription("Next hymn").performClick()
        assertEquals(listOf("play", "next"), hits)
    }

    @Test fun useSavesTheVoiceInTheWebsKey() {
        val kv = InMemoryKvStore(mapOf(AudioKeys.VOICE to """{"mode":"natural","used":true}"""))
        val prefs = AudioPrefs(kv)
        val tried = mutableListOf<String>()
        compose.setContent {
            BibleyTheme {
                VoiceSheetBody(VoicePrefs("natural", DEFAULT_VOICE, false), VoiceModelState(), null,
                    onUse = { runBlocking { prefs.useVoice(it) } }, onTry = { tried += it }, onDownload = { tried += "download" })
            }
        }
        compose.onNodeWithText("Heart \u00b7 recommended").assertExists()
        compose.onNodeWithTag("use-am_fenrir").performScrollTo().performClick()
        compose.onNodeWithTag("play-bm_george").performScrollTo().performClick()
        compose.onNodeWithTag("voice-download").performScrollTo().performClick()
        val saved = runBlocking { kv.get(AudioKeys.VOICE)!! }
        assertEquals("am_fenrir", decodeVoicePrefs(saved).voice)
        assertEquals(true, decodeVoicePrefs(saved).asked)
        assertEquals(true, saved.contains("\"used\":true"))
        assertEquals(listOf("bm_george", "download"), tried)
    }
}
