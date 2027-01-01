package com.bibley.feature.notebook.ui

import kotlinx.coroutines.launch

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.notebook.data.BookCover
import com.bibley.feature.notebook.data.BooksRepository
import com.bibley.feature.notebook.data.NoteExport
import com.bibley.feature.notebook.data.PAPERS
import com.bibley.feature.notebook.data.StudyBook

private fun plural(n: Int, w: String) = "$n $w" + if (n == 1) "" else "s"

/** A book cover (the web's coverInner on the --bk gradient). */
@Composable
internal fun BookCoverView(cover: BookCover, title: String, subtitle: String, author: String, width: Dp, onClick: (() -> Unit)? = null) {
    val brush = Brush.linearGradient(listOf(Color(cover.from), Color(cover.to)), start = Offset(0f, 0f), end = Offset(if (cover.angle == 135) Float.POSITIVE_INFINITY else 0f, Float.POSITIVE_INFINITY))
    Box(Modifier.width(width).height(width * 1.42f).clip(RoundedCornerShape(6.dp, 20.dp, 20.dp, 6.dp)).background(brush)
        .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier).semantics { contentDescription = "Cover: " + title.ifEmpty { "Untitled book" } },
        contentAlignment = Alignment.Center) {
        Column(Modifier.padding(horizontal = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(title.ifEmpty { "Untitled book" }, color = Color(0xFFF6EEDC), fontWeight = FontWeight.Bold, fontSize = (width.value / 8).coerceIn(12f, 24f).sp, textAlign = TextAlign.Center, maxLines = 4, overflow = TextOverflow.Ellipsis)
            if (subtitle.isNotEmpty()) Text(subtitle, color = Color(0xCCF6EEDC), fontSize = (width.value / 13).coerceIn(9f, 15f).sp, fontStyle = FontStyle.Italic, textAlign = TextAlign.Center, maxLines = 2)
            Box(Modifier.padding(vertical = 8.dp).width(width / 4).height(1.dp).background(Color(0x99F6EEDC)))
            if (author.isNotEmpty()) Text(author, color = Color(0xDDF6EEDC), fontSize = (width.value / 13).coerceIn(9f, 14f).sp, textAlign = TextAlign.Center, maxLines = 1)
        }
    }
}

