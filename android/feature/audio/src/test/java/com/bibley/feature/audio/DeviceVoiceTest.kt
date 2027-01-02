package com.bibley.feature.audio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DeviceVoiceTest {
    @Test fun scoresLikeTheWeb() {
        assertEquals(-1, scoreVoice(DeviceVoiceInfo("fr-fr-x-frd-local", "fr-FR", true)))
        // Google network voice: x-…-network (+30), en-US (+6), not local (+3)
        assertEquals(39, scoreVoice(DeviceVoiceInfo("en-us-x-tpf-network", "en-US", false)))
        assertEquals(11, scoreVoice(DeviceVoiceInfo("en-us-x-tpf-local", "en-US", true)))
        assertEquals(-36, scoreVoice(DeviceVoiceInfo("espeak-en", "en-GB", true)))
    }

    @Test fun picksTheBestEnglishVoice() {
        val vs = listOf(
            DeviceVoiceInfo("de-de-x-deb-local", "de-DE", true),
            DeviceVoiceInfo("en-gb-x-gba-local", "en-GB", true),
            DeviceVoiceInfo("en-us-x-iol-network", "en-US", false),
            DeviceVoiceInfo("en-us-x-iol-local", "en-US", true),
        )
        assertEquals("en-us-x-iol-network", bestDeviceVoice(vs)?.name)
        assertNull(bestDeviceVoice(listOf(DeviceVoiceInfo("es-es", "es-ES", true))))
    }
}
