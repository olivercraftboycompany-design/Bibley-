package com.bibley.feature.reference.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyColors
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.RefGraph
import com.bibley.feature.reference.data.MapBooks
import com.bibley.feature.reference.data.MapsData
import com.bibley.feature.reference.data.Timelines
import com.bibley.feature.reference.data.VerseRef
import com.bibley.feature.reference.refGraph
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** The map's own colours (bibley-maps.css), light/sepia and dark. */
private class MapColors(c: BibleyColors) {
    val dark = c.isDark
    val sea1 = if (dark) Color(0xFF16253F) else Color(0xFFCFE0EC)
    val sea2 = if (dark) Color(0xFF101B30) else Color(0xFFBCD2E2)
    val land = if (dark) Color(0xFF2C2A24) else Color(0xFFEFE6D2)
    val landEdge = if (dark) Color(0x66C9A867) else Color(0x888A6420)
    val lake = if (dark) Color(0xFF1D3456) else Color(0xFFA9C6DC)
    val river = if (dark) Color(0xFF4D7BB0) else Color(0xFF6D9CC6)
    val lbl = if (dark) Color(0xFFE8E1D0) else Color(0xFF2A2418)
    val halo = if (dark) Color(0xFF0D1424) else Color(0xFFF7F1E3)
    val water = if (dark) Color(0xFF7FA6D6) else Color(0xFF2F5F8F)
    val gold = c.gold
}

/** `.bmap-dot.t-*` */
internal fun placeColor(type: String, gold: Color): Color = when (type) {
    "r" -> Color(0xFFB58AD6); "m" -> Color(0xFF9C7B56); "w" -> Color(0xFF5AA0E0); "i" -> Color(0xFF48B0A8); "c" -> Color(0xFFD97B5A); else -> gold
}

/** The map's viewBox in map units. */
internal data class ViewBox(val x: Double, val y: Double, val w: Double, val h: Double)

/** What one paint() shows: pins, which of them get a label, and route stop numbers. */
private class Shown(val pins: List<MapsData.Place>, val labels: Set<Int>, val stops: Map<Int, List<Int>>)

/**
 * Bible maps and timelines (bibley-maps.js), native: the land drawn from the same Natural Earth paths, OpenBible.info
 * places by how often the Bible names them, the journey routes, "This chapter", Find a place, and the six timelines
 * (kings as the two-kingdom chart). Pinch or drag to move; tap a pin for the verses that name it.
 */
@Composable
fun BibleMapsScreen(nav: Navigator, startView: String = "map", startMode: String = "all", startRoute: String? = null, startTab: String? = null) {
    val g = refGraph()
    var view by rememberSaveable { mutableStateOf(if (startView == "time") "time" else "map") }
    var info by remember { mutableStateOf(false) }
    val on by g.mapsOn().collectAsState(initial = true)
    RefScreen("Bible maps", nav, actions = { HeadButton(MapIcons.Info, "Sources and credits") { info = true } }) {
        Box(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize()) {
                Segmented(listOf("map" to "Maps", "time" to "Timelines"), view, { view = it }, Modifier.padding(horizontal = 12.dp, vertical = 8.dp))
                if (!on) {
                    Empty(MapIcons.Map, "Maps & timelines are turned off in Settings", "Turn them on in Settings \u203a Explore.")
                } else if (view == "map") {
                    val (st, retry) = load("maps") { g.maps() }
                    when (st) {
                        Load.Loading -> Opening("Opening the map\u2026")
                        is Load.Failed -> Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Muted("Couldn\u2019t open the map. Check your connection and try again.")
                            RefButton("Try again", onClick = retry)
                        }
                        is Load.Ready -> MapView(g, nav, st.value, startMode, startRoute)
                    }
                } else {
                    TimelineView(g, nav, startTab)
                }
            }
            if (info) Overlay("Sources & credits", { info = false }) {
                Eyebrow("Maps")
                (creditsOf(g) ?: listOf("Place locations: OpenBible.info Bible Geocoding Data, CC BY 4.0. Coastlines, lakes and rivers: Natural Earth, public domain.")).forEach {
                    Text(it, Modifier.padding(vertical = 4.dp), fontSize = 14.sp, lineHeight = 20.sp, color = Bibley.colors.ink, fontFamily = BibleyFonts.SourceSerif)
                }
                Muted("openbible.info/geo \u00b7 Bible Geocoding Data on GitHub \u00b7 naturalearthdata.com")
                Eyebrow("Timelines")
                Text("Written for Bibley from the Bible's own accounts. Dates are approximate: the patriarchs and judges follow the traditional early chronology (Exodus c. 1446 BC), the kings follow Edwin Thiele's chronology, and New Testament dates follow common reckonings. Scholars differ, sometimes by decades.",
                    Modifier.padding(vertical = 4.dp), fontSize = 14.sp, lineHeight = 20.sp, color = Bibley.colors.ink, fontFamily = BibleyFonts.SourceSerif)
                Text("The good / evil / mixed colours follow the verdicts the books of Kings and Chronicles give each king (\u201cdid what was right\u201d or \u201cdid evil in the sight of the LORD\u201d).",
                    Modifier.padding(vertical = 4.dp), fontSize = 14.sp, lineHeight = 20.sp, color = Bibley.colors.ink, fontFamily = BibleyFonts.SourceSerif)
            }
        }
    }
}

