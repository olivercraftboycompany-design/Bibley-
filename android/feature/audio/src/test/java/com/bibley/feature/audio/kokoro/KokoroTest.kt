package com.bibley.feature.audio.kokoro

import com.bibley.feature.audio.Speaker
import com.bibley.feature.audio.VoiceStage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files

class KokoroTest {
    // expected values from the web's own functions (node, bibley-voice.js _test)
    private val john316 = "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life. See John 3:16-17 and Romans 5:8 \u2014 truly."

    @Test fun textIsCutLikeTheWeb() {
        assertEquals("For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life. See John chapter 3 verse 16 to 17 and Romans chapter 5 verse 8 , truly.",
            KokoroText.clean(john316))
        assertEquals(1, KokoroText.chunks(john316).size)
        assertEquals("For God so loved the world, that he gave his only begotten Son," to
            "that whosoever believeth in him should not perish, but have everlasting life. See John chapter 3 verse 16 to 17 and Romans chapter 5 verse 8 , truly.",
            KokoroText.headSplit(KokoroText.chunks(john316)[0]))
        val luke2 = "And it came to pass in those days, that there went out a decree from Caesar Augustus, that all the world should be taxed; (And this taxing was first made when Cyrenius was governor of Syria.) And all went to be taxed, every one into his own city. And Joseph also went up from Galilee, out of the city of Nazareth, into Judaea, unto the city of David, which is called Bethlehem; because he was of the house and lineage of David: To be taxed with Mary his espoused wife, being great with child."
        assertEquals(listOf(
            "And it came to pass in those days, that there went out a decree from Caesar Augustus, that all the world should be taxed; (And this taxing was first made when Cyrenius was governor of Syria.) And all went to be taxed, every one into his own city.",
            "And Joseph also went up from Galilee, out of the city of Nazareth, into Judaea, unto the city of David, which is called Bethlehem; because he was of the house and lineage of David: To be taxed with Mary his espoused wife, being great with child."),
            KokoroText.chunks(luke2))
        assertEquals("The Lord , my shepherd", KokoroText.clean("The <i>Lord</i>\u2014my shepherd\u00b6"))
        val q = KokoroText.queue(listOf(john316, "Short line."))
        assertEquals(listOf(0, 0, 1), q.map { it.first })
        assertEquals(listOf(true, false, true), q.map { it.second })
        assertEquals(1.0f, KokoroText.speed(0.95), 0f)
        assertEquals(0.7f, KokoroText.speed(0.5), 0f)
        assertEquals(1.5f, KokoroText.speed(2.0), 0f)
    }

    private val lex = Lexicon.parse("""{"the":"ði","The":"ðə","Lord":"lˈɔɹd","lord":"lˈɔɹd","is":"ɪz","my":"mI","shepherd":"ʃˈɛpəɹd","I":"ˈI","shall":"ʃˈæl","not":"nˈɑt","want":"wˈɑnt",
        "read":{"ADJ":"ɹˈɛd","DEFAULT":"ɹˈid","VBD":"ɹˈɛd"},"AA":{"DEFAULT":"ˈɑˌɑ","NOUN":null},"love":"lˈʌv","God":"ɡˈɑd","bless":"blˈɛs","walk":"wˈɔk","one":"wˈʌn","hundred":"hˈʌndɹəd",
        "forty":"fˈɔɹɾi","four":"fˈɔɹ","thousand":"θˈWzᵊnd","esc\u0041pe":"x\u00e6"}""")

    @Test fun lexiconReadsMisakisShape() {
        assertEquals("ɹˈid", lex["read"])
        assertEquals("ˈɑˌɑ", lex["AA"])
        assertEquals("xæ", lex["escApe"])
        val f = Files.createTempFile("lex", ".json").toFile().apply { writeText("""{"a":"x", "b" : { "DEFAULT" : "y" } }""") }
        val g = Files.createTempFile("lex", ".json").toFile().apply { writeText("""{"a":"z"}""") }
        assertEquals(mapOf("a" to "z", "b" to "y"), Lexicon.load(listOf(f, g))) // later files win (gold over silver)
    }

    @Test fun phonemesFromTheDictionary() {
        val p = Phonemizer(lex, british = false)
        assertEquals("ðə lˈɔɹd ɪz mI ʃˈɛpəɹd; ˈI ʃˈæl nˈɑt wˈɑnt.", p.phonemize("The LORD is my shepherd; I shall not want."))
        assertEquals("lˈʌvz", p.word("loves"))
        assertEquals("lˈʌvd", p.word("loved"))
        assertEquals("blˈɛsᵻz", p.word("blesses"))
        assertEquals("wˈɔkt", p.word("walked"))
        assertEquals("ɡˈɑdz", p.word("God's"))
        assertEquals("lˈʌvᵻθ", p.word("loveth"))
        assertEquals("wˈʌn hˈʌndɹəd fˈɔɹɾi fˈɔɹ θˈWzᵊnd", p.phonemize("144,000"))
        assertEquals("\"ɡˈɑd ɪz lˈʌv.\"", p.phonemize("\u201cGod is love.\u201d"))
        // a name no dictionary has still comes out as letters Kokoro knows, stressed
        val z = p.word("Zerubbabel")
        assertTrue(z, z.startsWith("z") && 'ˈ' in z && z.all { KokoroVocab.ids(it.toString()).size == 3 })
        assertEquals("one hundred forty-four thousand".replace("-", " "), Numbers.words("144000"))
        assertEquals("twelve", Numbers.words("012"))
    }

