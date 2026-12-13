/* Bibley 10.10.15 (first 10.10.7): Lightning keeps itself going (cloudflare/worker.js) with a fake D1 + Workers AI + fetch. No network, no real AI.
   Run: node tests/worker-light.test.mjs
   Checks: POST /api/light/register (good secret stored, bad / unset secret refused, only https://*.trycloudflare.com accepted),
   the registered address wins over LIGHT_URL and D1 is read once per request, GET /api/light/status shows no address,
   auto-wake (once on a Lightning failure, 10.10.15: OIDC token from platform.lightning.ai (client credentials), cached in D1 kv
   "light_token" and reused until 60 s before expiry, then the start call with Bearer <token>; rate-limited to once per 10 minutes, skipped without config,
   not on success, run in ctx.waitUntil, neither key nor token ever logged). */
import fs from "fs"; import path from "path"; import os from "os"; import crypto from "crypto"; import { fileURLToPath, pathToFileURL } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = path.join(os.tmpdir(), "bibley-worker-light-" + process.pid + ".mjs");
fs.copyFileSync(path.join(here, "..", "cloudflare", "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const SECRET = "s3cret-for-tests", KEY = "lk-TEST-KEY-123", TOKEN = "at-TEST-TOKEN-456";
const WAKE = { LIGHT_API_KEY: KEY, LIGHT_PROJECT_ID: "proj-1", LIGHT_STUDIO_ID: "studio-2" };

function makeEnv(extra) {
  const rl = new Map(), kv = new Map(), usage = new Map(), log = { kvReads: 0 };
  const users = {}; for (let i = 1; i <= 9; i++) users[sha(String(i).repeat(64))] = { id: "u" + i, username: "user" + i, username_lower: "user" + i, display_name: "U" + i, expires_at: Date.now() + 1e9, last_seen_at: Date.now() };
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => {
      if (/FROM sessions s JOIN users/.test(sql)) return users[args[0]] || null;
      if (/FROM rate_limits WHERE k=/.test(sql)) return rl.get(args[0]) || null;
      if (/FROM kv WHERE k=/.test(sql)) { if (args[0] === "light_url") log.kvReads++; return kv.get(args[0]) || null; }
      if (/FROM ai_usage/.test(sql)) return { count: usage.get(args[0]) || 0 };
      return null;
    },
    run: async () => {
      if (/INSERT OR REPLACE INTO rate_limits/.test(sql)) rl.set(args[0], { count: 1, window_start: args[1] });
      else if (/UPDATE rate_limits SET count=count\+1/.test(sql)) { const r = rl.get(args[0]); if (r) r.count++; }
      else if (/INSERT INTO kv/.test(sql)) kv.set(args[0], { v: args[1], at: args[2] });
      else if (/INSERT INTO ai_usage/.test(sql)) usage.set(args[0], (usage.get(args[0]) || 0) + 1);
      return {};
    },
    all: async () => ({ results: [] })
  });
  const ai = { calls: [] };
  const env = Object.assign({ DB: { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); return list.map(() => ({})); } },
    AI: { run: async (model, opts) => { ai.calls.push({ model }); return { response: "Workers AI answer about John 3:16.", usage: { neurons: 1 } }; } } }, extra || {});
  return { env, ai, rl, kv, log };
}
// fake fetch: Lightning tunnel answers per `mode` ("ok" | 530 | 502 | 404 | "throw"); platform.lightning.ai's token endpoint answers
// per opts.token ("ok" | a status number; expires_in opts.ttl, default 3600) and its start API per opts.start (default 200)
function fakeFetch(mode, opts = {}) {
  const f = { light: [], wake: [], token: [] }, real = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    u = String(u);
    if (/\.trycloudflare\.com\/|^https:\/\/env-light\.example/.test(u)) { f.light.push(u);
      if (mode === "throw") { const e = new Error("The operation was aborted"); e.name = "AbortError"; throw e; }
      if (typeof mode === "number") return new Response("tunnel error", { status: mode });
      return new Response(JSON.stringify({ choices: [{ message: { content: "Lightning answer." } }] }), { status: 200 }); }
    if (u === "https://platform.lightning.ai/oidc/token") { f.token.push({ url: u, headers: o.headers, body: String(o.body), method: o.method });
      if (typeof opts.token === "number") return new Response("no", { status: opts.token });
      return new Response(JSON.stringify({ access_token: TOKEN, expires_in: opts.ttl == null ? 3600 : opts.ttl, token_type: "Bearer" }), { status: 200 }); }
    if (u.startsWith("https://platform.lightning.ai/v1/")) { f.wake.push({ url: u, headers: o.headers, body: JSON.parse(o.body), method: o.method }); return new Response("{}", { status: opts.start || 200 }); }
    if (/lightning\.ai/.test(u)) { f.old = (f.old || 0) + 1; return new Response("moved", { status: 404 }); }   // the old lightning.ai API must not be used
    return real(u, o);
  };
  f.restore = () => { globalThis.fetch = real; };
  return f;
}
function makeCtx() { const c = { promises: [], waitUntil(p) { c.promises.push(p); } }; return c; }
async function call(E, method, p, { body, headers = {}, user, ctx } = {}) {
  const h = Object.assign({ "Content-Type": "application/json", Origin: "https://olivercraftboycompany-design.github.io", "CF-Connecting-IP": "203.0.113.9" }, headers);
  if (user) h.Authorization = "Bearer " + String(user).repeat(64);
  const c = ctx || makeCtx();
  const r = await W.fetch(new Request("https://x" + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), E.env, c);
  await Promise.all(c.promises);
  return [r.status, await r.json(), c];
}
const reg = (E, url, secret) => call(E, "POST", "/api/light/register", { body: { url }, headers: secret == null ? {} : { "X-Light-Secret": secret } });
const Q = { model: "bcl", chips: false, messages: [{ role: "user", content: "What does John 3:16 mean?" }] };
const chat = (E, user = 1, body = Q) => call(E, "POST", "/api/ai/chat", { body, user });