/** The credits the loaded map file carries, when it has been loaded this session. */
private fun creditsOf(g: RefGraph): List<String>? = g.mapsIfLoaded()?.credits?.takeIf { it.isNotEmpty() }

/** A Bibley panel over the screen (the web's .bmap-modal), closed by its X or a tap outside. */
@Composable
internal fun Overlay(title: String?, onClose: () -> Unit, header: (@Composable () -> Unit)? = null, content: @Composable () -> Unit) {
    val c = Bibley.colors
    Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.45f)).pointerInput(Unit) { detectTapGestures { onClose() } }, contentAlignment = Alignment.Center) {
        Column(
            Modifier.padding(16.dp).widthIn(max = 520.dp).fillMaxWidth().heightIn(max = 640.dp).clip(RoundedCornerShape(28.dp)).background(c.surface)
                .border(1.dp, c.border, RoundedCornerShape(28.dp)).pointerInput(Unit) { detectTapGestures { } },
        ) {
            Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 6.dp, top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                if (header != null) Box(Modifier.weight(1f)) { header() }
                else Text(title.orEmpty(), Modifier.weight(1f), fontFamily = BibleyFonts.Fraunces, fontSize = 17.sp, fontWeight = FontWeight.Medium, color = c.ink)
                HeadButton(BibleyIcons.Close, "Close", onClose)
            }
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 16.dp)) { content() }
        }
    }
}

// ---------------------------------------------------------------- map

