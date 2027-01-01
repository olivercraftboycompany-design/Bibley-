package com.bibley.feature.fellowship

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * bibley-avatars.js: which premade picture each username has ("" = initials). Learned from every Fellowship answer
 * (any object with a `username` and an `avatar`), kept in the web's localStorage key so lists draw at once, at most 600
 * names (oldest out first). Compose reads [version], so every avatar redraws when a picture changes.
 */
object AvatarBook {
    const val KEY = "bibley_avatars_v1"
    private const val MAX = 600
    private val map = LinkedHashMap<String, String>()
    private var loaded = false
    private var dirty = false
    private val ver = mutableIntStateOf(0)
    val version: Int get() = ver.intValue

    private fun norm(v: String?): String = if (v != null && AvatarArt.PRESETS.any { it.value == v }) v else ""
    private fun keyOf(username: String?) = username.orEmpty().removePrefix("@").lowercase()

    suspend fun load(kv: KvStore) {
        if (loaded) return
        val o = runCatching { BibleyJson.parseToJsonElement(kv.get(KEY) ?: "{}") as? JsonObject }.getOrNull()
        synchronized(map) { o?.forEach { (k, v) -> if (k !in map) map[k] = (v as? JsonPrimitive)?.content.orEmpty() } }
        loaded = true
        ver.intValue++
    }

    /** The picture value a username is known to have ("" = initials), or null when we never heard. */
    fun get(username: String?): String? { val k = keyOf(username); return if (k.isEmpty()) null else synchronized(map) { map[k] } }

    fun set(username: String?, value: String?): Boolean {
        val k = keyOf(username); if (k.isEmpty()) return false
        val n = norm(value)
        synchronized(map) {
            if (map[k] == n) return false
            map.remove(k); map[k] = n
            while (map.size > MAX) map.remove(map.keys.first())
        }
        dirty = true; ver.intValue++
        return true
    }

    /** The web's learn(): walks an answer and remembers every person's picture. */
    fun learn(j: JsonElement?): Boolean {
        var changed = false; var seen = 0
        fun walk(e: JsonElement?, d: Int) {
            if (e == null || d > 7 || ++seen > 5000) return
            when (e) {
                is JsonArray -> e.forEach { walk(it, d + 1) }
                is JsonObject -> {
                    val u = (e["username"] as? JsonPrimitive)?.takeIf { it.isString }?.content
                    if (u != null && e.containsKey("avatar")) { if (set(u, (e["avatar"] as? JsonPrimitive)?.takeIf { it.isString }?.content)) changed = true }
                    e.values.forEach { v -> if (v is JsonObject || v is JsonArray) walk(v, d + 1) }
                }
                else -> {}
            }
        }
        runCatching { walk(j, 0) }
        return changed
    }

    suspend fun saveIfDirty(kv: KvStore) {
        if (!dirty) return
        dirty = false
        val o = synchronized(map) { JsonObject(map.mapValues { JsonPrimitive(it.value) }) }
        runCatching { kv.put(KEY, BibleyJson.encodeToString(JsonElement.serializer(), o)) }
    }

    /** The picture to draw for [username], or null for the initial. */
    fun picture(username: String?): ImageVector? { version; return AvatarArt.image(get(username)) }

    /** For tests. */
    internal fun reset() { synchronized(map) { map.clear() }; loaded = false; dirty = false; ver.intValue++ }
}

private fun JsonPrimitive.contentOrNullSafe(): String? = if (this.isString) content else null
