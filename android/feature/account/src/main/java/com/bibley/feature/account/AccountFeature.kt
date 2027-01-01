package com.bibley.feature.account

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.data.BibleyData
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes

/**
 * Account & Cloud Sync and Friends, native (Phase 7). Routes keep the web fallback names, so a native screen simply
 * wins over the web page while the shell's fallback stays for when native screens are switched off.
 * Still the web's (opened from these screens): Move my account, signing in to an old-server account, a backup made from this device
 * when no server answers, Request unlimited, Admin dashboard, and Friends' Feed, Groups and Encourage.
 */
object AccountFeature : Feature {
    val ACCOUNT = Routes.web("account")
    val FRIENDS = Routes.web("friends")

    override val screens: List<NativeScreen> = listOf(
        NativeScreen(ACCOUNT) { nav, _ -> AccountRoute(nav) },
        NativeScreen(FRIENDS) { nav, _ -> FriendsRoute(nav) },
    )

    private val http by lazy { JvmAccountHttp("Bibley") }
    private val client by lazy { AccountClient(http) }

    @Composable
    private fun AccountRoute(nav: Navigator) {
        val data = BibleyData.get(LocalContext.current)
        val scope = rememberCoroutineScope()
        val c = remember { AccountController(scope, AccountStore(data.kv), client, nav::runWeb) }
        LaunchedEffect(c) { c.start() }
        AccountScreen(c, nav)
    }

    @Composable
    private fun FriendsRoute(nav: Navigator) {
        val data = BibleyData.get(LocalContext.current)
        val scope = rememberCoroutineScope()
        val c = remember { FriendsController(scope, AccountStore(data.kv), client) }
        LaunchedEffect(c) { c.start() }
        FriendsScreen(c, nav)
    }
}
