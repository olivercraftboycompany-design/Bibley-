package com.bibley.feature.notes.data

import com.bibley.core.model.BibleVersion
import com.bibley.core.model.TextSource
import java.io.File

/** A whole Bible that opens without internet. */
data class SavedBible(val id: String, val name: String, val builtIn: Boolean)

/**
 * My Bible's Offline chip: the translations built into the app, then the ones downloaded to [downloads]
 * (the reader's DiskBibleCache, <filesDir>/bibles/<id>.json.gz). Read-only; Settings > Offline manages them.
 */
fun savedBibles(catalog: List<BibleVersion>, downloads: File): List<SavedBible> {
    val versions = catalog.distinctBy { it.id }
    val builtIn = versions.filter { it.source == TextSource.BUNDLED }.map { SavedBible(it.id, it.label, true) }
    val downloaded = versions.filter { it.source != TextSource.BUNDLED && File(downloads, it.id + ".json.gz").isFile }
        .map { SavedBible(it.id, it.label, false) }
    return downloaded + builtIn
}