/** The books list under "Books" in the navigation. */
@Composable
internal fun BookRows(c0: NotebookController) {
    val c = Bibley.colors
    c0.bookList.forEach { b ->
        val on = c0.tab == "book" && c0.bookId == b.id
        Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 1.dp).clip(RoundedCornerShape(10.dp)).background(if (on) c.gold.copy(alpha = .14f) else Color.Transparent)
            .clickable(role = Role.Button) { c0.openBook(b.id) }.padding(horizontal = 12.dp, vertical = 8.dp).semantics { contentDescription = "Book: " + b.displayTitle },
            verticalAlignment = Alignment.CenterVertically) {
            val cv = BooksRepository.cover(b.cover)
            Box(Modifier.size(14.dp, 19.dp).clip(RoundedCornerShape(2.dp)).background(Brush.linearGradient(listOf(Color(cv.from), Color(cv.to)))))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(b.displayTitle, style = MaterialTheme.typography.bodyMedium, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(plural(b.pages.size, "page"), style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

/** The library side of an open book (the web's bookPane): cover, Open book / Page / Chapter, contents by chapter. */
@Composable
internal fun BookPane(c0: NotebookController, nav: Navigator, showMenu: Boolean) {
    val c = Bibley.colors
    val b = c0.openBookObj()
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconBtn(BibleyIcons.Back, "Back to notes", { c0.select("all") })
            Text("Book", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            if (b != null) IconBtn(NotesIcons.Download, "Export book", { c0.sheet = NbSheet.BookMenu(b.id) })
            if (showMenu) IconBtn(NotesIcons.Menu, "Navigation", { c0.drawer = true })
        }
        HorizontalDivider(color = c.border)
        if (b == null) { Empty("This book is no longer here."); return@Column }
        val q = c0.query.trim().lowercase()
        LazyColumn(Modifier.weight(1f), contentPadding = ListPadding) {
            item {
                Column(Modifier.fillMaxWidth().padding(top = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    BookCoverView(BooksRepository.cover(b.cover), b.title, b.subtitle, b.author, 150.dp) { c0.sheet = NbSheet.BookForm(b.id) }
                    Text(plural(b.pages.size, "page") + " \u00b7 " + plural(b.chapterCount, "chapter") + " \u00b7 " + plural(b.words, "word"), style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 10.dp))
                    Row(Modifier.padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PillButton(if (b.pages.isNotEmpty()) "Open book" else "Start writing", { c0.readBook(b.id) }, primary = true, icon = NotesIcons.BookOpen)
                        PillButton("Page", { c0.addPage(b.id) }, icon = NotesIcons.Plus)
                        PillButton("Chapter", { c0.addPage(b.id, c0.nextChapterName(b.id)) }, icon = NotesIcons.Plus)
                    }
                }
                SearchField(c0.query, { c0.query = it }, "Search this book")
                Text("CONTENTS \u00b7 " + plural(b.pages.size, "page").uppercase(), style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 18.dp, top = 10.dp, bottom = 4.dp))
                if (b.pages.isEmpty()) Empty("No pages yet. Add a page or a chapter to begin.")
            }
            val chs = b.chapters().map { ch -> ch to ch.pages.filter { (p, _) -> q.isEmpty() || (p.title + "\n" + p.body + "\n" + p.chapter).lowercase().contains(q) } }.filter { it.second.isNotEmpty() }
            if (b.pages.isNotEmpty() && chs.isEmpty()) item { Empty("No pages match that search.") }
            chs.forEach { (ch, pages) ->
                if (ch.title.isNotEmpty()) item(key = "ch-" + ch.pages[0].first.id) {
                    Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 18.dp, top = 12.dp, bottom = 2.dp)) {
                        Text(ch.title, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                        Text("p. ${ch.pages[0].second}", style = MaterialTheme.typography.labelSmall.copy(fontStyle = FontStyle.Italic))
                    }
                }
                items(pages, key = { it.first.id }) { (p, n) -> PageRow(c0, b, p, n) }
            }
        }
    }
}

@Composable
private fun PageRow(c0: NotebookController, b: StudyBook, p: com.bibley.feature.notebook.data.BookPage, n: Int) {
    val c = Bibley.colors
    val on = c0.draft?.bookId == b.id && c0.draft?.id == p.id
    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 1.dp).clip(RoundedCornerShape(10.dp)).background(if (on) c.gold.copy(alpha = .14f) else Color.Transparent)
        .clickable(role = Role.Button) { c0.openPage(b.id, p.id) }.padding(start = 10.dp).semantics { contentDescription = "Page $n: ${p.label}" },
        verticalAlignment = Alignment.CenterVertically) {
        Text(n.toString(), style = MaterialTheme.typography.labelMedium, color = c.inkSoft, modifier = Modifier.width(26.dp))
        Column(Modifier.weight(1f).padding(vertical = 8.dp)) {
            Text(p.label, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(plural(p.words, "word"), style = MaterialTheme.typography.bodySmall)
        }
        IconBtn(BibleyIcons.More, "Options for ${p.label}", { c0.sheet = NbSheet.PageMenu(b.id, p.id) })
    }
}