// ---- register
{ const E = makeEnv({ LIGHT_REGISTER_SECRET: SECRET });
  const [st, j] = await reg(E, "https://brave-otter-abc.trycloudflare.com/some/path", SECRET);
  ok(st === 200 && j.ok && E.kv.get("light_url") && E.kv.get("light_url").v === "https://brave-otter-abc.trycloudflare.com", "good secret: stored origin " + st + " " + JSON.stringify(E.kv.get("light_url")));
  const [st2] = await reg(E, "https://evil-x.trycloudflare.com", "wrong");
  ok(st2 === 403 && E.kv.get("light_url").v === "https://brave-otter-abc.trycloudflare.com", "bad secret: 403, nothing changed");
  const [st3] = await reg(E, "https://evil-y.trycloudflare.com", null); ok(st3 === 403, "no secret header: 403");
  for (const bad of ["http://plain-http.trycloudflare.com", "https://evil.example.com", "https://a.trycloudflare.com.evil.com", "https://trycloudflare.com", "https://u:p@x-y.trycloudflare.com",
    "https://x-y.trycloudflare.com:8443", "https://a.b.trycloudflare.com", "javascript:alert(1)", "", null]) {
    const [s] = await reg(E, bad, SECRET); ok(s === 400, "rejected " + JSON.stringify(bad) + " -> " + s); }
  ok(E.kv.get("light_url").v === "https://brave-otter-abc.trycloudflare.com", "rejected URLs never stored"); }
{ const E = makeEnv(); const [st] = await reg(E, "https://brave-otter-abc.trycloudflare.com", "");
  ok(st === 403 && !E.kv.has("light_url"), "LIGHT_REGISTER_SECRET unset: register refused"); }

// ---- registered URL wins over LIGHT_URL, one D1 read per request; status hides the URL
{ const E = makeEnv({ LIGHT_REGISTER_SECRET: SECRET, LIGHT_URL: "https://env-light.example" });
  await reg(E, "https://brave-otter-abc.trycloudflare.com", SECRET); E.log.kvReads = 0;
  const F = fakeFetch("ok"); const [st, j] = await chat(E); F.restore();
  ok(st === 200 && j.via === "light" && F.light[0] === "https://brave-otter-abc.trycloudflare.com/v1/chat/completions", "bcl uses the registered URL: " + F.light[0]);
  ok(E.log.kvReads === 1, "D1 light_url read once in the request: " + E.log.kvReads);
  // bc3 overflow path reads it too (Workers AI out of budget)
  E.env.AI.run = async () => { throw new Error("4006: daily free allocation"); };
  E.log.kvReads = 0; const F2 = fakeFetch("ok"); const [, j2] = await chat(E, 2, { model: "bc3", chips: false, messages: Q.messages }); F2.restore();
  ok(j2.via === "light" && F2.light[0].startsWith("https://brave-otter-abc.trycloudflare.com/") && E.log.kvReads === 1, "bc3 overflow uses the registered URL, one read: " + j2.via + " reads=" + E.log.kvReads);
  const [ss, sj] = await call(E, "GET", "/api/light/status");
  ok(ss === 200 && sj.has_url === true && typeof sj.url_age_seconds === "number" && sj.url_age_seconds >= 0 && "last_wake_at" in sj, "status: " + JSON.stringify(sj));
  ok(!JSON.stringify(sj).includes("trycloudflare") && !JSON.stringify(sj).includes("env-light"), "status never shows the address"); }
{ const E = makeEnv({ LIGHT_URL: "https://env-light.example" }); const F = fakeFetch("ok"); const [, j] = await chat(E); F.restore();
  ok(j.via === "light" && F.light[0] === "https://env-light.example/v1/chat/completions", "no registered URL: LIGHT_URL used");
  const [, sj] = await call(E, "GET", "/api/light/status"); ok(sj.has_url === true && sj.url_age_seconds === null && sj.last_wake_at === null, "status with env URL only: " + JSON.stringify(sj)); }

