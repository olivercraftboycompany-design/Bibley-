// Runs cloudflare/worker.js on http://127.0.0.1:PORT with an in-memory SQLite database standing in for D1 (node:sqlite),
// seeded with Fellowship people, chats, servers and notes, so the app's Fellowship can be tried and timed with no Cloudflare account.
// LATENCY=ms adds a delay to every request, like a phone network round trip. Tokens for the seeded people are written to SEED_OUT.
//   PORT=8787 LATENCY=120 SEED_OUT=/tmp/fs-seed.json node tests/fs-local-server.mjs
import fs from "fs"; import path from "path"; import os from "os"; import http from "http"; import { fileURLToPath, pathToFileURL } from "url";
process.removeAllListeners("warning"); process.on("warning", () => {});
const { DatabaseSync } = await import("node:sqlite");
const here = path.dirname(fileURLToPath(import.meta.url)), cf = path.join(here, "..", "cloudflare");
const tmp = path.join(os.tmpdir(), "bibley-fs-local-" + process.pid + ".mjs");
fs.copyFileSync(path.join(cf, "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
const PORT = +(process.env.PORT || 8787), LAT = +(process.env.LATENCY || 0);
const db = new DatabaseSync(":memory:"); db.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8"));
const norm = (v) => v.map((x) => x === undefined ? null : typeof x === "boolean" ? (x ? 1 : 0) : x);
const D1 = { prepare(sql) { let a = []; const o = { bind(...v) { a = norm(v); return o; }, async first() { return db.prepare(sql).get(...a) || null; },
  async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { meta: { changes: db.prepare(sql).run(...a).changes } }; },
  _run() { return { meta: { changes: db.prepare(sql).run(...a).changes }, results: [] }; } }; return o; },
  async batch(l) { db.exec("BEGIN"); try { const r = l.map((s) => s._run()); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } } };
const env = { IP_HASH_SALT: "local", DB: D1, ADMIN_USERS: process.env.ADMIN_USERS || "" };
// FAKE_AI=1: a stand-in for Workers AI so Cloud AI replies (and their usage) can be made with no Cloudflare account
if (process.env.FAKE_AI) env.AI = { run: async () => ({ response: "Psalm 23 shows the Lord as a shepherd who provides and protects.", usage: { neurons: 6.4 } }) };
const ctx = { waitUntil(p) { Promise.resolve(p).catch(() => {}); } };
let ip = 1;
async function call(tok, method, p, body) {
  const h = { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0." + (ip++ % 250) }; if (tok) h.Authorization = "Bearer " + tok;
  const r = await W.fetch(new Request("https://x" + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  return r.json();
}
const T = {};
for (const [u, n] of [["oliver", "Oliver"], ["ray", "Ray"], ["boris", "Boris"], ["anna", "Anna"], ["kristiyan", "Kristiyan"], ["aurelius", "Aurelius"]]) {
  const j = await call(null, "POST", "/api/fs/account", { username: u, display_name: n }); T[u] = { token: j.token, user: { id: j.user.id, username: u, display_name: n } };
}
const me = T.oliver.token;
env.FELLOWSHIP_APP_REPORT_OWNER_ID=T.oliver.user.id;
for (const u of ["ray", "boris", "anna", "kristiyan", "aurelius"]) { await call(me, "POST", "/api/fs/friends/requests", { username: u }); if (u !== "aurelius") await call(T[u].token, "POST", "/api/fs/friends/requests", { username: "oliver" }); }
await call(me, "PATCH", "/api/fs/me", { status: "You can be sure of a life after death" });
for (const [u, lines] of [["ray", ["Did you read Romans 8 today?", "Verse 28 stood out to me"]], ["anna", ["Love you, see you Sunday"]], ["kristiyan", ["See you later friend."]]]) {
  const c = await call(me, "POST", "/api/fs/chats/direct", { username: u });
  for (const l of lines) await call(T[u].token, "POST", "/api/fs/chats/" + c.id + "/messages", { text: l });
  await call(me, "POST", "/api/fs/chats/" + c.id + "/messages", { text: "Amen!" });
  if (u === "ray") await call(T[u].token, "POST", "/api/fs/chats/" + c.id + "/messages", { text: "Call later?" });
}
// group chats are retired (2026-12-25): an old one is seeded straight into the database to check it stays hidden
{ const t0 = Date.now(); db.prepare("INSERT INTO fs_chats (id,kind,name,topic,owner_id,created_at,last_msg_at) VALUES ('legacy-lounge','group','Lounge','Psalms',?,?,?)").run(T.oliver.user.id, t0, t0 + 1000);
  for (const u of ["oliver", "ray", "boris", "anna"]) db.prepare("INSERT INTO fs_chat_members (chat_id,user_id,joined_at) VALUES ('legacy-lounge',?,?)").run(T[u].user.id, t0);
  db.prepare("INSERT INTO fs_messages (id,chat_id,sender_id,body,created_at) VALUES ('legacy-lounge-1','legacy-lounge',?,'Psalm 23 tonight',?)").run(T.boris.user.id, t0 + 1000); }
const k1 = await call(me, "POST", "/api/fs/communities", { name: "Through the Bible", about: "One year reading plan" });
const k2 = await call(me, "POST", "/api/fs/communities", { name: "Family Prayer", about: "Just us", visibility: "invite" });
const k3 = await call(T.ray.token, "POST", "/api/fs/communities", { name: "Youth Group", about: "Wednesday nights" });
await call(T.anna.token, "POST", "/api/fs/communities", { name: "Hymn Lovers", about: "Old hymns and their stories" });
const ch1 = (await call(me, "GET", "/api/fs/communities/" + k1.id)).channels[0].id;
await call(me, "POST", "/api/fs/communities/" + k1.id + "/channels", { name: "prayer-requests", topic: "Share what to pray for" });
await call(T.ray.token, "POST", "/api/fs/communities/" + k1.id + "/join");
await call(T.ray.token, "POST", "/api/fs/communities/" + k1.id + "/channels/" + ch1 + "/messages", { text: "Genesis 1 done!" });
await call(me, "POST", "/api/fs/communities/" + k3.id + "/join");
await call(me, "POST", "/api/fs/notes", { title: "Romans 8 study", members: ["ray"] });
const out = { base: "http://127.0.0.1:" + PORT, tokens: T, servers: { open: k1.id, invite: k2.id, youth: k3.id } };
if (process.env.SEED_OUT) fs.writeFileSync(process.env.SEED_OUT, JSON.stringify(out));
let reqs = 0;
http.createServer(async (rq, rs) => {
  const chunks = []; for await (const c of rq) chunks.push(c);
  const method = rq.method, body = chunks.length ? Buffer.concat(chunks) : undefined;
  if (rq.url === "/__stats") { rs.writeHead(200, { "Content-Type": "application/json" }); rs.end(JSON.stringify({ reqs })); return; }
  if (rq.url.startsWith("/__as/")) { // test helper: /__as/<user>/<METHOD>/api/... acts as another seeded person
    const [, , who, m, ...rest] = rq.url.split("/"); const j = await call(T[who].token, m, "/" + rest.join("/"), body ? JSON.parse(body) : undefined);
    rs.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }); rs.end(JSON.stringify(j)); return;
  }
  if (method !== "OPTIONS") reqs++;
  if (LAT) await new Promise((r) => setTimeout(r, LAT));
  const headers = {}; for (const [k, v] of Object.entries(rq.headers)) headers[k] = v;
  headers["cf-connecting-ip"] = "10.1.0.1";
  const r = await W.fetch(new Request("https://bibley-api.bibley.workers.dev" + rq.url, { method, headers, body: method === "GET" || method === "HEAD" ? undefined : body }), env, ctx);
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; });
  rs.writeHead(r.status, h); rs.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, "127.0.0.1", () => console.log("fs-local-server on " + PORT + (LAT ? " (+" + LAT + " ms each)" : "")));
