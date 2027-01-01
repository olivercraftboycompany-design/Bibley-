package com.bibley.feature.reader

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.bibley.core.bible.ChapterHistory

/** What lasts until Bibley is closed, across the reader leaving the screen: chapter history, Compare, fullscreen. */
class ReaderSession {
    val history = ChapterHistory()
    var compare = false
    var fullscreen by mutableStateOf(false)
    /** Route arguments already acted on (by identity): coming back to the same screen must not jump again. */
    var handledArgs: Map<String, String>? = null
    /** Set while the web's verse sheet is open: the versions chosen here, which the web page must not change. */
    var heldVersions: Pair<String, String>? = null

    companion object { val shared = ReaderSession() }
}
