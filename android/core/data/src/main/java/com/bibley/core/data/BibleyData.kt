package com.bibley.core.data

import android.content.Context
import com.bibley.core.bible.BibleRepository
import com.bibley.core.bible.ReaderExtras
import com.bibley.core.model.store.BookmarksRepository
import com.bibley.core.model.store.HighlightsRepository
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.VerseBookmarksRepository
import com.bibley.core.network.BibleyApi
import com.bibley.core.network.JvmHttp
import com.bibley.core.network.ReadingShare

/**
 * The app's data graph, built once (manual DI: no framework to learn, nothing generated).
 * Feature modules take what they need from here; add a repository for your feature as a `by lazy` line.
 */
class BibleyData(context: Context, userAgent: String) {
    private val app = context.applicationContext
    val db: BibleyDatabase by lazy { BibleyDatabase.create(app) }
    val kv: RoomKvStore by lazy { RoomKvStore(db.kv(), settings) }
    val settings: NativeSettings by lazy { NativeSettings(app) }
    val http by lazy { JvmHttp(userAgent) }
    val api: BibleyApi by lazy { BibleyApi(http, kv) }
    val bible: BibleRepository by lazy { BibleRepository(http, AssetBibles(app), DiskBibleCache(app)) }
    val extras: ReaderExtras by lazy { ReaderExtras(AssetDataFiles(app)) }

    val highlights by lazy { HighlightsRepository(kv) }
    val bookmarks by lazy { BookmarksRepository(kv) }
    val verseBookmarks by lazy { VerseBookmarksRepository(kv) }
    val position by lazy { ReadingPositionRepository(kv) }
    val readingShare by lazy { ReadingShare(api, kv) }

    companion object {
        @Volatile private var instance: BibleyData? = null
        fun get(context: Context, userAgent: String = "Bibley"): BibleyData =
            instance ?: synchronized(this) { instance ?: BibleyData(context, userAgent).also { instance = it } }
    }
}
