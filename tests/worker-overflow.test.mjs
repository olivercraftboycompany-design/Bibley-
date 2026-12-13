/* Bibley 10.10.12: Worker overflow AI after Groq's free-tier cut (2026-12-14: 100 requests/day per model). Fake D1 / Workers AI /
   fetch, no network. Run: node tests/worker-overflow.test.mjs
   Checks: Groq 429 -> Gemini (GEMINI_API_KEY, GEMINI_MODEL default gemini-3.5-flash-lite, native API, minimal thinking), Groq rests
   after a 429, Gemini's own daily cap (GEMINI_DAILY_MAX), Groq's default cap 80, no key -> skipped, all out -> fallback local. */
import fs from "fs"; import path from "path"; import os from "os"; import crypto from "crypto"; import { fileURLToPath, pathToFileURL } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = path.join(os.tmpdir(), "bibley-worker-ovf-" + process.pid + ".mjs");
fs.copyFileSync(path.join(here, "..", "cloudflare", "worker.js"), tmp);
let W = (await import(pathToFileURL(tmp).href)).default, nW = 0;
// a fresh copy of the Worker = a fresh instance (its in-memory 429 rest is per instance)
async function fresh() { const f = tmp.replace(/\.mjs$/, "-" + (++nW) + ".mjs"); fs.copyFileSync(tmp, f); W = (await import(pathToFileURL(f).href)).default; }
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const RAW_IP = "203.0.113.77";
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
  const ai = { calls: [], fail: null };
  const env = Object.assign({ DB: { prepare: (sql) => stmt(sql), batch: async (list) => list.map(() => ({ results: [{ count: 1 }] })) },
    AI: { run: async (model, opts) => { if (ai.fail) throw new Error(ai.fail); ai.calls.push({ model, opts }); return { response: "Bible answer about John 3:16.", usage: { neurons: 1 } }; } } }, extra || {});
  return { env, ai, bound, rl };
}
const ctx = { waitUntil() {} };
async function chat(E, body, opt = {}) {
  const tok = String(opt.user || 1).repeat(64);
  const req = new Request("https://x/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok,
    Origin: "https://olivercraftboycompany-design.github.io", "CF-Connecting-IP": opt.ip || RAW_IP }, body: JSON.stringify(Object.assign({ chips: false }, body)) });
  const r = await W.fetch(req, E.env, ctx); return [r.status, await r.json()];
}
const msg = (t) => [{ role: "user", content: t }];


// Bibley 10.10.12 tests below: Worker overflow after the Groq free-tier cut (Workers AI -> LIGHT_URL -> Groq -> Gemini)
const NEURONS = "4006: you have used up your daily free allocation of 10,000 neurons";
function upstream(mode) {
  const calls = { groq: 0, gemini: 0, gemBody: null, gemUrl: "", gemKey: "" }; const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => { const url = String(u);
    if (url.includes("api.groq.com")) { calls.groq++; return mode.groq === 429 ? new Response('{"error":{"message":"Rate limit reached for model on requests per day (RPD): Limit 100"}}', { status: 429, headers: { "retry-after": "120" } })
      : new Response(JSON.stringify({ choices: [{ message: { content: "Groq answer about Psalm 23." } }] }), { status: 200 }); }
    if (url.includes("generativelanguage.googleapis.com")) { calls.gemini++; calls.gemBody = JSON.parse(o.body); calls.gemUrl = url; calls.gemKey = o.headers["x-goog-api-key"];
      if (mode.gemini === 429) return new Response('{"error":{"code":429}}', { status: 429 });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "thinking...", thought: true }, { text: "{\"reply\":\"Gemini answer about Psalm 23.\",\"scripture\":[\"Psalm 23:1\"],\"interpretation\":\"The Lord cares (Psalm 23:1).\",\"life\":\"Trust him today.\"}" }] }, finishReason: "STOP" }] }), { status: 200 }); }
    return realFetch(u, o); };
  calls.restore = () => { globalThis.fetch = realFetch; }; return calls;
}
const ask = (E, u) => chat(E, { model: "bc4", messages: msg("What does Psalm 23 mean?") }, { user: u || 1 });