@Composable
private fun MapView(g: RefGraph, nav: Navigator, d: MapsData, startMode: String, startRoute: String?) {
    val c = Bibley.colors
    val mc = remember(c) { MapColors(c) }
    val density = LocalDensity.current.density
    val scope = rememberCoroutineScope()
    val pos by g.position.observe().collectAsState(initial = null)
    var mode by rememberSaveable { mutableStateOf(startMode) }
    var routeId by rememberSaveable { mutableStateOf(startRoute ?: d.routes.firstOrNull()?.id) }
    var selIdx by rememberSaveable { mutableStateOf(-1) }
    var finding by remember { mutableStateOf(false) }
    var stage by remember { mutableStateOf(androidx.compose.ui.geometry.Size.Zero) } // dp
    var vb by remember { mutableStateOf(ViewBox(0.0, 0.0, d.w, d.h)) }
    val route = if (mode == "route") d.routes.firstOrNull { it.id == routeId } ?: d.routes.firstOrNull() else null
    val b = pos?.bookIdx ?: 0
    val ch = pos?.chapter ?: 1
    val list: List<MapsData.Place>? = when (mode) {
        "route" -> route?.stops?.map { d.places[it.place] }
        "chapter" -> d.placesIn(b, ch)
        else -> null
    }
    val sel = d.places.getOrNull(selIdx)

    fun normalize(v: ViewBox): ViewBox = mapNormalize(v, stage, d)
    fun fit() { if (stage.width > 0) vb = normalize(mapFit(list, d)) }
    fun select(p: MapsData.Place?, center: Boolean) {
        selIdx = p?.i ?: -1
        if (p != null && center) {
            val u = min(vb.w, max(120.0, d.w / 14)); val r = vb.h / vb.w
            vb = normalize(ViewBox(p.x - u / 2, p.y - u / 2 * r, u, u * r))
        }
    }
    fun setMode(m: String, r: String? = null) { mode = m; if (r != null) routeId = r; selIdx = -1 }
    LaunchedEffect(mode, routeId, stage, b, ch) { if (stage.width > 0) fit() }
    fun jump(code: Long) = openVerse(g, nav, VerseRef(MapsData.book(code), MapsData.chapter(code), MapsData.verse(code)))

    val measurer = rememberTextMeasurer()
    Column(Modifier.fillMaxSize()) {
        ChipRow {
            Spacer(Modifier.width(6.dp))
            if (pos != null) Chip("This chapter", mode == "chapter") { setMode("chapter") }
            Chip("All places", mode == "all") { setMode("all") }
            d.routes.forEach { r -> RouteChip(r, mode == "route" && route?.id == r.id) { setMode("route", r.id) } }
            Spacer(Modifier.width(6.dp))
        }
        Box(Modifier.weight(1f).fillMaxWidth().padding(top = 8.dp).onSizeChanged { px ->
            val sDp = androidx.compose.ui.geometry.Size(px.width / density, px.height / density)
            if (sDp != stage) stage = sDp
        }) {
            val shown = shownPins(d, mode, list, route, sel, vb, stage)
            Canvas(
                Modifier.fillMaxSize().clipToBounds()
                    .semantics { contentDescription = "Map of the Bible lands" }
                    .pointerInput(d) {
                        detectTransformGestures { centroid, pan, zoom, _ ->
                            val s = size.width / vb.w
                            val cx = vb.x + centroid.x / s; val cy = vb.y + centroid.y / s
                            val f = 1.0 / zoom
                            val w = vb.w * f; val h = vb.h * f
                            vb = normalize(ViewBox(cx - (cx - vb.x) * f - pan.x / s, cy - (cy - vb.y) * f - pan.y / s, w, h))
                        }
                    }
                    .pointerInput(d, mode, routeId, selIdx, vb) {
                        detectTapGestures { at ->
                            val s = size.width / vb.w
                            val hit = shown.pins.minByOrNull { hypot((it.x - vb.x) * s - at.x, (it.y - vb.y) * s - at.y) }
                            if (hit != null && hypot((hit.x - vb.x) * s - at.x, (hit.y - vb.y) * s - at.y) <= 18 * density) select(hit, false)
                        }
                    },
            ) {
                drawMap(d, mc, vb, measurer, shown, mode, route, sel, density)
            }
            Column(Modifier.align(Alignment.TopEnd).padding(10.dp).clip(RoundedCornerShape(22.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(22.dp))) {
                HeadButton(MapIcons.Plus, "Zoom in") { vb = normalize(zoomed(vb, 0.6)) }
                HeadButton(MapIcons.Minus, "Zoom out") { vb = normalize(zoomed(vb, 1 / 0.6)) }
                HeadButton(MapIcons.Fit, "Fit") { fit() }
            }
            Row(
                Modifier.align(Alignment.BottomStart).padding(10.dp).clip(CircleShape).background(c.surface).border(1.dp, c.border, CircleShape)
                    .clickable(role = Role.Button) { finding = true }.padding(horizontal = 14.dp, vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(BibleyIcons.Search, null, tint = c.gold, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(6.dp))
                Text("Find a place", fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp, color = c.ink)
            }
        }
        Column(Modifier.fillMaxWidth().heightIn(max = 260.dp).background(c.surface).verticalScroll(rememberScrollState()).padding(14.dp)) {
            when {
                sel != null -> PlaceCard(sel, if (mode == "chapter") b to ch else null, onClose = { selIdx = -1 }, onRef = ::jump)
                mode == "route" && route != null -> {
                    SheetHead(null, route.color, route.name, route.desc)
                    route.stops.forEachIndexed { n, st ->
                        val p = d.places[st.place]
                        Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                            Row(Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).clickable { select(p, true) }.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(22.dp).clip(CircleShape).background(Color(route.color)), contentAlignment = Alignment.Center) {
                                    Text("${n + 1}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.White)
                                }
                                Spacer(Modifier.width(8.dp))
                                Text(p.name, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = 14.5.sp, color = c.ink)
                            }
                            RefLink(MapBooks.nice(MapsData.book(st.code), MapsData.chapter(st.code), MapsData.verse(st.code))) { jump(st.code) }
                        }
                    }
                }
                mode == "chapter" -> {
                    val l = list.orEmpty()
                    SheetHead(MapIcons.Book, null, "Places in " + MapBooks.nice(b, ch),
                        if (l.isNotEmpty()) "${l.size} ${if (l.size == 1) "place is" else "places are"} named in this chapter" else "No mapped places are named in this chapter.")
                    l.forEach { p ->
                        val vs = p.codes.filter { MapsData.book(it) == b && MapsData.chapter(it) == ch }.map { MapsData.verse(it) }
                        PlaceRow(p, "v. " + vs.joinToString(", ")) { select(p, true) }
                    }
                }
                else -> SheetHead(MapIcons.Pin, null, "Places of the Bible", "%,d places. Zoom in for more; tap a pin to see the verses that name it.".format(d.places.size))
            }
        }
    }
    if (finding) FindPlace(d, onClose = { finding = false }) { p -> finding = false; if (mode != "all") setMode("all"); select(p, true) }
}

internal fun zoomed(v: ViewBox, f: Double): ViewBox {
    val cx = v.x + v.w / 2; val cy = v.y + v.h / 2
    return ViewBox(cx - (cx - v.x) * f, cy - (cy - v.y) * f, v.w * f, v.h * f)
}

