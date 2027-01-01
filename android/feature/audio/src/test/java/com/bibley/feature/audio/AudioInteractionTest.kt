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

    @Test fun useSavesTheVoiceInTheWebsKey() {
        val kv = InMemoryKvStore(mapOf(AudioKeys.VOICE to """{"mode":"natural","used":true}"""))
        val prefs = AudioPrefs(kv)
        val tried = mutableListOf<String>()
        compose.setContent {
            BibleyTheme {
                VoiceSheetBody(VoicePrefs("natural", DEFAULT_VOICE, false), onUse = { runBlocking { prefs.useVoice(it) } }, onTry = { tried += it }, onBibleyVoice = null)
            }
        }
        compose.onNodeWithText("Heart \u00b7 recommended").assertExists()
        compose.onNodeWithTag("use-am_fenrir").performScrollTo().performClick()
        compose.onNodeWithTag("play-bm_george").performScrollTo().performClick()
        val saved = runBlocking { kv.get(AudioKeys.VOICE)!! }
        assertEquals("am_fenrir", decodeVoicePrefs(saved).voice)
        assertEquals(true, decodeVoicePrefs(saved).asked)
        assertEquals(true, saved.contains("\"used\":true"))
        assertEquals(listOf("bm_george"), tried)
    }
}
