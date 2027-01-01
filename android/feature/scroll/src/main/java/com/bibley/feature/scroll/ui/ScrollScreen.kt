package com.bibley.feature.scroll.ui

import android.content.Context
import android.content.Intent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.scroll.ScrollCard
import com.bibley.feature.scroll.ScrollController
import com.bibley.feature.scroll.ScrollFilter
import com.bibley.feature.scroll.ScrollItem
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val LikeRed = Color(0xFFD9534F)

private class Actions(
    val explain: (ScrollItem) -> Unit,
    val like: (ScrollItem, Boolean) -> Unit,
    val mark: (ScrollItem) -> Unit,
    val share: (ScrollItem) -> Unit,
    val copy: (ScrollItem) -> Unit,
)

@Composable
fun ScrollScreen(nav: Navigator, controller: ScrollController) {
    val c = Bibley.colors
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()
    val liked by controller.store.likedKeys().collectAsState(emptySet())
    val marked by controller.store.markedKeys().collectAsState(emptySet())
    var toast by remember { mutableStateOf<String?>(null) }
    var toastId by remember { mutableIntStateOf(0) }
    var likedOpen by remember { mutableStateOf(false) }
    fun say(message: String) { toast = message; toastId++ }

    LaunchedEffect(controller) { controller.open() }
    val filter = controller.filter
    val deck = controller.deck(filter)
    LaunchedEffect(toastId) { if (toast != null) { delay(1800); toast = null } }

    val actions = Actions(
        explain = { nav.openWeb(controller.explainScript(it)) },
        like = { item, force -> scope.launch { controller.store.toggleLike(item, force) } },
        mark = { item -> scope.launch { say(if (controller.store.toggleMark(item)) "Bookmarked" else "Bookmark removed") } },
        share = { item ->
            if (!share(context, item.ref, controller.quote(item))) {
                clipboard.setText(AnnotatedString(controller.quote(item))); say("Copied to share")
            }
        },
        copy = { clipboard.setText(AnnotatedString(controller.quote(it))); say("Copied") },
    )

    Box(Modifier.fillMaxSize().background(c.background)) {
        key(filter, deck.generation) {
            val pager = rememberPagerState(initialPage = deck.page) { deck.cards.size }
            LaunchedEffect(pager, deck.cards.size) {
                snapshotFlow { pager.currentPage }.collect { controller.show(it, filter) }
            }
            VerticalPager(state = pager, modifier = Modifier.fillMaxSize().testTag("scroll-feed")) { index ->
                val card = deck.cards[index]
                val item = card.item
                VerseCard(card, item != null && item.key in liked, item != null && item.key in marked, controller.versionName, actions)
            }
        }
        if (filter == ScrollFilter.LIKED && deck.cards.isEmpty()) {
            Text("Verses you like show up here.", Modifier.align(Alignment.Center).padding(horizontal = 24.dp), color = c.inkSoft, fontSize = 15.sp)
        }
        Column(Modifier.fillMaxWidth().background(Brush.verticalGradient(0.8f to c.background, 1f to c.background.copy(alpha = 0f)))) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            HeaderButton(ScrollIcons.Back, "Back") { nav.back() }
            Text("Scroll", Modifier.weight(1f).padding(start = 6.dp), color = c.gold, fontFamily = BibleyFonts.Fraunces, fontSize = 19.sp)
            Text(
                controller.versionName(controller.version).uppercase(), color = c.inkSoft, fontSize = 11.sp, fontWeight = FontWeight.SemiBold,
                letterSpacing = 0.9.sp, lineHeight = 14.sp,
                modifier = Modifier.border(1.dp, c.border, CircleShape).padding(horizontal = 10.dp, vertical = 5.dp),
            )
            Spacer(Modifier.width(6.dp))
            HeaderButton(ScrollIcons.Heart, "Liked verses") { likedOpen = true }
        }
        FilterChips(filter) { next -> scope.launch { controller.select(next) } }
        }
        // The web opens Liked verses as a sheet over Scroll.
        if (likedOpen) LikedSheet(nav, controller) {
            likedOpen = false
            if (controller.filter == ScrollFilter.LIKED) scope.launch { controller.select(ScrollFilter.LIKED) }
        }
        toast?.let {
            Surface(
                Modifier.align(Alignment.BottomCenter).padding(bottom = 20.dp), shape = RoundedCornerShape(22.dp), color = c.surface,
                border = BorderStroke(1.dp, c.border), shadowElevation = 6.dp,
            ) { Text(it, Modifier.padding(horizontal = 16.dp, vertical = 10.dp), color = c.ink, fontSize = 14.sp) }
        }
    }
}

/** Design spec 4.8: pill filter chips across the top; the picked one is solid. */
@Composable
private fun FilterChips(selected: ScrollFilter, onSelect: (ScrollFilter) -> Unit) {
    val c = Bibley.colors
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 10.dp).selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        ScrollFilter.entries.forEach { f ->
            val on = f == selected
            Box(
                Modifier.height(36.dp).clip(CircleShape).background(if (on) c.action else c.pill)
                    .border(1.dp, if (on) c.actionRing else c.pillLine, CircleShape)
                    .selectable(selected = on, role = Role.Tab) { onSelect(f) }.testTag("chip-" + f.name).padding(horizontal = 16.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    f.label, color = if (on) c.onAction else c.ink, fontFamily = BibleyFonts.Sans, fontSize = 13.sp, lineHeight = 16.sp,
                    fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1,
                )
            }
        }
    }
}

@Composable
internal fun HeaderButton(icon: ImageVector, label: String, onClick: () -> Unit) {
    Box(
        Modifier.size(48.dp).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, contentDescription = null, tint = Bibley.colors.ink, modifier = Modifier.size(22.dp)) }
}

