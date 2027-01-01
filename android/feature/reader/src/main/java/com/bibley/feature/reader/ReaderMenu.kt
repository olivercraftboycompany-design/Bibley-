package com.bibley.feature.reader

import androidx.compose.ui.graphics.vector.ImageVector
import com.bibley.core.model.store.AppSettings
import com.bibley.core.ui.nav.Routes

/** One row of the 3-dot menu: a native screen ([route]), or the web menu's own item with this key. */
internal data class MenuEntry(val key: String, val label: String, val icon: ImageVector, val route: String? = null, val args: Map<String, String> = emptyMap())

/**
 * The 3-dot menu in the website's groups and order (bibley-nav.js MENU_GROUPS), followed in each group by what only the
 * app has. Items follow the same switches as the web's; [s] is null until the settings are read (everything on).
 * The route strings for Settings pages are SettingsRoutes values (the reader does not depend on that module).
 */
internal fun readerMenu(s: AppSettings?, marked: Boolean, compare: Boolean): List<Pair<String, List<MenuEntry>>> {
    val i = MenuIcons
    val maps = s?.explore("maps") != false
    val progress = s?.progressOn != false
    val fathers = s?.fathersLibrary != false
    val summa = s?.summaLibrary != false
    val cfa = when { fathers && summa -> "Church Fathers & Summa"; fathers -> "Church Fathers"; summa -> "Summa Theologica"; else -> null }
    return listOf(
        "Read" to listOf(
            MenuEntry("scroll", "Scroll verses", i.Scroll, Routes.SCROLL), MenuEntry("liked", "Liked verses", i.Heart, Routes.LIKED),
            MenuEntry("bm", if (marked) "Remove chapter bookmark" else "Bookmark this chapter", i.Bookmark),
            MenuEntry("cmp", "Compare translations", i.Compare), MenuEntry("print", "Print chapter", i.Print),
            MenuEntry("fs", "Fullscreen", i.Full, Routes.FULLSCREEN), MenuEntry("focus", "Focus mode", i.Focus),
        ),
        "Listen" to listOf(MenuEntry("tts", "Read this chapter aloud", i.Audio), MenuEntry("voice", "Voice", i.Audio, Routes.AUDIO)),
        "Study" to listOfNotNull(
            MenuEntry("comm", "Commentary", i.Book).takeIf { s?.studyTool("comm") != false },
            cfa?.let { MenuEntry("cfa", it, i.Book, Routes.REF_FATHERS) },
            MenuEntry("bpf", "Prophecy Finder", i.Search, Routes.PROPHECY), MenuEntry("dict", "Bible dictionary", i.Book, Routes.REF_DICTIONARY),
            MenuEntry("lexicon", "Hebrew & Greek", i.Study, Routes.REF_LEXICON), MenuEntry("family", "Family tree", i.User, Routes.REF_FAMILY),
            MenuEntry("hllegend", "Highlight colours", i.Palette),
            MenuEntry("bxplaces", "Places in this chapter", i.Map, Routes.REF_MAPS, mapOf("mode" to "chapter")).takeIf { maps },
            MenuEntry("bxmaps", "Bible maps", i.Map, Routes.REF_MAPS).takeIf { maps },
            MenuEntry("bxtime", "Timelines", i.Calendar, Routes.REF_MAPS, mapOf("view" to "time")).takeIf { maps },
            MenuEntry("tools", "Study tools", i.Study, Routes.REFERENCE),
            MenuEntry("notebook", "Study Notebook", i.Notes, Routes.NOTEBOOK, mapOf("nb" to "all")),
            // its header button makes way for Compare's two
            MenuEntry("ai", "Study Assistant", i.Chip, Routes.AI).takeIf { compare },
        ),
        "Grow" to listOfNotNull(
            MenuEntry("today", "Today", i.Sun, Routes.TODAY), MenuEntry("recap", "Recap", i.Calendar),
            MenuEntry("memv", "Memory verses", i.Study, Routes.MEMORY_VERSES).takeIf { s?.memVersesOn != false },
            MenuEntry("pg", "Reading progress", i.Book).takeIf { progress },
            MenuEntry("pgmark", "Mark what I've read", i.Check).takeIf { progress },
            MenuEntry("calendar", "Calendar", i.Calendar, Routes.CALENDAR), MenuEntry("fasting", "Fasting", i.Flame, Routes.FASTING),
            MenuEntry("bxfriends", "Friends & groups", i.User, Routes.FRIENDS).takeIf { s?.explore("friends") != false },
            MenuEntry("wisdom", "Daily dose of wisdom", i.Bulb, Routes.REF_WISDOM),
        ),
        "App" to listOf(
            MenuEntry("potter", "The Potter\u2019s Wheel", i.Wheel, "settings:potter"),
            MenuEntry("wallpaper", "Verse wallpaper", i.Phone, "settings:verse-wallpaper"),
            MenuEntry("set", "Settings", i.Gear, Routes.web("settings")),
        ),
    )
}
