package com.bibley.app

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Calendar
import java.util.TimeZone

/** Verse of the Day, picked exactly like the web app (bundle-features.js votdRef). */
object Votd {
    private val LIST = arrayOf(
        "Jeremiah 29:11", "Philippians 4:13", "Isaiah 41:10", "Joshua 1:9", "Romans 8:28", "Proverbs 3:5", "Proverbs 3:6", "Psalm 23:1", "Matthew 11:28", "John 3:16",
        "2 Corinthians 5:17", "Psalm 46:1", "Romans 15:13", "Isaiah 40:31", "Psalm 118:24", "Lamentations 3:22", "Lamentations 3:23", "Philippians 4:6", "Philippians 4:7", "1 Peter 5:7",
        "Psalm 27:1", "Hebrews 11:1", "Romans 8:38", "Romans 8:39", "Galatians 6:9", "Psalm 119:105", "Matthew 6:33", "John 14:27", "John 16:33", "Deuteronomy 31:6",
        "Psalm 34:18", "Isaiah 26:3", "2 Timothy 1:7", "Romans 12:2", "Ephesians 2:8", "Ephesians 2:10", "Colossians 3:23", "1 Corinthians 16:14", "Micah 6:8", "Zephaniah 3:17",
        "Psalm 37:4", "Psalm 16:8", "Psalm 121:2", "Psalm 139:14", "Proverbs 16:3", "James 1:5", "1 John 4:19", "1 John 1:9", "John 15:5", "John 8:12",
        "Matthew 5:16", "Psalm 55:22", "Nahum 1:7", "Isaiah 43:2", "Psalm 91:1", "Romans 5:8", "Hebrews 13:8", "Psalm 145:18", "2 Corinthians 12:9", "Psalm 62:1",
        "Numbers 6:24", "Psalm 32:8", "Isaiah 12:2", "Mark 10:27", "Luke 1:37", "Psalm 103:2", "Psalm 4:8", "1 Thessalonians 5:16", "1 Thessalonians 5:17", "1 Thessalonians 5:18",
        "Proverbs 18:10", "Psalm 28:7", "Matthew 28:20", "Romans 10:9", "Psalm 51:10", "Colossians 3:15", "Psalm 19:14", "James 1:17", "Hebrews 4:16", "Psalm 147:3"
    )

    fun today(): String {
        val c = Calendar.getInstance()
        return "%04d-%02d-%02d".format(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    }

    fun refFor(date: String): String {
        val (y, m, d) = date.split("-").map { it.toInt() }
        val u = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { clear(); set(y, m - 1, d) }
        val n = Math.floorDiv(u.timeInMillis, 86_400_000L)
        val i = (((n * 7) % LIST.size) + LIST.size) % LIST.size
        return LIST[i.toInt()]
    }

    data class Verse(val ref: String, val text: String)

    /** Today's verse from the cache, or just the reference when the text hasn't been fetched yet. */
    fun cached(c: Context): Verse {
        val p = Prefs.of(c)
        val day = today()
        val ref = refFor(day)
        val fresh = p.getString(Prefs.VOTD_DATE, "") == day && p.getString(Prefs.VOTD_REF, "") == ref
        return Verse(ref, if (fresh) p.getString(Prefs.VOTD_TEXT, "").orEmpty() else "")
    }

    /** Today's text (WEB) from bible-api.com, cached for the day. Returns the reference alone when offline. */
    suspend fun fetch(c: Context): Verse = withContext(Dispatchers.IO) {
        val have = cached(c)
        if (have.text.isNotEmpty()) return@withContext have
        runCatching {
            val url = URL("https://bible-api.com/" + URLEncoder.encode(have.ref, "UTF-8").replace("+", "%20") + "?translation=web")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 8000
                setRequestProperty("Accept", "application/json")
            }
            val body = try { conn.inputStream.bufferedReader().use { it.readText() } } finally { conn.disconnect() }
            val text = JSONObject(body).optString("text").replace(Regex("\\s+"), " ").trim()
            if (text.isNotEmpty()) {
                Prefs.of(c).edit().putString(Prefs.VOTD_DATE, today()).putString(Prefs.VOTD_REF, have.ref)
                    .putString(Prefs.VOTD_TEXT, text).apply()
            }
            Verse(have.ref, text)
        }.getOrDefault(have)
    }
}
