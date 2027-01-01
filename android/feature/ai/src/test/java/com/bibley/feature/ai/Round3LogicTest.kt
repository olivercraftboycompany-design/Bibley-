package com.bibley.feature.ai

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * The web's own data files, read from the repo root (question-router.json, bible-people.json, Webster's, the
 * transliteration index …), with TestFiles' small copies for the Strong's dictionary and texts.
 */
object Round3Files {
    private val root = generateSequence(File("").absoluteFile) { it.parentFile }.firstOrNull { File(it, "bibley-offline-assistant.js").exists() }
    val kjv = mapOf(
        Triple(42, 3, 16) to "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.",
        Triple(39, 6, 34) to "Take therefore no thought for the morrow: for the morrow shall take thought for the things of itself.",
        Triple(1, 3, 10) to "Come now therefore, and I will send thee unto Pharaoh, that thou mayest bring forth my people the children of Israel out of Egypt.",
        Triple(4, 34, 5) to "So Moses the servant of the LORD died there in the land of Moab, according to the word of the LORD.",
        Triple(7, 4, 13) to "So Boaz took Ruth, and she was his wife: and when he went in unto her, the LORD gave her conception, and she bare a son.",
        Triple(7, 1, 16) to "And Ruth said, Intreat me not to leave thee, or to return from following after thee: for whither thou goest, I will go.",
        Triple(47, 5, 22) to "But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith,",
        Triple(47, 5, 23) to "Meekness, temperance: against such there is no law.",
        Triple(47, 2, 21) to "I do not frustrate the grace of God: for if righteousness come by the law, then Christ is dead in vain.",
        Triple(44, 5, 8) to "But God commendeth his love toward us, in that, while we were yet sinners, Christ died for us.",
        Triple(57, 4, 16) to "Let us therefore come boldly unto the throne of grace, that we may obtain mercy, and find grace to help in time of need.",
    ) + (1..6).associate { Triple(18, 23, it) to listOf("The LORD is my shepherd; I shall not want.", "He maketh me to lie down in green pastures: he leadeth me beside the still waters.",
        "He restoreth my soul: he leadeth me in the paths of righteousness for his name's sake.", "Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me; thy rod and thy staff they comfort me.",
        "Thou preparest a table before me in the presence of mine enemies: thou anointest my head with oil; my cup runneth over.", "Surely goodness and mercy shall follow me all the days of my life: and I will dwell in the house of the LORD for ever.")[it - 1] }

    private val files = object : AiFiles {
        override suspend fun bytes(name: String): ByteArray = root?.let { File(it, name) }?.takeIf { it.exists() }?.readBytes()
            ?: runCatching { TestFiles.files.bytes(name) }.getOrNull() ?: throw FileUnavailable(name)
    }
    val json = JsonFiles(files, keep = 12)
    private val study = StudyData(json)

    val data = object : Bibley3Data {
        override suspend fun verse(b: Int, c: Int, v: Int) = kjv[Triple(b, c, v)]?.let { B3Verse(b, c, v, it) }
        override suspend fun chapter(b: Int, c: Int) = kjv.filterKeys { it.first == b && it.second == c }.map { (k, t) -> B3Verse(k.first, k.second, k.third, t) }.sortedBy { it.v }
        override suspend fun search(word: String) = kjv.filterValues { it.lowercase().contains(word.lowercase()) }.map { (k, t) -> B3Verse(k.first, k.second, k.third, t) }
        override suspend fun lex(pre: String, n: Int) = study.lex(pre, n)
        override suspend fun conc(pre: String, n: Int) = study.conc(pre, n)
        override suspend fun json(name: String) = json.get(name)
    }
    val hasWebFiles: Boolean get() = root != null
}

class Round3LogicTest {
    private fun b3() = Bibley3(Round3Files.data)

    /** A conversation: each answer goes into the history the next question sees. */
    private class Convo(val b: Bibley3) {
        val h = mutableListOf<Pair<String, String>>()
        fun ask(q: String): Bibley3Answer = runBlocking { b.answer(q, "c1", h.toList(), null) }.also { h += "user" to q; h += "ai" to it.text }
    }

    // ---------------- Bibley 3.0 ----------------

