package com.bibley.feature.settings

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.feature.settings.art.Backgrounds
import com.bibley.feature.settings.art.ImgPrefs
import com.bibley.feature.settings.art.VerseImage
import com.bibley.feature.settings.art.rng
import com.bibley.feature.settings.data.AppBackground
import com.bibley.feature.settings.data.ReadFocus
import com.bibley.feature.settings.data.TimeWithGod
import com.bibley.feature.settings.data.Votd
import com.bibley.feature.settings.data.obj
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Round 3: Time with God, Focus mode, What's new, the verse wallpaper maker, the app-background photo and web offline copies. */
class Round3LogicTest {
    // ---- Time with God ----
    @Test fun deviceChoicesReadLikeTheWebAndKeepUnknownFields() = runBlocking {
        assertEquals(TimeWithGod.Dev(20, chime = true, dnd = true, dndExplained = false), TimeWithGod.dev(null))
        val kv = InMemoryKvStore(mapOf(TimeWithGod.K_DEV to """{"minutes":30,"chime":false,"future":"keep"}"""))
        assertEquals(TimeWithGod.Dev(30, chime = false, dnd = true), TimeWithGod.dev(kv.get(TimeWithGod.K_DEV)))
        TimeWithGod.setMinutes(kv, 999)
        TimeWithGod.setDev(kv, "dnd", JsonPrimitive(false))
        val o = obj(kv.get(TimeWithGod.K_DEV))
        assertEquals("240", o["minutes"].toString()); assertEquals("false", o["dnd"].toString()); assertEquals("\"keep\"", o["future"].toString())
    }

    @Test fun timerMathMatchesTheWeb() {
        assertEquals(20, TimeWithGod.clamp(0)); assertEquals(1, TimeWithGod.clamp(-5)); assertEquals(240, TimeWithGod.clamp(500))
        assertEquals(45, TimeWithGod.custom("45")); assertNull(TimeWithGod.custom("")); assertNull(TimeWithGod.custom("0")); assertEquals(240, TimeWithGod.custom("900"))
        assertEquals("2:05", TimeWithGod.clock(124_001)); assertEquals("0:01", TimeWithGod.clock(1)); assertEquals("1:02:05", TimeWithGod.clock(3_725_000))
        val s = TimeWithGod.Session(endAt = 1_000_000 + 20 * 60_000, startAt = 1_000_000, minutes = 20, chime = true)
        assertEquals(0.5f, TimeWithGod.progress(s, 1_000_000 + 10 * 60_000), 0.001f)
        assertEquals(10, TimeWithGod.spent(s, 1_000_000 + 10 * 60_000)); assertEquals(20, TimeWithGod.spent(s, s.endAt + 99_999))
        assertEquals("You spent 1 minute with God. Your phone is back to normal.", TimeWithGod.doneLine(1, native = true))
        assertEquals("You spent 5 minutes with God.", TimeWithGod.doneLine(5, native = false))
        assertEquals(11, TimeWithGod.minsLeft(s, 1_000_000 + 9 * 60_000 + 30_000))
    }

    @Test fun sessionIsKeptInTheWebsKey() = runBlocking {
        val kv = InMemoryKvStore()
        val s = TimeWithGod.Session(endAt = 5_000_000, startAt = 3_800_000, minutes = 20, chime = false, dnd = true, native = true)
        TimeWithGod.save(kv, s)
        val o = obj(kv.get(TimeWithGod.K_FOCUS))
        assertEquals(setOf("endAt", "startAt", "minutes", "chime"), o.keys) // the web's shape, nothing native-only
        assertEquals(s.copy(dnd = false, native = false), TimeWithGod.webSession(kv.get(TimeWithGod.K_FOCUS), 4_000_000))
        assertNull(TimeWithGod.webSession(kv.get(TimeWithGod.K_FOCUS), 5_000_000)) // ended
        TimeWithGod.save(kv, null)
        assertEquals("null", kv.get(TimeWithGod.K_FOCUS)); assertNull(TimeWithGod.webSession("null", 0))
    }

    @Test fun phoneTimerGoesThroughTheDeviceStore() {
        val d = FakeDevice(DeviceState(dndAccess = true))
        val s = d.startFocus(30, dnd = true, chime = true)!!
        assertTrue(s.native && s.dnd); assertEquals(s, d.focus())
        d.stopFocus(false); assertNull(d.focus())
        assertEquals(ReadFocus.State(false, true), d.readFocus())
        assertTrue(d.setReadFocus(true).on); assertFalse(d.setReadFocus(true).needsAccess)
        assertTrue(FakeDevice(DeviceState(dndAccess = false)).setReadFocus(true).needsAccess)
    }