/** fitCurrent(): the places shown, padded; or the Holy Land and its neighbours when showing every place. */
internal fun mapFit(list: List<MapsData.Place>?, d: MapsData): ViewBox {
    if (list.isNullOrEmpty()) {
        val p = d.proj
        val x0 = p.x(22.0); val x1 = p.x(46.0); val y0 = p.y(39.5); val y1 = p.y(27.5); val cx = p.x(35.2); val cy = p.y(32.2)
        val w = x1 - x0; val h = y1 - y0
        return ViewBox(cx - w / 2, cy - h / 2, w, h)
    }
    val x0 = list.minOf { it.x }; val x1 = list.maxOf { it.x }; val y0 = list.minOf { it.y }; val y1 = list.maxOf { it.y }
    val pad = maxOf(50.0, (x1 - x0) * 0.26, (y1 - y0) * 0.26)
    val w = max(x1 - x0 + pad * 2, 160.0); val h = max(y1 - y0 + pad * 2, 160.0)
    return ViewBox((x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h)
}

/** normalize(v): the stage's aspect, zoom limits, and kept over the map. */
internal fun mapNormalize(v: ViewBox, stage: androidx.compose.ui.geometry.Size, d: MapsData): ViewBox {
    if (stage.width <= 0f || stage.height <= 0f) return v
    val ar = stage.width.toDouble() / stage.height
    val cx = v.x + v.w / 2; val cy = v.y + v.h / 2
    var w = v.w; var h = v.h
    if (w / h > ar) h = w / ar else w = h * ar
    val maxW = min(d.w * 1.05, d.h * 1.05 * ar); val minW = 28.0
    if (w > maxW) { w = maxW; h = w / ar }
    if (w < minW) { w = minW; h = w / ar }
    var x = cx - w / 2; var y = cy - h / 2
    val mx = max(0.0, (w - d.w) / 2); val my = max(0.0, (h - d.h) / 2)
    x = if (w >= d.w) (d.w - w) / 2 else min(max(x, -mx), d.w - w + mx)
    y = if (h >= d.h) (d.h - h) / 2 else min(max(y, -my), d.h - h + my)
    return ViewBox(x, y, w, h)
}

private fun overlaps(a: DoubleArray, boxes: List<DoubleArray>) = boxes.any { q -> a[0] < q[0] + q[2] && a[0] + a[2] > q[0] && a[1] < q[1] + q[3] && a[1] + a[3] > q[1] }

/** The pins and labels paint() shows for this view (label boxes in map units, 6.6 units per letter at 11.5). */
private fun shownPins(d: MapsData, mode: String, list: List<MapsData.Place>?, route: MapsData.Route?, sel: MapsData.Place?, v: ViewBox,
                      stage: androidx.compose.ui.geometry.Size): Shown {
    if (stage.width <= 0f) return Shown(emptyList(), emptySet(), emptyMap())
    val u = v.w / stage.width; val pad = 30 * u
    fun inView(p: MapsData.Place) = p.x > v.x - pad && p.x < v.x + v.w + pad && p.y > v.y - pad && p.y < v.y + v.h + pad
    fun fitLabels(ps: List<MapsData.Place>, text: (MapsData.Place) -> String, dx: Double): Set<Int> {
        val boxes = mutableListOf<DoubleArray>(); val set = mutableSetOf<Int>()
        ps.sortedByDescending { it.n }.forEach { p ->
            val w = (text(p).length * 6.6 + 8) * u; val h = 15 * u
            val bx = doubleArrayOf(p.x + dx * u, p.y - h / 2, w, h)
            if (overlaps(bx, boxes)) return@forEach
            boxes += bx; set += p.i
        }
        return set
    }
    val show = mutableListOf<MapsData.Place>(); var labels: Set<Int> = emptySet(); val stops = LinkedHashMap<Int, MutableList<Int>>()
    when {
        mode == "route" && route != null -> {
            route.stops.forEachIndexed { n, st -> val p = d.places[st.place]; if (p.i !in stops) { stops[p.i] = mutableListOf(); show += p }; stops.getValue(p.i) += n + 1 }
            labels = fitLabels(show, { p -> p.name + (stops[p.i]?.takeIf { it.size > 1 }?.let { " (" + it.joinToString(", ") + ")" } ?: "") }, 11.0)
        }
        mode == "chapter" -> { show += list.orEmpty(); labels = fitLabels(show, { it.name }, 7.0) }
        else -> {
            val budget = min(110.0, max(40.0, stage.width * stage.height / 4200.0)).roundToInt()
            for (p in d.rank) { if (show.size >= budget) break; if (inView(p)) show += p }
            val boxes = mutableListOf<DoubleArray>(); val set = mutableSetOf<Int>(); var nl = 0
            show.forEach { p ->
                if (nl > 28) return@forEach
                val w = (p.name.length * 6.6 + 10) * u; val h = 15 * u
                val bx = doubleArrayOf(p.x + 6 * u, p.y - h / 2, w, h)
                if (overlaps(bx, boxes)) return@forEach
                boxes += bx; set += p.i; nl++
            }
            labels = set
        }
    }
    if (sel != null && sel !in show) show += sel
    if (sel != null) labels = labels + sel.i
    return Shown(show, labels, stops)
}

private val HALO = listOf(-1f to 0f, 1f to 0f, 0f to -1f, 0f to 1f, -0.7f to -0.7f, 0.7f to -0.7f, -0.7f to 0.7f, 0.7f to 0.7f)

private val pathCache = HashMap<String, Path>()
private fun svgPath(d: String): Path = synchronized(pathCache) { pathCache.getOrPut(d) { PathParser().parsePathString(d).toPath() } }

private fun DrawScope.drawMap(d: MapsData, mc: MapColors, v: ViewBox, tm: TextMeasurer, shown: Shown, mode: String, route: MapsData.Route?,
                              sel: MapsData.Place?, density: Float) {
    val s = (size.width / v.w).toFloat() // px per map unit
    val dp = density
    fun sx(x: Double) = ((x - v.x) * s).toFloat()
    fun sy(y: Double) = ((y - v.y) * s).toFloat()
    drawRect(Brush.verticalGradient(listOf(mc.sea1, mc.sea2)))
    withTransform({ translate((-v.x * s).toFloat(), (-v.y * s).toFloat()); scale(s, s, Offset.Zero) }) {
        val land = svgPath(d.land)
        drawPath(land, mc.land)
        drawPath(land, mc.landEdge, style = Stroke(width = 1f * dp / s))
        val lakes = svgPath(d.lakes)
        drawPath(lakes, mc.lake)
        drawPath(lakes, mc.river, style = Stroke(width = 0.8f * dp / s))
        drawPath(svgPath(d.rivers), mc.river, style = Stroke(width = 1.4f * dp / s, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
    // region and sea labels, by zoom
    val zoom = d.w / v.w
    d.labels.forEach { l ->
        val k = l.kind
        if ((k == 0 && zoom > 7) || (k == 3 && zoom < 9) || (k == 4 && (zoom < 5 || zoom > 26)) || (k == 2 && zoom < 1.6) || (k == 1 && zoom > 9)) return@forEach
        val x = sx(l.x); val y = sy(l.y)
        if (x < -40 * dp || x > size.width + 40 * dp || y < -40 * dp || y > size.height + 40 * dp) return@forEach
        val fs = if (k == 0) 12.5f else if (k == 4) 11f else 11.5f
        val water = k in 1..3
        val style = TextStyle(fontFamily = BibleyFonts.Fraunces, fontSize = fs.sp, fontWeight = if (water) FontWeight.Normal else FontWeight.SemiBold,
            fontStyle = if (water) FontStyle.Italic else FontStyle.Normal, letterSpacing = if (k == 0 || k == 4) (fs * 0.18f).sp else 0.sp,
            color = if (water) mc.water.copy(alpha = 0.85f) else mc.lbl.copy(alpha = 0.45f))
        val lay = tm.measure(l.name, style)
        drawText(lay, topLeft = Offset(x - lay.size.width / 2f, y - lay.size.height * 0.75f))
    }
    // route line and arrows
    if (route != null) {
        val pts = route.stops.map { d.places[it.place] }
        val path = Path().apply { pts.forEachIndexed { i, p -> if (i == 0) moveTo(sx(p.x), sy(p.y)) else lineTo(sx(p.x), sy(p.y)) } }
        val rc = Color(route.color)
        drawPath(path, Color.Black.copy(alpha = 0.53f), style = Stroke(5.5f * dp, cap = StrokeCap.Round, join = StrokeJoin.Round))
        drawPath(path, rc, style = Stroke(3f * dp, cap = StrokeCap.Round, join = StrokeJoin.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(9f * dp, 5f * dp))))
        for (i in 1 until pts.size) {
            val ax = sx(pts[i - 1].x); val ay = sy(pts[i - 1].y); val bx = sx(pts[i].x); val by = sy(pts[i].y)
            val dx = bx - ax; val dy = by - ay
            if (hypot(dx, dy) < 26 * dp) continue
            val m = Offset(ax + dx / 2, ay + dy / 2); val z = 5 * dp
            rotate(Math.toDegrees(atan2(dy, dx).toDouble()).toFloat(), m) {
                val tri = Path().apply { moveTo(m.x - z, m.y - z); lineTo(m.x + z, m.y); lineTo(m.x - z, m.y + z); close() }
                drawPath(tri, rc); drawPath(tri, Color.Black.copy(alpha = 0.6f), style = Stroke(0.8f * dp))
            }
        }
    }
    // pins, then labels over them
    val r0 = 4.2f * dp
    shown.pins.forEach { p ->
        val big = if (mode == "all") (if (p.n >= 60) 1.35f else if (p.n >= 15) 1.1f else 0.9f) else 1.25f
        val r = r0 * big; val isSel = sel == p
        val o = Offset(sx(p.x), sy(p.y))
        val nums = if (mode == "route") shown.stops[p.i] else null
        if (nums != null && route != null) {
            drawCircle(Color(route.color), 8.5f * dp, o); drawCircle(Color.White, 8.5f * dp, o, style = Stroke(1.4f * dp))
            val lay = tm.measure("${nums[0]}", TextStyle(fontSize = (if (nums[0] > 9) 8.5f else 10f).sp, fontWeight = FontWeight.Bold, color = Color.White))
            drawText(lay, topLeft = Offset(o.x - lay.size.width / 2f, o.y - lay.size.height / 2f))
        } else {
            val rr = if (isSel) r * 1.6f else r
            drawCircle(if (isSel) Color.White else placeColor(p.type, mc.gold), rr, o)
            drawCircle(if (isSel) mc.gold else mc.halo, rr, o, style = Stroke(1.3f * dp))
        }
    }
    shown.pins.forEach { p ->
        if (p.i !in shown.labels) return@forEach
        val isSel = sel == p
        val nums = if (mode == "route") shown.stops[p.i] else null
        val text = p.name + (nums?.takeIf { it.size > 1 }?.let { " (" + it.joinToString(", ") + ")" } ?: "")
        val style = TextStyle(fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = (if (isSel) 13.5f else 11.5f).sp,
            color = if (isSel) mc.gold else mc.lbl)
        val lay = tm.measure(text, style)
        val at = Offset(sx(p.x) + (if (nums != null) 11 else 7) * dp, sy(p.y) - lay.size.height / 2f)
        // halo (the web's paint-order stroke): the label in the halo colour around it, then the label
        val halo = tm.measure(text, style.copy(color = mc.halo))
        val hw = 1.4f * dp
        for ((hx, hy) in HALO) drawText(halo, topLeft = Offset(at.x + hx * hw, at.y + hy * hw))
        drawText(lay, topLeft = at)
    }
}

@Composable
private fun RouteChip(r: MapsData.Route, on: Boolean, onClick: () -> Unit) {
    val c = Bibley.colors
    Row(
        Modifier.clip(CircleShape).background(if (on) c.gold else c.background.copy(alpha = 0f)).border(1.dp, if (on) c.gold else c.border, CircleShape)
            .clickable(onClick = onClick).padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(Color(r.color))); Spacer(Modifier.width(6.dp))
        Text(r.name, fontFamily = BibleyFonts.Fraunces, fontSize = 13.sp, color = if (on) c.background else c.inkSoft, maxLines = 1)
    }
}

@Composable
private fun SheetHead(icon: androidx.compose.ui.graphics.vector.ImageVector?, swatch: Long?, title: String, sub: String?, trailing: (@Composable () -> Unit)? = null) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalAlignment = Alignment.Top) {
        when {
            swatch != null -> Box(Modifier.padding(top = 4.dp).size(14.dp).clip(CircleShape).background(Color(swatch)))
            icon != null -> Icon(icon, null, tint = c.gold, modifier = Modifier.padding(top = 2.dp).size(18.dp))
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(title, fontFamily = BibleyFonts.Fraunces, fontSize = 16.sp, fontWeight = FontWeight.Medium, color = c.ink)
            if (!sub.isNullOrEmpty()) Muted(sub)
        }
        trailing?.invoke()
    }
}

