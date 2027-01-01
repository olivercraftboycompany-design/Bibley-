package com.bibley.feature.reader

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.WebIcons
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** BOOKS[i][4] in bibley-app.js: the line under a book's name on its chapter page. */
private val BookThemes = listOf(
    "Beginnings and covenant", "Deliverance and law", "Holiness", "Wandering",
    "Covenant renewal", "Conquest", "Deliverers", "Redemption",
    "Kingship", "David", "Divided kingdom", "Exile",
    "Retelling", "Temple", "Return", "Restoration",
    "Providence", "Suffering", "Worship", "Wisdom",
    "Meaning", "Love", "Hope", "New covenant",
    "Lament", "Restoration", "Sovereignty", "Faithful love",
    "Spirit", "Justice", "Humility", "Mercy",
    "Bethlehem", "Comfort", "Faith", "Day of Lord",
    "Temple", "Messiah", "Messenger", "Kingdom",
    "Servant", "Savior", "Word", "Spirit",
    "Righteousness", "Unity", "Reconciliation", "Freedom",
    "Church", "Joy", "Christ", "Hope",
    "Perseverance", "Leadership", "Endurance", "Good works",
    "Forgiveness", "Better covenant", "Faith works", "Suffering",
    "Truth", "Love", "Truth", "Hospitality",
    "Contend", "Victory",
)

private val GroupNames = mapOf("law" to "Law", "history" to "History", "history-nt" to "History", "poetry" to "Poetry & Wisdom",
    "wisdom" to "Poetry & Wisdom", "prophets" to "Prophets", "major-prophets" to "Major prophets", "minor-prophets" to "Minor prophets",
    "gospels" to "Gospels", "letters" to "Letters", "pauline" to "Paul's letters", "general" to "General letters", "prophecy" to "Prophecy")

private const val SLIDE_MS = 300

/** A typed reference ("jn 3:16", "john 3") as book, chapter and verse (0 for none). */
internal fun typedReference(q: String): Triple<Int, Int, Int>? {
    val m = Regex("""^\s*([1-3]?\s*[A-Za-z][A-Za-z ]*?)\.?\s*(\d+)(?:\s*[:.]\s*(\d+))?\s*$""").find(q) ?: return null
    val b = matchingBooks(m.groupValues[1]).firstOrNull() ?: return null
    val ch = m.groupValues[2].toIntOrNull()?.takeIf { it in 1..Books[b].chapters } ?: return null
    return Triple(b, ch, m.groupValues[3].toIntOrNull() ?: 0)
}

/** Books whose name starts with, or else contains the letters of, what was typed ("jn" finds John). */
internal fun matchingBooks(q: String): List<Int> {
    fun flat(s: String) = s.lowercase().filter { it.isLetterOrDigit() }
    val k = flat(q)
    if (k.isEmpty()) return emptyList()
    val short = mapOf("jn" to "john", "jhn" to "john", "mt" to "matthew", "mk" to "mark", "lk" to "luke", "ps" to "psalm", "gn" to "genesis", "rv" to "revelation")
    val want = short[k] ?: k
    return Books.all.indices.filter { flat(Books[it].displayName).startsWith(want) }
        .ifEmpty { Books.all.indices.filter { flat(Books[it].displayName).contains(want) } }
}

/**
 * The website's Books drawer (#drawer): slides in from the left over the whole screen, Old and New Testament lists,
 * then a book's chapters in the same drawer.
 */
