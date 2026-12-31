package com.bibley.feature.audio

import com.bibley.core.model.store.InMemoryKvStore
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AudioPrefsTest {
    @Test fun voicePrefsReadLikeTheWeb() {
        assertEquals(VoicePrefs("natural", "af_heart", false), decodeVoicePrefs(null))
        assertEquals(VoicePrefs("natural", "af_heart", false), decodeVoicePrefs("not json"))
        assertEquals(VoicePrefs("device", "bm_george", true), decodeVoicePrefs("""{"mode":"device","voice":"bm_george","asked":true}"""))
        // only the six voices of the sheet; anything else is Heart
        assertEquals("af_heart", decodeVoicePrefs("""{"voice":"af_nicole"}""").voice)
        assertEquals("Caleb", decodeVoicePrefs("""{"voice":"am_fenrir"}""").voiceName)
        assertEquals("natural", decodeVoicePrefs("""{"mode":"weird"}""").mode)
        assertFalse(decodeVoicePrefs("""{"asked":null}""").asked)
        assertTrue(decodeVoicePrefs("""{"asked":1}""").asked)
    }

    @Test fun useVoiceKeepsEveryOtherField() = runBlocking {
        val kv = InMemoryKvStore(mapOf(AudioKeys.VOICE to """{"mode":"device","used":true,"future":{"x":1}}"""))
        val p = AudioPrefs(kv)
        p.useVoice("bf_emma")
        val saved = obj(kv.get(AudioKeys.VOICE))
        assertEquals("\"bf_emma\"", saved["voice"].toString())
        assertEquals("true", saved["asked"].toString())
        assertEquals("\"device\"", saved["mode"].toString())
        assertEquals("true", saved["used"].toString())
        assertEquals("""{"x":1}""", saved["future"].toString())
        p.useVoice("not_a_voice")
        assertEquals("bf_emma", p.voiceNow().voice)
    }

    @Test fun speedIsTheWebsSetting() = runBlocking {
        val kv = InMemoryKvStore(mapOf(AudioKeys.SETTINGS to """{"theme":"sepia","fontSize":19}"""))
        val p = AudioPrefs(kv)
        assertEquals(0.95, p.rateNow(), 0.0)
        p.setRate(1.15)
        val s = obj(kv.get(AudioKeys.SETTINGS))
        assertEquals("1.15", s["tts"].toString())
        assertEquals("\"sepia\"", s["theme"].toString())
        assertEquals("19", s["fontSize"].toString())
        assertEquals(1.15, p.rateNow(), 0.0)
    }

    @Test fun speedButtonCyclesTheFourSpeeds() {
        assertEquals("1\u00d7", speedFor(0.95).second)
        assertEquals("1.25\u00d7", speedFor(1.2).second)
        assertEquals("0.75\u00d7", speedFor(0.5).second)
        assertEquals(1.15, nextSpeed(0.95), 0.0)
        assertEquals(0.75, nextSpeed(1.35), 0.0)
        assertEquals(0.95, decodeRate("""{"tts":0}"""), 0.0)
    }

    @Test fun keepPlayingAndRecordingsDefaultOn() = runBlocking {
        assertTrue(AudioPrefs(InMemoryKvStore()).keepPlaying())
        assertFalse(AudioPrefs(InMemoryKvStore(mapOf(AudioKeys.DRAMA to """{"cont":false,"single":1}"""))).keepPlaying())
        assertTrue(AudioPrefs(InMemoryKvStore()).recordingsOn())
        assertFalse(AudioPrefs(InMemoryKvStore(mapOf(AudioKeys.NARRATION to """{"on":false}"""))).recordingsOn())
    }
}
