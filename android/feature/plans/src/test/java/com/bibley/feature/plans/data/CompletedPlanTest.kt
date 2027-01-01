package com.bibley.feature.plans.data

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The Plans "Completed" tab reads the progress the app already keeps: the current plan, or one set aside. */
class CompletedPlanTest {
    private val mine = """[{"id":"pm1","name":"Three days","days":[[[39,5]],[[39,6]],[[39,7]]]}]"""
    private val def = PlanCatalog.custom(PlanCatalog.myPlans(mine).single())

    @Test fun completedWhenEveryDayIsDone() {
        val all = """{"0":"2026-12-01","1":"2026-12-02","2":"skip"}"""
        assertTrue(PlanLogic.isCompleted(PlansSnapshot(plan = """{"id":"pm1","done":$all}""", myPlans = mine), def))
        assertTrue(PlanLogic.isCompleted(PlansSnapshot(myPlans = mine, stash = """{"pm1":{"done":$all}}"""), def))
        assertFalse(PlanLogic.isCompleted(PlansSnapshot(myPlans = mine, stash = """{"pm1":{"done":{"0":"2026-12-01"}}}"""), def))
        // the current plan's own progress wins over an older set-aside copy
        assertFalse(PlanLogic.isCompleted(PlansSnapshot(plan = """{"id":"pm1","done":{}}""", myPlans = mine, stash = """{"pm1":{"done":$all}}"""), def))
        assertFalse(PlanLogic.isCompleted(PlansSnapshot(myPlans = mine), def))
    }
}
