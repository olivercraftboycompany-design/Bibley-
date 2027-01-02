package com.bibley.feature.settings

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.bible.VersionCatalog
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.settings.art.Backgrounds
import com.bibley.feature.settings.art.Fonts
import com.bibley.feature.settings.art.ImgPrefs
import com.bibley.feature.settings.art.VerseArt
import com.bibley.feature.settings.art.VerseImage
import com.bibley.feature.settings.data.Votd
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

/**
 * The verse wallpaper maker (BibleyWallpaper.open -> BibleyStudio.imageMaker): the verse you passed in [args] (text, ref,
 * version), or today's verse, drawn natively on any of the web's backgrounds, then set as the lock or home screen,
 * saved, or shared. Choices are kept in the web's bibley_imagemaker_v1. [render] is where drawing runs (tests: in place).
 */
@Composable
internal fun VerseWallpaperPage(c: SettingsController, nav: Navigator, args: Map<String, String> = emptyMap(), render: CoroutineDispatcher = Dispatchers.Default) {
    val col = Bibley.colors
    val raw by c.raw(ImgPrefs.KEY).collectAsState(initial = null)
    var local by remember { mutableStateOf<ImgPrefs?>(null) }
    val stored = ImgPrefs.of(raw)
    var initDone by remember { mutableStateOf(false) }
    val o = local ?: stored.let { p -> args["format"]?.takeIf { it in setOf("lock", "home", "wall", "square") }?.let { p.copy(format = it) } ?: p }
    fun set(p: ImgPrefs) { local = p; c.scope.launch { ImgPrefs.save(c.kv, p) } }

    var art by remember { mutableStateOf(args["text"]?.takeIf { it.isNotBlank() }?.let { VerseArt(it, args["ref"].orEmpty(), args["version"].orEmpty()) }) }
    var noVerse by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        if (art == null) {
            val ver = c.kv.get(WebKeys.VERSION_A)?.trim('"')?.takeIf { it.isNotEmpty() }
            val v = Votd.load(c.kv, { version, b, ch, vs -> c.platform.verseText(version, b, ch, vs) }, ver)
            if (v.text.isNotEmpty()) art = VerseArt(v.text, v.ref, v.version) else noVerse = true
        }
        initDone = true
    }

    val catalog = remember { runCatching { VersionCatalog.load() }.getOrNull() }
    val vname: (String) -> String = { id -> catalog?.shortName(id) ?: id.uppercase() }
    val resolver = LocalFontFamilyResolver.current
    val measurer = remember(resolver) { TextMeasurer(resolver, Density(1f), LayoutDirection.Ltr) }
    val fonts = remember { Fonts(BibleyFonts.Fraunces, BibleyFonts.SourceSerif) }
    val density = LocalDensity.current.density
    val phone = remember { c.platform.screenPx().let { (w, h) -> VerseImage.phoneSize(w, h, density) } }
    var zones by remember { mutableStateOf(true) }
    var preview by remember { mutableStateOf<ImageBitmap?>(null) }
    val swatches = remember { mutableStateListOf<ImageBitmap?>().apply { repeat(Backgrounds.all.size) { add(null) } } }
    var busy by remember { mutableStateOf(false) }

    val a = art
    LaunchedEffect(a, o, zones) {
        if (a == null) return@LaunchedEffect
        val (w, h) = VerseImage.size(o.format, phone)
        preview = withContext(render) { runCatching { VerseImage.render(a, o, w, h, fonts, measurer, vname, scale = .5f, zones = zones) }.getOrNull() }
    }
    LaunchedEffect(Unit) {
        Backgrounds.all.forEachIndexed { i, bg -> swatches[i] = withContext(render) { runCatching { VerseImage.swatch(bg, 90, 120, measurer) }.getOrNull() } }
    }
    suspend fun full(): ByteArray? {
        val v = art ?: return null
        val (w, h) = VerseImage.size(o.format, phone)
        return withContext(render) { runCatching { c.platform.encodePng(VerseImage.render(v, o, w, h, fonts, measurer, vname, scale = 1f, zones = false)) }.getOrNull() }
    }
    val save = c.platform.rememberSaveFile("image/png") { ok -> if (ok) Notice.show("Image saved") }

    SettingsPage("Make a verse image", onBack = { nav.back() }) {
        if (a == null) {
            Note(if (noVerse) "Today\u2019s verse couldn\u2019t be loaded. Tap a verse in the reader, then More > Verse wallpaper." else "Loading today\u2019s verse\u2026")
            return@SettingsPage
        }
        val (ow, oh) = VerseImage.size(o.format, phone)
        Box(Modifier.fillMaxWidth().padding(bottom = 16.dp), contentAlignment = Alignment.Center) {
            val mod = Modifier.heightIn(max = 420.dp).aspectRatio(ow.toFloat() / oh).clip(RoundedCornerShape(14.dp)).border(1.dp, col.border, RoundedCornerShape(14.dp))
            val p = preview
            if (p != null) Image(p, "Verse image preview", contentScale = ContentScale.Fit, modifier = mod)
            else Box(mod.background(col.surface))
        }
        Field("Size") { Segmented(ImgPrefs.FORMATS, o.format) { set(o.copy(format = it)) } }
        if (o.phone) CheckRow("Show where the clock and icons go", zones) { zones = it }
        Field("Background") {
            // Bring the chosen background into view (the default, Midnight, sits far down the list, like the web's).
            val bgScroll = rememberScrollState()
            val pitch = with(LocalDensity.current) { 86.dp.roundToPx() }
            // Keyed on the choice: saved prefs load after first frame. Only scrolls when the chosen tile is off-screen.
            LaunchedEffect(o.bg) {
                val i = Backgrounds.all.indexOfFirst { it.id == o.bg }
                if (i < 0) return@LaunchedEffect
                val left = i * pitch
                val view = bgScroll.viewportSize.takeIf { it > 0 } ?: (3 * pitch)
                if (left < bgScroll.value || left + pitch > bgScroll.value + view) bgScroll.scrollTo(maxOf(0, (i - 1) * pitch))
            }
            Row(Modifier.fillMaxWidth().horizontalScroll(bgScroll), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Backgrounds.all.forEachIndexed { i, bg ->
                    val on = bg.id == o.bg
                    Column(Modifier.width(78.dp).clip(RoundedCornerShape(10.dp)).border(if (on) 2.dp else 1.dp, if (on) col.gold else col.border, RoundedCornerShape(10.dp))
                        .clickable(role = Role.RadioButton) { set(o.copy(bg = bg.id)) }.semantics { contentDescription = bg.name }.padding(5.dp),
                        horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(Modifier.fillMaxWidth().aspectRatio(90f / 120f).clip(RoundedCornerShape(6.dp)).background(col.surface)) {
                            swatches.getOrNull(i)?.let { Image(it, null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize()) }
                            if (bg.isNew) Text("NEW", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = col.onGold,
                                modifier = Modifier.align(Alignment.TopEnd).padding(3.dp).clip(RoundedCornerShape(4.dp)).background(col.gold).padding(horizontal = 4.dp, vertical = 1.dp))
                        }
                        Text(bg.name, fontSize = 11.5.sp, fontFamily = BibleyFonts.SourceSerif, color = if (on) col.gold else col.ink, maxLines = 1, modifier = Modifier.padding(top = 4.dp))
                    }
                }
            }
        }
        Field("Font") { Segmented(fonts.all.map { it.id to it.name }, o.font) { set(o.copy(font = it)) } }
        Field("Align") { Segmented(listOf("left" to "Left", "center" to "Center", "right" to "Right"), o.align) { set(o.copy(align = it)) } }
        Field("Text colour") { Segmented(listOf("auto" to "Auto", "light" to "Light", "dark" to "Dark"), o.text) { set(o.copy(text = it)) } }
        var size by remember(o.size) { mutableStateOf(o.size.toFloat()) }
        Field("Text size", "${size.roundToInt()}%") {
            Slider(size, { size = (it / 5f).roundToInt() * 5f }, valueRange = 70f..140f, steps = 13, onValueChangeFinished = { set(o.copy(size = size.roundToInt())) },
                colors = SliderDefaults.colors(thumbColor = col.gold, activeTrackColor = col.gold, inactiveTrackColor = col.border, activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent),
                modifier = Modifier.semantics { contentDescription = "Text size" })
        }
        CheckRow("Show the Bibley mark", o.mark) { set(o.copy(mark = it)) }
        CheckRow("Text shadow", o.shadow) { set(o.copy(shadow = it)) }
        if (o.phone) Text("How to set it as your wallpaper", style = MaterialTheme.typography.bodyMedium.copy(textDecoration = TextDecoration.Underline), color = col.gold,
            modifier = Modifier.padding(start = 4.dp, top = 6.dp, bottom = 12.dp).clickable(role = Role.Button) { TipsState.query = "Verse wallpapers"; nav.open(SettingsRoutes.TIPS) })
        Spacer(Modifier.height(4.dp))
        val name = VerseImage.fileName(a.ref, o.format)
        BlockButton(if (busy) "Setting\u2026" else "Set as wallpaper", SIcons.Phone, primary = true) {
            if (busy) return@BlockButton
            busy = true
            c.scope.launch {
                val png = full()
                val r = if (png == null) "error" else withContext(Dispatchers.Default) { c.platform.setWallpaper(png, if (o.format == "home") "home" else if (o.format == "lock") "lock" else "both") }
                busy = false
                Notice.show(if (r == "ok") "Wallpaper set" else "Couldn\u2019t set it here; use Save instead")
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(Modifier.weight(1f)) {
                BlockButton("Share", SIcons.External) {
                    c.scope.launch {
                        val png = full() ?: return@launch Notice.show("Couldn\u2019t make the image")
                        val title = a.ref + if (a.version.isNotEmpty()) " (" + vname(a.version) + ")" else ""
                        if (!c.platform.shareImage(png, name, title)) { save(name, png); Notice.show("Sharing isn\u2019t available here, so save it instead") }
                    }
                }
            }
            Box(Modifier.weight(1f)) {
                BlockButton("Save", SIcons.Down) { c.scope.launch { val png = full() ?: return@launch Notice.show("Couldn\u2019t make the image"); save(name, png) } }
            }
        }
    }
    @Suppress("UNUSED_VARIABLE") val ready = initDone
}

@Composable
private fun CheckRow(label: String, on: Boolean, onChange: (Boolean) -> Unit) {
    val col = Bibley.colors
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).clickable(role = Role.Checkbox) { onChange(!on) }.padding(vertical = 2.dp).semantics { contentDescription = label },
        verticalAlignment = Alignment.CenterVertically) {
        Checkbox(on, onChange, colors = CheckboxDefaults.colors(checkedColor = col.gold, uncheckedColor = col.border, checkmarkColor = col.onGold), modifier = Modifier.size(40.dp))
        Text(label, style = MaterialTheme.typography.bodyMedium, color = col.ink)
    }
}
