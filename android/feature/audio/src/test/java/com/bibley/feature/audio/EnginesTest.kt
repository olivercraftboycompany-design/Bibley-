package com.bibley.feature.audio

import com.bibley.core.model.Verse
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.KvStore
import kotlin.coroutines.Continuation
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FakeRecorded : RecordedAudio {
    override var listener: RecordedAudio.Listener? = null
    data class Play(val url: String, val at: Double?, val frac: Double, val rate: Float)
    val plays = mutableListOf<Play>()
    val rates = mutableListOf<Float>()
    val prefetched = mutableListOf<String>()
    var pos: Double? = 12.5
    var stops = 0
    override fun play(url: String, atSec: Double?, frac: Double, rate: Float) { plays += Play(url, atSec, frac, rate) }
    override fun pause(): Double? = pos
    override fun stop() { stops++ }
    override fun setRate(rate: Float) { rates += rate }
    override fun prefetch(url: String) { prefetched += url }
}

class FakeNatural(state: VoiceModelState = VoiceModelState(VoiceStage.READY, 100, true)) : NaturalVoice {
    override var listener: Speaker.Listener? = null
    override val model = MutableStateFlow(state)
    override var voice: String = DEFAULT_VOICE
    val spoken = mutableListOf<List<Pair<String, String>>>()
    val voices = mutableListOf<String>()
    var held = false
    var stops = 0
    val previews = mutableListOf<String>()
    override fun speak(items: List<Pair<String, String>>, rate: Float) { spoken += items; voices += voice }
    override fun stop() { stops++; held = false }
    override fun sample(text: String, rate: Float) {}
    override fun pauseAudio(): Boolean { held = true; return true }
    override fun resumeAudio(): Boolean { val h = held; held = false; return h }
    override fun preview(voice: String, rate: Float, done: () -> Unit) { previews += voice; done() }
    override fun download() {}
    val last get() = spoken.last()
    fun id(k: Int) = last[k].first
}

class EnginesTest {
    private val john3 = listOf(
        Verse(1, "There was a man of the Pharisees named Nicodemus, a ruler of the Jews."),
        Verse(2, "He came to Jesus by night and said, \u201cRabbi, we know that You are a teacher who has come from God.\u201d"),
        Verse(3, "Jesus replied, \u201cTruly, truly, I tell you, no one can see the kingdom of God unless he is born again.\u201d"),
        Verse(4, "Nicodemus asked, \u201cHow can a man be born when he is old?\u201d"),
    )

    private fun narrator(kv: InMemoryKvStore = InMemoryKvStore(), rec: FakeRecorded? = FakeRecorded(), nat: FakeNatural? = null, online: Boolean = true, dev: FakeSpeaker = FakeSpeaker()) =
        Narrator(CoroutineScope(Dispatchers.Unconfined), dev, AudioPrefs(kv), loadChapter = { _, _, _ -> john3 }, natural = nat, recorded = rec, online = { online })

    @Test fun bsbPlaysTheRecordingAndTheVerseFollowsIt() {
        val rec = FakeRecorded()
        val n = narrator(rec = rec)
        n.play("bsb", 42, 3)
        val s = n.state.value
        assertEquals(Engine.RECORDED, s.engine)
        assertEquals("Barry Hays", s.reader)
        assertEquals("Starting the recording\u2026", s.name)
        assertEquals(Recordings.url("bsb", 42, 3), rec.plays.last().url)
        assertEquals(0.0, rec.plays.last().frac, 0.0)
        rec.listener!!.onStart()
        assertEquals("Narrator", n.state.value.name)
        assertEquals(Recordings.url("bsb", 42, 4), rec.prefetched.last())
        rec.listener!!.onTime(0.7)
        assertEquals(Recordings.verseAt(Recordings.starts(john3.map { it.text }), 0.7), n.state.value.idx)
        assertTrue(n.state.value.idx > 0)
    }

