package com.bibley.feature.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Alignment
import androidx.compose.ui.semantics.Role
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.size
import androidx.compose.ui.unit.dp
import com.bibley.core.bible.VersionCatalog
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.nav.Navigator
import kotlinx.coroutines.launch

/** PAGES.reading: page look (native), libraries, study tools, compare, Bible version, offline Bibles (web). */
@Composable
internal fun ReadingPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val versionId by c.kv.observe(WebKeys.VERSION_A).collectAsState(initial = null)
    val catalog = remember { runCatching { VersionCatalog.load() }.getOrNull() }
    SettingsPage("Reading", onBack = { nav.back() }) {
        Group { NavRow(SIcons.Wheel, "How the page looks", "Verse numbers, layout, headings and red letters are in The Potter\u2019s Wheel") { nav.open(SettingsRoutes.TEXT) } }
        Group("Libraries") {
            SwitchRow(SIcons.Book, "Church Fathers", "18 early church fathers and their writings, with portraits", s.fathersLibrary) { on ->
                c.write(nav) { patch(SettingsKeys.FATHERS, mapOf("fathers" to on, "summa" to s.summaLibrary)) } }
            RowDivider()
            SwitchRow(SIcons.Book, "Summa Theologica", "St. Thomas Aquinas, every question and article. Also turns his Catena Aurea on the Gospels on or off, in the library and in Fathers on this verse", s.summaLibrary) { on ->
                c.write(nav) { patch(SettingsKeys.FATHERS, mapOf("fathers" to s.fathersLibrary, "summa" to on)) } }
            if (s.fathersLibrary || s.summaLibrary) {
                RowDivider()
                val label = if (s.fathersLibrary && s.summaLibrary) "Church Fathers & Summa" else if (s.fathersLibrary) "Church Fathers" else "Summa Theologica"
                NavRow(SIcons.Book, "Open $label", "Also in the Books menu and More") { nav.openWeb(WebScripts.call("window.BibleyFathers.open()")) }
            }
        }
        Group("Study tools") {
            listOf(
                Triple("words", "Word study", "Tap a word in a KJV verse for its Greek or Hebrew word, Strong's number and meaning"),
                Triple("xref", "Cross-references", "Related verses for any verse you tap"),
                Triple("fathers", "Fathers on this verse", "What the Church Fathers and Aquinas said about a verse, with the Catena Aurea first on the Gospels"),
                Triple("comm", "Commentaries", "Matthew Henry and Jamieson-Fausset-Brown, from More or a verse"),
            ).forEachIndexed { i, (k, t, sub) ->
                if (i > 0) RowDivider()
                SwitchRow(SIcons.Book, t, sub, s.studyTool(k)) { on -> c.write(nav) { patch(SettingsKeys.STUDY_TOOLS, mapOf(k to on)) } }
            }
            RowDivider()
            NavRow(SIcons.Info, "Sources & credits", "Where the study data comes from") { nav.openWeb(WebScripts.call("window.BibleyStudyTools.credits()")) }
        }
        Group("Compare") {
            SwitchRow(null, "Highlight differences", "Mark the words that differ between the two translations and show how different each chapter is", s.compareDiff) { on ->
                c.write(nav) { patch(SettingsKeys.READING, mapOf("diff" to on)) } }
        }
        Group("Bible version") {
            val id = versionId ?: "kjv"
            NavRow(SIcons.Book, catalog?.takeIf { it[id] != null }?.shortName(id) ?: id.uppercase(), catalog?.get(id)?.label ?: "Pick the translation you read") { nav.open(SettingsRoutes.VERSION) }
        }
        Group { NavRow(SIcons.Data, "Offline Bibles", "What's saved on this phone \u00b7 Save for offline") { SettingsRoutes.open(nav, "offline") } }
    }
}

/** The Bible version list (the web's version select, grouped as the version picker groups it). */
@Composable
internal fun VersionPage(c: SettingsController, nav: Navigator) {
    val current by c.kv.observe(WebKeys.VERSION_A).collectAsState(initial = null)
    val catalog = remember { runCatching { VersionCatalog.load() }.getOrNull() }
    var query by remember { mutableStateOf("") }
    SettingsPage("Bible version", onBack = { nav.back() }) {
        if (catalog == null) { Note("The version list couldn't load."); return@SettingsPage }
        SearchField(query, "Find a translation or language") { query = it }
        catalog.groups.forEach { g ->
            val list = g.versions.filter { query.isBlank() || "${it.label} ${it.id} ${g.name}".contains(query.trim(), ignoreCase = true) }
            if (list.isEmpty()) return@forEach
            Group(g.name) {
                list.forEachIndexed { i, v ->
                    if (i > 0) RowDivider()
                    val on = v.id == (current ?: "kjv")
                    NavRowCheck(v.label, on) {
                        c.scope.launch {
                            c.kv.put(WebKeys.VERSION_A, v.id)
                            nav.runWeb(WebScripts.version(v.id))
                            nav.back()
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NavRowCheck(title: String, on: Boolean, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(role = Role.RadioButton, onClick = onClick).padding(horizontal = 14.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Text(title, style = MaterialTheme.typography.bodyMedium, color = if (on) Bibley.colors.gold else Bibley.colors.ink, modifier = Modifier.weight(1f))
        if (on) Icon(SIcons.Check, "Selected", tint = Bibley.colors.gold, modifier = Modifier.size(20.dp))
    }
}
