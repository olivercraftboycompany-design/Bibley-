package com.bibley.feature.plans.ui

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.plans.data.encode
import com.bibley.feature.plans.data.objOf
import com.bibley.feature.plans.ui.image.Backgrounds
import com.bibley.feature.plans.ui.image.ImgPrefs
import com.bibley.feature.plans.ui.image.VerseData
import com.bibley.feature.plans.ui.image.VerseImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** "Make a verse image" (bibley-studio.js imageMaker): size, background, font, align, text colour and size, mark, shadow; share, download, wallpaper. */
@Composable
fun ImageMakerScreen(nav: Navigator, args: Map<String, String>, env: PlansEnv = rememberPlansEnv()) {
    val toast = rememberToast(); val scope = rememberCoroutineScope(); val c = Bibley.colors
    val text = args["text"].orEmpty(); val ref = args["ref"].orEmpty(); val version = args["version"].orEmpty()
    val d = remember(text, ref, version) { VerseData(text, ref, version, if (version.isNotEmpty()) env.vname(version) else "") }
    val measurer = rememberPixelMeasurer()
    var o by remember { mutableStateOf<ImgPrefs?>(null) }
    var zones by remember { mutableStateOf(true) }
    var made by remember { mutableStateOf(false) }
    val phone = remember { val (w, h, dpr) = env.actions.screen(); VerseImage.phoneSize(w, h, dpr) }
    LaunchedEffect(Unit) { o = ImgPrefs.from(objOf(env.kv.get(ImgPrefs.KEY))) }
    fun set(f: (ImgPrefs) -> ImgPrefs) { val n = f(o ?: return); o = n; scope.launch { env.kv.put(ImgPrefs.KEY, n.toJson().encode()) } }
    suspend fun full(): ImageBitmap = withContext(Dispatchers.Default) { VerseImage.render(d, o!!, phone, measurer, 1.0, false) }
    suspend fun madeOne() { if (!made) { made = true; env.recap.imageMade(env.kv) } }

    PlanPage("Make a verse image", onBack = { nav.back() }, toast = toast) {
        if (text.isEmpty()) { Muted("Pick a verse first"); return@PlanPage }
        val p = o ?: return@PlanPage
        val preview by produceState<ImageBitmap?>(null, p, zones) { value = withContext(Dispatchers.Default) { runCatching { VerseImage.render(d, p, phone, measurer, 0.5, zones) }.getOrNull() } }
        val (pw, ph) = VerseImage.pixelSize(p.format, phone)
        Box(Modifier.fillMaxWidth().padding(bottom = 12.dp), contentAlignment = Alignment.Center) {
            Box(Modifier.fillMaxWidth(if (p.format == "square") 0.9f else 0.62f).aspectRatio(pw.toFloat() / ph).clip(RoundedCornerShape(24.dp)).border(1.dp, c.border, RoundedCornerShape(24.dp))
                .semantics { contentDescription = "Verse image preview" }) {
                preview?.let { Image(it, null, Modifier.fillMaxWidth(), contentScale = ContentScale.FillWidth) }
            }
        }
        FieldLabel("Size")
        SegRow(listOf("lock" to "Lock screen", "home" to "Home screen", "wall" to "9:16", "square" to "Square"), p.format) { v -> set { it.copy(format = v) } }
        val isPhone = VerseImage.SIZES[p.format]?.phone == true
        if (isPhone) CheckRow("Show where the clock and icons go", zones) { zones = it }
        FieldLabel("Background")
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Backgrounds.all.forEach { bg ->
                val thumb by produceState<ImageBitmap?>(null, bg.key) { value = withContext(Dispatchers.Default) { runCatching { VerseImage.thumb(bg, measurer) }.getOrNull() } }
                val on = bg.key == p.bg
                Column(Modifier.width(72.dp).clip(RoundedCornerShape(20.dp)).clickable(role = Role.RadioButton) { set { it.copy(bg = bg.key) } }.semantics { contentDescription = bg.name },
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(64.dp, 86.dp).clip(RoundedCornerShape(16.dp)).border(if (on) 2.dp else 1.dp, if (on) c.gold else c.border, RoundedCornerShape(16.dp))) {
                        thumb?.let { Image(it, null, Modifier.size(64.dp, 86.dp), contentScale = ContentScale.Crop) }
                        if (bg.isNew) Text("NEW", Modifier.align(Alignment.TopEnd).padding(3.dp).clip(RoundedCornerShape(4.dp)).background(c.gold).padding(horizontal = 3.dp), color = c.onGold, fontSize = 8.sp)
                    }
                    Text(bg.name, color = if (on) c.gold else c.inkSoft, fontSize = 11.sp, maxLines = 1)
                }
            }
        }
        FieldLabel("Font")
        SegRow(VerseImage.FONTS.map { (k, f) -> k to f.name }, p.font) { v -> set { it.copy(font = v) } }
        FieldLabel("Align")
        SegRow(listOf("left" to "Left", "center" to "Center", "right" to "Right"), p.align) { v -> set { it.copy(align = v) } }
        FieldLabel("Text colour")
        SegRow(listOf("auto" to "Auto", "light" to "Light", "dark" to "Dark"), p.text) { v -> set { it.copy(text = v) } }
        Row(verticalAlignment = Alignment.CenterVertically) { FieldLabel("Text size", Modifier.weight(1f)); Muted("${p.size}%") }
        Slider(p.size.toFloat(), { v -> set { it.copy(size = (Math.round(v / 5f) * 5).coerceIn(70, 140)) } }, valueRange = 70f..140f, steps = 13,
            colors = SliderDefaults.colors(thumbColor = c.gold, activeTrackColor = c.gold, inactiveTrackColor = c.border), modifier = Modifier.semantics { contentDescription = "Text size" })
        CheckRow("Show the Bibley mark", p.mark) { v -> set { it.copy(mark = v) } }
        CheckRow("Text shadow", p.shadow) { v -> set { it.copy(shadow = v) } }
        if (isPhone) TextLink("How to set it as your wallpaper") { nav.openWeb(WebScripts.tip("Verse wallpapers")) }
        Gap(10)
        ButtonRow {
            PlanButton("Share", { scope.launch {
                val img = full(); madeOne(); val name = VerseImage.fileName(ref, p.format)
                if (!env.actions.shareImage(img, name, ref, ref + if (version.isNotEmpty()) " (" + d.versionName + ")" else "")) {
                    toast.show(if (env.actions.saveImage(img, name)) "Sharing isn't available here, so it was downloaded" else "Couldn't make the image")
                }
            } }, icon = PlanIcons.Share, primary = true)
            PlanButton("Download", { scope.launch { val img = full(); madeOne(); toast.show(if (env.actions.saveImage(img, VerseImage.fileName(ref, p.format))) "Image saved to Downloads" else "Couldn't save the image") } }, icon = PlanIcons.Download)
            env.actions.wallpaper?.let { wp ->
                PlanButton("Set as wallpaper", { scope.launch {
                    val img = full(); madeOne()
                    val ok = withContext(Dispatchers.IO) { wp(img, if (p.format == "home") "home" else if (p.format == "lock") "lock" else "both") }
                    toast.show(if (ok) "Wallpaper set" else "Couldn't set it here; use Download instead")
                } })
            }
        }
    }
}

@Composable
internal fun CheckRow(label: String, on: Boolean, onChange: (Boolean) -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().clickable(role = Role.Checkbox) { onChange(!on) }.padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Checkbox(on, onChange, colors = CheckboxDefaults.colors(checkedColor = c.gold, checkmarkColor = c.onGold, uncheckedColor = c.border))
        Text(label, color = c.ink, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif)
    }
}
