package com.bibley.core.ui.nav

import android.content.Context

/** One Search result from another module: open [route] with [args], or run [script] in the web app. */
data class SearchRow(val title: String, val snippet: String, val route: String = "", val args: Map<String, String> = emptyMap(), val script: String? = null) {
    fun open(nav: Navigator) { if (script != null) nav.openWeb(script) else nav.open(route, args) }
}

/**
 * The Notes and Dictionary chips of the reader's Search, as a contract so the reader depends on no other feature:
 * feature:notes and feature:reference register their own search here. Unregistered means no results.
 */
object SearchSources {
    @Volatile var notes: (suspend (Context, String) -> List<SearchRow>)? = null
    @Volatile var dictionary: (suspend (Context, String) -> List<SearchRow>)? = null
}
