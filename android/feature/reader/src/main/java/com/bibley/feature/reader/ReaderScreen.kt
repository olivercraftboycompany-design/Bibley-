package com.bibley.feature.reader

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.runtime.CompositionLocalProvider
import com.bibley.core.bible.ChapterHistory
import com.bibley.core.bible.HighlightLegend
import com.bibley.core.bible.Manuscripts
import com.bibley.core.bible.OriginalWord
import com.bibley.core.bible.VerseDiff
import com.bibley.core.bible.WordDiff
import com.bibley.core.data.BibleyData
import com.bibley.core.model.Books
import com.bibley.core.model.Chapter
import com.bibley.core.model.store.verseKey
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Playback
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.text.DateFormat
import java.util.Date

@Composable
fun ReaderRoute(nav: Navigator, args: Map<String, String> = emptyMap()) {
    val ctx = LocalContext.current
    val data = remember { BibleyData.get(ctx) }
    val scope = rememberCoroutineScope()
    val rc = remember {
        ReaderController(scope, data.bible, data.extras, data.kv, data.highlights, data.bookmarks, data.position, session = ReaderSession.shared)
    }
    val imported by data.settings.webImportedAt.collectAsState(initial = -1L)
    // Wait for the one-time import of the web reader's saved place, so existing users open where they left off.
    LaunchedEffect(imported > 0L) { rc.start(args) }
    LaunchedEffect(args) { rc.open(args) }
    LaunchedEffect(rc) { data.position.observe().distinctUntilChanged().collect { rc.follow(it) } }
    ReaderScreen(rc, nav)
}

private enum class Sheet { NONE, VERSIONS, VERSIONS_B, BOOKS, SEARCH, VERSE, LEGEND }

