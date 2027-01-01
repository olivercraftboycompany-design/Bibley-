package com.bibley.feature.fellowship

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * The live shared-note merge, checked against bibley-collab.js itself: every expected value below is what the web's
 * merge3 / mapPos returned for the same input (node, 2026-12-31), so a note edited on web and native merges the same.
 */
class CollabTest {
    @Test fun merge3MatchesTheWeb() {
        val cases = listOf(
            listOf("The Lord is my shepherd", "The Lord is my good shepherd", "The Lord is my shepherd; I shall not want", "The Lord is my good shepherd; I shall not want"),
            listOf("a b c", "a X c", "a Y c", "a Y X c"),
            listOf("one two", "one two three", "zero one two", "zero one two three"),
            listOf("hello world", "hello", "hello world!", "hello!"),
            listOf("same", "same", "same", "same"),
            listOf("café \uD83D\uDE4F ok", "café \uD83D\uDE4F ok now", "we café \uD83D\uDE4F ok", "we café \uD83D\uDE4F ok now"),
            listOf("[[Romans 8]] note", "[[Romans 8]] note!", "see [[Romans 8]] note", "see [[Romans 8]] note!"),
        )
        for ((b, o, t, want) in cases) assertEquals("merge3($b | $o | $t)", want, merge3(b, o, t))
    }

    @Test fun mapPosMatchesTheWeb() {
        assertEquals(12, mapPos("hello world", "hello big world", 8))
        assertEquals(1, mapPos("abc def", "def", 5))
        assertEquals(3, mapPos("x y z", "x y z", 3))
        assertEquals(5, mapPos("one two three", "one three", 9))
    }

    @Test fun tokensKeepLinksAndFormatTagsWhole() {
        assertEquals(listOf("[[John 3]]", " ", "<u>", "love", "</u>"), toks("[[John 3]] <u>love</u>"))
    }

    @Test fun parseRefAndTimer() {
        assertEquals("Romans 8:28", parseRef("rom 8:28")!!.ref)
        assertEquals(18, parseRef("psalms 23")!!.b)
        assertEquals(null, parseRef("Nowhere 3"))
        assertEquals("03:07", mmss(187_000)); assertEquals("1:02:05", mmss(3_725_000))
        assertEquals("abc12345", FsApi.inviteCode("https://x.test/Bibley-/?invite=ABC12345"))
        assertEquals("q1w2e3r4", FsApi.inviteCode("q1w2e3r4"))
    }
}