    @Test fun classifierRoutesLikeTheWeb() = runBlocking {
        val rt = B3.router(Round3Files.json.get("question-router.json"))
        assertEquals("define", B3.classify(rt, "what does agape mean").label)
        assertEquals("search", B3.classify(rt, "find me a verse about peace").label)
        assertEquals(7, rt.labels.size)
        // the FNV-1a hash matches the web's (Math.imul … >>> 0)
        assertEquals(0x811c9dc5L, B3.fnv(""))
        assertEquals(0xe40c292cL, B3.fnv("a"))
    }

    @Test fun findsReferencesInAnyCase() {
        val r = B3.findRefs("what does john 3:16 say and psalm 23")
        assertEquals(B3.Found(42, 3, 16, 16, false), r[0])
        assertEquals(B3.Found(18, 23, 1, 6, true), r[1])
        assertTrue(B3.findRefs("I am 12 years old").isEmpty())
    }

    @Test fun peopleFactsAndFollowUps() {
        if (!Round3Files.hasWebFiles) return
        val c = Convo(b3())
        val who = c.ask("Who was Moses?")
        assertTrue(who.text, who.text.startsWith("Moses was the prophet God used to lead Israel out of slavery in Egypt"))
        assertEquals("person", who.intent)
        val where = c.ask("Where is his story?")
        assertTrue(where.text, where.text.startsWith("Moses\u2019 story is in the book of Exodus, which has 40 chapters."))
        val died = c.ask("Did Moses die?")
        assertTrue(died.text, died.text.startsWith("Yes.") && died.text.contains("Deuteronomy 34:5"))
        val wife = c.ask("Who was Ruth's husband?")
        assertTrue(wife.text, wife.text.contains("Boaz"))
        val more = c.ask("and his father?")
        assertNotNull(more.text)
    }

    @Test fun ambiguousNamesAskThenPick() {
        if (!Round3Files.hasWebFiles) return
        val c = Convo(b3())
        val q = c.ask("John")
        assertEquals("clarify", q.intent)
        assertTrue(q.text, q.text.startsWith("Do you mean the Gospel of John, John the Baptist, or John the apostle?"))
        val pick = c.ask("the apostle")
        assertEquals("person", pick.intent)
        assertTrue(pick.text, pick.text.contains("John"))
    }

    @Test fun englishWordsTransliterationsAndWebster() {
        if (!Round3Files.hasWebFiles) return
        val b = b3()
        val agape = runBlocking { b.answer("what does agape mean") }
        assertEquals("define", agape.intent)
        assertTrue(agape.text, agape.text.contains("agap"))
        val grace = runBlocking { b.answer("define grace") }
        assertTrue(grace.text, grace.text.startsWith("\u201cGrace\u201d means:") && grace.text.contains("(Webster's 1913)"))
        val nope = runBlocking { b.answer("define zzqxv") }
        assertTrue(nope.text, nope.text.startsWith("I couldn't find \u201czzqxv\u201d in Bibley's dictionaries"))
    }

    @Test fun originalWordsOfAVerse() {
        if (!Round3Files.hasWebFiles) return
        val a = runBlocking { b3().answer("what is the Greek in John 3:16") }
        assertEquals("original", a.intent)
        assertTrue(a.text, a.text.contains("John 3:16 in the Greek New Testament (Byzantine text)") && a.text.contains("G2316"))
        val w = runBlocking { b3().answer("what is the greek word for loved in John 3:16") }
        assertTrue(w.text, w.text.contains("\u201cloved\u201d translates the Greek") && w.text.contains("G25"))
    }

    @Test fun readingOnExplainingAndCounting() {
        val c = Convo(b3())
        assertTrue(c.ask("Psalm 23:1").text.contains("The LORD is my shepherd"))
        val next = c.ask("next verse")
        assertTrue(next.text, next.text.startsWith("Next is Psalm 23:2:"))
        val ex = c.ask("explain it")
        assertTrue(ex.text, ex.text.startsWith("Here's Psalm 23:2 in plainer words") && ex.text.contains("He makes me to lie down"))
        assertTrue(ex.lite)
        assertTrue("the Lite note shows once", ex.text.contains(Bibley3.LITE_NOTE))
        val v4 = c.ask("verse 4")
        assertTrue(v4.text, v4.text.startsWith("Psalm 23:4 says:"))
        val facts = runBlocking { b3().answer("how many books are in the bible") }
        assertEquals("The Bible has 66 books: 39 in the Old Testament and 27 in the New Testament.", facts.text)
        val list = runBlocking { b3().answer("list the fruit of the spirit") }
        assertTrue(list.text, list.text.startsWith("Here's the fruit of the Spirit, from Galatians 5:22\u201323:"))
        val count = runBlocking { b3().answer("how many times is shepherd in the bible") }
        assertTrue(count.text, count.text.startsWith("\u201cShepherd\u201d appears 1 time in the King James Bible"))
    }

