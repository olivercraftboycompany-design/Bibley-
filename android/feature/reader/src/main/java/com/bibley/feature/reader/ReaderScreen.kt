package com.bibley.feature.reader

import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import android.content.Intent
import android.content.Context
import android.content.ClipboardManager
import android.content.ClipData
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.layout.width
import androidx.compose.material3.HorizontalDivider
import androidx.activity.compose.BackHandler
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenu
import com.bibley.core.ui.DockArrows
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import com.bibley.core.ui.pillOutline
import androidx.compose.foundation.background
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
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.runtime.CompositionLocalProvider
import com.bibley.core.bible.Manuscripts
import com.bibley.core.bible.OriginalWord
import com.bibley.core.data.BibleyData
import com.bibley.core.model.Books
import com.bibley.core.model.Chapter
import com.bibley.core.model.store.verseKey
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.WebKeys
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIconButton
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Playback
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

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
    // Fellowship's "Currently on": the verse last tapped in this chapter, else the saved one, else 1.
    var tapped by remember { mutableStateOf<Triple<Int, Int, Int>?>(null) }
    LaunchedEffect(rc.selected) { rc.selected?.let { tapped = Triple(rc.bookIdx, rc.chapter, it) } }
    val saved by data.position.observe().collectAsState(initial = null)
    val here = tapped?.takeIf { it.first == rc.bookIdx && it.second == rc.chapter }?.third
    val verse = here ?: saved?.takeIf { it.bookIdx == rc.bookIdx && it.chapter == rc.chapter }?.verse ?: 1
    val shown = rc.paneA is Pane.Ready
    LaunchedEffect(rc.bookIdx, rc.chapter, rc.versionA, verse, shown) {
        if (!shown) return@LaunchedEffect
        delay(if (here != null) 600L else 2500L)
        data.readingShare.report(rc.versionA, rc.bookIdx, rc.chapter, verse)
    }
    ReaderScreen(rc, nav)
}

private enum class Sheet { NONE, VERSIONS, VERSIONS_B, BOOKS, SEARCH }

