package com.bibley.feature.reader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ReaderMenuTest {
    @Test fun menuHasTheWebsitesGroupsAndItemsInOrder() {
        val groups = readerMenu(null, marked = false, compare = false)
        assertEquals(listOf("Read", "Listen", "Study", "Grow", "App"), groups.map { it.first })
        val keys = groups.flatMap { g -> g.second.map { it.key } }
        val web = listOf("scroll", "liked", "bm", "cmp", "print", "fs", "focus", "tts", "comm", "cfa", "bpf", "dict", "lexicon", "family",
            "hllegend", "bxplaces", "bxmaps", "bxtime", "today", "recap", "memv", "pg", "pgmark", "calendar", "fasting", "bxfriends", "potter", "wallpaper", "set")
        assertEquals(web, keys.filter { it in web })
        assertTrue(readerMenu(null, marked = false, compare = true).flatMap { it.second }.any { it.key == "ai" })
    }
}