@Composable
private fun VerseCard(card: ScrollCard, liked: Boolean, marked: Boolean, versionName: (String) -> String, actions: Actions) {
    val c = Bibley.colors
    val item = card.item
    var burst by remember(card) { mutableIntStateOf(0) }
    Box(
        Modifier.fillMaxSize().pointerInput(item) {
            if (item != null) detectTapGestures(onDoubleTap = { actions.like(item, true); burst++ })
        },
    ) {
        if (item == null) {
            Column(Modifier.align(Alignment.CenterStart).padding(start = 24.dp, end = 74.dp)) {
                if (card.failed) Text("Couldn't load this verse. Check your connection.", color = c.inkSoft, fontSize = 15.sp)
                else listOf(1f, 1f, 1f, 0.55f).forEach {
                    Box(Modifier.padding(vertical = 6.dp).fillMaxWidth(it).height(24.dp).background(c.ink.copy(alpha = 0.07f), RoundedCornerShape(10.dp)))
                }
            }
            return@Box
        }
        Box(Modifier.fillMaxSize().padding(top = 112.dp, bottom = 16.dp), contentAlignment = Alignment.CenterStart) {
            Column(Modifier.verticalScroll(rememberScrollState()).fillMaxWidth().padding(start = 24.dp, end = 74.dp)) {
                if (item.wisdom) {
                    Text(
                        "DAILY WISDOM", color = c.gold, fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.5.sp, lineHeight = 14.sp,
                        modifier = Modifier.border(1.dp, c.border, CircleShape).padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                    Spacer(Modifier.height(18.dp))
                }
                val size = item.text.length.let { if (it < 110) 28f else if (it < 200) 24f else if (it < 320) 20.5f else 17.5f }
                Text(item.text, color = c.ink, fontFamily = BibleyFonts.SourceSerif, fontSize = size.sp, lineHeight = (size * 1.42f).sp)
                Row(Modifier.padding(top = 20.dp)) {
                    Text(item.ref, Modifier.alignByBaseline(), color = c.gold, fontFamily = BibleyFonts.Fraunces, fontSize = 17.sp)
                    Spacer(Modifier.width(10.dp))
                    Text(versionName(item.version).uppercase(), Modifier.alignByBaseline(), color = c.inkSoft, fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold)
                }
                if (!item.note.isNullOrEmpty()) {
                    Text(
                        item.note, color = c.inkSoft, fontSize = 14.5.sp, lineHeight = 22.sp,
                        modifier = Modifier.padding(top = 16.dp).fillMaxWidth().background(c.gold.copy(alpha = 0.04f), RoundedCornerShape(22.dp))
                            .border(1.dp, c.border, RoundedCornerShape(22.dp)).padding(horizontal = 12.dp, vertical = 10.dp),
                    )
                }
            }
        }
        Column(Modifier.align(Alignment.BottomEnd).padding(end = 8.dp, bottom = 48.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            RailButton(ScrollIcons.Explain, "Explain", "Explain") { actions.explain(item) }
            RailButton(
                if (liked) ScrollIcons.HeartFilled else ScrollIcons.Heart, if (liked) "Liked" else "Like", "Like",
                on = liked, tint = if (liked) LikeRed else null,
            ) { if (!liked) burst++; actions.like(item, false) }
            RailButton(
                if (marked) ScrollIcons.BookmarkFilled else ScrollIcons.Bookmark, if (marked) "Saved" else "Save", "Bookmark",
                on = marked, tint = if (marked) c.gold else null,
            ) { actions.mark(item) }
            RailButton(ScrollIcons.Share, "Share", "Share") { actions.share(item) }
            RailButton(ScrollIcons.Copy, "Copy", "Copy") { actions.copy(item) }
        }
        if (burst > 0) Burst(burst, Modifier.align(Alignment.Center))
    }
}

@Composable
private fun RailButton(icon: ImageVector, label: String, description: String, on: Boolean = false, tint: Color? = null, onClick: () -> Unit) {
    val c = Bibley.colors
    Column(
        Modifier.width(56.dp).clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = description; stateDescription = label },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            Modifier.size(44.dp).background(c.ink.copy(alpha = 0.05f), CircleShape).border(1.dp, c.border, CircleShape),
            contentAlignment = Alignment.Center,
        ) { Icon(icon, contentDescription = null, tint = tint ?: c.ink, modifier = Modifier.size(22.dp)) }
        Spacer(Modifier.height(4.dp))
        Text(label, color = if (on) c.gold else c.inkSoft, fontSize = 10.5.sp, lineHeight = 13.sp)
    }
}

/** The web's heart pop (bscPop, 0.7 s). */
@Composable
private fun Burst(trigger: Int, modifier: Modifier) {
    val t = remember { Animatable(0f) }
    LaunchedEffect(trigger) { t.snapTo(0f); t.animateTo(1f, tween(700, easing = LinearEasing)) }
    val p = t.value
    if (p >= 1f) return
    Icon(
        ScrollIcons.HeartFilled, contentDescription = null, tint = LikeRed,
        modifier = modifier.size(84.dp).graphicsLayer {
            val scale = if (p < 0.3f) 0.4f + (p / 0.3f) * 0.65f else 1.05f - ((p - 0.3f) / 0.7f) * 0.1f
            scaleX = scale; scaleY = scale
            alpha = if (p < 0.3f) 1f else 1f - (p - 0.3f) / 0.7f
        },
    )
}

private fun share(context: Context, title: String, text: String): Boolean = runCatching {
    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, text)
    context.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}.isSuccess
