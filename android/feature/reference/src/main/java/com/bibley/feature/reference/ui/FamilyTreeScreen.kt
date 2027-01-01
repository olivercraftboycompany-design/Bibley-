package com.bibley.feature.reference.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.RefRoutes
import com.bibley.feature.reference.data.FamilyTree
import com.bibley.feature.reference.data.FamilyTree.Companion.NH
import com.bibley.feature.reference.data.FamilyTree.Companion.NW
import com.bibley.feature.reference.data.VerseRef
import com.bibley.feature.reference.refGraph

private val LUKE_BLUE = Color(0xFF93ABD0)

/** Family tree (bibley-family.js): pan and pinch the tree, tap a person for their father, children and verses. */
@Composable
fun FamilyTreeScreen(nav: Navigator, focus: String?) {
    val g = refGraph()
    val tree = g.family
    var finding by remember { mutableStateOf(false) }
    var findQ by remember { mutableStateOf("") }
    var person by remember { mutableStateOf<FamilyTree.Person?>(null) }
    var notFound by remember { mutableStateOf<String?>(null) }
    var centerOn by remember { mutableStateOf(focus?.takeIf { tree.pos.containsKey(it) } ?: "adam") }
    var hit by remember { mutableStateOf(focus) }
    RefScreen("Family tree", nav, actions = { HeadButton(BibleyIcons.Search, "Find a person") { finding = !finding } }) {
        if (finding) Row(Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
            SearchBox(findQ, "Type a name, for example Boaz, Josiah or Enoch.", { findQ = it; notFound = null }, Modifier.weight(1f))
            Spacer(Modifier.width(8.dp))
            RefButton("Find", primary = true) {
                val n = tree.find(findQ)
                if (n == null) notFound = "\u201c$findQ\u201d isn't in this tree" else { centerOn = n.id; hit = n.id; finding = false; findQ = "" }
            }
        }
        notFound?.let { Muted(it, Modifier.padding(horizontal = 14.dp)) }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            TreeCanvas(tree, centerOn, hit, zoomToFocus = focus != null) { person = it; hit = it.id }
            Legend(Modifier.align(Alignment.BottomStart).padding(10.dp))
            person?.let { p ->
                PersonSheet(tree, p, Modifier.align(Alignment.BottomCenter), onClose = { person = null },
                    onPerson = { id -> centerOn = id; hit = id; person = tree.people[id] },
                    onVerse = { r -> openVerse(g, nav, r) },
                    onDict = { nav.open(RefRoutes.DICTIONARY_ENTRY, mapOf("term" to p.name)) })
            }
        }
    }
}

@Composable
private fun TreeCanvas(tree: FamilyTree, centerOn: String, hit: String?, zoomToFocus: Boolean, onTap: (FamilyTree.Person) -> Unit) {
    val c = Bibley.colors
    val density = LocalDensity.current.density
    val measurer = rememberTextMeasurer()
    BoxWithConstraints(Modifier.fillMaxSize().background(c.background)) {
        val vw = constraints.maxWidth.toFloat()
        val vh = constraints.maxHeight.toFloat()
        // s = tree units → px. The web starts at 0.85 (in CSS px), centred on Adam.
        var s by remember { mutableFloatStateOf(0.85f * density) }
        var tx by remember { mutableFloatStateOf(0f) }
        var ty by remember { mutableFloatStateOf(0f) }
        fun clamp() {
            tx = tx.coerceIn(vw * 0.5f - tree.width * s, vw * 0.5f)
            ty = ty.coerceIn(vh * 0.5f - tree.height * s, vh * 0.5f)
        }
        fun zoomAt(f: Float, cx: Float, cy: Float) {
            val ns = (s * f).coerceIn(0.12f * density, 2.5f * density)
            tx = cx - (cx - tx) * (ns / s); ty = cy - (cy - ty) * (ns / s); s = ns; clamp()
        }
        LaunchedEffect(centerOn, vw, vh) {
            val p = tree.pos[centerOn] ?: return@LaunchedEffect
            if (zoomToFocus || centerOn != "adam") s = maxOf(s, 0.9f * density)
            tx = vw / 2 - (p.x + NW / 2) * s; ty = vh / 3 - (p.y + NH / 2) * s; clamp()
        }
        val nodeText = TextStyle(fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp, color = c.ink)
        Canvas(
            Modifier.fillMaxSize()
                .pointerInput(tree) { detectTransformGestures { centroid, pan, zoom, _ -> tx += pan.x; ty += pan.y; if (zoom != 1f) zoomAt(zoom, centroid.x, centroid.y) else clamp() } }
                .pointerInput(tree) { detectTapGestures { o -> tree.at((o.x - tx) / s, (o.y - ty) / s)?.let(onTap) } },
        ) {
            withTransform({ translate(tx, ty); scale(s, s, Offset.Zero) }) {
                tree.edges.forEach { e ->
                    val path = Path().apply {
                        moveTo(e.from.x, e.from.y)
                        when (e.style) {
                            "e", "b" -> { val my = (e.from.y + e.to.y) / 2; lineTo(e.from.x, my); lineTo(e.to.x, my); lineTo(e.to.x, e.to.y) }
                            else -> if (e.from.y == e.to.y) lineTo(e.to.x, e.to.y) else { lineTo(e.from.x, e.to.y); lineTo(e.to.x, e.to.y) }
                        }
                    }
                    val alpha = when (e.style) { "b" -> 0.25f; "e" -> 0.55f; else -> 0.5f }
                    val dash = when (e.style) { "d" -> PathEffect.dashPathEffect(floatArrayOf(6f, 6f)); "w" -> PathEffect.dashPathEffect(floatArrayOf(2f, 5f)); else -> null }
                    drawPath(path, c.gold.copy(alpha = alpha), style = Stroke(2f, pathEffect = dash))
                }
                tree.people.values.forEach { n ->
                    val p = tree.pos[n.id] ?: return@forEach
                    val tl = Offset(p.x, p.y)
                    val jesus = n.kind == "j"
                    drawRoundRect(if (jesus) c.gold else c.surface, tl, Size(NW, NH), CornerRadius(11f))
                    val strokeColor = when (n.kind) { "l" -> LUKE_BLUE.copy(alpha = 0.7f); "b" -> c.gold.copy(alpha = 0.25f); else -> c.gold.copy(alpha = if (jesus) 1f else 0.6f) }
                    val w = if (hit == n.id) 3f else 1.4f
                    drawRoundRect(if (hit == n.id) c.gold else strokeColor, tl, Size(NW, NH), CornerRadius(11f),
                        style = Stroke(w, pathEffect = if (n.kind == "w") PathEffect.dashPathEffect(floatArrayOf(3f, 3f)) else null))
                    val style = when (n.kind) {
                        "b" -> nodeText.copy(color = c.inkSoft, fontSize = 13.sp)
                        "j" -> nodeText.copy(color = c.background, fontWeight = FontWeight.SemiBold)
                        else -> nodeText
                    }
                    // Text is laid out at 1 px per sp in tree units, so it scales with the tree like the web's SVG.
                    val layout = measurer.measure(n.name, style.copy(fontSize = style.fontSize / density), maxLines = 1, overflow = TextOverflow.Ellipsis,
                        constraints = androidx.compose.ui.unit.Constraints(maxWidth = (NW - 8).toInt()))
                    drawText(layout, topLeft = Offset(p.x + (NW - layout.size.width) / 2, p.y + (NH - layout.size.height) / 2))
                }
            }
        }
        Column(Modifier.align(Alignment.TopEnd).padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            ZoomButton("+") { zoomAt(1.3f, vw / 2, vh / 2) }
            ZoomButton("\u2212") { zoomAt(1 / 1.3f, vw / 2, vh / 2) }
            ZoomButton("Fit") { s = minOf(vw / tree.width, vh / tree.height); tx = (vw - tree.width * s) / 2; ty = 10f }
        }
    }
}

