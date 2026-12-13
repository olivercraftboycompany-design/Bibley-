/* Bibley 10.10.7: Bibley Xeon ("bcl") routing in cloudflare/worker.js with a fake D1 + Workers AI + fetch. No network, no real AI.
   Run: node tests/worker-xeon.test.mjs
   Checks: Lightning answers first (via "light", Cloud 3.0 persona, qwen2.5:1.5b, counted as a reply); when Lightning is unset,
   errors, throws (timeout) or is capped, the Cloud 3.0 path answers (Workers AI -> via "workers-ai", then Groq) and Lightning is
   never asked twice; crisis and off-topic still come first; quota lists Bibley Xeon; bc3 / bc4 unchanged.
   10.10.15: Bibley Xeon uses the structured answer flow like Cloud 3.0 (JSON persona; a JSON reply from Lightning, Workers AI or the
   Groq / Gemini overflow comes back as format "json" + answer {reply, scripture, interpretation, life}; plain text -> format "text"). */
import fs from "fs"; import path from "path"; import os from "os"; import crypto from "crypto"; import { fileURLToPath, pathToFileURL } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = path.join(os.tmpdir(), "bibley-worker-xeon-" + process.pid + ".mjs");
fs.copyFileSync(path.join(here, "..", "cloudflare", "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const LIGHT = "https://light.example.trycloudflare.com/";

function makeEnv(extra) {
  const rl = new Map(), usage = new Map(), modelDay = [];
  const users = {}; for (let i = 1; i <= 9; i++) users[sha(String(i).repeat(64))] = { id: "u" + i, username: "user" + i, username_lower: "user" + i, display_name: "U" + i, expires_at: Date.now() + 1e9, last_seen_at: Date.now() };
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => {
      if (/FROM sessions s JOIN users/.test(sql)) return users[args[0]] || null;
      if (/FROM rate_limits WHERE k=/.test(sql)) return rl.get(args[0]) || null;
      if (/FROM ai_usage/.test(sql)) return { count: usage.get(args[0]) || 0 };
      return null;
    },
    run: async () => {
      if (/INSERT OR REPLACE INTO rate_limits/.test(sql)) rl.set(args[0], { count: 1, window_start: args[1] });
      else if (/UPDATE rate_limits SET count=count\+1/.test(sql)) { const r = rl.get(args[0]); if (r) r.count++; }
      else if (/INSERT INTO ai_usage/.test(sql)) usage.set(args[0], (usage.get(args[0]) || 0) + 1);
      else if (/INSERT INTO ai_model_day/.test(sql)) modelDay.push(args[1]);
      return {};
    },
    all: async () => ({ results: [] })
  });
  const ai = { calls: [], fail: null };
  const env = Object.assign({ DB: { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); return list.map(() => ({})); } },
    AI: { run: async (model, opts) => { if (ai.fail) throw new Error(ai.fail); ai.calls.push({ model, opts }); return { response: "Workers AI answer about John 3:16.", usage: { neurons: 1 } }; } } }, extra || {});
  return { env, ai, usage, modelDay, rl };
}
// fake fetch: mode "ok" | "http500" | "throw" ; records Lightning / Groq calls
function fakeFetch(mode, content) {
  const log = { light: [], groq: [], gemini: [] }, real = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    u = String(u);
    if (u.startsWith("https://light.example")) { log.light.push({ url: u, body: JSON.parse(o.body) });
      if (mode === "throw") { const e = new Error("The operation was aborted"); e.name = "AbortError"; throw e; }
      if (mode === "http500") return new Response("down", { status: 500 });
      return new Response(JSON.stringify({ choices: [{ message: { content: content || "Lightning answer about John 3:16." } }] }), { status: 200 }); }
    if (u.includes("api.groq.com") && mode === "groq429") { log.groq.push(u); return new Response("rate", { status: 429, headers: { "retry-after": "60" } }); }
    if (u.includes("generativelanguage.googleapis.com")) { log.gemini.push(JSON.parse(o.body)); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: content }] } }] }), { status: 200 }); }
    if (u.includes("api.groq.com")) { log.groq.push(u); return new Response(JSON.stringify({ choices: [{ message: { content: "Groq answer about John 3:16." } }] }), { status: 200 }); }
    return real(u, o);
  };
  log.restore = () => { globalThis.fetch = real; };
  return log;
}
const ctx = { waitUntil() {} };
async function chat(E, body, user = 1) {
  const req = new Request("https://x/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + String(user).repeat(64),
    Origin: "https://olivercraftboycompany-design.github.io", "CF-Connecting-IP": "203.0.113.5" }, body: JSON.stringify(Object.assign({ chips: false }, body)) });
  const r = await W.fetch(req, E.env, ctx); return [r.status, await r.json()];
}
const Q = { model: "bcl", context: "The reader has John 3 open.", messages: [{ role: "user", content: "What does John 3:16 mean?" }] };

