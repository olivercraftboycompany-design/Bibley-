package com.bibley.core.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.nativeStore by preferencesDataStore("bibley_native")

/**
 * Native-only settings (DataStore). User data is never stored here: it lives in the web mirror (KvStore) so the
 * web screens see it too.
 */
class NativeSettings internal constructor(private val store: DataStore<Preferences>) {
    constructor(context: Context) : this(context.nativeStore)

    private val importedAt = longPreferencesKey("web_import_at")
    private val nativeShell = booleanPreferencesKey("native_shell")

    /** When the first full import from the WebView finished (0 = not yet). Native screens wait for it. */
    val webImportedAt: Flow<Long> = store.data.map { it[importedAt] ?: 0L }
    suspend fun markImported(now: Long) { store.edit { if ((it[importedAt] ?: 0L) == 0L) it[importedAt] = now } }

    /** Native shell on (default) or the classic all-web app. */
    val nativeShellEnabled: Flow<Boolean> = store.data.map { it[nativeShell] ?: true }
    suspend fun setNativeShell(on: Boolean) { store.edit { it[nativeShell] = on } }
}
