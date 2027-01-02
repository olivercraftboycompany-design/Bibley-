package com.bibley.core.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Transaction
import androidx.room.Upsert
import com.bibley.core.model.store.KvEntry
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.MirrorMerge
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

private const val IMPORT_MARKER = "@native/imported"

/** One localStorage key, mirrored. `value` null = removed. */
@Entity(tableName = "web_kv")
data class KvRow(@PrimaryKey val key: String, val value: String?, val rev: Long, val dirty: Boolean, val updatedAt: Long)

@Dao
interface KvDao {
    @Query("SELECT * FROM web_kv WHERE dirty = 1") fun observeDirty(): Flow<List<KvRow>>
    @Query("SELECT EXISTS(SELECT 1 FROM web_kv WHERE dirty = 0 AND value IS NOT NULL AND substr(`key`, 1, 8) <> '@native/')")
    fun hasLegacyMirrorData(): Flow<Boolean>
    @Query("DELETE FROM web_kv WHERE `key` = :key") suspend fun delete(key: String)
    @Query("SELECT value FROM web_kv WHERE `key` = :key") fun observe(key: String): Flow<String?>
    @Query("SELECT * FROM web_kv WHERE `key` = :key") suspend fun row(key: String): KvRow?
    @Query("SELECT * FROM web_kv") suspend fun all(): List<KvRow>
    @Query("SELECT * FROM web_kv WHERE dirty = 1") suspend fun dirty(): List<KvRow>
    @Upsert suspend fun upsert(row: KvRow)

    @Transaction
    suspend fun nativeWrite(key: String, value: String?, now: Long) {
        val current = row(key)
        if (current?.value == value) return
        if (current?.dirty != true) saveBase(key, current?.value)
        upsert(KvRow(key, value, (current?.rev ?: 0) + 1, true, now))
    }

    // Internal rows are never mirrored. Keep the common ancestor across process death without changing the schema.
    suspend fun saveBase(key: String, value: String?) = upsert(KvRow(baseKey(key), value, 0, false, 0))

    @Transaction
    suspend fun acceptPush(entry: KvEntry, written: String?, now: Long) {
        val current = row(entry.key) ?: return
        if (current.rev != entry.rev || !current.dirty) return
        upsert(KvRow(entry.key, written, entry.rev, false, now))
        delete(baseKey(entry.key))
    }

    @Transaction
    suspend fun merge(snapshot: Map<String, String>, complete: Boolean, now: Long) {
        val current = all().associate { it.key to KvEntry(it.key, it.value, it.rev, it.dirty) }
        for (c in MirrorMerge.plan(current, snapshot, complete)) when (c) {
            is MirrorMerge.Change.Set -> upsert(KvRow(c.key, c.value, current[c.key]?.rev ?: 0, false, now))
            is MirrorMerge.Change.Remove -> upsert(KvRow(c.key, null, current[c.key]?.rev ?: 0, false, now))
            is MirrorMerge.Change.Restore -> {
                saveBase(c.key, null) // In this snapshot WebView has no value to restore over.
                upsert(KvRow(c.key, c.value, (current[c.key]?.rev ?: 0) + 1, true, now))
            }
        }
        // The marker must be committed in the same Room transaction as the first complete snapshot.
        if (complete && row(IMPORT_MARKER) == null) upsert(KvRow(IMPORT_MARKER, "1", 0, false, now))
    }
}

@Database(entities = [KvRow::class], version = 1, exportSchema = true)
abstract class BibleyDatabase : RoomDatabase() {
    abstract fun kv(): KvDao

    companion object {
        fun create(context: Context): BibleyDatabase =
            Room.databaseBuilder(context.applicationContext, BibleyDatabase::class.java, "bibley-native.db").build()
    }
}

private fun baseKey(key: String) = "@native/base/$key"

class RoomKvStore(
    private val dao: KvDao,
    private val settings: NativeSettings,
    private val clock: () -> Long = System::currentTimeMillis,
) : KvStore {
    internal val mirrorLock = Mutex()
    // The old DataStore marker is safe only together with evidence that its Room mirror still exists.
    // A valid empty import is recorded too, so deleting the last data key doesn't lock out native screens.
    val importReady: Flow<Boolean> = combine(dao.observe(IMPORT_MARKER), dao.hasLegacyMirrorData(), settings.webImportedAt) {
        marker, legacyData, timestamp -> marker != null || (legacyData && timestamp > 0L)
    }.distinctUntilChanged()
    internal val dirtyRows = dao.observeDirty().distinctUntilChanged()
    internal suspend fun baseline(entry: KvEntry): KvRow? = dao.row(baseKey(entry.key))
    internal suspend fun acceptPush(entry: KvEntry, value: String?) = dao.acceptPush(entry, value, clock())

    override fun observe(key: String): Flow<String?> = dao.observe(key).distinctUntilChanged()
    override suspend fun get(key: String): String? {
        importReady.first { it }
        return dao.row(key)?.value
    }
    override suspend fun put(key: String, value: String?) = edit(key) { value }
    override suspend fun edit(key: String, update: (String?) -> String?) {
        // Wait BEFORE evaluating the edit against current data, not after reading an empty mirror.
        importReady.first { it }
        mirrorLock.withLock { dao.nativeWrite(key, update(dao.row(key)?.value), clock()) }
    }
    override suspend fun pending(): List<KvEntry> = dao.dirty().map { KvEntry(it.key, it.value, it.rev, it.dirty) }
    override suspend fun markPushed(entry: KvEntry) = acceptPush(entry, entry.value)
    override suspend fun applyWebSnapshot(snapshot: Map<String, String>, complete: Boolean) = dao.merge(snapshot, complete, clock())
}
