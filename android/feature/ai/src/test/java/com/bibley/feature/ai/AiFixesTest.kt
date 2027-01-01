package com.bibley.feature.ai

import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AiFixesTest {
    /** Every verse exists and names itself, so a wrong one shows. */
    private val bible = object : Bibley3Data {
        override suspend fun verse(b: Int, c: Int, v: Int) = if (v <= VerseCounts.verses(b, c)) B3Verse(b, c, v, "Text of $b/$c/$v.") else null
        override suspend fun chapter(b: Int, c: Int) = (1..VerseCounts.verses(b, c)).map { B3Verse(b, c, it, "Text of $b/$c/$it.") }
        override suspend fun search(word: String) = listOf(B3Verse(0, 1, 1, "Search hit one."), B3Verse(0, 1, 2, "Search hit two."), B3Verse(0, 1, 3, "Search hit three."))
        override suspend fun lex(pre: String, n: Int): LexEntry? = null
        override suspend fun conc(pre: String, n: Int): Concordance? = null
    }

    private suspend fun TestScope.chat(http: AiHttp = FakeHttp { _, _ -> 500 to emptyList() }, vararg kv: Pair<String, String>,
                                       store: ChatStore = MemoryChatStore(), phone: PhoneEngine? = null, onDevice: OnDeviceEngine? = null,
                                       named: suspend (String) -> List<Pair<String, String>> = { emptyList() }): Pair<ChatController, ChatStore> {
        val c = ChatController(this, store, AiConfig(kvOf(*kv)), CloudAi(http), phone, { ReadingContext(null, null) }, RecordingEffects(),
            clock = { 1_700_000_000_000L }, onDevice = onDevice, bibley3 = Bibley3(bible), namedVerses = named)
        c.start(); advanceUntilIdle()
        return c to store
    }

    private suspend fun ChatController.last(store: ChatStore) = HtmlView.parse(store.messages(activeId!!).last().text).plain

    // ---- item 2: the wrong verse
    @Test fun lowercaseAndSongOfSolomonReferencesGiveThatVerse() = runTest {
        val (c, store) = chat(kv = arrayOf(AiKeys.CHAT_MODE to """{"mode":"gemma"}"""))
        for ((q, want) in listOf("john 3:16" to "John 3:16", "Song of Solomon 2:4" to "Song of Songs 2:4", "isaiah 53:5" to "Isaiah 53:5", "1 john 4:8" to "1 John 4:8", "Song of Songs 2:4" to "Song of Songs 2:4")) {
            c.send(q); advanceUntilIdle()
            val said = c.last(store).replace("Song of Solomon", "Song of Songs") // Bibley 3.0 names books as the web does
            val r = Refs.parse(want)!!
            assertTrue("$q -> $said", want in said.substringBefore('\n') && "Text of ${r.bookIdx}/${r.chapter}/${r.from}." in said)
        }
    }

    // ---- item 3: the chips
    @Test fun nextVerseAndKeepReadingContinueFromTheLastAnswer() = runTest {
        val (c, store) = chat(kv = arrayOf(AiKeys.CHAT_MODE to """{"mode":"gemma"}"""))
        c.send("John 3:16"); advanceUntilIdle()
        c.send("Next verse"); advanceUntilIdle()
        assertTrue(c.last(store), c.last(store).startsWith("Next is John 3:17:"))
        c.send("Keep reading"); advanceUntilIdle()
        assertTrue(c.last(store), c.last(store).startsWith("John 3:18-22"))
        c.send("Psalm 23"); advanceUntilIdle()
        c.send("Keep reading"); advanceUntilIdle()
        assertTrue("past the end of a 6-verse chapter", c.last(store).startsWith("Next is Psalm 23:6:"))
        c.send("Keep reading"); advanceUntilIdle()
        assertTrue(c.last(store), c.last(store).startsWith("Psalm 24:1-5"))
    }

    @Test fun notThatOneOffersTheNextMatchFromTheSameSearch() = runTest {
        val (c, store) = chat(kv = arrayOf(AiKeys.CHAT_MODE to """{"mode":"gemma"}"""))
        c.send("find the verse about light"); advanceUntilIdle()
        assertTrue(c.last(store), c.last(store).startsWith("That sounds like Genesis 1:1"))
        for (want in listOf("Genesis 1:2", "Genesis 1:3")) {
            c.send("Not that one"); advanceUntilIdle()
            assertTrue(c.last(store), c.last(store).startsWith("How about this one? $want"))
        }
        c.send("Not that one"); advanceUntilIdle()
        assertTrue(c.last(store), c.last(store).startsWith("That was my closest match"))
    }

    // ---- the same, with Bibley 3.0 asked directly (ranges, missing verses, and a restarted app)
    @Test fun bibley3KeepsRangesMissingVersesAndFollowUpsAfterARestart() = runTest {
        val b3 = Bibley3(bible)
        val range = b3.answer("Read Genesis 1:31-2:3")
        assertTrue(range.text, "Text of 0/1/31." in range.text && "Text of 0/2/3." in range.text)
        suspend fun after(said: String, then: String) = Bibley3(bible).answer(then, "c", listOf("user" to "x", "ai" to said), null).text
        assertTrue(after(range.text, "Keep reading").startsWith("Genesis 2:4\u20138"))
        assertTrue(b3.answer("John 3:99").text.startsWith("I couldn't find John 3:99"))
        assertTrue(after(b3.answer("Psalm 23").text, "Keep reading").startsWith("Next is Psalm 23:6:"))
        assertTrue(after(b3.answer("John 3:16-18").text, "Next verse").startsWith("Next is John 3:19:"))
        val found = b3.answer("find the verse about light")
        val other = Bibley3(bible).answer("Not that one", "d", listOf("user" to "find the verse about light", "ai" to found.text), null)
        assertTrue(other.text, other.text.startsWith("How about this one? Genesis 1:2"))
    }

    // ---- item 4: references that don't exist
    @Test fun aVerseThatDoesNotExistIsNotALink() {
        val r = HtmlView.parse(AnswerFormat.toHtml("See John 3:99, John 3:16 and John 22:1."))
        assertEquals(listOf(false, true, false), r.body.filterIsInstance<Seg.Ref>().map { it.known })
        assertTrue(r.notes.single(), r.notes.single().startsWith("John 3:99, John 22:1 aren't in the Bible"))
    }

    @Test fun aRangeIntoTheNextChapterIsReal() {
        val ref = HtmlView.parse(AnswerFormat.toHtml("Read Genesis 1:31-2:3.")).body.filterIsInstance<Seg.Ref>().single()
        assertTrue(ref.known)
        assertEquals("Genesis 1:31-2:3", Refs.parse(ref.ref)!!.label)
    }

    @Test fun verseCountsMatchTheWeb() {
        val js = java.io.File("../../../bibley-scripture.js").readText()
        assertEquals(Regex("var PACKED = \"([0-9,|]+)\"").find(js)!!.groupValues[1], VerseCounts.PACKED)
    }

    // ---- item 5: blocked accounts
    private fun blockedHttp(quotaBlocked: Boolean) = object : AiHttp {
        val posts = mutableListOf<String>()
        override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int) = AiResponse(200, """{"blocked":$quotaBlocked}""")
        override suspend fun post(url: String, headers: Map<String, String>, body: String, timeoutMs: Int, onLine: (suspend (String) -> Unit)?): AiResponse {
            posts += url
            if (url.endsWith("/api/ai/chat")) return AiResponse(403, """{"ok":false,"code":"blocked","fallback":"local","retry_at":4102444800000}""")
            sse("A cloud answer.").forEach { onLine?.invoke(it) }
            return AiResponse(200, "")
        }
    }

    @Test fun aBlockedAccountGetsNoCloudAi() = runTest {
        for (engine in listOf("{}", """{"tier":"api"}""")) {
            val http = blockedHttp(true)
            val (c, store) = chat(http, AiKeys.ACCOUNT to SIGNED_IN, AiKeys.ENGINE to engine)
            repeat(2) { c.send("John 3:16"); advanceUntilIdle() }
            assertTrue(http.posts.toString(), http.posts.all { it.endsWith("/api/ai/chat") } && http.posts.size <= 1)
            assertTrue(c.last(store), "John 3:16" in c.last(store) && "Text of 42/3/16." in c.last(store))
            assertTrue(store.messages(c.activeId!!).last().text.contains("turned off for your account"))
        }
    }

    @Test fun aBlockedAccountGetsNoCloudAiFromTheHelpers() = runBlocking {
        val http = blockedHttp(true)
        runCatching { TextAi(CloudAi(http), AiConfig(kvOf(AiKeys.ACCOUNT to SIGNED_IN))).ask("s", "Give feedback", 100) }
        runCatching { DefaultCallBrain(CloudAi(http), AiConfig(kvOf(AiKeys.ACCOUNT to SIGNED_IN)), LocalLlm(null, null, null), null).answer("s", emptyList(), "hello") }
        assertEquals(emptyList<String>(), http.posts)
    }

    @Test fun aBlockedAccountSendsNothingForCallHearingOrVoice() = runBlocking {
        val sent = mutableListOf<String>()
        val http = object : CallHttp {
            override suspend fun post(url: String, headers: Map<String, String>, body: ByteArray, timeoutMs: Int): Pair<Int, ByteArray> { sent += url; return 200 to ByteArray(0) }
        }
        val server = CallServer(http, kvOf(), provider = { "groq" }, blocked = { true })
        runCatching { server.transcribe(ByteArray(4), "audio/wav") }
        runCatching { server.speak("hello") }
        assertEquals(emptyList<String>(), sent)
        assertTrue(server.refused)
        assertTrue("no long back-off is recorded", server.neuralOn())
    }

    // ---- the rest
    @Test fun phoneModelsGetTheVerseText() = runTest {
        val phone = FakePhone()
        val (c, _) = chat(kv = arrayOf(AiKeys.CHAT_MODE to """{"mode":"phone"}"""), phone = phone, named = { listOf("John 3:16" to "For God so loved the world") })
        c.send("Explain John 3:16"); advanceUntilIdle()
        assertTrue(phone.requests.single(), phone.requests.single().contains("For God so loved the world"))
    }

    /** A model that is still loading: nothing arrives until the test sends it. */
    private class SlowPhone : PhoneEngine {
        var emit: ((PhoneEvent) -> Unit)? = null
        var stops = 0
        override fun available() = true
        override fun readyModels() = listOf(PhoneModel("m", "Bibley Medium", true))
        override fun generate(requestId: String, messagesJson: String, optionsJson: String, onEvent: (PhoneEvent) -> Unit) { emit = onEvent; onEvent(PhoneEvent.Loading("m")) }
        override fun stop() { stops++ }
        override fun openManager() {}
    }

    @Test fun stopWorksWhileTheModelLoads() = runTest {
        val phone = SlowPhone()
        val (c, store) = chat(kv = arrayOf(AiKeys.CHAT_MODE to """{"mode":"phone"}"""), phone = phone)
        c.send("What is grace?"); testScheduler.runCurrent()
        c.stop(); advanceUntilIdle()
        assertFalse(c.busy)
        assertEquals("(stopped)", c.last(store).trim())
        phone.emit!!(PhoneEvent.Token("late")); phone.emit!!(PhoneEvent.Token("later"))
        assertEquals("stopped again once writing starts", 2, phone.stops)
        assertEquals(null, c.live)
    }

    @Test fun aFailingHistoryNeverCrashesOrLosesTheAnswer() = runTest {
        val real = MemoryChatStore()
        var broken = false
        val store = object : ChatStore by real {
            override suspend fun add(convoId: String, role: String, text: String, sources: List<Source>) { check(!broken) { "quota" }; real.add(convoId, role, text, sources) }
            override suspend fun messages(convoId: String): List<StoredMessage> { check(!broken) { "quota" }; return real.messages(convoId) }
            override suspend fun create(title: String): Conversation { check(!broken) { "quota" }; return real.create(title) }
        }
        val (c, _) = chat(FakeHttp { _, _ -> 200 to sse("Grace is a gift.") }, store = store)
        broken = true
        c.send("What is grace?"); advanceUntilIdle()
        assertTrue(c.messages.last().content.plain, c.messages.last().content.plain.startsWith("Grace is a gift."))
        c.newChat(); advanceUntilIdle()
        assertTrue(c.loadError != null)
    }
}
