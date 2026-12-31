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

/** One localStorage key, mirrored. `value` null = removed. */
@Entity(tableName = "web_kv")
data class KvRow(@PrimaryKey val key: String, val value: String?, val rev: Long, val dirty: Boolean, val updatedAt: Long)

@Dao
interface KvDao {
    @Query("SELECT value FROM web_kv WHERE `key` = :key") fun observe(key: String): Flow<String?>
    @Query("SELECT * FROM web_kv WHERE `key` = :key") suspend fun row(key: String): KvRow?
    @Query("SELECT * FROM web_kv") suspend fun all(): List<KvRow>
    @Query("SELECT * FROM web_kv WHERE dirty = 1") suspend fun dirty(): List<KvRow>
    @Upsert suspend fun upsert(row: KvRow)
    @Query("UPDATE web_kv SET dirty = 0 WHERE `key` = :key AND rev = :rev") suspend fun clean(key: String, rev: Long)

    @Transaction
    suspend fun nativeWrite(key: String, value: String?, now: Long) {
        val rev = (row(key)?.rev ?: 0) + 1
        upsert(KvRow(key, value, rev, true, now))
    }

    @Transaction
    suspend fun merge(snapshot: Map<String, String>, complete: Boolean, now: Long) {
        val current = all().associate { it.key to KvEntry(it.key, it.value, it.rev, it.dirty) }
        for (c in MirrorMerge.plan(current, snapshot, complete)) when (c) {
            is MirrorMerge.Change.Set -> upsert(KvRow(c.key, c.value, current[c.key]?.rev ?: 0, false, now))
            is MirrorMerge.Change.Remove -> upsert(KvRow(c.key, null, current[c.key]?.rev ?: 0, false, now))
        }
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

class RoomKvStore(private val dao: KvDao, private val clock: () -> Long = System::currentTimeMillis) : KvStore {
    override fun observe(key: String): Flow<String?> = dao.observe(key).distinctUntilChanged()
    override suspend fun get(key: String): String? = dao.row(key)?.value
    override suspend fun put(key: String, value: String?) = dao.nativeWrite(key, value, clock())
    override suspend fun pending(): List<KvEntry> = dao.dirty().map { KvEntry(it.key, it.value, it.rev, it.dirty) }
    override suspend fun markPushed(entry: KvEntry) = dao.clean(entry.key, entry.rev)
    override suspend fun applyWebSnapshot(snapshot: Map<String, String>, complete: Boolean) = dao.merge(snapshot, complete, clock())
}
