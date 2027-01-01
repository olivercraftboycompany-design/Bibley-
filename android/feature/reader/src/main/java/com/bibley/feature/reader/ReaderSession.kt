package com.bibley.feature.reader

/** What lasts until Bibley is closed, across the reader leaving the screen: Compare and the place in the chapter. */
class ReaderSession {
    data class Place(val bookIdx: Int, val chapter: Int, val y: Int)
    var place: Place? = null
    var compare = false
    /** The saved position's time as the reader last saw or wrote it: a newer one with a verse is a jump from elsewhere. */
    var seenAt: Long? = null
    /** Reading time for recaps; lives here so the 30 seconds on a chapter carry across screens. */
    var dayLog: DayLog? = null
    /** Route arguments already acted on (by identity): coming back to the same screen must not jump again. */
    var handledArgs: Map<String, String>? = null
    /** Set while the web's verse sheet is open: the versions chosen here, which the web page must not change. */
    var heldVersions: Pair<String, String>? = null

    companion object { val shared = ReaderSession() }
}
