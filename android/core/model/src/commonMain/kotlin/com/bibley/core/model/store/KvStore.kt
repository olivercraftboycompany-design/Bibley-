package com.bibley.core.model.store

import kotlinx.coroutines.flow.Flow

/**
 * A key/value mirror of the web app's localStorage. Keys and values are exactly the web's (same key names, same
 * JSON text), so the WebView screens and the native screens read and write one set of data.
 *
 * Writes from native code are marked dirty and pushed back into the WebView's localStorage by the web bridge
 * (core:data WebStorageBridge); snapshots from the WebView come in through [applyWebSnapshot].
 */
interface KvStore {
    fun observe(key: String): Flow<String?>
    suspend fun get(key: String): String?

    /** A native write. `null` removes the key. Marked dirty until the WebView has it. */
    suspend fun put(key: String, value: String?)

    /** Atomic read/edit for mirrors that implement it; use for entries shared with the web. */
    suspend fun edit(key: String, update: (String?) -> String?) = put(key, update(get(key)))

    /** Native writes the WebView does not have yet. */
    suspend fun pending(): List<KvEntry>

    /** The WebView now holds [entry] (same value and revision). */
    suspend fun markPushed(entry: KvEntry)

    /** Takes in a localStorage snapshot from the WebView. See [MirrorMerge] for the rules. */
    suspend fun applyWebSnapshot(snapshot: Map<String, String>, complete: Boolean)
}

/** One mirrored key. [value] null = removed. [rev] grows on every native write; [dirty] = not in the WebView yet. */
data class KvEntry(val key: String, val value: String?, val rev: Long, val dirty: Boolean)
