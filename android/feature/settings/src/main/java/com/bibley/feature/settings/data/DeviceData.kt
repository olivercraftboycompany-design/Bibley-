package com.bibley.feature.settings.data

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.SettingsKeys
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.roundToInt

/** FX.backup (bibley-features.js): the same keys and file shape, so a native export imports on the web and back. */
internal object Backup {
    private val SNB = listOf("bibley_nb_v1_notebooks", "bibley_nb_v1_notes", "bibley_nb_v1_meta", "bibley_nb_v1_books")
    val KEYS = listOf("bible_highlights_v2", "bible_bookmarks_v2", "bibley_notes_v1", "bibley_vbm_v1", "bibley_plan_v1", "bibley_read_v1",
        "bibley_activity_v1", "bibley_prefs_v1", "bibley_notebook_v1") + SNB + listOf("bibley_daylog_v1", "bibley_memverses_v1",
        "bibley_memverses_prefs_v1", "bibley_myplans_v1", "bibley_plan_stash_v1")

    /** exportBackup(): {app, kind, v, exported, data}, JSON.stringify(…, null, 1). Values that aren't JSON are skipped. */
    suspend fun export(kv: KvStore, isoNow: String): String {
        val data = LinkedHashMap<String, JsonElement>()
        for (k in KEYS) {
            val raw = kv.get(k) ?: continue
            val v = runCatching { BibleyJson.parseToJsonElement(raw) }.getOrNull() ?: continue
            if (v is kotlinx.serialization.json.JsonNull) continue
            data[k] = v
        }
        val root = JsonObject(linkedMapOf("app" to JsonPrimitive("Bibley"), "kind" to JsonPrimitive("backup"), "v" to JsonPrimitive(1),
            "exported" to JsonPrimitive(isoNow), "data" to JsonObject(data)))
        return pretty(root, 0)
    }

    /** JSON.stringify with a 1-space indent. */
    private fun pretty(e: JsonElement, d: Int): String {
        val pad = " ".repeat(d + 1); val end = " ".repeat(d)
        return when (e) {
            is JsonObject -> if (e.isEmpty()) "{}" else e.entries.joinToString(",\n", "{\n", "\n$end}") { (k, v) -> pad + JsonPrimitive(k).text() + ": " + pretty(v, d + 1) }
            is JsonArray -> if (e.isEmpty()) "[]" else e.joinToString(",\n", "[\n", "\n$end]") { pad + pretty(it, d + 1) }
            else -> e.text()
        }
    }

    /** importBackup's check: a Bibley backup has app "Bibley" and a data object. Returns how many kinds of data it holds. */
    fun check(text: String): Int? {
        val j = runCatching { BibleyJson.parseToJsonElement(text) as? JsonObject }.getOrNull() ?: return null
        if (j.str("app") != "Bibley") return null
        val d = j["data"] as? JsonObject ?: return null
        return d.size
    }

    /** Runs the web's own importBackup (it merges into every module) without showing the web. */
    fun importJs(text: String): String = "(function(){var F=window.BibleyFX;if(!F||!F.backup)return false;F.backup.importText(" +
        JsonPrimitive(text).text() + ");return true})()"

    /** kb(n) */
    fun kb(n: Long): String = if (n > 1048576) "%.1f MB".format(n / 1048576.0) else "%.1f KB".format(n / 1024.0)
    /** storageRows(): each key's size as the web counts it (UTF-16: 2 bytes a character), biggest first. */
    fun sizes(entries: Map<String, String>): List<Pair<String, Long>> = entries.map { (k, v) -> k to (k.length + v.length) * 2L }.sortedByDescending { it.second }
}