// 1. Groq 429 -> Gemini answers (JSON shaped like a Workers AI reply), thought parts dropped, persona as systemInstruction
{ await fresh(); const E = makeEnv({ GROQ_API_KEY: "gq", GEMINI_API_KEY: "gm-secret" }); E.ai.fail = NEURONS; const c = upstream({ groq: 429 });
  const [st, j] = await ask(E); c.restore();
  ok(st === 200 && j.via === "gemini" && c.groq === 1 && c.gemini === 1, "Groq 429 -> Gemini overflow answers: " + st + " " + j.via);
  ok(/Gemini answer about Psalm 23/.test(j.text || "") && !/thinking\.\.\./.test(JSON.stringify(j)), "Gemini text used, thought parts dropped");
  ok(j.format === "json" && j.answer, "Gemini JSON answer shaped like the others (format json)");
  ok(/models\/gemini-3\.5-flash-lite:generateContent$/.test(c.gemUrl) && c.gemKey === "gm-secret", "default model gemini-3.5-flash-lite, key in x-goog-api-key header (not the URL)");
  ok(c.gemBody.systemInstruction && /^You are Bibley/.test(c.gemBody.systemInstruction.parts[0].text) && c.gemBody.contents[0].role === "user", "persona sent as systemInstruction, user turn first");
  ok(c.gemBody.generationConfig.thinkingConfig.thinkingLevel === "minimal", "minimal thinking");
  ok(c.gemBody.generationConfig.responseMimeType === "application/json" && c.gemBody.generationConfig.responseSchema.properties.life.type === "STRING", "JSON persona -> Gemini held to the answer schema (life is a string)");
  // the 429 rests Groq in this instance: the next question goes straight to Gemini
  const c2 = upstream({ groq: 429 }); const [st2, j2] = await ask(E, 2); c2.restore();
  ok(st2 === 200 && j2.via === "gemini" && c2.groq === 0, "Groq resting after its 429 (no call): groq=" + c2.groq); }
// 2. Groq ok -> Gemini never called
{ await fresh(); const E = makeEnv({ GROQ_API_KEY: "gq", GEMINI_API_KEY: "gm" }); E.ai.fail = NEURONS; const c = upstream({});
  const [st, j] = await ask(E); c.restore(); ok(st === 200 && j.via === "groq" && c.gemini === 0, "Groq still first when it answers"); }
// 3. Gemini has its own daily cap
{ await fresh(); const E = makeEnv({ GEMINI_API_KEY: "gm", GEMINI_DAILY_MAX: "2" }); E.ai.fail = NEURONS; const c = upstream({});
  const sts = []; for (let u = 1; u <= 4; u++) { const [st, j] = await ask(E, u); sts.push(st + ":" + (j.via || j.code)); } c.restore();
  ok(c.gemini === 2 && sts[0] === "200:gemini" && sts[1] === "200:gemini" && sts[2] === "429:budget", "Gemini overflow stops at GEMINI_DAILY_MAX: " + sts.join(",")); }
// 4. Groq's default daily cap is 80 now (fits the 100/day free tier)
{ await fresh(); const E = makeEnv({ GROQ_API_KEY: "gq" }); E.ai.fail = NEURONS; const c = upstream({});
  E.rl.set("ovf:groq:" + new Date().toISOString().slice(0, 10), { count: 80, window_start: Date.now() });
  const [st, j] = await ask(E); c.restore(); ok(st === 429 && j.code === "budget" && c.groq === 0, "GROQ_DAILY_MAX default 80: 81st overflow not sent to Groq");
  const E2 = makeEnv({ GROQ_API_KEY: "gq" }); E2.ai.fail = NEURONS; const c2 = upstream({});
  E2.rl.set("ovf:groq:" + new Date().toISOString().slice(0, 10), { count: 79, window_start: Date.now() });
  const [st2] = await ask(E2); c2.restore(); ok(st2 === 200 && c2.groq === 1, "80th still goes to Groq"); }
// 5. no GEMINI_API_KEY -> skipped (same as before 10.10.12); both 429 -> budget, app answers on the device
{ await fresh(); const E = makeEnv({ GROQ_API_KEY: "gq" }); E.ai.fail = NEURONS; const c = upstream({ groq: 429 });
  const [st, j] = await ask(E); c.restore(); ok(st === 429 && j.code === "budget" && j.fallback === "local" && c.gemini === 0, "no Gemini key: skipped, budget -> local"); }
{ await fresh(); const E = makeEnv({ GROQ_API_KEY: "gq2", GEMINI_API_KEY: "gm" }); E.ai.fail = NEURONS; const c = upstream({ groq: 429, gemini: 429 });
  const [st, j] = await ask(E, 3); c.restore(); ok(st === 429 && j.fallback === "local", "Groq and Gemini both out -> 429 fallback local"); }
// 6. a Workers AI error that isn't the budget also overflows to Gemini; GEMINI_MODEL is honoured
{ await fresh(); const E = makeEnv({ GEMINI_API_KEY: "gm", GEMINI_MODEL: "gemini-3-flash-preview" }); E.ai.fail = "5028: model unavailable"; const c = upstream({});
  const [st, j] = await ask(E); c.restore(); ok(st === 200 && j.via === "gemini" && /gemini-3-flash-preview:generateContent/.test(c.gemUrl), "Workers AI error -> Gemini (GEMINI_MODEL honoured)"); }
// 7. health version
{ const r = await W.fetch(new Request("https://x/api/health"), makeEnv().env, ctx); const j = await r.json(); ok(j.version === "10.10.10" && j.auth === 2, "health: version 10.10.10, auth 2"); }
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
