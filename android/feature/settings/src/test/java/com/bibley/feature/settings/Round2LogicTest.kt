package com.bibley.feature.settings

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.model.store.SettingsRepository
import com.bibley.feature.settings.data.AiEngine
import com.bibley.feature.settings.data.AppBackground
import com.bibley.feature.settings.data.Backup
import com.bibley.feature.settings.data.ChatQueries
import com.bibley.feature.settings.data.HomeLayout
import com.bibley.feature.settings.data.HomeLayoutRepository
import com.bibley.feature.settings.data.MemoryRepository
import com.bibley.feature.settings.data.Modes
import com.bibley.feature.settings.data.ModesRepository
import com.bibley.feature.settings.data.OfflineCatalog
import com.bibley.feature.settings.data.PaletteRepository
import com.bibley.feature.settings.data.Palettes
import com.bibley.feature.settings.data.Tester
import com.bibley.feature.settings.data.obj
import com.bibley.feature.settings.data.o
import com.bibley.feature.settings.data.str
import com.bibley.feature.settings.data.bool
import com.bibley.feature.settings.data.num
import com.bibley.feature.settings.data.strings
import com.bibley.core.model.store.BibleyJson
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.LocalDate

/** Round 2: the logic behind the new native pages, checked against bibley-settings.js (same keys, same JSON). */
class Round2LogicTest {
    private fun kv(vararg p: Pair<String, String>) = InMemoryKvStore(mapOf(*p))
    private fun settings(kv: InMemoryKvStore) = runBlocking { obj(kv.get(SettingsKeys.SETTINGS)) }
    private fun prefs(kv: InMemoryKvStore) = runBlocking { obj(kv.get(SettingsKeys.PREFS)) }

    @Test fun modesBackUpWhatTheyChangeAndPutItBack() = runBlocking {
        val kv = kv(SettingsKeys.PREFS to """{"size":19,"theme":"light"}""", SettingsKeys.SETTINGS to """{"themeMode":"black","keep":1}""")
        val repo = SettingsRepository(kv); val m = ModesRepository(kv, repo)
        m.setMode("kids")
        assertEquals(22.0, prefs(kv).num("size")); assertEquals("kids", settings(kv).str("mode"))
        assertEquals(19.0, settings(kv).o("modeBackup")!!.o("prefs")!!.num("size"))
        m.setMode("night") // switching undoes Simple first
        assertEquals(19.0, prefs(kv).num("size")); assertEquals("dark", prefs(kv).str("theme")); assertEquals("", settings(kv).str("themeMode"))
        assertEquals("black", settings(kv).o("modeBackup")!!.str("themeMode")); assertEquals("light", settings(kv).o("modeBackup")!!.o("prefs")!!.str("theme"))
        m.setMode("")
        assertEquals("light", prefs(kv).str("theme")); assertEquals("black", settings(kv).str("themeMode")); assertEquals("", settings(kv).str("mode"))
        assertEquals(1.0, settings(kv).num("keep")) // unknown fields survive
        assertFalse(settings(kv).bool("modeAuto")!!)
    }

    @Test fun modeOptionsAndTheNightSchedule() = runBlocking {
        val kv = kv(SettingsKeys.PREFS to """{"size":20}""")
        val repo = SettingsRepository(kv); val m = ModesRepository(kv, repo)
        m.setMode("access")
        assertEquals(24.0, prefs(kv).num("size"))
        m.setOpt("access", "size", JsonPrimitive(false)) // a size option re-applies the running mode
        assertEquals(20.0, prefs(kv).num("size")); assertEquals("access", settings(kv).str("mode"))
        assertEquals(false, settings(kv).o("modeOpts")!!.o("access")!!.bool("size"))
        assertEquals(JsonPrimitive(true), Modes.opts(settings(kv), "access")["contrast"])
        m.setOpt("night", "dim", JsonPrimitive(40)); m.setOpt("night", "warmth", JsonPrimitive("high"))
        assertEquals(40.0, settings(kv).o("modeOpts")!!.o("night")!!.num("dim"))
        m.setNight(mapOf("on" to true)); m.setNight(mapOf("type" to "sunset", "end" to "07:15"))
        val n = Modes.night(settings(kv))
        assertEquals(Modes.Night(true, "sunset", "21:30", "07:15"), n)
        assertTrue(Modes.inWindow(Modes.Night(true, "time", "21:30", "06:30"), 23 * 60, 0))
        assertTrue(Modes.inWindow(Modes.Night(true, "time", "21:30", "06:30"), 5 * 60, 0))
        assertFalse(Modes.inWindow(Modes.Night(true, "time", "21:30", "06:30"), 12 * 60, 0))
        val sunset = Modes.sunsetMin(); assertTrue(sunset in 16 * 60..21 * 60)
        assertEquals("06:05", Modes.hm(365)); assertEquals(1290, Modes.toMin("21:30"))
    }

