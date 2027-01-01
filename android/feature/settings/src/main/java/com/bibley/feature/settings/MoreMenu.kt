package com.bibley.feature.settings

import androidx.compose.foundation.background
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.LocalSheetClose
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.vector.ImageVector
import com.bibley.core.model.store.AppSettings
import com.bibley.core.ui.DockShown
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes

/**
 * The More tab, showing what the website's More shows: Writings, Progress, Settings and the link to choose the bottom-bar
 * tabs; Notes only when the bar has no room for it. Everything else is in the reader's 3-dot menu.
 */
internal data class MoreItem(val key: String, val label: String, val icon: ImageVector, val route: String)

/** [tabs] is what the bottom bar is showing (null if it is not known); [overflow] the tabs that did not fit in it. */
internal fun moreItems(s: AppSettings, tabs: Set<String>?, overflow: Set<String>): List<MoreItem> {
    fun spilled(route: String) = route in overflow && (tabs == null || route !in tabs)
    return listOfNotNull(
        MoreItem("mybible", "My Bible", SIcons.Bookmark, Routes.MY_BIBLE).takeIf { spilled(Routes.MY_BIBLE) },
        MoreItem("fellowship", "Fellowship", SIcons.Chat, Routes.FELLOWSHIP).takeIf { spilled(Routes.FELLOWSHIP) },
        MoreItem("plans", "Plans", SIcons.Flame, Routes.PLANS).takeIf { spilled(Routes.PLANS) },
        MoreItem("notes", "Notes", SIcons.Notes, Routes.NOTES).takeIf { tabs == null || Routes.NOTES !in tabs },
        MoreItem("writings", "Writings", BibleyIcons.Writings, Routes.WRITINGS),
        MoreItem("progress", "Progress", BibleyIcons.Progress, Routes.PROGRESS).takeIf { s.progressOn },
        MoreItem("set", "Settings", SIcons.Gear, SettingsRoutes.HOME),
    )
}

/** A short sheet as on the website and in the mockups: title and X, one pill row each, then the Potter's Wheel pill. */
@Composable
internal fun MoreMenu(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    val close = LocalSheetClose.current ?: { nav.back(); Unit }
    Column(Modifier.fillMaxWidth().background(col.background).verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 20.dp)) {
        Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("More", style = MaterialTheme.typography.titleMedium.copy(fontSize = 19.sp, fontWeight = FontWeight.Normal), modifier = Modifier.weight(1f).padding(start = 4.dp))
            Box(Modifier.size(40.dp).clip(CircleShape).background(col.pill).clickable(role = Role.Button, onClick = close)
                .semantics { contentDescription = "Close" }, contentAlignment = Alignment.Center) {
                Icon(SIcons.Close, null, tint = col.ink, modifier = Modifier.size(20.dp))
            }
        }
        moreItems(s, DockShown.tabs, DockShown.overflow).forEach { item ->
            Row(Modifier.fillMaxWidth().padding(bottom = 8.dp).heightIn(min = 58.dp).clip(CircleShape).background(col.surface)
                .clickable(role = Role.Button) { nav.open(item.route) }.padding(horizontal = 22.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(item.icon, null, tint = col.gold, modifier = Modifier.size(20.dp))
                Text(item.label, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 16.sp), color = col.ink, modifier = Modifier.padding(start = 18.dp))
            }
        }
        Spacer(Modifier.height(8.dp))
        BlockButton("Choose bottom-bar tabs in The Potter\u2019s Wheel", primary = true) { nav.open(SettingsRoutes.HOME_LAYOUT) }
    }
}