    // ---- verse of the day ----
    @Test fun verseOfTheDayIsTheWebsPick() {
        assertEquals("1 John 4:19", Votd.ref("2026-12-31")) // node: votdRef("2026-12-31") in bibley-features.js
        assertEquals("Isaiah 43:2", Votd.ref("2027-01-01"))
        assertEquals("John 16:33", Votd.ref("2000-03-28"))
        assertEquals(Triple(18, 23, 1), Votd.parse("Psalm 23:1")) // Psalm -> Psalms
        assertEquals(Triple(61, 4, 19), Votd.parse("1 John 4:19"))
        val webList = File(repoRoot, "bibley-features.js").readText().let { s -> val a = s.indexOf("const VOTD = ["); s.substring(a, s.indexOf("];", a)) }
        assertEquals(Regex("\"([^\"]+)\"").findAll(webList).map { it.groupValues[1] }.toList(), Votd.LIST)
    }

    @Test fun verseOfTheDayUsesTheCacheThenFallsBack() = runBlocking {
        val now = java.util.Calendar.getInstance().apply { set(2026, 11, 31, 9, 0) }.timeInMillis
        val cached = InMemoryKvStore(mapOf(Votd.KEY to """{"2026-12-31|esv":{"ref":"1 John 4:19","text":"We love, because he first loved us.","version":"esv"}}"""))
        assertEquals(Votd.Verse("1 John 4:19", "We love, because he first loved us.", "esv"), Votd.load(cached, { _, _, _, _ -> error("no fetch") }, "kjv", now))
        val asked = mutableListOf<String>()
        val v = Votd.load(InMemoryKvStore(), { ver, b, c, vs -> asked += "$ver $b $c:$vs"; if (ver == "web") "We love him,   because he first loved us." else null }, "nlt", now)
        assertEquals(listOf("nlt 61 4:19", "web 61 4:19"), asked)
        assertEquals(Votd.Verse("1 John 4:19", "We love him, because he first loved us.", "web"), v)
        assertEquals("", Votd.load(InMemoryKvStore(), { _, _, _, _ -> null }, null, now).text)
    }

    // ---- What's new ----
    @Test fun whatsNewIsTheWebsLog() {
        val web = File(repoRoot, "bibley-studio.js").readText()
        val ver = Regex("const APP_VERSION = \"([^\"]+)\"").find(web)!!.groupValues[1]
        assertEquals(ver, WhatsNew.appVersion)
        assertEquals(ver, WhatsNew.log.first().v)
        assertEquals("bibley_seen_version", WhatsNew.seenKey)
        assertEquals(Regex("\\{ v: \"").findAll(web).count(), WhatsNew.log.size)
        assertTrue(WhatsNew.log.any { it.phase != null && it.phase!!.steps.isNotEmpty() })
        assertTrue(WhatsNew.log.any { it.release })
        assertTrue(WhatsNew.log.all { it.items.isNotEmpty() && it.items.all { i -> i.title.isNotEmpty() && i.text.isNotEmpty() } })
    }

    // ---- verse wallpaper ----
    @Test fun imageMakerRandomNumbersMatchTheWeb() {
        val r = rng(7) // node: rng(7) in bibley-studio.js
        assertEquals(0.00044065131805837154, r(), 1e-15); assertEquals(0.10952103300951421, r(), 1e-15); assertEquals(0.9038964069914073, r(), 1e-15)
        assertEquals(0.07743594027124345, rng(1234)(), 1e-15)
    }

    @Test fun backgroundsAreTheWebsInItsOrder() {
        assertEquals(listOf("night", "dawn", "paper", "moonlight", "lakeside", "field", "neon", "marble", "clouds", "tiles", "olive",
            "midnight", "sunrise", "ocean", "forest", "galaxy", "dusk", "mountains", "parchment", "bokeh", "aurora", "light", "cross"), Backgrounds.all.map { it.id })
        val web = File(repoRoot, "bibley-studio.js").readText()
        Backgrounds.all.forEach { b -> assertTrue("${b.id} ${b.name}", web.contains("${b.id}: { name: \"${b.name}\"")) }
    }

    @Test fun imageMakerChoicesAreSanitisedAndKept() = runBlocking {
        assertEquals(ImgPrefs(), ImgPrefs.of(null))
        assertEquals(ImgPrefs(bg = "midnight", font = "classic", align = "center", size = 140, format = "wall", text = "auto"),
            ImgPrefs.of("""{"bg":"nope","font":"x","align":"middle","size":400,"format":"poster","text":"neon"}"""))
        val kv = InMemoryKvStore(mapOf(ImgPrefs.KEY to """{"bg":"neon","extra":1}"""))
        assertEquals("neon", ImgPrefs.of(kv.get(ImgPrefs.KEY)).bg)
        ImgPrefs.save(kv, ImgPrefs(bg = "olive", format = "lock", size = 85, mark = false))
        val o = obj(kv.get(ImgPrefs.KEY))
        assertEquals("\"olive\"", o["bg"].toString()); assertEquals("85", o["size"].toString()); assertEquals("false", o["mark"].toString()); assertEquals("1", o["extra"].toString())
    }