// ---- auto-wake
const warns = []; const realWarn = console.warn; console.warn = (...a) => warns.push(a.join(" "));
for (const mode of [530, 502, 500, "throw"]) {
  const E = makeEnv(Object.assign({ LIGHT_URL: "https://env-light.example" }, WAKE)); const F = fakeFetch(mode);
  const [st, j, c] = await chat(E); F.restore();
  ok(st === 200 && j.via === "workers-ai", "Lightning " + mode + ": reply still falls back to Workers AI");
  ok(F.wake.length === 1 && c.promises.length >= 1, "Lightning " + mode + ": wake called once, in waitUntil (" + F.wake.length + ")");
  const w = F.wake[0] || {};
  ok(w.url === "https://platform.lightning.ai/v1/projects/proj-1/cloudspaces/studio-2/start" && w.method === "POST" && JSON.stringify(w.body) === '{"compute_config":{"name":"cpu-4","spot":false}}', mode + ": wake URL + body");
  ok(w.headers && w.headers.Authorization === "Bearer " + TOKEN && w.headers["Content-Type"] === "application/json", mode + ": start uses Bearer <access_token>");
  const t = F.token[0] || {}, tb = new URLSearchParams(t.body || "");
  ok(F.token.length === 1 && t.method === "POST" && t.headers && t.headers["Content-Type"] === "application/x-www-form-urlencoded" && tb.get("grant_type") === "client_credentials" && tb.get("client_secret") === KEY && [...tb.keys()].length === 2, mode + ": token exchange (form body, client credentials)");
  ok(!F.old, mode + ": old lightning.ai API not called");
  const kt = E.kv.get("light_token"); let kto = null; try { kto = JSON.parse(kt.v); } catch (e) {}
  ok(kto && kto.t === TOKEN && kto.exp > Date.now() + 3500e3 && kto.exp <= Date.now() + 3600e3, mode + ": token cached in kv light_token with expiry");
}
// token reuse: a cached token is used until 60 s before it expires, then exchanged again
{ const E = makeEnv(Object.assign({ LIGHT_URL: "https://env-light.example" }, WAKE)); const F = fakeFetch(530);
  await chat(E, 1); E.rl.get("light:wake").window_start -= 601e3; await chat(E, 2); F.restore();
  ok(F.wake.length === 2 && F.token.length === 1 && F.wake[1].headers.Authorization === "Bearer " + TOKEN, "second wake reuses the cached token: token=" + F.token.length + " wake=" + F.wake.length);
  const o = JSON.parse(E.kv.get("light_token").v); o.exp = Date.now() + 59e3; E.kv.set("light_token", { v: JSON.stringify(o), at: Date.now() });   // 59 s left
  E.rl.get("light:wake").window_start -= 601e3; const F2 = fakeFetch(530); await chat(E, 3); F2.restore();
  ok(F2.token.length === 1 && F2.wake.length === 1, "token within 60 s of expiry: exchanged again");
  o.exp = Date.now() + 120e3; E.kv.set("light_token", { v: JSON.stringify(Object.assign(o, { t: "at-OTHER" })), at: Date.now() });
  E.rl.get("light:wake").window_start -= 601e3; const F3 = fakeFetch(530); await chat(E, 4); F3.restore();
  ok(F3.token.length === 0 && F3.wake.length === 1 && F3.wake[0].headers.Authorization === "Bearer at-OTHER", "token with 2 minutes left: reused"); }
{ const E = makeEnv(Object.assign({ LIGHT_URL: "https://env-light.example" }, WAKE)); const F = fakeFetch(530, { token: 401 }); const [st, j] = await chat(E); F.restore();
  ok(st === 200 && j.via === "workers-ai" && F.token.length === 1 && F.wake.length === 0 && !E.kv.get("light_token"), "token refused: no start call, nothing cached, reply unaffected"); }
{ const E = makeEnv(Object.assign({ LIGHT_URL: "https://env-light.example" }, WAKE)); const F = fakeFetch(530, { start: 401 }); await chat(E); F.restore();
  ok(F.wake.length === 1 && E.kv.get("light_token").v === "", "start answers 401: cached token dropped");
  E.rl.get("light:wake").window_start -= 601e3; const F2 = fakeFetch(530); await chat(E, 2); F2.restore();
  ok(F2.token.length === 1 && F2.wake.length === 1, "after a 401 the next wake gets a fresh token"); }
{ const E = makeEnv(Object.assign({ LIGHT_URL: "https://env-light.example" }, WAKE)); const F = fakeFetch(530);
  await chat(E, 1); await chat(E, 2); await chat(E, 3); F.restore();
  ok(F.light.length === 3 && F.wake.length === 1, "wake rate-limited to once per 10 minutes: light=" + F.light.length + " wake=" + F.wake.length);
  const [, sj] = await call(E, "GET", "/api/light/status"); ok(typeof sj.last_wake_at === "number", "status shows last_wake_at"); ok(!JSON.stringify(sj).includes(TOKEN), "status never shows the token");
  const r = E.rl.get("light:wake"); r.window_start -= 601e3;   // 10 minutes later
  const F2 = fakeFetch(530); await chat(E, 4); F2.restore(); ok(F2.wake.length === 1, "wakes again after 10 minutes"); }
{ const E = makeEnv(Object.assign({ LIGHT_URL: "https://env-light.example" }, WAKE, { LIGHT_USER_ID: "user-9" })); const F = fakeFetch("throw"); await chat(E); F.restore();
  ok(F.wake.length === 1 && F.wake[0].headers.Authorization === "Bearer " + TOKEN && !/Basic/.test(JSON.stringify(F.wake[0].headers)), "a leftover LIGHT_USER_ID is ignored: never Basic auth"); }
