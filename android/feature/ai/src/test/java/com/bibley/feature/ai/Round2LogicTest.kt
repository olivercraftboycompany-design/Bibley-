package com.bibley.feature.ai

import com.bibley.core.model.store.BibleyJson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Round 2 logic: writing helper, call, study data, On-device catalog, Bibley 3.0, and the web keys they keep. */
class Round2LogicTest {

    // ---------------- writing helper ----------------
    @Test fun feedbackParsesTheFourSectionsAndReferences() {
        val fb = WriteHelp.parseFeedback("""
            OVERALL: A warm, honest note about trusting God in hard times.
            UNCLEAR:
            - "it all works out" is vague
            SUGGESTIONS:
            - Say which promise you mean.
            - End with a prayer.
            SCRIPTURE:
            - Romans 8:28 | supports | God works all things for good.
            - Job 38:2 | challenges | Be careful of easy answers.
            - Hezekiel 99:1 | supports | not a book
        """.trimIndent())
        assertTrue(fb.ok)
        assertEquals(1, fb.unclear.size)
        assertEquals(2, fb.suggestions.size)
        assertEquals(listOf("Romans 8:28", "Job 38:2"), fb.scripture.map { it.ref.label })
        assertEquals("challenges", fb.scripture[1].how)
        assertEquals("God works all things for good.", fb.scripture[0].why)
    }

    @Test fun proverbNeedsTwoToFourShortLines() {
        assertEquals(listOf("The humble heart is a garden watered,", "but pride is a field of stones."),
            WriteHelp.parseProverb("Here is one:\n<proverb>\nThe humble heart is a garden watered,\nbut pride is a field of stones.\n</proverb>"))
        assertNull(WriteHelp.parseProverb("<proverb>only one line</proverb>"))
        val md = WriteHelp.proverbMd(listOf("a", "b"), listOf(WRef(19, 3, 5, 5)))
        assertTrue(md.startsWith("> *a*\n> *b*\n>\n> \u2014 AI-written saying inspired by Proverbs 3:5 (not Scripture)"))
    }

    @Test fun paragraphAtAndPlain() {
        val md = "First para.\n\nSecond **bold** para.\n\nThird."
        assertEquals("Second **bold** para." to false, WriteHelp.paragraphAt(md, 15, 15))
        assertEquals("First" to true, WriteHelp.paragraphAt(md, 0, 5))
        assertEquals("Second bold para.", WriteHelp.plain("## Second **bold** para."))
        assertTrue("trust" in WriteHelp.keywords("Trust the Lord, trust him with your whole heart and your worry."))
    }

    @Test fun writePrefsKeepUnknownFields() = runBlocking {
        val kv = kvOf(WritePrefs.KEY to """{"helper":false,"extra":7}""")
        assertEquals(false to true, WritePrefs(kv).get())
        WritePrefs(kv).set(proverb = false)
        val o = BibleyJson.parseToJsonElement(kv.get(WritePrefs.KEY)!!) as JsonObject
        assertEquals("7", o["extra"].toString()); assertEquals("false", o["proverb"].toString()); assertEquals("false", o["helper"].toString())
    }

    @Test fun textAiFallsBackToTheModelOnThisPhone() = runBlocking {
        val ai = TextAi(CloudAi(FakeHttp { _, _ -> 500 to emptyList() }), AiConfig(kvOf())) { _, _, _ -> AiText("OVERALL: ok", "Bibley Small \u00b7 on this phone") }
        assertEquals("Bibley Small \u00b7 on this phone", ai.ask("s", "u", 100).by)
        val cloud = TextAi(CloudAi(FakeHttp { _, _ -> 200 to sse("Hello ", "there.") }), AiConfig(kvOf()))
        assertEquals("Hello there.", cloud.ask("s", "u", 100).text)
    }

    // ---------------- call ----------------
    @Test fun actLineIsParsedOutOfTheReply() {
        val (acts, rest) = CallText.parseActs("ACT [{\"a\":\"open\",\"book\":\"Psalms\",\"ch\":23},{\"a\":\"bookmark\",\"v\":1}] Here you go.")
        assertEquals(listOf("open", "bookmark"), acts.map { (it["a"] as JsonPrimitive).content })
        assertEquals("Here you go.", rest.trim())
        assertTrue(CallText.parseActs("Just words.").first.isEmpty())
    }

