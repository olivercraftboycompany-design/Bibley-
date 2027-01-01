package com.bibley.core.bible

/**
 * Back / forward through the chapters opened this session (bibley-reading.js 7.3, sessionStorage
 * bibley_chapter_history_v1): like a browser, going somewhere new drops the forward list, at most 100 entries,
 * and each entry keeps the scroll offset it was left at. Session only, so nothing is written to storage.
 */
class ChapterHistory {
    data class Entry(val bookIdx: Int, val chapter: Int, var y: Int = 0)

    private val stack = ArrayList<Entry>()
    var index = -1; private set

    val current: Entry? get() = stack.getOrNull(index)
    val size: Int get() = stack.size
    val back: Entry? get() = stack.getOrNull(index - 1)
    val forward: Entry? get() = stack.getOrNull(index + 1)

    /** A chapter was opened; [leavingY] is where the previous one was scrolled to. The same chapter is not re-added. */
    fun note(bookIdx: Int, chapter: Int, leavingY: Int) {
        val cur = current
        if (cur != null && cur.bookIdx == bookIdx && cur.chapter == chapter) return
        cur?.y = leavingY
        while (stack.size > index + 1) stack.removeAt(stack.size - 1)
        stack += Entry(bookIdx, chapter)
        while (stack.size > MAX) stack.removeAt(0)
        index = stack.size - 1
    }

    /** One step back (-1) or forward (+1); null when there is nowhere to go. */
    fun go(step: Int, leavingY: Int): Entry? {
        val next = stack.getOrNull(index + step) ?: return null
        current?.y = leavingY
        index += step
        return next
    }

    companion object { const val MAX = 100 }
}