    private val deriveCases = listOf(
        Palettes.Custom("#ffcf8a", "#3d1768", "#c0571f", true) to """{"dark":true,"grad":true,"vars":{"--bg":"#572540","--bg-header":"#270f42","--bg-panel":"#4d2138","--ink":"#fffcf8","--ink-dim":"#fffcf8cc","--ink-faint":"#fffcf8a3","--gold":"#ffd497","--gold-soft":"#ffe6c3","--border":"#ffd49745","--panel-border":"#754c61","--ui-hair":"#ffd4972e","--ui-surface":"#ffffff0d","--ui-surface-2":"#ffffff14","--ui-press":"#ffd49724","--st8-red":"#ffd3cd","--btm-bg1":"#321355","--btm-bg2":"#9d4719"},"ratio":6.2}""",
        Palettes.Custom("#c9a867", "#fbfaf7", "#fbfaf7", false) to """{"dark":false,"grad":false,"vars":{"--bg":"#fbfaf7","--bg-header":"#eeeeeb","--bg-panel":"#f3f3f0","--ink":"#282421","--ink-dim":"#282421cc","--ink-faint":"#282421a3","--gold":"#7c6946","--gold-soft":"#63543b","--border":"#7c694645","--panel-border":"#dbdad7","--ui-hair":"#7c69462e","--ui-surface":"#ffffff73","--ui-surface-2":"#ffffffa6","--ui-press":"#7c694624","--st8-red":"#b3261e","--btm-bg1":"#fbfaf7","--btm-bg2":"#fbfaf7"},"ratio":13.2}""",
        Palettes.Custom("#ff0000", "#777777", "#ffffff", true) to """{"dark":false,"grad":true,"vars":{"--bg":"#bfbfbf","--bg-header":"#959595","--bg-panel":"#b9b9b9","--ink":"#2e1015","--ink-dim":"#2e1015cc","--ink-faint":"#2e1015a3","--gold":"#580d11","--gold-soft":"#4c0e12","--border":"#580d1145","--panel-border":"#aaa5a6","--ui-hair":"#580d112e","--ui-surface":"#ffffff73","--ui-surface-2":"#ffffffa6","--ui-press":"#580d1124","--st8-red":"#591718","--btm-bg1":"#9d9d9d","--btm-bg2":"#ffffff"},"ratio":5.8}""",
    )

    @Test fun customThemeMakerMatchesTheWebNumberForNumber() {
        // expected values: bibley-settings.js btDerive() run in node on the same inputs
        for ((input, json) in deriveCases) {
            val want = BibleyJson.parseToJsonElement(json).jsonObject
            val got = Palettes.derive(input)
            assertEquals(want["dark"]!!.jsonPrimitive.content.toBoolean(), got.dark)
            assertEquals(want["grad"]!!.jsonPrimitive.content.toBoolean(), got.grad)
            assertEquals(want["ratio"]!!.jsonPrimitive.content.toDouble(), got.ratio, 0.0001)
            assertEquals(want["vars"]!!.jsonObject.mapValues { it.value.jsonPrimitive.content }, got.vars.toMap())
        }
    }

