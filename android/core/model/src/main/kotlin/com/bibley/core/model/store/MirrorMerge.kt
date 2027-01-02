package com.bibley.core.model.store

/**
 * How a localStorage snapshot from the WebView is merged into the native mirror. Pure, so it is unit-tested.
 *
 * - A key the native side changed and has not pushed yet (dirty) keeps the native value: it is newer.
 * - Otherwise the WebView's value wins (the web screens may have changed it).
 * - With a complete snapshot, a clean key the WebView no longer has was removed there, so it is removed here.
 * - Keys outside [WebKeys.isMirrored] are ignored (caches, big indexes).
 */
object MirrorMerge {
    sealed interface Change {
        data class Set(val key: String, val value: String) : Change
        data class Remove(val key: String) : Change
        data class Restore(val key: String, val value: String) : Change
    }

    // Restore only durable reader and study data. Do not resurrect accounts, credentials, sync metadata or caches.
    private val recoverable = setOf(
        WebKeys.HIGHLIGHTS, WebKeys.BOOKMARKS, WebKeys.VERSE_BOOKMARKS, WebKeys.LAST_POSITION,
        WebKeys.VERSION_A, WebKeys.VERSION_B, WebKeys.NOTEBOOK, WebKeys.MEMORY_VERSES, WebKeys.MEMORY_VERSES_PREFS,
        "bibley_nb_v1_notebooks", "bibley_nb_v1_notes", "bibley_nb_v1_meta", "bibley_nb_v1_books",
        "bibley_notes_v1", "bibley_passnotes_v1",
    )
    private fun canRestore(key: String) = key in recoverable

    fun plan(current: Map<String, KvEntry>, snapshot: Map<String, String>, complete: Boolean): List<Change> {
        val out = ArrayList<Change>()
        for ((k, v) in snapshot) {
            if (!WebKeys.isMirrored(k)) continue
            val cur = current[k]
            if (cur != null && cur.dirty) continue
            if (cur == null || cur.value != v) out += Change.Set(k, v)
        }
        if (complete) {
            val outage = snapshot.keys.none(WebKeys::isMirrored)
            for ((k, cur) in current) {
                if (cur.dirty || cur.value == null || snapshot.containsKey(k) || !WebKeys.isMirrored(k)) continue
                out += if (outage && canRestore(k)) Change.Restore(k, cur.value) else Change.Remove(k)
            }
        }
        return out
    }
}
