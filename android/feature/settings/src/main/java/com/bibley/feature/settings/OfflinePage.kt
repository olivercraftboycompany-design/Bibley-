package com.bibley.feature.settings

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.settings.data.OfflineCatalog
import kotlinx.coroutines.launch

/**
 * PAGES.offline for the native reader: the whole Bibles built into the app (always offline), the other languages'
 * whole Bibles that download when picked (kept in app storage, removable here), and the web's note on the rest.
 */
@Composable
internal fun OfflinePage(c: SettingsController, nav: Navigator) {
    val col = Bibley.colors
    val curRaw by c.raw(WebKeys.VERSION_A).collectAsState(initial = null)
    val cur = curRaw?.trim('"')?.takeIf { it.isNotEmpty() } ?: "kjv"
    var q by rememberSaveable { mutableStateOf("") }
    val busy = remember { mutableStateMapOf<String, Boolean>() }
    val errors = remember { mutableStateMapOf<String, String>() }
    var tick by remember { mutableIntStateOf(0) }
    var askRemove by remember { mutableStateOf<OfflineCatalog.Item?>(null) }
    val all = OfflineCatalog.items
    fun name(i: OfflineCatalog.Item) = i.label
    SettingsPage("Offline Bibles", onBack = { nav.back() }) {
        Note("Checked on this phone just now. \u201cSaved\u201d means the whole Bible is stored here and opens without internet.")
        val curItem = all.firstOrNull { it.id == cur }
        if (curItem != null && curItem.source != "BUNDLED" && curItem.source != "REMOTE_FILE") Group("You\u2019re reading") {
            InfoRow(SIcons.Book, name(curItem), if (curItem.source == "NET") "Reads online only \u00b7 never kept on this phone" else "Keeps only the chapters you open")
        }
        Group("Whole Bibles you can save") {
            OfflineCatalog.bundled.forEachIndexed { i, it ->
                if (i > 0) RowDivider()
                InfoRow(SIcons.Book, name(it) + (if (it.id == cur) " \u00b7 reading now" else ""), "\u2713 Saved on this phone \u00b7 works offline \u00b7 built into the Bibley app")
            }
        }
        Text("OTHER LANGUAGES \u00b7 DOWNLOAD WHEN YOU PICK THEM", style = MaterialTheme.typography.labelMedium, color = col.inkSoft, modifier = Modifier.padding(start = 4.dp, bottom = 6.dp))
        SearchField(q, "Find a language") { q = it }
        val v = q.trim().lowercase()
        @Suppress("UNUSED_VARIABLE") val t = tick
        val remote = OfflineCatalog.remote.filter { v.isEmpty() || (it.group + " " + it.label).lowercase().contains(v) }
        Group {
            if (remote.isEmpty()) InfoRow(null, "No language matches \u201c$q\u201d")
            remote.forEachIndexed { i, it ->
                if (i > 0) RowDivider()
                val saved = c.platform.offlineSaved(it.id)
                val sub = when {
                    busy[it.id] == true -> "Saving\u2026 (downloading and checking)"
                    saved -> "\u2713 Saved on this phone \u00b7 works offline"
                    errors[it.id] != null -> "Not saved on this phone \u00b7 last try: " + errors[it.id]
                    else -> "Not saved \u00b7 needs internet"
                }
                val title = it.group.substringBefore(" \u00b7 ").let { native -> val eng = it.group.substringAfter(" \u00b7 ", native); eng + (if (native != eng) " \u00b7 $native" else "") } +
                    " \u2014 " + name(it) + (if (it.id == cur) " \u00b7 reading now" else "")
                InfoRow(SIcons.Book, title, sub) {
                    if (busy[it.id] != true) {
                        if (saved) SmallButton("Remove") { askRemove = it }
                        else SmallButton("Download" + (if (it.bytes > 0) " \u00b7 %.1f MB".format(it.bytes / 1048576.0) else ""), primary = true) {
                            busy[it.id] = true; errors.remove(it.id)
                            c.scope.launch {
                                val r = runCatching { c.platform.offlineSave(it.id) }
                                busy.remove(it.id); tick++
                                r.onSuccess { _ -> Notice.show(name(it) + " is saved on this phone") }
                                r.onFailure { e -> val m = (e.message ?: "download failed").take(80); errors[it.id] = m; Notice.show("Couldn't save " + name(it) + ": " + m) }
                            }
                        }
                    }
                }
            }
        }
        Note("Other translations (NKJV, NLT and more) are copyrighted: Bibley can only keep the chapters you open, and the oldest are dropped after about 1,500 chapters. " +
            "The NET reads online only and is never kept on this phone. The King James Version is also what Bibley 3.0 reads offline.")
        Group { NavRow(SIcons.Data, "Offline copies in the web reader", "What the classic web reader keeps on this phone") { nav.openWeb(WebScripts.settings("offline")) } }
    }
    askRemove?.let { it ->
        BibleyDialog("Remove offline Bible?", "Remove ${name(it)} from this phone? It downloads again the next time you open it online.", confirmLabel = "Remove",
            onConfirm = { askRemove = null; c.platform.offlineRemove(it.id); tick++; Notice.show(name(it) + " removed from this phone") }, onDismiss = { askRemove = null })
    }
}

