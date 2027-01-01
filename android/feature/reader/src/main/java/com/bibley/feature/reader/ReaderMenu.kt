package com.bibley.feature.reader

import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.model.store.AppSettings
import com.bibley.core.ui.nav.Routes

/** One row of the 3-dot menu: a native screen ([route]), or the web menu's own item with this key. */
internal data class MenuEntry(val key: String, val label: String, val icon: ImageVector, val route: String? = null, val args: Map<String, String> = emptyMap())

/**
 * The 3-dot menu in the website's groups and order (bibley-nav.js MENU_GROUPS), nothing added. Items follow the same switches as the web's; [s] is null until the settings are read (everything on).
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
            MenuEntry("fs", "Fullscreen", i.Full, Routes.FULLSCREEN),
        ),
        "Listen" to listOf(MenuEntry("tts", "Read this chapter aloud", i.Audio)),
        "Study" to listOfNotNull(
            MenuEntry("comm", "Commentary", i.Comm).takeIf { s?.studyTool("comm") != false },
            cfa?.let { MenuEntry("cfa", it, i.Fathers, Routes.REF_FATHERS) },
            MenuEntry("bpf", "Prophecy Finder", i.Prophecy, Routes.PROPHECY), MenuEntry("dict", "Bible dictionary", i.Dictionary, Routes.REF_DICTIONARY),
            MenuEntry("lexicon", "Hebrew & Greek", i.Languages, Routes.REF_LEXICON), MenuEntry("family", "Family tree", i.Family, Routes.REF_FAMILY),
            MenuEntry("hllegend", "Highlight colours", i.Pencil),
            MenuEntry("bxplaces", "Places in this chapter", i.Pin, Routes.REF_MAPS, mapOf("mode" to "chapter")).takeIf { maps },
            MenuEntry("bxmaps", "Bible maps", i.Map, Routes.REF_MAPS).takeIf { maps },
            MenuEntry("bxtime", "Timelines", i.Timeline, Routes.REF_MAPS, mapOf("view" to "time")).takeIf { maps },
            // its header button makes way for Compare's two
            MenuEntry("ai", "Study Assistant", i.Study, Routes.AI).takeIf { compare },
        ),
        "Grow" to listOfNotNull(
            MenuEntry("today", "Today", i.Sun, Routes.TODAY), MenuEntry("recap", "Recap", i.Recap),
            MenuEntry("memv", "Memory verses", i.Memory, Routes.MEMORY_VERSES).takeIf { s?.memVersesOn != false },
            MenuEntry("pg", "Reading progress", i.Pie).takeIf { progress },
            MenuEntry("pgmark", "Mark what I've read", i.Tick).takeIf { progress },
            MenuEntry("calendar", "Calendar", i.Agenda, Routes.CALENDAR), MenuEntry("fasting", "Fasting", i.Stopwatch, Routes.FASTING),
            MenuEntry("bxfriends", "Friends & groups", i.Friends, Routes.FRIENDS).takeIf { s?.explore("friends") != false },
        ),
        "App" to listOf(
            MenuEntry("potter", "The Potter\u2019s Wheel", i.Wheel, "settings:potter"),
            MenuEntry("wallpaper", "Verse wallpaper", i.Wallpaper, "settings:verse-wallpaper"),
            MenuEntry("set", "Settings", i.SettingsGear, Routes.web("settings")),
        ),
    )
}

/**
 * The website's menu (.bn-menu): a card at the top right under the header, no animation, scrolling inside itself and
 * closing on a tap outside.
 */
@Composable
internal fun ReaderMenuPopup(groups: List<Pair<String, List<MenuEntry>>>, onDismiss: () -> Unit, onPick: (MenuEntry) -> Unit) {
    val c = Bibley.colors
    // the menu button sits 7.5dp into the 55dp header; the card starts at 52dp
    val top = with(LocalDensity.current) { 44.5.dp.roundToPx() }
    val maxHeight = (LocalConfiguration.current.screenHeightDp - 52 - 76).dp
    val shape = RoundedCornerShape(14.dp)
    Popup(alignment = Alignment.TopEnd, offset = IntOffset(0, top), onDismissRequest = onDismiss, properties = PopupProperties(focusable = true)) {
        Column(Modifier.testTag("readerMenu").width(249.dp).heightIn(max = maxHeight).shadow(12.dp, shape).background(c.surface, shape)
            .border(1.dp, c.pillLine, shape).verticalScroll(rememberScrollState()).padding(7.dp)) {
            groups.forEachIndexed { g, (group, items) ->
                if (g > 0) {
                    Spacer(Modifier.height(4.dp))
                    Box(Modifier.fillMaxWidth().height(1.dp).background(c.pillLine))
                    Spacer(Modifier.height(4.dp))
                }
                Text(group.uppercase(), fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 11.sp, lineHeight = 14.sp,
                    letterSpacing = 1.3.sp, color = c.inkSoft, modifier = Modifier.padding(start = 10.dp, top = 8.dp, bottom = 2.dp))
                items.forEach { e ->
                    Row(Modifier.fillMaxWidth().height(42.dp).clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button) { onPick(e) }
                        .semantics(mergeDescendants = true) { contentDescription = e.label }.padding(horizontal = 10.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Icon(e.icon, contentDescription = null, tint = c.gold, modifier = Modifier.size(20.dp))
                        Text(e.label, fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp, color = c.ink, maxLines = 1,
                            modifier = Modifier.padding(start = 12.dp))
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
        }
    }
}
