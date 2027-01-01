package com.bibley.core.ui

import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.draw.rotate
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.material3.LocalTextStyle
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Surface
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.nav.Routes
import com.bibley.core.ui.nav.Tab

/** The web dock's tabs, same order and names (bibley-features.js .fx-dock; More = the header's ⋮ menu). */
val BibleyTabs = listOf(
    Tab(Routes.TODAY, "Today", BibleyIcons.Today),
    Tab(Routes.SCROLL, "Scroll", BibleyIcons.Scroll),
    Tab(Routes.MY_BIBLE, "My Bible", BibleyIcons.Bookmark),
    Tab(Routes.FELLOWSHIP, "Fellowship", BibleyIcons.Fellowship),
    Tab(Routes.PLANS, "Plans", BibleyIcons.Flame),
    Tab(Routes.NOTES, "Notes", BibleyIcons.Notes),
    Tab(Routes.MORE, "More", BibleyIcons.More),
)

/** The reader puts its previous/next chapter actions here while it is on screen; the dock draws them as two circles. */
object DockArrows {
    var chapter by mutableStateOf<Pair<() -> Unit, () -> Unit>?>(null)
}

/** What the bottom bar is showing, so More can list what is not on it. */
object DockShown {
    var tabs by mutableStateOf<Set<String>?>(null)
    var overflow by mutableStateOf<Set<String>>(emptySet())
}

@Composable
private fun DockArrow(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, turn: Float, onClick: () -> Unit) {
    val c = Bibley.colors
    Surface(Modifier.size(40.dp), shape = CircleShape, color = c.float, border = BorderStroke(1.dp, c.pillLine), shadowElevation = 6.dp) {
        Box(Modifier.clickable(role = Role.Button, onClick = onClick), contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = label, tint = c.ink, modifier = Modifier.size(20.dp).rotate(turn))
        }
    }
}

@Composable
fun BibleyBottomBar(selected: String?, onSelect: (String) -> Unit, tabs: List<Tab> = BibleyTabs, badges: Map<String, Int> = emptyMap(), showLabels: Boolean = true) {
    val c = Bibley.colors
    // The website's dock depends on width: a narrow phone (or large text) keeps Notes under More.
    val narrow = LocalConfiguration.current.screenWidthDp < 400 || LocalDensity.current.fontScale > 1.15f
    val shown = if (narrow && tabs.size > 6) tabs.filter { it.route != Routes.NOTES } else tabs
    SideEffect { DockShown.tabs = shown.map { it.route }.toSet() }
    // Ember: one floating pill, no bar behind it; the selected tab is a filled pill.
    val arrows = DockArrows.chapter
    Row(Modifier.fillMaxWidth().background(c.background).padding(start = 6.dp, end = 6.dp, top = 4.dp, bottom = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically) {
        if (arrows != null) DockArrow(BibleyIcons.Back, "Previous chapter", 0f, arrows.first)
        Surface(Modifier.weight(1f, fill = false).widthIn(max = 720.dp).fillMaxWidth(), shape = CircleShape, color = c.float, border = BorderStroke(1.dp, c.pillLine), shadowElevation = 6.dp) {
            // Labels shrink together until the longest fits its tab, whatever the screen, font or display size.
            val measurer = rememberTextMeasurer()
            val density = LocalDensity.current
            val base = LocalTextStyle.current.merge(TextStyle(fontSize = 9.5.sp, letterSpacing = (-0.2).sp, fontFamily = BibleyFonts.SourceSerif))
            BoxWithConstraints(Modifier.padding(horizontal = 5.dp, vertical = 4.dp)) {
                val room = constraints.maxWidth.toFloat() / shown.size.coerceAtLeast(1) - with(density) { 5.dp.toPx() }
                val widest = shown.maxOfOrNull { measurer.measure(it.label, base, maxLines = 1, softWrap = false).size.width } ?: 0
                val fit = if (widest > room && widest > 0) room / widest else 1f
                val labelStyle = base.copy(fontSize = base.fontSize * fit, letterSpacing = base.letterSpacing * fit)
                Row(horizontalArrangement = Arrangement.SpaceEvenly) {
                    shown.forEach { t ->
                        val on = t.route == selected
                        val tint = if (on) c.onAction else if (c.isDark) c.inkSoft else c.ink
                        // Plans carries the web's amber flame.
                        val iconTint = if (on) tint else if (c.isDark) c.gold else if (t.route == Routes.PLANS) c.amber else tint
                        Box(
                            // Background by shape, no clip: a round clip cut the ends off long labels.
                            Modifier.weight(1f).height(52.dp).background(if (on) c.action else Color.Transparent, RoundedCornerShape(24.dp))
                                .clickable(role = Role.Tab) { onSelect(t.route) },
                            contentAlignment = Alignment.Center,
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box {
                                    Icon(t.icon, contentDescription = t.label, tint = iconTint, modifier = Modifier.size(20.dp))
                                    TabBadge(badges[t.route] ?: 0, Modifier.align(Alignment.TopEnd).offset(x = 10.dp, y = (-6).dp))
                                }
                                if (showLabels) Text(t.label, color = tint, style = labelStyle, maxLines = 1, softWrap = false,
                                    overflow = TextOverflow.Visible, modifier = Modifier.padding(top = 3.dp))
                            }
                        }
                    }
                }
            }
        }
        if (arrows != null) DockArrow(BibleyIcons.Chevron, "Next chapter", 0f, arrows.second)
    }
}

/** The web dock's red count (.bf-dockn): 16 dp pill, "99+" above 99. */
@Composable
private fun TabBadge(n: Int, modifier: Modifier) {
    if (n <= 0) return
    val c = Bibley.colors
    Box(
        modifier.heightIn(min = 16.dp).widthIn(min = 16.dp).clip(RoundedCornerShape(16.dp)).background(if (c.isDark) c.gold else Color(0xFFE5484D)).padding(horizontal = 4.dp)
            .semantics { contentDescription = "$n unread" },
        contentAlignment = Alignment.Center,
    ) { Text(if (n > 99) "99+" else n.toString(), color = if (c.isDark) c.onGold else Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold, lineHeight = 16.sp) }
}
