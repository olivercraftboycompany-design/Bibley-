package com.bibley.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.vector.ImageVector
import com.bibley.core.model.store.AppSettings
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes

/**
 * The More (⋮) menu, grouped as bibley-nav.js groups it (Read, Listen, Study, Grow, App), plus "Go to" for the native
 * screens the bottom bar has no tab for. Items with a native screen open it (reference tools, maps and timelines,
 * memory verses, Friends, Voice, Notebook, Writings, Study Assistant…); every other item presses the same item in the
 * web's own menu, so it does exactly what it does there. Routes are core Routes names (no dependency on other features).
 */
internal data class MoreItem(val key: String, val label: String, val icon: ImageVector, val route: String? = null, val args: Map<String, String> = emptyMap())

internal fun moreGroups(s: AppSettings): List<Pair<String, List<MoreItem>>> {
    val maps = s.explore("maps")
    val cfa = when { s.fathersLibrary && s.summaLibrary -> "Church Fathers & Summa"; s.fathersLibrary -> "Church Fathers"; s.summaLibrary -> "Summa Theologica"; else -> null }
    return listOf(
        // The website's More tab starts with these four.
        "More" to listOfNotNull(
            MoreItem("notes", "Notes", SIcons.Notes, Routes.NOTES), MoreItem("writings", "Writings", SIcons.Book, Routes.WRITINGS),
            MoreItem("progress", "Progress", SIcons.Check, Routes.PROGRESS).takeIf { s.progressOn },
            MoreItem("set", "Settings", SIcons.Gear, SettingsRoutes.HOME),
        ),
        "Read" to listOf(
            MoreItem("scroll", "Scroll verses", SIcons.Scroll, Routes.SCROLL), MoreItem("liked", "Liked verses", SIcons.Heart, Routes.LIKED),
            MoreItem("bm", "Bookmark this chapter", SIcons.Bookmark), MoreItem("cmp", "Compare translations", SIcons.Compare),
            MoreItem("print", "Print chapter", SIcons.Print), MoreItem("fs", "Fullscreen", SIcons.Full, Routes.FULLSCREEN), MoreItem("focus", "Focus mode", SIcons.Focus),
        ),
        "Listen" to listOf(MoreItem("tts", "Read this chapter aloud", SIcons.Audio), MoreItem("voice", "Voice", SIcons.Audio, Routes.AUDIO)),
        "Study" to listOfNotNull(
            MoreItem("tools", "Study tools", SIcons.Study, Routes.REFERENCE),
            MoreItem("comm", "Commentary", SIcons.Book).takeIf { s.studyTool("comm") }, cfa?.let { MoreItem("cfa", it, SIcons.Book, Routes.REF_FATHERS) },
            MoreItem("bpf", "Prophecy Finder", SIcons.Search, Routes.PROPHECY), MoreItem("dict", "Bible dictionary", SIcons.Book, Routes.REF_DICTIONARY),
            MoreItem("lexicon", "Hebrew & Greek", SIcons.Study, Routes.REF_LEXICON),
            MoreItem("family", "Family tree", SIcons.User, Routes.REF_FAMILY), MoreItem("hllegend", "Highlight colours", SIcons.Palette),
            MoreItem("bxplaces", "Places in this chapter", SIcons.Map, Routes.REF_MAPS, mapOf("mode" to "chapter")).takeIf { maps },
            MoreItem("bxmaps", "Bible maps", SIcons.Map, Routes.REF_MAPS).takeIf { maps },
            MoreItem("bxtime", "Timelines", SIcons.Calendar, Routes.REF_MAPS, mapOf("view" to "time")).takeIf { maps },
        ),
        "Grow" to listOfNotNull(
            MoreItem("today", "Today", SIcons.Sun, Routes.TODAY), MoreItem("recap", "Recap", SIcons.Calendar),
            MoreItem("memv", "Memory verses", SIcons.Study, Routes.MEMORY_VERSES).takeIf { s.memVersesOn },
            MoreItem("pg", "Reading progress", SIcons.Book).takeIf { s.progressOn }, MoreItem("pgmark", "Mark what I've read", SIcons.Check).takeIf { s.progressOn },
            MoreItem("calendar", "Calendar", SIcons.Calendar, Routes.CALENDAR), MoreItem("fasting", "Fasting", SIcons.Flame, Routes.FASTING),
            MoreItem("bxfriends", "Friends & groups", SIcons.User, Routes.FRIENDS).takeIf { s.explore("friends") },
            MoreItem("wisdom", "Daily dose of wisdom", SIcons.Bulb, Routes.REF_WISDOM),
        ),
        "Go to" to listOf(
            MoreItem("mybible", "My Bible", SIcons.Bookmark, Routes.MY_BIBLE), 
            MoreItem("notebook", "Study Notebook", SIcons.Notes, Routes.NOTEBOOK, mapOf("nb" to "all")),
            MoreItem("plans", "Plans", SIcons.Flame, Routes.PLANS), MoreItem("fellowship", "Fellowship", SIcons.Chat, Routes.FELLOWSHIP),
            MoreItem("ai", "Study Assistant", SIcons.Chip, Routes.AI),
        ),
        "App" to listOf(
            MoreItem("potter", "The Potter\u2019s Wheel", SIcons.Wheel, SettingsRoutes.POTTER), MoreItem("wallpaper", "Verse wallpaper", SIcons.Phone, SettingsRoutes.VERSE_WALLPAPER),
        ),
    )
}

/** Opens the web's ⋮ menu and presses the item with this key (bibley-nav.js data-k), then closes the menu if it isn't there. */
internal fun moreScript(key: String) = "(function(){function press(){var b=document.getElementById('bnMoreBtn');if(!b)return false;" +
    "if(!document.querySelector('.bn-menu'))b.click();setTimeout(function(){var i=document.querySelector('.bn-menu [data-k=\"$key\"]');" +
    "if(i)i.click();else if(window.BibleyNav&&BibleyNav.closeMenu)BibleyNav.closeMenu()},90);return true}" +
    (if (key == "print" || key == "tts") "if(window.BibleyNativeReader){window.BibleyNativeReader.afterChapterReady(press);return true}" else "") +
    "return press()})()"

@Composable
internal fun MoreMenu(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    SettingsPage("More", onBack = { nav.back() }) {
        moreGroups(s).forEach { (name, items) ->
            if (items.isEmpty()) return@forEach
            Group(name) {
                items.forEachIndexed { i, it ->
                    if (i > 0) RowDivider()
                    NavRow(it.icon, it.label) { if (it.route != null) nav.open(it.route, it.args) else nav.openWeb(moreScript(it.key)) }
                }
            }
        }
    }
}
