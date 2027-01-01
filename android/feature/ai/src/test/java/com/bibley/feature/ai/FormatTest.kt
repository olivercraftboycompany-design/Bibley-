package com.bibley.feature.ai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FormatTest {
    @Test fun referencesBecomeWebVrefButtons() {
        val h = AnswerFormat.toHtml("God loves you (John 3:16-17). See Song of Solomon 2:4 and Hezekiah 3:5.\n\nAmen <b>")
        assertTrue(h, h.contains("""<button type="button" class="vref" data-ref="John 3:16-17" data-known="1">John 3:16-17</button>"""))
        assertTrue(h, h.contains("""data-ref="Song of Songs 2:4" data-known="1""""))
        assertTrue(h, h.contains("""data-ref="Hezekiah 3:5" data-known="0""""))
        assertTrue(h.contains("<br><br>Amen &lt;b&gt;"))
    }

    @Test fun jsonAnswerReadsAsLabelledParts() {
        val p = AnswerFormat.parseJson("```json\n{\"reply\":\"Yes.\",\"scripture\":[\"Romans 8:28\"],\"interpretation\":\"God works (Romans 8:28).\",\"life\":\"Trust him.\"}\n```")
        assertNotNull(p)
        assertEquals("Yes.\n\nScripture: Romans 8:28\n\nInterpretation: God works (Romans 8:28).\n\nFor your life: Trust him.", p!!.asText())
        assertNull(AnswerFormat.parseJson("Just plain text"))
        assertEquals("Hi", AnswerFormat.displayText("<think>hmm</think>Hi"))
    }

    @Test fun webStoredHtmlRendersWithRefsNotesAndChips() {
        val html = """<span class="b3-st" hidden data-st="{}"></span>Love is patient (<button type="button" class="vref" data-ref="1 Corinthians 13:4" data-known="1">1 Cor 13:4</button>).<br><br>""" +
            """<strong>Scripture</strong>: more<div class="ai-bible-text" data-pending>loading</div><button type="button" class="u-mt-8px ai-action-btn chat-retry">Try again</button>""" +
            """<div class="ai-engine-note">Bibley Cloud 4.0 · 99 of 100 left today</div><div class="b3-sugg"><button type="button" class="b3-chip" data-q="What is agape?">What is agape?</button></div>"""
        val r = HtmlView.parse(html, listOf(Source("John 1:1", "In the beginning")))
        assertEquals(listOf("Bibley Cloud 4.0 · 99 of 100 left today"), r.notes)
        assertEquals(listOf("What is agape?"), r.chips)
        val ref = r.body.filterIsInstance<Seg.Ref>().single()
        assertEquals("1 Cor 13:4", ref.label); assertEquals("1 Corinthians 13:4", ref.ref)
        assertEquals("Love is patient (1 Cor 13:4).\n\nScripture: more", r.plain)
        assertFalse(r.plain.contains("Try again")); assertFalse(r.plain.contains("loading"))
        assertTrue(r.body.any { it is Seg.Text && it.bold && it.text == "Scripture" })
        assertEquals("John 1:1", r.sources.single().ref)
    }

    @Test fun ownHtmlRoundTrips() {
        val text = "Jesus wept (John 11:35).\nScripture: John 11:35"
        val r = HtmlView.parse(AnswerFormat.toHtml(text) + AnswerFormat.note("Bibley Pro · Bibley API"))
        assertEquals(text, r.plain)
        assertEquals(listOf("Bibley Pro · Bibley API"), r.notes)
    }

    @Test fun parsesRefsAndNavTargets() {
        assertEquals(VerseRef(42, 3, 16, 16), Refs.parse("John 3:16"))
        assertEquals(VerseRef(18, 23, 1, 6), Refs.parse("Psalm 23:1-6"))
        assertEquals(VerseRef(45, 13, 4, 4), Refs.parse("1 Cor 13:4"))
        assertNull(Refs.parse("John 99:1"))
        assertNull(Refs.parse("Hezekiah 1:1"))
        assertEquals(VerseRef(7, 2, 0, 0), Refs.navTarget("Take me to the book of Ruth chapter 2"))
        assertEquals(VerseRef(18, 23, 4, 4), Refs.navTarget("open Psalm 23 verse 4 please"))
        assertNull(Refs.navTarget("What does John 3:16 mean?"))
    }

    @Test fun phoneNamesAreBibleyNames() {
        assertEquals("Bibley Medium", bibleyPhoneName("Bibley Medium"))
        assertEquals("Bibley Big", bibleyPhoneName("Big \u2014 Some Vendor 35B"))
        assertEquals("Bibley Phone AI", bibleyPhoneName("vendor-model-7b"))
    }

    @Test fun promptsMatchTheWeb() {
        val hist = listOf(StoredMessage(1, "user", "Who was Ruth?", emptyList(), 1), StoredMessage(2, "ai", "A Moabite (<button class=\"vref\" data-ref=\"Ruth 1:4\">Ruth 1:4</button>).<div class=\"ai-engine-note\">x</div>", emptyList(), 2))
        val m = Prompts.phoneMessages("And Boaz?", hist, ReadingContext("Ruth 2", "kjv"), "simple")
        assertEquals(listOf("system", "user", "assistant", "user"), m.map { it.role })
        assertTrue(m[0].content.endsWith("Use very simple words."))
        assertEquals("A Moabite (Ruth 1:4).", m[2].content)
        assertEquals("The reader has Ruth 2 (KJV) open.\n\nQuestion: And Boaz?", m[3].content)
        assertEquals("The reader has Ruth 2 (KJV) open. Add brief historical context and 2 cross-references.", Prompts.cloudContext(ReadingContext("Ruth 2", "kjv"), "deep"))
        assertTrue(Prompts.apiSystem(ReadingContext(null, null), "").endsWith(Prompts.ANSWER_FORMAT_RULE))
    }
}