@Composable
fun ReaderScreen(rc: ReaderController, nav: Navigator) {
    val c = Bibley.colors
    val hl by rc.highlights.observe().collectAsState(initial = emptyMap())
    val bms by rc.bookmarks.observe().collectAsState(initial = emptyList())
    var sheet by remember { mutableStateOf(Sheet.NONE) }
    val marked = bms.any { it.bookIdx == rc.bookIdx && it.chapter == rc.chapter }
    val openWord: (String, OriginalWord) -> Unit = { version, w ->
        nav.open(Routes.REF_WORD, mapOf("id" to Manuscripts.strongId(version, w.strong)))
    }

    DisposableEffect(rc) {
        DockArrows.chapter = Pair({ rc.prev() }, { rc.next() })
        onDispose { DockArrows.chapter = null }
    }

    Column(Modifier.fillMaxSize().background(c.background)) {
        ReaderHeader(
            title = "${Books[rc.bookIdx].displayName} ${rc.chapter}",
            version = rc.catalog.shortName(rc.versionA),
            compare = rc.compare, marked = marked,
            onBooks = { sheet = Sheet.BOOKS }, onVersion = { sheet = Sheet.VERSIONS },
            onCompare = rc::toggleCompare, onBookmark = { rc.toggleBookmark() }, onSearch = { sheet = Sheet.SEARCH },
            onOpen = { nav.open(it) },
            onWeb = { rc.holdVersions(); nav.openWeb(webMenuScript(it)) },
            onPlaces = { nav.open(Routes.REF_MAPS, mapOf("mode" to "chapter")) },
        )
        Box(Modifier.weight(1f)) {
            val scroll = rememberScrollState()
            var top by remember { mutableStateOf(0f) }
            var focusAt by remember { mutableStateOf<Float?>(null) }
            val density = LocalDensity.current
            var height by remember { mutableStateOf(0) }
            var readingAt by remember { mutableStateOf<Float?>(null) }
            var panelHeight by remember { mutableStateOf(0) }
            var tappedAt by remember { mutableStateOf<Float?>(null) }
            // A verse tapped low on the page moves up so the panel does not cover it.
            LaunchedEffect(tappedAt, panelHeight, rc.selected) {
                val y = tappedAt ?: return@LaunchedEffect
                if (rc.selected == null || panelHeight == 0) return@LaunchedEffect
                val over = y - (top + height - panelHeight) + with(density) { 12.dp.toPx() }
                if (over > 0) scroll.animateScrollTo((scroll.value + over).toInt())
                tappedAt = null
            }
            // The web's scrollToVerse: a jump lands a little below the top of the page.
            LaunchedEffect(focusAt) {
                val y = focusAt ?: return@LaunchedEffect
                val room = with(density) { (height * 0.18f).coerceAtMost(140.dp.toPx()).coerceAtLeast(24.dp.toPx()) }
                scroll.animateScrollTo((scroll.value + y - top - room).toInt().coerceAtLeast(0))
                rc.focused()
                focusAt = null
            }
            // Read-aloud keeps the spoken verse in the middle (the web's scrollIntoView block: "center").
            LaunchedEffect(readingAt) {
                val y = readingAt ?: return@LaunchedEffect
                scroll.animateScrollTo((scroll.value + y - top - height / 2f).toInt().coerceAtLeast(0))
                readingAt = null
            }
            val readyA = (rc.paneA as? Pane.Ready)?.chapter?.takeIf { it.bookIdx == rc.bookIdx && it.chapter == rc.chapter && it.verses.isNotEmpty() }
            LaunchedEffect(rc.flash, readyA != null) {
                if (rc.flash.isNotEmpty() && readyA != null) { delay(2000); rc.flash = emptySet() }
            }
            LaunchedEffect(readyA?.bookIdx, readyA?.chapter) { readyA?.let { rc.dayLog.chapter(it.bookIdx, it.chapter) } }
            val saved = READING_KEYS.map { key -> remember(rc, key) { rc.observe(key) }.collectAsState(initial = null).value }
            LaunchedEffect(rc.bookIdx, rc.chapter, saved) { rc.refreshDone() }
            CountReadingTime(rc)
            LaunchedEffect(rc.bookIdx, rc.chapter, rc.versionA) {
                scroll.scrollTo(0)
                snapshotFlow { rc.paneA }.first { p -> p is Pane.Ready && p.chapter.bookIdx == rc.bookIdx && p.chapter.chapter == rc.chapter }
                val y = rc.takeRestore() ?: 0
                if (y > 0) {
                    withTimeoutOrNull(1500) { snapshotFlow { scroll.maxValue }.first { it != Int.MAX_VALUE && it >= y } }
                    scroll.scrollTo(y)
                }
            }
            // drop(1): a fresh screen starts at 0, which must not overwrite the remembered place.
            LaunchedEffect(scroll) { snapshotFlow { scroll.value }.drop(1).collect { rc.scrollY = it; rc.dayLog.poke() } }
            DisposableEffect(scroll) { onDispose { rc.keepPlace() } }
            Column(Modifier.fillMaxSize().onGloballyPositioned { top = it.positionInRoot().y; height = it.size.height }
                .pointerInput(rc) { awaitPointerEventScope { while (true) { awaitPointerEvent(PointerEventPass.Initial); rc.dayLog.poke() } } }
                .verticalScroll(scroll).padding(horizontal = 20.dp)) {
                if (rc.compare) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        PaneView(rc, rc.paneA, rc.versionA, hl, Modifier.weight(1f), compact = true, onWord = openWord, focus = rc.focusVerse, onFocus = { focusAt = it }, onReading = { readingAt = it }, onTapAt = { tappedAt = it }) { sheet = Sheet.VERSIONS }
                        PaneView(rc, rc.paneB, rc.versionB, hl, Modifier.weight(1f), compact = true, onWord = openWord, isB = true, onReading = { readingAt = it }, onTapAt = { tappedAt = it }) { sheet = Sheet.VERSIONS_B }
                    }
                } else {
                    PaneView(rc, rc.paneA, rc.versionA, hl, Modifier.fillMaxWidth(), compact = false, onWord = openWord, marked = marked, focus = rc.focusVerse, onFocus = { focusAt = it },
                        onReading = { readingAt = it }, onTapAt = { tappedAt = it }) { sheet = Sheet.VERSIONS }
                }
                if (readyA != null) MarkRead(rc.done, rc::toggleRead)
                ChapterNav(onPrev = rc::prev, onNext = rc::next)
                Spacer(Modifier.height(24.dp))
                // Room to scroll the last verses above the panel.
                if (rc.selected != null) Spacer(Modifier.height(with(density) { panelHeight.toDp() }))
            }
            rc.selected?.let { v ->
                VerseDock(rc, v, hl[verseKey(rc.bookIdx, rc.chapter, v)]?.color, nav,
                    Modifier.align(Alignment.BottomCenter).onGloballyPositioned { panelHeight = it.size.height })
            }
            rc.notice?.let { line ->
                LaunchedEffect(line) { delay(2600); rc.notice = null }
                Text(line, style = MaterialTheme.typography.bodyMedium, color = c.background, textAlign = TextAlign.Center,
                    modifier = Modifier.align(Alignment.BottomCenter).padding(horizontal = 24.dp, vertical = 16.dp)
                        .clip(CircleShape).background(c.ink).padding(horizontal = 18.dp, vertical = 10.dp))
            }
        }
        Playback.Bar(nav)
    }

    // Back closes the verse card before leaving the reader.
    BackHandler(enabled = rc.selected != null) { rc.selected = null }

    when (sheet) {
        Sheet.VERSIONS, Sheet.VERSIONS_B -> VersionPicker(
            catalog = rc.catalog, current = if (sheet == Sheet.VERSIONS) rc.versionA else rc.versionB,
            onPick = { rc.setVersion(it, paneB = sheet == Sheet.VERSIONS_B); sheet = Sheet.NONE }, onDismiss = { sheet = Sheet.NONE })
        Sheet.BOOKS -> BookPicker(rc.bookIdx, onPick = { b, ch -> rc.go(b, ch); sheet = Sheet.NONE }, onDismiss = { sheet = Sheet.NONE })
        Sheet.SEARCH -> SearchSheet(rc, onOpen = { b, ch, v -> rc.go(b, ch, v); rc.selected = null; sheet = Sheet.NONE }, onDismiss = { rc.clearSearch(); sheet = Sheet.NONE },
            onOpenRow = { rc.clearSearch(); sheet = Sheet.NONE; it.open(nav) })
        Sheet.NONE -> Unit
    }
}

