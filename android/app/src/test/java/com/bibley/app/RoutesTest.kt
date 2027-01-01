package com.bibley.app

import com.bibley.core.ui.nav.Routes
import com.bibley.feature.account.AccountFeature
import com.bibley.feature.audio.AudioFeature
import com.bibley.feature.notebook.NotebookRoutes
import com.bibley.feature.plans.ui.PlanRoutes
import com.bibley.feature.reference.RefRoutes
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The shared route names (core Routes) match the modules that own them, and each one has a native screen. */
class RoutesTest {
    private val native = Features.all.flatMap { it.screens }.map { it.route }.toSet()

    @Test fun sharedRoutesMatchTheirOwners() {
        assertEquals(AudioFeature.ROUTE, Routes.AUDIO)
        assertEquals(com.bibley.feature.settings.SettingsRoutes.TIME_WITH_GOD, Routes.TIME_WITH_GOD)
        assertEquals(PlanRoutes.MEMORY, Routes.MEMORY_VERSES)
        assertEquals(PlanRoutes.RECAP, Routes.RECAP); assertEquals(PlanRoutes.PROGRESS, Routes.PROGRESS)
        assertEquals(PlanRoutes.PLAN_MAKER, Routes.PLAN_MAKER); assertEquals(PlanRoutes.IMAGE_MAKER, Routes.IMAGE_MAKER)
        assertEquals(NotebookRoutes.NOTEBOOK, Routes.NOTEBOOK)
        assertEquals(NotebookRoutes.WRITINGS, Routes.WRITINGS)
        assertEquals(AccountFeature.FRIENDS, Routes.FRIENDS)
        assertEquals(RefRoutes.HUB, Routes.REFERENCE)
        assertEquals(RefRoutes.DICTIONARY, Routes.REF_DICTIONARY)
        assertEquals(RefRoutes.LEXICON, Routes.REF_LEXICON)
        assertEquals(RefRoutes.FAMILY, Routes.REF_FAMILY)
        assertEquals(RefRoutes.FATHERS, Routes.REF_FATHERS)
        assertEquals(RefRoutes.LOST_BOOKS, Routes.REF_LOST_BOOKS)
        assertEquals(RefRoutes.WISDOM, Routes.REF_WISDOM)
        assertEquals(RefRoutes.MAPS, Routes.REF_MAPS)
        assertEquals(RefRoutes.WORDS, Routes.REF_WORDS)
        assertEquals(RefRoutes.LEXICON_WORD, Routes.REF_WORD)
    }

    @Test fun everyEntryPointIsNative() {
        listOf(
            Routes.AUDIO, Routes.MEMORY_VERSES, Routes.NOTEBOOK, Routes.WRITINGS, Routes.FRIENDS, Routes.REFERENCE, Routes.REF_DICTIONARY,
            Routes.REF_LEXICON, Routes.REF_FAMILY, Routes.REF_FATHERS, Routes.REF_LOST_BOOKS, Routes.REF_WISDOM, Routes.REF_MAPS, Routes.REF_WORDS,
            Routes.NOTES, Routes.MY_BIBLE, Routes.PLANS, Routes.TODAY, Routes.AI, Routes.FELLOWSHIP, Routes.MORE, RefRoutes.ALPHA_QUIZ,
            Routes.AI_CALL, Routes.AI_MODELS, Routes.AI_STUDY, Routes.AI_DEEP_STUDY, Routes.AI_WRITE,
            Routes.RECAP, Routes.PROGRESS, Routes.PLAN_MAKER, Routes.IMAGE_MAKER,
            Routes.CALENDAR, Routes.FASTING, Routes.PROPHECY,
        ).forEach { assertTrue("$it has no native screen", it in native) }
    }

    /** One Daily dose of wisdom screen: feature:plans draws the Study tools' entry too. */
    @Test fun oneWisdomScreen() {
        assertEquals(1, Features.all.flatMap { it.screens }.count { it.route == RefRoutes.WISDOM })
        assertEquals(1, Features.all.flatMap { it.screens }.count { it.route == PlanRoutes.WISDOM })
    }

    /** With the native shell off, the top-level entries still open in the web app. */
    @Test fun webFallbacksStayForTopLevelEntries() {
        listOf(Routes.NOTEBOOK, Routes.WRITINGS, Routes.FRIENDS, Routes.REFERENCE, Routes.REF_MAPS, Routes.REF_WISDOM, Routes.AI, Routes.MORE,
            Routes.CALENDAR, Routes.FASTING, Routes.PROPHECY)
            .forEach { assertTrue("$it lost its web fallback", !WebFallbacks.script(it).isNullOrEmpty()) }
    }
}
