package com.bibley.feature.audio

import com.bibley.core.model.Verse
import com.bibley.feature.audio.kokoro.PcmOut
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DramaHymnsTest {
    @Test fun speakersFromQuotesLikeTheWeb() {
        val vs = listOf(
            Verse(3, "And God said, \u201cLet there be light,\u201d and there was light."),
            Verse(4, "Jesus answered, \u201cTruly I tell you.\u201d"),
            Verse(5, "\u201cHow can this be?\u201d asked Nicodemus."),
        )
        val l = Drama.linesOf(vs, 0)
        assertEquals(listOf("", "God", "", "", "Jesus", "Jesus", ""), l.map { it.speaker })
        assertEquals("And God said,", l[0].text)
        assertEquals("God", l[1].speaker)
        assertEquals("\u201cLet there be light,\u201d", l[1].text)
        assertEquals("and there was light.", l[2].text)
        assertEquals("Jesus", l.first { it.text.startsWith("\u201cTruly") }.speaker)
        // a quote at the start of a verse keeps the last speaker when nothing names one
        assertEquals("Jesus", l.first { it.text.startsWith("\u201cHow") }.speaker)
        assertEquals(2, l.last().verseIdx)
        assertEquals("Jesus", Drama.canon("the Lord", 42))
        assertEquals("God", Drama.canon("the LORD", 10))
        assertEquals("Peter", Drama.canon("Simon Peter", 42))
    }

    @Test fun speakerColoursMatchTheWeb() {
        assertNull(Drama.colorOf("Narrator"))
        assertEquals(0xFFD4B36A, Drama.colorOf("God"))
        assertEquals(0xFFD9675F, Drama.colorOf("Jesus"))
        // FNV-1a of "Peter" (the web's hash()) = 2356683305 -> % 10 = 5
        assertEquals(2356683305L, Drama.hash("Peter"))
        assertEquals(0xFF5FB3AD, Drama.colorOf("Peter"))
    }

    @Test fun hymnCanPauseWhileWaitingForFocusAndStopClearsItsSession() = runBlocking {
        val ready = CompletableDeferred<Boolean>()
        var sounds = 0
        val pcm = object : PcmOut {
            override suspend fun play(samples: FloatArray, sampleRate: Int) { sounds++ }
            override fun pause() {}
            override fun resume() {}
            override fun stop() {}
        }
        val player = HymnPlayer(CoroutineScope(Dispatchers.Unconfined), pcm)
        player.preparePlayback = { ready.await() }
        player.play()
        assertTrue(player.state.value.playing)
        player.pause()
        ready.complete(true)
        assertEquals(0, sounds)
        assertFalse(player.state.value.playing)
        assertTrue(player.state.value.engaged)
        player.next()
        assertEquals("Amazing Grace", player.state.value.track.sub)
        player.stop()
        assertFalse(player.state.value.engaged)
    }

    @Test fun hymnsParseAndRender() {
        assertEquals(440.0, Hymns.freq("A4"), 1e-9)
        assertEquals(392.0, Hymns.freq("G4"), 0.01)
        assertEquals(97.999, Hymns.freq("G2"), 0.01)
        val p = Hymns.parse("G4:2 -:1 B4:0.5")
        assertEquals(3, p.size); assertEquals(0.0, p[1].first, 0.0); assertEquals(0.5, p[2].second, 0.0)
        val h = Hymns.TRACKS[1]
        val pcm = Hymns.render(h)
        assertTrue(pcm.size >= (Hymns.seconds(h) * Hymns.RATE).toInt())
        val peak = pcm.maxOf { kotlin.math.abs(it) }
        assertTrue("peak $peak", peak in 0.05f..1f)
        // silence before the first note (0.15 s lead-in)
        assertTrue(pcm.take(Hymns.RATE / 10).all { kotlin.math.abs(it) < 1e-3f })
    }
}
