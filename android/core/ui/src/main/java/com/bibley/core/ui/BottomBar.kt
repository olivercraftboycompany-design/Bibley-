package com.bibley.core.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.nav.Routes
import com.bibley.core.ui.nav.Tab

/** The web dock's tabs, same order and names (bibley-features.js .fx-dock; More = the header's ⋮ menu). */
val BibleyTabs = listOf(
    Tab(Routes.TODAY, "Today", WebIcons.Today),
    Tab(Routes.SCROLL, "Scroll", WebIcons.Scroll),
    Tab(Routes.MY_BIBLE, "My Bible", WebIcons.MyBible),
    Tab(Routes.FELLOWSHIP, "Fellowship", WebIcons.Fellowship),
    Tab(Routes.PLANS, "Plans", WebIcons.Plans),
    Tab(Routes.NOTES, "Notes", WebIcons.Notes),
    Tab(Routes.MORE, "More", WebIcons.More),
)

/** The reader puts its previous/next chapter actions here while it is on screen; the dock draws them as two circles. */
object DockArrows {
    var chapter by mutableStateOf<Pair<() -> Unit, () -> Unit>?>(null)
    var canPrev by mutableStateOf(true)
    var canNext by mutableStateOf(true)
}

/** What the bottom bar is showing, so More can list what is not on it. */
object DockShown {
    var tabs by mutableStateOf<Set<String>?>(null)
    var overflow by mutableStateOf<Set<String>>(emptySet())
}

@Composable
private fun DockArrow(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, enabled: Boolean, onClick: () -> Unit) {
    val c = Bibley.colors
    Box(Modifier.size(width = 32.dp, height = 48.dp).clip(RoundedCornerShape(12.dp)).clickable(enabled = enabled, role = Role.Button, onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = label, tint = c.gold.copy(alpha = if (enabled) 1f else 0.3f), modifier = Modifier.size(22.dp))
    }
}

@Composable
fun BibleyBottomBar(selected: String?, onSelect: (String) -> Unit, tabs: List<Tab> = BibleyTabs, badges: Map<String, Int> = emptyMap(), showLabels: Boolean = true) {
    val c = Bibley.colors
    // The website's dock depends on width: a narrow phone (or large text) keeps Notes under More.
    val narrow = LocalConfiguration.current.screenWidthDp < 400 || LocalDensity.current.fontScale > 1.15f
    val shown = if (narrow && tabs.size > 6) tabs.filter { it.route != Routes.NOTES } else tabs
    SideEffect { DockShown.tabs = shown.map { it.route }.toSet() }
    // The website's pager: a flat bar with a hairline on top, arrows at the ends and the tabs between.
    val arrows = DockArrows.chapter
    Column(Modifier.fillMaxWidth().background(c.header)) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(c.border))
        Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            if (arrows != null) DockArrow(WebIcons.Previous, "Previous chapter", DockArrows.canPrev, arrows.first)
            val measurer = rememberTextMeasurer()
            val density = LocalDensity.current
            val labelStyle = TextStyle(fontSize = 10.sp, lineHeight = 10.sp, fontFamily = BibleyFonts.SourceSerif)
            BoxWithConstraints(Modifier.weight(1f)) {
                // Each tab takes at least its label (44 dp or more) and shares what is left equally, as the web's dock does.
                val least = shown.map { t ->
                    val w = if (showLabels) with(density) { measurer.measure(t.label, labelStyle, maxLines = 1, softWrap = false).size.width.toDp() } else 0.dp
                    maxOf(44.dp, w + 4.dp)
                }
                val extra = (maxWidth - least.fold(0.dp) { a, w -> a + w }) / shown.size.coerceAtLeast(1)
                Row {
                    shown.forEachIndexed { i, t ->
                        val on = t.route == selected
                        Box(
                            Modifier.width((least[i] + extra).coerceAtLeast(0.dp)).height(48.dp).clip(RoundedCornerShape(12.dp))
                                .background(if (on) c.pill else Color.Transparent).clickable(role = Role.Tab) { onSelect(t.route) },
                            contentAlignment = Alignment.Center,
                        ) {
                            Column(Modifier.padding(top = 2.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                Box {
                                    Icon(t.icon, contentDescription = t.label, tint = c.gold, modifier = Modifier.size(21.dp))
                                    TabBadge(badges[t.route] ?: 0, Modifier.align(Alignment.TopEnd).offset(x = 10.dp, y = (-6).dp))
                                }
                                if (showLabels) Text(t.label, color = if (on) c.ink else c.inkSoft, style = labelStyle, maxLines = 1, softWrap = false,
                                    overflow = TextOverflow.Visible, modifier = Modifier.padding(top = 3.dp))
                            }
                        }
                    }
                }
            }
            if (arrows != null) DockArrow(WebIcons.Next, "Next chapter", DockArrows.canNext, arrows.second)
        }
    }
}

/** The web dock's red count (.bf-dockn): 16 dp pill, "99+" above 99. */
@Composable
private fun TabBadge(n: Int, modifier: Modifier) {
    if (n <= 0) return
    val c = Bibley.colors
    Box(
        modifier.heightIn(min = 16.dp).widthIn(min = 16.dp).clip(RoundedCornerShape(16.dp)).background(c.gold).padding(horizontal = 4.dp)
            .semantics { contentDescription = "$n unread" },
        contentAlignment = Alignment.Center,
    ) { Text(if (n > 99) "99+" else n.toString(), color = c.onGold, fontSize = 10.sp, fontWeight = FontWeight.Bold, lineHeight = 16.sp) }
}