    @Test fun recordingPauseKeepsTheSpotAndSpeedChangesInPlace() = runBlocking {
        val kv = InMemoryKvStore()
        val rec = FakeRecorded()
        val n = narrator(kv, rec)
        n.play("web", 42, 3)
        rec.listener!!.onStart()
        n.cycleSpeed()
        assertEquals(1, rec.plays.size) // not started again
        assertEquals((1.15 / 0.95).toFloat(), rec.rates.last(), 0.001f)
        assertEquals(1.15, AudioPrefs(kv).rateNow(), 0.0)
        rec.pos = 33.0
        n.pause()
        assertEquals(PlayStatus.PAUSED, n.state.value.status)
        n.toggle()
        assertEquals(33.0, rec.plays.last().at!!, 0.0)
        assertEquals(PlayStatus.PLAYING, n.state.value.status)
        // seek while paused drops the spot and starts at the verse
        n.pause(); n.seek(2); n.toggle()
        assertNull(rec.plays.last().at)
        assertEquals(Recordings.starts(john3.map { it.text })[2], rec.plays.last().frac, 1e-9)
    }

    @Test fun pauseBeforeRecordingStartsKeepsTheRequestedVerse() {
        val rec = FakeRecorded().apply { pos = null }
        val n = narrator(rec = rec)
        n.play("bsb", 42, 3, from = 2)
        val frac = rec.plays.last().frac
        assertTrue(frac > 0.0)
        n.pause(); n.resume()
        assertNull(rec.plays.last().at)
        assertEquals(frac, rec.plays.last().frac, 0.0)
        rec.listener!!.onSystemPause(null)
        n.resume()
        assertNull(rec.plays.last().at)
        assertEquals(frac, rec.plays.last().frac, 0.0)
    }

    @Test fun stopOrDismissDuringRecordingLookupDoesNotRestartAudio() {
        for (resume in listOf(false, true)) {
            val rec = FakeRecorded()
            val dev = FakeSpeaker()
            var delayed: Continuation<Unit>? = null
            var block = false
            val base = InMemoryKvStore()
            val kv = object : KvStore by base {
                override suspend fun get(key: String): String? {
                    if (block && key == AudioKeys.NARRATION) suspendCoroutine<Unit> { delayed = it }
                    return base.get(key)
                }
            }
            val n = Narrator(CoroutineScope(Dispatchers.Unconfined), dev, AudioPrefs(kv),
                loadChapter = { _, _, _ -> john3 }, recorded = rec)
            n.play("bsb", 42, 3)
            block = true
            if (resume) { n.pause(); n.resume() } else n.seek(2)
            assertEquals(PlayStatus.LOADING, n.state.value.status)
            if (resume) n.dismiss() else n.stop()
            block = false
            delayed!!.resume(Unit)
            assertEquals(1, rec.plays.size)
            assertTrue(dev.spoken.isEmpty())
            assertEquals(PlayStatus.STOPPED, n.state.value.status)
        }
    }

    @Test fun seekingWithoutARecordingHonorsBibleyVoice() {
        val rec = FakeRecorded(); val nat = FakeNatural(); val dev = FakeSpeaker()
        var online = true
        val n = Narrator(CoroutineScope(Dispatchers.Unconfined), dev, AudioPrefs(InMemoryKvStore()),
            loadChapter = { _, _, _ -> john3 }, natural = nat, recorded = rec, online = { online })
        n.play("bsb", 42, 3)
        online = false
        n.seek(2)
        assertEquals(Engine.NATURAL, n.state.value.engine)
        assertEquals(2, n.state.value.idx)
        assertEquals(1, rec.plays.size)
        assertTrue(dev.spoken.isEmpty())
    }

    @Test fun otherVersionsOfflineOrSwitchedOffUseAVoice() {
        val rec = FakeRecorded()
        narrator(rec = rec).apply { play("kjv", 42, 3); assertEquals(Engine.DEVICE, state.value.engine) }
        narrator(rec = rec, online = false).apply { play("bsb", 42, 3); assertEquals(Engine.DEVICE, state.value.engine) }
        narrator(InMemoryKvStore(mapOf(AudioKeys.NARRATION to """{"on":false}""")), rec).apply { play("bsb", 42, 3); assertEquals(Engine.DEVICE, state.value.engine) }
        assertTrue(rec.plays.isEmpty())
    }

