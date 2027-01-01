package com.bibley.feature.settings.data

import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.model.store.SettingsRepository
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.util.Calendar
import java.util.TimeZone
import kotlin.math.PI
import kotlin.math.acos
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin

/** bibley-settings.js MODES, with each option's default and kind (switch, choice or range). */
internal object Modes {
    sealed interface Kind
    data object Switch : Kind
    data class Choice(val options: List<Pair<String, String>>) : Kind
    data object Range : Kind

    data class Opt(val key: String, val label: String, val def: JsonElement, val kind: Kind)
    data class Def(val id: String, val name: String, val sub: String, val opts: List<Opt>)

    private fun sw(k: String, l: String) = Opt(k, l, JsonPrimitive(true), Switch)

    val all = listOf(
        Def("focus", "Focus", "Just the words. Hides the bottom bar and extra buttons.", listOf(sw("dock", "Hide the bottom bar"), sw("top", "Hide extra top-bar buttons"))),
        Def("night", "Night", "Warm, dim and easy on the eyes after dark.", listOf(
            Opt("warmth", "Warmth", JsonPrimitive("med"), Choice(listOf("low" to "Low", "med" to "Medium", "high" to "High"))),
            Opt("dim", "Dim the screen", JsonPrimitive(25), Range))),
        Def("kids", "Simple", "Bigger text and fewer buttons. Good for kids.", listOf(sw("size", "Bigger text"), sw("simple", "Simpler navigation"))),
        Def("study", "Study", "Verse numbers, one verse per line, notes marked.", listOf(sw("lines", "One verse per line"), sw("marks", "Mark notes and highlights clearly"))),
        Def("prayer", "Prayer", "Calm colours, Time with God first on Today.", listOf(sw("start", "Open Time with God when turned on"))),
        Def("lowdata", "Low data", "System fonts and no animations. Offline Bibles work as usual.", listOf(sw("fonts", "Use system fonts"), sw("motion", "Turn off animations"))),
        Def("access", "Accessibility", "Large text, high contrast and reduced motion.", listOf(sw("size", "Large text"), sw("contrast", "High contrast"), sw("motion", "Reduce motion"))),
    )

    fun def(id: String): Def? = all.firstOrNull { it.id == id }

    /** modeOpts(id): the defaults, then what was saved in settings.modeOpts[id]. */
    fun opts(settings: JsonObject, id: String): Map<String, JsonElement> {
        val m = def(id) ?: return emptyMap()
        val out = LinkedHashMap<String, JsonElement>()
        m.opts.forEach { out[it.key] = it.def }
        settings.o("modeOpts")?.o(id)?.forEach { (k, v) -> out[k] = v }
        return out
    }

    /** DEF.night merged with what's saved. */
    data class Night(val on: Boolean, val type: String, val start: String, val end: String)
    fun night(settings: JsonObject): Night {
        val n = settings.o("night") ?: JsonObject(emptyMap())
        return Night(n.bool("on") ?: false, n.str("type") ?: "time", n.str("start") ?: "21:30", n.str("end") ?: "06:30")
    }

    fun toMin(hm: String): Int {
        val p = hm.split(":")
        return (p.getOrNull(0)?.toIntOrNull() ?: 0) * 60 + (p.getOrNull(1)?.toIntOrNull() ?: 0)
    }
    fun hm(mins: Int): String { val m = ((mins % 1440) + 1440) % 1440; return "%02d:%02d".format(m / 60, m % 60) }

