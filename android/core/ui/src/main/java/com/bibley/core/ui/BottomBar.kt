package com.bibley.core.ui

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
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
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

@Composable
fun BibleyBottomBar(selected: String?, onSelect: (String) -> Unit, tabs: List<Tab> = BibleyTabs, badges: Map<String, Int> = emptyMap(), showLabels: Boolean = true) {
    val c = Bibley.colors
    Column(Modifier.fillMaxWidth().background(c.background)) {
        HorizontalDivider(color = c.border, thickness = 1.dp)
        Row(Modifier.fillMaxWidth().height(58.dp).padding(horizontal = 2.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
            tabs.forEach { t ->
                val on = t.route == selected
                val tint = if (on) c.gold else c.inkSoft
                Box(
                    Modifier.weight(1f).height(58.dp).clickable(role = Role.Tab) { onSelect(t.route) },
                    contentAlignment = Alignment.Center,
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Box {
                            Icon(t.icon, contentDescription = t.label, tint = tint, modifier = Modifier.size(20.dp))
                            TabBadge(badges[t.route] ?: 0, Modifier.align(Alignment.TopEnd).offset(x = 10.dp, y = (-6).dp))
                        }
                        if (showLabels) Text(t.label, color = tint, fontSize = 10.5.sp, maxLines = 1, overflow = TextOverflow.Clip,
                            fontFamily = BibleyFonts.SourceSerif, modifier = Modifier.padding(top = 3.dp))
                    }
                }
            }
        }
    }
}

/** The web dock's red count (.bf-dockn): 16 dp pill, "99+" above 99. */
@Composable
private fun TabBadge(n: Int, modifier: Modifier) {
    if (n <= 0) return
    Box(
        modifier.heightIn(min = 16.dp).widthIn(min = 16.dp).clip(RoundedCornerShape(8.dp)).background(Color(0xFFE5484D)).padding(horizontal = 4.dp)
            .semantics { contentDescription = "$n unread" },
        contentAlignment = Alignment.Center,
    ) { Text(if (n > 99) "99+" else n.toString(), color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold, lineHeight = 16.sp) }
}
