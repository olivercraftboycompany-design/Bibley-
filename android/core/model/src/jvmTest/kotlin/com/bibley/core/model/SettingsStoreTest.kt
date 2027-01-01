package com.bibley.core.model

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.model.store.SettingsRepository
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The native Settings writes the web's keys exactly as bibley-settings.js / bibley-features.js do. */
class SettingsStoreTest {
    private fun obj(s: String?) = BibleyJson.parseToJsonElement(s!!).jsonObject

    @Test fun defaultsMatchTheWebWhenNothingIsSaved() = runTest {
        val s = SettingsRepository(InMemoryKvStore()).get()
        assertEquals(17, s.size); assertEquals("serif", s.font); assertEquals(1.78, s.lineHeight, 0.0); assertEquals("dark", s.baseTheme)
        assertEquals("dark", s.currentTheme); assertEquals("Dark", s.themeLabel)
        assertEquals("gold", s.accent); assertEquals("source", s.face); assertEquals("Source Serif", s.faceName)
        assertEquals("sup", s.vnum); assertEquals("paragraph", s.layout); assertEquals("normal", s.width); assertEquals("m", s.margin)
        assertEquals(0.95, s.tts, 0.0)
        assertTrue(s.sectionHeadings && s.sectionContext && s.studyTool("red") && s.fathersLibrary && s.summaLibrary && s.compareDiff)
        assertTrue(s.explore("maps")); assertFalse(s.explore("share"))
        assertEquals("natural", s.voiceMode); assertEquals("af_heart", s.voiceId)
        assertTrue(s.narrationOn && s.keepPlaying && s.memVersesOn && s.progressOn); assertEquals("auto", s.recapWeek)
        assertFalse(s.signedIn); assertFalse(s.memoryOn); assertTrue(s.focusDnd)
    }

    @Test fun accountAndMemoryLikeTheWeb() = runTest {
        val kv = InMemoryKvStore(mapOf(SettingsKeys.ACCOUNT to """{"token":"t","user":{"username":"oliver_reads"}}"""))
        var s = SettingsRepository(kv).get()
        assertTrue(s.signedIn); assertEquals("oliver_reads", s.username); assertTrue(s.memoryOn)
        kv.put(SettingsKeys.MEMORY_PREFS, """{"on":false,"at":1}""")
        s = SettingsRepository(kv).get(); assertFalse(s.memoryOn)
    }

    @Test fun damagedValuesCountAsMissing() = runTest {
        val kv = InMemoryKvStore(mapOf(SettingsKeys.PREFS to "[1,2]", SettingsKeys.SETTINGS to "not json", SettingsKeys.VOICE to "\"x\""))
        val s = SettingsRepository(kv).get()
        assertEquals(17, s.size); assertEquals("gold", s.accent); assertEquals("natural", s.voiceMode)
    }

    @Test fun themeLikeSetTheme() = runTest {
        val kv = InMemoryKvStore(mapOf(SettingsKeys.SETTINGS to """{"accent":"sage","palette":"sunset","pbase":"dark","pcls":"btm-pal btm-sunset btm-dk","tv":null,"future":7}""",
            SettingsKeys.PREFS to """{"size":21,"theme":"dark"}"""))
        val repo = SettingsRepository(kv)
        assertEquals("sunset", repo.get().currentTheme); assertEquals("Sunset", repo.get().themeLabel)

        repo.setTheme("sepia", systemDark = true)
        var set = obj(kv.get(SettingsKeys.SETTINGS)); var prefs = obj(kv.get(SettingsKeys.PREFS))
        assertNull(set["palette"]); assertNull(set["pbase"]); assertNull(set["pcls"]); assertFalse(set.containsKey("tv"))
        assertEquals("\"\"", set["themeMode"].toString()); assertEquals("\"sepia\"", prefs["theme"].toString())
        assertEquals("7", set["future"].toString()); assertEquals("21", prefs["size"].toString())
        assertEquals("sepia", repo.get().currentTheme)

        repo.setTheme("black", systemDark = false)
        assertEquals("black", repo.get().currentTheme); assertEquals("dark", repo.get().baseTheme)

        repo.setTheme("system", systemDark = false)
        set = obj(kv.get(SettingsKeys.SETTINGS)); prefs = obj(kv.get(SettingsKeys.PREFS))
        assertEquals("\"system\"", set["themeMode"].toString()); assertEquals("\"light\"", prefs["theme"].toString())
        repo.syncSystemTheme(systemDark = true)
        assertEquals("dark", repo.get().baseTheme); assertEquals("System", repo.get().themeLabel)
    }

