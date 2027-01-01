package com.bibley.feature.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.settings.data.HomeLayout
import com.bibley.feature.settings.data.arr
import kotlinx.coroutines.launch
import java.time.LocalDate

/** pwHomeNav: the bar preview, the bottom bar's order and switches, labels, the Today cards, Reset layout. */
@Composable
internal fun HomeLayoutPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    val st = HomeLayout.state(s.settings)
    SettingsPage("Home screen", onBack = { nav.back() }) {
        // .bs-dockpv: the tabs as they'll show
        Row(Modifier.fillMaxWidth().padding(bottom = 18.dp).clip(RoundedCornerShape(20.dp)).background(col.surface).border(1.dp, col.border, RoundedCornerShape(20.dp))
            .horizontalScroll(rememberScrollState()).padding(horizontal = 8.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            st.dock.filter { it == "aa" || it !in st.dockHidden }.forEach { k ->
                Text(HomeLayout.DOCK_NAMES[k].orEmpty(), fontSize = 12.5.sp, fontFamily = BibleyFonts.SourceSerif, color = col.ink,
                    modifier = Modifier.clip(RoundedCornerShape(50)).background(col.gold.copy(alpha = 0.12f)).padding(horizontal = 10.dp, vertical = 5.dp))
            }
        }
        Group("Bottom bar") { OrderList(c, nav, "dock", HomeLayout.DOCK_NAMES, st.dock, st.dockHidden, locked = "aa", st = st) }
        Group { SwitchRow(null, "Show labels under icons", null, st.labels) { v -> c.write(nav) { c.home.labels(v) } } }
        Group("Today cards") { OrderList(c, nav, "today", HomeLayout.TODAY_NAMES, st.today, st.todayHidden, locked = null, st = st) }
        BlockButton("Reset layout", SIcons.Refresh) { c.write(nav) { c.home.reset() }; Notice.show("Layout reset") }
    }
}

@Composable
private fun OrderList(c: SettingsController, nav: Navigator, kind: String, names: Map<String, String>, order: List<String>, hidden: List<String>, locked: String?, st: HomeLayout.State) {
    val col = Bibley.colors
    order.forEachIndexed { i, k ->
        if (i > 0) RowDivider()
        Row(Modifier.fillMaxWidth().heightIn(min = 52.dp).padding(start = 14.dp, end = 10.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(names[k].orEmpty(), style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.5.sp), color = if (k != locked && k in hidden) col.inkSoft else col.ink, modifier = Modifier.weight(1f))
            MiniButton(SIcons.Up, "Move ${names[k]} up", i > 0) { c.write(nav) { c.home.move(kind, st, k, -1) } }
            MiniButton(SIcons.Down, "Move ${names[k]} down", i < order.size - 1) { c.write(nav) { c.home.move(kind, st, k, 1) } }
            Spacer(Modifier.width(6.dp))
            if (locked == k) Box(Modifier.size(48.dp, 32.dp), contentAlignment = Alignment.Center) { Icon(SIcons.Lock, "Always shown", tint = col.inkSoft, modifier = Modifier.size(18.dp)) }
            else BSwitch(k !in hidden) { on ->
                c.scope.launch {
                    if (!c.home.show(kind, st, k, on)) Notice.show("Keep at least one tab next to Settings")
                    else nav.runWeb(WebScripts.REAPPLY)
                }
            }
        }
    }
}

@Composable
private fun MiniButton(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, enabled: Boolean, onClick: () -> Unit) {
    val col = Bibley.colors
    Box(Modifier.size(36.dp).clip(RoundedCornerShape(16.dp)).clickable(enabled = enabled, role = Role.Button, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center) {
        Icon(icon, null, tint = if (enabled) col.ink else col.border, modifier = Modifier.size(20.dp))
    }
}

// ---------------- Widgets ----------------

internal val WIDGETS = listOf(Triple("verse", "Verse of the Day", "Today's verse, opens the reader"), Triple("quick", "Bibley Quick", "Continue reading, streak, Today, Notes"),
    Triple("focus", "Time with God", "A 1x1 button that starts a session"), Triple("streak", "Streak & plan", "Your streak and plan progress"))

/** FX streak(): days in a row with a chapter read (bibley_activity_v1), counting today or yesterday. Rest days aren't known here. */
internal fun streakDays(activity: List<String>, today: LocalDate = LocalDate.now()): Int {
    val set = activity.toSet()
    var d = if (today.toString() in set) today else today.minusDays(1)
    var n = 0
    while (d.toString() in set && n < 1200) { n++; d = d.minusDays(1) }
    return n
}

/** runWidget(a): what tapping a preview does. Today, Notes and Continue reading open natively; the rest in the web. */
internal fun runWidget(nav: Navigator, a: String) = when (a) {
    "today" -> nav.open(Routes.TODAY)
    "notes" -> nav.open(Routes.NOTES)
    "continue", "votd" -> nav.open(Routes.READER)
    "focus" -> nav.open(SettingsRoutes.TIME_WITH_GOD)
    else -> nav.openWeb("(function(){try{window.BibleyDevice.run(${"'" + a + "'"})}catch(e){}return true})()")
}

/** PAGES.widgets: previews that work when tapped, Add for the widgets this app has, and the Today card switch. */
@Composable
internal fun WidgetsPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    val act by c.raw("bibley_activity_v1").collectAsState(initial = null)
    val streak = streakDays(arr(act)?.mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.content } ?: emptyList())
    val kinds = remember { c.platform.widgetKinds() }
    val canPin = { k: String -> k == "verse" || k == "quick" || k in kinds }
    val st = HomeLayout.state(s.settings)
    SettingsPage("Widgets", onBack = { nav.back() }) {
        if (!(canPin("focus") && canPin("streak"))) Note("Tap a widget to use it. Time with God and Streak & plan open inside Bibley; they don\u2019t have home-screen widgets yet.")
        WIDGETS.chunked(2).forEach { pair ->
            Row(Modifier.fillMaxWidth().padding(bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                pair.forEach { (k, name, sub) ->
                    Column(Modifier.weight(1f).clip(RoundedCornerShape(20.dp)).background(col.surface).border(1.dp, col.border, RoundedCornerShape(20.dp)).padding(10.dp)) {
                        WidgetMock(k, streak) { runWidget(nav, it) }
                        Text(name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 8.dp))
                        Text(sub, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 8.dp))
                        if (canPin(k)) SmallButton("+ Add", modifier = Modifier.fillMaxWidth()) {
                            val r = c.platform.pinWidget(k)
                            Notice.show(if (r == "requested") "Choose where to put it on your home screen" else "Long-press your home screen, tap Widgets, then find Bibley")
                        }
                        else SmallButton(if (k == "focus") "Start" else "View", modifier = Modifier.fillMaxWidth()) { runWidget(nav, if (k == "focus") "focus" else "streak") }
                    }
                }
            }
        }
        Group { SwitchRow(null, "Show the widgets card on Today", null, !st.widgetCardHidden && "widgets" !in st.todayHidden) { on -> c.write(nav) { c.home.widgetCard(st, on) } } }
    }
}

