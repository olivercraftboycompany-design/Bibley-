package com.bibley.feature.audio

import com.bibley.core.model.Verse
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.nav.Playback
import kotlin.coroutines.Continuation
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FakeSpeaker : Speaker {
    override var listener: Speaker.Listener? = null
    val spoken = mutableListOf<List<Pair<String, String>>>()
    val rates = mutableListOf<Float>()
    var stops = 0
    val samples = mutableListOf<String>()
    override fun speak(items: List<Pair<String, String>>, rate: Float) { spoken += items; rates += rate }
    override fun stop() { stops++ }
    override fun sample(text: String, rate: Float) { samples += text }
    val last get() = spoken.last()
    /** The id the speaker would report for verse index [i] of the latest queue. */
    fun id(i: Int) = last.first { it.first.endsWith(":$i") }.first
}

class NarratorTest {
    private val chapters = mutableListOf<Triple<String, Int, Int>>()
    private val moved = mutableListOf<Triple<String, Int, Int>>()

    private fun verses(n: Int) = (1..n).map { Verse(it, "Verse $it text.") }

    private fun narrator(kv: InMemoryKvStore = InMemoryKvStore(), speaker: FakeSpeaker = FakeSpeaker(), size: (Int, Int) -> Int = { _, _ -> 5 }) =
        Narrator(CoroutineScope(Dispatchers.Unconfined), speaker, AudioPrefs(kv),
            loadChapter = { v, b, c -> chapters += Triple(v, b, c); verses(size(b, c)) },
            onChapter = { v, b, c -> moved += Triple(v, b, c) }) to speaker

    @Test fun readsTheChapterVerseByVerseAndMarksTheVerse() {
        val (n, sp) = narrator()
        n.play("kjv", 42, 3)
        assertEquals(PlayStatus.PLAYING, n.state.value.status)
        assertEquals(5, sp.last.size)
        assertEquals("Verse 1 text.", sp.last[0].second)
        assertEquals(0.95f, sp.rates.last(), 0f)
        assertEquals(1, Playback.reading.value?.verse)
        sp.listener!!.onStart(sp.id(2))
        assertEquals(2, n.state.value.idx)
        assertEquals("John 3:3", n.state.value.ref)
        assertEquals(3, Playback.reading.value?.verse)
        assertEquals("kjv", Playback.reading.value?.version)
        assertEquals(0.6f, n.state.value.progress, 0.001f)
    }

    @Test fun pauseStartsTheVerseAgain() {
        val (n, sp) = narrator()
        n.play("kjv", 42, 3)
        sp.listener!!.onStart(sp.id(3))
        n.pause()
        assertEquals(PlayStatus.PAUSED, n.state.value.status)
        assertTrue(sp.stops > 0)
        val before = sp.spoken.size
        n.seek(1) // paused: only the marker moves
        assertEquals(before, sp.spoken.size)
        assertEquals(1, n.state.value.idx)
        n.toggle()
        assertEquals(PlayStatus.PLAYING, n.state.value.status)
        assertEquals("Verse 2 text.", sp.last[0].second)
        assertEquals(4, sp.last.size)
    }

    @Test fun pauseDuringFirstLoadDoesNotSpeakAndResumeUsesTheRequestedVerse() {
        val sp = FakeSpeaker()
        var block = true
        var delayed: Continuation<Unit>? = null
        val n = Narrator(CoroutineScope(Dispatchers.Unconfined), sp, AudioPrefs(InMemoryKvStore()),
            loadChapter = { _, _, _ ->
                if (block) suspendCoroutine<Unit> { delayed = it }
                verses(5)
            })
        n.play("kjv", 42, 3, from = 3)
        n.toggle()
        assertEquals(PlayStatus.PAUSED, n.state.value.status)
        block = false
        delayed!!.resume(Unit)
        assertTrue(sp.spoken.isEmpty())
        assertTrue(n.resume())
        assertEquals("Verse 4 text.", sp.last[0].second)
    }

    @Test fun pauseDuringAutoAdvanceKeepsTheNextChapterSilent() {
        val sp = FakeSpeaker()
        var block = true
        var delayed: Continuation<Unit>? = null
        val n = Narrator(CoroutineScope(Dispatchers.Unconfined), sp, AudioPrefs(InMemoryKvStore()),
            loadChapter = { _, _, c ->
                if (c == 4 && block) suspendCoroutine<Unit> { delayed = it }
                verses(5)
            })
        n.play("kjv", 42, 3)
        sp.listener!!.onDone(sp.id(4))
        assertEquals(PlayStatus.LOADING, n.state.value.status)
        assertEquals(4, n.state.value.chapter)
        n.pause()
        block = false
        delayed!!.resume(Unit)
        assertEquals(1, sp.spoken.size)
        assertTrue(n.resume())
        assertEquals(4, n.state.value.chapter)
        assertEquals(2, sp.spoken.size)
    }

