package com.bibley.feature.grow.data

/** The church year, line for line from bibley-tools-hub.js (easter, churchYear, seasonOn, feastsOn). */
object Church {
    data class Season(val id: String, val name: String, val from: String, val to: String, val about: String, val book: Int, val chapter: Int) {
        val color: Long get() = COLORS.getValue(id)
    }

    data class Year(val easter: String, val orthodox: String, val seasons: List<Season>, val feasts: List<Pair<String, String>>)

    val COLORS = mapOf("advent" to 0xFF7B6CC2, "christmas" to 0xFFE2C46B, "epiphany" to 0xFFE2C46B, "ordinary" to 0xFF6FA577,
        "lent" to 0xFF8A5FA8, "holy" to 0xFFB5524A, "easter" to 0xFFEFD98C, "pentecost" to 0xFFD0573F)

    fun easter(y: Int): String {
        val a = y % 19; val b = y / 100; val c = y % 100; val d = b / 4; val e = b % 4; val f = (b + 8) / 25; val g = (b - f + 1) / 3
        val h = (19 * a + b - d - g + 15) % 30; val i = c / 4; val k = c % 4; val l = (32 + 2 * e + 2 * i - h - k) % 7
        val m = (a + 11 * h + 22 * l) / 451
        return Dates.fmt(y, (h + l - 7 * m + 114) / 31, (h + l - 7 * m + 114) % 31 + 1)
    }

    fun orthodoxEaster(y: Int): String {
        val a = y % 4; val b = y % 7; val c = y % 19; val d = (19 * c + 15) % 30; val e = (2 * a + 4 * b - d + 34) % 7
        return Dates.add(Dates.fmt(y, (d + e + 114) / 31, (d + e + 114) % 31 + 1), 13)
    }

    fun adventSunday(y: Int): String { val d = "$y-11-27"; return Dates.add(d, (7 - Dates.weekday(d)) % 7) }

    private val cache = HashMap<Int, Year>()

    @Synchronized
    fun year(y: Int): Year = cache.getOrPut(y) {
        val e = easter(y); val ash = Dates.add(e, -46); val palm = Dates.add(e, -7); val pent = Dates.add(e, 49); val adv = adventSunday(y)
        val christmas = "The twelve days of Christmas, celebrating the birth of Jesus."
        val seasons = listOf(
            Season("christmas", "Christmas", "${y - 1}-12-25", "$y-01-05", christmas, 42, 2),
            Season("epiphany", "Epiphany", "$y-01-06", "$y-01-06", "The wise men visit the Child: Christ shown to the nations.", 39, 2),
            Season("ordinary", "Season after Epiphany", "$y-01-07", Dates.add(ash, -1), "Ordinary time: Jesus' baptism, first signs and teaching.", 42, 4),
            Season("lent", "Lent", ash, Dates.add(palm, -1), "Forty days of prayer, fasting and repentance before Easter.", 39, 4),
            Season("holy", "Holy Week", palm, Dates.add(e, -1), "Palm Sunday to Holy Saturday: the last week of Jesus' life.", 42, 19),
            Season("easter", "Easter", e, Dates.add(pent, -1), "Fifty days celebrating the resurrection.", 42, 24),
            Season("pentecost", "Pentecost", pent, pent, "The Holy Spirit comes on the church.", 43, 2),
            Season("ordinary", "Season after Pentecost", Dates.add(pent, 1), Dates.add(adv, -1), "Ordinary time: growing in faith and discipleship.", 39, 13),
            Season("advent", "Advent", adv, "$y-12-24", "Four weeks of waiting and preparing for Christmas.", 22, 9),
            Season("christmas", "Christmas", "$y-12-25", "${y + 1}-01-05", christmas, 41, 2),
        )
        val feasts = listOf(
            "$y-01-06" to "Epiphany", ash to "Ash Wednesday", palm to "Palm Sunday", Dates.add(e, -3) to "Maundy Thursday",
            Dates.add(e, -2) to "Good Friday", e to "Easter Sunday", Dates.add(e, 39) to "Ascension Day", pent to "Pentecost",
            Dates.add(pent, 7) to "Trinity Sunday", "$y-11-01" to "All Saints' Day", Dates.add(adv, -7) to "Christ the King",
            adv to "First Sunday of Advent", Dates.add(adv, 7) to "Second Sunday of Advent", Dates.add(adv, 14) to "Third Sunday of Advent",
            Dates.add(adv, 21) to "Fourth Sunday of Advent", "$y-12-24" to "Christmas Eve", "$y-12-25" to "Christmas Day",
        )
        Year(e, orthodoxEaster(y), seasons, feasts)
    }

    fun seasonOn(day: String): Season? {
        val y = day.take(4).toIntOrNull() ?: return null
        for (yy in listOf(y, y + 1)) year(yy).seasons.firstOrNull { day >= it.from && day <= it.to }?.let { return it }
        return null
    }

    fun feastsOn(day: String, orthodox: Boolean = false): List<String> {
        val cy = year(day.take(4).toIntOrNull() ?: return emptyList())
        val out = cy.feasts.filter { it.first == day }.map { it.second }
        return if (orthodox && cy.orthodox == day && cy.orthodox != cy.easter) out + "Orthodox Easter" else out
    }
}
