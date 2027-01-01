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
    }

    fun plan(current: Map<String, KvEntry>, snapshot: Map<String, String>, complete: Boolean): List<Change> {
        val out = ArrayList<Change>()
        for ((k, v) in snapshot) {
            if (!WebKeys.isMirrored(k)) continue
            val cur = current[k]
            if (cur != null && cur.dirty) continue
            if (cur == null || cur.value != v) out += Change.Set(k, v)
        }
        if (complete) {
            for ((k, cur) in current) {
                if (cur.dirty || cur.value == null || snapshot.containsKey(k) || !WebKeys.isMirrored(k)) continue
                out += Change.Remove(k)
            }
        }
        return out
    }
}