    @Test fun palettesSaveWhatTheWebSaves() = runBlocking {
        val kv = kv(SettingsKeys.PREFS to """{"theme":"light"}""", SettingsKeys.SETTINGS to """{"themeMode":"black","mode":"night","modeBackup":{"prefs":{"theme":"light"},"themeMode":"black"}}""")
        val repo = SettingsRepository(kv); val modes = ModesRepository(kv, repo); val p = PaletteRepository(kv, repo, modes)
        p.setPalette("sunset")
        val s = settings(kv)
        assertEquals("sunset", s.str("palette")); assertEquals("dark", s.str("pbase")); assertEquals("btm-pal btm-sunset btm-dk btm-grad", s.str("pcls"))
        assertEquals("", s.str("mode")); assertEquals("", s.str("themeMode")); assertEquals("dark", prefs(kv).str("theme"))
        assertEquals("sunset", repo.get().currentTheme)
        p.setPalette("rose")
        assertEquals("light", prefs(kv).str("theme")); assertEquals("btm-pal btm-rose btm-lt", settings(kv).str("pcls"))
        val cus = Palettes.Custom("#ff0000", "#777777", "#ffffff", true)
        p.setPalette("custom", cus)
        val s2 = settings(kv)
        assertEquals("custom", s2.str("palette")); assertEquals("light", s2.str("pbase")); assertEquals("btm-pal btm-custom btm-lt btm-grad", s2.str("pcls"))
        assertEquals("#580d11", s2.o("tv")!!.str("--gold")); assertEquals(cus, Palettes.customOf(s2))
        assertEquals("Custom", repo.get().themeLabel)
        repo.setTheme("sepia", false) // a base theme clears the palette (round 1)
        assertNull(settings(kv).str("palette")); assertEquals("#ff0000", Palettes.customOf(settings(kv)).accent) // the custom colours are kept
        assertEquals(Palettes.CUSTOM_DEF, Palettes.customOf(JsonObject(mapOf("custom" to JsonObject(mapOf("accent" to JsonPrimitive("nope")))))).copy(accent = Palettes.CUSTOM_DEF.accent))
    }

    @Test fun homeLayoutFollowsPwHomeNav() = runBlocking {
        val kv = kv(SettingsKeys.SETTINGS to """{"dock":["today","mb","plans","aa"],"dockHidden":[],"today":["votd","memory"]}""")
        val repo = SettingsRepository(kv); val h = HomeLayoutRepository(repo)
        var st = HomeLayout.state(settings(kv))
        // missing tabs go where the web puts them: scroll second, fellowship after My Bible, the rest before Settings
        assertEquals(listOf("today", "scroll", "mb", "fellow", "plans", "notes", "writings", "progress", "calendar", "aa"), st.dock)
        assertEquals(listOf("votd", "memory", "widgets", "wisdom", "continue", "focus", "plan", "recap", "links", "progress", "season", "fast"), st.today)
        h.move("dock", st, "plans", -1); st = HomeLayout.state(settings(kv))
        assertEquals("plans", st.dock[3])
        assertNull(HomeLayout.moved(st.dock, "today", -1))
        val allHidden = HomeLayout.DOCK_NAMES.keys.filter { it != "aa" && it != "today" }
        repo.setS(mapOf("dockHidden" to allHidden)); st = HomeLayout.state(settings(kv))
        assertFalse(h.show("dock", st, "today", false)) // Keep at least one tab next to Settings
        assertTrue(h.show("today", st, "widgets", false)); st = HomeLayout.state(settings(kv))
        assertTrue(h.show("today", st, "widgets", true))
        assertEquals(false, settings(kv).bool("widgetCardHidden"))
        h.reset(); st = HomeLayout.state(settings(kv))
        assertEquals(HomeLayout.DEF_DOCK, st.dock); assertEquals(listOf("calendar"), st.dockHidden)
        assertEquals("9 tabs with labels \u00b7 12 Today cards", HomeLayout.summary(st))
        h.widgetCard(st, false)
        assertEquals(listOf("widgets"), settings(kv).strings("todayHidden")); assertEquals(true, settings(kv).bool("widgetCardHidden"))
    }

    @Test fun memoryCleansLinesLikeTheWeb() = runBlocking {
        val kv = kv(MemoryRepository.K to """{"lines":["Name is Sam"],"updated":1,"seen":{"x":1}}""")
        val m = MemoryRepository(kv) { 42L }
        val l = m.set("- Name is Sam\n\n**Favourite psalm:** Psalm 91\nnone\nName is Sam\n" + "a ".repeat(100))
        assertEquals("Name is Sam", l[0]); assertEquals("*Favourite psalm: Psalm 91", l[1]) // the web strips the first * as a bullet, then the ** pair; assertEquals(3, l.size)
        assertTrue(l[2].endsWith("\u2026") && l[2].length <= 140)
        val saved = obj(kv.get(MemoryRepository.K))
        assertEquals(42.0, saved.num("updated")); assertEquals(1.0, saved.o("seen")!!.num("x")) // seen survives
        m.remove(0); assertEquals(2, m.lines(kv.get(MemoryRepository.K)).size)
        m.clear(); assertTrue(m.lines(kv.get(MemoryRepository.K)).isEmpty())
        assertEquals(15, MemoryRepository.clean((1..30).map { "fact $it" }).size)
        assertTrue(m.enabled(null, signedIn = true)); assertFalse(m.enabled(null, signedIn = false))
        m.setEnabled(false); assertFalse(m.enabled(kv.get(MemoryRepository.KP), signedIn = true))
    }

