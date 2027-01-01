package com.bibley.core.model

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.PendingMerge
import com.bibley.core.model.store.WebKeys
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PendingMergeTest {
    private fun merge(key: String, base: String?, local: String, web: String, expected: String, known: Boolean = true) {
        val result = PendingMerge.plan(key, known, base, local, web)
        assertEquals(BibleyJson.parseToJsonElement(expected), result?.value?.let(BibleyJson::parseToJsonElement))
    }

    @Test fun objectDeltaRetainsOtherEntriesAndUnknownFieldsButDoesNotResurrectDeletes() {
        merge(WebKeys.HIGHLIGHTS,
            """{"a":{"color":"yellow","tag":1},"b":{"color":"red"},"d":{"color":"green"}}""",
            """{"a":{"color":"blue","tag":1},"d":{"color":"green"}}""",
            """{"a":{"color":"yellow","tag":2,"extra":3},"b":{"color":"red"},"c":{"color":"purple"}}""",
            """{"a":{"color":"blue","tag":2,"extra":3},"c":{"color":"purple"}}""")
    }

    @Test fun bookmarksMergeByChapterNotArrayIndex() {
        val a = """{"bookIdx":0,"chapter":1}"""
        val b = """{"bookIdx":0,"chapter":2}"""
        val c = """{"bookIdx":0,"chapter":3,"unknown":true}"""
        merge(WebKeys.BOOKMARKS, "[$a]", "[$b]", "[$c,$a]", "[$c,$b]")
    }

    @Test fun oldPendingCollectionsHaveNoBaselineAndAreCombinedConservatively() {
        merge(WebKeys.HIGHLIGHTS, null, """{"a":1}""", """{"b":2}""", """{"a":1,"b":2}""", known = false)
        assertNull(PendingMerge.plan(WebKeys.LAST_POSITION, false, null, "local", "web"))
    }

    @Test fun divergentUnidentifiableArraysAreNotOverwritten() {
        assertNull(PendingMerge.plan("bibley_unknown", true, "[1]", "[1,2]", "[1,3]"))
        assertNull(PendingMerge.plan("bibley_unknown", true, """{"items":[1]}""", """{"items":[1,2]}""", """{"items":[1,3]}"""))
    }
}
