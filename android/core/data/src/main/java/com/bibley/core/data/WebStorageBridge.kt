package com.bibley.core.data

import android.webkit.JavascriptInterface
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Keeps the native mirror (KvStore) and the WebView's localStorage the same, both ways. Exposed to the page as
 * `window.BibleyNativeStore` (same origin as the site, so it sees the user's real data).
 *
 * - Web → native: after each page load, and whenever the page writes a Bibley key, the page sends a snapshot of
 *   its Bibley keys ([snapshot]); [com.bibley.core.model.store.MirrorMerge] decides what to take.
 *   The first complete snapshot is the one-time import of existing users' data.
 * - Native → web: native writes are pushed into localStorage ([pushPending]) and the page gets a
 *   `bibley-native-store` event with the changed keys.
 * - IndexedDB: [exportIndexedDb] reads one object store for features whose data lives there.
 *
 * [eval] runs JavaScript in the Bibley page and returns its result (null when the page is not ready).
 */
class WebStorageBridge(
    private val kv: KvStore,
    private val settings: NativeSettings,
    private val scope: CoroutineScope,
    private val eval: (script: String, done: (String?) -> Unit) -> Unit,
    /** True only while the Bibley site is the page (JS interfaces are visible to any page the WebView shows). */
    private val allowed: () -> Boolean = { true },
    private val clock: () -> Long = System::currentTimeMillis,
) {
    private val pushLock = Mutex()
    private val idbRequests = ConcurrentHashMap<Int, IdbRequest>()
    private val ids = AtomicInteger()

    /** Called from the page (any thread). [json] is {key: value} of its Bibley localStorage keys. */
    @JavascriptInterface
    fun snapshot(json: String, complete: Boolean) {
        if (!allowed()) return
        val map = runCatching { BibleyJson.parseToJsonElement(json) as? JsonObject }.getOrNull() ?: return
        val snap = map.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.takeIf { it.isString }?.let { k to it.content } }
            .filter { WebKeys.isMirrored(it.first) }.toMap()
        scope.launch {
            kv.applyWebSnapshot(snap, complete)
            if (complete) settings.markImported(clock())
        }
    }

    @JavascriptInterface
    fun idbChunk(id: Int, index: Int, total: Int, chunk: String) {
        if (!allowed()) return
        val r = idbRequests[id] ?: return
        r.parts[index] = chunk
        if (r.parts.size == total) {
            idbRequests.remove(id)
            r.result.complete((0 until total).joinToString("") { r.parts[it].orEmpty() })
        }
    }

    @JavascriptInterface
    fun idbError(id: Int, message: String) { idbRequests.remove(id)?.result?.completeExceptionally(IllegalStateException(message)) }

    /** After a page load (and when leaving a web screen): push native writes first, then take the page's data. */
    fun sync() = scope.launch {
        pushPending()
        eval(INSTALL_AND_SNAPSHOT_JS) { }
    }

    suspend fun pushPending() = pushLock.withLock {
        val pending = kv.pending()
        if (pending.isEmpty()) return
        val ops = pending.joinToString(";") { e ->
            if (e.value == null) "localStorage.removeItem(${JSONObject.quote(e.key)})"
            else "localStorage.setItem(${JSONObject.quote(e.key)},${JSONObject.quote(e.value)})"
        }
        val keys = pending.joinToString(",") { JSONObject.quote(it.key) }
        val js = "(function(){try{window.__bibleyNativeWriting=1;$ops;}finally{window.__bibleyNativeWriting=0}" +
            "try{window.dispatchEvent(new CustomEvent('bibley-native-store',{detail:{keys:[$keys]}}))}catch(e){}return 'ok'})()"
        val done = CompletableDeferred<String?>()
        eval(js) { done.complete(it) }
        if (done.await()?.contains("ok") == true) pending.forEach { kv.markPushed(it) }
    }

    /** Reads every record of an IndexedDB object store as a JSON array of {key, value}. */
    suspend fun exportIndexedDb(database: String, store: String): JsonElement {
        val id = ids.incrementAndGet()
        val req = IdbRequest()
        idbRequests[id] = req
        eval(idbExportJs(id, database, store)) { }
        return BibleyJson.parseToJsonElement(req.result.await())
    }

    private class IdbRequest {
        val parts = ConcurrentHashMap<Int, String>()
        val result = CompletableDeferred<String>()
    }

    companion object {
        const val JS_NAME = "BibleyNativeStore"

        /** Same filter as WebKeys.isMirrored, done in the page so big caches never cross the bridge. */
        private const val PICK = "function(k){return k&&k!=='bible_search_index_v1'&&k!=='bibley_getapp_releases_v1'&&" +
            "(k.indexOf('bible_')===0||k.indexOf('bibley')===0||k.indexOf('bible-')===0||k.indexOf('b3')===0)}"

        /**
         * Installs (once) a hook that sends a fresh snapshot shortly after the page writes a Bibley key, then sends a
         * complete snapshot now.
         */
        val INSTALL_AND_SNAPSHOT_JS = """
            (function(){
              var S=window.$JS_NAME; if(!S) return 'no-bridge';
              var pick=$PICK;
              function snap(){ var o={}; for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(pick(k)) o[k]=localStorage.getItem(k); } S.snapshot(JSON.stringify(o), true); }
              if(!window.__bibleyStoreHook){
                window.__bibleyStoreHook=1; var t=0;
                var later=function(k){ if(window.__bibleyNativeWriting||!pick(k)) return; clearTimeout(t); t=setTimeout(snap,400); };
                var set=Storage.prototype.setItem, rem=Storage.prototype.removeItem, clr=Storage.prototype.clear;
                Storage.prototype.setItem=function(k,v){ set.apply(this,arguments); if(this===window.localStorage) later(String(k)); };
                Storage.prototype.removeItem=function(k){ rem.apply(this,arguments); if(this===window.localStorage) later(String(k)); };
                Storage.prototype.clear=function(){ clr.apply(this,arguments); if(this===window.localStorage) later('bibley'); };
              }
              snap(); return 'ok';
            })()
        """.trimIndent()

        fun idbExportJs(id: Int, database: String, store: String): String = """
            (function(){
              var S=window.$JS_NAME, id=$id;
              try{
                var rq=indexedDB.open(${JSONObject.quote(database)});
                rq.onerror=function(){ S.idbError(id, String(rq.error)); };
                rq.onsuccess=function(){
                  var db=rq.result;
                  if(!db.objectStoreNames.contains(${JSONObject.quote(store)})){ S.idbChunk(id,0,1,'[]'); return; }
                  var os=db.transaction(${JSONObject.quote(store)},'readonly').objectStore(${JSONObject.quote(store)});
                  var ks=os.getAllKeys(), vs=os.getAll();
                  vs.onsuccess=function(){
                    var out=JSON.stringify(vs.result.map(function(v,i){ return {key:ks.result[i], value:v}; }));
                    var N=500000, n=Math.max(1,Math.ceil(out.length/N));
                    for(var i=0;i<n;i++) S.idbChunk(id,i,n,out.slice(i*N,(i+1)*N));
                  };
                  vs.onerror=function(){ S.idbError(id, String(vs.error)); };
                };
              }catch(e){ S.idbError(id, String(e)); }
              return 'ok';
            })()
        """.trimIndent()
    }
}
