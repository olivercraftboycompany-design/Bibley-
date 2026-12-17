import fs from "fs"; import path from "path"; import os from "os"; import crypto from "crypto"; import { fileURLToPath, pathToFileURL } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = path.join(os.tmpdir(), "bibley-worker-calls-" + process.pid + ".mjs");
fs.copyFileSync(path.join(here, "..", "cloudflare", "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
function makeEnv(extra) {
  const rl = new Map(), af = new Map(), bound = [], usage = new Map();
  const users = {}; for (let i = 1; i <= 9; i++) users[sha(String(i).repeat(64))] = { id: "u" + i, username: "user" + i, username_lower: "user" + i, display_name: "U" + i, expires_at: Date.now() + 1e9, last_seen_at: Date.now() };
  const stmt = (sql, args = []) => ({
    bind: (...a) => { bound.push(...a.map(String)); return stmt(sql, a); },
    first: async () => {
      if (/FROM sessions s JOIN users/.test(sql)) return users[args[0]] || null;
      if (/FROM rate_limits WHERE k=/.test(sql)) return rl.get(args[0]) || null;
      if (/FROM auth_failures WHERE k=/.test(sql)) return af.get(args[0]) || null;
      if (/FROM ai_usage/.test(sql)) return { count: usage.get(args[0]) || 0 };
      return null;
    },
    run: async () => {
      if (/INSERT OR REPLACE INTO rate_limits/.test(sql)) rl.set(args[0], { count: 1, window_start: args[1] });
      else if (/UPDATE rate_limits SET count=count\+1/.test(sql)) { const r = rl.get(args[0]); if (r) r.count++; }
      else if (/INSERT INTO ai_usage/.test(sql)) usage.set(args[0], (usage.get(args[0]) || 0) + 1);
      return {};
    },
    all: async () => ({ results: [] })
  });
  const ai = { calls: [], fail: null, reply: "" };
  const env = Object.assign({ IP_HASH_SALT: "test-ip-salt", DB: { prepare: (sql) => stmt(sql), batch: async (list) => list.map(() => ({ results: [{ count: 1 }] })) },
    AI: { run: async (model, opts) => { if (ai.fail) throw new Error(ai.fail); ai.calls.push({ model, opts }); return { response: ai.reply, usage: { neurons: 1 } }; } } }, extra || {});
  return { env, ai, bound, rl };
}
const ctx = { waitUntil() {} };
async function chat(E, body) {
  const req = new Request("https://x/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + "1".repeat(64),
    Origin: "https://olivercraftboycompany-design.github.io", "CF-Connecting-IP": "203.0.113.9" }, body: JSON.stringify(body) });
  const r = await W.fetch(req, E.env, ctx); return [r.status, await r.json()];
}
const msg = (t) => [{ role: "user", content: t }];
const JSON_REPLY = JSON.stringify({ reply: "God loves you deeply.", scripture: ["John 3:16"], interpretation: "John 3:16 shows God's love for the world.", life: "Thank God today for his love.",
  next: ["What does John 3:17 add?", "How can I share this love?", "Why did God send his Son?"] });

for (const model of ["bc3", "bc4", undefined]) {
  const E = makeEnv(); E.ai.reply = JSON_REPLY;
  const [st, j] = await chat(E, Object.assign({ messages: msg("Does God love me?") }, model ? { model } : {}));
  ok(st === 200 && E.ai.calls.length === 1, (model || "legacy") + ": one AI call per question with follow-up chips on (was two)");
  ok(Array.isArray(j.suggest) && j.suggest.length === 3 && j.suggest[0] === "What does John 3:17 add?", (model || "legacy") + ": follow-ups come from the same answer");
  ok(/"next"/.test(E.ai.calls[0].opts.messages[0].content), (model || "legacy") + ": the one call asks for the follow-ups");
  ok(j.format === "json" && j.answer && !("next" in j.answer) && j.answer.reply === "God loves you deeply.", (model || "legacy") + ": answer unchanged by the follow-ups");
}
{ const E = makeEnv(); E.ai.reply = JSON_REPLY; const [, j] = await chat(E, { model: "bc4", chips: false, messages: msg("Does God love me?") });
  ok(E.ai.calls.length === 1 && j.suggest.length === 0 && !/"next"/.test(E.ai.calls[0].opts.messages[0].content), "chips off: no follow-up request, prompt unchanged"); }
{ const E = makeEnv(); E.ai.reply = "Plain text answer about John 3:16 without JSON."; const [st, j] = await chat(E, { model: "bc4", messages: msg("Does God love me?") });
  ok(st === 200 && E.ai.calls.length === 1 && Array.isArray(j.suggest) && j.suggest.length === 0, "plain-text answer: still one call, no chips"); }
{ const src = fs.readFileSync(path.join(here, "..", "cloudflare", "worker.js"), "utf8"); ok(!/You suggest follow-up questions/.test(src), "no second follow-up model call left in the Worker"); }

{ const ai = fs.readFileSync(path.join(here, "..", "bibley-ai.js"), "utf8");
  const vm = await import("vm"); const calls = []; let replies = [];
  const g = { console: { info() {}, warn() {}, log() {} }, setTimeout, clearTimeout, AbortController, TextEncoder, TextDecoder, URL, Promise, JSON, Math, Date,
    navigator: { onLine: true }, location: { hostname: "localhost", href: "http://localhost/" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async (url, o) => { calls.push(String(url)); const text = replies.length ? replies.shift() : "Short reply that ends fine."; return new Response(JSON.stringify({ choices: [{ message: { content: text }, finish_reason: "stop" }], model: "m" }), { status: 200, headers: { "Content-Type": "application/json" } }); },
    Response, document: { addEventListener() {} }, addEventListener() {} };
  g.window = g; vm.createContext(g); vm.runInContext(ai, g);
  const A = g.BibleyAI;
  if (A && A.generate) {
    replies = ["MEANING: God loves the world.\nAPPLY"]; calls.length = 0;
    let out = null; try { out = await A.generate("Answer with sections.\nMEANING:\nAPPLY:", "Explain John 3:16", 300, { labels: ["MEANING", "APPLY"] }); } catch (e) { out = "ERR " + e.message; }
    ok(calls.length === 1 && /God loves the world/.test(String(out)), "client generate: an imperfect answer is used, not asked again (" + calls.length + " calls)");
    replies = ["not a plan"]; calls.length = 0;
    let threw = false; try { await A.raw("sys", "Make a plan", { accept: (t) => /DAY/.test(t) }); } catch (e) { threw = true; }
    ok(threw && calls.length === 1, "client raw: an answer that fails its check is not re-asked (" + calls.length + " calls)");
  } else ok(false, "bibley-ai.js loads in a sandbox");
}

fs.unlinkSync(tmp);
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
