package com.bibley.feature.account

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AccountStoreTest {
    private fun obj(s: String?) = BibleyJson.parseToJsonElement(s!!).jsonObject

    @Test fun signInWritesTheWebRecordAndResetsTheMetaUser() = runTest {
        val kv = InMemoryKvStore(mapOf(AccountStore.SYNC_META_KEY to """{"keys":{"bibley_prefs_v1":{"h":"x.3","u":5}},"lt":{"a":1},"user":"old","last":99}"""))
        val s = AccountStore(kv)
        val user = obj("""{"id":"u1","username":"Oliver_Reads","display_name":"Oliver","created_at":1}""")
        s.signedIn("t0k", user, 1234)
        val rec = obj(kv.get(WebKeys.ACCOUNT))
        assertEquals(listOf("token", "user", "auto", "since", "srv"), rec.keys.toList())
        assertEquals(JsonPrimitive("t0k"), rec["token"]); assertEquals(user, rec["user"]); assertEquals(JsonPrimitive(true), rec["auto"])
        assertEquals(JsonPrimitive(1234), rec["since"]); assertEquals(JsonPrimitive("cf"), rec["srv"])
        val meta = obj(kv.get(AccountStore.SYNC_META_KEY))
        assertEquals(JsonNull, meta["user"]); assertEquals(JsonPrimitive(99), meta["last"]); assertEquals(1, meta["keys"]!!.jsonObject.size)
        val a = s.account()!!
        assertEquals("Oliver", a.user.name); assertTrue(a.onNewServer); assertTrue(a.auto)
    }

    @Test fun noMetaYetStaysAbsent() = runTest {
        val kv = InMemoryKvStore()
        AccountStore(kv).signedIn("t", obj("""{"id":"1","username":"abc"}"""), 1)
        assertNull(kv.get(AccountStore.SYNC_META_KEY))
    }

    @Test fun editsKeepFieldsTheWebAddsLater() = runTest {
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t","user":{"id":"1","username":"abc","avatar":"dove"},"auto":true,"since":5,"srv":"cf","future":{"x":1}}"""))
        val s = AccountStore(kv)
        s.setAuto(false)
        s.updateUser(obj("""{"id":"1","username":"abc","display_name":"Abc","avatar":"dove"}"""))
        val rec = obj(kv.get(WebKeys.ACCOUNT))
        assertEquals(JsonPrimitive(false), rec["auto"]); assertEquals(obj("""{"x":1}"""), rec["future"]); assertEquals(JsonPrimitive(5), rec["since"])
        assertEquals(JsonPrimitive("Abc"), rec["user"]!!.jsonObject["display_name"])
        assertFalse(s.account()!!.auto)
    }

    @Test fun signOutForgetsTheSessionNotTheData() = runTest {
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t","user":{"id":"1","username":"abc"}}""",
            AccountStore.SYNC_META_KEY to """{"keys":{"k":{"h":"a","u":1}},"lt":{"k":3},"user":"1","last":7}""", WebKeys.HIGHLIGHTS to "{}"))
        AccountStore(kv).signedOut()
        assertNull(kv.get(WebKeys.ACCOUNT))
        val meta = obj(kv.get(AccountStore.SYNC_META_KEY))
        assertEquals(JsonNull, meta["user"]); assertEquals(JsonObject(emptyMap()), meta["keys"]); assertEquals(obj("""{"k":3}"""), meta["lt"])
        assertEquals("{}", kv.get(WebKeys.HIGHLIGHTS))
    }

    @Test fun decodesLikeTheWeb() {
        // The web treats a record without token or user as signed out.
        assertNull(AccountStore.decodeAccount("""{"token":"","user":{"username":"a"}}"""))
        assertNull(AccountStore.decodeAccount("""{"token":"t"}"""))
        assertNull(AccountStore.decodeAccount("not json"))
        val a = AccountStore.decodeAccount("""{"token":"t","user":{"id":42,"username":"a"}}""")!!
        assertEquals("42", a.user.id); assertFalse(a.onNewServer); assertTrue(a.auto)
        val m = AccountStore.decodeMeta("""{"keys":{"a":{"h":"x"},"b":{"h":"-"},"c":{"h":"y"}},"last":1700000000000,"user":"u"}""")
        assertEquals(SyncMeta(1700000000000, 2, "u"), m)
        assertEquals(SyncMeta(0, 0, null), AccountStore.decodeMeta(null))
        assertEquals(WebSyncStatus("ok", "", true, 9), AccountStore.decodeStatus("""{"state":"ok","error":"","signedIn":true,"t":9}"""))
    }

    @Test fun statusKeyIsMirroredButNeverCloudSynced() {
        assertTrue(WebKeys.isMirrored(AccountStore.SYNC_STATUS_KEY))
        // bibley-sync.js isSyncKey: /^bibley?_/
        assertFalse(Regex("^bibley?_").containsMatchIn(AccountStore.SYNC_STATUS_KEY))
    }
}