@Composable
private fun PlaceRow(p: MapsData.Place, sub: String, onClick: () -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).clickable(onClick = onClick).padding(vertical = 7.dp, horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(11.dp).clip(CircleShape).background(placeColor(p.type, c.gold))); Spacer(Modifier.width(10.dp))
        Text(p.name, Modifier.weight(1f), fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = 14.5.sp, color = c.ink)
        Muted(sub)
    }
}

@Composable
private fun RefLink(label: String, here: Boolean = false, onClick: () -> Unit) {
    val c = Bibley.colors
    Text(label, Modifier.clip(RoundedCornerShape(16.dp)).background(if (here) c.gold.copy(alpha = 0.16f) else Color.Transparent)
        .border(1.dp, if (here) c.gold else c.border, RoundedCornerShape(16.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 9.dp, vertical = 5.dp),
        fontSize = 13.sp, color = c.gold, fontFamily = BibleyFonts.SourceSerif)
}

/** placeCard(): type, how many verses name it, and up to 40 of them (this chapter's first). */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun PlaceCard(p: MapsData.Place, chapter: Pair<Int, Int>?, onClose: () -> Unit, onRef: (Long) -> Unit) {
    val vs = p.codes; val max = 40
    val here = if (chapter != null) vs.filter { MapsData.book(it) == chapter.first && MapsData.chapter(it) == chapter.second } else emptyList()
    val order = (here + vs.filter { it !in here }).take(max)
    SheetHead(null, null, p.name, (MapsData.TYPE[p.type] ?: "Place") + " \u00b7 named in ${vs.size} ${if (vs.size == 1) "verse" else "verses"}") {
        HeadButton(BibleyIcons.Close, "Close place", onClose)
    }
    androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        order.forEach { code -> RefLink(MapBooks.nice(MapsData.book(code), MapsData.chapter(code), MapsData.verse(code)), code in here) { onRef(code) } }
        if (vs.size > max) Muted("and ${vs.size - max} more", Modifier.padding(top = 5.dp))
    }
    Spacer(Modifier.height(8.dp))
    Muted("Location from OpenBible.info (CC BY 4.0); ancient sites can be uncertain.")
}