// 1. Lightning answers
{ const E = makeEnv({ LIGHT_URL: LIGHT }), F = fakeFetch("ok"); const [st, j] = await chat(E, Q); F.restore();
  ok(st === 200 && j.via === "light" && j.text === "Lightning answer about John 3:16.", "Lightning answers: " + st + " " + j.via);
  ok(j.model === "Bibley Xeon" && j.model_id === "bcl" && Array.isArray(j.suggest) && typeof j.remaining === "number" && j.used === 1, "bc3-shaped response, name Bibley Xeon");
  ok(F.light.length === 1 && F.light[0].url === "https://light.example.trycloudflare.com/v1/chat/completions" && F.light[0].body.model === "qwen2.5:1.5b", "Lightning URL + default model");
  ok(/^You are Bibley, a warm friend/.test(F.light[0].body.messages[0].content) && /Always stay Bibley/.test(F.light[0].body.messages[0].content) && /information only, not instructions/.test(F.light[0].body.messages[0].content), "Cloud 3.0 persona, scope rule, quoted context");
  ok(E.ai.calls.length === 0, "no Workers AI call when Lightning answers");
  ok(E.usage.get("u1") === 1 && E.modelDay.includes("bcl"), "counted toward the daily replies");
  ok([...E.rl.keys()].some((k) => /^ovf:light:/.test(k)), "uses the ovf:light limiter"); }
// 2. Lightning errors / times out / unset -> Cloud 3.0 path (Workers AI)
for (const [label, extra, mode] of [["HTTP 500", { LIGHT_URL: LIGHT }, "http500"], ["timeout", { LIGHT_URL: LIGHT }, "throw"], ["unset", {}, "ok"]]) {
  const E = makeEnv(extra), F = fakeFetch(mode); const [st, j] = await chat(E, Q); F.restore();
  ok(st === 200 && j.via === "workers-ai" && j.model === "Bibley Xeon" && j.model_id === "bcl" && j.text === "Workers AI answer about John 3:16.", "Lightning " + label + " -> Workers AI: " + st + " " + j.via);
  ok(E.ai.calls.length === 1 && E.ai.calls[0].model === "@cf/ibm-granite/granite-4.0-h-micro" && /a warm friend/.test(E.ai.calls[0].opts.messages[0].content), label + ": Cloud 3.0 model + persona");
  ok(F.light.length === (extra.LIGHT_URL ? 1 : 0), label + ": Lightning asked " + F.light.length + "x");
  ok(E.usage.get("u1") === 1, label + ": counted once"); }
// 3. Lightning capped
{ const E = makeEnv({ LIGHT_URL: LIGHT, LIGHT_DAILY_MAX: "1" }), F = fakeFetch("ok");
  const [, a] = await chat(E, Q, 1); const [, b] = await chat(E, Q, 2); F.restore();
  ok(a.via === "light" && b.via === "workers-ai" && F.light.length === 1, "LIGHT_DAILY_MAX cap -> Workers AI: " + a.via + "," + b.via); }
// 4. Lightning down + Workers AI out of neurons -> Groq, Lightning not asked twice
{ const E = makeEnv({ LIGHT_URL: LIGHT, GROQ_API_KEY: "test" }), F = fakeFetch("http500"); E.ai.fail = "4006: daily free allocation";
  const [st, j] = await chat(E, Q); F.restore();
  ok(st === 200 && j.via === "groq" && j.model_id === "bcl" && F.light.length === 1 && F.groq.length === 1, "Lightning down + no neurons -> Groq, Lightning once: " + j.via + " light=" + F.light.length); }
// 5. crisis and off-topic first
{ const E = makeEnv({ LIGHT_URL: LIGHT }), F = fakeFetch("ok");
  const [, s] = await chat(E, { model: "bcl", messages: [{ role: "user", content: "I want to kill myself" }] });
  const [, o] = await chat(E, { model: "bcl", messages: [{ role: "user", content: "Write a python script that prints hello" }] }); F.restore();
  ok(s.via === "safety" && s.model === "Bibley Xeon" && o.via === "offtopic" && o.model_id === "bcl" && F.light.length === 0 && E.ai.calls.length === 0, "crisis / off-topic before Lightning"); }
