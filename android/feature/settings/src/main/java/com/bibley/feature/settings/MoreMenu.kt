package com.bibley.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.vector.ImageVector
import com.bibley.core.model.store.AppSettings
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes

/**
 * The More (⋮) menu, grouped as bibley-nav.js groups it (Read, Listen, Study, Grow, App). Today, Scroll and Settings
 * open natively; every other item presses the same item in the web's own menu, so it does exactly what it does there.
 */
internal data class MoreItem(val key: String, val label: String, val icon: ImageVector, val route: String? = null)

internal fun moreGroups(s: AppSettings): List<Pair<String, List<MoreItem>>> {
    val maps = s.explore("maps")
    val cfa = when { s.fathersLibrary && s.summaLibrary -> "Church Fathers & Summa"; s.fathersLibrary -> "Church Fathers"; s.summaLibrary -> "Summa Theologica"; else -> null }
    return listOf(
        "Read" to listOf(
            MoreItem("scroll", "Scroll verses", SIcons.Scroll, Routes.SCROLL), MoreItem("liked", "Liked verses", SIcons.Heart),
            MoreItem("bm", "Bookmark this chapter", SIcons.Bookmark), MoreItem("cmp", "Compare translations", SIcons.Compare),
            MoreItem("print", "Print chapter", SIcons.Print), MoreItem("fs", "Fullscreen", SIcons.Full), MoreItem("focus", "Focus mode", SIcons.Focus),
        ),
        "Listen" to listOf(MoreItem("tts", "Read this chapter aloud", SIcons.Audio)),
        "Study" to listOfNotNull(
            MoreItem("comm", "Commentary", SIcons.Book).takeIf { s.studyTool("comm") }, cfa?.let { MoreItem("cfa", it, SIcons.Book) },
            MoreItem("bpf", "Prophecy Finder", SIcons.Search), MoreItem("dict", "Bible dictionary", SIcons.Book), MoreItem("lexicon", "Hebrew & Greek", SIcons.Study),
            MoreItem("family", "Family tree", SIcons.User), MoreItem("hllegend", "Highlight colours", SIcons.Palette),
            MoreItem("bxmaps", "Bible maps", SIcons.Map).takeIf { maps }, MoreItem("bxtime", "Timelines", SIcons.Calendar).takeIf { maps },
        ),
        "Grow" to listOfNotNull(
            MoreItem("today", "Today", SIcons.Sun, Routes.TODAY), MoreItem("recap", "Recap", SIcons.Calendar),
            MoreItem("memv", "Memory verses", SIcons.Study).takeIf { s.memVersesOn },
            MoreItem("pg", "Reading progress", SIcons.Book).takeIf { s.progressOn }, MoreItem("pgmark", "Mark what I've read", SIcons.Check).takeIf { s.progressOn },
            MoreItem("calendar", "Calendar", SIcons.Calendar), MoreItem("fasting", "Fasting", SIcons.Flame),
            MoreItem("bxfriends", "Friends & groups", SIcons.User).takeIf { s.explore("friends") },
        ),
        "App" to listOf(
            MoreItem("potter", "The Potter\u2019s Wheel", SIcons.Wheel, SettingsRoutes.POTTER), MoreItem("wallpaper", "Verse wallpaper", SIcons.Phone),
            MoreItem("set", "Settings", SIcons.Gear, SettingsRoutes.HOME),
        ),
    )
}

/** Opens the web's ⋮ menu and presses the item with this key (bibley-nav.js data-k), then closes the menu if it isn't there. */
internal fun moreScript(key: String) = "(function(){var b=document.getElementById('bnMoreBtn');if(!b)return false;" +
    "if(!document.querySelector('.bn-menu'))b.click();setTimeout(function(){var i=document.querySelector('.bn-menu [data-k=\"$key\"]');" +
    "if(i)i.click();else if(window.BibleyNav&&BibleyNav.closeMenu)BibleyNav.closeMenu()},90);return true})()"

@Composable
internal fun MoreMenu(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    SettingsPage("More", onBack = { nav.back() }) {
        moreGroups(s).forEach { (name, items) ->
            if (items.isEmpty()) return@forEach
            Group(name) {
                items.forEachIndexed { i, it ->
                    if (i > 0) RowDivider()
                    NavRow(it.icon, it.label) { if (it.route != null) nav.open(it.route) else nav.openWeb(moreScript(it.key)) }
                }
            }
        }
    }
}