/** The book editor's page navigation (the web's snbx-bk-nav): previous, "Chapter · Page i of n" (contents), next / add. */
@Composable
internal fun PageNav(c0: NotebookController, b: StudyBook, pageId: String?) {
    val c = Bibley.colors
    val pi = maxOf(0, b.pages.indexOfFirst { it.id == pageId })
    val last = pi >= b.pages.size - 1
    Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        IconBtn(BibleyIcons.Back, "Previous page", { if (pi > 0) c0.turnPage(-1) })
        Column(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).clickable { c0.sheet = NbSheet.BookContents(b.id) }.padding(vertical = 4.dp).semantics { contentDescription = "Contents" },
            horizontalAlignment = Alignment.CenterHorizontally) {
            Text(b.chapterAt(pi).ifEmpty { b.displayTitle }, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("Page ${pi + 1} of ${b.pages.size}", style = MaterialTheme.typography.labelSmall, color = c.inkSoft)
        }
        IconBtn(if (last) NotesIcons.Plus else NotesIcons.Next, if (last) "Add a page" else "Next page", { if (last) c0.addPage(b.id, after = true) else c0.turnPage(1) })
    }
}

/** Book sheets: details form, book menu (export, post, page actions, paper), page menu, contents. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun BookSheets(c0: NotebookController, nav: Navigator, platform: NotebookPlatform) {
    val c = Bibley.colors
    when (val sh = c0.sheet) {
        is NbSheet.BookForm -> {
            val b = sh.id?.let { id -> c0.bookList.firstOrNull { it.id == id } }
            if (sh.id != null && b == null) { c0.sheet = null; return }
            var title by remember(sh) { mutableStateOf(b?.title ?: "") }
            var subtitle by remember(sh) { mutableStateOf(b?.subtitle ?: "") }
            var author by remember(sh) { mutableStateOf(b?.author ?: "") }
            var cover by remember(sh) { mutableStateOf(b?.cover?.let { BooksRepository.cover(it).key } ?: BooksRepository.COVERS[c0.bookList.size % BooksRepository.COVERS.size].key) }
            var err by remember(sh) { mutableStateOf(false) }
            BibleySheet(if (b != null) "Book details" else "New book", { c0.sheet = null }) {
                Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { BookCoverView(BooksRepository.cover(cover), title.trim(), subtitle.trim(), author.trim(), 96.dp) }
                    Text("Title", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 10.dp, bottom = 4.dp))
                    InputField(title, { if (it.length <= 80) { title = it; err = false } }, "Book title", "e.g. Walking with God")
                    if (err) Text("Enter a book title.", style = MaterialTheme.typography.bodySmall, color = c.danger)
                    Text("Subtitle", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 10.dp, bottom = 4.dp))
                    InputField(subtitle, { if (it.length <= 120) subtitle = it }, "Subtitle", "Optional")
                    Text("Author", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 10.dp, bottom = 4.dp))
                    InputField(author, { if (it.length <= 80) author = it }, "Author", "Your name")
                    Text("Cover", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 10.dp, bottom = 4.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        BooksRepository.COVERS.forEach { cv ->
                            Box(Modifier.size(30.dp).clip(CircleShape).background(Brush.linearGradient(listOf(Color(cv.from), Color(cv.to))))
                                .border(2.dp, if (cv.key == cover) c.ink else Color.Transparent, CircleShape).clickable(role = Role.RadioButton) { cover = cv.key }.semantics { contentDescription = cv.name })
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    PillButton(if (b != null) "Save" else "Create book", { if (!c0.saveBook(sh.id, title, subtitle, author, cover)) err = true }, primary = true, small = false, modifier = Modifier.fillMaxWidth())
                    if (b != null) {
                        Text("This book \u00b7 " + plural(b.pages.size, "page"), style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 16.dp, bottom = 8.dp))
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            PillButton("Markdown", { c0.sheet = null; BookExports(c0, platform).markdown(b.id) }, icon = NotesIcons.Download)
                            PillButton("Print / PDF", { c0.sheet = null; BookExports(c0, platform).print(b.id) }, icon = NotesIcons.Print)
                            PillButton("Delete book", { c0.askDeleteBook(b.id) }, danger = true, icon = NotesIcons.Trash)
                        }
                    }
                }
            }
        }
        is NbSheet.BookMenu -> {
            val b = c0.bookList.firstOrNull { it.id == sh.id } ?: run { c0.sheet = null; return }
            val d = c0.draft?.takeIf { it.bookId == b.id }
            val onPage = d?.let { dd -> b.pages.indexOfFirst { it.id == dd.id } } ?: -1
            fun act(block: () -> Unit) { c0.sheet = null; block() }
            BibleySheet(b.displayTitle, { c0.sheet = null }) {
                if (onPage >= 0 && d != null) {
                    SectionLabel("This page \u00b7 ${onPage + 1} of ${b.pages.size}")
                    LinkRow(NotesIcons.Plus, "Add a page after this one") { act { c0.addPage(b.id, after = true) } }
                    LinkRow(NotesIcons.Plus, "Start a new chapter after this page") { act { c0.addPage(b.id, c0.nextChapterName(b.id), after = true) } }
                    if (onPage > 0) LinkRow(NotesIcons.Up, "Move page earlier") { c0.movePage(b.id, d.id!!, -1) }
                    if (onPage < b.pages.size - 1) LinkRow(NotesIcons.Down, "Move page later") { c0.movePage(b.id, d.id!!, 1) }
                    LinkRow(NotesIcons.Focus, "Focus mode") { act { c0.focus = true } }
                    LinkRow(NotesIcons.Share, "Post this page to Writings") { act { c0.post() } }
                    LinkRow(NotesIcons.Search, "Find and replace") { c0.sheet = NbSheet.FindReplace }
                    LinkRow(NotesIcons.Speaker, if (c0.speaking) "Stop reading aloud" else "Read page aloud") { act { c0.readAloud() } }
                }
                SectionLabel("Book")
                LinkRow(NotesIcons.Contents, "Contents") { c0.sheet = NbSheet.BookContents(b.id) }
                LinkRow(NotesIcons.Edit, "Title, author and cover") { c0.sheet = NbSheet.BookForm(b.id) }
                SectionLabel("Export book")
                LinkRow(NotesIcons.Download, "Export as Markdown (.md)") { act { BookExports(c0, platform).markdown(b.id) } }
                LinkRow(NotesIcons.Print, "Print / Save as PDF") { act { BookExports(c0, platform).print(b.id) } }
                LinkRow(NotesIcons.Share, "Post book to Writings") { c0.postBook(b.id) }
                if (onPage >= 0 && d != null) {
                    SectionLabel("Paper")
                    Segmented(PAPERS, c0.state?.paper ?: "clean", { c0.setPaper(it) }, Modifier.padding(horizontal = 18.dp, vertical = 6.dp).fillMaxWidth())
                    SectionLabel("")
                    LinkRow(NotesIcons.Trash, "Delete this page") { c0.askDeletePage(b.id, d.id!!) }
                }
            }
        }
        is NbSheet.PageMenu -> {
            val b = c0.bookList.firstOrNull { it.id == sh.bookId } ?: run { c0.sheet = null; return }
            val i = b.pages.indexOfFirst { it.id == sh.pageId }
            if (i < 0) { c0.sheet = null; return }
            BibleySheet("Page ${i + 1} \u00b7 " + b.pages[i].label.take(40), { c0.sheet = null }) {
                LinkRow(NotesIcons.Edit, "Open page") { c0.sheet = null; c0.openPage(b.id, sh.pageId) }
                if (i > 0) LinkRow(NotesIcons.Up, "Move earlier") { c0.movePage(b.id, sh.pageId, -1) }
                if (i < b.pages.size - 1) LinkRow(NotesIcons.Down, "Move later") { c0.movePage(b.id, sh.pageId, 1) }
                LinkRow(NotesIcons.Trash, "Delete page") { c0.askDeletePage(b.id, sh.pageId) }
            }
        }
        is NbSheet.BookContents -> {
            val b = c0.bookList.firstOrNull { it.id == sh.id } ?: run { c0.sheet = null; return }
            BibleySheet(b.displayTitle, { c0.sheet = null }) {
                if (b.pages.isEmpty()) Empty("No pages yet. Add a page or a chapter to begin.")
                b.chapters().forEach { ch ->
                    if (ch.title.isNotEmpty()) Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 10.dp)) {
                        Text(ch.title, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f)); Text("p. ${ch.pages[0].second}", style = MaterialTheme.typography.labelSmall)
                    }
                    ch.pages.forEach { (p, n) ->
                        Row(Modifier.fillMaxWidth().clickable { c0.sheet = null; c0.openPage(b.id, p.id) }.padding(horizontal = 20.dp, vertical = 8.dp)) {
                            Text("$n", style = MaterialTheme.typography.labelMedium, modifier = Modifier.width(28.dp)); Text(p.label, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
                Row(Modifier.padding(horizontal = 18.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PillButton("Page", { c0.sheet = null; c0.addPage(b.id) }, icon = NotesIcons.Plus)
                    PillButton("Chapter", { c0.sheet = null; c0.addPage(b.id, c0.nextChapterName(b.id)) }, icon = NotesIcons.Plus)
                    PillButton("Cover", { c0.sheet = null; c0.closeEditor() }, icon = NotesIcons.BookOpen)
                }
            }
        }
        else -> {}
    }
}

/** Book exports (the web's bookMd download and bookPrint). */
internal class BookExports(private val c0: NotebookController, private val platform: NotebookPlatform) {
    fun markdown(id: String) {
        c0.scope.launch0 {
            c0.commitNow()
            val b = c0.books.book(id) ?: return@launch0
            val name = NoteExport.fileName(b.title.ifEmpty { "book" }, "md"); val bytes = BooksRepository.markdown(b).toByteArray()
            platform.saveFile(name, "text/markdown", bytes) { ok -> if (ok) c0.say("Saved $name") else platform.shareFile(name, "text/markdown", bytes, name) }
        }
    }