@Composable
fun ReaderScreen(rc: ReaderController, nav: Navigator) {
    val c = Bibley.colors
    val hl by rc.highlights.observe().collectAsState(initial = emptyMap())
    val bms by rc.bookmarks.observe().collectAsState(initial = emptyList())
    var sheet by remember { mutableStateOf(Sheet.NONE) }
    val marked = bms.any { it.bookIdx == rc.bookIdx && it.chapter == rc.chapter }
    val names by rc.legend.observe().collectAsState(initial = HighlightLegend.SUGGESTED)
    val diffOn by rc.diffOn.collectAsState(initial = true)
    val platform = readerPlatform()
    val scope = rememberCoroutineScope()
    var printFailed by remember { mutableStateOf(false) }

    // Fullscreen hides the system bars while the reader is up; leaving the reader brings them back.
    DisposableEffect(rc.fullscreen) {
        if (rc.fullscreen) platform.setFullscreen(true)
        onDispose { platform.setFullscreen(false) }
    }
    // The phone's Back leaves fullscreen, then steps back through the chapters opened this session.
    BackHandler(enabled = sheet == Sheet.NONE && (rc.fullscreen || rc.backEntry != null)) {
        if (rc.fullscreen) rc.fullscreen = false else rc.historyBack()
    }

    val readyA = rc.paneA as? Pane.Ready
    val readyB = rc.paneB as? Pane.Ready
    val sameLanguage = rc.comparable(rc.versionA, rc.versionB)
    val diff = remember(readyA, readyB, rc.compare, diffOn, sameLanguage) {
        if (rc.compare && diffOn && sameLanguage && readyA != null && readyB != null) WordDiff.chapters(readyA.chapter.verses, readyB.chapter.verses) else null
    }
    val chip = when {
        !diffOn -> "Differences"
        rc.paneA is Pane.Failed || rc.paneB is Pane.Failed || !sameLanguage -> "\u2014"
        diff == null -> "\u2026"
        else -> "${diff.label} different"
    }
    val openWord: (String, OriginalWord) -> Unit = { version, w ->
        nav.open(Routes.REF_WORD, mapOf("id" to Manuscripts.strongId(version, w.strong)))
    }
    val print: () -> Unit = {
        scope.launch {
            val page = rc.printPage(DateFormat.getDateInstance(DateFormat.LONG).format(Date()))
            if (page == null || !platform.print(page.first, page.second)) printFailed = true
        }
    }

    Column(Modifier.fillMaxSize().background(c.background)) {
        ReaderHeader(
            title = "${Books[rc.bookIdx].displayName} ${rc.chapter}",
            version = rc.catalog.shortName(rc.versionA),
            compare = rc.compare, marked = marked,
            back = rc.backEntry, forward = rc.forwardEntry, onBack = rc::historyBack, onForward = rc::historyForward,
            menu = listOf(
                (if (rc.compare) "Print both translations" else "Print chapter") to print,
                (if (rc.fullscreen) "Exit fullscreen" else "Fullscreen") to { rc.fullscreen = !rc.fullscreen },
                "Highlight colours" to { sheet = Sheet.LEGEND },
            ),
            onBooks = { sheet = Sheet.BOOKS }, onVersion = { sheet = Sheet.VERSIONS },
            onCompare = rc::toggleCompare, onBookmark = { rc.toggleBookmark() }, onSearch = { sheet = Sheet.SEARCH },
        )
        Box(Modifier.weight(1f)) {
            val scroll = rememberScrollState()
            var top by remember { mutableStateOf(0f) }
            var focusAt by remember { mutableStateOf<Float?>(null) }
            val gap = with(LocalDensity.current) { 12.dp.toPx() }
            LaunchedEffect(focusAt) {
                val y = focusAt ?: return@LaunchedEffect
                scroll.scrollTo((scroll.value + y - top - gap).toInt().coerceAtLeast(0))
                rc.focused()
                focusAt = null
            }
            LaunchedEffect(rc.bookIdx, rc.chapter, rc.versionA) {
                scroll.scrollTo(0)
                snapshotFlow { rc.paneA }.first { p -> p is Pane.Ready && p.chapter.bookIdx == rc.bookIdx && p.chapter.chapter == rc.chapter }
                val y = rc.takeRestore() ?: 0
                if (y > 0) {
                    withTimeoutOrNull(1500) { snapshotFlow { scroll.maxValue }.first { it != Int.MAX_VALUE && it >= y } }
                    scroll.scrollTo(y)
                }
            }
            // drop(1): a fresh screen starts at 0, which must not overwrite the place remembered in history.
            LaunchedEffect(scroll) { snapshotFlow { scroll.value }.drop(1).collect { rc.scrollY = it } }
            DisposableEffect(scroll) { onDispose { rc.keepPlace() } }
            Column(Modifier.fillMaxSize().onGloballyPositioned { top = it.positionInRoot().y }.verticalScroll(scroll).padding(horizontal = 20.dp)) {
                if (rc.compare) {
                    // Above both panes, so the two chapters stay level with each other.
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) { DiffChip(chip, diffOn) { rc.setDiff(!diffOn) } }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        PaneView(rc, rc.paneA, rc.versionA, hl, Modifier.weight(1f), compact = true, diff = diff?.a, onWord = openWord, focus = rc.focusVerse, onFocus = { focusAt = it }) { sheet = Sheet.VERSIONS }
                        PaneView(rc, rc.paneB, rc.versionB, hl, Modifier.weight(1f), compact = true, diff = diff?.b, onWord = openWord, isB = true) { sheet = Sheet.VERSIONS_B }
                    }
                } else {
                    PaneView(rc, rc.paneA, rc.versionA, hl, Modifier.fillMaxWidth(), compact = false, onWord = openWord, focus = rc.focusVerse, onFocus = { focusAt = it }) { sheet = Sheet.VERSIONS }
                }
                ChapterNav(onPrev = rc::prev, onNext = rc::next)
                Spacer(Modifier.height(24.dp))
            }
        }
        Playback.Bar(nav)
    }

    // Verse tapped: open the action sheet.
    LaunchedEffect(rc.selected) { if (rc.selected != null && sheet == Sheet.NONE) sheet = Sheet.VERSE }

    when (sheet) {
        Sheet.VERSIONS, Sheet.VERSIONS_B -> VersionPicker(
            catalog = rc.catalog, current = if (sheet == Sheet.VERSIONS) rc.versionA else rc.versionB,
            onPick = { rc.setVersion(it, paneB = sheet == Sheet.VERSIONS_B); sheet = Sheet.NONE }, onDismiss = { sheet = Sheet.NONE })
        Sheet.BOOKS -> BookPicker(rc.bookIdx, onPick = { b, ch -> rc.go(b, ch); sheet = Sheet.NONE }, onDismiss = { sheet = Sheet.NONE })
        Sheet.SEARCH -> SearchSheet(rc, onOpen = { b, ch, v -> rc.go(b, ch, v); rc.selected = null; sheet = Sheet.NONE }, onDismiss = { rc.clearSearch(); sheet = Sheet.NONE })
        Sheet.VERSE -> {
            val v = rc.selected
            if (v != null) VerseActions(
                ref = "${Books[rc.bookIdx].displayName} ${rc.chapter}:$v",
                color = hl[verseKey(rc.bookIdx, rc.chapter, v)]?.color,
                onColor = { rc.highlight(v, it) },
                onMore = {
                    // Everything else a verse offers (notes, share, study, AI…) is still the web's verse sheet.
                    val version = rc.selectedVersion
                    sheet = Sheet.NONE; rc.selected = null
                    rc.holdVersions()
                    nav.openWeb(webVerseScript(rc.bookIdx, rc.chapter, v, version))
                },
                onDismiss = { sheet = Sheet.NONE; rc.selected = null },
                actions = verseActions(rc, v, nav) { sheet = Sheet.NONE; rc.selected = null },
                names = names,
                onLegend = { sheet = Sheet.LEGEND; rc.selected = null },
            )
        }
        Sheet.LEGEND -> LegendSheet(
            names = names, counts = HighlightLegend.counts(hl.values.map { it.color }),
            onRename = { color, name -> scope.launch { rc.legend.rename(color, name) } },
            onSuggested = { scope.launch { rc.legend.useSuggested() } },
            onShow = { sheet = Sheet.NONE; nav.open(Routes.MY_BIBLE, mapOf("filter" to "hl", "color" to it)) },
            onDismiss = { sheet = Sheet.NONE },
        )
        Sheet.NONE -> Unit
    }

    if (printFailed) BibleyDialog(title = "Print chapter", message = "Bibley couldn't open printing. Open a chapter first, and check this phone can print.",
        confirmLabel = "OK", dismissLabel = null, onConfirm = { printFailed = false }, onDismiss = { printFailed = false })
}