for (const missing of ["LIGHT_PROJECT_ID", "LIGHT_STUDIO_ID", "LIGHT_API_KEY"]) {
  const cfg = Object.assign({ LIGHT_URL: "https://env-light.example" }, WAKE); delete cfg[missing];
  const E = makeEnv(cfg); const F = fakeFetch(530); const [st, j] = await chat(E); F.restore();
  ok(st === 200 && j.via === "workers-ai" && F.wake.length === 0 && F.token.length === 0 && !E.rl.has("light:wake"), "no " + missing + ": wake skipped silently"); }
{ const E = makeEnv(Object.assign({ LIGHT_URL: "https://env-light.example" }, WAKE)); const F = fakeFetch(404); await chat(E); F.restore();
  ok(F.wake.length === 0, "4xx from Lightning: no wake"); }
{ const E = makeEnv(Object.assign({ LIGHT_URL: "https://env-light.example" }, WAKE)); const F = fakeFetch("ok"); const [, j] = await chat(E); F.restore();
  ok(j.via === "light" && F.wake.length === 0, "Lightning answers: no wake"); }
{ const E = makeEnv(Object.assign({}, WAKE)); const F = fakeFetch("ok"); const [st, j] = await chat(E); F.restore();
  ok(st === 200 && j.via === "workers-ai" && F.light.length === 0 && F.wake.length === 1, "no URL at all: wake, reply from Workers AI"); }
{ const E = makeEnv(Object.assign({ LIGHT_URL: "https://env-light.example" }, WAKE)); const F = fakeFetch(530);
  await chat(E, 1, { model: "bc4", chips: false, messages: Q.messages }); F.restore(); ok(F.light.length === 0 && F.wake.length === 0, "bc4 never touches Lightning or wakes it"); }
console.warn = realWarn;
ok(warns.some((w) => /Lightning wake: HTTP 200/.test(w)), "wake logs its HTTP status");
ok(warns.some((w) => /Lightning token: HTTP 401/.test(w)), "a refused token exchange logs only its status");
ok(!warns.some((w) => w.includes(KEY) || w.includes(TOKEN) || w.includes("at-OTHER")), "neither the key nor the token is ever logged");
fs.unlinkSync(tmp);
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