    @Test fun aiEngineConfigKeepsTheWebShape() = runBlocking {
        val kv = kv(AiEngine.KEY to """{"mode":"local","localPicked":true,"modelId":"bibley-3.0","extra":7}""")
        assertEquals(AiEngine.Config("cloud", "groq", "auto", "auto", "bc4"), AiEngine.config(kv.get(AiEngine.KEY))) // phones: no local mode
        AiEngine.set(kv, mapOf("mode" to "cloud", "tier" to "api", "cloud" to "qwen"))
        val c = obj(kv.get(AiEngine.KEY))
        assertEquals("qwen", c.str("cloud")); assertEquals("api", c.str("tier")); assertEquals(false, c.bool("localPicked")); assertEquals(7.0, c.num("extra")); assertEquals("bibley-3.0", c.str("modelId"))
        assertEquals("Bibley Plus", AiEngine.cloudName("qwen")); assertEquals("Bibley Pro", AiEngine.backupName("qwen")); assertEquals("Bibley Flash", AiEngine.backupName("groq"))
        val acct = { srv: String? -> obj("""{"token":"t","user":{"username":"a"}${if (srv != null) ""","srv":"$srv"""" else ""}}""") }
        assertEquals("signedout", AiEngine.bcStatus(JsonObject(emptyMap()), true)); assertEquals("tab", AiEngine.bcStatus(acct(null), true))
        assertEquals("ok", AiEngine.bcStatus(acct("cf"), true)); assertEquals("offline", AiEngine.bcStatus(acct("cf"), false))
        assertEquals("api", AiEngine.cloudTier(AiEngine.config(null), available = false)); assertEquals("bcloud", AiEngine.cloudTier(AiEngine.config(null), available = true))
    }

    @Test fun backupFileImportsOnTheWebAndBack() = runBlocking {
        val kv = kv("bible_highlights_v2" to """{"0:1:1":"yellow"}""", "bibley_plan_v1" to """{"id":"nt90"}""", "bibley_settings_v2" to """{"a":1}""", "bibley_notes_v1" to "not json")
        val text = Backup.export(kv, "2027-01-01T00:00:00.000Z")
        val j = obj(text)
        assertEquals("Bibley", j.str("app")); assertEquals("backup", j.str("kind")); assertEquals(1.0, j.num("v"))
        assertEquals(setOf("bible_highlights_v2", "bibley_plan_v1"), j.o("data")!!.keys) // settings aren't in the web's backup; bad JSON is skipped
        assertTrue(text.startsWith("{\n \"app\": \"Bibley\",")) // JSON.stringify(x, null, 1)
        assertEquals(2, Backup.check(text)); assertNull(Backup.check("{\"app\":\"Other\",\"data\":{}}")); assertNull(Backup.check("nope"))
        assertTrue(Backup.importJs("{\"a\":\"it's\"}", "q1").contains("F.backup.importText(\"{\\\"a\\\":\\\"it's\\\"}\")"))
        assertEquals("1.0 KB", Backup.kb(1024)); assertEquals("2.0 MB", Backup.kb(2 * 1048576))
        assertEquals(listOf("bb" to 8L, "a" to 4L), Backup.sizes(mapOf("a" to "b", "bb" to "cc")))
    }

    @Test fun backupRequiresExplicitWebAcknowledgment() {
        assertTrue(Backup.importAcknowledged(obj("""{"n":"q1","ok":true}""")))
        assertFalse(Backup.importAcknowledged(obj("""{"n":"q1","ok":false}""")))
        assertFalse(Backup.importAcknowledged(obj("""{"n":"q1","ok":"true"}""")))
        assertFalse(Backup.importAcknowledged(null))
    }