    @Test fun skipsAreClampedToTheChapter() {
        val (n, sp) = narrator()
        n.play("kjv", 42, 3, from = 4)
        n.nextVerse()
        assertEquals(4, n.state.value.idx)
        n.seek(0); n.prevVerse()
        assertEquals(0, n.state.value.idx)
        assertEquals(5, sp.last.size)
    }

    @Test fun oldCallbacksAreIgnored() {
        val (n, sp) = narrator()
        n.play("kjv", 42, 3)
        val stale = sp.id(4)
        n.seek(1)
        sp.listener!!.onStart(stale)
        assertEquals(1, n.state.value.idx)
        sp.listener!!.onDone(stale)
        assertEquals(PlayStatus.PLAYING, n.state.value.status)
        assertEquals(1, chapters.size)
    }

    @Test fun newSpeedIsSavedAndTheVerseStartsAgain() = runBlocking {
        val kv = InMemoryKvStore(mapOf(AudioKeys.SETTINGS to """{"theme":"dark"}"""))
        val (n, sp) = narrator(kv)
        n.play("kjv", 42, 3)
        sp.listener!!.onStart(sp.id(2))
        n.cycleSpeed()
        assertEquals(1.15f, sp.rates.last(), 0.0001f)
        assertEquals("Verse 3 text.", sp.last[0].second)
        assertEquals(1.15, AudioPrefs(kv).rateNow(), 0.0)
        assertTrue(kv.get(AudioKeys.SETTINGS)!!.contains("\"theme\":\"dark\""))
    }

    @Test fun keepsPlayingIntoTheNextChapterAndTheReaderFollows() {
        val (n, sp) = narrator()
        n.play("bsb", 42, 21)
        sp.listener!!.onDone(sp.id(4))
        assertEquals(Triple("bsb", 43, 1), chapters.last())
        assertEquals(Triple("bsb", 43, 1), moved.last())
        assertEquals(PlayStatus.PLAYING, n.state.value.status)
        assertEquals("Acts 1:1", n.state.value.ref)
    }

    @Test fun stopsAtTheEndWhenKeepPlayingIsOff() {
        val (n, sp) = narrator(InMemoryKvStore(mapOf(AudioKeys.DRAMA to """{"cont":false}""")))
        n.play("kjv", 0, 1)
        sp.listener!!.onDone(sp.id(4))
        assertEquals(PlayStatus.STOPPED, n.state.value.status)
        assertTrue(n.state.value.active) // the bar stays; Play starts the chapter again
        assertNull(Playback.reading.value)
        n.toggle()
        assertEquals(PlayStatus.PLAYING, n.state.value.status)
        assertEquals(Triple("kjv", 0, 1), chapters.last())
    }

    @Test fun lockScreenSkipsMoveByChapter() {
        val (n, _) = narrator()
        n.play("kjv", 1, 1)
        n.chapter(-1)
        assertEquals(Triple("kjv", 0, 50), chapters.last())
        assertEquals(Triple("kjv", 0, 50), moved.last())
        n.chapter(1)
        assertEquals(Triple("kjv", 1, 1), chapters.last())
    }

    @Test fun emptyChapterSaysSo() {
        val (n, sp) = narrator(size = { _, _ -> 0 })
        n.play("nkjv", 42, 3)
        assertEquals(PlayStatus.STOPPED, n.state.value.status)
        assertTrue(n.state.value.error!!.contains("couldn't load"))
        assertTrue(sp.spoken.isEmpty())
    }

    @Test fun errorsAndCloseAndSample() {
        val (n, sp) = narrator()
        n.play("kjv", 42, 3)
        sp.listener!!.onError(sp.id(0))
        assertEquals(PlayStatus.STOPPED, n.state.value.status)
        assertEquals("Read-aloud isn't available on this device", n.state.value.error)
        n.play("kjv", 42, 3)
        n.sample()
        assertEquals(PlayStatus.PAUSED, n.state.value.status)
        assertEquals(Narrator.SAMPLE, sp.samples.last())
        n.dismiss()
        assertFalse(n.state.value.active)
        assertNull(Playback.reading.value)
    }

    @Test fun chapterSteps() {
        assertEquals(43 to 1, Narrator.nextChapter(42, 21))
        assertNull(Narrator.nextChapter(65, 22))
        assertEquals(0 to 50, Narrator.prevChapter(1, 1))
        assertNull(Narrator.prevChapter(0, 1))
    }

    @Test fun webScriptsOnlyCarryKnownValues() {
        assertTrue(webPreviewScript("am_fenrir").contains("preview('am_fenrir')"))
        assertTrue(webPreviewScript("x');alert(1);//").contains("preview('af_heart')"))
        assertTrue(webListenScript(42, 3, 15).contains("C.goTo(42,3)"))
        assertTrue(webListenScript(42, 3, 15).contains("T.speak('a',15)"))
    }
}