    @Test fun yesToAnOfferAndCompare() {
        if (!Round3Files.hasWebFiles) return
        val c = Convo(b3())
        c.ask("Who was Ruth?")
        val yes = c.ask("yes")
        assertTrue(yes.text, yes.text.contains("Boaz"))
        val cmp = runBlocking { b3().answer("what is the difference between grace and mercy") }
        assertTrue(cmp.text, cmp.text.startsWith("Good question. Here's how they differ, going by Webster's 1913 dictionary:") && cmp.text.contains("Hebrews 4:16"))
    }

    @Test fun modernizeAndQuestionTypes() {
        assertEquals("the LORD is my shepherd; I will not want.", Bibley3.modernize("The LORD is my shepherd; I shall not want."))
        assertEquals("He makes me to lie down", Bibley3.modernize("He maketh me to lie down"))
        assertEquals("advice", Bibley3.qType("How do I pray?"))
        assertEquals("count", Bibley3.qType("how many sons did Jacob have"))
    }

    @Test fun chatControllerKeepsTheConversation() {
        val store = MemoryChatStore()
        val fx = RecordingEffects()
        val c = ChatController(CoroutineScope(Dispatchers.Unconfined), store, AiConfig(kvOf(AiKeys.CHAT_MODE to """{"mode":"gemma"}""")),
            CloudAi(FakeHttp { _, _ -> 500 to emptyList() }), null, { ReadingContext(null, null) }, fx,
            onDevice = FakeOnDevice(), onDeviceConfig = OnDeviceConfig(kvOf()), bibley3 = Bibley3(Round3Files.data))
        c.start()
        c.send("Psalm 23:1")
        c.send("next verse")
        val saved = runBlocking { store.messages(c.activeId!!) }
        assertTrue(saved.last().text, saved.last().text.contains("Next is Psalm 23:2"))
        assertTrue(saved.last().text.contains("KJV"))
        c.send("explain it")
        assertTrue("a lite answer offers the fuller ways", c.messages.any { m -> m.actions.any { it is MsgAction.AskWeb } })
    }

    // ---------------- Call Bibley: hearing and voices ----------------

    private fun tone(ms: Int, amp: Int, rate: Int = 16_000) = ShortArray(rate * ms / 1000) { i -> (amp * kotlin.math.sin(i * 0.3)).toInt().toShort() }

    @Test fun vadEndsATurnAfterSilence() {
        val vad = CallVad(16_000)
        assertEquals(CallVad.Event.NONE, vad.feed(tone(500, 20)))
        var ev = vad.feed(tone(800, 9000))
        assertEquals(CallVad.Event.HEARING, ev)
        ev = vad.feed(tone(1500, 20))
        assertEquals(CallVad.Event.END, ev)
        assertTrue(vad.speechMs in 700..900)
    }

    @Test fun vadGivesUpAfterIdle() {
        val vad = CallVad(16_000)
        var last = CallVad.Event.NONE
        repeat(16) { if (last != CallVad.Event.IDLE) last = vad.feed(tone(1000, 20)) }
        assertEquals(CallVad.Event.IDLE, last)
    }

    @Test fun wavHeader() {
        val w = pcmToWav(ShortArray(10) { 1 }, 16_000)
        assertEquals(64, w.size)
        assertEquals("RIFF", String(w, 0, 4)); assertEquals("WAVE", String(w, 8, 4)); assertEquals("data", String(w, 36, 4))
    }