    /** Regression guard (plans' copy wrote the map's entry count as "size"): every choice survives save -> of. */
    @Test fun imageMakerPrefsRoundTrip() = runBlocking {
        val kv = InMemoryKvStore(mapOf(ImgPrefs.KEY to """{"future":"keep"}"""))
        for (sz in listOf(70, 85, 123, 140)) {
            val p = ImgPrefs(bg = "lakeside", font = "italic", align = "right", size = sz, format = "square", mark = false, shadow = false, text = "dark")
            ImgPrefs.save(kv, p)
            assertEquals(p, ImgPrefs.of(kv.get(ImgPrefs.KEY)))
            assertEquals(sz.toString(), obj(kv.get(ImgPrefs.KEY))["size"].toString())
        }
        assertEquals("\"keep\"", obj(kv.get(ImgPrefs.KEY))["future"].toString())
    }

    @Test fun imageSizesNamesAndWrapping() {
        assertEquals(1080 to 2400, VerseImage.phoneSize(1600, 2560, 2f)) // a tablet (800 dp wide) gets the default phone shape
        assertEquals(1080 to 2400, VerseImage.phoneSize(1080, 2400, 2.625f))
        assertEquals(1440 to 3120, VerseImage.phoneSize(1440, 3120, 3.5f))
        assertEquals(1080 to 1080, VerseImage.size("square", 1 to 2)); assertEquals(1080 to 1920, VerseImage.size("wall", 1 to 2)); assertEquals(1 to 2, VerseImage.size("lock", 1 to 2))
        assertEquals("1-John-4-19-lock-screen.png", VerseImage.fileName("1 John 4:19", "lock"))
        assertEquals("verse-square.png", VerseImage.fileName("", "square"))
        val lines = VerseImage.wrapLines({ it.length * 10f }, "\u201cFor God so loved the world\u201d", 100f)
        assertEquals(listOf("\u201cFor God", "so loved", "the world\u201d"), lines)
        assertEquals(listOf("\u592a\u521d", "\u6709\u9053"), VerseImage.wrapLines({ it.length * 10f }, "\u592a\u521d\u6709\u9053", 20f)) // CJK wraps by character
    }

    // ---- app background photo ----
    @Test fun photoScriptsUseTheWebsStore() {
        val has = AppBackground.hasPhotoJs("q1")
        assertTrue(has.contains("indexedDB.open('bibley_appbg',1)") && has.contains("get('custom')") && has.contains("N='q1'"))
        val set = AppBackground.setPhotoJs("q2", "AAAA")
        assertTrue(set.contains("data:image/jpeg;base64,AAAA") && set.contains("A.setPhoto(new File(") && set.contains("A.apply()"))
        assertTrue(AppBackground.removePhotoJs("q3").contains("A.removePhoto()"))
        assertEquals("Your photo is saved on this phone (1600\u00d71200, 293 KB).", AppBackground.savedLine(1600, 1200, 300_000))
        assertEquals("Your photo is saved on this phone.", AppBackground.savedLine(null, null, null))
    }

    // ---- offline copies of the classic web reader ----
    @Test fun webCopiesAreReadAndWorded() {
        val a = kotlinx.serialization.json.Json.parseToJsonElement("""{"n":"x","rows":[{"id":"kjv","name":"KJV","state":"saved","have":1189,"total":1189,"unit":"chapters"},""" +
            """{"id":"web","name":"WEB","state":"partial","have":1200,"total":31102,"unit":"verses"}]}""").jsonObject
        val rows = WebCopies.rows(a)!!
        assertEquals(2, rows.size)
        assertEquals("\u2713 Saved on this phone \u00b7 works offline", WebCopies.line(rows[0]))
        assertEquals("Partly saved: 1,200 of 31,102 verses on this phone", WebCopies.line(rows[1]))
        assertNull(WebCopies.rows(JsonObject(mapOf("err" to JsonPrimitive("none")))))
        assertTrue(WebCopies.removeJs("q", "kjv").contains("O.remove('kjv')"))
    }

    // ---- routes ----
    @Test fun roundThreeScreensAreNative() {
        val routes = SettingsFeature.screens.map { it.route }.toSet()
        listOf(SettingsRoutes.FOCUS, SettingsRoutes.TIME_WITH_GOD, SettingsRoutes.WHATS_NEW, SettingsRoutes.VERSE_WALLPAPER).forEach { assertTrue(it, it in routes) }
        val nav = FakeNav()
        runWidget(nav, "focus")
        assertEquals(listOf(SettingsRoutes.TIME_WITH_GOD), nav.opened); assertTrue(nav.web.isEmpty())
        assertNotNull(SettingsRoutes.nativeFor("appbg", "bgpick"))
    }
}
