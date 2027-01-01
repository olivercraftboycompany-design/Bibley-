package com.bibley.core.model.store

/** The web app's localStorage key names. Never rename one: existing users' data lives under them. */
object WebKeys {
    // Reader (bibley-app.js)
    const val HIGHLIGHTS = "bible_highlights_v2"
    const val BOOKMARKS = "bible_bookmarks_v2"
    const val VERSE_BOOKMARKS = "bibley_vbm_v1"
    const val LIKES = "bibley_likes_v1"
    const val LAST_POSITION = "bible_last_pos_v1"
    const val VERSION_A = "bible_version_a_v1"
    const val VERSION_B = "bible_version_b_v1"
    const val STUDY_PREFS = "bibley_study_v1"      // {words, xref, fathers, red, comm}
    const val SECTIONS_PREFS = "bibley_sections_v1" // {head, ctx}

    // App-wide
    const val SETTINGS = "bibley_settings_v2"
    const val ACCOUNT = "bibley_account_v1"
    const val MEMORY_VERSES = "bibley_memverses_v1"
    const val MEMORY_VERSES_PREFS = "bibley_memverses_prefs_v1"
    const val NOTEBOOK = "bibley_notebook_v1"

    /** Rebuildable caches and indexes: not worth mirroring (some are megabytes). */
    private val skip = setOf("bible_search_index_v1", "bibley_getapp_releases_v1")

    /** Every Bibley key is mirrored, so a feature module can read its own key without changing the bridge. */
    fun isMirrored(key: String): Boolean =
        key !in skip && (key.startsWith("bible_") || key.startsWith("bibley") || key.startsWith("bible-") || key.startsWith("b3"))
}