    @Test fun appBackgroundTesterAndOfflineCatalog() = runBlocking {
        val kv = kv()
        assertEquals(AppBackground.State("none", 0.72), AppBackground.get(null))
        AppBackground.set(kv, id = "galilee"); AppBackground.set(kv, dim = 0.99)
        assertEquals(AppBackground.State("galilee", 0.92), AppBackground.get(kv.get(AppBackground.KEY)))
        assertEquals("Galilee \u00b7 92% overlay", AppBackground.sub(AppBackground.get(kv.get(AppBackground.KEY))))
        Tester.setFlag(kv, "reader", true)
        assertEquals(mapOf("reader" to true), Tester.flags(obj(kv.get(SettingsKeys.FLAGS))))
        Tester.resetFlags(kv, hide = true)
        assertEquals(false, obj(kv.get(SettingsKeys.FLAGS)).bool("unlocked")); assertTrue(Tester.flags(obj(kv.get(SettingsKeys.FLAGS))).isEmpty())
        assertEquals(30, OfflineCatalog.bundled.size); assertEquals(79, OfflineCatalog.remote.size)
        assertTrue(OfflineCatalog.remote.all { it.bytes > 0 })
        assertEquals(3, streakDays(listOf("2027-01-01", "2026-12-31", "2026-12-30", "2026-12-28"), LocalDate.parse("2027-01-01")))
        assertEquals(1, streakDays(listOf("2026-12-31"), LocalDate.parse("2027-01-01")))
    }

    @Test fun chatQueriesRoundTrip() {
        val js = ChatQueries.listJs("q1")
        assertTrue(js.contains("localStorage.setItem(K") && js.contains(ChatQueries.KEY) && js.contains("D.listConversations()"))
        assertFalse(ChatQueries.KEY.startsWith("bibley_")) // never synced to the account
        assertTrue(com.bibley.core.model.store.WebKeys.isMirrored(ChatQueries.KEY))
        assertTrue(ChatQueries.deleteJs("q2", "\"c_1\"").contains("D.deleteConversation(\"c_1\")"))
        assertTrue(ChatQueries.viewJs("q3", "17").contains("D.getConversation(17)"))
        assertTrue(ChatQueries.deleteJs("q4", "x');alert(1);('").contains("D.deleteConversation('x\\');alert(1);(\\'')"))
        val a = ChatQueries.answer("""{"n":"q1","rows":[{"id":"c_1","title":"Psalm 23","kind":"call","updatedAt":5,"snip":"Hi"},{"id":7}]}""", "q1")!!
        assertNull(ChatQueries.answer("""{"n":"other"}""", "q1"))
        val rows = ChatQueries.rows(a)!!
        assertEquals(ChatQueries.Row("\"c_1\"", "Psalm 23", "call", 5, "Hi"), rows[0]); assertEquals("7", rows[1].id)
        assertNull(ChatQueries.rows(obj("""{"n":"q1","err":"none"}""")))
        val v = ChatQueries.view(obj("""{"n":"q","title":"T","kind":"chat","createdAt":1,"summary":"","msgs":[{"me":true,"t":"hi"},{"me":false,"t":"hello"}]}"""))!!
        assertEquals(listOf(ChatQueries.Msg(true, "hi"), ChatQueries.Msg(false, "hello")), v.msgs)
    }

    @Test fun round2PagesAreNative() {
        assertEquals(SettingsRoutes.MODES, SettingsRoutes.nativeFor("modes", "m-night"))
        assertEquals(SettingsRoutes.HOME_LAYOUT, SettingsRoutes.nativeFor("potter", "dock"))
        assertEquals(SettingsRoutes.HOME_LAYOUT, SettingsRoutes.nativeFor("layout"))
        assertEquals(SettingsRoutes.WALLPAPER, SettingsRoutes.nativeFor("potter", "wallpaper"))
        assertEquals(SettingsRoutes.PW_TESTER, SettingsRoutes.nativeFor("potter", "flags"))
        assertEquals(SettingsRoutes.POTTER, SettingsRoutes.nativeFor("potter", "flags", testerUnlocked = false))
        listOf("widgets" to SettingsRoutes.WIDGETS, "data" to SettingsRoutes.DATA, "history" to SettingsRoutes.HISTORY, "memory" to SettingsRoutes.MEMORY,
            "tester" to SettingsRoutes.TESTER, "offline" to SettingsRoutes.OFFLINE, "keys" to SettingsRoutes.KEYS, "playground" to SettingsRoutes.PLAYGROUND)
            .forEach { (p, r) -> assertEquals(r, SettingsRoutes.nativeFor(p)) }
        // every page the web's search index points at is native now (or feature:account's)
        val web = SettingsContent.index.map { it.page }.toSet()
        assertTrue(web.all { SettingsRoutes.nativeFor(it) != null || it == "appearance" })
        assertNotNull(File(repoRoot, "bibley-settings.js").takeIf { it.isFile })
    }
}