@Composable
fun BooksDrawer(
    currentBook: Int, currentChapter: Int, readKeys: Set<String>, marks: Set<Pair<Int, Int>>,
    onPick: (Int, Int, Int) -> Unit, onDismiss: () -> Unit, onLost: () -> Unit, onFathers: () -> Unit, onProgress: () -> Unit,
) {
    var shown by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val progress by animateFloatAsState(if (shown) 1f else 0f, tween(SLIDE_MS, easing = CubicBezierEasing(0.4f, 0f, 0.2f, 1f)), label = "books")
    LaunchedEffect(Unit) { shown = true }
    fun close(then: () -> Unit = onDismiss) { shown = false; scope.launch { delay(SLIDE_MS.toLong()); then() } }
    var book by remember { mutableIntStateOf(-1) }

    Dialog(onDismissRequest = { close() }, properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnBackPress = false)) {
        // The drawer draws its own dimming, which fades with the slide.
        val view = LocalView.current
        SideEffect { (view.parent as? DialogWindowProvider)?.window?.setDimAmount(0f) }
        BackHandler { if (book >= 0) book = -1 else close() }
        val c = Bibley.colors
        Box(Modifier.fillMaxSize()) {
            Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.5f * progress))
                .clickable(remember { MutableInteractionSource() }, indication = null) { close() })
            Box(
                Modifier.fillMaxHeight().fillMaxWidth(0.875f).widthIn(max = 360.dp)
                    .graphicsLayer { translationX = -size.width * (1f - progress) }
                    .background(if (book < 0) c.surface else c.header)
                    .clickable(remember { MutableInteractionSource() }, indication = null) {}
                    .testTag("booksDrawer"),
            ) {
                if (book < 0) {
                    BookList(currentBook, currentChapter, readKeys, marks, onBook = { book = it }, onClose = { close() },
                        onGo = { b, ch, v -> close { onPick(b, ch, v) } }, onLost = { close(onLost) }, onFathers = { close(onFathers) },
                        onProgress = { close(onProgress) })
                } else {
                    ChapterGrid(book, currentBook, currentChapter, readKeys, marks, onBack = { book = -1 },
                        onPick = { ch -> val b = book; close { onPick(b, ch, 0) } }, onProgress = { close(onProgress) })
                }
            }
        }
    }
}

