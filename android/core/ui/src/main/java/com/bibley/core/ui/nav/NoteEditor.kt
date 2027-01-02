package com.bibley.core.ui.nav

/**
 * The open Study Notebook note as a contract, so other features can hand it text without depending on feature:notebook
 * (the web's writing helper `opts.onInsert`). feature:notebook sets [target] while an editable note is open and clears it
 * when the note closes. feature:ai's writing helper (Routes.AI_WRITE) can take it as its WriteHost.onInsert:
 * `onInsert = NoteEditor.target?.let { t -> { md: String -> t.insert(md) } }`, then go back to the note.
 * With no note open (tests, another screen) [target] is null and the helper shows no Insert button.
 */
object NoteEditor {
    interface Target {
        /** Id of the open note (null for a new note not saved yet). */
        val noteId: String?
        /** Puts [markdown] in the note as its own block at the end (the web's insertBlockAt(end)). False when it can't. */
        fun insert(markdown: String): Boolean
    }

    @Volatile var target: Target? = null
}
