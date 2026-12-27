// Bibley Bibles: serves the download-on-demand Bibles (one per language) from Workers KV, read-only.
// GET /<id>.json.gz, /catalog.json, /CREDITS.txt, / (index.html). Everything else is 404. No cookies, no logging of readers.
// Files are written by tools/bible-languages-publish.py + the KV upload in docs/TRANSLATIONS.md; this Worker never writes.
const TYPES = { "gz": "application/octet-stream", "json": "application/json; charset=utf-8", "txt": "text/plain; charset=utf-8", "html": "text/html; charset=utf-8" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Access-Control-Expose-Headers": "Content-Length", "X-Content-Type-Options": "nosniff" };

export default {
  async fetch(req, env, ctx) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...CORS, "Access-Control-Max-Age": "86400" } });
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: CORS });
    const url = new URL(req.url);
    let key = decodeURIComponent(url.pathname.replace(/^\/+/, "")) || "index.html";
    if (!/^(?:[a-z0-9_]{2,24}\.json\.gz|catalog\.json|CREDITS\.txt|index\.html)$/.test(key)) return new Response("Not found", { status: 404, headers: CORS });
    // KV's own edge cache (10 minutes) only, so a rebuilt file is served everywhere within minutes; browsers keep it a day.
    const value = await env.BIBLES.get(key, { type: "arrayBuffer", cacheTtl: 600 });
    if (!value) return new Response("Not found", { status: 404, headers: CORS });
    const ext = key.split(".").pop();
    const res = new Response(value, { headers: { ...CORS, "Content-Type": TYPES[ext] || "application/octet-stream", "Content-Length": String(value.byteLength),
      "Cache-Control": ext === "gz" ? "public, max-age=86400" : "public, max-age=600" } });
    if (req.method === "HEAD") return new Response(null, { status: res.status, headers: res.headers });
    return res;
  }
};
