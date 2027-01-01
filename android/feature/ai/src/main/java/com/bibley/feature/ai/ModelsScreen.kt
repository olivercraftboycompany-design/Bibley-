package com.bibley.feature.ai

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import kotlinx.coroutines.launch

private data class Ask(val title: String, val msg: String, val ok: String, val danger: Boolean, val run: () -> Unit)

/**
 * The On-device model manager (bibley-gemma.js openManager): the same presets, Download / Pause / Resume / Cancel /
 * Use / Delete, fit badges and the Recommended pick, with the downloads done natively (SHA-256 checked, resumable).
 * Route [AiRoutes.MODELS].
 */
@Composable
fun ModelsScreen(engine: OnDeviceEngine?, config: OnDeviceConfig, onPhoneModels: (() -> Unit)?, onBack: () -> Unit) {
    val col = Bibley.colors
    val scope = rememberCoroutineScope()
    var tick by remember { mutableIntStateOf(0) }
    var model by remember { mutableStateOf("") }
    var ask by remember { mutableStateOf<Ask?>(null) }
    var note by remember { mutableStateOf<String?>(null) }
    DisposableEffect(engine) { val un = engine?.watch { tick++ } ?: {}; onDispose { un() } }
    LaunchedEffect(tick) { model = config.model() }
    Column(Modifier.fillMaxSize().background(col.background)) {
        ScreenHeader("Offline AI", onBack, subtitle = "On-device answers. Nothing you ask leaves this phone.")
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (engine == null) {
                AiCard { Text("On-device AI needs the Bibley app on a 64-bit phone", style = MaterialTheme.typography.titleSmall); Muted("This phone can't run the on-device engine. Cloud answers still work everywhere.") }
                return@Column
            }
            check(tick >= 0) // re-read the engine whenever a download moves
            val d = engine.device()
            val rec = OnDeviceCatalog.recommend(d)
            AiCard {
                Text("This phone", style = MaterialTheme.typography.titleSmall)
                Muted("${d.ramGb} GB memory \u00b7 runs on: processor (${d.threads} threads)" + if (d.freeBytes >= 0) " \u00b7 ${OnDeviceCatalog.fmtBytes(d.freeBytes)} free" else "")
            }
            Muted(if (model.isNotEmpty() && engine.state(model).ready) "The Study Assistant chat answers with ${OnDeviceCatalog.byId(model)?.name} on this phone, online or offline, when On-device is on."
                else "Download a model below, then the chat answers on this phone when On-device is on.")
            if (onPhoneModels != null) SmallButton("Phone AI models \u203a", onPhoneModels)
            note?.let { AiCard { Muted(it) } }
            Eyebrow("On-device models")
            OnDeviceCatalog.models.forEach { m ->
                val s = engine.state(m.id)
                val f = OnDeviceCatalog.fit(m, d, s.downloadedBytes)
                val inUse = model == m.id && s.ready
                AiCard(Modifier.testTag("model-${m.id}")) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(m.tier, style = MaterialTheme.typography.labelMedium, color = col.inkSoft)
                        Text(m.name, style = MaterialTheme.typography.titleSmall)
                        if (m.id == rec) Text("Recommended", style = MaterialTheme.typography.labelMedium, color = col.gold)
                        Text(f.text, style = MaterialTheme.typography.labelMedium, color = when (f.key) { "big" -> col.danger; "tight" -> col.inkSoft; else -> col.gold })
                    }
                    Muted("${OnDeviceCatalog.fmtBytes(m.totalBytes)} \u00b7 ${m.speed} \u00b7 ${m.quality}")
                    Text(m.desc + if (f.why.isNotEmpty()) " ${f.why}." else "", style = MaterialTheme.typography.bodySmall)
                    Text(OnDeviceCatalog.status(m, s), style = MaterialTheme.typography.labelMedium, modifier = Modifier.testTag("model-status"))
                    if (s.busy || s.state == "paused") {
                        val pc = if (m.totalBytes > 0) (s.downloadedBytes.toFloat() / m.totalBytes).coerceIn(0f, 1f) else 0f
                        Box(Modifier.fillMaxWidth().height(5.dp).clip(RoundedCornerShape(3.dp)).background(col.border)) {
                            Box(Modifier.fillMaxWidth(pc).height(5.dp).background(col.gold))
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        fun start(cell: Boolean) {
                            val r = engine.download(m.id, cell)
                            when {
                                r == "wifi_required" -> ask = Ask("Offline AI", "You're not on Wi-Fi. Download ${m.name} (${OnDeviceCatalog.fmtBytes(m.totalBytes - s.downloadedBytes)}) on mobile data?", "Download", false) { start(true) }
                                r.isNotEmpty() -> note = r
                                else -> { note = null; if (model.isEmpty()) scope.launch { config.set(model = m.id); tick++ } }
                            }
                            tick++
                        }
                        when {
                            s.ready -> {
                                if (inUse) Text("\u2713 In use", style = MaterialTheme.typography.titleSmall, color = col.gold, modifier = Modifier.padding(top = 6.dp))
                                else SmallButton("Use", { scope.launch { config.set(model = m.id, mode = ChatMode.ON_DEVICE); tick++ } }, primary = true)
                                SmallButton("Delete", { ask = Ask("Offline AI", "Remove ${m.name} (${OnDeviceCatalog.fmtBytes(m.totalBytes)}) from this phone? You can download it again any time.", "Delete", true) {
                                    engine.delete(m.id); scope.launch { if (model == m.id) config.set(model = OnDeviceCatalog.models.firstOrNull { it.id != m.id && engine.state(it.id).ready }?.id ?: ""); tick++ }
                                } }, icon = Ic2.Trash)
                            }
                            s.busy -> {
                                SmallButton("Pause", { engine.pause(m.id); tick++ }, icon = Ic2.Pause, enabled = s.state != "verifying")
                                SmallButton("Cancel", { ask = Ask("Offline AI", "Stop downloading ${m.name} and remove the part already saved?", "Cancel download", true) { engine.cancel(m.id); tick++ } }, icon = Ic2.X)
                            }
                            s.state == "paused" || (s.state == "error" && s.downloadedBytes > 0) -> {
                                SmallButton("Resume", { start(false) }, icon = Ic2.Play, primary = true)
                                SmallButton("Cancel", { ask = Ask("Offline AI", "Stop downloading ${m.name} and remove the part already saved?", "Cancel download", true) { engine.cancel(m.id); tick++ } }, icon = Ic2.X)
                            }
                            else -> SmallButton("Download \u00b7 ${OnDeviceCatalog.fmtBytes(m.totalBytes)}", {
                                if (f.key == "big") ask = Ask("Offline AI", "${m.name} may be too big for this phone. ${f.why}. Download anyway?", "Download anyway", false) { start(false) }
                                else start(false)
                            }, icon = Ic2.Dl, primary = f.key != "big" && m.id == rec, modifier = Modifier.testTag("dl-${m.id}"))
                        }
                    }
                    Muted("${m.params} parameters \u00b7 4-bit, ${m.files.size} file${if (m.files.size > 1) "s" else ""}")
                }
            }
            Muted("Models are downloaded once, checked (SHA-256) and run by Bibley's on-device engine. They can be wrong: check what they say against the Bible. Model credits and terms: Settings > About.")
        }
    }
    ask?.let { a -> BibleyDialog(title = a.title, message = a.msg, confirmLabel = a.ok, danger = a.danger, onConfirm = { ask = null; a.run() }, onDismiss = { ask = null }) }
}
