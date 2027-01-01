package com.bibley.feature.notebook.ui

/** What the notebook needs from the platform (clipboard, share sheet). Android's is in AndroidNotebook.kt; tests use a fake. */
interface NotebookPlatform {
    fun copy(text: String)
    fun share(title: String, text: String)
}

/** System back for the notebook's own layers (Android: BackHandler; see AndroidNotebook.kt). */
@androidx.compose.runtime.Composable
internal fun NotebookBackHandler(enabled: Boolean, onBack: () -> Unit) = com.bibley.feature.notebook.NotebookBackHandlerImpl(enabled, onBack)