@Composable
private fun ZoomButton(label: String, onClick: () -> Unit) {
    val c = Bibley.colors
    Box(Modifier.size(40.dp).background(c.surface, RoundedCornerShape(22.dp)).border(1.dp, c.border, RoundedCornerShape(22.dp))
        .pointerInput(Unit) { detectTapGestures { onClick() } }, contentAlignment = Alignment.Center) {
        Text(label, fontFamily = BibleyFonts.Fraunces, fontSize = if (label.length == 1) 20.sp else 14.sp, color = c.gold)
    }
}

@Composable
private fun Legend(modifier: Modifier) {
    val c = Bibley.colors
    Column(modifier.background(c.surface, RoundedCornerShape(20.dp)).border(1.dp, c.border, RoundedCornerShape(20.dp)).padding(horizontal = 9.dp, vertical = 6.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)) {
        listOf(Triple(c.gold, "Line to Jesus", 1f), Triple(LUKE_BLUE, "Luke 3 (through Nathan)", 1f), Triple(c.gold, "Brothers", 0.4f)).forEach { (col, label, a) ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(14.dp, 9.dp).border(1.5.dp, col.copy(alpha = a), RoundedCornerShape(3.dp)))
                Spacer(Modifier.width(6.dp))
                Text(label, fontSize = 11.5.sp, color = c.inkSoft)
            }
        }
    }
}

@Composable
private fun PersonSheet(tree: FamilyTree, n: FamilyTree.Person, modifier: Modifier, onClose: () -> Unit, onPerson: (String) -> Unit, onVerse: (VerseRef) -> Unit, onDict: () -> Unit) {
    val c = Bibley.colors
    Column(
        modifier.fillMaxWidth().heightIn(max = 420.dp).background(c.surface, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
            .border(1.dp, c.border, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).navigationBarsPadding().verticalScroll(rememberScrollState()).padding(16.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(n.name, Modifier.weight(1f), style = MaterialTheme.typography.headlineSmall)
            HeadButton(BibleyIcons.Close, "Close", onClose)
        }
        if (n.note.isNotEmpty()) Text(n.note, Modifier.padding(bottom = 6.dp), style = MaterialTheme.typography.bodyMedium)
        tree.people[n.parent]?.let { par -> Eyebrow("Father"); ChipFlow { Chip(par.name) { onPerson(par.id) } } }
        if (n.kids.isNotEmpty()) { Eyebrow("Children in this tree"); ChipFlow { n.kids.forEach { k -> Chip(k.name) { onPerson(k.id) } } } }
        Eyebrow("Verses")
        ChipFlow {
            n.refs.forEach { r ->
                Chip(r) { VerseRef.parse(r.replace(Regex("-\\d+:\\d+$"), ""))?.let(onVerse) }
            }
        }
        Spacer(Modifier.size(12.dp))
        RefButton("Bible dictionary: ${n.name}", onClick = onDict)
    }
}