/** Opens the web's header menu and presses the item with this key, as the native More page does. */
internal fun webMenuScript(key: String) = "(function(){var b=document.getElementById('bnMoreBtn');if(!b)return false;" +
    "if(!document.querySelector('.bn-menu'))b.click();setTimeout(function(){var i=document.querySelector('.bn-menu [data-k=\"$key\"]');" +
    "if(i)i.click();else if(window.BibleyNav&&BibleyNav.closeMenu)BibleyNav.closeMenu()},90);return true})()"

/** The tapped verse's panel: the website's buttons in the website's order, then the two the app adds. */
@Composable
private fun VerseDock(rc: ReaderController, v: Int, color: String?, nav: Navigator, modifier: Modifier) {
    val ctx = LocalContext.current
    val saved by remember(rc) { rc.observe(WebKeys.VERSE_BOOKMARKS) }.collectAsState(initial = null)
    val labels by remember(rc) { rc.observe("bibley_hl_labels_v1") }.collectAsState(initial = null)
    VersePanel(
        ref = "${Books[rc.bookIdx].displayName} ${rc.chapter}:$v",
        version = rc.catalog.shortName(rc.selectedVersion),
        color = color,
        names = colorNames(labels),
        onColor = { rc.highlight(v, it) },
        tiles = verseTiles(rc, v, nav, ctx, bookmarked = isBookmarked(saved, verseKey(rc.bookIdx, rc.chapter, v))),
        onDismiss = { rc.selected = null },
        modifier = modifier,
    )
}

internal fun colorNames(raw: String?): Map<String, String> {
    val o = raw?.let { runCatching { BibleyJson.parseToJsonElement(it) as? JsonObject }.getOrNull() }
    return DefaultColorNames.mapValues { (color, name) -> (o?.get(color) as? JsonPrimitive)?.takeIf { it.isString }?.content?.trim()?.ifEmpty { null } ?: name }
}

private fun isBookmarked(raw: String?, key: String): Boolean =
    raw?.let { runCatching { BibleyJson.parseToJsonElement(it) as? JsonObject }.getOrNull() }?.containsKey(key) == true

/**
 * Native where Bibley has the screen (verse bookmark, copy, share, image, notebook, cross-refs, Fathers, commentary,
 * original words, places); the rest press the same button on the web's panel. Opened by route name only, so the reader
 * depends on no other feature.
 */