/** bibley-app-background.js: {id, dim} in bibley_appbg_v1 (the photo itself stays in the web's IndexedDB). */
internal object AppBackground {
    const val KEY = "bibley_appbg_v1"
    data class Preset(val id: String, val name: String, val colors: List<Long>, val radial: Boolean = false)
    /** The CSS gradients as their colour stops (drawn as a linear or radial brush). */
    val PRESETS = listOf(
        Preset("none", "None", emptyList()),
        Preset("dawn", "Dawn", listOf(0xFFF6C28B, 0xFFE48A76, 0xFF7D5A8C, 0xFF2C3561)),
        Preset("galilee", "Galilee", listOf(0xFF9FD3E0, 0xFF4F9DB8, 0xFF1F5F84, 0xFF0E2F4C)),
        Preset("olive", "Olive grove", listOf(0xFFC8CF8E, 0xFF7C8A4A, 0xFF3D4A2A, 0xFF1D2416), radial = true),
        Preset("desert", "Desert night", listOf(0xFFF1D9A0, 0xFFA0603E, 0xFF3B2140, 0xFF100C1F), radial = true),
        Preset("glass", "Stained glass", listOf(0xFFC0392B, 0xFF2E6FB5, 0xFFD4A017, 0xFF2A8A5A, 0xFF1A1430)),
        Preset("parchment", "Parchment", listOf(0xFFFBF3DF, 0xFFECDCB4, 0xFFCDB37F), radial = true),
        Preset("slate", "Slate", listOf(0xFF2B3444)),
        Preset("sage", "Sage", listOf(0xFF8FA58A)),
        Preset("custom", "Your photo", emptyList()),
    )
    data class State(val id: String, val dim: Double)
    fun get(raw: String?): State {
        val v = obj(raw)
        return State(v.str("id")?.takeIf { id -> PRESETS.any { it.id == id } } ?: "none", (v.num("dim") ?: 0.72).coerceIn(0.4, 0.92))
    }
    /** set(patch): Object.assign(get(), patch), so only id and dim are kept (as the web does). */
    suspend fun set(kv: KvStore, id: String? = null, dim: Double? = null) {
        val cur = get(kv.get(KEY))
        kv.put(KEY, JsonObject(linkedMapOf("id" to JsonPrimitive(id ?: cur.id), "dim" to numJson(dim ?: cur.dim))).text())
    }
    /** appbgSub() */
    fun sub(s: State) = if (s.id == "none") "Off \u00b7 gradients, colours or your own photo"
        else (PRESETS.firstOrNull { it.id == s.id }?.name ?: "") + " \u00b7 " + (s.dim * 100).roundToInt() + "% overlay"
    const val APPLY_JS = "(function(){try{window.BibleyAppBg&&window.BibleyAppBg.apply()}catch(e){}return true})()"
}

/** The Tester's FLAGS (bibley_flags_v1 {unlocked, flags}). */
internal object Tester {
    val FLAGS = listOf(
        Triple("reader", "Test new reader layout", "A centered column with a quieter chapter heading"),
        Triple("floatnav", "Test floating bottom bar", "The bottom bar floats as a rounded bar"),
        Triple("bigtitles", "Test large-title headers", "Bigger titles on sheets and Settings pages"),
        Triple("compactcards", "Test compact verse cards", "Tighter rows in lists, My Bible and the notebook"),
        Triple("newtoday", "Test new Today layout", "Shortcuts as a 2-column grid, bigger verse card"),
    )
    fun flags(raw: JsonObject): Map<String, Boolean> = raw.o("flags")?.mapValues { it.value.truthy() } ?: emptyMap()
    suspend fun setFlag(kv: KvStore, k: String, on: Boolean) {
        val f = obj(kv.get(SettingsKeys.FLAGS)).toMutableMap()
        f["flags"] = JsonObject((f["flags"] as? JsonObject ?: JsonObject(emptyMap())) + (k to JsonPrimitive(on)))
        if (f["unlocked"] == null) f["unlocked"] = JsonPrimitive(false)
        kv.put(SettingsKeys.FLAGS, JsonObject(f).text())
    }
    suspend fun resetFlags(kv: KvStore, hide: Boolean) {
        val f = obj(kv.get(SettingsKeys.FLAGS)).toMutableMap()
        f["flags"] = JsonObject(emptyMap()); if (hide) f["unlocked"] = JsonPrimitive(false) else if (f["unlocked"] == null) f["unlocked"] = JsonPrimitive(false)
        kv.put(SettingsKeys.FLAGS, JsonObject(f).text())
    }
    fun summary(flags: Map<String, Boolean>) = "${FLAGS.count { flags[it.first] == true }} of ${FLAGS.size} tests on \u00b7 app background"
}

/** The versions list's download sizes (core:bible keeps them internal), read from the same generated resource. */
internal object OfflineCatalog {
    data class Item(val id: String, val label: String, val lang: String, val source: String, val bytes: Long, val group: String)
    val items: List<Item> by lazy {
        val text = OfflineCatalog::class.java.getResourceAsStream("/bibley/versions.json")?.bufferedReader()?.use { it.readText() } ?: return@lazy emptyList()
        val root = obj(text)
        (root["groups"] as? JsonArray ?: JsonArray(emptyList())).flatMap { g ->
            val go = g as? JsonObject ?: return@flatMap emptyList()
            (go["versions"] as? JsonArray ?: JsonArray(emptyList())).mapNotNull { e -> (e as? JsonObject)?.let {
                Item(it.str("id") ?: return@let null, it.str("label").orEmpty(), it.str("lang") ?: "en", it.str("source").orEmpty(), it.num("bytes")?.toLong() ?: 0, go.str("name").orEmpty()) } }
        }
    }
    /** Whole Bibles in the app itself (always offline) and whole Bibles that download when picked. */
    val bundled get() = items.filter { it.source == "BUNDLED" }
    val remote get() = items.filter { it.source == "REMOTE_FILE" }
}
