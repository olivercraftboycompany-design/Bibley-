package com.bibley.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import java.util.Calendar
import java.util.Locale

/** PAGES.study */
@Composable
internal fun StudyPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    var askReset by remember { mutableStateOf(false) }
    SettingsPage("Study & notes", onBack = { nav.back() }) {
        Field("Study AI answers") {
            Segmented(listOf("simple" to "Simple", "" to "Normal", "deep" to "Deep"), s.aiDepth) { v -> c.write(nav) { setAiDepth(v) } }
        }
        Group {
            NavRow(SIcons.Notes, "Study Notebook", "Notebooks, templates, highlights") { nav.open(Routes.NOTES) }
            RowDivider()
            NavRow(SIcons.Star, "My Bible", "Highlights, notes and bookmarks") { nav.open(Routes.MY_BIBLE) }
            RowDivider()
            NavRow(SIcons.Flame, "Reading plans", "Your plan and streak") { nav.open(Routes.PLANS) }
            RowDivider()
            NavRow(SIcons.Calendar, "Recap", "Your day, week, month and year in Bibley") { nav.openWeb(WebScripts.call("window.BibleyRecap.open()")) }
            RowDivider()
            NavRow(SIcons.Calendar, "Your year", "Your ${Calendar.getInstance().get(Calendar.YEAR)} in Bibley") { nav.openWeb(WebScripts.call("window.BibleyRecap.open({tab:'year'})")) }
            RowDivider()
            NavRow(SIcons.Study, "Memory verses", "Practise the verses you're memorizing") {
                nav.openWeb(WebScripts.call("var M=window.BibleyMemVerse;if(M&&M.enabled())M.open();else if(window.BibleyStudio)BibleyStudio.memoryList()"))
            }
        }
        Group("Memory verses") {
            SwitchRow(SIcons.Study, "Memory verses", "Flashcards with spaced repetition: each verse comes back right before you'd forget it. Memorize is in the verse bar", s.memVersesOn) { on ->
                c.write(nav) { patch(SettingsKeys.MEMVERSE_PREFS, mapOf("on" to on)) } }
        }
        if (s.memVersesOn) {
            Field("Daily review goal") {
                Segmented(listOf(0 to "Off", 5 to "5", 10 to "10", 20 to "20", 30 to "30"), s.memVerseGoal) { v -> c.write(nav) { patch(SettingsKeys.MEMVERSE_PREFS, mapOf("goal" to v)) } }
            }
            Field("Show memory verses in") {
                Segmented(listOf("reader" to "Reader\u2019s translation", "added" to "Translation added in"), s.memVerseTranslation) { v ->
                    c.write(nav) { patch(SettingsKeys.MEMVERSE_PREFS, mapOf("tr" to v)) } }
                Note("The reader\u2019s translation follows the version you\u2019re reading; if a verse can\u2019t load in it, the KJV is shown.")
            }
        }
        Group("Reading progress") {
            SwitchRow(SIcons.Book, "Reading progress", "How much of the Bible you've read. Tick off books, chapters and verses", s.progressOn) { on ->
                c.write(nav) { patch(SettingsKeys.PROGRESS_PREFS, mapOf("on" to on)) } }
            if (s.progressOn) {
                RowDivider(); NavRow(SIcons.Book, "Open reading progress", "Also in Books and More") { nav.openWeb(WebScripts.call("window.BibleyProgress.open()")) }
                RowDivider(); NavRow(SIcons.Check, "Mark what I've read", "Add books, chapters or verses you read elsewhere") { nav.openWeb(WebScripts.call("window.BibleyProgress.openMark()")) }
            }
            RowDivider()
            NavRow(SIcons.Refresh, "Reset reading progress", "Clear every chapter and verse marked read") { askReset = true }
        }
        Group("Writing") {
            SwitchRow(SIcons.Notes, "Writing helper", "Get feedback on a note or writing: strengths, what's unclear, suggestions and Scripture that supports or challenges it", s.writingHelper) { on ->
                c.write(nav) { patch(SettingsKeys.WRITE, mapOf("helper" to on)) } }
            RowDivider()
            SwitchRow(SIcons.Book, "Proverb maker", "Turn a notebook paragraph into a short Proverbs-style saying drawn from related verses (AI-written, not Scripture)", s.proverbMaker) { on ->
                c.write(nav) { patch(SettingsKeys.WRITE, mapOf("proverb" to on)) } }
        }
        Group("Recap") {
            SwitchRow(SIcons.Calendar, "Recap cards on Today", "Today so far, last month in its first week, and your year from Dec 1 to Jan 15", s.recapToday) { on ->
                c.write(nav) { patch(SettingsKeys.RECAP, mapOf("today" to on)) } }
        }
        Field("Recap week starts on") {
            Segmented(listOf("auto" to "Automatic", "0" to "Sunday", "1" to "Monday"), s.recapWeek) { v -> c.write(nav) { patch(SettingsKeys.RECAP, mapOf("ws" to v)) } }
            val sunday = Calendar.getInstance(Locale.getDefault()).firstDayOfWeek == Calendar.SUNDAY
            Note("Automatic follows your device\u2019s region (${if (sunday) "Sunday" else "Monday"}).")
        }
    }
    if (askReset) BibleyDialog("Reset reading progress?", "Every chapter and verse marked read is cleared, including chapters marked in the reader. Your streak and reading plan stay.",
        confirmLabel = "Reset", danger = true, onDismiss = { askReset = false }, onConfirm = {
            askReset = false
            // The web module also clears its own caches; without it, the same two keys the web removes.
            nav.runWeb(WebScripts.call("var P=window.BibleyProgress;if(P)P.reset();else{localStorage.removeItem('bibley_progress_v1');localStorage.removeItem('bibley_read_v1')}"))
        })
}

