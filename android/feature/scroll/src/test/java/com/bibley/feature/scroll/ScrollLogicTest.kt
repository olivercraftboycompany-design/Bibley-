package com.bibley.feature.scroll

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.TimeZone
import kotlin.random.Random

class ScrollLogicTest {
    private val root = File(System.getProperty("bibley.repoRoot") ?: "../../..")
    private val web by lazy { File(root, "bibley-scroll.js").readText() }
    private val wisdom by lazy { Passage.parseList(File("src/main/assets/scroll/wisdom.json").readText()) }

    private val john = ScrollItem(42, 3, 16, listOf(16), "John 3:16", "For God so loved the world", "kjv")
    private val proverbs = ScrollItem(19, 3, 5, listOf(5, 6), "Proverbs 3:5-6", "Trust in the Lord", "web")

    private fun json(raw: String?) = BibleyJson.parseToJsonElement(raw!!) as JsonObject

    @Test fun keysAndRecordsMatchTheWeb() {
        assertEquals("John-3-16", john.key)
        assertEquals("Proverbs-3-5.6", proverbs.key)
        assertEquals(listOf("ref", "bookIdx", "chapter", "verseNum", "text", "version", "added"), john.record(5).keys.toList())
        val r = proverbs.record(5)
        assertEquals("[5,6]", BibleyJson.encodeToString(JsonElement.serializer(), r["verses"]!!))
        assertEquals(JsonPrimitive(6), r["verseEnd"])
        assertEquals(JsonPrimitive(true), r["range"])
    }

    @Test fun likingKeepsOtherEntriesAndUnknownFields() = runBlocking {
        val old = """{"Psalm-23-1":{"ref":"Psalm 23:1","added":1,"future":{"a":1}}}"""
        val kv = InMemoryKvStore(mapOf(WebKeys.LIKES to old))
        val store = ScrollStore(kv) { 100 }
        assertTrue(store.toggleLike(john))
        assertTrue(store.toggleLike(john, force = true))
        assertEquals(listOf("John-3-16", "Psalm-23-1"), store.liked().first().map { it.key })
        assertEquals(json(old)["Psalm-23-1"], json(kv.get(WebKeys.LIKES))["Psalm-23-1"])
        assertFalse(store.toggleLike(john))
        assertEquals(json(old), json(kv.get(WebKeys.LIKES)))
        store.removeLike("Psalm-23-1")
        assertEquals("{}", kv.get(WebKeys.LIKES))
    }

    @Test fun bookmarksUseTheVerseBookmarkKey() = runBlocking {
        val kv = InMemoryKvStore()
        val store = ScrollStore(kv) { 7 }
        assertTrue(store.toggleMark(proverbs))
        assertEquals(proverbs.record(7), json(kv.get(WebKeys.VERSE_BOOKMARKS))[proverbs.key])
        assertNull(kv.get(WebKeys.LIKES))
        assertFalse(store.toggleMark(proverbs))
        assertEquals("{}", kv.get(WebKeys.VERSE_BOOKMARKS))
    }

    @Test fun popularListMatchesTheWeb() {
        val block = web.substringAfter("const POPULAR = (").substringBefore(").split(\"|\")")
        val joined = Regex("\"([^\"]*)\"").findAll(block).joinToString("") { it.groupValues[1] }
        assertEquals(joined.split("|"), POPULAR)
        POPULAR.forEach { assertNotNull(it, parseScrollRef(it)) }
    }

    @Test fun wisdomMatchesTheWeb() {
        val js = File(root, "bibley-wisdom.js").readText()
        val data = js.substringAfter("const DATA = ").substringBefore("}];") + "}]"
        assertEquals(Passage.parseList(data), wisdom)
        wisdom.forEach { assertNotNull(it.ref, parseScrollRef(it.ref)) }
    }

    @Test fun todayFollowsTheWebsPick() {
        // 2026-12-31 in Chicago is day 20818; (day * 53 + 11) mod n when 53 and n share no factor
        val day = Passage.dayNumber(1798772400000L, TimeZone.getTimeZone("America/Chicago"))
        assertEquals(20818L, day)
        val five = List(5) { Passage("John 3:$it", "t", "n") }
        assertEquals(five[((20818L * 53 + 11) % 5).toInt()], Passage.today(five, day))
    }

