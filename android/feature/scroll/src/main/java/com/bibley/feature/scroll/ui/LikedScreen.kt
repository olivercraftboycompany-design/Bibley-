package com.bibley.feature.scroll.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.text.font.FontWeight
import com.bibley.core.ui.BibleyIconButton
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.scroll.ScrollController
import kotlinx.coroutines.launch

/** The route behind the More menu's "Liked verses": the same sheet the web shows. */
@Composable
fun LikedScreen(nav: Navigator, controller: ScrollController) {
    Box(Modifier.fillMaxSize().background(Bibley.colors.background))
    LikedSheet(nav, controller) { nav.back() }
}

/** The web's "Liked verses" bottom sheet: newest first; tap a verse to read it, X to remove it. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LikedSheet(nav: Navigator, controller: ScrollController, onDismiss: () -> Unit) {
    val c = Bibley.colors
    val scope = rememberCoroutineScope()
    val items by remember(controller) { controller.store.liked() }.collectAsState(null)
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        containerColor = c.float,
        dragHandle = { Box(Modifier.padding(top = 10.dp).width(36.dp).height(4.dp).background(c.border, CircleShape)) },
    ) {
        Column(Modifier.fillMaxWidth().padding(bottom = 16.dp)) {
            Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 16.dp, top = 12.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Liked verses", Modifier.weight(1f), color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
                BibleyIconButton(BibleyIcons.Close, "Close", onDismiss, size = 36.dp)
            }
            val list = items ?: return@Column
            if (list.isEmpty()) {
                Text("Verses you like show up here.", Modifier.padding(horizontal = 20.dp, vertical = 16.dp), color = c.inkSoft, fontSize = 15.sp)
                return@Column
            }
            LazyColumn(Modifier.fillMaxWidth()) {
                items(list, key = { it.key }) { x ->
                    Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp)) {
                        Column(
                            Modifier.weight(1f).clickable(role = Role.Button) {
                                val b = x.bookIdx
                                val ch = x.chapter
                                if (b != null && ch != null && b in Books.all.indices) {
                                    scope.launch { nav.open(Routes.READER, controller.jumpArgs(b, ch, x.verseNum, x.ref)) }
                                }
                            }.padding(vertical = 12.dp),
                        ) {
                            Text(x.ref, color = c.gold, fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp)
                            Text(x.text, color = c.inkSoft, fontSize = 14.sp, lineHeight = 20.sp, maxLines = 2, overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(top = 4.dp))
                        }
                        Box(
                            Modifier.size(48.dp).clickable(role = Role.Button) { scope.launch { controller.store.removeLike(x.key) } }
                                .semantics { contentDescription = "Remove " + x.ref },
                            contentAlignment = Alignment.Center,
                        ) { Icon(ScrollIcons.Remove, contentDescription = null, tint = c.inkSoft, modifier = Modifier.size(18.dp)) }
                    }
                    HorizontalDivider(color = c.border)
                }
            }
        }
    }
}
