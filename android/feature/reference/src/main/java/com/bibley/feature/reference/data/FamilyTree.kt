package com.bibley.feature.reference.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

/**
 * The Family tree of bibley-family.js: Adam to Jesus through Matthew 1 and Luke 3, brothers off the line, Mary.
 * People come from `family-tree.json`, generated from bibley-family.js (tools/gen-reference-assets.mjs).
 * [kind]: m = line to Jesus, b = brother, l = Luke 3 line, j = Jesus, w = Mary.
 */
class FamilyTree private constructor(val people: Map<String, Person>) {
    class Person(val id: String, val name: String, val parent: String, val refs: List<String>, val note: String, val kind: String) {
        val kids = ArrayList<Person>()
    }

    data class Pos(val x: Float, val y: Float)
    data class Edge(val from: Pos, val to: Pos, val style: String)

    /** Node top-left corners in tree units (node [NW]×[NH]), plus the canvas size. Same algorithm as the web's layout(). */
    val pos: Map<String, Pos>
    val width: Float
    val height: Float
    val edges: List<Edge>

    init {
        var nextX = 0f
        val p = HashMap<String, FloatArray>()
        fun place(n: Person, d: Int) {
            if (n.kids.isEmpty()) { p[n.id] = floatArrayOf(nextX, d.toFloat()); nextX += NW + GX; return }
            n.kids.forEach { place(it, d + 1) }
            p[n.id] = floatArrayOf(p.getValue(n.kids[0].id)[0], d.toFloat())
        }
        people["adam"]?.let { place(it, 0) }
        if (p.containsKey("jesus") && p.containsKey("joseph") && p.containsKey("lkjoseph"))
            p.getValue("jesus")[1] = maxOf(p.getValue("joseph")[1], p.getValue("lkjoseph")[1]) + 1
        p.values.forEach { it[0] += NW + GX }
        p["joseph"]?.let { j -> p["mary"] = floatArrayOf(j[0] - NW - GX, j[1]) }
        var w = 0f; var h = 0f
        val out = HashMap<String, Pos>()
        p.forEach { (k, v) ->
            val px = v[0] + 20; val py = v[1] * (NH + GY) + 20
            out[k] = Pos(px, py); w = maxOf(w, px + NW + 20); h = maxOf(h, py + NH + 20)
        }
        pos = out; width = w; height = h
        val e = ArrayList<Edge>()
        people.values.forEach { n ->
            val me = out[n.id] ?: return@forEach
            val par = out[n.parent] ?: return@forEach
            e += Edge(Pos(par.x + NW / 2, par.y + NH), Pos(me.x + NW / 2, me.y), if (n.kind == "b") "b" else "e")
        }
        val lj = out["lkjoseph"]; val js = out["jesus"]; val jo = out["joseph"]; val m = out["mary"]
        if (lj != null && js != null) e += Edge(Pos(lj.x + NW / 2, lj.y + NH), Pos(js.x + NW, js.y + NH / 2), "d")
        if (m != null && jo != null) e += Edge(Pos(m.x + NW, m.y + NH / 2), Pos(jo.x, jo.y + NH / 2), "w")
        if (m != null && js != null) e += Edge(Pos(m.x + NW / 2, m.y + NH), Pos(js.x, js.y + NH / 2), "w")
        edges = e
    }

    /** findPerson: exact name off the Luke line first, then exact, then prefix. */
    fun find(name: String): Person? {
        val q = name.trim().lowercase()
        if (q.isEmpty()) return null
        val all = people.values
        return all.firstOrNull { it.name.lowercase() == q && it.kind != "l" } ?: all.firstOrNull { it.name.lowercase() == q }
            ?: all.firstOrNull { it.name.lowercase().startsWith(q) }
    }

    /** Hit test in tree units. */
    fun at(x: Float, y: Float): Person? = pos.entries.firstOrNull { (_, p) -> x >= p.x && x <= p.x + NW && y >= p.y && y <= p.y + NH }?.let { people[it.key] }

    companion object {
        const val NW = 112f
        const val NH = 40f
        const val GX = 14f
        const val GY = 34f

        fun parse(text: String): FamilyTree {
            val root: JsonElement = Json.parseToJsonElement(text)
            val ppl = LinkedHashMap<String, Person>()
            root["p"].arr().forEach { r ->
                val refs = r[3].str().takeIf { it.isNotEmpty() }?.split("; ") ?: emptyList()
                val id = r[0].str()
                ppl[id] = Person(id, r[1].str(), r[2].str(), refs, r[4].str(), r[5].str().ifEmpty { "m" })
            }
            ppl.values.forEach { n -> if (n.parent.isNotEmpty()) ppl[n.parent]?.kids?.add(n) }
            ppl.values.forEach { n -> n.kids.sortBy { if (it.kind == "b") 1 else 0 } }
            return FamilyTree(ppl)
        }
    }
}
