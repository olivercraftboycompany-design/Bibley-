let P = null;
function load(b) {
  if (P) return P;
  b = b || "";
  P = (async () => {
    const { TheologyBridge } = await import(new URL(b + "theology/theology-bridge.mjs", self.location.href).href);
    const r = await fetch(b + "theology/corpus.json"); if (!r.ok) throw new Error("theology-corpus-" + r.status);
    const docs = await r.json();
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
