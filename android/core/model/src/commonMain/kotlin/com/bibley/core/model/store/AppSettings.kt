package com.bibley.core.model.store

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull

/**
 * The localStorage keys behind the web's Settings (bibley-settings.js and the modules it drives). Same names, same
 * JSON: the native Settings screens and the web read and write one set of settings.
 */
object SettingsKeys {
    /** Reader text: {size, font, lh, theme} (bibley-features.js FX.prefs). */
    const val PREFS = "bibley_prefs_v1"
    /** Everything else in Settings: theme mode, accent, face, layout, modes, dock… (bibley-settings.js S()). */
    const val SETTINGS = WebKeys.SETTINGS
    const val FLAGS = "bibley_flags_v1"
    const val SECTIONS = "bibley_sections_v1"
    const val STUDY_TOOLS = "bibley_study_v1"
    const val FATHERS = "bibley_fathers_v1"
    const val EXPLORE = "bibley_explore_v1"
    const val READING = "bibley_reading_v1"
    const val VOICE = "bibley_voice_v1"
    const val NARRATION = "bibley_narration_v1"
    const val VOICECLEAN = "bibley_voiceclean_v1"
    const val DRAMA = "bibley_drama_v1"
    const val MEMVERSE_PREFS = WebKeys.MEMORY_VERSES_PREFS
    const val PROGRESS_PREFS = "bibley_progress_prefs_v1"
    const val WRITE = "bibley_write_v1"
    const val RECAP = "bibley_recap_v1"
    /** A plain string ("simple" / "deep"), not JSON; missing = normal. */
    const val AI_DEPTH = "bibley_ai_depth_v1"
    const val MEMORY_PREFS = "bibley_memory_prefs_v1"
    /** Time with God options {minutes, chime, dnd} (bibley-device.js). */
    const val DEVICE = "bibley_device_v1"
    const val ACCOUNT = WebKeys.ACCOUNT

    /** Every key above: the native Settings screens observe these. */
    val all = listOf(PREFS, SETTINGS, FLAGS, SECTIONS, STUDY_TOOLS, FATHERS, EXPLORE, READING, VOICE, NARRATION, VOICECLEAN, DRAMA,
        MEMVERSE_PREFS, PROGRESS_PREFS, WRITE, RECAP, AI_DEPTH, MEMORY_PREFS, DEVICE, ACCOUNT)
}

/** The web's option lists, same ids and names (bibley-settings.js THEMES, ACCENTS, FACES, PALETTES, MODES). */
object SettingsOptions {
    data class Theme(val id: String, val name: String)
    data class Accent(val id: String, val name: String, val onDark: Long, val onLight: Long)
    data class Face(val id: String, val name: String, val kind: String)
    data class Mode(val id: String, val name: String, val sub: String)
    data class Voice(val id: String, val name: String, val about: String)

    val themes = listOf(Theme("dark", "Dark"), Theme("light", "Light"), Theme("sepia", "Sepia"), Theme("black", "True black"), Theme("system", "System"))
    val palettes = listOf("sunset" to "Sunset", "aurora" to "Aurora", "ocean" to "Ocean", "forest" to "Forest", "rose" to "Rose",
        "midnight" to "Midnight", "sand" to "Sand", "crimson" to "Crimson", "custom" to "Custom")
    val accents = listOf(Accent("gold", "Gold", 0xFFC9A867, 0xFF8A6420), Accent("sage", "Sage", 0xFF9CB79A, 0xFF4F7350),
        Accent("slate", "Slate blue", 0xFF93ABD0, 0xFF3F5F8C), Accent("rose", "Clay rose", 0xFFCF9F94, 0xFF95544A),
        Accent("lavender", "Lavender", 0xFFAD9FD2, 0xFF64568F))
    val faces = listOf(Face("source", "Source Serif", "serif"), Face("georgia", "Classic serif", "serif"), Face("fraunces", "Fraunces", "serif"),
        Face("sans", "System sans", "sans"), Face("condensed", "Condensed sans", "sans"))
    val modes = listOf(
        Mode("focus", "Focus", "Just the words. Hides the bottom bar and extra buttons."),
        Mode("night", "Night", "Warm, dim and easy on the eyes after dark."),
        Mode("kids", "Simple", "Bigger text and fewer buttons. Good for kids."),
        Mode("study", "Study", "Verse numbers, one verse per line, notes marked."),
        Mode("prayer", "Prayer", "Calm colours, Time with God first on Today."),
        Mode("lowdata", "Low data", "System fonts and no animations. Offline Bibles work as usual."),
        Mode("access", "Accessibility", "Large text, high contrast and reduced motion."),
    )
    /** bibley-voice.js VOICES: the readers offered in Settings > Audio. */
    val voices = listOf(Voice("af_heart", "Heart", "Warm · American"), Voice("am_michael", "Michael", "Calm · American"),
        Voice("bf_emma", "Emma", "Gentle · British"), Voice("bm_george", "George", "Deep · British"),
        Voice("af_bella", "Bella", "Bright · American"), Voice("am_fenrir", "Caleb", "Strong · American"))

