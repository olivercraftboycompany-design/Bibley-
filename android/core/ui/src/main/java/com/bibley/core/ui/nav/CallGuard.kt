package com.bibley.core.ui.nav

/**
 * One call at a time: a Fellowship call (feature:fellowship) and Call Bibley (feature:ai) each end the other, without
 * depending on each other. Each side sets its hook once it can have a call. Main thread.
 */
object CallGuard {
    @Volatile var endAiCall: (() -> Unit)? = null
    @Volatile var endFellowshipCall: (() -> Unit)? = null
}