    fun print(id: String) {
        c0.scope.launch0 {
            c0.commitNow()
            val b = c0.books.book(id) ?: return@launch0
            if (b.pages.isEmpty()) { c0.say("Add a page first"); return@launch0 }
            val esc = { t: String -> t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;") }
            val toc = b.chapters().joinToString("") { ch ->
                (if (ch.title.isNotEmpty()) "<li><b>${esc(ch.title)}</b> \u2014 ${ch.pages[0].second}</li>" else "") +
                    ch.pages.filter { it.first.title.isNotBlank() }.joinToString("") { (p, n) -> "<li style=\"margin-left:${if (ch.title.isNotEmpty()) 18 else 0}px\">${esc(p.title.trim())} \u2014 $n</li>" }
            }
            val pages = b.chapters().joinToString("") { ch -> ch.pages.mapIndexed { k, (p, n) ->
                "<section style=\"page-break-before:always\">" + (if (ch.title.isNotEmpty() && k == 0) "<h2>${esc(ch.title)}</h2>" else "") +
                    (if (p.title.isNotBlank()) "<h3>${esc(p.title.trim())}</h3>" else "") + NoteExport.html(p.body) + "<p style=\"text-align:center;color:#999\">$n</p></section>"
            }.joinToString("") }
            val cover = "<section style=\"text-align:center;padding-top:30%\"><h1>${esc(b.displayTitle)}</h1>" + (if (b.subtitle.isNotEmpty()) "<p><i>${esc(b.subtitle)}</i></p>" else "") +
                (if (b.author.isNotEmpty()) "<p>${esc(b.author)}</p>" else "") + "</section><section style=\"page-break-before:always\"><h2>Contents</h2><ol style=\"list-style:none;padding:0\">$toc</ol></section>"
            if (!platform.print(b.displayTitle, NoteExport.printPage(b.displayTitle, cover + pages, "Bibley Study Notebook \u00b7 " + fmtToday(c0.clock())))) c0.say("Printing isn't available here")
        }
    }
}

private fun kotlinx.coroutines.CoroutineScope.launch0(block: suspend kotlinx.coroutines.CoroutineScope.() -> Unit) = launch(block = block)