@Composable
private fun FindPlace(d: MapsData, onClose: () -> Unit, onPick: (MapsData.Place) -> Unit) {
    val c = Bibley.colors
    var q by remember { mutableStateOf("") }
    Overlay(null, onClose, header = {
        Row(Modifier.fillMaxWidth().padding(end = 8.dp).clip(RoundedCornerShape(22.dp)).background(c.background).border(1.dp, c.border, RoundedCornerShape(22.dp))
            .padding(horizontal = 12.dp, vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(BibleyIcons.Search, null, tint = c.inkSoft, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
            Box(Modifier.weight(1f)) {
                if (q.isEmpty()) Text("Find a place, e.g. Bethel", fontSize = 15.sp, color = c.inkSoft, fontFamily = BibleyFonts.SourceSerif)
                BasicTextField(q, { q = it }, singleLine = true, cursorBrush = SolidColor(c.gold),
                    textStyle = TextStyle(fontSize = 15.sp, color = c.ink, fontFamily = BibleyFonts.SourceSerif), modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Find a place" })
            }
        }
    }) {
        val hits = remember(q) { d.find(q) }
        if (q.isBlank()) Eyebrow("Most mentioned")
        if (hits.isEmpty()) Muted("No place matches \u201c$q\u201d", Modifier.padding(vertical = 14.dp))
        hits.forEach { p -> PlaceRow(p, (MapsData.TYPE[p.type] ?: "") + " \u00b7 " + p.n) { onPick(p) } }
    }
}

// ---------------------------------------------------------------- timelines

@Composable
private fun TimelineView(g: RefGraph, nav: Navigator, startTab: String?) {
    val tl = g.timelines
    var tab by rememberSaveable { mutableStateOf(startTab?.takeIf { it in tl.byKey } ?: "kings") }
    var king by remember { mutableStateOf<Timelines.Item?>(null) }
    val t = tl.byKey.getValue(tab)
    fun go(ref: String) { MapBooks.parse(ref)?.let { openVerse(g, nav, it) } }
    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            ChipRow {
                Spacer(Modifier.width(6.dp))
                tl.tabs.forEach { k -> Chip(tl.byKey.getValue(k).name, k == tab) { tab = k } }
                Spacer(Modifier.width(6.dp))
            }
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
                Muted(t.desc)
                Spacer(Modifier.height(10.dp))
                if (tab == "kings") KingsChart(t) { king = it } else TimelineList(t, ::go)
                Spacer(Modifier.height(10.dp))
                Muted("Dates are approximate. Tap any item to read its passage.")
            }
        }
        king?.let { k ->
            val rt = Timelines.RATE[k.rate] ?: Timelines.RATE.getValue("")
            Overlay(k.name, { king = null }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(rt.first, Modifier.clip(CircleShape).background(Color(rt.second).copy(alpha = 0.18f)).border(1.dp, Color(rt.second), CircleShape).padding(horizontal = 9.dp, vertical = 3.dp),
                        fontSize = 12.5.sp, color = Bibley.colors.ink)
                    Spacer(Modifier.width(8.dp))
                    Muted((if (k.lane == "u") "United kingdom" else if (k.lane == "i") "Israel (northern kingdom)" else "Judah (southern kingdom)") + " \u00b7 " + Timelines.span(k.from, k.to))
                }
                if (k.note.isNotEmpty()) Text(k.note, Modifier.padding(vertical = 10.dp), fontSize = 15.sp, lineHeight = 22.sp, color = Bibley.colors.ink, fontFamily = BibleyFonts.SourceSerif)
                MapBooks.parse(k.ref)?.let { r ->
                    RefButton("Read " + MapBooks.nice(r.book, r.chapter, r.verse), primary = true, modifier = Modifier.fillMaxWidth()) { king = null; openVerse(g, nav, r) }
                }
            }
        }
    }
}

