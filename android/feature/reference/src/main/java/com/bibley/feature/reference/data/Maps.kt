package com.bibley.feature.reference.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull

/**
 * Bible maps data (bibley-maps-data.json, the same file the web loads): the land, lakes and rivers as SVG paths in map
 * units, region labels, 1,262 OpenBible.info places with the verses that name them, and the journey routes.
 */
class MapsData(
    val w: Double, val h: Double, val proj: Proj,
    val land: String, val lakes: String, val rivers: String,
    val labels: List<Label>, val places: List<Place>, val routes: List<Route>, val credits: List<String>,
) {
    data class Proj(val lon0: Double, val lat1: Double, val k: Double, val c: Double) {
        fun x(lon: Double) = (lon - lon0) * k * c
        fun y(lat: Double) = (lat1 - lat) * k
    }
    /** kind: 0 region, 1 sea, 2 sea (zoomed in), 3 small water, 4 district. */
    data class Label(val name: String, val x: Double, val y: Double, val kind: Int)
    /** type: s town, r region, m mountain, w water, i island, c camp, v valley, o other. codes: verse codes (book+1)*1e6 + c*1e3 + v. */
    data class Place(val i: Int, val name: String, val x: Double, val y: Double, val type: String, val codes: List<Long>) {
        val n: Int get() = codes.size
    }
    data class Stop(val place: Int, val code: Long)
    data class Route(val id: String, val name: String, val color: Long, val desc: String, val stops: List<Stop>)

    /** Places by mentions, most first (D.rank). */
    val rank: List<Place> = places.sortedByDescending { it.n }
    private val chIdx: Map<Int, List<Int>> = buildMap<Int, MutableList<Int>> {
        places.forEach { p ->
            p.codes.map { chapterKey(it) }.distinct().forEach { k -> getOrPut(k) { mutableListOf() }.add(p.i) }
        }
    }

    /** placesIn(b, c): the places named in a chapter, most mentioned first. */
    fun placesIn(book: Int, chapter: Int): List<Place> = (chIdx[book * 1000 + chapter] ?: emptyList()).map { places[it] }.sortedByDescending { it.n }

    /** findPlace(): most mentioned first; with a query, names containing it, names starting with it first. */
    fun find(q: String): List<Place> {
        val s = q.trim().lowercase()
        if (s.isEmpty()) return rank.take(30)
        return rank.filter { it.name.lowercase().contains(s) }
            .sortedWith(compareByDescending<Place> { it.name.lowercase().startsWith(s) }.thenByDescending { it.n }).take(60)
    }

    companion object {
        const val FILE = "bibley-maps-data.json"
        val TYPE = mapOf("s" to "Town or city", "r" to "Region", "m" to "Mountain or hill", "w" to "Water", "i" to "Island", "c" to "Camp site", "v" to "Valley", "o" to "Place")

        fun chapterKey(code: Long): Int = ((code / 1_000_000 - 1) * 1000 + (code / 1000) % 1000).toInt()
        fun book(code: Long): Int = (code / 1_000_000 - 1).toInt()
        fun chapter(code: Long): Int = ((code / 1000) % 1000).toInt()
        fun verse(code: Long): Int = (code % 1000).toInt()

        /** "#d8a24a" -> 0xFFD8A24A */
        fun color(hex: String): Long = hex.removePrefix("#").let { if (it.length == 6) 0xFF000000L or it.toLong(16) else 0xFFC9A867L }

        fun parse(el: JsonElement): MapsData {
            val o = el as JsonObject
            fun d(e: JsonElement?) = (e as? JsonPrimitive)?.doubleOrNull ?: 0.0
            fun s(e: JsonElement?) = (e as? JsonPrimitive)?.content ?: ""
            val pr = o["proj"] as JsonObject
            val places = (o["places"] as JsonArray).mapIndexed { i, p ->
                val a = p as JsonArray
                Place(i, s(a[0]), d(a[1]), d(a[2]), s(a[3]), (a[4] as JsonArray).mapNotNull { (it as? JsonPrimitive)?.longOrNull })
            }
            return MapsData(
                d(o["w"]), d(o["h"]), Proj(d(pr["lon0"]), d(pr["lat1"]), d(pr["k"]), d(pr["c"])),
                s(o["land"]), s(o["lakes"]), s(o["rivers"]),
                (o["labels"] as? JsonArray).orEmpty().map { val a = it as JsonArray; Label(s(a[0]), d(a[1]), d(a[2]), (a[3] as? JsonPrimitive)?.intOrNull ?: 0) },
                places,
                (o["routes"] as? JsonArray).orEmpty().map { r ->
                    val ro = r as JsonObject
                    Route(s(ro["id"]), s(ro["n"]), color(s(ro["c"])), s(ro["d"]),
                        (ro["s"] as JsonArray).map { st -> val a = st as JsonArray; Stop((a[0] as JsonPrimitive).intOrNull ?: 0, (a[1] as JsonPrimitive).longOrNull ?: 0) })
                },
                (o["credits"] as? JsonArray).orEmpty().map { s(it) },
            )
        }
    }
}