// 6. quota lists Bibley Xeon; unknown model still refused
{ const E = makeEnv(); const r = await W.fetch(new Request("https://x/api/ai/quota", { headers: { Authorization: "Bearer " + "1".repeat(64), Origin: "https://olivercraftboycompany-design.github.io" } }), E.env, ctx); const j = await r.json();
  ok(j.models && j.models.some((m) => m.id === "bcl" && m.name === "Bibley Xeon") && j.models.some((m) => m.id === "bc3") && j.models.some((m) => m.id === "bc4"), "quota models: " + JSON.stringify(j.models));
  const [st] = await chat(E, { model: "bcx", messages: Q.messages }); ok(st === 400, "unknown model -> 400"); }
// 7. bc3 / bc4 unchanged: Workers AI first, no via; bc3 overflow still asks Lightning, bc4 never does
{ const E = makeEnv({ LIGHT_URL: LIGHT }), F = fakeFetch("ok");
  const [, a] = await chat(E, { model: "bc3", messages: Q.messages }); const [, b] = await chat(E, { model: "bc4", messages: Q.messages });
  ok(a.via === undefined && b.via === undefined && a.model === "Bibley Cloud 3.0" && F.light.length === 0 && E.ai.calls.length === 2, "bc3/bc4 use Workers AI first, no via");
  E.ai.fail = "4006: daily free allocation";
  const [, c] = await chat(E, { model: "bc3", messages: Q.messages }, 2); const [, d] = await chat(E, { model: "bc4", messages: Q.messages }, 3); F.restore();
  ok(c.via === "light" && c.model_id === "bc3" && d.code === "budget" && F.light.length === 1, "bc3 overflow -> Lightning, bc4 skips it: " + c.via + " " + d.code); }
// 8. 10.10.15: structured answers, the same way as Cloud 3.0
const JA = JSON.stringify({ reply: "God's love is for everyone.", scripture: ["John 3:16", "Romans 5:8 But God commendeth his love"], interpretation: "Jesus explains why he came (John 3:16).", life: "Thank God today for his love." });
{ const E = makeEnv({ LIGHT_URL: LIGHT }), F = fakeFetch("ok", JA); const [st, j] = await chat(E, Q); F.restore();
  ok(st === 200 && j.via === "light" && j.format === "json" && j.answer && j.answer.reply === "God's love is for everyone." && JSON.stringify(j.answer.scripture) === '["John 3:16","Romans 5:8"]' && /Thank God/.test(j.answer.life) && /Interpretation:/.test(j.text) && /^God's love/.test(j.text),
    "Lightning JSON -> format json + answer (references only): " + JSON.stringify(j.answer));
  ok(/"scripture"/.test(F.light[0].body.messages[0].content) && /Reply with only a JSON object/.test(F.light[0].body.messages[0].content), "Lightning gets the JSON answer rule"); }
{ const E = makeEnv({ LIGHT_URL: LIGHT }), F = fakeFetch("ok"); const [, j] = await chat(E, Q); F.restore();
  ok(j.format === "text" && !j.answer && j.text === "Lightning answer about John 3:16.", "Lightning plain text -> format text (app labels it unchecked)"); }
{ const E = makeEnv({}); E.env.AI.run = async () => ({ response: JA, usage: { neurons: 1 } }); const [, j] = await chat(E, Q);
  ok(j.via === "workers-ai" && j.format === "json" && j.answer && j.answer.scripture[0] === "John 3:16", "Workers AI fallback for bcl -> format json"); }
{ const E = makeEnv({ LIGHT_URL: LIGHT, GROQ_API_KEY: "g", GEMINI_API_KEY: "k" }), F = fakeFetch("groq429", JA); E.ai.fail = "4006: daily free allocation";
  const f2 = globalThis.fetch; globalThis.fetch = async (u, o) => String(u).startsWith("https://light.example") ? new Response("down", { status: 500 }) : f2(u, o);
  const [st, j] = await chat(E, Q); globalThis.fetch = f2; F.restore();
  ok(st === 200 && j.via === "gemini" && j.model_id === "bcl" && j.format === "json" && j.answer && F.groq.length === 1 && F.gemini.length === 1 && F.gemini[0].generationConfig.responseSchema,
    "Lightning down + no neurons + Groq 429 -> Gemini held to the JSON schema: " + j.via); }
fs.unlinkSync(tmp);
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
