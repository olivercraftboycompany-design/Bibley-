package com.bibley.core.data

import android.webkit.JavascriptInterface
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.PendingMerge
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.flow.first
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
 *   its Bibley keys ([storageChanged]); [com.bibley.core.model.store.MirrorMerge] decides what to take.
 *   The first complete snapshot is the one-time import of existing users' data.
 * - Native → web: native writes are pushed into localStorage ([pushPending]) and the page gets a
 *   `bibley-native-store` event with the changed keys.
 * - IndexedDB: [exportIndexedDb] reads one object store for features whose data lives there.
 *
 * [eval] runs JavaScript in the Bibley page and returns its result (null when the page is not ready).
 */
class WebStorageBridge(
    private val kv: RoomKvStore,
    private val settings: NativeSettings,
    private val scope: CoroutineScope,
    private val eval: (script: String, done: (String?) -> Unit) -> Unit,
    /** True only while the Bibley site is the page (JS interfaces are visible to any page the WebView shows). */
    private val allowed: () -> Boolean = { true },
    private val clock: () -> Long = System::currentTimeMillis,
) {
    private val idbRequests = ConcurrentHashMap<Int, IdbRequest>()
    private val ids = AtomicInteger()
    private val document = AtomicInteger()
    @Volatile private var active = false

    init {
        scope.launch { kv.dirtyRows.collect { if (it.isNotEmpty()) pushPending() } }
    }

    /** Invalidate results from an old document, including a reload of the same URL. */
    fun pageStarted() { active = false; document.incrementAndGet() }

    /** The page hook only signals a change. Fetch the current snapshot under the same lock as pushes. */
    @JavascriptInterface
    fun storageChanged() {
        if (allowed() && active) sync()
    }

    private suspend fun applySnapshot(json: String): Boolean {
        val map = runCatching { BibleyJson.parseToJsonElement(json) as? JsonObject }.getOrNull() ?: return false
        val snap = mutableMapOf<String, String>()
        for ((k, v) in map) {
            if (!WebKeys.isMirrored(k)) continue
            val raw = (v as? JsonPrimitive)?.takeIf { it.isString }?.content ?: return false
            snap[k] = raw
        }
        kv.applyWebSnapshot(snap, complete = true)
        if (settings.webImportedAt.first() == 0L) settings.markImported(clock())
        return true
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

    /** Import (and install hooks) before any pending native revision can touch this document. */
    fun sync() = scope.launch {
        kv.mirrorLock.withLock {
            val page = document.get()
            val result = evaluate(INSTALL_AND_SNAPSHOT_JS) ?: return@withLock
            val raw = runCatching { (BibleyJson.parseToJsonElement(result) as? JsonPrimitive)?.takeIf { it.isString }?.content }
                .getOrNull() ?: return@withLock
            if (page != document.get() || !allowed()) return@withLock
            if (applySnapshot(raw) && page == document.get()) {
                active = true
                pushLocked(page)
            }
        }
    }

    suspend fun pushPending() = kv.mirrorLock.withLock { pushLocked(document.get()) }

    private suspend fun pushLocked(page: Int) {
        if (!active || !allowed()) return
        // Independent writes: a quota error for one key must not block any other key.
        for (entry in kv.pending().sortedBy { it.value != null }) {
            val base = kv.baseline(entry)
            val key = JSONObject.quote(entry.key)
            for (retry in 0..2) {
                if (page != document.get() || !allowed()) return
                val observed = evaluate("(function(){return [localStorage.getItem($key)]})()") ?: break
                val read = runCatching { BibleyJson.parseToJsonElement(observed) as? kotlinx.serialization.json.JsonArray }
                    .getOrNull()?.singleOrNull() ?: break
                val web = if (read == kotlinx.serialization.json.JsonNull) null
                    else (read as? JsonPrimitive)?.takeIf { it.isString }?.content ?: break
                if (page != document.get() || !allowed()) return
                val write = PendingMerge.plan(entry.key, base != null, base?.value, entry.value, web) ?: break
                val result = if (write.value == web) "\"ok\"" else evaluate(compareAndWriteJs(key, web, write.value))
                if (page != document.get() || !allowed()) return
                if (result == "\"changed\"") continue
                if (result == "\"ok\"") kv.acceptPush(entry, write.value)
                break
            }
        }
    }

    private suspend fun evaluate(script: String): String? = withTimeoutOrNull(2_000) {
        val done = CompletableDeferred<String?>()
        eval(script) { done.complete(it) }
        done.await()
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

        internal fun compareAndWriteJs(key: String, expected: String?, value: String?): String {
            val check = expected?.let(JSONObject::quote) ?: "null"
            val write = if (value == null) "localStorage.removeItem($key)" else "localStorage.setItem($key,${JSONObject.quote(value)})"
            return "(function(){try{if(localStorage.getItem($key)!==$check)return 'changed';" +
                "window.__bibleyNativeWriting=1;$write;}catch(e){return 'failed'}finally{window.__bibleyNativeWriting=0}" +
                "try{window.dispatchEvent(new CustomEvent('bibley-native-store',{detail:{keys:[$key]}}))}catch(e){}return 'ok'})()"
        }

        /** The Cloud Sync pull can bypass setItem; listen for its event as well. */
        val INSTALL_AND_SNAPSHOT_JS = """
            (function(){
              var S=window.$JS_NAME; if(!S) return null;
              var pick=$PICK;
              if(!window.__bibleyStoreHook){
                window.__bibleyStoreHook=1; var t=0;
                var later=function(k){ if(window.__bibleyNativeWriting||!pick(k)) return; clearTimeout(t); t=setTimeout(function(){S.storageChanged()},400); };
                var set=Storage.prototype.setItem, rem=Storage.prototype.removeItem, clr=Storage.prototype.clear;
                Storage.prototype.setItem=function(k,v){ set.apply(this,arguments); if(this===window.localStorage) later(String(k)); };
                Storage.prototype.removeItem=function(k){ rem.apply(this,arguments); if(this===window.localStorage) later(String(k)); };
                Storage.prototype.clear=function(){ clr.apply(this,arguments); if(this===window.localStorage) later('bibley'); };
                window.addEventListener('bibley-sync-pulled',function(){ later('bibley'); });
                window.addEventListener('bibley-sync-status',function(){ later('bibley'); });
                window.addEventListener('storage',function(e){ if(e.storageArea===window.localStorage) later(e.key||'bibley'); });
              }
              var o=Object.create(null);
              for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(pick(k))o[k]=localStorage.getItem(k);}
              return JSON.stringify(o);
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
