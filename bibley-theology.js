/* bibley-theology.js - Bibley theology retrieval bridge (local integration, 2026-11-26).
   Loads the tested local bridge packet (theology/theology-bridge.mjs, unchanged from the
   reviewed packet) and exposes it to the classic-script app. Retrieval only: this module
   cannot load a model or generate answers. Corpus: Augustine Confessions (Pusey) and
   Calvin Institutes (Allen), volume 1 of 2 - public-domain source texts, see theology/README.md. */
(function () {
  "use strict";
  var P = null;
  function base() { return location.hostname === "appassets.androidplatform.net" ? "https://olivercraftboycompany-design.github.io/Bibley-/" : ""; }
  function load() {
    if (P) return P;
    P = (async function () {
      var b = base();
      var docs = null;
      // Published form: sharded corpus (each part small enough to review/serve); local packet form: one corpus.json.
      var ix = await fetch(b + "theology/corpus.index.json");
      if (ix.ok) {
        var meta = await ix.json(), parts = [];
        for (var si = 0; si < meta.shards.length; si++) {
          var sf = await fetch(b + "theology/" + meta.shards[si]);
          if (!sf.ok) throw new Error("theology-corpus-shard-" + sf.status);
          parts.push(await sf.json());
        }
        docs = Array.prototype.concat.apply([], parts);
      } else {
        var cf = await fetch(b + "theology/corpus.json");
        if (!cf.ok) throw new Error("theology-corpus-" + cf.status);
        docs = await cf.json();
      }
      var kf = await fetch(b + "theology/bibley-source-v1.contract.json");
      if (!kf.ok) throw new Error("theology-contract-" + kf.status);
      var contract = await kf.json();
      var mod = await import(new URL(b + "theology/theology-bridge.mjs", document.baseURI).href);
      return new mod.TheologyBridge({ documents: docs, contract: contract });
    })();
    P.catch(function () { P = null; });
    return P;
  }
  var TW = null, twSeq = 0, twJobs = {};
  function wsearch(q, opts) {
    return new Promise(function (ok, no) {
      if (!TW) {
        try { if (typeof Worker !== "function") throw 0; TW = new Worker("bibley-theology-worker.js", { type: "module" }); }
        catch (e) { no(Object.assign(new Error("no worker"), { noWorker: true })); return; }
        TW.onmessage = function (ev) { var m = ev.data || {}, j = twJobs[m.id]; if (!j) return; delete twJobs[m.id]; if (m.error) j.no(new Error(m.error)); else j.ok(m.hits || []); };
        TW.onerror = function () { for (var k in twJobs) { twJobs[k].no(Object.assign(new Error("worker failed"), { noWorker: true })); delete twJobs[k]; } try { TW.terminate(); } catch (x) {} TW = null; };
      }
      var id = ++twSeq; twJobs[id] = { ok: ok, no: no };
      TW.postMessage({ id: id, q: String(q || ""), k: opts.k || 3, source: opts.source || null, base: base() });
    });
  }
  var api = {
    load: load,
    // Lexical search only. Returns matched records with full metadata, or []. Never calls a model.
    // v8.7.1: searched in bibley-theology-worker.js so loading and indexing the corpus never freezes the page; the
    // main-thread bridge below is the fallback (and still serves prepare / inspectAnswer).
    search: async function (q, opts) {
      try { return await wsearch(q, opts || {}); } catch (e) { if (!e || !e.noWorker) throw e; }
      var b = await load();
      return b.search.search(q, { k: (opts && opts.k) || 3, source: (opts && opts.source) || null });
    },
    // Full frozen-contract preparation. REQUIRES a real runtime tokenizer measureMessages and
    // contextLimit; without them the connector rejects by design. Returns the bridge's status
    // object; only 'prepared_not_generated' may ever advance to a model call.
    prepare: async function (q, opts) {
      var b = await load();
      return b.prepare(q, opts || {});
    },
    inspectAnswer: async function (raw, prepared) {
      var b = await load();
      return b.inspectAnswer(raw, prepared);
    },
    scope: "Augustine Confessions (Pusey); Calvin Institutes (Allen), volume 1 of 2"
  };
  window.BibleyTheology = api;
})();