/** PAGES.explore */
@Composable
internal fun ExplorePage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    fun set(k: String, on: Boolean) = c.write(nav) {
        patch(SettingsKeys.EXPLORE, mapOf("maps" to s.explore("maps"), "images" to s.explore("images"), "friends" to s.explore("friends"), "share" to s.explore("share"), k to on))
    }
    SettingsPage("Maps, images & friends", onBack = { nav.back() }) {
        Group("Maps & timelines") {
            SwitchRow(SIcons.Map, "Maps & timelines", "Bible maps with routes and places, and timelines of kings, prophets and more", s.explore("maps")) { set("maps", it) }
            if (s.explore("maps")) {
                RowDivider(); NavRow(SIcons.Map, "Open Bible maps", "Also in More (\u22ee) with Timelines and Places in this chapter") { nav.openWeb(WebScripts.call("window.BibleyMaps.open()")) }
                RowDivider(); NavRow(SIcons.Calendar, "Open timelines") { nav.openWeb(WebScripts.call("window.BibleyMaps.openTimeline()")) }
            }
        }
        Group("Verse images") {
            SwitchRow(SIcons.Palette, "Verse images", "Make image in the verse bar: backgrounds, fonts and text colour, saved as a picture", s.explore("images")) { set("images", it) }
        }
        Group("Friends & groups") {
            SwitchRow(SIcons.User, "Friends & groups", "Friends, encouragement and reading groups (needs a Bibley account)", s.explore("friends")) { set("friends", it) }
            if (s.explore("friends")) {
                RowDivider()
                SwitchRow(SIcons.Eye, "Share my reading with friends",
                    if (s.explore("share")) "Friends see the chapters you read in their feed" else "Off: friends only see notes you choose to share", s.explore("share")) { on ->
                    // The web also tells the friends server (BibleyFriends.pushShare), so this one goes through the page.
                    set("share", on)
                    nav.runWeb(WebScripts.call("window.BibleyExplore.setPrefs({share:$on})"))
                }
                RowDivider()
                NavRow(SIcons.User, "Open Friends & groups", if (s.signedIn) "Also in More (\u22ee) and the Writings tab" else "Sign in first in Account & Cloud Sync") {
                    if (!s.signedIn) SettingsRoutes.open(nav, "account", "acct") else nav.openWeb(WebScripts.call("window.BibleyFriends.open()"))
                }
            }
        }
        Note("Map data: OpenBible.info (CC BY 4.0) and Natural Earth (public domain). Friends and groups are private to the friends you accept; nothing is public.")
    }
}
