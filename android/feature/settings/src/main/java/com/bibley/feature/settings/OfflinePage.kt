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
 * whole Bibles that download when picked (kept in app storage, removable here), the web's note on the rest, and the
 * whole Bibles the classic web reader keeps in its own store (read and removed here, no web page needed).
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
        WebCopiesSection(c, nav)
    }
    askRemove?.let { it ->
        BibleyDialog("Remove offline Bible?", "Remove ${name(it)} from this phone? It downloads again the next time you open it online.", confirmLabel = "Remove",
            onConfirm = { askRemove = null; c.platform.offlineRemove(it.id); tick++; Notice.show(name(it) + " removed from this phone") }, onDismiss = { askRemove = null })
    }
}


/** The classic web reader's own offline Bibles (BibleyCore.offline, kept in the page's storage), asked of the page. */
internal object WebCopies {
    data class Row(val id: String, val name: String, val state: String, val have: Int, val total: Int, val unit: String)
    private fun q(s: String) = "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"
    private fun wrap(n: String, body: String) = "(function(){var K='${com.bibley.feature.settings.data.ChatQueries.KEY}',N=${q(n)},C=window.BibleyCore,O=C&&C.offline;" +
        "function put(o){o.n=N;try{localStorage.setItem(K,JSON.stringify(o))}catch(e){}}" +
        "if(!O){put({err:'none'});return true}try{$body}catch(e){put({err:String(e&&e.message||e)})}return true})()"

    /** Every whole Bible the web reader has saved or partly saved (status per id, as PAGES.offline checks them). */
    fun listJs(n: String) = wrap(n, "Promise.all(O.jsonIds().map(function(id){return Promise.resolve(O.status(id)).then(function(st){st=st||{};" +
        "return{id:id,name:O.versionName(id),state:st.state||'',have:st.have||0,total:st.total||0,unit:st.unit||'chapters',canSave:!!st.canSave}},function(){return null})}))" +
        ".then(function(r){put({rows:r.filter(function(x){return x&&(x.state==='saved'||x.state==='partial')})})}).catch(function(e){put({err:String(e&&e.message||e)})});")

    fun removeJs(n: String, id: String) = wrap(n, "Promise.resolve(O.remove(${q(id)})).then(function(){put({ok:true})}).catch(function(e){put({err:String(e&&e.message||e)})});")

    fun rows(a: kotlinx.serialization.json.JsonObject): List<Row>? = if (a.containsKey("err")) null else
        (a["rows"] as? kotlinx.serialization.json.JsonArray).orEmpty().mapNotNull { e ->
            val o = e as? kotlinx.serialization.json.JsonObject ?: return@mapNotNull null
            fun s(k: String) = (o[k] as? kotlinx.serialization.json.JsonPrimitive)?.content.orEmpty()
            Row(s("id"), s("name"), s("state"), s("have").toDoubleOrNull()?.toInt() ?: 0, s("total").toDoubleOrNull()?.toInt() ?: 0, s("unit").ifEmpty { "chapters" })
        }

    /** PAGES.offline line(): "✓ Saved on this phone · works offline" or "Partly saved: n of m chapters on this phone". */
    fun line(r: Row) = if (r.state == "saved") "\u2713 Saved on this phone \u00b7 works offline"
        else "Partly saved: " + String.format(java.util.Locale.US, "%,d", r.have) + " of " + String.format(java.util.Locale.US, "%,d", r.total) + " " + r.unit + " on this phone"
}

@Composable
internal fun WebCopiesSection(c: SettingsController, nav: Navigator) {
    var rows by remember { mutableStateOf<List<WebCopies.Row>?>(null) }
    var failed by remember { mutableStateOf(false) }
    var reload by remember { mutableIntStateOf(0) }
    var askRemove by remember { mutableStateOf<WebCopies.Row?>(null) }
    androidx.compose.runtime.LaunchedEffect(reload) {
        failed = false
        val a = c.webQuery(nav, { n -> WebCopies.listJs(n) })
        val r = a?.let { WebCopies.rows(it) }
        if (r == null) failed = true else rows = r
    }
    Group("Kept by the classic web reader") {
        val r = rows
        when {
            failed && r == null -> InfoRow(SIcons.Data, "Couldn\u2019t check right now", "The classic web reader\u2019s copies are checked when Bibley\u2019s web part is ready") {
                SmallButton("Try again") { reload++ } }
            r == null -> InfoRow(SIcons.Data, "Checking\u2026")
            r.isEmpty() -> InfoRow(SIcons.Data, "Nothing saved", "The classic web reader keeps no whole Bibles on this phone")
            else -> r.forEachIndexed { i, it ->
                if (i > 0) RowDivider()
                InfoRow(SIcons.Book, it.name, WebCopies.line(it)) { SmallButton("Remove") { askRemove = it } }
            }
        }
    }
    Note("These copies belong to the classic all-web reader (Settings > Bibley app > Native screens off). The native reader above keeps its own.")
    askRemove?.let { r ->
        BibleyDialog("Remove offline Bible?", "Remove ${r.name} from this phone? It downloads again the next time you open it online." +
            (if (r.id == "kjv") " Bibley 3.0 also reads the KJV, so it will need internet until the KJV is saved again." else ""), confirmLabel = "Remove",
            onConfirm = {
                askRemove = null
                c.scope.launch {
                    val a = c.webQuery(nav, { n -> WebCopies.removeJs(n, r.id) }, timeoutMs = 15_000)
                    if (a == null || a.containsKey("err")) Notice.show("Couldn\u2019t remove ${r.name} just now")
                    else { Notice.show(r.name + " removed from this phone"); reload++ }
                }
            }, onDismiss = { askRemove = null })
    }
}
