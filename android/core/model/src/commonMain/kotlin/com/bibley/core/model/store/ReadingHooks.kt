package com.bibley.core.model.store

/** What the reader needs from the plan and progress code, as a contract so the two features never depend on each other. */
interface PlanReadingHook {
    /** Verses read of the chapter's total, counting the Progress screen's marks (bibley-progress.js chState). */
    suspend fun chapter(kv: KvStore, bookIdx: Int, chapter: Int): Pair<Int, Int>
    /** The chapter is part of the plan day that is still open. */
    suspend fun inToday(kv: KvStore, bookIdx: Int, chapter: Int): Boolean
    /** The plan half of the web's onChapterRead: completes today's plan day once all its chapters are marked read. */
    suspend fun chapterRead(kv: KvStore, bookIdx: Int, chapter: Int): PlanRead
    suspend fun streak(kv: KvStore): Int
}

/** [inPlan]: it counted for today's plan. [message]: the plan's own "Day N done" line, when this finished the day. */
data class PlanRead(val inPlan: Boolean, val message: String? = null)

object ReadingHooks {
    /** feature:plans sets this. Null (tests, no plans) means no plan to complete. */
    @Volatile var plans: PlanReadingHook? = null
}
