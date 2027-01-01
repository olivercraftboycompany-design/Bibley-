package com.bibley.feature.reader

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.bibley.core.bible.BibleRepository
import com.bibley.core.bible.ChapterHistory
import com.bibley.core.bible.CompareDiffPrefs
import com.bibley.core.bible.HighlightLegend
import com.bibley.core.bible.Manuscripts
import com.bibley.core.bible.OriginalWord
import com.bibley.core.bible.PrintDocument
import com.bibley.core.bible.PrintSide
import com.bibley.core.bible.VerseNote
import com.bibley.core.bible.WordDiff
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
    val legend = HighlightLegend(kv, clock)
    private val diffPrefs = CompareDiffPrefs(kv)
    val diffOn = diffPrefs.observe()
    private var historyTick by mutableStateOf(0)
    /** Where the chapter is scrolled to (the screen keeps it current), remembered when you leave it. */
    var scrollY = 0
    private var restore: ChapterHistory.Entry? = null
    val backEntry: ChapterHistory.Entry? get() { historyTick; return session.history.back }
    val forwardEntry: ChapterHistory.Entry? get() { historyTick; return session.history.forward }
    var fullscreen: Boolean
        get() = session.fullscreen
        set(on) { session.fullscreen = on }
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

    /** About to hand this verse to the web's sheet: remember our versions, whatever the page does with its own. */
    fun holdVersions() { session.heldVersions = versionA to versionB }

    /** Opened with a place in the route's arguments (`book` or `bookIdx`, `chapter`, `verse`); acted on once. */
    fun open(args: Map<String, String>) {
        if (!started || args.isEmpty() || session.handledArgs === args) return
        session.handledArgs = args
        val b = (args["book"] ?: args["bookIdx"])?.toIntOrNull()?.takeIf { it in Books.all.indices } ?: return
        val ch = (args["chapter"]?.toIntOrNull() ?: 1).coerceIn(1, Books[b].chapters)
        val v = args["verse"]?.toIntOrNull()?.takeIf { it > 0 }
        restore = null
        focusVerse = v
        if (b != bookIdx || ch != chapter) { bookIdx = b; chapter = ch; selected = null; load(save = true) }
    }
    var searchResults by mutableStateOf<List<SearchHit>?>(null); private set
    var searching by mutableStateOf(false); private set
    private var loadJob: Job? = null
    private var started = false

    val catalog get() = bible.catalog

    fun start(args: Map<String, String> = emptyMap()) = scope.launch {
        position.versionA()?.takeIf { catalog[it] != null }?.let { versionA = it }
        position.versionB()?.takeIf { catalog[it] != null }?.let { versionB = it }
        position.get()?.let { p ->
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
        scrollY = session.history.current?.y ?: 0
        // Back on the reader after another screen: return to the place in the chapter.
        restore = session.history.current?.takeIf { it.bookIdx == bookIdx && it.chapter == chapter }?.copy()
        if (restore == null) focusVerse = position.get()?.takeIf { it.bookIdx == bookIdx && it.chapter == chapter }?.verse?.takeIf { it > 1 }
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
        if (p.bookIdx == bookIdx && ch == chapter && v == versionA) return
        bookIdx = p.bookIdx; chapter = ch; versionA = v; selected = null
        focusVerse = p.verse?.takeIf { it > 1 }
        load()
    }

    fun go(book: Int, ch: Int, verse: Int? = null) {
        focusVerse = verse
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

    fun historyBack() = step(-1)
    fun historyForward() = step(1)

    private fun step(by: Int) {
        val e = session.history.go(by, scrollY) ?: return
        restore = e.copy()
        focusVerse = null
        bookIdx = e.bookIdx; chapter = e.chapter; selected = null
        historyTick++
        load(save = true)
    }

    /** The scroll offset to return to in this chapter, once. */
    fun takeRestore(): Int? = restore?.takeIf { it.bookIdx == bookIdx && it.chapter == chapter }?.y?.also { restore = null }

    /** Leaving the screen: remember the place. */
    fun keepPlace() { if (started) session.history.current?.takeIf { it.bookIdx == bookIdx && it.chapter == chapter }?.y = scrollY }

    fun setDiff(on: Boolean) = scope.launch { diffPrefs.set(on) }

    /** The print page for what is on screen (both translations in Compare), or null while nothing is loaded. */
    suspend fun printPage(date: String): Pair<String, String>? {
        val a = (paneA as? Pane.Ready)?.chapter ?: return null
        val b = if (compare) (paneB as? Pane.Ready)?.chapter else null
        fun side(ch: Chapter): PrintSide {
            val label = catalog[ch.version]?.label ?: ch.version
            return PrintSide(ch, catalog.shortName(ch.version), label, catalog.notice(ch.version), Manuscripts.isRtl(ch.version) || catalog[ch.version]?.rtl == true)
        }
        val colors = highlights.all().values.filter { it.bookIdx == a.bookIdx && it.chapter == a.chapter && it.verse != null }.associate { it.verse!! to it.color }
        val diff = if (b != null && diffPrefs.get() && comparable(a.version, b.version)) WordDiff.chapters(a.verses, b.verses) else null
        val first = side(a)
        val html = PrintDocument.html(
            first, b?.let(::side), if (sectionsOn) extras.sections(a.bookIdx, a.chapter, a.version) else emptyList(), colors,
            VerseNote.forChapter(kv.get(VerseNote.KEY), a.bookIdx, a.chapter), diff, date,
        )
        return PrintDocument.title(first) to html
    }

    /** Word differences only mean something between two translations in the same language. */
    fun comparable(a: String, b: String): Boolean = language(a) == language(b)
    private fun language(v: String) = Manuscripts.language(v) ?: catalog[v]?.lang.orEmpty().substringBefore('-')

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
        session.history.note(b, c, scrollY)
        historyTick++
        loadJob = scope.launch {
            if (save) position.save(b, c, va, null, clock())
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