/** The chip over the second translation: how different the chapter is; tap to show or hide the marks. */
@Composable
private fun DiffChip(label: String, on: Boolean, onClick: () -> Unit) {
    val c = Bibley.colors
    Box(Modifier.padding(top = 10.dp).clip(RoundedCornerShape(50)).background(c.surface).border(1.dp, if (on) c.gold else c.border, RoundedCornerShape(50))
        .clickable(onClickLabel = if (on) "Hide the differences" else "Highlight the words that differ", onClick = onClick)
        .padding(horizontal = 12.dp, vertical = 5.dp).testTag("diffChip")) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = if (on) c.ink else c.inkSoft)
    }
}

/**
 * The verse sheet's native actions: a study note on this verse (feature:notebook's Verse Breakdown, as the web's
 * newFromVerse), the original Hebrew / Greek words (feature:reference), and the places this chapter names on the map.
 * Opened by route name only (core Routes), so the reader depends on no other feature.
 */
internal fun verseActions(rc: ReaderController, v: Int, nav: Navigator, close: () -> Unit): List<Pair<String, () -> Unit>> {
    val ref = "${Books[rc.bookIdx].displayName} ${rc.chapter}:$v"
    val text = rc.verseText(v)
    val version = rc.selectedVersion
    return listOf(
        "Study note" to {
            close()
            nav.open(Routes.NOTEBOOK, buildMap { put("tpl", "verse"); put("verseRef", ref); if (!text.isNullOrEmpty()) put("verseText", text) })
        },
        "Original words" to {
            close()
            nav.open(Routes.REF_WORDS, mapOf("b" to "${rc.bookIdx}", "c" to "${rc.chapter}", "v" to "$v", "version" to version))
        },
        "Places" to { close(); nav.open(Routes.REF_MAPS, mapOf("mode" to "chapter")) },
    )
}