    const val SIZE_MIN = 14
    const val SIZE_MAX = 30
    /** The web's default text size on a phone (max-width 700px); 19 on wider screens. */
    const val PHONE_SIZE = 17
    const val DEFAULT_LH = 1.78
    const val DEFAULT_TTS = 0.95
}

/** A snapshot of every setting the native Settings shows, read with the web's defaults. */
data class AppSettings(
    val prefs: JsonObject,
    val settings: JsonObject,
    val flags: JsonObject,
    val sections: JsonObject,
    val studyTools: JsonObject,
    val fathers: JsonObject,
    val explore: JsonObject,
    val reading: JsonObject,
    val voice: JsonObject,
    val narration: JsonObject,
    val voiceclean: JsonObject,
    val drama: JsonObject,
    val memVerse: JsonObject,
    val progress: JsonObject,
    val write: JsonObject,
    val recap: JsonObject,
    val aiDepth: String,
    val memoryPrefs: JsonObject = JsonObject(emptyMap()),
    val device: JsonObject = JsonObject(emptyMap()),
    val account: JsonObject = JsonObject(emptyMap()),
    val defaultSize: Int = SettingsOptions.PHONE_SIZE,
) {
    // ---- FX.prefs (PREF_DEF) ----
    val size: Int get() = prefs.num("size")?.toInt() ?: defaultSize
    val font: String get() = prefs.str("font") ?: "serif"
    val lineHeight: Double get() = prefs.num("lh") ?: SettingsOptions.DEFAULT_LH
    /** The reader theme the web applies: dark / light / sepia. */
    val baseTheme: String get() = prefs.str("theme") ?: "dark"

    // ---- S() with DEF ----
    private fun s(k: String, d: String) = settings.str(k) ?: d
    val themeMode: String get() = s("themeMode", "")
    val accent: String get() = s("accent", "gold")
    val face: String get() = settings.str("face")?.takeIf { it.isNotEmpty() } ?: if (font == "sans") "sans" else "source"
    val width: String get() = s("width", "normal")
    val margin: String get() = s("margin", "m")
    val vnum: String get() = s("vnum", "sup")
    val layout: String get() = s("layout", "paragraph")
    val density: String get() = s("density", "comfortable")
    val radius: String get() = s("radius", "soft")
    val motion: String get() = s("motion", "on")
    val labels: Boolean get() = settings.bool("labels") ?: true
    val tts: Double get() = settings.num("tts") ?: SettingsOptions.DEFAULT_TTS
    val mode: String get() = s("mode", "")
    val palette: String? get() = settings.str("palette")?.takeIf { it.isNotEmpty() }

    /** modeOpts(id): each option's default from MODES, then the saved ones. Only the access contrast matters here. */
    private val accessContrast: Boolean get() = ((settings["modeOpts"] as? JsonObject)?.get("access") as? JsonObject)?.bool("contrast") ?: true

    /** paletteOn(s, p): a colour theme only shows on its own base theme and outside Night, Prayer and high contrast. */
    val paletteOn: Boolean get() {
        val pal = palette ?: return false
        val pbase = settings.str("pbase") ?: return false
        settings.str("pcls")?.takeIf { it.isNotEmpty() } ?: return false
        if (pal.isEmpty() || baseTheme != pbase) return false
        if (mode == "night" || mode == "prayer") return false
        return !(mode == "access" && accessContrast)
    }

    /** currentTheme(): a palette id, black, system, or the base theme. */
    val currentTheme: String get() = when {
        paletteOn -> palette!!
        themeMode == "black" -> "black"
        themeMode == "system" -> "system"
        else -> baseTheme
    }

    /** themeLabel(currentTheme()). */
    val themeLabel: String get() {
        val th = currentTheme
        if (th == "custom") return "Custom"
        return SettingsOptions.themes.firstOrNull { it.id == th }?.name ?: SettingsOptions.palettes.firstOrNull { it.first == th }?.second ?: "Dark"
    }

    val faceName: String get() = SettingsOptions.faces.firstOrNull { it.id == face }?.name ?: "Source Serif"
    val modeName: String get() = SettingsOptions.modes.firstOrNull { it.id == mode }?.let { it.name + " mode is on" } ?: "Focus, Night, Simple, Study and more"
    val testerUnlocked: Boolean get() = flags.bool("unlocked") == true

    // ---- module prefs, each with its module's defaults ----
    val sectionHeadings: Boolean get() = sections.bool("head") != false
    val sectionContext: Boolean get() = sections.bool("ctx") != false
    fun studyTool(k: String): Boolean = studyTools.bool(k) ?: true // words, xref, fathers, red, comm
    val fathersLibrary: Boolean get() = fathers.bool("fathers") ?: true
    val summaLibrary: Boolean get() = fathers.bool("summa") ?: true
    fun explore(k: String): Boolean = explore.bool(k) ?: (k != "share") // maps, images, friends true; share false
    val compareDiff: Boolean get() = reading.bool("diff") != false
    val voiceMode: String get() = if (voice.str("mode") == "device") "device" else "natural"
    val voiceId: String get() = voice.str("voice")?.takeIf { v -> SettingsOptions.voices.any { it.id == v } } ?: "af_heart"
    val narrationOn: Boolean get() = narration.bool("on") != false
    val voicecleanOn: Boolean get() = voiceclean.bool("on") != false
    val keepPlaying: Boolean get() = drama.bool("cont") != false
    val memVersesOn: Boolean get() = memVerse.bool("on") != false
    val memVerseGoal: Int get() = memVerse.num("goal")?.toInt() ?: 0
    val memVerseTranslation: String get() = if (memVerse.str("tr") == "added") "added" else "reader"
    val progressOn: Boolean get() = progress.bool("on") != false
    val writingHelper: Boolean get() = write.bool("helper") != false
    val proverbMaker: Boolean get() = write.bool("proverb") != false
    val recapToday: Boolean get() = recap.bool("today") != false
    val recapWeek: String get() = recap.str("ws")?.takeIf { it == "0" || it == "1" } ?: "auto"
    /** Time with God: switch on the phone's Do Not Disturb for the session (default on). */
    val focusDnd: Boolean get() = device.bool("dnd") != false

    // ---- account (bibley_account_v1 {token, user}) and memory (on by choice, otherwise while signed in) ----
    private val user: JsonObject? get() = account["user"] as? JsonObject
    val signedIn: Boolean get() = !account.str("token").isNullOrEmpty() && user != null
    val username: String? get() = if (signedIn) user?.str("username") else null
    val memoryOn: Boolean get() = memoryPrefs.bool("on") ?: signedIn
}