@Composable
private fun BookList(
    currentBook: Int, currentChapter: Int, readKeys: Set<String>, marks: Set<Pair<Int, Int>>, onBook: (Int) -> Unit, onClose: () -> Unit,
    onGo: (Int, Int, Int) -> Unit, onLost: () -> Unit, onFathers: () -> Unit, onProgress: () -> Unit,
) {
    val c = Bibley.colors
    val text = TextStyle(fontFamily = BibleyFonts.SourceSerif, color = c.ink)
    val head = TextStyle(fontFamily = BibleyFonts.Fraunces, color = c.ink)
    var query by remember { mutableStateOf("") }
    var newTestament by remember { mutableStateOf(currentBook >= 39) }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 10.dp, top = 12.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Books", style = head.copy(fontSize = 22.sp, lineHeight = 27.sp))
                Text("Reading ${Books[currentBook].displayName} $currentChapter", style = text.copy(fontSize = 13.sp, lineHeight = 16.sp, color = c.inkSoft))
            }
            Box(Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClick = onClose)
                .semantics { contentDescription = "Close" }, contentAlignment = Alignment.Center) { Text("\u00d7", color = c.inkSoft, fontSize = 26.sp) }
        }
        val field = RoundedCornerShape(12.dp)
        Row(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).fillMaxWidth().height(42.dp).clip(field).background(c.pill).border(1.dp, c.pillLine, field)
            .padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(WebIcons.Search, contentDescription = null, tint = c.gold, modifier = Modifier.size(15.dp))
            Box(Modifier.weight(1f).padding(start = 9.dp)) {
                if (query.isEmpty()) Text("Book or verse (jn 3:16)", style = text.copy(fontSize = 15.sp, color = c.inkSoft.copy(alpha = 0.6f)))
                BasicTextField(query, { query = it }, singleLine = true, textStyle = text.copy(fontSize = 15.sp), cursorBrush = SolidColor(c.gold),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                    keyboardActions = KeyboardActions(onGo = { typedReference(query)?.let { onGo(it.first, it.second, it.third) } ?: matchingBooks(query).firstOrNull()?.let(onBook) }),
                    modifier = Modifier.fillMaxWidth().testTag("bookSearch"))
            }
        }
        val searching = query.isNotBlank()
        if (!searching) {
            val bar = RoundedCornerShape(12.dp)
            Row(Modifier.padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 6.dp).fillMaxWidth().border(1.dp, c.pillLine, bar).padding(4.dp),
                horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                @Composable
                fun tab(label: String, on: Boolean, weight: Float, icon: androidx.compose.ui.graphics.vector.ImageVector? = null, go: () -> Unit) {
                    Row(Modifier.weight(weight).height(32.dp).clip(RoundedCornerShape(9.dp)).background(if (on) c.gold else Color.Transparent)
                        .clickable(role = Role.Tab, onClick = go), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                        val ink = if (on) c.onGold else c.inkSoft
                        if (icon != null) Icon(icon, contentDescription = null, tint = ink, modifier = Modifier.padding(end = 4.dp).size(14.dp))
                        Text(label, style = head.copy(fontSize = 13.sp, color = ink), maxLines = 1)
                    }
                }
                tab("Old", !newTestament, 60f) { newTestament = false }
                tab("New", newTestament, 65f) { newTestament = true }
                tab("Lost", false, 82f, LostIcon, onLost)
                tab("Fathers", false, 102f, VerseIcons.fathers, onFathers)
            }
        }
        val list = if (searching) typedReference(query).let { r -> if (r != null) emptyList() else matchingBooks(query) }
        else Books.all.indices.filter { (it >= 39) == newTestament }
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 10.dp)) {
            if (searching) typedReference(query)?.let { (b, ch, v) ->
                item {
                    Text("Go to ${Books[b].displayName} $ch" + (if (v > 0) ":$v" else ""), style = text.copy(fontSize = 15.sp),
                        modifier = Modifier.padding(top = 8.dp).fillMaxWidth().border(1.dp, c.gold.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                            .clickable { onGo(b, ch, v) }.padding(14.dp))
                }
            }
            else item {
                val row = RoundedCornerShape(12.dp)
                val done = readKeys.size
                Row(Modifier.padding(top = 2.dp, bottom = 6.dp).fillMaxWidth().clip(row).background(c.pill).border(1.dp, c.pillLine, row)
                    .clickable(onClick = onProgress).padding(horizontal = 11.dp, vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(30.dp).border(4.dp, c.ink.copy(alpha = 0.12f), CircleShape))
                    Column(Modifier.weight(1f).padding(start = 10.dp)) {
                        Text("Reading progress", style = text.copy(fontSize = 14.5.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold))
                        Text("${done * 100 / 1189}% of the Bible \u00b7 $done chapter" + (if (done == 1) "" else "s"),
                            style = text.copy(fontSize = 12.sp, lineHeight = 16.sp, color = c.inkSoft))
                    }
                    Text("\u203a", color = c.inkSoft, fontSize = 20.sp)
                }
            }
            list.forEach { i ->
                val b = Books[i]
                if (!searching && (i == 0 || i == 39 || Books[i - 1].group != b.group)) item(key = "s$i") {
                    Text((GroupNames[b.group] ?: b.group).uppercase(), style = head.copy(fontSize = 10.5.sp, lineHeight = 13.sp, letterSpacing = 1.9.sp, color = c.gold),
                        modifier = Modifier.padding(start = 8.dp, top = 14.dp, bottom = 4.dp))
                }
                item(key = "b$i") {
                    val on = i == currentBook
                    val shape = RoundedCornerShape(10.dp)
                    Row(Modifier.fillMaxWidth().height(42.dp).clip(shape)
                        .background(if (on) c.gold.copy(alpha = 0.12f) else Color.Transparent)
                        .border(1.dp, if (on) c.gold.copy(alpha = 0.4f) else Color.Transparent, shape)
                        .clickable { onBook(i) }.padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(b.displayName, style = text.copy(fontSize = 16.sp, color = if (on) c.goldSoft else c.ink))
                        if (marks.any { it.first == i }) Box(Modifier.padding(start = 8.dp).size(6.dp).background(c.gold, CircleShape))
                        Spacer(Modifier.weight(1f))
                        Text("${b.chapters}", style = text.copy(fontSize = 13.sp, color = c.ink.copy(alpha = 0.4f)))
                    }
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

@Composable
private fun ChapterGrid(
    book: Int, currentBook: Int, currentChapter: Int, readKeys: Set<String>, marks: Set<Pair<Int, Int>>,
    onBack: () -> Unit, onPick: (Int) -> Unit, onProgress: () -> Unit,
) {
    val c = Bibley.colors
    val b = Books[book]
    val text = TextStyle(fontFamily = BibleyFonts.SourceSerif, color = c.ink)
    val head = TextStyle(fontFamily = BibleyFonts.Fraunces, color = c.ink)
    val read = (1..b.chapters).count { "${b.key}-$it" in readKeys }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(start = 6.dp, end = 12.dp, top = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(36.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onBack).semantics { contentDescription = "Back to books" },
                contentAlignment = Alignment.Center) { Icon(WebIcons.Previous, contentDescription = null, tint = c.gold, modifier = Modifier.size(22.dp)) }
            Column(Modifier.padding(start = 6.dp)) {
                Text(b.displayName, style = head.copy(fontSize = 21.sp, lineHeight = 26.sp))
                Text("${b.chapters} chapter" + (if (b.chapters == 1) "" else "s") + " \u00b7 " + BookThemes[book],
                    style = text.copy(fontSize = 13.sp, lineHeight = 17.sp, color = c.inkSoft))
            }
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(c.pillLine))
        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(if (read > 0) "$read of ${b.chapters} read" else "None marked read yet", style = text.copy(fontSize = 13.sp, color = c.inkSoft), modifier = Modifier.weight(1f))
            val shape = RoundedCornerShape(10.dp)
            Text("Mark read", style = head.copy(fontSize = 13.sp, color = c.goldSoft),
                modifier = Modifier.clip(shape).background(c.pill).border(1.dp, c.pillLine, shape).clickable(onClick = onProgress).padding(horizontal = 12.dp, vertical = 10.dp))
        }
        LazyVerticalGrid(GridCells.Fixed(5), Modifier.fillMaxSize().padding(horizontal = 16.dp),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(top = 14.dp, bottom = 24.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items((1..b.chapters).toList()) { ch ->
                val on = book == currentBook && ch == currentChapter
                val shape = RoundedCornerShape(12.dp)
                Box(Modifier.heightIn(min = 51.dp).clip(shape).background(if (on) c.gold else c.pill).border(1.dp, if (on) c.gold else c.pillLine, shape)
                    .clickable { onPick(ch) }) {
                    Text("$ch", style = head.copy(fontSize = 15.sp, color = if (on) c.onGold else c.ink), modifier = Modifier.align(Alignment.Center))
                    if ((book to ch) in marks) Box(Modifier.align(Alignment.TopEnd).padding(5.dp).size(5.dp).background(if (on) c.onGold else c.gold, CircleShape))
                }
            }
        }
    }
}

/** The small scroll on the "Lost" tab. */
private val LostIcon by lazy {
    androidx.compose.ui.graphics.vector.ImageVector.Builder("lost", 24.dp, 24.dp, 24f, 24f).apply {
        addPath(androidx.compose.ui.graphics.vector.addPathNodes("M8 4h10a2 2 0 0 1 2 2v1h-4v11a2 2 0 0 1-4 0v-1H4v1a2 2 0 0 0 2 2h8M8 4a2 2 0 0 0-2 2v11M10 8.5h3M10 12h3"),
            stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f)
    }.build()
}