    private class FakeCallHttp(val handler: (String) -> Pair<Int, ByteArray>) : CallHttp {
        val urls = mutableListOf<String>()
        override suspend fun post(url: String, headers: Map<String, String>, body: ByteArray, timeoutMs: Int): Pair<Int, ByteArray> {
            urls += url; return handler(url)
        }
    }

    @Test fun transcribeFallsBackToTheBackupProxyAndRemembersIt() = runBlocking {
        val http = FakeCallHttp { u -> if (u.startsWith(CallServer.PROXIES[0])) throw java.io.IOException("down") else 200 to """{"text":"What does John 3.16 say"}""".toByteArray() }
        val kv = kvOf()
        val s = CallServer(http, kv, provider = { "groq" })
        assertEquals("What does John 3:16 say", s.transcribe(ByteArray(10), "audio/wav"))
        assertTrue(http.urls[0].endsWith("transcribe?provider=groq"))
        assertTrue(kv.get(CallServer.K_PROXY)!!.contains("\"i\":1"))
    }

    private class FakeNatural(var isReady: Boolean, val fails: Boolean = false) : NeuralVoiceOut {
        val said = mutableListOf<String>()
        override fun ready() = isReady
        override fun speak(chunks: List<String>, onDone: () -> Unit, onFail: (List<String>) -> Unit) { if (fails) onFail(chunks) else { said += chunks; onDone() } }
        override fun stop() {}
    }
    private class FakeDevice : VoiceOut { val said = mutableListOf<String>(); override fun speak(chunks: List<String>, onDone: () -> Unit) { said += chunks; onDone() }; override fun stop() {} }
    private class FakeAudio : AudioBytesOut { var played = 0; override fun play(bytes: ByteArray, onDone: (Boolean) -> Unit) { played++; onDone(true) }; override fun stop() {} }

    @Test fun callVoicePrefersBibleyVoiceThenServerThenDevice() = runBlocking {
        val scope = CoroutineScope(Dispatchers.Unconfined)
        val kv = kvOf()
        val srv = CallServer(FakeCallHttp { 200 to ByteArray(100) }, kv, provider = { "groq" })
        val nat = FakeNatural(true); val dev = FakeDevice(); val audio = FakeAudio()
        var done = 0
        val v = CallVoice(scope, nat, srv, audio, dev)
        v.speak(listOf("Hello there.")) { done++ }
        assertEquals(listOf("Hello there."), nat.said); assertEquals("bibley-voice", v.last); assertEquals(1, done)
        nat.isReady = false
        v.speak(listOf("One.", "Two.")) { done++ }
        assertEquals(2, audio.played); assertEquals("server", v.last); assertEquals(2, done)
        // the server says its voice is unavailable: back off 6 hours and use the device voice
        val srv2 = CallServer(FakeCallHttp { 503 to """{"error":{"code":"tts_unavailable"}}""".toByteArray() }, kv, provider = { "groq" })
        val v2 = CallVoice(scope, FakeNatural(false, fails = true), srv2, audio, dev)
        v2.speak(listOf("Three.")) { done++ }
        assertEquals(listOf("Three."), dev.said); assertEquals(3, done)
        assertFalse(srv2.neuralOn())
    }

    @Test fun hearingHandsATurnToThePhoneWhenTheServerCant() {
        val phone = object : VoiceIn {
            var listened = 0
            override fun available() = true
            override fun listen(onPartial: (String) -> Unit, onResult: (String?) -> Unit, onError: (VoiceError) -> Unit) { listened++; onResult("hello") }
            override fun stop() {}; override fun cancel() {}
        }
        val server = object : VoiceIn {
            override fun available() = true
            override fun listen(onPartial: (String) -> Unit, onResult: (String?) -> Unit, onError: (VoiceError) -> Unit) = onError(VoiceError.NOT_ALLOWED)
            override fun stop() {}; override fun cancel() {}
        }
        var heard: String? = null
        CallHearing(server, phone).listen({}, { heard = it }, {})
        assertEquals("hello", heard); assertEquals(1, phone.listened)
    }

    @Test fun insertArgsForTheNotebook() {
        assertEquals(mapOf("id" to "n1", "insert" to "> [!NOTE] Suggestion: Pray."), AiRoutes.insertArgs("n1", "> [!NOTE] Suggestion: Pray."))
    }
}
