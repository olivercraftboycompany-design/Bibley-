package com.bibley.feature.settings.data

import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.model.store.SettingsRepository
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToLong

/** bibley-settings.js PALETTES, CUSTOM_DEF and the custom theme maker (btDerive), ported number for number. */
internal object Palettes {
    data class Palette(val id: String, val name: String, val base: String, val grad: Boolean, val a: Long, val b: Long, val accent: Long)

    /** Colours from bibley-themes.css .btm-sw-<id> (the swatches). */
    val all = listOf(
        Palette("sunset", "Sunset", "dark", true, 0xFF321355, 0xFF9D4719, 0xFFFFD497),
        Palette("aurora", "Aurora", "dark", true, 0xFF0B5560, 0xFF4B2A85, 0xFF7FF0D6),
        Palette("ocean", "Ocean", "dark", false, 0xFF0C2A40, 0xFF0C2A40, 0xFF5FC3EC),
        Palette("forest", "Forest", "dark", false, 0xFF13291D, 0xFF13291D, 0xFF8FD08A),
        Palette("rose", "Rose", "light", false, 0xFFFCECEF, 0xFFFCECEF, 0xFFAC3960),
        Palette("midnight", "Midnight", "dark", false, 0xFF1B1233, 0xFF1B1233, 0xFFB9A2F2),
        Palette("sand", "Sand", "light", false, 0xFFECDCBC, 0xFFECDCBC, 0xFF7B501B),
        Palette("crimson", "Crimson", "dark", false, 0xFF2C0C12, 0xFF2C0C12, 0xFFFF8F80),
    )

    data class Custom(val accent: String = "#ffcf8a", val bg: String = "#3d1768", val bg2: String = "#c0571f", val grad: Boolean = true)
    val CUSTOM_DEF = Custom()

    /** customOf(s): CUSTOM_DEF, then the saved colours that are valid hex. */
    fun customOf(settings: JsonObject): Custom {
        val c = settings.o("custom") ?: JsonObject(emptyMap())
        fun col(k: String, d: String) = c.str(k)?.takeIf { hex(it) != null } ?: d
        val g = c["grad"]
        return Custom(col("accent", CUSTOM_DEF.accent), col("bg", CUSTOM_DEF.bg), col("bg2", CUSTOM_DEF.bg2), if (g == null) CUSTOM_DEF.grad else g.truthy())
    }

    // ---- btHex / btStr / btMix / btLum / btCon / btMin / btFix ----
    fun hex(h: String?): DoubleArray? {
        var s = (h ?: "").trim().removePrefix("#")
        if (s.length == 3) s = s.map { "$it$it" }.joinToString("")
        if (!Regex("^[0-9a-fA-F]{6}$").matches(s)) return null
        return doubleArrayOf(s.substring(0, 2).toInt(16).toDouble(), s.substring(2, 4).toInt(16).toDouble(), s.substring(4, 6).toInt(16).toDouble())
    }
    private fun jsRound(v: Double): Long = kotlin.math.floor(v + 0.5).toLong()
    fun str(c: DoubleArray): String = "#" + c.joinToString("") { max(0L, min(255L, jsRound(it))).toString(16).padStart(2, '0') }
    fun mix(a: DoubleArray, b: DoubleArray, t: Double) = DoubleArray(3) { a[it] + (b[it] - a[it]) * t }
    fun lum(c: DoubleArray): Double {
        fun f(v0: Double): Double { val v = v0 / 255; return if (v <= 0.03928) v / 12.92 else ((v + 0.055) / 1.055).pow(2.4) }
        return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    }
    fun contrast(a: DoubleArray, b: DoubleArray): Double { val x = lum(a); val y = lum(b); return (max(x, y) + 0.05) / (min(x, y) + 0.05) }
    private fun minCon(c: DoubleArray, list: List<DoubleArray>) = list.minOf { contrast(c, it) }
    private fun fix(c: DoubleArray, toward: DoubleArray, list: List<DoubleArray>, need: Double): DoubleArray {
        var t = 0.0; var out = c
        while (minCon(out, list) < need && t < 1) { t = min(1.0, t + 0.04); out = mix(c, toward, t) }
        return out
    }

    data class Derived(val dark: Boolean, val grad: Boolean, val vars: LinkedHashMap<String, String>, val ratio: Double)

