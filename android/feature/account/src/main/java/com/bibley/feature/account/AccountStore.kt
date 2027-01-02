package com.bibley.feature.account

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

data class AccountUser(val id: String, val username: String, val displayName: String?) {
    val name: String get() = displayName?.takeIf { it.isNotBlank() } ?: username
}

/** bibley_account_v1 as the web keeps it: {token, user, auto, since, srv}. [raw] keeps every other field. */
data class Account(val token: String, val user: AccountUser, val auto: Boolean, val srv: String?, val raw: JsonObject) {
    /** On Bibley's own server ("cf"); anything else is the old server, which "Move my account" handles. */
    val onNewServer: Boolean get() = srv == "cf"
}

/** What the web's sync engine left in bibley_sync_meta_v1: when it last synced and how many keys it tracks. */
data class SyncMeta(val last: Long, val keys: Int, val userId: String?)

/** The web sync engine's live state, which the page reports into [AccountStore.SYNC_STATUS_KEY] (see AccountWeb). */
data class WebSyncStatus(val state: String, val error: String, val signedIn: Boolean, val at: Long)

/** A sign-in the page is running: state = started | ok | error. */
data class WebLogin(val state: String, val error: String, val at: Long)

internal fun JsonObject.str(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
internal fun JsonObject.idText(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
internal fun JsonObject.num(k: String): Long? = (this[k] as? JsonPrimitive)?.let { it.longOrNull ?: it.doubleOrNull?.toLong() }
internal fun JsonObject.bool(k: String): Boolean? = (this[k] as? JsonPrimitive)?.booleanOrNull
internal fun parseObj(raw: String?): JsonObject? = runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonObject }.getOrNull()
internal fun JsonElement.text(): String = BibleyJson.encodeToString(JsonElement.serializer(), this)

fun parseUser(o: JsonObject?): AccountUser? {
    o ?: return null
    val username = o.str("username") ?: return null
    return AccountUser(o.idText("id") ?: "", username, o.str("display_name"))
}

/**
 * The account, sync and Friends switches, read and written in the web's own localStorage keys through the KvStore
 * mirror, so a sign-in here is a sign-in in the web screens too (and the other way round).
 */
class AccountStore(private val kv: KvStore) {
    fun observeAccount(): Flow<Account?> = kv.observe(WebKeys.ACCOUNT).map(::decodeAccount)
    suspend fun account(): Account? = decodeAccount(kv.get(WebKeys.ACCOUNT))

    fun observeMeta(): Flow<SyncMeta> = kv.observe(SYNC_META_KEY).map(::decodeMeta)
    suspend fun meta(): SyncMeta = decodeMeta(kv.get(SYNC_META_KEY))

    fun observeFinalSync(): Flow<String?> = kv.observe(FINAL_SYNC_KEY)

    fun observeWebStatus(): Flow<WebSyncStatus?> = kv.observe(SYNC_STATUS_KEY).map(::decodeStatus)

    /** Settings > Maps, images & friends > Friends & groups (bibley_explore_v1.friends, on unless set to false). */
    fun observeFriendsOn(): Flow<Boolean> = kv.observe(EXPLORE_KEY).map { parseObj(it)?.bool("friends") != false }

    /** bibley-sync.js begin(): a fresh account record, and the sync meta forgets its user so the first sync merges both sides. */
    suspend fun signedIn(token: String, user: JsonObject, now: Long) {
        val rec = linkedMapOf<String, JsonElement>("token" to JsonPrimitive(token), "user" to user, "auto" to JsonPrimitive(true),
            "since" to JsonPrimitive(now), "srv" to JsonPrimitive("cf"))
        kv.put(WebKeys.ACCOUNT, JsonObject(rec).text())
        editMeta { it["user"] = JsonNull }
    }

    fun observeLogin(): Flow<WebLogin?> = kv.observe(LOGIN_STATUS_KEY).map { raw ->
        parseObj(raw)?.let { o -> o.str("state")?.let { WebLogin(it, o.str("error").orEmpty(), o.num("t") ?: 0) } }
    }

    /** The next web sync merges both sides again, as on a first sign-in. */
    suspend fun forgetSyncUser() = editMeta { it["user"] = JsonNull }

    /** bibley-sync.js me(): the server's newest copy of the user (display name changes), everything else kept. */
    suspend fun updateUser(user: JsonObject) = editAccount { it["user"] = user }

    suspend fun setAuto(on: Boolean) = editAccount { it["auto"] = JsonPrimitive(on) }

    /** bibley-sync.js logout()/deleteAccount(): the record goes, the meta forgets the user and its keys. Data stays. */
    suspend fun signedOut() {
        kv.put(WebKeys.ACCOUNT, null)
        editMeta { it["user"] = JsonNull; it["keys"] = JsonObject(emptyMap()) }
    }

    private suspend fun editAccount(f: (MutableMap<String, JsonElement>) -> Unit) {
        val o = parseObj(kv.get(WebKeys.ACCOUNT)) ?: return
        val m = LinkedHashMap<String, JsonElement>(o)
        f(m)
        kv.put(WebKeys.ACCOUNT, JsonObject(m).text())
    }

    private suspend fun editMeta(f: (MutableMap<String, JsonElement>) -> Unit) {
        val raw = kv.get(SYNC_META_KEY)
        val o = parseObj(raw)
        if (o == null && raw == null) return // nothing synced on this device yet: the web makes its meta on the first sync
        val m = LinkedHashMap<String, JsonElement>(o ?: JsonObject(emptyMap()))
        f(m)
        kv.put(SYNC_META_KEY, JsonObject(m).text())
    }

    companion object {
        const val SYNC_META_KEY = "bibley_sync_meta_v1"
        const val EXPLORE_KEY = "bibley_explore_v1"

        /**
         * Where the page reports BibleySync's live state for the native screen. Starts "bibley-" (not "bibley_"), so the
         * mirror carries it but the web's Cloud Sync never uploads it (its sync keys match ^bibley?_).
         */
        const val SYNC_STATUS_KEY = "bibley-native-sync"
        internal const val FINAL_SYNC_KEY = "bibley-native-signout-sync"

        /** How a sign-in handed to the page is going (see AccountWeb.login). "bibley-": never uploaded by Cloud Sync. */
        const val LOGIN_STATUS_KEY = "bibley-native-login"

        fun decodeAccount(raw: String?): Account? {
            val o = parseObj(raw) ?: return null
            val token = o.str("token")?.takeIf { it.isNotBlank() } ?: return null
            val user = parseUser(o["user"] as? JsonObject) ?: return null
            return Account(token, user, o.bool("auto") != false, o.str("srv"), o)
        }

        fun decodeMeta(raw: String?): SyncMeta {
            val o = parseObj(raw) ?: return SyncMeta(0, 0, null)
            val keys = (o["keys"] as? JsonObject)?.count { (_, v) -> (v as? JsonObject)?.str("h") != "-" } ?: 0
            return SyncMeta(o.num("last") ?: 0, keys, o.idText("user"))
        }

        fun decodeStatus(raw: String?): WebSyncStatus? {
            val o = parseObj(raw) ?: return null
            return WebSyncStatus(o.str("state") ?: return null, o.str("error").orEmpty(), o.bool("signedIn") == true, o.num("t") ?: 0)
        }
    }
}