/** widgetMock(k): a small picture of each widget, tappable like the real one. */
@Composable
private fun WidgetMock(k: String, streak: Int, run: (String) -> Unit) {
    val col = Bibley.colors
    val box = Modifier.fillMaxWidth().height(92.dp).clip(RoundedCornerShape(24.dp))
    when (k) {
        "verse" -> Column(box.background(col.gold.copy(alpha = 0.16f)).clickable { run("votd") }.semantics { contentDescription = "Read today\u2019s verse" }.padding(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) { Icon(SIcons.Sun, null, tint = col.gold, modifier = Modifier.size(14.dp)); Text(" Verse of the day", fontSize = 11.sp, color = col.gold, fontFamily = BibleyFonts.SourceSerif) }
            Text("Today\u2019s verse", fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif, color = col.ink, modifier = Modifier.padding(top = 6.dp))
        }
        "quick" -> Column(box.background(col.gold.copy(alpha = 0.16f)).padding(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Bibley", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = col.ink, modifier = Modifier.weight(1f))
                Text(if (streak > 0) "$streak-day" else "Streak", fontSize = 11.sp, color = col.gold, modifier = Modifier.clickable { run("streak") }.semantics { contentDescription = "Show streak" })
            }
            Text("Continue reading", fontSize = 11.5.sp, color = col.ink, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(col.surface)
                .clickable { run("continue") }.padding(horizontal = 6.dp, vertical = 3.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                listOf("today" to "Today", "notes" to "Notes").forEach { (a, l) ->
                    Text(l, fontSize = 11.sp, color = col.ink, textAlign = TextAlign.Center, modifier = Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(col.surface).clickable { run(a) }.padding(vertical = 3.dp))
                }
            }
        }
        "focus" -> Column(box.background(col.gold.copy(alpha = 0.16f)).clickable { run("focus") }.semantics { contentDescription = "Start Time with God" },
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Icon(SIcons.Moon, null, tint = col.gold, modifier = Modifier.size(26.dp)); Text("Pray", fontSize = 12.sp, color = col.ink)
        }
        else -> Column(box.background(col.gold.copy(alpha = 0.16f)).clickable { run("streak") }.semantics { contentDescription = "Show streak and plan progress" }.padding(10.dp)) {
            Text("$streak", fontSize = 24.sp, fontFamily = BibleyFonts.Fraunces, color = col.gold)
            Text("day streak", fontSize = 11.sp, color = col.ink)
            Box(Modifier.padding(top = 6.dp).fillMaxWidth().height(5.dp).clip(RoundedCornerShape(3.dp)).background(col.border))
        }
    }
}

// ---------------- Wallpaper ----------------

/** pwBgs: Verse wallpaper (native Image Maker), and App background in the Tester group when Labs is on. */
@Composable
internal fun WallpaperPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val bg by c.raw(com.bibley.feature.settings.data.AppBackground.KEY).collectAsState(initial = null)
    SettingsPage("Wallpaper", onBack = { nav.back() }) {
        Text("A verse for your phone\u2019s lock screen", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(start = 4.dp, bottom = 12.dp))
        Group {
            NavRow(SIcons.Phone, "Verse wallpaper", "Make a lock-screen or home-screen picture from a verse, sized for your phone") {
                nav.open(SettingsRoutes.VERSE_WALLPAPER, mapOf("format" to "lock"))
            }
            if (s.testerUnlocked) {
                RowDivider()
                NavRow(SIcons.Palette, "App background", com.bibley.feature.settings.data.AppBackground.sub(com.bibley.feature.settings.data.AppBackground.get(bg)) + " \u00b7 in the Tester group") { nav.open(SettingsRoutes.PW_TESTER) }
            }
        }
        Note("To use it: open the picture in Photos or Gallery, tap the menu and Set as wallpaper.")
    }
}

