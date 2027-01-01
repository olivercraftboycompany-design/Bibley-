package com.bibley.core.model.store

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** A [KvStore] in memory: for tests, previews and screenshot tests. Same merge rules as the Room store. */
class InMemoryKvStore(initial: Map<String, String> = emptyMap()) : KvStore {
    private val lock = Mutex()
    private val state = MutableStateFlow(initial.mapValues { KvEntry(it.key, it.value, 0, false) })

    override fun observe(key: String): Flow<String?> = state.map { it[key]?.value }.distinctUntilChanged()
    override suspend fun get(key: String): String? = state.value[key]?.value

    override suspend fun put(key: String, value: String?) = edit(key) { value }

    override suspend fun edit(key: String, update: (String?) -> String?) = lock.withLock {
        val value = update(state.value[key]?.value)
        val rev = (state.value[key]?.rev ?: 0) + 1
        state.value = state.value + (key to KvEntry(key, value, rev, true))
    }

    override suspend fun pending(): List<KvEntry> = state.value.values.filter { it.dirty }

    override suspend fun markPushed(entry: KvEntry) = lock.withLock {
        val cur = state.value[entry.key] ?: return@withLock
        if (cur.rev == entry.rev) state.value = state.value + (entry.key to cur.copy(dirty = false))
    }

    override suspend fun applyWebSnapshot(snapshot: Map<String, String>, complete: Boolean) = lock.withLock {
        val next = state.value.toMutableMap()
        for (c in MirrorMerge.plan(state.value, snapshot, complete)) when (c) {
            is MirrorMerge.Change.Set -> next[c.key] = KvEntry(c.key, c.value, next[c.key]?.rev ?: 0, false)
            is MirrorMerge.Change.Remove -> next[c.key] = KvEntry(c.key, null, next[c.key]?.rev ?: 0, false)
            is MirrorMerge.Change.Restore -> next[c.key] = KvEntry(c.key, c.value, (next[c.key]?.rev ?: 0) + 1, true)
        }
        state.value = next
    }

    fun dump(): Map<String, String> = state.value.values.filter { it.value != null }.associate { it.key to it.value!! }
}
