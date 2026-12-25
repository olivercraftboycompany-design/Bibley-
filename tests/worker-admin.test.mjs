// Admin dashboard (10.13): activity list, per-user AI usage by model, and per-user AI limits enforced on every provider.
// Runs cloudflare/worker.js against an in-memory SQLite database (node:sqlite) built from cloudflare/schema.sql.
//   node tests/worker-admin.test.mjs
import fs from "fs"; import path from "path"; import os from "os"; import { fileURLToPath, pathToFileURL } from "url";
process.removeAllListeners("warning"); process.on("warning", () => {});
const { DatabaseSync } = await import("node:sqlite");
const here = path.dirname(fileURLToPath(import.meta.url)), cf = path.join(here, "..", "cloudflare");
const tmp = path.join(os.tmpdir(), "bibley-worker-admin-" + process.pid + ".mjs");
fs.copyFileSync(path.join(cf, "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
let pass = 0, failed = 0; const ok = (c, m) => { if (c) pass++; else { failed++; console.log("FAIL " + m); } };

const db = new DatabaseSync(":memory:"); db.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8"));
const norm = (v) => v.map((x) => x === undefined ? null : typeof x === "boolean" ? (x ? 1 : 0) : x);
const D1 = { prepare(sql) { let a = []; const o = { bind(...v) { a = norm(v); return o; }, async first() { return db.prepare(sql).get(...a) || null; },
  async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { meta: { changes: db.prepare(sql).run(...a).changes } }; },
  _run() { return { meta: { changes: db.prepare(sql).run(...a).changes }, results: [] }; } }; return o; },
  async batch(l) { db.exec("BEGIN"); try { const r = l.map((s) => s._run()); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } } };
const ai = { calls: 0, fail: null };
const env = { IP_HASH_SALT: "t", DB: D1, ADMIN_USERS: "boss", AI_DAILY_LIMIT: "100", AI_DAILY_NEURONS: "9500", AI_IP_DAILY_LIMIT: "100000",
  GROQ_API_KEY: "g", GEMINI_API_KEY: "m", GROQ_MODEL: "qwen/qwen3.8-27b", GEMINI_MODEL: "gemini-3.5-flash-lite", LIGHT_URL: "https://abc-def.trycloudflare.com",
  AI: { run: async (model) => { if (ai.fail) throw new Error(ai.fail); ai.calls++; return { response: "Psalm 23 is about the Lord as shepherd.", usage: { neurons: 7.5 } }; } } };
const ctx = { waitUntil(p) { Promise.resolve(p).catch(() => {}); } };
let ipn = 1;
async function call(tok, method, p, body) {
  const h = { "Content-Type": "application/json", Origin: "https://olivercraftboycompany-design.github.io", "CF-Connecting-IP": "10.0.0." + (ipn++ % 250) }; if (tok) h.Authorization = "Bearer " + tok;
  const r = await W.fetch(new Request("https://x" + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  let j = null; try { j = await r.json(); } catch (e) {}
  return [r.status, j || {}];
}
const T = {};
for (const u of ["boss", "amy", "ben", "cat", "dan"]) { const [st, j] = await call(null, "POST", "/api/fs/account", { username: u, display_name: u.toUpperCase() }); ok(st === 200 && j.token, "account " + u); T[u] = { token: j.token, id: j.user.id }; }
// fetch mock: Groq, Gemini and the Lightning (Xeon) box
const realFetch = globalThis.fetch, hits = { groq: 0, gemini: 0, light: 0 };
globalThis.fetch = async (u, o) => {
  const s = String(u);
  if (s.includes("api.groq.com")) { hits.groq++; return new Response(JSON.stringify({ choices: [{ message: { content: "Groq: Psalm 23 answer." } }] }), { status: 200 }); }
  if (s.includes("generativelanguage.googleapis.com")) { hits.gemini++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Gemini: Psalm 23 answer." }] } }] }), { status: 200 }); }
  if (s.includes("trycloudflare.com")) { hits.light++; return new Response(JSON.stringify({ choices: [{ message: { content: "Xeon: Psalm 23 answer." } }] }), { status: 200 }); }
  return realFetch(u, o);
};
for (const u of Object.keys(T)) await call(T[u].token, "GET", "/api/ai/quota");
await new Promise((r) => setTimeout(r, 20));
const ask = (who, model) => { db.exec("DELETE FROM rate_limits WHERE k LIKE 'aimin:%'"); return ask0(who, model); };
const ask0 = (who, model) => call(T[who].token, "POST", "/api/ai/chat", { model, context: "", messages: [{ role: "user", content: "What does Psalm 23 mean?" }], chips: false });

// --- admin only ---
for (const [m, p, b] of [["GET", "/api/admin/users"], ["GET", "/api/admin/stats"], ["GET", "/api/admin/requests"], ["POST", "/api/admin/users/" + T.amy.id + "/limits", { blocked: true }]]) {
  const [st] = await call(T.amy.token, m, p, b); ok(st === 403, "non-admin " + m + " " + p + " -> " + st);
  const [st2] = await call(null, m, p, b); ok(st2 === 401, "signed out " + m + " " + p + " -> " + st2);
}
ok(!db.prepare("SELECT 1 FROM ai_user_limits").get(), "non-admin limit change saved nothing");

// --- usage tracking by provider ---
{ let [st, j] = await ask("amy", "bc4"); ok(st === 200 && !j.via, "amy bc4 on Workers AI");
  [st, j] = await ask("amy", "bc3"); ok(st === 200, "amy bc3 on Workers AI");
  [st, j] = await ask("amy", "bcl"); ok(st === 200 && j.via === "light", "amy Xeon via Lightning: " + j.via);
  ai.fail = "4006: you have used up your daily free allocation of 10,000 neurons";
  [st, j] = await ask("ben", "bc4"); ok(st === 200 && j.via === "groq", "ben overflow to Groq: " + j.via);
  delete env.GROQ_API_KEY;
  db.exec("DELETE FROM ai_budget");
  [st, j] = await ask("ben", "bc4"); ok(st === 200 && j.via === "gemini", "ben overflow to Gemini: " + j.via);
  env.GROQ_API_KEY = "g"; ai.fail = null; db.exec("DELETE FROM ai_budget"); }

const [sa, A] = await call(T.boss.token, "GET", "/api/admin/users");
ok(sa === 200 && A.ok, "admin gets /api/admin/users");
const U = (n) => A.users.find((u) => u.username === n);
ok(A.summary.total_users === 5 && A.summary.dau === 5 && A.summary.wau === 5 && A.summary.mau === 5, "summary counts " + JSON.stringify(A.summary));
ok(A.summary.online_now === 5 && U("amy").online && U("amy").last_seen_at > Date.now() - 60e3, "everyone just used the app, so online");
ok(U("amy").active_today && U("amy").days_active_7 === 1 && U("amy").days_active_30 === 1 && U("amy").joined_at > 0, "amy activity fields");
ok(U("amy").ai.today.requests === 3 && U("amy").ai.today.neurons === 15, "amy 3 requests, 15 neurons today: " + JSON.stringify(U("amy").ai.today));
{ const m = U("amy").ai.models, p = (x) => m.find((y) => y.product === x);
  ok(m.length === 3, "amy used 3 models: " + JSON.stringify(m.map((x) => x.product + "/" + x.provider + "/" + x.model)));
  ok(p("bc4") && p("bc4").provider === "workers-ai" && p("bc4").model === "@cf/meta/llama-3.2-3b-instruct" && p("bc4").today.neurons === 7.5, "bc4 recorded with model and neurons");
  ok(p("bcl") && p("bcl").provider === "light" && p("bcl").today.requests === 1 && p("bcl").product_name === "Bibley Xeon", "Xeon recorded as light"); }
{ const m = U("ben").ai.models; ok(m.some((x) => x.provider === "groq" && x.model === "qwen/qwen3.8-27b") && m.some((x) => x.provider === "gemini" && x.model === "gemini-3.5-flash-lite"), "ben Groq + Gemini recorded: " + JSON.stringify(m.map((x) => x.provider))); }
ok(A.ai.neuron_budget === 9500 && A.ai.default_daily_requests === 100 && A.ai.provider_caps_today.groq.used === 1, "AI totals vs budget " + JSON.stringify(A.ai));
// sort by last seen, history with no session: daily_active fallback
db.prepare("UPDATE sessions SET last_seen_at=? WHERE user_id=?").run(Date.now() - 3 * 3600e3, T.dan.id); db.prepare("UPDATE fs_profiles SET last_seen=? WHERE user_id=?").run(Date.now() - 3 * 3600e3, T.dan.id);
db.prepare("INSERT OR IGNORE INTO daily_active (day,user_id) VALUES (?,?)").run(new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10), T.dan.id);
db.prepare("INSERT OR IGNORE INTO daily_active (day,user_id) VALUES (?,?)").run(new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10), T.dan.id);
{ const [, B] = await call(T.boss.token, "GET", "/api/admin/users"); const d = B.users.find((u) => u.username === "dan");
  ok(!d.online && B.users[B.users.length - 1].username === "dan", "dan offline, sorted last");
  ok(d.days_active_7 === 2 && d.days_active_30 === 3, "dan days active 7/30: " + d.days_active_7 + "/" + d.days_active_30);
  ok(B.summary.online_now === 4, "online now 4"); }

// --- limits ---
const setL = (who, b, tok) => call(tok || T.boss.token, "POST", "/api/admin/users/" + T[who].id + "/limits", b);
for (const bad of [{ daily_requests: -1 }, { daily_requests: 2.5 }, { daily_requests: "abc" }, { daily_neurons: 1e9 }, { blocked: "yes" }, { unlimited: 1 }]) {
  const [st] = await setL("cat", bad); ok(st === 400, "rejects " + JSON.stringify(bad) + " -> " + st); }
{ const [st] = await call(T.boss.token, "POST", "/api/admin/users/nope/limits", { daily_requests: 1 }); ok(st === 404, "unknown user 404"); }
// request limit, every provider
{ const [st, j] = await setL("cat", { daily_requests: 2 }); ok(st === 200 && j.limits.daily_requests === 2, "set cat 2/day");
  const [, q] = await call(T.cat.token, "GET", "/api/ai/quota"); ok(q.limit === 2 && q.remaining === 2 && q.custom_limit, "cat quota shows 2: " + q.limit);
  let r = await ask("cat", "bc4"); ok(r[0] === 200, "cat 1st ok");
  r = await ask("cat", "bcl"); ok(r[0] === 200 && r[1].via === "light", "cat 2nd ok (Xeon)");
  r = await ask("cat", "bcl"); ok(r[0] === 429 && r[1].code === "cap" && r[1].retry_at > Date.now(), "cat 3rd capped on Xeon: " + r[0] + " " + r[1].code);
  const c0 = ai.calls, g0 = hits.groq; ai.fail = "4006: daily free allocation"; db.exec("DELETE FROM ai_budget");
  r = await ask("cat", "bc4"); ok(r[0] === 429 && r[1].code === "cap" && hits.groq === g0, "cat capped before overflow (Groq not called)");
  ai.fail = null; db.exec("DELETE FROM ai_budget");
  r = await ask("cat", "bc3"); ok(r[0] === 429 && ai.calls === c0, "cat capped on Workers AI, model not called");
  await setL("cat", { daily_requests: 5 }); r = await ask("cat", "bc3"); ok(r[0] === 200, "raising the limit takes effect at once"); }
// neuron limit
{ await setL("dan", { daily_neurons: 10 });
  let r = await ask("dan", "bc4"); ok(r[0] === 200, "dan 1st (7.5 neurons)");
  r = await ask("dan", "bc4"); ok(r[0] === 200, "dan 2nd (15 > 10 after)");
  r = await ask("dan", "bc4"); ok(r[0] === 429 && r[1].code === "user_neurons", "dan neuron limit: " + r[1].code);
  r = await ask("dan", "bcl"); ok(r[0] === 429 && r[1].code === "user_neurons", "neuron limit holds on Xeon too");
  const [, q] = await call(T.dan.token, "GET", "/api/ai/quota"); ok(q.neuron_limit === 10 && q.neurons_used === 15, "quota shows neurons " + q.neurons_used + "/" + q.neuron_limit); }
// unlimited
{ const [st] = await setL("dan", { daily_neurons: 10, unlimited: true }); ok(st === 200, "dan unlimited");
  let r = await ask("dan", "bc4"); ok(r[0] === 200 && r[1].unlimited, "unlimited skips the per-user limits");
  ok(db.prepare("SELECT status FROM ai_unlimited WHERE user_id=?").get(T.dan.id).status === "approved", "unlimited stored in ai_unlimited");
  await setL("dan", { daily_neurons: 10, unlimited: false });
  ok(db.prepare("SELECT status FROM ai_unlimited WHERE user_id=?").get(T.dan.id).status === "revoked", "unlimited off -> revoked");
  r = await ask("dan", "bc4"); ok(r[0] === 429 && r[1].code === "user_neurons", "limits back after unlimited off"); }
// blocked: every provider, wins over unlimited, safety replies still answer
{ await setL("amy", { blocked: true, unlimited: true });
  const c0 = ai.calls, h0 = JSON.stringify(hits);
  for (const m of ["bc4", "bc3", "bcl", undefined]) { const r = await ask("amy", m); ok(r[0] === 403 && r[1].code === "blocked" && r[1].fallback === "local", "blocked on " + m + ": " + r[0] + " " + r[1].code); }
  ai.fail = "4006: daily free allocation"; db.exec("DELETE FROM ai_budget");
  { const r = await ask("amy", "bc4"); ok(r[0] === 403, "blocked even when overflow would answer"); }
  ai.fail = null; db.exec("DELETE FROM ai_budget");
  ok(ai.calls === c0 && JSON.stringify(hits) === h0, "no provider called while blocked");
  db.exec("DELETE FROM rate_limits WHERE k LIKE 'aimin:%'"); const [st, j] = await call(T.amy.token, "POST", "/api/ai/chat", { model: "bc4", messages: [{ role: "user", content: "I want to kill myself" }] });
  ok(st === 200 && j.via === "safety", "crisis resources still shown to a blocked user");
  await setL("amy", { blocked: false, unlimited: false }); const r = await ask("amy", "bc4"); ok(r[0] === 200, "unblock takes effect at once");
  ok(!db.prepare("SELECT 1 FROM ai_user_limits WHERE user_id=?").get(T.amy.id), "all-default limits remove the row"); }
// audit + admin view of limits
{ const [, B] = await call(T.boss.token, "GET", "/api/admin/users"); const c = B.users.find((u) => u.username === "cat");
  ok(c.limits.daily_requests === 5 && c.limits.effective_requests === 5 && c.limits.updated_by === "boss", "admin sees cat's limit");
  ok(B.audit.length === 7 && B.audit[0].admin === "boss" && B.audit[0].action === "ai_limits" && B.audit[0].username === "amy", "audit log: " + B.audit.length);
  const [, S] = await call(T.boss.token, "GET", "/api/admin/stats"); ok(S.ok && S.total_users === 5, "old /api/admin/stats still works"); }
// account deletion clears the new tables
{ const [st] = await call(T.cat.token, "DELETE", "/api/auth/account");
  if (st === 200) ok(!db.prepare("SELECT 1 FROM ai_user_limits WHERE user_id=?").get(T.cat.id) && !db.prepare("SELECT 1 FROM ai_user_model_day WHERE user_id=?").get(T.cat.id), "deleting an account clears its limits and model usage");
  else console.log("(account delete route answered " + st + "; skipped)"); }
globalThis.fetch = realFetch;
console.log("worker-admin: " + pass + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