internal fun verseTiles(rc: ReaderController, v: Int, nav: Navigator, ctx: Context, bookmarked: Boolean): List<VerseTile> {
    val b = rc.bookIdx
    val ch = rc.chapter
    val ref = "${Books[b].displayName} $ch:$v"
    val text = rc.verseText(v).orEmpty()
    val version = rc.selectedVersion
    val quote = "\"$text\" \u2014 ${Books[b].name} $ch:$v (${rc.catalog.shortName(version)})"
    fun close() { rc.selected = null }
    fun web(action: String) {
        close()
        rc.holdVersions()
        nav.openWeb(webVerseScript(b, ch, v, version, action))
    }
    fun study(tool: String) {
        close()
        nav.open(Routes.AI_STUDY, mapOf("tool" to tool, "b" to "$b", "c" to "$ch", "v" to "$v", "version" to version))
    }
    return listOf(
        VerseTile(if (bookmarked) "Saved" else "Bookmark", VerseIcons.bookmark, on = bookmarked) { rc.toggleVerseBookmark(v) },
        VerseTile("Copy", VerseIcons.copy) {
            ctx.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Bibley", quote))
            rc.notice = "Copied"
        },
        VerseTile("Share", VerseIcons.share) {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, quote).putExtra(Intent.EXTRA_TITLE, ref)
            ctx.startActivity(Intent.createChooser(send, ref).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        },
        VerseTile("Image", VerseIcons.image) { close(); nav.open(Routes.IMAGE_MAKER, mapOf("text" to text, "ref" to ref, "version" to version)) },
        VerseTile("Memorize", VerseIcons.memorize) { web("mem") },
        VerseTile("Explain", VerseIcons.explain) { web("ai") },
        VerseTile("Study", VerseIcons.study) { web("study") },
        VerseTile("Notebook", VerseIcons.notebook) {
            close()
            nav.open(Routes.NOTEBOOK, buildMap { put("tpl", "verse"); put("verseRef", ref); if (text.isNotEmpty()) put("verseText", text) })
        },
        VerseTile("Friends", VerseIcons.friends) { web("bxfr") },
        VerseTile("Fellowship", VerseIcons.fellowship) { web("bffs") },
        VerseTile("Cross-refs", VerseIcons.xref) { study("xref") },
        VerseTile("Fathers", VerseIcons.fathers) { study("fathers") },
        VerseTile("Commentary", VerseIcons.commentary) { study("comm") },
        VerseTile("Original", VerseIcons.words) {
            close()
            nav.open(Routes.REF_WORDS, mapOf("b" to "$b", "c" to "$ch", "v" to "$v", "version" to version))
        },
        VerseTile("Places", VerseIcons.places) { close(); nav.open(Routes.REF_MAPS, mapOf("mode" to "chapter")) },
    )
}

/** Opens the web reader on this verse, taps it there and presses [action] (a data-a of the web's verse panel). */
fun webVerseScript(bookIdx: Int, chapter: Int, verse: Int, version: String, action: String = ""): String {
    val ver = version.filter { it.isLetterOrDigit() || it == '_' || it == '-' }
    val act = action.filter { it.isLetterOrDigit() }
    return "(function(){var C=window.BibleyCore;" +
        // The page keeps its own version and would save it back over ours: switch it to the tapped one first.
        "var s=document.getElementById('versionSelect');if(s&&s.value!=='$ver'){s.value='$ver';s.dispatchEvent(new Event('change'))}" +
        // A verse still selected there would turn the tap into a two-verse selection.
        "var x=document.querySelector('.fx-selbar.open .fx-selbar-x');if(x)x.click();" +
        "if(C&&C.goTo){try{C.goTo($bookIdx,$chapter,$verse)}catch(e){}}" +
        "setTimeout(function(){var s=document.querySelector('.pane[data-pane=\"a\"] .verses-text span[data-verse=\"$verse\"]');if(!s)return;s.click();" +
        "var n=0,t=setInterval(function(){var b=document.querySelector('.fx-selbar [data-a=\"$act\"]');if(b){clearInterval(t);b.click()}else if(++n>30)clearInterval(t)},150)},700)})()"
}