private fun JsonObject.str(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
private fun JsonObject.num(k: String): Double? = (this[k] as? JsonPrimitive)?.takeIf { !it.isString }?.doubleOrNull
private fun JsonObject.bool(k: String): Boolean? = (this[k] as? JsonPrimitive)?.takeIf { !it.isString }?.booleanOrNull

private fun json(v: Any?): JsonElement = when (v) {
    null -> JsonNull
    is JsonElement -> v
    is Boolean -> JsonPrimitive(v)
    is Int -> JsonPrimitive(v)
    is Long -> JsonPrimitive(v)
    is Double -> JsonPrimitive(v)
    is String -> JsonPrimitive(v)
    is List<*> -> JsonArray(v.map(::json))
    else -> error("unsupported setting value: $v")
}

/**
 * Reads and writes the web's settings keys, following bibley-settings.js exactly (setS, setTheme, setMode(""),
 * reset). Objects are edited in place, so fields this code doesn't know survive.
 *
 * [systemDark] answers prefers-color-scheme for the "System" theme.
 */
class SettingsRepository(private val kv: KvStore, private val defaultSize: Int = SettingsOptions.PHONE_SIZE) {

    fun observe(): Flow<AppSettings> {
        val flows = SettingsKeys.all.map { kv.observe(it) }
        return combine(flows) { v -> decode(SettingsKeys.all.zip(v.toList()).toMap()) }
    }

    suspend fun get(): AppSettings = decode(SettingsKeys.all.associateWith { kv.get(it) })

    private fun decode(raw: Map<String, String?>) = AppSettings(
        prefs = parseObject(raw[SettingsKeys.PREFS]), settings = parseObject(raw[SettingsKeys.SETTINGS]), flags = parseObject(raw[SettingsKeys.FLAGS]),
        sections = parseObject(raw[SettingsKeys.SECTIONS]), studyTools = parseObject(raw[SettingsKeys.STUDY_TOOLS]),
        fathers = parseObject(raw[SettingsKeys.FATHERS]), explore = parseObject(raw[SettingsKeys.EXPLORE]), reading = parseObject(raw[SettingsKeys.READING]),
        voice = parseObject(raw[SettingsKeys.VOICE]), narration = parseObject(raw[SettingsKeys.NARRATION]), voiceclean = parseObject(raw[SettingsKeys.VOICECLEAN]),
        drama = parseObject(raw[SettingsKeys.DRAMA]), memVerse = parseObject(raw[SettingsKeys.MEMVERSE_PREFS]), progress = parseObject(raw[SettingsKeys.PROGRESS_PREFS]),
        write = parseObject(raw[SettingsKeys.WRITE]), recap = parseObject(raw[SettingsKeys.RECAP]), aiDepth = raw[SettingsKeys.AI_DEPTH].orEmpty(),
        memoryPrefs = parseObject(raw[SettingsKeys.MEMORY_PREFS]), device = parseObject(raw[SettingsKeys.DEVICE]), account = parseObject(raw[SettingsKeys.ACCOUNT]),
        defaultSize = defaultSize,
    )

    /** Object.assign(load(key, {}), patch) then save: a null value removes the field. */
    suspend fun patch(key: String, patch: Map<String, Any?>) {
        val o = parseObject(kv.get(key)).toMutableMap()
        patch.forEach { (k, v) -> if (v == null) o.remove(k) else o[k] = json(v) }
        kv.put(key, JsonObject(o).text())
    }

    /** setS(patch) */
    suspend fun setS(patch: Map<String, Any?>) = patch(SettingsKeys.SETTINGS, patch)

    /** FX.prefs.set(k, v) */
    suspend fun setPref(k: String, v: Any) = patch(SettingsKeys.PREFS, mapOf(k to v))

    /** BibleySettings.setTheme(t) for the five base themes (palettes stay in the web's Potter's Wheel). */
    suspend fun setTheme(t: String, systemDark: Boolean) {
        val cur = get()
        if (cur.mode == "night" || cur.mode == "prayer") modeOff()
        clearPalette()
        when (t) {
            "black" -> { setS(mapOf("themeMode" to "black")); setPref("theme", "dark") }
            "system" -> { setS(mapOf("themeMode" to "system")); syncSystemTheme(systemDark) }
            else -> { setS(mapOf("themeMode" to "")); setPref("theme", t) }
        }
    }

    /** syncSystemTheme(): the System theme follows the phone's dark mode. */
    suspend fun syncSystemTheme(systemDark: Boolean) {
        val cur = get()
        if (cur.themeMode != "system") return
        val want = if (systemDark) "dark" else "light"
        if (cur.prefs.str("theme") != want) setPref("theme", want)
    }

    /** clearPalette() */
    suspend fun clearPalette() {
        val o = parseObject(kv.get(SettingsKeys.SETTINGS))
        if (o["palette"] == null || o["palette"] == JsonNull || o.str("palette") == "") return
        patch(SettingsKeys.SETTINGS, mapOf("palette" to null, "pbase" to null, "pcls" to null, "tv" to null))
    }

    /** Font tiles: setS({face}) and FX.prefs.set("font", serif|sans). */
    suspend fun setFace(id: String) {
        val f = SettingsOptions.faces.firstOrNull { it.id == id } ?: return
        setS(mapOf("face" to f.id))
        setPref("font", f.kind)
    }

    suspend fun setSize(px: Int) = setPref("size", px.coerceIn(SettingsOptions.SIZE_MIN, SettingsOptions.SIZE_MAX))
    suspend fun setLineHeight(lh: Double) = setPref("lh", lh)

    /** setMode(""): puts back what the mode changed (its backup), then clears it. */
    suspend fun modeOff() {
        val s = parseObject(kv.get(SettingsKeys.SETTINGS))
        val mode = s.str("mode").orEmpty()
        if (mode.isNotEmpty()) {
            val b = s["modeBackup"] as? JsonObject
            (b?.get("prefs") as? JsonObject)?.forEach { (k, v) -> patch(SettingsKeys.PREFS, mapOf(k to v)) }
            if (b != null && b.containsKey("themeMode")) setS(mapOf("themeMode" to b["themeMode"]))
        }
        setS(mapOf("mode" to "", "modeBackup" to JsonNull, "modeAuto" to false))
    }

    /** The Potter's Wheel "Reset look, text and reading view". */
    suspend fun resetAppearance() {
        if (get().mode.isNotEmpty()) modeOff()
        patch(SettingsKeys.SETTINGS, RESET_KEYS.associateWith { null })
        patch(SettingsKeys.PREFS, mapOf("size" to defaultSize, "font" to "serif", "lh" to SettingsOptions.DEFAULT_LH, "theme" to "dark"))
    }

    /** Study AI answers: "simple" / "" (normal, the key is removed) / "deep". */
    suspend fun setAiDepth(v: String) = kv.put(SettingsKeys.AI_DEPTH, v.ifEmpty { null })

    companion object {
        val RESET_KEYS = listOf("themeMode", "accent", "face", "width", "margin", "vnum", "layout", "density", "radius", "motion", "labels",
            "palette", "pbase", "pcls", "tv", "custom")
    }
}