    @Test fun tokenIds() {
        assertArrayEquals(longArrayOf(0, 81, 83, 16, 54, 156, 76, 123, 46, 0), KokoroVocab.ids("ðə lˈɔɹd"))
        assertEquals(512, KokoroVocab.ids("a".repeat(900)).size)
    }

    private class FakeRuntime : KokoroRuntime {
        val runs = mutableListOf<Pair<LongArray, FloatArray>>()
        override fun run(ids: LongArray, style: FloatArray, speed: Float): FloatArray { runs += ids to style; return FloatArray(ids.size * 10) { 0.1f } }
    }

    private class FakePcm : PcmOut {
        val played = mutableListOf<Int>()
        var paused = false
        override suspend fun play(samples: FloatArray, sampleRate: Int) { while (paused) delay(5); played += samples.size }
        override fun pause() { paused = true }
        override fun resume() { paused = false }
        override fun stop() { paused = false }
    }

    private fun model(dir: File, rt: FakeRuntime, fetched: MutableList<String>) = BibleyVoiceModel(dir, fetcher = { url, dest, progress ->
        fetched += url
        dest.parentFile.mkdirs()
        when {
            url.endsWith(".onnx") -> dest.writeBytes(ByteArray(10))
            url.endsWith(".bin") -> dest.writeBytes(ByteBuffer.allocate(510 * 256 * 4).order(ByteOrder.LITTLE_ENDIAN).apply { for (i in 0 until 510 * 256) putFloat(i / 256f) }.array())
            else -> dest.writeText("""{"the":"ðə","Lord":"lˈɔɹd","is":"ɪz","my":"mI","shepherd":"ʃˈɛpəɹd"}""")
        }
        progress(dest.length(), dest.length())
    }, runtime = { rt }, io = Dispatchers.IO)

    @Test fun downloadsOnceThenSpeaksWithTheVoiceStyleForItsLength() = runBlocking {
        val dir = Files.createTempDirectory("bv").toFile()
        val rt = FakeRuntime(); val fetched = mutableListOf<String>()
        val m = model(dir, rt, fetched)
        assertFalse(m.isCached())
        val out = m.synth("The Lord is my shepherd.", "af_heart", 1f)
        assertEquals(VoiceStage.READY, m.state.value.stage)
        assertTrue(m.isCached())
        assertEquals(BibleyVoiceModel.PARTS.size, fetched.size)
        assertTrue(fetched.first().startsWith("https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/onnx/model_quantized.onnx"))
        val (ids, style) = rt.runs.last()
        assertEquals(0L, ids.first()); assertEquals(0L, ids.last())
        assertEquals(256, style.size)
        assertEquals((ids.size - 2).toFloat(), style[0], 0f) // row = number of phoneme tokens
        assertEquals(ids.size * 10, out.size)
        // a second model on the same folder needs no download
        val fetched2 = mutableListOf<String>()
        val m2 = model(dir, FakeRuntime(), fetched2)
        assertTrue(m2.state.value.cached)
        m2.synth("The Lord", "bm_george", 1f)
        assertTrue(fetched2.isEmpty())
    }

    @Test fun speakerReportsLinesAndHoldsOnPause() = runBlocking {
        val dir = Files.createTempDirectory("bv").toFile()
        val pcm = FakePcm()
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
        val sp = KokoroSpeaker(model(dir, FakeRuntime(), mutableListOf()), pcm, scope)
        val events = java.util.Collections.synchronizedList(mutableListOf<String>())
        sp.listener = object : Speaker.Listener {
            override fun onStart(id: String) { events += "start $id" }
            override fun onDone(id: String) { events += "done $id" }
            override fun onError(id: String) { events += "error $id" }
        }
        sp.speak(listOf("1:0" to "The Lord is my shepherd.", "1:1" to "", "1:2" to "The Lord is my shepherd."), 0.95f)
        withTimeout(10_000) { while (events.size < 6) delay(10) }
        assertEquals(listOf("start 1:0", "done 1:0", "start 1:1", "done 1:1", "start 1:2", "done 1:2"), events.toList())
        assertEquals(2, pcm.played.size)
        events.clear()
        sp.speak(listOf("2:0" to "The Lord is my shepherd."), 0.95f)
        withTimeout(5_000) { while (events.isEmpty()) delay(1) }
        assertTrue(sp.pauseAudio() || events.size == 2)
        sp.stop()
        assertFalse(sp.resumeAudio())
    }
}