    /** sunsetMin(d): sunset in minutes after midnight at latitude 38, from the time zone (the web's estimate). */
    fun sunsetMin(nowMillis: Long = System.currentTimeMillis(), tz: TimeZone = TimeZone.getDefault()): Int {
        val cal = Calendar.getInstance(tz).apply { timeInMillis = nowMillis }
        val doy = cal.get(Calendar.DAY_OF_YEAR)
        val lat = 38 * PI / 180
        val decl = 23.44 * PI / 180 * sin(2 * PI * (284 + doy) / 365)
        val x = (sin(-0.833 * PI / 180) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl))
        val ha = acos(x.coerceIn(-1.0, 1.0)) * 180 / PI
        return (720 + ha * 4).roundToInt()
    }

    /** nightWindow(now): whether the schedule's window contains [nowMin]. */
    fun inWindow(n: Night, nowMin: Int, sunset: Int): Boolean {
        val start = if (n.type == "sunset") sunset else toMin(n.start)
        val end = toMin(n.end)
        return if (start <= end) nowMin in start until end else nowMin >= start || nowMin < end
    }
}

/** setMode / setModeOpt / the Night schedule, exactly as bibley-settings.js does them. */
internal class ModesRepository(private val kv: KvStore, private val repo: SettingsRepository) {

    private suspend fun raw() = obj(kv.get(SettingsKeys.SETTINGS))

    /** setMode(id, {auto}): undo the current mode from its backup, then apply [id] ("" = off). */
    suspend fun setMode(id: String, auto: Boolean = false) {
        val s = raw()
        if (!s.str("mode").isNullOrEmpty()) {
            val b = s.o("modeBackup")
            b?.o("prefs")?.forEach { (k, v) -> repo.patch(SettingsKeys.PREFS, mapOf(k to v)) }
            if (b != null && b.containsKey("themeMode")) repo.setS(mapOf("themeMode" to b["themeMode"]))
        }
        if (id.isEmpty() || Modes.def(id) == null) { repo.setS(mapOf("mode" to "", "modeBackup" to JsonNull, "modeAuto" to false)); return }
        val st = repo.get()
        val o = Modes.opts(st.settings, id)
        val patch: Map<String, Any> = when {
            id == "kids" && o["size"].truthy() -> mapOf("size" to max(st.size, 22))
            id == "access" && o["size"].truthy() -> mapOf("size" to max(st.size, 24))
            id == "night" || id == "prayer" -> mapOf("theme" to "dark")
            else -> emptyMap()
        }
        val backPrefs = patch.keys.associateWith { k -> if (k == "size") jsonOf(st.size) else jsonOf(st.baseTheme) }
        val back = LinkedHashMap<String, JsonElement>()
        back["prefs"] = JsonObject(backPrefs)
        val calm = id == "night" || id == "prayer"
        if (calm) back["themeMode"] = JsonPrimitive(st.themeMode)
        val extra = linkedMapOf<String, Any?>("mode" to id, "modeBackup" to JsonObject(back), "modeAuto" to auto)
        if (calm) extra["themeMode"] = ""
        repo.setS(extra)
        patch.forEach { (k, v) -> repo.setPref(k, v) }
    }

    /** setModeOpt(id, k, v): saved in settings.modeOpts[id]; a size change re-applies the running mode. */
    suspend fun setOpt(id: String, k: String, v: JsonElement) {
        val s = raw()
        val all = (s.o("modeOpts") ?: JsonObject(emptyMap())).toMutableMap()
        all[id] = JsonObject((all[id] as? JsonObject ?: JsonObject(emptyMap())) + (k to v))
        repo.setS(mapOf("modeOpts" to JsonObject(all)))
        if (s.str("mode") == id && k == "size") setMode(id)
    }

    /** setS({night: Object.assign({}, S().night, patch)}). */
    suspend fun setNight(patch: Map<String, Any?>) {
        val n = Modes.night(raw())
        val cur = linkedMapOf<String, Any?>("on" to n.on, "type" to n.type, "start" to n.start, "end" to n.end)
        val saved = raw().o("night")?.toMutableMap() ?: mutableMapOf()
        cur.forEach { (k, v) -> saved[k] = jsonOf(v) }
        patch.forEach { (k, v) -> saved[k] = jsonOf(v) }
        repo.setS(mapOf("night" to JsonObject(saved)))
    }
}