@Composable
private fun PaneView(rc: ReaderController, pane: Pane, version: String, hl: Map<String, com.bibley.core.model.store.Highlight>,
                     modifier: Modifier, compact: Boolean,
                     onWord: (String, OriginalWord) -> Unit = { _, _ -> }, isB: Boolean = false,
                     marked: Boolean = false, focus: Int? = null, onFocus: (Float) -> Unit = {}, onReading: (Float) -> Unit = {}, onTapAt: (Float) -> Unit = {}, onVersion: () -> Unit) {
    val c = Bibley.colors
    Column(modifier) {
        when (pane) {
            Pane.Loading -> Text("Loading\u2026", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, modifier = Modifier.padding(vertical = 40.dp))
            is Pane.Failed -> Text(pane.message, style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, modifier = Modifier.padding(vertical = 40.dp))
            is Pane.Ready -> {
                val ch = pane.chapter
                ChapterHeading(rc, ch, compact, marked, onVersion)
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
                    words = pane.words,
                    flash = if (isB) emptySet() else rc.flash,
                    t4t = version == "t4t",
                )
                if (pane.words.isNotEmpty()) Text("Tap a word for its full dictionary entry.", style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(bottom = 6.dp))
                val dir = if (entry?.rtl == true || Manuscripts.isRtl(ch.version)) LayoutDirection.Rtl else LayoutDirection.Ltr
                CompositionLocalProvider(LocalLayoutDirection provides dir) {
                    ChapterText(ch, decor, onVerse = { if (rc.selected == it && rc.selectedB == isB) rc.selected = null else rc.select(it, isB) }, onWord = { onWord(ch.version, it) },
                        focus = focus.takeIf { ch.bookIdx == rc.bookIdx && ch.chapter == rc.chapter }, onFocus = onFocus, onReading = onReading, onTapAt = onTapAt)
                }
                rc.catalog.notice(ch.version)?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 18.dp))
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ChapterHeading(rc: ReaderController, ch: Chapter, compact: Boolean, marked: Boolean, onVersion: () -> Unit) {
    val c = Bibley.colors
    val book = Books[ch.bookIdx]
    Column(Modifier.padding(top = 18.dp, bottom = 10.dp)) {
        Text("${rc.catalog.shortName(ch.version)} \u00b7 ${sourceLabel(rc, ch.version)}".uppercase(), style = MaterialTheme.typography.labelMedium,
            modifier = Modifier.clickable(onClick = onVersion))
        // Listen and Bookmark sit to the right of the title, where the website has them; a long title wraps them below.
        FlowRow(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.align(Alignment.CenterVertically), verticalAlignment = Alignment.Bottom) {
                Text(ch.nativeBookName?.takeIf { rc.catalog[ch.version]?.lang != "en" } ?: book.name,
                    style = if (compact) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.headlineMedium)
                Text(" ${ch.chapter}", style = (if (compact) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.headlineMedium).copy(color = if (c.isDark) c.ink else c.amberInk))
            }
            if (!compact) Row(Modifier.align(Alignment.CenterVertically), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Playback.ListenButton(ch.version, ch.bookIdx, ch.chapter, Modifier.width(108.dp))
                val label = if (marked) "Remove chapter bookmark" else "Bookmark this chapter"
                Box(Modifier.height(48.dp).clip(CircleShape).background(if (marked) c.action else c.pill).pillOutline(CircleShape)
                    .clickable(role = Role.Button) { rc.toggleBookmark() }.semantics { contentDescription = label }.padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
                    Text(if (marked) "Bookmarked" else "Bookmark", color = if (marked) c.onAction else c.ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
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
    onOpen: (String) -> Unit, onWeb: (String) -> Unit, onPlaces: () -> Unit,
) {
    val c = Bibley.colors
    var menu by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        // the spec's badge: a dark circle with a gold book
        Box(Modifier.size(38.dp).clip(CircleShape).background(if (c.isDark) c.pill else c.action).pillOutline(CircleShape).clickable(onClick = onBooks), contentAlignment = Alignment.Center) {
            Icon(BibleyIcons.Book, contentDescription = "Books", tint = c.gold, modifier = Modifier.size(20.dp))
        }
        Text(title, style = MaterialTheme.typography.titleMedium.copy(fontSize = 18.sp), maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f).clickable(onClick = onBooks).padding(horizontal = 4.dp))
        if (!compare) BibleyIconButton(BibleyIcons.Sparkle, "Study Assistant", { onOpen(Routes.AI) }, size = 38.dp)
        Row(Modifier.height(34.dp).clip(CircleShape).background(c.pill).pillOutline(CircleShape).clickable(onClick = onVersion).padding(start = 12.dp, end = 8.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Text(version, fontFamily = BibleyFonts.Sans, fontWeight = FontWeight.Medium, fontSize = 12.sp, color = c.ink)
            Icon(BibleyIcons.Chevron, contentDescription = null, tint = c.ink, modifier = Modifier.padding(start = 3.dp).size(12.dp).rotate(90f))
        }
        // One-column reading has a Bookmark pill under the title and Compare in the menu; compare keeps both here.
        if (compare) {
            BibleyIconButton(BibleyIcons.Compare, "Compare translations", onCompare, on = true, size = 38.dp)
            BibleyIconButton(BibleyIcons.Bookmark, if (marked) "Remove chapter bookmark" else "Bookmark this chapter", onBookmark, on = marked, size = 38.dp)
        }
        BibleyIconButton(BibleyIcons.Search, "Search verses", onSearch, size = 38.dp)
        Box {
            BibleyIconButton(BibleyIcons.More, "More options", { menu = true }, size = 38.dp)
            DropdownMenu(menu, onDismissRequest = { menu = false }, modifier = Modifier.width(260.dp)) {
                fun pick(f: () -> Unit) { menu = false; f() }
                @Composable fun head(t: String) = Text(t, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
                @Composable fun item(label: String, f: () -> Unit) = DropdownMenuItem(
                    text = { Text(label, fontSize = 15.sp) }, onClick = { pick(f) }, modifier = Modifier.semantics { contentDescription = label })
                head("READ")
                item("Scroll verses") { onOpen(Routes.SCROLL) }
                item("Liked verses") { onOpen(Routes.LIKED) }
                item(if (marked) "Remove chapter bookmark" else "Bookmark chapter", onBookmark)
                item("Compare translations", onCompare)
                item("Print chapter") { onWeb("print") }
                item("Fullscreen") { onOpen(Routes.FULLSCREEN) }
                HorizontalDivider(color = c.border)
                head("LISTEN")
                item("Read this chapter aloud") { onWeb("tts") }
                HorizontalDivider(color = c.border)
                head("STUDY")
                item("Commentary") { onWeb("comm") }
                item("Church Fathers & Summa") { onOpen(Routes.REF_FATHERS) }
                item("Prophecy Finder") { onOpen(Routes.PROPHECY) }
                item("Bible dictionary") { onOpen(Routes.REF_DICTIONARY) }
                item("Hebrew & Greek") { onOpen(Routes.REF_LEXICON) }
                item("Family tree") { onOpen(Routes.REF_FAMILY) }
                item("Highlight colours") { onWeb("hllegend") }
                item("Places in this chapter") { onPlaces() }
                item("Bible maps") { onOpen(Routes.REF_MAPS) }
                item("All options") { onOpen(Routes.MORE) }
            }
        }
    }
}

/** The web's end-of-chapter box: "Mark chapter read" and what it counts toward. */
@Composable
private fun MarkRead(state: DoneState, onToggle: () -> Unit) {
    val c = Bibley.colors
    Column(Modifier.fillMaxWidth().padding(top = 28.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.clip(RoundedCornerShape(50)).background(if (state.read) c.action else c.surface).clickable(role = Role.Button, onClick = onToggle)
            .padding(horizontal = 22.dp, vertical = 12.dp)) {
            Text(if (state.read) "\u2713 Chapter read" else "\u2713 Mark chapter read", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                color = if (state.read) c.background else c.ink)
        }
        Text(state.hint, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 8.dp))
    }
}

/** Ticks every 5 seconds while the reader is in front, and saves what it counted when it leaves. */
@Composable
private fun CountReadingTime(rc: ReaderController) {
    val owner = LocalLifecycleOwner.current
    val speaking by rememberUpdatedState(Playback.reading.collectAsState().value?.playing == true)
    LaunchedEffect(owner, rc) {
        owner.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            rc.dayLog.resume()
            try {
                while (true) { delay(5000); rc.dayLog.tick(speaking) }
            } finally {
                withContext(NonCancellable) { rc.dayLog.tick(speaking); rc.dayLog.flush() }
            }
        }
    }
}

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
