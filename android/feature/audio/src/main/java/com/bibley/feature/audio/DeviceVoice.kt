package com.bibley.feature.audio

/** A device text-to-speech voice as the web's speechSynthesis shim sees it (name, BCP-47 lang, local or network). */
data class DeviceVoiceInfo(val name: String, val lang: String, val local: Boolean)

/**
 * bibley-voice.js scoreVoice(): the web picks "your device's best English voice" with this score; the native reader
 * picks the same one. -1 = not English.
 */
fun scoreVoice(v: DeviceVoiceInfo): Int {
    val n = v.name + " " + v.name // name + voiceURI (the Android shim gives both as the voice name)
    if (!Regex("^en", RegexOption.IGNORE_CASE).containsMatchIn(v.lang)) return -1
    var s = 0
    fun has(re: String) = Regex(re, RegexOption.IGNORE_CASE).containsMatchIn(n)
    if (has("natural|neural|online|enhanced|premium|wavenet|studio")) s += 50
    if (has("google")) s += 25
    if (has("samantha|aria|jenny|guy|ava|allison|daniel")) s += 15
    if (Regex("en[-_]US", RegexOption.IGNORE_CASE).containsMatchIn(v.lang)) s += 6
    else if (Regex("en[-_]GB", RegexOption.IGNORE_CASE).containsMatchIn(v.lang)) s += 4
    if (has("x-[a-z]{2,4}-network")) s += 30
    if (has("-local")) s += 5
    if (has("compact|espeak|robot")) s -= 40
    if (!v.local) s += 3
    return s
}

/** bestDeviceVoice(): the highest score wins; the first one on a tie (the web's `s > bs`). Null when none is English. */
fun bestDeviceVoice(voices: List<DeviceVoiceInfo>): DeviceVoiceInfo? {
    var best: DeviceVoiceInfo? = null
    var bs = -1
    voices.forEach { v -> val s = scoreVoice(v); if (s > bs) { bs = s; best = v } }
    return best
}
