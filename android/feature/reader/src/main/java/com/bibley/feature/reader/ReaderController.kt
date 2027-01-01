package com.bibley.feature.reader

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.bibley.core.bible.BibleRepository
import com.bibley.core.bible.Manuscripts
import com.bibley.core.bible.OriginalWord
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
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

sealed interface Pane {
    data object Loading : Pane
    /** [words] is filled for the Hebrew and Greek manuscripts only. */
    data class Ready(val chapter: Chapter, val words: Map<Int, List<OriginalWord>> = emptyMap()) : Pane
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
    private val session: ReaderSession = ReaderSession(),
) {
    /** Where the chapter is scrolled to (the screen keeps it current), remembered when you leave the reader. */
    var scrollY = 0
    private var restore: ReaderSession.Place? = null
    var bookIdx by mutableStateOf(0); private set
    var chapter by mutableStateOf(1); private set
    var versionA by mutableStateOf("web"); private set
    var versionB by mutableStateOf("kjv"); private set
    var compare by mutableStateOf(session.compare); private set
    var paneA by mutableStateOf<Pane>(Pane.Loading); private set
    var paneB by mutableStateOf<Pane>(Pane.Loading); private set
    var redOn by mutableStateOf(true); private set
    var sectionsOn by mutableStateOf(true); private set
    var selected by mutableStateOf<Int?>(null)
    /** The tapped verse is in the second translation. */
    var selectedB by mutableStateOf(false); private set
    /** A verse to scroll to once its chapter is up (a jump from Notes, search, the AI…, or the saved place). */
    var focusVerse by mutableStateOf<Int?>(null); private set
    val selectedVersion: String get() = if (selectedB) versionB else versionA
    private val selectedPane: Pane get() = if (selectedB) paneB else paneA
    fun select(verse: Int, inB: Boolean) { selectedB = inB; selected = verse }
    fun verseText(verse: Int): String? = (selectedPane as? Pane.Ready)?.chapter?.verses?.firstOrNull { it.number == verse }?.text
    fun focused() { focusVerse = null }
    /** Verses a jump landed on, flashed for a moment (the web's fx-flash). */
    var flash by mutableStateOf<Set<Int>>(emptySet())
    private val log = ReadingLog(kv, clock)
    val dayLog: DayLog = session.dayLog ?: DayLog(kv, clock).also { session.dayLog = it }
    var done by mutableStateOf(DoneState()); private set
    /** The line shown after marking a chapter read. */
    var notice by mutableStateOf<String?>(null)
    private val marking = Mutex()

    suspend fun refreshDone() { done = log.state(bookIdx, chapter) }

    fun toggleRead() {
        val b = bookIdx; val c = chapter
        scope.launch {
            marking.withLock { notice = log.toggle(b, c) }
            refreshDone()
        }
    }

    /** Land on a verse someone asked for: scroll to it and flash it. */
    private fun jumpTo(verse: Int?, more: List<Int> = emptyList()) {
        restore = null
        focusVerse = verse
        flash = if (verse == null) emptySet() else (more + verse).toSet()
    }

    /** About to hand this verse to the web's sheet: remember our versions, whatever the page does with its own. */
    fun holdVersions() { session.heldVersions = versionA to versionB }

    /** Opened with a place in the route's arguments (`book` or `bookIdx`, `chapter`, `verse`); acted on once. */
    fun open(args: Map<String, String>) {
        if (!started || args.isEmpty() || session.handledArgs === args) return
        session.handledArgs = args
        val b = (args["book"] ?: args["bookIdx"])?.toIntOrNull()?.takeIf { it in Books.all.indices } ?: return
        val ch = (args["chapter"]?.toIntOrNull() ?: 1).coerceIn(1, Books[b].chapters)
        val v = args["verse"]?.toIntOrNull()?.takeIf { it > 0 }
        jumpTo(v, args["verses"]?.split(",")?.mapNotNull { it.trim().toIntOrNull() }.orEmpty())
        if (b != bookIdx || ch != chapter) { bookIdx = b; chapter = ch; selected = null; load(save = true) }
    }
    var searchResults by mutableStateOf<List<SearchHit>?>(null); private set
    var searching by mutableStateOf(false); private set
    private var loadJob: Job? = null
    private var started = false

    val catalog get() = bible.catalog
    fun observe(key: String) = kv.observe(key)

    fun start(args: Map<String, String> = emptyMap()) = scope.launch {
        position.versionA()?.takeIf { catalog[it] != null }?.let { versionA = it }
        position.versionB()?.takeIf { catalog[it] != null }?.let { versionB = it }
        val saved = position.get()
        // A verse saved since the reader last looked (Today, the map, a group message…) is a jump, not the place we left.
        val jump = saved?.verse != null && session.seenAt != null && saved.at != session.seenAt
        session.seenAt = saved?.at
        saved?.let { p ->
            bookIdx = p.bookIdx
            chapter = p.chapter.coerceIn(1, Books[p.bookIdx].chapters)
            p.version?.takeIf { catalog[it] != null }?.let { versionA = it }
        }
        session.heldVersions?.let { (a, b) ->
            session.heldVersions = null
            versionA = a; versionB = b
            position.setVersions(a, b)
        }
        redOn = flag(WebKeys.STUDY_PREFS, "red", true)
        sectionsOn = flag(WebKeys.SECTIONS_PREFS, "head", true)
        started = true
        scrollY = session.place?.takeIf { it.bookIdx == bookIdx && it.chapter == chapter }?.y ?: 0
        // Back on the reader after another screen: return to the place in the chapter.
        restore = session.place?.takeIf { it.bookIdx == bookIdx && it.chapter == chapter }
        val verse = saved?.takeIf { it.bookIdx == bookIdx && it.chapter == chapter }?.verse
        if (jump) jumpTo(verse)
        else if (restore == null && focusVerse == null) focusVerse = verse?.takeIf { it > 1 }
        if (focusVerse != null) restore = null
        load()
        open(args)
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
        // While the web's verse sheet is up, its page may save a different version; ours stay.
        val v = p.version?.takeIf { catalog[it] != null && session.heldVersions == null } ?: versionA
        val ch = p.chapter.coerceIn(1, Books[p.bookIdx].chapters)
        val fresh = p.at != session.seenAt
        session.seenAt = p.at
        if (p.bookIdx == bookIdx && ch == chapter && v == versionA) {
            if (fresh && p.verse != null) jumpTo(p.verse)
            return
        }
        bookIdx = p.bookIdx; chapter = ch; versionA = v; selected = null
        jumpTo(p.verse)
        load()
    }

    fun go(book: Int, ch: Int, verse: Int? = null) {
        jumpTo(verse)
        session.heldVersions = null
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
        session.heldVersions = null
        if (paneB) versionB = id else versionA = id
        scope.launch { position.setVersions(versionA, versionB) }
        load(save = !paneB)
    }

    fun toggleCompare() { compare = !compare; session.compare = compare; if (compare) load() }

    /** The scroll offset to return to in this chapter, once. */
    fun takeRestore(): Int? = restore?.takeIf { it.bookIdx == bookIdx && it.chapter == chapter }?.y?.also { restore = null }

    /** Leaving the screen: remember the place. */
    fun keepPlace() { if (started) session.place = ReaderSession.Place(bookIdx, chapter, scrollY) }

    fun toggleBookmark() = scope.launch { bookmarks.toggle(bookIdx, chapter, clock()) }

    fun highlight(verse: Int, color: String?) = scope.launch {
        val text = verseText(verse).orEmpty()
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
            if (save) {
                val now = clock()
                session.seenAt = now
                position.save(b, c, va, null, now)
            }
            paneA = fetch(va, b, c)
            if (cmp) paneB = fetch(vb, b, c)
        }
    }

    private suspend fun fetch(v: String, b: Int, c: Int): Pane = try {
        val text = bible.chapter(v, b, c)
        Pane.Ready(text, if (Manuscripts.isManuscript(v)) bible.originalWords(v, b, c) else emptyMap())
    } catch (e: CancellationException) {
        throw e // a newer load replaced this one; it must not write a failure over the new chapter
    } catch (e: NotInTranslationException) {
        Pane.Failed("${catalog.shortName(v)} doesn't include ${Books[b].displayName} $c.")
    } catch (e: Exception) {
        Pane.Failed("Couldn't load ${Books[b].displayName} $c in ${catalog.shortName(v)}. Check your connection.")
    }

    suspend fun bookmarked(): Boolean = bookmarks.all().any { it.bookIdx == bookIdx && it.chapter == chapter }
    suspend fun webImported(flow: kotlinx.coroutines.flow.Flow<Long>) = flow.first { it > 0 }
}