    @Test fun aFailedRecordingHandsOverToBibleyVoiceAtThatVerse() {
        val rec = FakeRecorded(); val nat = FakeNatural()
        val n = narrator(InMemoryKvStore(mapOf(AudioKeys.VOICE to """{"asked":true}""")), rec, nat)
        n.play("bsb", 42, 3)
        rec.listener!!.onStart()
        rec.listener!!.onFail("offline", 0.8)
        val s = n.state.value
        assertEquals(Engine.NATURAL, s.engine)
        assertTrue(s.notice!!.contains("Bibley Voice is reading instead"))
        assertEquals(Recordings.verseAt(Recordings.starts(john3.map { it.text }), 0.8), s.idx)
        // the failed chapter is not tried again this session
        n.play("bsb", 42, 3)
        assertEquals(Engine.NATURAL, n.state.value.engine)
        assertEquals(1, rec.plays.size)
    }

    @Test fun bibleyVoiceReadsLinesAndShowsWhoIsSpeaking() {
        val nat = FakeNatural()
        val n = narrator(InMemoryKvStore(mapOf(AudioKeys.VOICE to """{"voice":"bf_emma","asked":true}""")), rec = null, nat = nat)
        n.play("kjv", 42, 3)
        assertEquals(Engine.NATURAL, n.state.value.engine)
        assertEquals("bf_emma", nat.voices.last())
        val texts = nat.last.map { it.second }
        assertTrue(texts.contains("\u201cRabbi, we know that You are a teacher who has come from God.\u201d"))
        val k = texts.indexOf("\u201cTruly, truly, I tell you, no one can see the kingdom of God unless he is born again.\u201d")
        nat.listener!!.onStart(nat.id(k))
        assertEquals("Jesus", n.state.value.speaker)
        assertEquals("Jesus", n.state.value.name)
        assertEquals(2, n.state.value.idx)
        assertEquals("Emma", n.state.value.voiceName)
        // pause holds the sound; Play goes on without starting again
        val before = nat.spoken.size
        n.pause()
        assertTrue(nat.held)
        n.toggle()
        assertEquals(before, nat.spoken.size)
        assertEquals(PlayStatus.PLAYING, n.state.value.status)
        // a callback from the held line is still good after Play
        nat.listener!!.onStart(nat.id(k + 2))
        assertEquals("Nicodemus", n.state.value.speaker)
    }

    @Test fun bibleyVoiceFailingHandsOverToTheDeviceVoice() {
        val nat = FakeNatural(); val dev = FakeSpeaker()
        val n = narrator(InMemoryKvStore(mapOf(AudioKeys.VOICE to """{"asked":true}""")), rec = null, nat = nat, dev = dev)
        n.play("kjv", 42, 3, from = 2)
        nat.listener!!.onError(nat.id(0))
        assertEquals(Engine.DEVICE, n.state.value.engine)
        assertEquals(2, n.state.value.idx)
        assertTrue(dev.last[0].second.startsWith("Jesus replied"))
        assertTrue(n.state.value.notice!!.contains("device's voice"))
    }

    @Test fun asksOnceBeforeTheDownload() = runBlocking {
        val kv = InMemoryKvStore()
        val nat = FakeNatural(VoiceModelState())
        val n = narrator(kv, rec = null, nat = nat)
        n.play("kjv", 42, 3, from = 1)
        assertTrue(n.state.value.ask)
        assertTrue(nat.spoken.isEmpty())
        n.answerAsk(true)
        assertFalse(n.state.value.ask)
        assertTrue(decodeVoicePrefs(kv.get(AudioKeys.VOICE)).asked)
        assertEquals(Engine.NATURAL, n.state.value.engine)
        assertEquals(1, n.state.value.idx)
        assertEquals("Downloading voice\u2026", n.state.value.wait)
        nat.model.value = VoiceModelState(VoiceStage.DOWNLOADING, 37)
        assertEquals("Downloading voice 37%", n.state.value.wait)
        // "Use device voice" in the pill
        n.useDeviceVoice()
        assertEquals(Engine.DEVICE, n.state.value.engine)
        assertNull(n.state.value.wait)
    }

