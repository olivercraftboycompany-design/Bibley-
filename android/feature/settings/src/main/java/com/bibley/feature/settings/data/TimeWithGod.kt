package com.bibley.feature.settings.data

import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import kotlin.math.ceil
import kotlin.math.roundToInt

/**
 * Time with God (bibley-device.js): the prayer-timer choices (bibley_device_v1) and the running session as the web keeps
 * it (bibley_focus_v1). The phone's own timer (alarm, Do Not Disturb) lives in the "bibley" settings file behind
 * [com.bibley.feature.settings.DeviceStore], like BibleyDeviceNative.startFocus/stopFocus.
 */
internal object TimeWithGod {
    const val K_DEV = "bibley_device_v1"
    const val K_FOCUS = "bibley_focus_v1"
    val PRESETS = listOf(10, 20, 30, 60)
    const val BE_STILL_T = "Be still, and know that I am God."
    const val BE_STILL_R = "Psalm 46:10"
    const val TITLE = "Do not disturb my relationship with God"

    /** dev(): Object.assign({minutes: 20, chime: true, dnd: true, dndExplained: false}, stored). */
    data class Dev(val minutes: Int = 20, val chime: Boolean = true, val dnd: Boolean = true, val dndExplained: Boolean = false)

    fun dev(raw: String?): Dev {
        val o = obj(raw)
        return Dev((o.num("minutes") ?: 20.0).let { if (it.isNaN()) 20 else it.roundToInt() }, o.bool("chime") ?: true, o.bool("dnd") ?: true, o.bool("dndExplained") ?: false)
    }

    /** setDev(k, v): one field changed, every other field (known or not) kept. */
    suspend fun setDev(kv: KvStore, key: String, value: JsonElement) {
        val o = LinkedHashMap(obj(kv.get(K_DEV))); o[key] = value
        kv.put(K_DEV, JsonObject(o).text())
    }
    suspend fun setMinutes(kv: KvStore, m: Int) = setDev(kv, "minutes", JsonPrimitive(m.coerceIn(1, 240)))

    /** Math.max(1, Math.min(240, Math.round(d.minutes || 20))) */
    fun clamp(m: Int): Int = (if (m == 0) 20 else m).coerceIn(1, 240)

    /** The custom box: Math.max(1, Math.min(240, Math.round(+value || 0))), 0 = ignore. */
    fun custom(text: String): Int? {
        val v = text.trim().toDoubleOrNull() ?: return null
        val r = v.roundToInt(); return if (r == 0) null else r.coerceIn(1, 240)
    }

    data class Session(val endAt: Long, val startAt: Long, val minutes: Int, val chime: Boolean, val dnd: Boolean = false, val native: Boolean = false)

    /** webSession(): the saved session while it still runs. */
    fun webSession(raw: String?, now: Long): Session? {
        val o = obj(raw)
        val end = o.num("endAt")?.toLong() ?: return null
        if (end <= now) return null
        return Session(end, o.num("startAt")?.toLong() ?: (end - (o.num("minutes") ?: 0.0).toLong() * 60_000), (o.num("minutes") ?: 0.0).toInt(), o.bool("chime") ?: true)
    }

    /** save(K_FOCUS, {endAt, startAt, minutes, chime}) and save(K_FOCUS, null). */
    suspend fun save(kv: KvStore, s: Session?) {
        kv.put(K_FOCUS, if (s == null) "null" else JsonObject(linkedMapOf("endAt" to JsonPrimitive(s.endAt), "startAt" to JsonPrimitive(s.startAt),
            "minutes" to JsonPrimitive(s.minutes), "chime" to JsonPrimitive(s.chime))).text())
    }

    /** The ring's text: m:ss, or h:mm:ss from an hour. */
    fun clock(leftMs: Long): String {
        val sec = ceil(leftMs / 1000.0).toLong(); val m = sec / 60
        return (if (m >= 60) "${m / 60}:" + (m % 60).toString().padStart(2, '0') else "$m") + ":" + (sec % 60).toString().padStart(2, '0')
    }

    /** Ring progress 0..1 (how much has gone). */
    fun progress(s: Session, now: Long): Float {
        val total = maxOf(60_000L, s.endAt - (if (s.startAt > 0) s.startAt else s.endAt - s.minutes * 60_000L))
        return (1f - (s.endAt - now).toFloat() / total).coerceIn(0f, 1f)
    }

    /** renderDone's minutes: Math.round((min(now, endAt) - startAt) / 60000). */
    fun spent(s: Session?, now: Long): Int = if (s == null) 0 else ((minOf(now, s.endAt) - (if (s.startAt > 0) s.startAt else now)) / 60_000.0).roundToInt()

    fun doneLine(mins: Int, native: Boolean): String =
        (if (mins != 0) "You spent $mins minute" + (if (mins == 1) "" else "s") + " with God." else "") + (if (native) " Your phone is back to normal." else "")

    /** renderToday/summary: "N min left · tap to return". */
    fun minsLeft(s: Session, now: Long): Int = maxOf(1, ceil((s.endAt - now) / 60_000.0).toInt())
}