/** The web's short book names in the maps and timelines ("Gen", "1 Kgs", "Phlm"), in canon order. */
object MapBooks {
    val AB = listOf("Gen", "Exod", "Lev", "Num", "Deut", "Josh", "Judg", "Ruth", "1 Sam", "2 Sam", "1 Kgs", "2 Kgs", "1 Chr", "2 Chr", "Ezra", "Neh", "Esth", "Job", "Ps", "Prov",
        "Eccl", "Song", "Isa", "Jer", "Lam", "Ezek", "Dan", "Hos", "Joel", "Amos", "Obad", "Jonah", "Mic", "Nah", "Hab", "Zeph", "Hag", "Zech", "Mal", "Matt", "Mark", "Luke",
        "John", "Acts", "Rom", "1 Cor", "2 Cor", "Gal", "Eph", "Phil", "Col", "1 Thess", "2 Thess", "1 Tim", "2 Tim", "Titus", "Phlm", "Heb", "Jas", "1 Pet", "2 Pet", "1 John",
        "2 John", "3 John", "Jude", "Rev")
    private val RX = Regex("^(.+?) (\\d+)(?::(\\d+))?")

    /** parseRef("1 Kgs 12:20") -> 0-based book, chapter, verse (0 = whole chapter). */
    fun parse(ref: String): VerseRef? {
        val m = RX.find(ref) ?: return null
        val b = AB.indexOf(m.groupValues[1]); if (b < 0) return null
        return VerseRef(b, m.groupValues[2].toInt(), m.groupValues[3].toIntOrNull() ?: 0)
    }

    /** The reference as the web shows it (bookName(b) + " c:v"; "Psalm" for Psalms). */
    fun nice(b: Int, c: Int, v: Int = 0): String {
        val name = com.bibley.core.model.Books[b].name.let { if (it == "Psalms") "Psalm" else it }
        return "$name $c" + if (v > 0) ":$v" else ""
    }
}

/** Timelines (TL in bibley-maps.js, bundled as reference/maps-timelines.json). */
class Timelines(val tabs: List<String>, val byKey: Map<String, Timeline>) {
    /** rate: g did right, e did evil, m mixed, "" not judged; lane (kings only): u united, i Israel, j Judah. */
    data class Item(val name: String, val from: Int, val to: Int, val ref: String, val note: String, val rate: String = "", val lane: String = "")
    data class Timeline(val key: String, val name: String, val desc: String, val items: List<Item>)

    companion object {
        const val FILE = "reference/maps-timelines.json"
        /** RATE */
        val RATE = linkedMapOf("g" to ("Did right" to 0xFF5FA86AL), "e" to ("Did evil" to 0xFFC8553DL), "m" to ("Mixed" to 0xFFD8A24AL), "" to ("Not judged" to 0xFF8A8FA0L))

        private fun yr(y: Int) = if (y < 0) "${-y} BC" else "AD $y"
        /** span(a, b) */
        fun span(a: Int, b: Int): String = when {
            a == b -> "c. " + yr(a)
            a < 0 && b < 0 -> "c. ${-a}\u2013${-b} BC"
            a > 0 && b > 0 -> "c. AD $a\u2013$b"
            else -> "c. ${yr(a)} \u2013 ${yr(b)}"
        }

        fun parse(el: JsonElement): Timelines {
            val o = el as JsonObject
            fun s(e: JsonElement?) = (e as? JsonPrimitive)?.content ?: ""
            fun i(e: JsonElement?) = (e as? JsonPrimitive)?.intOrNull ?: 0
            val tl = o["tl"] as JsonObject
            val tabs = (o["tabs"] as JsonArray).map { s(it) }
            return Timelines(tabs, tl.mapValues { (k, v) ->
                val t = v as JsonObject
                Timeline(k, s(t["n"]), s(t["d"]), (t["items"] as JsonArray).map { it as JsonArray }.map { a ->
                    Item(s(a[0]), i(a[1]), i(a[2]), s(a[3]), s(a.getOrNull(4)), s(a.getOrNull(5)), s(a.getOrNull(6)))
                })
            })
        }
    }
}