@Composable
private fun TimelineList(t: Timelines.Timeline, onRef: (String) -> Unit) {
    val c = Bibley.colors
    val lo = t.items.minOf { it.from }; val hi = t.items.maxOf { it.to }; val rg = max(1, hi - lo).toFloat()
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        t.items.forEach { it ->
            val l = (it.from - lo) / rg; val w = max(0.015f, (it.to - it.from) / rg)
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(24.dp))
                .clickable(role = Role.Button) { onRef(it.ref) }.padding(12.dp)) {
                Text(Timelines.span(it.from, it.to), fontSize = 12.sp, color = c.gold, fontFamily = BibleyFonts.SourceSerif)
                Text(it.name, fontFamily = BibleyFonts.Fraunces, fontSize = 15.5.sp, fontWeight = FontWeight.Medium, color = c.ink)
                if (it.note.isNotEmpty()) Text(it.note, fontSize = 13.5.sp, lineHeight = 19.sp, color = c.inkSoft, fontFamily = BibleyFonts.SourceSerif)
                BoxWithConstraints(Modifier.padding(vertical = 8.dp).fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.border)) {
                    Box(Modifier.offset(x = maxWidth * l).width(maxWidth * w).fillMaxHeight().clip(RoundedCornerShape(3.dp)).background(c.gold))
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(MapIcons.Book, null, tint = c.gold, modifier = Modifier.size(14.dp)); Spacer(Modifier.width(5.dp))
                    Text(MapBooks.parse(it.ref)?.let { r -> MapBooks.nice(r.book, r.chapter, r.verse) } ?: it.ref, fontSize = 13.sp, color = c.gold, fontFamily = BibleyFonts.SourceSerif)
                }
            }
        }
    }
}