    @Test fun speakableAndSentences() {
        assertEquals("Read John chapter 3 verse 16 to 17, please.", CallText.speakable("Read John 3:16-17 \u2014 please."))
        val chunks = CallText.sentences("One. " + "Two is longer. ".repeat(20))
        assertTrue(chunks.all { it.length <= 200 }); assertTrue(chunks.size > 1)
        assertTrue(CallText.junk("um", 300)); assertFalse(CallText.junk("who was moses", 300))
        assertEquals(18, CallText.findBook("psalm"))
    }

    private class FakeApp : CallApp {
        val opened = mutableListOf<Triple<Int, Int, Int>>(); val web = mutableListOf<String>(); val hl = mutableListOf<String?>()
        override suspend fun position() = Triple(42, 3, "kjv")
        override suspend fun verses(version: String, b: Int, c: Int) = (1..6).map { it to "Verse $it of $b $c." }
        override fun openChapter(b: Int, c: Int, v: Int) { opened += Triple(b, c, v) }
        override fun runWeb(script: String) { web += script }
        override fun openWeb(script: String) { web += script }
        override fun back() {}
        override suspend fun setHighlight(b: Int, c: Int, v: Int, color: String?, text: String) { hl += color }
        override suspend fun memoryBlock() = ""
        override fun saveCall(logJson: String, started: Long) { web += "save:$logJson" }
    }

    private fun act(json: String) = BibleyJson.parseToJsonElement(json) as JsonObject

    @Test fun callActionsOpenHighlightAndConfirmRemovals() = runBlocking {
        val app = FakeApp(); val a = CallActions(app)
        var pending: JsonObject? = null
        assertEquals("Opened Psalm 23.", a.run(act("""{"a":"open","book":"Psalms","ch":23}"""), false, { pending = it }, {}, {}).say)
        assertEquals(Triple(18, 23, 0), app.opened.last())
        assertEquals("Highlighted John 3:2 in green.", a.run(act("""{"a":"highlight","v":2,"color":"green"}"""), false, { pending = it }, {}, {}).say)
        assertEquals("green", app.hl.last())
        val r = a.run(act("""{"a":"unhighlight","v":2}"""), false, { pending = it }, {}, {})
        assertTrue(r.stop && r.say.contains("Say yes or no")); assertNotNull(pending)
        assertEquals("Removed the highlight on John 3:2.", a.run(pending!!, true, {}, {}, {}).say)
        val read = a.run(act("""{"a":"read","v":1,"to":2}"""), false, {}, {}, {})
        assertEquals("John 3:1-2. Verse 1 of 42 3. Verse 2 of 42 3.", read.after)
        assertTrue(a.run(act("""{"a":"fly"}"""), false, {}, {}, {}).say.contains("can't do that"))
    }

    private class FakeVoiceIn : VoiceIn {
        var listening = 0; var onResult: ((String?) -> Unit)? = null
        override fun available() = true
        override fun listen(onPartial: (String) -> Unit, onResult: (String?) -> Unit, onError: (VoiceError) -> Unit) { listening++; this.onResult = onResult }
        override fun stop() {}
        override fun cancel() {}
    }

    private class FakeVoiceOut : VoiceOut {
        val said = mutableListOf<String>()
        override fun speak(chunks: List<String>, onDone: () -> Unit) { said += chunks.joinToString(" "); onDone() }
        override fun stop() {}
    }

    @Test fun aCallTurnHearsAnswersActsAndSpeaks() {
        val vin = FakeVoiceIn(); val vout = FakeVoiceOut(); val app = FakeApp()
        val c = CallController(CoroutineScope(Dispatchers.Unconfined), vin, vout, { _, _, t -> if (t.contains("open")) "ACT [{\"a\":\"open\",\"book\":\"Psalms\",\"ch\":23}]" else "Moses led Israel out of Egypt (Exodus 14:21)." }, app)
        c.open()
        assertEquals(CallText.GREETING, c.captions.first().text)
        assertEquals(1, vin.listening)
        vin.onResult!!("open psalm twenty three")
        assertEquals("Opened Psalm 23.", vout.said.last())
        assertEquals(Triple(18, 23, 0), app.opened.last())
        assertEquals(2, vin.listening)           // listening again after speaking
        vin.onResult!!("who was moses")
        assertEquals("Moses led Israel out of Egypt (Exodus chapter 14 verse 21).", vout.said.last())
        vin.onResult!!("I want to kill myself")
        assertTrue(vout.said.last().contains("9 8 8"))
        c.hangUp()
        assertEquals("ended", c.state)
        assertTrue(app.web.last().startsWith("save:["))
    }