/** Opens the web reader on this verse and taps it there, which shows the web's verse sheet. */
fun webVerseScript(bookIdx: Int, chapter: Int, verse: Int, version: String): String =
    "(function(){var C=window.BibleyCore;" +
        // The page keeps its own version and would save it back over ours: switch it to the tapped one first.
        "var s=document.getElementById('versionSelect');if(s&&s.value!=='${version.filter { it.isLetterOrDigit() || it == '_' || it == '-' }}')" +
        "{s.value='${version.filter { it.isLetterOrDigit() || it == '_' || it == '-' }}';s.dispatchEvent(new Event('change'))}" +
        "if(C&&C.goTo){try{C.goTo($bookIdx,$chapter,$verse)}catch(e){}}" +
        "setTimeout(function(){var s=document.querySelector('.pane[data-pane=\"a\"] .verses-text span[data-verse=\"$verse\"]');if(s)s.click()},700)})()"

@Composable
private fun PaneView(rc: ReaderController, pane: Pane, version: String, hl: Map<String, com.bibley.core.model.store.Highlight>,
                     modifier: Modifier, compact: Boolean, diff: Map<Int, VerseDiff>? = null,
                     onWord: (String, OriginalWord) -> Unit = { _, _ -> }, isB: Boolean = false,
                     focus: Int? = null, onFocus: (Float) -> Unit = {}, onVersion: () -> Unit) {
    val c = Bibley.colors
    Column(modifier) {
        when (pane) {
            Pane.Loading -> Text("Loading\u2026", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, modifier = Modifier.padding(vertical = 40.dp))
            is Pane.Failed -> Text(pane.message, style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, modifier = Modifier.padding(vertical = 40.dp))
            is Pane.Ready -> {
                val ch = pane.chapter
                ChapterHeading(rc, ch, compact, onVersion)
                val entry = rc.catalog[version]
                val decor = ChapterDecor(
                    highlights = hl.values.filter { it.bookIdx == ch.bookIdx && it.chapter == ch.chapter && it.verse != null }.associate { it.verse!! to it.color }
                        .ifEmpty { ch.verses.mapNotNull { v -> hl[verseKey(ch.bookIdx, ch.chapter, v.number)]?.let { v.number to it.color } }.toMap() },
                    sections = if (rc.sectionsOn) rc.extras.sections(ch.bookIdx, ch.chapter, version) else emptyList(),
                    red = { v -> rc.extras.redLetter(ch.bookIdx, ch.chapter, v) },
                    redOn = rc.redOn && !Manuscripts.isManuscript(version),
                    isKjv = version == "kjv" && !rc.compare,
                    selected = rc.selected.takeIf { rc.selectedB == isB },
                    reading = Playback.verseIn(ch.version, ch.bookIdx, ch.chapter),
                    diff = diff?.mapValues { it.value.ranges }.orEmpty(),
                    words = pane.words,
                    t4t = version == "t4t",
                )
                if (pane.words.isNotEmpty()) Text("Tap a word for its full dictionary entry.", style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(bottom = 6.dp))
                val dir = if (entry?.rtl == true || Manuscripts.isRtl(ch.version)) LayoutDirection.Rtl else LayoutDirection.Ltr
                CompositionLocalProvider(LocalLayoutDirection provides dir) {
                    ChapterText(ch, decor, onVerse = { rc.select(it, isB) }, onWord = { onWord(ch.version, it) },
                        focus = focus.takeIf { ch.bookIdx == rc.bookIdx && ch.chapter == rc.chapter }, onFocus = onFocus)
                }
                rc.catalog.notice(ch.version)?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 18.dp))
                }
            }
        }
    }
}

@Composable
private fun ChapterHeading(rc: ReaderController, ch: Chapter, compact: Boolean, onVersion: () -> Unit) {
    val c = Bibley.colors
    val book = Books[ch.bookIdx]
    Column(Modifier.padding(top = 18.dp, bottom = 10.dp)) {
        Text("${rc.catalog.shortName(ch.version)} \u00b7 ${sourceLabel(rc, ch.version)}".uppercase(), style = MaterialTheme.typography.labelMedium,
            color = c.gold, modifier = Modifier.clickable(onClick = onVersion))
        Row(verticalAlignment = Alignment.Bottom) {
            Text(ch.nativeBookName?.takeIf { rc.catalog[ch.version]?.lang != "en" } ?: book.name,
                style = if (compact) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.headlineMedium)
            Text(" ${ch.chapter}", style = (if (compact) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.headlineMedium).copy(color = c.gold))
            if (!compact) Playback.ListenButton(ch.version, ch.bookIdx, ch.chapter, Modifier.weight(1f))
        }
        // Each translation in Compare has its own read-aloud, as on the web.
        if (compact) Playback.ListenButton(ch.version, ch.bookIdx, ch.chapter, Modifier.fillMaxWidth())
    }
}

