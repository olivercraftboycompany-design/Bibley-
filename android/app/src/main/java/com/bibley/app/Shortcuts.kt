package com.bibley.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat

/** Launcher long-press shortcuts: the same three the web app's manifest offers. */
object Shortcuts {
    fun publish(c: Context) {
        val list = listOf(
            shortcut(c, "continue", "Continue", "Continue reading", R.drawable.shortcut_continue,
                Intent(c, MainActivity::class.java).setAction(Widgets.ACTION_OPEN_PREFIX + "continue")
                    .putExtra(Widgets.EXTRA_ACTION, "continue")),
            shortcut(c, "search", "Search", "Search the Bible", R.drawable.shortcut_search, siteIntent(c, "search")),
            shortcut(c, "ask", "Ask AI", "Ask AI", R.drawable.shortcut_ask, siteIntent(c, "ask")),
        )
        runCatching { ShortcutManagerCompat.setDynamicShortcuts(c, list) }
    }

    private fun siteIntent(c: Context, hash: String) =
        Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.SITE_URL + "?source=shortcut#" + hash), c, MainActivity::class.java)

    private fun shortcut(c: Context, id: String, short: String, long: String, icon: Int, intent: Intent) =
        ShortcutInfoCompat.Builder(c, id)
            .setShortLabel(short)
            .setLongLabel(long)
            .setIcon(IconCompat.createWithResource(c, icon))
            .setIntent(intent)
            .build()
}
