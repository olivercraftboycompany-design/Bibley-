package com.bibley.feature.notebook

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.nav.Playback
import com.bibley.feature.notebook.data.Markdown
import com.bibley.feature.notebook.data.NotebookKeys
import com.bibley.feature.notebook.data.RichText
import com.bibley.feature.notebook.data.StudyNotebookRepository
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Round 3: the rich text tools write the web's marks, multi-select and Import file keep the web's data, one voice at a time. */
class RichTextTest {
    @Test fun colorWrapsEachLineAfterItsListPrefixAndUnwraps() {
        val v = "- love\n- joy"
        val r = RichText.color(v, 0, v.length, "red")
        assertEquals("- <color:red>love</color>\n- <color:red>joy</color>", r.text)
        val inner = "a <color:blue>word</color> b"
        val s = inner.indexOf("word")
        assertEquals("a word b", RichText.color(inner, s, s + 4, "blue").text)
    }

    @Test fun highlightYellowIsDoubleEqualsOthersAreHlTags() {
        assertEquals("==grace==", RichText.highlight("grace", 0, 5, "yellow").text)
        assertEquals("<hl:green>grace</hl>", RichText.highlight("grace", 0, 5, "green").text)
    }

    @Test fun sizeAndFontReplaceTheirOwnMarksLikeApplyInline() {
        val big = RichText.size("Hope", 0, 4, "large")
        assertEquals("<size:large>Hope</size>", big.text)
        assertEquals("Hope", big.text.substring(big.start, big.end))
        // changing the size of the selected word inside its mark swaps the token
        val huge = RichText.size(big.text, big.start, big.end, "huge")
        assertEquals("<size:huge>Hope</size>", huge.text)
        assertEquals("Hope", RichText.size(huge.text, huge.start, huge.end, "normal").text)
        val f = RichText.font("Psalm", 0, 5, "vibes")
        assertEquals("<font:vibes>Psalm</font>", f.text)
        assertEquals("vibes", RichText.fontAt(f.text, f.start + 2))
        assertEquals("Psalm", RichText.font(f.text, f.start, f.end, "default").text)
        // nothing selected: the web writes "text" and selects it
        val e = RichText.size("", 0, 0, "small")
        assertEquals("<size:small>text</size>", e.text); assertEquals("text", e.text.substring(e.start, e.end))
        assertEquals("large", RichText.sizeAt("<size:large>Ho", 14))
    }

    @Test fun clearFormattingStripsMarksAndPrefixes() {
        val v = "## **Bold** <color:red>red</color>\n- ==hl== [site](https://x.org)"
        assertEquals("Bold red\nhl site", RichText.clear(v, 0, v.length).text)
        val none = RichText.clear("plain", 0, 5)
        assertEquals("plain", none.text); assertEquals("No formatting on the selected lines", none.message)
        assertEquals("a big b", RichText.clear("a <size:large>big</size> b", 0, 0, sizeOnly = true).text)
    }

    @Test fun indentOnlyTouchesListLines() {
        assertEquals("  - one\n  1. two", RichText.indent("- one\n1. two", 0, 12, out = false).text)
        assertEquals("- one", RichText.indent("  - one", 0, 0, out = true).text)
        assertEquals("Choose a bullet, numbered or checklist item first", RichText.indent("para", 0, 0, out = false).message)
    }

    @Test fun linksAreHttpsHttpOrMailtoOnly() {
        assertEquals("[Bibley](https://bibley.app)", RichText.link("", 0, 0, "Bibley", "https://bibley.app").text)
        assertEquals("[Mail](mailto:a@b.c)", RichText.link("", 0, 0, "Mail", "mailto:a@b.c").text)
        assertNull(RichText.safeLink("javascript:alert(1)"))
        assertEquals("Use an https, http or mailto link.", RichText.link("x", 0, 0, "x", "ftp://a").message)
    }

    @Test fun tablesInsertAndGrowLikeTheWeb() {
        val t = RichText.insertTable("Intro", 5, 5, 2, 1)
        assertEquals("Intro\n\n| Column 1 | Column 2 |\n| --- | --- |\n|  |  |\n\n", t.text)
        assertEquals("Column 1", t.text.substring(t.start, t.end))
        val table = "| A | B |\n| --- | --- |\n| 1 | 2 |"
        val inBody = table.indexOf("1 |")
        assertEquals("| A | B |\n| --- | --- |\n| 1 | 2 |\n|  |  |", RichText.tableOp(table, inBody, "trow+").text)
        assertEquals("| A | B |\n| --- | --- |", RichText.tableOp(table, inBody, "trow-").text)
        assertEquals("The header row stays. Choose a body row.", RichText.tableOp(table, 2, "trow-").message)
        assertEquals("| A | Column 3 | B |\n| --- | --- | --- |\n| 1 |  | 2 |", RichText.tableOp(table, inBody, "tcol+").text)
        assertEquals("| B |\n| --- |\n| 2 |", RichText.tableOp(table, inBody, "tcol-").text)
        assertEquals("Put the cursor in a table first", RichText.tableOp("no table", 2, "trow+").message)
        val table2 = RichText.tableAt(table.split("\n"), 0)!!
        assertEquals(listOf("A", "B"), table2.head); assertEquals(3, table2.end)
    }

