package com.bibley.feature.reader

/** What lasts until Bibley is closed, across the reader leaving the screen: Compare and the place in the chapter. */
class ReaderSession {
    data class Place(val bookIdx: Int, val chapter: Int, val y: Int)
    var place: Place? = null
    var compare = false
    /** Route arguments already acted on (by identity): coming back to the same screen must not jump again. */
    var handledArgs: Map<String, String>? = null
    /** Set while the web's verse sheet is open: the versions chosen here, which the web page must not change. */
    var heldVersions: Pair<String, String>? = null

    companion object { val shared = ReaderSession() }
}
