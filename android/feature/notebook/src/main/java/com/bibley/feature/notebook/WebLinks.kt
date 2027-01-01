package com.bibley.feature.notebook

import com.bibley.core.model.store.BibleyJson
import kotlinx.serialization.json.JsonPrimitive

/**
 * Scripts for the parts that stay on the web (run with Navigator.openWeb): the notebook's multi-select (Move / Tag / Trash
 * several notes), importing a .md/.txt file, the rich text tools (text colour, size, font, tables, symbols), Writings' web
 * sheet and My Bible's backup. Since round 2, books, locked notes, live co-editing, dictation, read aloud, grammar and the
 * writing helpers, Insert verse, the Bible side view and every export are native.
 * The Study Notebook loads lazily on the web, so each script loads it first.
 */
object WebLinks {
    private fun js(s: String) = BibleyJson.encodeToString(JsonPrimitive.serializer(), JsonPrimitive(s))

    private fun withNotebook(body: String) =
        "(function(){var go=function(){var N=window.BibleyStudyNB;if(!N)return false;$body;return true};" +
            "if(!go()&&window.BibleyLazy){window.BibleyLazy.load().then(go)}})()"

    /** The whole Study Notebook, optionally on a notebook ("all", "trash", "archive", a notebook id) or tab ("book", "hl"). */
    fun studyNotebook(nb: String? = null, tab: String? = null): String {
        val o = listOfNotNull(nb?.let { "nb:" + js(it) }, tab?.let { "tab:" + js(it) }).joinToString(",")
        return withNotebook("N.open({$o})")
    }

    /** Opens one note in the web editor (locked notes, shared notes, dictation, export, sharing with friends). */
    fun note(id: String): String = withNotebook(
        "N.open({nb:'all'});setTimeout(function(){var c=document.querySelector('.snb-card[data-id='+JSON.stringify(${js(id)})+'] .snbx-card-open');if(c)c.click()},80)",
    )

    const val WRITINGS = "(function(){if(window.BibleyWritings){window.BibleyWritings.open();return true}return false})()"

    /** My Bible's web sheet, for its backup export/import (files are picked in the page). */
    const val MY_BIBLE_BACKUP = "(function(){var F=window.BibleyFX;if(F&&F.open&&F.open.myBible){F.open.myBible();return true}return false})()"
}
