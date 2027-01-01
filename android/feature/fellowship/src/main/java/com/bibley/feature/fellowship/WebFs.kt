package com.bibley.feature.fellowship

/**
 * Scripts that open the web app (the app's one WebView) for what Fellowship still leaves to it, by opening the web's
 * Fellowship and pressing its own buttons. Since round 2 that is only: the Bibley account's own settings (password,
 * devices, Cloud Sync), the profile picture picker, and (through the call's own script) the call notebook in the
 * web's Notebook. Everything else in Fellowship is native; the older helpers stay for links that still point here.
 */
object WebFs {
    private fun q(s: String) = "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

    /** Opens web Fellowship on [tab] (home, friends, notes, discover, settings), then clicks each selector in turn. */
    fun script(tab: String, vararg clicks: String): String {
        val list = clicks.joinToString(",") { q(it) }
        return "(function(){var F=window.BibleyFellowship;if(!F)return false;F.open(${q(tab)});" +
            "var q=[$list],i=0,t=0;function step(){if(i>=q.length)return;var e=document.querySelector(q[i]);" +
            "if(e){e.click();i++;t=0;setTimeout(step,250)}else if(++t<24)setTimeout(step,150)}setTimeout(step,200);return true})()"
    }

    private fun safe(id: String) = id.takeIf { ID_RE.matches(it) }

    fun section(tab: String) = script(tab)
    fun newMessage() = script("home", ".bf-root [data-act=\"newchat\"]")
    fun addFriend() = script("friends")
    fun addServer() = script("home", ".bf-rail [data-act=\"addserver\"]")
    fun settings() = script("settings")
    /** My Account in the web's Fellowship settings (the profile picture picker lives there). */
    fun myAccount() = script("settings", ".bf-root [data-act=\"settings\"][data-page=\"account\"]")

    /** The chat open in the web, then [action] (callchat = start a voice call, chatnote = shared note). */
    fun chat(id: String, action: String? = null): String {
        val i = safe(id) ?: return script("home")
        val row = ".bf-root [data-act=\"chat\"][data-id=\"$i\"]"
        return if (action == null) script("home", row) else script("home", row, ".bf-main [data-act=\"$action\"]")
    }

    /** A server in the web: its menu (srvmenu), a channel, or a channel then [action] (members, invite, joincom). */
    fun server(id: String, channel: String? = null, action: String? = null): String {
        val i = safe(id) ?: return script("home")
        val steps = mutableListOf(".bf-rail [data-act=\"server\"][data-id=\"$i\"]")
        channel?.let(::safe)?.let { steps += ".bf-root [data-act=\"channel\"][data-ch=\"$it\"]" }
        action?.let { steps += if (it == "srvmenu") ".bf-side [data-act=\"srvmenu\"]" else ".bf-main [data-act=\"$it\"]" }
        return script("home", *steps.toTypedArray())
    }

    /** The open room in the web, for what only the web does with a message (react, reply, edit, delete, report). */
    fun room(r: Room): String = if (r.isChat) chat(r.id) else server(r.serverId.orEmpty(), r.id)
}