    private fun feed(chapter: suspend (String, Int, Int) -> List<Pair<Int, String>> = { _, _, _ -> (1..180).map { it to "Verse $it " + "x".repeat(80) } }) =
        ScrollFeed(wisdom, { 20818L }, chapter, Random(1))

    @Test fun feedOrderMatchesTheWeb() {
        val f = feed()
        val specs = List(17) { f.nextSpec() }
        assertEquals(CardSpec.Wisdom(Passage.today(wisdom, 20818L)!!), specs[0])
        specs.forEachIndexed { n, s ->
            when {
                n % 8 == 0 -> assertTrue("$n", s is CardSpec.Wisdom)
                n % 3 == 2 -> assertEquals("$n", CardSpec.AnyVerse, s)
                else -> assertTrue("$n", s is CardSpec.Popular)
            }
        }
    }

    @Test fun loadsVersesAndFallsBackToAPopularOne() = runBlocking {
        val item = feed().load(CardSpec.Popular("John 3:16"), "kjv")!!
        assertEquals("John-3-16", item.key)
        assertEquals("kjv", item.version)
        val random = feed().load(CardSpec.AnyVerse, "kjv")!!
        assertTrue(random.bookIdx in RANDOM_BOOKS)
        var calls = 0
        val flaky = feed { _, _, _ -> if (calls++ == 0) error("offline") else (1..180).map { it to "t$it" } }
        assertNotNull(flaky.load(CardSpec.Popular("John 3:16"), "kjv"))
        assertNull(feed { _, _, _ -> error("offline") }.load(CardSpec.AnyVerse, "kjv"))
        assertEquals("web", feed().load(CardSpec.Wisdom(wisdom.first()), "kjv")!!.version)
    }

    @Test fun jumpSavesTheReadingPositionAndExplainOpensTheWebSheet() = runBlocking {
        val kv = InMemoryKvStore()
        val position = ReadingPositionRepository(kv)
        val controller = ScrollController(feed(), ScrollStore(kv), position, this, { it.uppercase() }, clock = { 9 })
        assertEquals(mapOf("book" to "42", "chapter" to "3", "verse" to "16", "ref" to "John 3:16"), controller.jumpArgs(42, 3, 16, "John 3:16"))
        assertEquals(16, position.get()!!.verse)
        assertEquals("\"For God so loved the world\" - John 3:16 (KJV)", controller.quote(john))
        val script = controller.explainScript(john)
        assertTrue(script.contains("BibleyVerseAI") && script.contains("\"verses\":[16]"))
    }

    @Test fun chipsNarrowTheFeed() = runBlocking {
        for (f in listOf(ScrollFilter.PSALMS, ScrollFilter.GOSPELS)) {
            val narrow = feed().filtered(f)
            repeat(12) { assertTrue(f.name, narrow.load(narrow.nextSpec(), "kjv")!!.bookIdx in f.books!!) }
        }
        val w = feed().filtered(ScrollFilter.WISDOM)
        assertEquals(CardSpec.Wisdom(Passage.today(wisdom, 20818L)!!), w.nextSpec())
        repeat(20) { assertTrue(w.nextSpec() is CardSpec.Wisdom) }
    }

    @Test fun likedChipShowsSavedLikesAndDropsRemovedOnes() = runBlocking {
        val kv = InMemoryKvStore()
        var now = 0L
        val store = ScrollStore(kv) { ++now }
        store.toggleLike(john); store.toggleLike(proverbs)
        assertEquals(listOf(proverbs, john), store.likedItems())
        val controller = ScrollController(feed(), store, ReadingPositionRepository(kv), this, { it })
        controller.select(ScrollFilter.LIKED)
        assertEquals(listOf(proverbs.key, john.key), controller.cards.map { it.item!!.key })
        store.removeLike(proverbs.key)
        controller.select(ScrollFilter.LIKED)
        assertEquals(listOf(john.key), controller.cards.map { it.item!!.key })
    }
}
