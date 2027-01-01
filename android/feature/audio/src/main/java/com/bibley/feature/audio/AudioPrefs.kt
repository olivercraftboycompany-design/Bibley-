package com.bibley.feature.audio

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull

/** One Bibley Voice, as the web's BibleyVoice.VOICES lists it: [id, name, description]. */
data class BibleyVoiceEntry(val id: String, val name: String, val description: String)

/** The audio settings the web keeps, read and written in its own keys and JSON (fields we don't know survive). */
object AudioKeys {
    const val VOICE = "bibley_voice_v1"         // bibley-voice.js {mode: natural|device, voice, asked, used}
    const val DRAMA = "bibley_drama_v1"         // bibley-drama.js {cont, single}
    const val NARRATION = "bibley_narration_v1" // bibley-narration.js {on}
    const val SETTINGS = WebKeys.SETTINGS       // bibley-settings.js {tts: rate, ...}
}

/** The six voices of the web's Voice sheet, in its order (bibley-voice.js VOICES). */
val BibleyVoices = listOf(
    BibleyVoiceEntry("af_heart", "Heart", "Warm \u00b7 American"),
    BibleyVoiceEntry("am_michael", "Michael", "Calm \u00b7 American"),
    BibleyVoiceEntry("bf_emma", "Emma", "Gentle \u00b7 British"),
    BibleyVoiceEntry("bm_george", "George", "Deep \u00b7 British"),
    BibleyVoiceEntry("af_bella", "Bella", "Bright \u00b7 American"),
    BibleyVoiceEntry("am_fenrir", "Caleb", "Strong \u00b7 American"),
)
const val DEFAULT_VOICE = "af_heart"

/** The player's speed button (bibley-drama.js SPEEDS): the saved rate and its label. 0.95 is "1x". */
val Speeds = listOf(0.75 to "0.75\u00d7", 0.95 to "1\u00d7", 1.15 to "1.25\u00d7", 1.35 to "1.5\u00d7")
const val DEFAULT_RATE = 0.95

/** bibley-voice.js prefs(): device or natural (Bibley Voice), the chosen voice (only one of the six), asked once. */
data class VoicePrefs(val mode: String, val voice: String, val asked: Boolean) {
    val natural: Boolean get() = mode == "natural"
    val voiceName: String get() = BibleyVoices.firstOrNull { it.id == voice }?.name ?: "Heart"
}

internal fun obj(raw: String?): JsonObject =
    runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())

internal fun JsonObject.merged(vararg patch: Pair<String, JsonElement>): String =
    BibleyJson.encodeToString(JsonElement.serializer(), JsonObject(this + patch))

private fun JsonObject.prim(k: String): JsonPrimitive? = this[k] as? JsonPrimitive

fun decodeVoicePrefs(raw: String?): VoicePrefs {
    val o = obj(raw)
    val mode = if (o.prim("mode")?.content == "device" && o.prim("mode")?.isString == true) "device" else "natural"
    val v = o.prim("voice")?.takeIf { it.isString }?.content
    val a = o["asked"] as? JsonPrimitive
    // JS truthiness of p.asked
    val asked = when { a == null || a is kotlinx.serialization.json.JsonNull -> false; a.isString -> a.content.isNotEmpty(); else -> a.booleanOrNull ?: (a.doubleOrNull?.let { it != 0.0 } ?: false) }
    return VoicePrefs(mode, if (BibleyVoices.any { it.id == v }) v!! else DEFAULT_VOICE, asked)
}

/** The rate saved in bibley_settings_v2.tts (BibleySettings.ttsRate(): `S().tts || 0.95`). */
fun decodeRate(raw: String?): Double = obj(raw).prim("tts")?.doubleOrNull?.takeIf { it > 0 } ?: DEFAULT_RATE

/** bibley-drama.js speedNow(): the Speeds entry nearest the saved rate. */
fun speedFor(rate: Double): Pair<Double, String> = Speeds.minByOrNull { kotlin.math.abs(it.first - rate) } ?: Speeds[1]

fun nextSpeed(rate: Double): Double { val i = Speeds.indexOf(speedFor(rate)); return Speeds[(i + 1) % Speeds.size].first }

class AudioPrefs(private val kv: KvStore) {
    fun voice(): Flow<VoicePrefs> = kv.observe(AudioKeys.VOICE).map(::decodeVoicePrefs)
    suspend fun voiceNow(): VoicePrefs = decodeVoicePrefs(kv.get(AudioKeys.VOICE))

    /** The sheet's "Use": BV.setPrefs({voice, asked: true}). */
    suspend fun useVoice(id: String) {
        if (BibleyVoices.none { it.id == id }) return
        kv.put(AudioKeys.VOICE, obj(kv.get(AudioKeys.VOICE)).merged("voice" to JsonPrimitive(id), "asked" to JsonPrimitive(true)))
    }

    /** The answer to "Use Bibley Voice?" (bibley-voice.js askNatural): asked, and the device voice if they said no. */
    suspend fun setVoicePrefs(asked: Boolean, device: Boolean) {
        val o = obj(kv.get(AudioKeys.VOICE))
        kv.put(AudioKeys.VOICE, if (device) o.merged("asked" to JsonPrimitive(asked), "mode" to JsonPrimitive("device")) else o.merged("asked" to JsonPrimitive(asked)))
    }

    /** bibley-voice.js read(): the first time Bibley Voice reads, {used: true} (the web then warms the model at start). */
    suspend fun markUsed() {
        val o = obj(kv.get(AudioKeys.VOICE))
        if ((o["used"] as? JsonPrimitive)?.booleanOrNull == true) return
        kv.put(AudioKeys.VOICE, o.merged("used" to JsonPrimitive(true)))
    }

    suspend fun usedNow(): Boolean = (obj(kv.get(AudioKeys.VOICE))["used"] as? JsonPrimitive)?.booleanOrNull == true

    fun rate(): Flow<Double> = kv.observe(AudioKeys.SETTINGS).map(::decodeRate)
    suspend fun rateNow(): Double = decodeRate(kv.get(AudioKeys.SETTINGS))

    /** bibley-drama.js setSpeed(): writes bibley_settings_v2.tts, keeping every other setting. */
    suspend fun setRate(rate: Double) {
        kv.put(AudioKeys.SETTINGS, obj(kv.get(AudioKeys.SETTINGS)).merged("tts" to JsonPrimitive(rate)))
    }

    /** bibley-drama.js prefs().cont: go on to the next chapter at the end (default on). */
    suspend fun keepPlaying(): Boolean = obj(kv.get(AudioKeys.DRAMA)).prim("cont")?.booleanOrNull != false

    /** bibley-narration.js enabled(): recorded human narration for BSB / WEB (default on). */
    suspend fun recordingsOn(): Boolean = obj(kv.get(AudioKeys.NARRATION)).prim("on")?.booleanOrNull != false
}
