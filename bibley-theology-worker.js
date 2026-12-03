/* bibley-theology-worker.js - Bibley 8.7.1 (2026-12-02): the Augustine / Calvin passage search (theology/theology-bridge.mjs)
   runs here, off the main thread: fetching the corpus shards and building the search index took ~300 ms of frozen page the
   first time a question used it. Same files, same search, same results. Messages: { id, q, k, source, base } -> { id, hits } | { id, error }. */
let P = null;
function load(b) {
  if (P) return P;
  b = b || "";
  P = (async () => {
    const { TheologyBridge } = await import(new URL(b + "theology/theology-bridge.mjs", self.location.href).href);
    let docs = null;
    const ix = await fetch(b + "theology/corpus.index.json");
    if (ix.ok) {
      const meta = await ix.json(), parts = [];
      for (const sh of meta.shards) { const r = await fetch(b + "theology/" + sh); if (!r.ok) throw new Error("theology-corpus-shard-" + r.status); parts.push(await r.json()); }
      docs = [].concat(...parts);
    } else { const r = await fetch(b + "theology/corpus.json"); if (!r.ok) throw new Error("theology-corpus-" + r.status); docs = await r.json(); }
    const kf = await fetch(b + "theology/bibley-source-v1.contract.json"); if (!kf.ok) throw new Error("theology-contract-" + kf.status);
    return new TheologyBridge({ documents: docs, contract: await kf.json() });
  })();
  P.catch(() => { P = null; });
  return P;
}
self.onmessage = async ev => {
  const m = ev.data || {};
  try { const b = await load(m.base); const hits = b.search.search(m.q, { k: m.k || 3, source: m.source || null }); self.postMessage({ id: m.id, hits: JSON.parse(JSON.stringify(hits)) }); }
  catch (e) { self.postMessage({ id: m.id, error: String(e && e.message || e) }); }
};