private fun sourceLabel(rc: ReaderController, v: String): String = if (Manuscripts.isManuscript(v)) "original" else when (rc.catalog[v]?.source) {
    com.bibley.core.model.TextSource.BUNDLED -> "offline"
    com.bibley.core.model.TextSource.REMOTE_FILE -> "downloads once"
    com.bibley.core.model.TextSource.BOLLS -> "live"
    else -> "live"
}

@Composable
private fun ReaderHeader(
    title: String, version: String, compare: Boolean, marked: Boolean,
    onBooks: () -> Unit, onVersion: () -> Unit, onCompare: () -> Unit, onBookmark: () -> Unit, onSearch: () -> Unit,
    back: ChapterHistory.Entry?, forward: ChapterHistory.Entry?, onBack: () -> Unit, onForward: () -> Unit,
    menu: List<Pair<String, () -> Unit>>,
) {
    val c = Bibley.colors
    Column {
        Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            HeaderIcon(BibleyIcons.Book, "Books", false, onBooks)
            // As on the web: nothing until there is history; forward only once you've gone back.
            if (back != null || forward != null) HeaderIcon(BibleyIcons.Back, back?.let { "Back to ${refLabel(it)}" } ?: "Back (no earlier chapter)", false, onBack, enabled = back != null)
            if (forward != null) HeaderIcon(BibleyIcons.Chevron, "Forward to ${refLabel(forward)}", false, onForward)
            Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f).clickable(onClick = onBooks).padding(horizontal = 6.dp))
            Box(Modifier.clip(RoundedCornerShape(50)).background(c.surface).clickable(onClick = onVersion).padding(horizontal = 12.dp, vertical = 6.dp)) {
                Text(version, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = c.ink)
            }
            HeaderIcon(BibleyIcons.Compare, "Compare translations", compare, onCompare)
            HeaderIcon(BibleyIcons.Bookmark, if (marked) "Remove chapter bookmark" else "Bookmark this chapter", marked, onBookmark)
            HeaderIcon(BibleyIcons.Search, "Search verses", false, onSearch)
            Box {
                var open by remember { mutableStateOf(false) }
                HeaderIcon(BibleyIcons.More, "More reading options", open, { open = true })
                DropdownMenu(expanded = open, onDismissRequest = { open = false }, modifier = Modifier.background(c.surface)) {
                    menu.forEach { (label, go) ->
                        DropdownMenuItem(text = { Text(label, style = MaterialTheme.typography.bodyMedium) }, onClick = { open = false; go() })
                    }
                }
            }
        }
        HorizontalDivider(color = c.border)
    }
}

@Composable
private fun HeaderIcon(icon: ImageVector, label: String, on: Boolean, onClick: () -> Unit, enabled: Boolean = true) {
    val c = Bibley.colors
    Box(Modifier.size(36.dp).clip(CircleShape).clickable(enabled = enabled, onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = label, tint = if (on) c.gold else c.inkSoft.copy(alpha = if (enabled) 1f else 0.35f), modifier = Modifier.size(20.dp))
    }
}

private fun refLabel(e: ChapterHistory.Entry) = "${Books[e.bookIdx].name} ${e.chapter}"

@Composable
private fun ChapterNav(onPrev: () -> Unit, onNext: () -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(top = 28.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        listOf("\u2039 Previous" to onPrev, "Next \u203a" to onNext).forEach { (t, f) ->
            Box(Modifier.widthIn(min = 120.dp).clip(RoundedCornerShape(50)).background(c.surface).clickable(onClick = f).padding(horizontal = 18.dp, vertical = 10.dp),
                contentAlignment = Alignment.Center) { Text(t, style = MaterialTheme.typography.bodyMedium) }
        }
    }
}