/**
 * kingsChart(): 1055–580 BC at 2.1 dp a year, the united kingdom across both lanes, then Israel and Judah side by side.
 * [KingsLayout] stretches the shared year axis where short reigns need room, so every block is tall enough for one line
 * of its name at the user's font size and no block or name ever sits on another (Nadab used to cover Jeroboam I and Baasha).
 * Each milestone (the division, Samaria, Jerusalem) gets its own thin band, with its label and rule drawn only across the
 * lanes no reign runs through, so a label never sits on a king's block.
 */
@Composable
private fun KingsChart(t: Timelines.Timeline, onKing: (Timelines.Item) -> Unit) {
    val c = Bibley.colors
    val lo = -1055; val hi = -580; val px = 2.1f
    val milestones = listOf(-931 to "Kingdom divides", -722 to "Samaria falls", -586 to "Jerusalem falls")
    val density = LocalDensity.current
    // Tall enough for the 10 sp label at any font scale the user picks.
    val band = with(density) { 13.sp.toDp() } + 6.dp
    // One line of an 11 sp name (12 sp line) with room above and below, plus the gap between blocks.
    val gap = 2.dp
    val minH = with(density) { 12.sp.toDp() } + 6.dp + gap
    // The year gutter fits "1050 BC" at the user's font size, so a tick label never runs into a reign.
    val measurer = rememberTextMeasurer()
    val tickStyle = LocalTextStyle.current.merge(TextStyle(fontSize = 10.5.sp, lineHeight = 12.sp))
    val gutter = maxOf(64.dp, with(density) { measurer.measure("1050 BC", tickStyle, maxLines = 1, softWrap = false).size.width.toDp() } + 8.dp)
    val lay = remember(t, band, minH) { KingsLayout.of(t.items, lo, hi, px, milestones.map { it.first }, band.value, minH.value, gap.value) }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.padding(bottom = 8.dp)) {
        listOf("g", "e", "m", "").forEach { k ->
            val r = Timelines.RATE.getValue(k)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(10.dp).clip(RoundedCornerShape(3.dp)).background(Color(r.second))); Spacer(Modifier.width(4.dp))
                Text(r.first, fontSize = 12.sp, color = c.inkSoft)
            }
        }
    }
    Row(Modifier.fillMaxWidth().padding(bottom = 4.dp)) {
        Spacer(Modifier.width(gutter))
        Text("Israel (north)", Modifier.weight(1f), fontFamily = BibleyFonts.Fraunces, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = c.ink)
        Text("Judah (south)", Modifier.weight(1f), fontFamily = BibleyFonts.Fraunces, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = c.ink)
    }
    BoxWithConstraints(Modifier.fillMaxWidth().height(lay.height.dp)) {
        val laneW = (maxWidth - gutter) / 2
        var tk = -1050
        while (tk <= hi) {
            val y = lay.yearY(tk).dp
            Box(Modifier.offset(y = y).fillMaxWidth().height(1.dp).background(c.border.copy(alpha = 0.6f)))
            Text("${-tk} BC", Modifier.offset(y = y - 8.dp).width(gutter - 4.dp), style = tickStyle, color = c.inkSoft, maxLines = 1, softWrap = false)
            tk += 50
        }
        milestones.forEach { (yr, label) ->
            val bt = lay.bandTop.getValue(yr); val bb = bt + band.value
            fun free(lane: String) = t.items.indices.none { i ->
                val l = t.items[i].lane
                (l == lane || l == "u") && lay.top[i] < bb && lay.bottom[i] - gap.value > bt
            }
            val israelFree = free("i")
            val judahFree = free("j")
            if (!israelFree && !judahFree) return@forEach
            val x = if (israelFree) gutter else gutter + laneW
            val w = if (israelFree && judahFree) laneW * 2 else laneW
            Row(Modifier.offset(x = x + 2.dp, y = bt.dp).width(w - 4.dp).height(band), verticalAlignment = Alignment.CenterVertically) {
                Text("$label (${-yr} BC)", fontSize = 10.sp, lineHeight = 12.sp, color = c.gold, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis)
                Spacer(Modifier.width(6.dp))
                Box(Modifier.weight(1f).height(1.5.dp).background(c.gold.copy(alpha = 0.7f)))
            }
        }
        t.items.forEachIndexed { i, it ->
            val top = lay.top[i].dp
            val h = (lay.bottom[i] - lay.top[i]).dp - gap
            val col = Color(Timelines.RATE[it.rate]?.second ?: 0xFF8A8FA0L)
            val x = when (it.lane) { "i" -> gutter; "j" -> gutter + laneW; else -> gutter }
            val w = if (it.lane == "u") laneW * 2 else laneW
            Box(
                Modifier.offset(x = x + 2.dp, y = top).width(w - 4.dp).height(h).clip(RoundedCornerShape(5.dp)).background(col.copy(alpha = 0.22f))
                    .border(1.dp, col, RoundedCornerShape(5.dp)).clickable(role = Role.Button, onClickLabel = it.name + ", " + Timelines.span(it.from, it.to)) { onKing(it) }
                    .padding(horizontal = 5.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                Text(it.name.replace(Regex(" \\((Israel|Judah)\\)"), ""), fontSize = 11.sp, lineHeight = 12.sp, color = c.ink,
                    maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}