/** The verse of the day (bibley-features.js votdRef + the device sheet's votd()): same list, same daily pick, same cache. */
internal object Votd {
    const val KEY = "bibley_votd_v1"
    val LIST = listOf("Jeremiah 29:11", "Philippians 4:13", "Isaiah 41:10", "Joshua 1:9", "Romans 8:28", "Proverbs 3:5", "Proverbs 3:6", "Psalm 23:1", "Matthew 11:28", "John 3:16",
        "2 Corinthians 5:17", "Psalm 46:1", "Romans 15:13", "Isaiah 40:31", "Psalm 118:24", "Lamentations 3:22", "Lamentations 3:23", "Philippians 4:6", "Philippians 4:7", "1 Peter 5:7",
        "Psalm 27:1", "Hebrews 11:1", "Romans 8:38", "Romans 8:39", "Galatians 6:9", "Psalm 119:105", "Matthew 6:33", "John 14:27", "John 16:33", "Deuteronomy 31:6",
        "Psalm 34:18", "Isaiah 26:3", "2 Timothy 1:7", "Romans 12:2", "Ephesians 2:8", "Ephesians 2:10", "Colossians 3:23", "1 Corinthians 16:14", "Micah 6:8", "Zephaniah 3:17",
        "Psalm 37:4", "Psalm 16:8", "Psalm 121:2", "Psalm 139:14", "Proverbs 16:3", "James 1:5", "1 John 4:19", "1 John 1:9", "John 15:5", "John 8:12",
        "Matthew 5:16", "Psalm 55:22", "Nahum 1:7", "Isaiah 43:2", "Psalm 91:1", "Romans 5:8", "Hebrews 13:8", "Psalm 145:18", "2 Corinthians 12:9", "Psalm 62:1",
        "Numbers 6:24", "Psalm 32:8", "Isaiah 12:2", "Mark 10:27", "Luke 1:37", "Psalm 103:2", "Psalm 4:8", "1 Thessalonians 5:16", "1 Thessalonians 5:17", "1 Thessalonians 5:18",
        "Proverbs 18:10", "Psalm 28:7", "Matthew 28:20", "Romans 10:9", "Psalm 51:10", "Colossians 3:15", "Psalm 19:14", "James 1:17", "Hebrews 4:16", "Psalm 147:3")

    /** The local calendar day, yyyy-mm-dd (the web's dayStr). */
    fun day(now: Long = System.currentTimeMillis()): String {
        val c = Calendar.getInstance().apply { timeInMillis = now }
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    }

    fun ref(day: String): String {
        val p = day.split("-").mapNotNull { it.toIntOrNull() }
        val n = if (p.size < 3) 0L else Calendar.getInstance(TimeZone.getTimeZone("UTC"), Locale.US).run { clear(); set(p[0], p[1] - 1, p[2]); Math.floorDiv(timeInMillis, 86_400_000L) }
        val l = LIST.size.toLong()
        return LIST[(((n * 7) % l + l) % l).toInt()]
    }

    data class Verse(val ref: String, val text: String, val version: String)

    /** Any cached copy for [day] with text (keys are "day|version"). */
    fun cached(raw: String?, day: String): Verse? {
        val o = obj(raw)
        val k = o.keys.firstOrNull { it.startsWith(day) && (o[it] as? JsonObject)?.str("text")?.isNotEmpty() == true } ?: return null
        val v = o[k] as JsonObject
        return Verse(v.str("ref") ?: ref(day), v.str("text")!!, v.str("version") ?: k.substringAfter('|', ""))
    }

    /** "John 3:16" -> (book index, chapter, verse), the web's parseRef (Psalm = Psalms). */
    fun parse(ref: String): Triple<Int, Int, Int>? {
        val m = Regex("^(.+?)\\s+(\\d+)(?::(\\d+))?").find(ref) ?: return null
        val name = m.groupValues[1].let { if (it == "Psalm") "Psalms" else it }
        val b = com.bibley.core.model.Books.indexOf(name).takeIf { it >= 0 } ?: com.bibley.core.model.Books.indexOf(m.groupValues[1])
        if (b < 0) return null
        return Triple(b, m.groupValues[2].toInt(), m.groupValues[3].toIntOrNull() ?: 0)
    }

    /** votd(): the cached copy, else the reader's version, then WEB, then KJV (text only, no caching, as the device sheet). */
    suspend fun load(kv: KvStore, verse: suspend (String, Int, Int, Int) -> String?, readerVersion: String?, now: Long = System.currentTimeMillis()): Verse {
        val d = day(now); val r = ref(d)
        cached(kv.get(KEY), d)?.let { return it }
        val p = parse(r) ?: return Verse(r, "", "")
        for (ver in listOfNotNull(readerVersion, "web", "kjv").distinct()) {
            val t = runCatching { verse(ver, p.first, p.second, p.third) }.getOrNull()?.replace(Regex("\\s+"), " ")?.trim()
            if (!t.isNullOrEmpty()) return Verse(r, t, ver)
        }
        return Verse(r, "", "")
    }
}

/** Focus mode (BibleyFocusUI): Do Not Disturb while you read, switched from Settings. */
internal object ReadFocus {
    const val ASK = "Allow Do Not Disturb access for Bibley"
    data class State(val on: Boolean, val access: Boolean) { val needsAccess get() = on && !access }
}