    // ---------------- study data ----------------
    @Test fun studyTextParsers() {
        val p = StudyText.tagged("In the {beginning|7225} {God|430} created.")
        assertEquals(listOf(7225), p[1].nums); assertEquals("God", p[3].text)
        assertEquals(listOf(1, 13, 15), StudyText.concIds("1,c,2"))
        assertEquals("John 1:1\u20133", StudyText.parseXr("42.1.1-3")!!.label)
        assertEquals(Triple(42, 3, 16), StudyText.vidRef(43_003_016))
        val w = StudyText.mssWords("\u05d1\u05b0\u05bc\u05e8\u05b5\u05d0\u05e9\u05b4\u05c1\u05d9\u05ea|7225 \u05d1\u05b8\u05bc\u05e8\u05b8\u05d0|1254 \u05c3")
        assertEquals(3, w.size); assertEquals(listOf(1254), w[1].nums); assertTrue(w[2].nums.isEmpty())   // the sof pasuq stays, untappable, as on the web
    }

    @Test fun studyDataReadsTheWebFiles() = runBlocking {
        val d = StudyData(JsonFiles(TestFiles.files))
        assertEquals("the\u00f3s", d.lex("g", 2316)?.translit)
        assertEquals(2, d.conc("g", 2316)?.count)
        assertEquals(listOf("Romans 5:8", "1 John 4:9\u201310"), d.xrefs(StudyVerse(42, 3, 16)).map { it.label })
        assertEquals("Verses 16-18", d.commentary("mh", 42, 3)!!.sections.first().head)
        val (cites, _) = d.fathers(StudyVerse(42, 3, 16), true, true)
        assertEquals(listOf("f", "s"), cites.map { it.kind })
        assertEquals("Augustine" to "Confessions", d.fatherWorks()["confessions"])
        val mss = DeepStudy.chapter(JsonFiles(TestFiles.files), "grkmss", 42, 3)
        assertEquals(16, mss.first().verse)
    }

    @Test fun studyPrefsDefaultOn() = runBlocking {
        assertEquals(StudyPrefs.Prefs(), StudyPrefs(kvOf()).get())
        assertFalse(StudyPrefs(kvOf(StudyPrefs.KEY to """{"xref":false}""")).get().xref)
        assertEquals(true to false, StudyPrefs(kvOf(StudyPrefs.FATHERS_KEY to """{"summa":false}""")).library())
    }

    // ---------------- On-device ----------------
    @Test fun onDeviceCatalogMirrorsTheWeb() {
        assertEquals(listOf("gemma3-270m", "gemma3-1b", "gemma2-2b", "gemma3-4b"), OnDeviceCatalog.models.map { it.id })
        assertTrue(OnDeviceCatalog.models.all { it.name.startsWith("Bibley") })
        assertEquals(780_993_600L, OnDeviceCatalog.byId("gemma3-1b")!!.totalBytes)
        assertEquals("gemma3-1b", OnDeviceCatalog.recommend(DeviceProfile(8, 10_000_000_000, true, 4)))
        assertEquals("gemma3-270m", OnDeviceCatalog.recommend(DeviceProfile(3, 10_000_000_000, true, 4)))
        val big = OnDeviceCatalog.byId("gemma3-4b")!!
        assertEquals("big", OnDeviceCatalog.fit(big, DeviceProfile(4, 10_000_000_000, true, 4), 0).key)
        assertEquals("big", OnDeviceCatalog.fit(big, DeviceProfile(8, 100_000_000, true, 4), 0).key)
        assertEquals("fits", OnDeviceCatalog.fit(big, DeviceProfile(12, 10_000_000_000, true, 4), 0).key)
        val tiny = OnDeviceCatalog.byId("gemma3-270m")!!
        val msgs = OnDeviceCatalog.buildMessages("Who was Ruth?", emptyList(), ReadingContext("Ruth 1", "kjv"), emptyList(), tiny, "")
        assertEquals(listOf("system", "user", "assistant", "user"), msgs.map { it.role })
        assertTrue(msgs.last().content.endsWith("Who was Ruth?"))
        val small = OnDeviceCatalog.buildMessages("Explain John 3:16", emptyList(), ReadingContext("Ruth 1", null), listOf("John 3:16" to "For God so loved"), OnDeviceCatalog.byId("gemma3-1b")!!, "deep")
        assertTrue(small.first().content.contains("cross-references")); assertTrue(small.last().content.contains("Verses the question names (KJV):\nJohn 3:16 For God so loved"))
    }

