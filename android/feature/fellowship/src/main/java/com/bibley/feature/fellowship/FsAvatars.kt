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

/**
 * The web's "Choose a picture" (avatarPicker + pickAvatar): one tap saves a premade picture (stored as "preset:<id>");
 * Initials or Remove picture go back to the letter. The choice shows at once and goes back if the save fails.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AvatarPicker(c: FellowshipController, profile: JsonObject, fc: FsColors) {
    val bc = Bibley.colors
    val me = profile.s("username") ?: c.me?.username ?: return
    val scope = rememberCoroutineScope()
    AvatarBook.version
    val cur = (profile["avatar"] as? JsonPrimitive)?.contentOrNullSafe()?.takeIf { v -> AvatarArt.PRESETS.any { it.value == v } }
        ?: AvatarBook.get(me) ?: ""
    var status by remember { mutableStateOf<Pair<String, Boolean>?>(null) }
    fun pick(v: String) {
        val before = AvatarBook.get(me) ?: ""
        AvatarBook.set(me, v); status = "Saving\u2026" to false
        scope.launch {
            try {
                val p = c.api.saveProfile(buildJsonObject { put("avatar", v) })
                val saved = (p?.get("avatar") as? JsonPrimitive)?.contentOrNullSafe() ?: ""
                AvatarBook.set(me, saved); AvatarBook.saveIfDirty(c.kv)
                if (p != null) c.social.applyProfile(p)
                status = (if (saved.isNotEmpty()) "Picture saved." else "Back to your initials.") to false
            } catch (e: FsError) {
                AvatarBook.set(me, before)
                if (e.signedOut) { c.failed(e); return@launch }
                status = (e.message ?: "Something went wrong.") to true
            }
        }
    }
    Column(Modifier.fillMaxWidth().padding(vertical = 8.dp).testTag("avatar-picker")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("CHOOSE A PICTURE", fontSize = 11.sp, letterSpacing = 1.2.sp, color = bc.inkSoft, fontFamily = BibleyFonts.Fraunces, modifier = Modifier.weight(1f))
            if (cur.isNotEmpty()) FsButton("Remove picture", BtnKind.QUIET, small = true, tag = "avatar-remove") { pick("") }
        }
        Text("Tap one to use it. Friends see it in Fellowship, chats, servers and calls.", fontSize = 12.5.sp, color = bc.inkSoft, modifier = Modifier.padding(top = 2.dp, bottom = 8.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            PickTile("Initials", cur.isEmpty(), { pick("") }, fc) {
                Box(Modifier.fillMaxSize().background(bc.gold.copy(alpha = 0.15f)), contentAlignment = Alignment.Center) {
                    Text((profile.s("name") ?: me).trim().take(1).uppercase().ifEmpty { "?" }, color = bc.gold, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 20.sp)
                }
            }
            AvatarArt.PRESETS.forEach { p ->
                PickTile(p.name, cur == p.value, { pick(p.value) }, fc) { AvatarArt.image(p.value)?.let { Image(it, null, Modifier.fillMaxSize()) } }
            }
        }
        status?.let { (t, err) -> Text(t, fontSize = 12.5.sp, color = if (err) bc.danger else bc.inkSoft, modifier = Modifier.padding(top = 8.dp).testTag("avatar-status")) }
    }
}

@Composable
private fun PickTile(label: String, on: Boolean, onClick: () -> Unit, fc: FsColors, content: @Composable () -> Unit) {
    val bc = Bibley.colors
    Box(Modifier.size(52.dp)) {
        Box(Modifier.fillMaxSize().clip(CircleShape).border(if (on) 3.dp else 1.dp, if (on) bc.gold else fc.hair, CircleShape)
            .clickable(role = Role.RadioButton, onClickLabel = label, onClick = onClick)
            .semantics { contentDescription = label; selected = on }.padding(if (on) 3.dp else 1.dp).clip(CircleShape)) { content() }
        if (on) Box(Modifier.align(Alignment.BottomEnd).offset(2.dp, 2.dp).size(18.dp).clip(CircleShape).background(bc.gold), contentAlignment = Alignment.Center) {
            Icon(FsIcons.Check, null, tint = bc.onGold, modifier = Modifier.size(12.dp))
        }
    }
}

private fun JsonPrimitive.contentOrNullSafe(): String? = if (this.isString) content else null
