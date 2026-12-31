package com.bibley.feature.reader

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.bibley.core.bible.BibleRepository
import com.bibley.core.bible.NotInTranslationException
import com.bibley.core.bible.ReaderExtras
import com.bibley.core.bible.SearchHit
import com.bibley.core.model.Books
import com.bibley.core.model.Chapter
import com.bibley.core.model.store.BookmarksRepository
import com.bibley.core.model.store.HighlightsRepository
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.WebKeys
import com.bibley.core.model.store.BibleyJson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

sealed interface Pane {
    data object Loading : Pane
    data class Ready(val chapter: Chapter) : Pane
    data class Failed(val message: String) : Pane
}

/**
 * The reader's state, on the same saved data as the web reader: position (bible_last_pos_v1), versions
 * (bible_version_a_v1/_b_v1, web default WEB/KJV), highlights, bookmarks, red-letter and sections settings.
 */
class ReaderController(
    private val scope: CoroutineScope,
    private val bible: BibleRepository,
    val extras: ReaderExtras,
    private val kv: KvStore,
    val highlights: HighlightsRepository,
    val bookmarks: BookmarksRepository,
    private val position: ReadingPositionRepository,
    private val clock: () -> Long = System::currentTimeMillis,
) {
    var bookIdx by mutableStateOf(0); private set
    var chapter by mutableStateOf(1); private set
    var versionA by mutableStateOf("web"); private set
    var versionB by mutableStateOf("kjv"); private set
    var compare by mutableStateOf(false); private set
    var paneA by mutableStateOf<Pane>(Pane.Loading); private set
    var paneB by mutableStateOf<Pane>(Pane.Loading); private set
    var redOn by mutableStateOf(true); private set
    var sectionsOn by mutableStateOf(true); private set
    var selected by mutableStateOf<Int?>(null)
    var searchResults by mutableStateOf<List<SearchHit>?>(null); private set
    var searching by mutableStateOf(false); private set
    private var loadJob: Job? = null
    private var started = false

    val catalog get() = bible.catalog

    fun start() = scope.launch {
        position.versionA()?.takeIf { catalog[it] != null }?.let { versionA = it }
        position.versionB()?.takeIf { catalog[it] != null }?.let { versionB = it }
        position.get()?.let { p ->
            bookIdx = p.bookIdx
            chapter = p.chapter.coerceIn(1, Books[p.bookIdx].chapters)
            p.version?.takeIf { catalog[it] != null }?.let { versionA = it }
        }
        redOn = flag(WebKeys.STUDY_PREFS, "red", true)
        sectionsOn = flag(WebKeys.SECTIONS_PREFS, "head", true)
        started = true
        load()
    }

    private suspend fun flag(key: String, name: String, def: Boolean): Boolean {
        val o = runCatching { BibleyJson.parseToJsonElement(kv.get(key) ?: "{}") as? JsonObject }.getOrNull()
        return (o?.get(name) as? JsonPrimitive)?.booleanOrNull ?: def
    }

    /**
     * The web reader moved (a jump from a web sheet such as Today, Notes or My Bible): follow its saved place
     * without writing it back. Our own saves arrive here too and are no-ops.
     */
    fun follow(p: com.bibley.core.model.store.ReadingPosition?) {
        if (!started || p == null) return
        val v = p.version?.takeIf { catalog[it] != null } ?: versionA
        val ch = p.chapter.coerceIn(1, Books[p.bookIdx].chapters)
        if (p.bookIdx == bookIdx && ch == chapter && v == versionA) return
        bookIdx = p.bookIdx; chapter = ch; versionA = v; selected = null
        load()
    }

    fun go(book: Int, ch: Int) {
        bookIdx = book; chapter = ch.coerceIn(1, Books[book].chapters); selected = null
        load(save = true)
    }

    fun next() {
        if (chapter < Books[bookIdx].chapters) go(bookIdx, chapter + 1) else if (bookIdx < 65) go(bookIdx + 1, 1)
    }

    fun prev() {
        if (chapter > 1) go(bookIdx, chapter - 1) else if (bookIdx > 0) go(bookIdx - 1, Books[bookIdx - 1].chapters)
    }

    fun setVersion(id: String, paneB: Boolean = false) {
        if (paneB) versionB = id else versionA = id
        scope.launch { position.setVersions(versionA, versionB) }
        load(save = !paneB)
    }

    fun toggleCompare() { compare = !compare; if (compare) load() }

    fun toggleBookmark() = scope.launch { bookmarks.toggle(bookIdx, chapter, clock()) }

    fun highlight(verse: Int, color: String?) = scope.launch {
        val text = (paneA as? Pane.Ready)?.chapter?.verses?.firstOrNull { it.number == verse }?.text.orEmpty()
        highlights.set(bookIdx, chapter, verse, color, text, clock())
    }

    fun search(query: String) {
        searching = true
        scope.launch {
            val v = if (bible.searchable(versionA)) versionA else "kjv"
            searchResults = runCatching { bible.search(v, query) }.getOrDefault(emptyList())
            searching = false
        }
    }

    fun clearSearch() { searchResults = null }

    private fun load(save: Boolean = false) {
        loadJob?.cancel()
        val b = bookIdx; val c = chapter; val va = versionA; val vb = versionB; val cmp = compare
        paneA = Pane.Loading
        if (cmp) paneB = Pane.Loading
        loadJob = scope.launch {
            if (save) position.save(b, c, va, null, clock())
            paneA = fetch(va, b, c)
            if (cmp) paneB = fetch(vb, b, c)
        }
    }

    private suspend fun fetch(v: String, b: Int, c: Int): Pane = try {
        Pane.Ready(bible.chapter(v, b, c))
    } catch (e: NotInTranslationException) {
        Pane.Failed("${catalog.shortName(v)} doesn't include ${Books[b].displayName} $c.")
    } catch (e: UnsupportedOperationException) {
        Pane.Failed(e.message ?: "Opens in the web reader.")
    } catch (e: Exception) {
        Pane.Failed("Couldn't load ${Books[b].displayName} $c in ${catalog.shortName(v)}. Check your connection.")
    }

    suspend fun bookmarked(): Boolean = bookmarks.all().any { it.bookIdx == bookIdx && it.chapter == chapter }
    suspend fun webImported(flow: kotlinx.coroutines.flow.Flow<Long>) = flow.first { it > 0 }
}
