package com.bibley.feature.reference

import com.bibley.feature.reference.data.OriginalWords
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class WordsTest {
    private val ow = OriginalWords(repoFiles())

    @Test fun john316() = runTest {
        val v = ow.verse(42, 3, 16)!!
        assertEquals("grc", v.lang)
        val w = v.words.first()
        assertEquals("οὕτως", w.w); assertEquals("Thus", w.gl); assertEquals(3779, w.strong)
        val loved = v.words.first { it.strong == 25 }
        assertEquals("Verb Aorist Active Indicative 3rd Singular", OriginalWords.grammar(loved.morph, false, ow.morph()))
    }

    @Test fun genesisHebrewAndPsalmTitle() = runTest {
        val v = ow.verse(0, 1, 1)!!
        assertEquals("he", v.lang)
        assertEquals(listOf(7225, 1254, 430), v.words.take(3).map { it.strong })
        assertEquals("beginning" to "first", OriginalWords.meaning(v.words[0]))
        assertTrue(ow.verse(18, 3, 1)!!.title.isNotEmpty())
    }
}