    @Test fun onDeviceConfigKeepsTheWebShape() = runBlocking {
        val kv = kvOf(AiKeys.CHAT_MODE to """{"mode":"cloud","model":"","engine":"cpu","x":1}""")
        OnDeviceConfig(kv).set(model = "gemma3-1b", mode = ChatMode.ON_DEVICE)
        val o = BibleyJson.parseToJsonElement(kv.get(AiKeys.CHAT_MODE)!!) as JsonObject
        assertEquals("\"gemma\"", o["mode"].toString()); assertEquals("\"gemma3-1b\"", o["model"].toString()); assertEquals("\"cpu\"", o["engine"].toString()); assertEquals("1", o["x"].toString())
        assertEquals("gemma3-1b", OnDeviceConfig(kv).model())
    }

    // ---------------- Bibley 3.0 ----------------
    @Test fun bibley3LooksUpVersesWordsAndTopics() = runBlocking {
        val b3 = Bibley3(TestFiles.b3)
        val ref = b3.answer("John 3:16")
        assertTrue(ref.text.contains("John 3:16") && ref.text.contains("For God so loved")); assertEquals(1, ref.refs.size)
        val ch = b3.answer("Psalm 23")
        assertTrue(ch.text.startsWith("Psalm 23 has 6 verses."))
        val s = b3.answer("G2316")
        assertTrue(s.text.startsWith("**G2316 \u03b8\u03b5\u03cc\u03c2** (the\u00f3s, said") && s.text.contains("for example John 3:16"))
        assertTrue(b3.answer("hello").text.startsWith("Hi there! I'm Bibley 3.0."))
        val topic = b3.answer("verses about worry")
        assertTrue(topic.text.contains("Matthew 6:34"))
        // without its data files (first use offline) a people question still gets a look-up answer
        assertTrue(b3.answer("Who was Moses?").lite)
    }

    @Test fun onDeviceModeAnswersWithTheDownloadedModel() {
        val store = MemoryChatStore()
        val engine = FakeOnDevice(ready = setOf("gemma3-1b"))
        val c = ChatController(CoroutineScope(Dispatchers.Unconfined), store, AiConfig(kvOf(AiKeys.CHAT_MODE to """{"mode":"gemma","model":"gemma3-1b"}""")),
            CloudAi(FakeHttp { _, _ -> 500 to emptyList() }), null, { ReadingContext(null, null) }, RecordingEffects(),
            onDevice = engine, onDeviceConfig = OnDeviceConfig(kvOf(AiKeys.CHAT_MODE to """{"mode":"gemma","model":"gemma3-1b"}""")), bibley3 = Bibley3(TestFiles.b3))
        c.start()
        c.send("What is grace?")
        val saved = runBlocking { store.messages(c.activeId!!) }
        assertEquals(listOf("user", "ai"), saved.map { it.role })
        assertTrue(saved[1].text.contains("Grace is God"))
        assertTrue(saved[1].text.contains("Bibley Small \u00b7 on this phone"))
        assertEquals("gemma3-1b", engine.lastModel)
    }

    @Test fun onDeviceModeWithoutAModelUsesBibley3() {
        val store = MemoryChatStore()
        val c = ChatController(CoroutineScope(Dispatchers.Unconfined), store, AiConfig(kvOf(AiKeys.CHAT_MODE to """{"mode":"gemma"}""")),
            CloudAi(FakeHttp { _, _ -> 500 to emptyList() }), null, { ReadingContext(null, null) }, RecordingEffects(),
            onDevice = FakeOnDevice(), onDeviceConfig = OnDeviceConfig(kvOf()), bibley3 = Bibley3(TestFiles.b3))
        c.start()
        c.send("John 3:16")
        val saved = runBlocking { store.messages(c.activeId!!) }
        assertTrue(saved.last().text.contains("Bibley 3.0 \u00b7 on this phone"))
        assertEquals("Bibley 3.0 \u2014 on this phone", c.badge)
    }
}