    @Test fun sayingNoKeepsTheDeviceVoiceForTheWebToo() = runBlocking {
        val kv = InMemoryKvStore(mapOf(AudioKeys.VOICE to """{"voice":"am_michael"}"""))
        val n = narrator(kv, rec = null, nat = FakeNatural(VoiceModelState()))
        n.play("kjv", 42, 3)
        n.answerAsk(false)
        val p = decodeVoicePrefs(kv.get(AudioKeys.VOICE))
        assertEquals("device", p.mode); assertTrue(p.asked); assertEquals("am_michael", p.voice)
        assertEquals(Engine.DEVICE, n.state.value.engine)
    }

    @Test fun esvStaysOnTheDeviceVoice() {
        val n = narrator(InMemoryKvStore(mapOf(AudioKeys.VOICE to """{"asked":true}""")), rec = null, nat = FakeNatural())
        n.play("esv", 42, 3)
        assertEquals(Engine.DEVICE, n.state.value.engine)
    }

    @Test fun keepPlayingFollowsTodaysPlan() {
        com.bibley.core.ui.nav.Playback.nextReading = { b, c -> if (b == 42 && c == 3) 18 to 23 else null }
        try {
            val dev = FakeSpeaker()
            val n = narrator(rec = null, dev = dev)
            n.play("kjv", 42, 3)
            dev.listener!!.onDone(dev.last.last().first)
            assertEquals(18, n.state.value.bookIdx); assertEquals(23, n.state.value.chapter)
        } finally { com.bibley.core.ui.nav.Playback.nextReading = null }
    }

    @Test fun sheetSampleUsesBibleyVoiceWhenItCanRun() {
        val nat = FakeNatural()
        val n = narrator(InMemoryKvStore(mapOf(AudioKeys.VOICE to """{"asked":true}""")), rec = null, nat = nat)
        var done = false
        n.sample(voice = "bm_george") { done = true }
        assertEquals(listOf("bm_george"), nat.previews)
        assertTrue(done)
        val dev = FakeSpeaker()
        narrator(InMemoryKvStore(mapOf(AudioKeys.VOICE to """{"mode":"device"}""")), rec = null, nat = nat, dev = dev).sample(voice = "bm_george")
        assertEquals(Narrator.SHORT_SAMPLE, dev.samples.last())
    }

    @Test fun recordingsUrlsAndSync() {
        assertEquals("https://github.com/cubancorona/bibletext-audio/releases/download/bsb-hays-nt-v1/BSB_43_Jhn_003_H.mp3", Recordings.url("bsb", 42, 3))
        assertEquals("https://github.com/cubancorona/bibletext-audio/releases/download/web-williams-ot-v1/WEB_01_050.mp3", Recordings.url("web", 0, 50))
        assertNull(Recordings.url("kjv", 42, 3))
        assertNull(Recordings.url("bsb", 0, 51))
        assertEquals("David Williams", Recordings.reader("web"))
        val st = Recordings.starts(listOf("aaaaaaaaaa", "bbbbbbbbbb", "cccccccccccccccccccccccccccccc"))
        assertEquals(0.0, st[0], 0.0); assertEquals(0.25, st[1], 1e-9); assertEquals(0.5, st[2], 1e-9)
        assertEquals(1, Recordings.verseAt(st, 0.3)); assertEquals(2, Recordings.verseAt(st, 0.99))
        assertEquals(0.5f, Recordings.playbackRate(0.2), 0f); assertEquals(1f, Recordings.playbackRate(0.95), 0f)
    }
}