    /** btDerive(o): the CSS variables of a custom theme, with text kept readable (≥ 4.5:1). */
    fun derive(o: Custom): Derived {
        val w = doubleArrayOf(255.0, 255.0, 255.0); val k = doubleArrayOf(0.0, 0.0, 0.0)
        var b1 = hex(o.bg) ?: doubleArrayOf(20.0, 27.0, 46.0)
        var b2: DoubleArray? = if (o.grad) (hex(o.bg2) ?: b1) else null
        val acc0 = hex(o.accent) ?: doubleArrayOf(201.0, 168.0, 103.0)
        fun stops(): List<DoubleArray> = b2?.let { listOf(b1, it, mix(b1, it, 0.5), mix(b1, it, 0.35)) } ?: listOf(b1)
        val dark = minCon(w, stops()) >= minCon(k, stops())
        val ink = if (dark) mix(w, acc0, 0.06) else mix(doubleArrayOf(18.0, 18.0, 24.0), acc0, 0.12)
        val away = if (dark) k else w
        fun dimOf(list: List<DoubleArray>) = list.minOf { contrast(mix(it, ink, 0.8), it) }
        var i = 0
        while (i < 25 && dimOf(stops()) < 4.5) { b1 = mix(b1, away, 0.04); b2?.let { b2 = mix(it, away, 0.04) }; i++ }
        val mid = b2?.let { mix(b1, it, 0.35) } ?: b1
        val header = mix(b1, k, if (dark) 0.22 else 0.05)
        val panel = mix(mid, k, if (dark) 0.12 else 0.03)
        val all = stops() + listOf(header, panel)
        val gold = fix(acc0, ink, all, 4.5)
        val red = fix(if (dark) doubleArrayOf(255.0, 138.0, 128.0) else doubleArrayOf(179.0, 38.0, 30.0), ink, all, 4.5)
        val g = str(gold); val n = str(ink)
        val vars = linkedMapOf(
            "--bg" to str(mid), "--bg-header" to str(header), "--bg-panel" to str(panel), "--ink" to n, "--ink-dim" to n + "cc", "--ink-faint" to n + "a3",
            "--gold" to g, "--gold-soft" to str(mix(gold, ink, if (dark) 0.45 else 0.3)), "--border" to g + "45",
            "--panel-border" to str(mix(mid, ink, if (dark) 0.18 else 0.15)),
            "--ui-hair" to g + "2e", "--ui-surface" to (if (dark) "#ffffff0d" else "#ffffff73"), "--ui-surface-2" to (if (dark) "#ffffff14" else "#ffffffa6"),
            "--ui-press" to g + "24", "--st8-red" to str(red), "--btm-bg1" to str(b1), "--btm-bg2" to str(b2 ?: b1),
        )
        return Derived(dark, b2 != null, vars, jsRound(minCon(ink, all) * 10) / 10.0)
    }

    /** paletteState(id, custom): what setPalette saves. Null for an unknown id. */
    fun state(id: String, custom: Custom): Map<String, Any?>? {
        if (id == "custom") {
            val d = derive(custom)
            return linkedMapOf("palette" to "custom", "pbase" to (if (d.dark) "dark" else "light"),
                "pcls" to "btm-pal btm-custom " + (if (d.dark) "btm-dk" else "btm-lt") + (if (d.grad) " btm-grad" else ""),
                "tv" to JsonObject(d.vars.mapValues { JsonPrimitive(it.value) }),
                "custom" to JsonObject(mapOf("accent" to JsonPrimitive(custom.accent), "bg" to JsonPrimitive(custom.bg), "bg2" to JsonPrimitive(custom.bg2), "grad" to JsonPrimitive(custom.grad))))
        }
        val p = all.firstOrNull { it.id == id } ?: return null
        return linkedMapOf("palette" to id, "pbase" to p.base,
            "pcls" to "btm-pal btm-$id " + (if (p.base == "dark") "btm-dk" else "btm-lt") + (if (p.grad) " btm-grad" else ""), "tv" to JsonNull)
    }
}

/** setPalette(id, custom) / BibleySettings.setTheme(palette): Night and Prayer end first, like the web's tiles. */
internal class PaletteRepository(private val kv: KvStore, private val repo: SettingsRepository, private val modes: ModesRepository) {
    suspend fun setPalette(id: String, custom: Palettes.Custom? = null) {
        val cur = repo.get()
        if (cur.mode == "night" || cur.mode == "prayer") modes.setMode("")
        val s = obj(kv.get(SettingsKeys.SETTINGS))
        val st = Palettes.state(id, custom ?: Palettes.customOf(s)) ?: return
        if (repo.get().baseTheme != st["pbase"]) repo.setPref("theme", st["pbase"] as String)
        repo.setS(linkedMapOf<String, Any?>("themeMode" to "") + st)
    }
}

/** The colour picker's HSV maths (pure, so the desktop build shares it). */
internal object Hsv {
    fun toHex(h: Float, s: Float, v: Float): String {
        val c = v * s; val hp = (h % 360f) / 60f; val x = c * (1 - kotlin.math.abs(hp % 2 - 1))
        val (r, g, b) = when { hp < 1 -> Triple(c, x, 0f); hp < 2 -> Triple(x, c, 0f); hp < 3 -> Triple(0f, c, x); hp < 4 -> Triple(0f, x, c); hp < 5 -> Triple(x, 0f, c); else -> Triple(c, 0f, x) }
        val m = v - c
        return "#" + listOf(r, g, b).joinToString("") { ((it + m) * 255).roundToLong().coerceIn(0, 255).toString(16).padStart(2, '0') }
    }
    fun fromHex(hex: String): FloatArray {
        val c = Palettes.hex(hex) ?: return floatArrayOf(0f, 0f, 0f)
        val r = (c[0] / 255).toFloat(); val g = (c[1] / 255).toFloat(); val b = (c[2] / 255).toFloat()
        val mx = maxOf(r, g, b); val mn = minOf(r, g, b); val d = mx - mn
        val h = when { d == 0f -> 0f; mx == r -> 60 * (((g - b) / d) % 6); mx == g -> 60 * ((b - r) / d + 2); else -> 60 * ((r - g) / d + 4) }.let { if (it < 0) it + 360 else it }
        return floatArrayOf(h, if (mx == 0f) 0f else d / mx, mx)
    }
}