    @Test fun paletteHiddenInNightModeAndOnAnotherBase() = runTest {
        val kv = InMemoryKvStore(mapOf(SettingsKeys.SETTINGS to """{"palette":"rose","pbase":"light","pcls":"btm-pal btm-rose btm-lt"}""", SettingsKeys.PREFS to """{"theme":"dark"}"""))
        assertEquals("dark", SettingsRepository(kv).get().currentTheme)
        kv.put(SettingsKeys.PREFS, """{"theme":"light"}""")
        assertEquals("rose", SettingsRepository(kv).get().currentTheme)
        kv.put(SettingsKeys.SETTINGS, """{"palette":"rose","pbase":"light","pcls":"x","mode":"night"}""")
        assertEquals("light", SettingsRepository(kv).get().currentTheme)
    }

    @Test fun nightModeOffPutsBackWhatItChanged() = runTest {
        // What setMode("night") leaves behind: theme forced dark, the old theme and themeMode in modeBackup.
        val kv = InMemoryKvStore(mapOf(
            SettingsKeys.SETTINGS to """{"mode":"night","modeBackup":{"prefs":{"theme":"sepia"},"themeMode":"black"},"modeAuto":true,"themeMode":"","accent":"rose"}""",
            SettingsKeys.PREFS to """{"theme":"dark","size":19}"""))
        val repo = SettingsRepository(kv)
        assertEquals("Night mode is on", repo.get().modeName)
        repo.setTheme("light", systemDark = false) // like the web: changing the theme turns Night off first
        val set = obj(kv.get(SettingsKeys.SETTINGS))
        assertEquals("\"\"", set["mode"].toString()); assertEquals("null", set["modeBackup"].toString()); assertEquals("false", set["modeAuto"].toString())
        assertEquals("\"rose\"", set["accent"].toString())
        assertEquals("light", repo.get().baseTheme); assertEquals(19, repo.get().size)

        kv.put(SettingsKeys.SETTINGS, """{"mode":"access","modeBackup":{"prefs":{"size":18}}}"""); kv.put(SettingsKeys.PREFS, """{"size":24}""")
        repo.modeOff()
        assertEquals(18, repo.get().size); assertEquals("", repo.get().mode)
    }

    @Test fun faceSizeAndReset() = runTest {
        val kv = InMemoryKvStore(mapOf(SettingsKeys.SETTINGS to """{"accent":"slate","radius":"round","dock":["today","aa"],"layout":"verse"}"""))
        val repo = SettingsRepository(kv)
        repo.setFace("condensed")
        assertEquals("condensed", repo.get().face); assertEquals("sans", repo.get().font)
        repo.setSize(40); assertEquals(30, repo.get().size)
        repo.setLineHeight(2.1); assertEquals(2.1, repo.get().lineHeight, 0.0)
        repo.resetAppearance()
        val set = obj(kv.get(SettingsKeys.SETTINGS)); val prefs = obj(kv.get(SettingsKeys.PREFS))
        assertEquals(setOf("dock"), set.keys) // the layout of the bottom bar is not part of "Reset look"
        assertEquals("17", prefs["size"].toString()); assertEquals("\"serif\"", prefs["font"].toString())
        assertEquals("1.78", prefs["lh"].toString()); assertEquals("\"dark\"", prefs["theme"].toString())
    }

    @Test fun modulePrefsKeepUnknownFieldsAndAiDepthIsAPlainString() = runTest {
        val kv = InMemoryKvStore(mapOf(SettingsKeys.STUDY_TOOLS to """{"words":true,"extra":{"a":1}}"""))
        val repo = SettingsRepository(kv)
        repo.patch(SettingsKeys.STUDY_TOOLS, mapOf("red" to false))
        assertEquals("""{"words":true,"extra":{"a":1},"red":false}""", kv.get(SettingsKeys.STUDY_TOOLS))
        assertFalse(repo.get().studyTool("red"))
        repo.setAiDepth("deep"); assertEquals("deep", kv.get(SettingsKeys.AI_DEPTH))
        repo.setAiDepth(""); assertNull(kv.get(SettingsKeys.AI_DEPTH))
        repo.setS(mapOf("tts" to 1.15)); assertEquals(1.15, repo.get().tts, 0.0)
    }

    @Test fun observeSeesNativeAndWebWrites() = runTest {
        val kv = InMemoryKvStore()
        val repo = SettingsRepository(kv)
        repo.setPref("size", 22)
        assertEquals(22, repo.observe().first().size)
        kv.applyWebSnapshot(mapOf(SettingsKeys.VOICE to """{"mode":"device"}"""), complete = false)
        assertEquals("device", repo.observe().first().voiceMode)
        assertTrue(repo.get().prefs is JsonObject)
    }
}
