package com.bibley.feature.plans.data

import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.PlanRead
import com.bibley.core.model.store.PlanReadingHook

/** The reader's "Mark chapter read" seen from the plan: bibley-features.js onChapterRead and refreshDoneButton. */
class PlanReading(private val clock: PlansClock = PlansClock()) : PlanReadingHook {
    override suspend fun chapter(kv: KvStore, bookIdx: Int, chapter: Int): Pair<Int, Int> =
        Progress.chapter(bookIdx, chapter, kv.get(PlanKeys.PROGRESS), kv.get(PlanKeys.READ))

    private suspend fun openDay(kv: KvStore): PlanState? = PlanLogic.state(PlansRepository(kv, clock).snapshot())?.takeUnless { it.complete }

    override suspend fun inToday(kv: KvStore, bookIdx: Int, chapter: Int): Boolean =
        openDay(kv)?.today?.any { it.b == bookIdx && it.c == chapter } == true

    override suspend fun chapterRead(kv: KvStore, bookIdx: Int, chapter: Int): PlanRead {
        val st = openDay(kv) ?: return PlanRead(false)
        if (st.today.none { it.b == bookIdx && it.c == chapter }) return PlanRead(false)
        val repo = PlansRepository(kv, clock)
        val read = PlanLogic.readMap(repo.snapshot())
        return PlanRead(true, if (st.today.all { read[chKey(it.b, it.c)].truthy() }) repo.completeDay() else null)
    }

    override suspend fun streak(kv: KvStore): Int = PlanLogic.streak(PlansRepository(kv, clock).snapshot(), clock).n
}
