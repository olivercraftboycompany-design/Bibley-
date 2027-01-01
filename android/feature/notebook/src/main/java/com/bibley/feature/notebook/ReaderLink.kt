package com.bibley.feature.notebook

import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.feature.notebook.data.Ref
import com.bibley.feature.notebook.ui.NotebookSaveScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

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

/**
 * Where the reader opens. The native reader follows the saved reading position (bible_last_pos_v1, as the web's
 * jumpTo leaves it), so the verse is saved there first and the route then opened with [ReaderArgs].
 * [position] is set by [NotebookFeature]; without it (tests) only the route is opened.
 */
object ReaderJump {
    @Volatile var position: ReadingPositionRepository? = null
    var clock: () -> Long = System::currentTimeMillis
}

fun Navigator.openVerse(r: Ref, verses: List<Int>? = null) {
    val args = ReaderArgs.of(r, verses)
    val pos = ReaderJump.position ?: return open(Routes.READER, args)
    val nav = this
    NotebookSaveScope.launch {
        runCatching {
            val version = pos.versionA() ?: pos.get()?.version ?: "web"
            pos.save(r.b, r.c, version, r.v, ReaderJump.clock())
        }
        withContext(Dispatchers.Main) { nav.open(Routes.READER, args) }
    }
}
