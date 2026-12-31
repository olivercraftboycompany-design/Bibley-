package com.bibley.feature.reference

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.feature.reference.data.AlphaStore
import com.bibley.feature.reference.data.FathersStore
import com.bibley.feature.reference.data.LostBooksStore
import com.bibley.feature.reference.data.RefKeys
import com.bibley.feature.reference.data.WisdomStore
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.LocalDate

class StoresTest {
    @Test fun wisdomPickMatchesTheWeb() {
        val items = WisdomStore.parseItems(File(Repo.root, "wisdom.json").readText())
        assertEquals(141, items.size)
        // Expected values computed with bibley-wisdom.js's pick() in Node.
        mapOf("2026-12-31" to "Proverbs 19:20", "2027-01-01" to "Ecclesiastes 7:8-9", "2024-02-29" to "Psalm 119:11", "2000-03-28" to "Proverbs 28:13").forEach { (d, ref) ->
            assertEquals(d, ref, items[WisdomStore.pickIndex(LocalDate.parse(d), items.size)].ref)
        }
    }

    @Test fun wisdomStreakAndSavedRoundTrip() = runTest {
        val kv = InMemoryKvStore(mapOf(RefKeys.WISDOM_SAVED to """{"Proverbs 1:7":{"ref":"Proverbs 1:7","text":"t","note":"n","day":"2026-12-01","at":5,"extra":"kept"}}"""))
        val s = WisdomStore(kv)
        s.markOpened("2026-12-30"); s.markOpened("2026-12-31"); s.markOpened("2026-12-31")
        assertEquals("[\"2026-12-30\",\"2026-12-31\"]", kv.get(RefKeys.WISDOM_DAYS))
        assertEquals(2, WisdomStore.streak(s.observeDays().first(), LocalDate.parse("2026-12-31")))
        assertEquals(2, WisdomStore.streak(s.observeDays().first(), LocalDate.parse("2027-01-01")))
        assertEquals(0, WisdomStore.streak(s.observeDays().first(), LocalDate.parse("2027-01-03")))
        val w = WisdomStore.Item("Proverbs 3:5-6", "Trust", "Note", "2026-12-31")
        assertTrue(s.toggle(w, 10))
        val saved = Json.parseToJsonElement(kv.get(RefKeys.WISDOM_SAVED)!!).jsonObject
        assertEquals("kept", saved.getValue("Proverbs 1:7").jsonObject.getValue("extra").jsonPrimitive.content)
        assertEquals(listOf("Proverbs 3:5-6", "Proverbs 1:7"), s.observeSaved().first().map { it.item.ref })
        assertFalse(s.toggle(w, 11))
        assertEquals(listOf("Proverbs 1:7"), s.observeSaved().first().map { it.item.ref })
    }

    @Test fun fathersAndLostBooksUseTheWebShapes() = runTest {
        val kv = InMemoryKvStore(mapOf(RefKeys.FATHERS_PREFS to """{"fathers":true,"summa":false}"""))
        val f = FathersStore(kv)
        f.setWork("confessions", 3)
        assertEquals("""{"k":"w","w":"confessions","s":3}""", kv.get(RefKeys.FATHERS_LAST))
        f.setSumma("I-II", "5", 1)
        assertEquals(FathersStore.Last.Summa("I-II", "5", 1), f.last())
        assertEquals(true to false, f.observeShelves().first())
        f.size.step(1); f.size.step(9)
        assertEquals("4", kv.get(RefKeys.FATHERS_SIZE))
        val l = LostBooksStore(kv)
        l.setLast("tobit", 2)
        assertEquals("""{"id":"tobit","c":2}""", kv.get(RefKeys.LOST_LAST))
        assertEquals("tobit" to 2, l.observeLast().first())
    }

    @Test fun alphabetProgress() = runTest {
        val kv = InMemoryKvStore(mapOf(RefKeys.ALPHA to """{"he0":{"id":"he0","state":"review","ivl":30,"due":100,"firstDay":"2026-12-01"},"he1":{"id":"he1","state":"learning","ivl":0,"due":999999,"firstDay":"2026-12-31"},"he2":{"id":"he2","deleted":true}}"""))
        val cards = AlphaStore(kv).observe().first()
        assertEquals(setOf("he0", "he1"), cards.keys)
        assertEquals("mastered", cards.getValue("he0").kind)
        // he0 due; he1 not yet; 5 new allowed today (one learned today).
        assertEquals(1 + 5, AlphaStore.toPractice("he", cards, 1000, "2026-12-31"))
    }
}