    @Test fun markdownReadsSizeAndFontSpans() {
        val spans = Markdown.inline("a <size:huge>big</size> <font:caveat>hand</font> <color:green>go</color>")
        assertEquals("huge", spans.first { it.text == "big" }.size)
        assertEquals("caveat", spans.first { it.text == "hand" }.font)
        assertEquals("green", spans.first { it.text == "go" }.color)
        assertEquals("a big hand go", Markdown.plain("a <size:huge>big</size> <font:caveat>hand</font> <color:green>go</color>"))
    }

    private fun repo(kv: InMemoryKvStore) = StudyNotebookRepository(kv) { 1_000L }

    private fun notes(kv: InMemoryKvStore): List<JsonObject> = runBlocking { (BibleyJson.parseToJsonElement(kv.get(NotebookKeys.NOTES)!!) as JsonArray).map { it as JsonObject } }

    @Test fun bulkSkipsLockedArchivedAndTrashedAndKeepsUnknownFields() = runBlocking {
        val kv = InMemoryKvStore(mapOf(NotebookKeys.NOTES to """[
            {"id":"a","nb":"nb_main","title":"A","body":"","tags":["love"],"x":7,"updated":1},
            {"id":"b","nb":"nb_main","title":"B","body":"","tags":[],"lock":{"v":1},"updated":1},
            {"id":"c","nb":"nb_main","title":"C","body":"","tags":[],"archive":true,"updated":1},
            {"id":"d","nb":"nb_main","title":"D","body":"","tags":[],"updated":1}]"""))
        val r = repo(kv)
        assertEquals(2, r.bulk(setOf("a", "b", "c", "d"), "tag", "#Faith, love , Hope"))
        val n1 = notes(kv)
        assertEquals(listOf("love", "faith", "hope"), (n1[0]["tags"] as JsonArray).map { it.jsonPrimitive.content })
        assertEquals("7", n1[0]["x"]!!.jsonPrimitive.content)
        assertEquals(1000L, n1[0]["updated"]!!.jsonPrimitive.content.toLong())
        assertEquals("[]", n1[1]["tags"].toString())
        assertEquals(2, r.bulk(setOf("a", "d"), "move", "nb_rom"))
        assertEquals("nb_rom", notes(kv)[3]["nb"]!!.jsonPrimitive.content)
        assertEquals(1, r.bulk(setOf("a"), "trash"))
        val a = notes(kv)[0]
        assertEquals("true", a["trash"]!!.jsonPrimitive.content); assertEquals("1000", a["trashedAt"]!!.jsonPrimitive.content)
        assertEquals(0, r.bulk(setOf("a"), "move", "nb_main")) // in Trash now
    }

    @Test fun importFileMakesANoteTitledByTheFile() = runBlocking {
        val kv = InMemoryKvStore(mapOf(NotebookKeys.NOTES to "[]"))
        val r = repo(kv)
        val (id, err) = r.importFile("Romans 8.md", "# Life\r\nNo condemnation\r\n".toByteArray(), "nb_main")
        assertNull(err)
        val n = notes(kv).single()
        assertEquals(id, n["id"]!!.jsonPrimitive.content)
        assertEquals("Romans 8", n["title"]!!.jsonPrimitive.content)
        assertEquals("# Life\nNo condemnation\n", n["body"]!!.jsonPrimitive.content)
        assertEquals("nb_main", n["nb"]!!.jsonPrimitive.content)
        assertEquals("Choose a .md or .txt file under 1 MB.", r.importFile("photo.png", ByteArray(3), "nb_main").second)
        assertEquals("Choose a .md or .txt file under 1 MB.", r.importFile("big.txt", ByteArray(1048577), "nb_main").second)
    }

    @Test fun oneVoiceAtATime() {
        var stopped = 0
        var paused = 0
        val ui = object : com.bibley.core.ui.nav.PlaybackUi {
            @androidx.compose.runtime.Composable override fun ListenButton(version: String, bookIdx: Int, chapter: Int, modifier: androidx.compose.ui.Modifier) {}
            @androidx.compose.runtime.Composable override fun Bar(nav: com.bibley.core.ui.nav.Navigator) {}
            override fun pause() { paused++ }
        }
        val before = Playback.ui
        Playback.ui = ui
        try {
            val stop = { stopped++; Unit }
            Playback.otherSpeech(stop)
            assertEquals(1, paused)
            Playback.publish(com.bibley.core.ui.nav.NowReading("kjv", 42, 3, 1, playing = false))
            assertEquals(0, stopped)
            Playback.publish(com.bibley.core.ui.nav.NowReading("kjv", 42, 3, 2, playing = true))
            assertEquals(1, stopped)
            Playback.publish(com.bibley.core.ui.nav.NowReading("kjv", 42, 3, 3, playing = true))
            assertEquals(1, stopped)
            Playback.otherSpeech(stop); Playback.otherSpeechDone(stop)
            Playback.publish(com.bibley.core.ui.nav.NowReading("kjv", 42, 3, 4, playing = true))
            assertEquals(1, stopped)
        } finally { Playback.ui = before; Playback.publish(null) }
        assertTrue(paused == 2); assertFalse(stopped > 1)
    }
}
