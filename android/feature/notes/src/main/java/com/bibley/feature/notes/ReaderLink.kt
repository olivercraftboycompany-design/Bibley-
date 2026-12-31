package com.bibley.feature.notes

import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.notes.data.Ref

/**
 * Arguments this module passes with [Routes.READER] to open a verse (the reader owns the route):
 * - `book`    book index 0..65 (the web's bookIdx)
 * - `chapter` chapter number
 * - `verse`   verse number, when there is one
 * - `verses`  comma list for a range ("4,5,6,7"), like the web's jumpToVerse(b, c, v, verses)
 * - `ref`     the label, e.g. "1 Corinthians 13:4–7"
 */
object ReaderArgs {
    const val BOOK = "book"
    const val CHAPTER = "chapter"
    const val VERSE = "verse"
    const val VERSES = "verses"
    const val REF = "ref"

    fun of(r: Ref, verses: List<Int>? = null): Map<String, String> = buildMap {
        put(BOOK, r.b.toString())
        put(CHAPTER, r.c.toString())
        r.v?.let { put(VERSE, it.toString()) }
        (verses ?: r.verses)?.takeIf { it.size > 1 }?.let { put(VERSES, it.joinToString(",")) }
        put(REF, r.label)
    }
}

fun Navigator.openVerse(r: Ref, verses: List<Int>? = null) = open(Routes.READER, ReaderArgs.of(r, verses))
