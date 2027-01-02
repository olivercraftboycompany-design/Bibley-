package com.bibley.feature.reference.ui

import com.bibley.feature.reference.data.Timelines
import kotlin.math.max

/**
 * Where each reign sits in the kings chart, in dp, on a year axis that both lanes share.
 *
 * The axis starts linear ([px] dp a year from [lo]) and stretches wherever a short reign needs more room:
 *  - every block is at least [minH] tall (one line of its name, plus [gap]), and starts no earlier than the block before it
 *    in its lane ends, so no two blocks ever overlap and the list order is kept;
 *  - when a block is pushed below its true start year, the axis is pushed down by the same amount from that year on, in
 *    both lanes, so Israel and Judah stay lined up and the 50-year ticks stay approximately right;
 *  - each milestone (the division, Samaria, Jerusalem) gets its own [band], below any block that ends at it;
 *  - a co-regency (Jeroboam II under Jehoash, Uzziah under Amaziah...) is drawn from where the previous reign ends; tapping
 *    the block still shows its true dates.
 * Contiguous reigns stay contiguous: a block is stretched down to meet the next one in its lane.
 */
internal class KingsLayout(
    /** Top and bottom (dp) of each item, in [Timelines.Timeline.items] order; the drawn box leaves [gap] at the bottom. */
    val top: FloatArray,
    val bottom: FloatArray,
    /** Top (dp) of each milestone's band, by year. */
    val bandTop: Map<Int, Float>,
    /** Total height (dp) of the chart. */
    val height: Float,
    private val lo: Int,
    private val px: Float,
    private val shiftYears: IntArray,
    private val shiftAmounts: FloatArray,
) {
    /** y (dp) of the start of a year on the stretched axis, before anything that starts in that year. */
    fun yearY(yr: Int): Float {
        var s = 0f
        for (k in shiftYears.indices) if (shiftYears[k] < yr) s += shiftAmounts[k]
        return (yr - lo) * px + s
    }

    companion object {
        private fun lanes(l: String) = if (l == "u") listOf("i", "j") else listOf(l)

        fun of(items: List<Timelines.Item>, lo: Int, hi: Int, px: Float, milestones: List<Int>, band: Float, minH: Float, gap: Float): KingsLayout {
            val n = items.size
            // Display span: a reign starts no earlier than the previous one in its lane(s) ends.
            val s = IntArray(n); val e = IntArray(n)
            val laneEnd = HashMap<String, Int>()
            items.forEachIndexed { i, it ->
                val ls = lanes(it.lane)
                s[i] = (ls.mapNotNull { laneEnd[it] } + it.from).max()
                e[i] = max(it.to, s[i])
                ls.forEach { laneEnd[it] = e[i] }
            }
            // Events in axis order: a milestone's band (rank -1) comes before anything that starts in its year.
            data class Ev(val year: Int, val rank: Int, val item: Int)
            val evs = (items.indices.map { Ev(s[it], it, it) } + milestones.map { Ev(it, -1, -1) })
                .sortedWith(compareBy({ it.year }, { it.rank }))
            val sy = ArrayList<Int>(); val sr = ArrayList<Int>(); val sa = ArrayList<Float>()
            fun base(yr: Int) = (yr - lo) * px
            fun before(yr: Int, rank: Int): Float {
                var t = 0f
                for (k in sy.indices) if (sy[k] < yr || (sy[k] == yr && sr[k] < rank)) t += sa[k]
                return t
            }
            fun yEnd(yr: Int): Float = base(yr) + before(yr, Int.MIN_VALUE)
            val top = FloatArray(n)
            val done = BooleanArray(n)
            fun bottomOf(i: Int) = max(yEnd(e[i]), top[i] + minH)
            val prev = HashMap<String, Int>()
            val bandTop = HashMap<Int, Float>()
            for (ev in evs) {
                if (ev.item < 0) {
                    val pre = base(ev.year) + before(ev.year, ev.rank)
                    // A short reign ending at the milestone may run past the year line: the band goes below it.
                    val over = items.indices.filter { done[it] && e[it] <= ev.year && s[it] < ev.year }.maxOfOrNull { bottomOf(it) - pre } ?: 0f
                    val amt = band + max(0f, over)
                    bandTop[ev.year] = pre + max(0f, over)
                    sy += ev.year; sr += ev.rank; sa += amt
                } else {
                    val i = ev.item
                    val y0 = base(s[i]) + before(s[i], i)
                    val t = (lanes(items[i].lane).mapNotNull { prev[it] }.map { bottomOf(it) } + y0).max()
                    top[i] = t; done[i] = true
                    sy += s[i]; sr += i; sa += t - y0
                    lanes(items[i].lane).forEach { prev[it] = i }
                }
            }
            val bottom = FloatArray(n) { bottomOf(it) }
            // Contiguous reigns touch (Saul to David, Elah to Zimri to Omri), except across a milestone band.
            listOf("i", "j").forEach { lane ->
                val seq = items.indices.filter { lane in lanes(items[it].lane) }
                seq.zipWithNext().forEach { (a, b) -> if (s[b] == e[a] && e[a] !in milestones) bottom[a] = max(bottom[a], top[b]) }
            }
            val shiftYears = sy.toIntArray(); val shiftAmounts = sa.toFloatArray()
            var endY = base(hi); for (k in shiftYears.indices) if (shiftYears[k] < hi) endY += shiftAmounts[k]
            val height = max(endY, bottom.maxOrNull() ?: 0f) + 20f
            return KingsLayout(top, bottom, bandTop, height, lo, px, shiftYears, shiftAmounts)
        }
    }
}
