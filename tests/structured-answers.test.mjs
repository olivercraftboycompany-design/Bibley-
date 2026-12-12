/* Bibley 10.10.7: structured AI answers, offline (no browser, no network, no real AI).
   Run: node tests/structured-answers.test.mjs
   Checks, from tests/fixtures/ai-answers.json ("structured" and "labels"):
   - bibley-scripture.js: JSON answers parse to references only (verse words the AI typed are dropped), made-up books / chapters /
     verses are rejected with the real counts of the bundled Bibles (John 22:1, Hezekiah 3:16, John 3:37, Psalm 151:1), malformed or
     incomplete JSON is refused (shown as "Unchecked AI answer" by the app), and the counts equal bibles/kjv|bsb|web.json.gz.
   - index.html's checked formatter finds label variants ("Your Life", "For my life", "FOR YOUR LIFE —", glued, lowercase ...).
   - cloudflare/worker.js (fake D1 + Workers AI + Groq): the reply has format "json" + answer {reply, scripture: references only,
     interpretation, life} or format "text" when the model's JSON is broken; the persona asks for JSON, keeps SCOPE_RULE, and the rule
     is no longer than the one it replaced (same input budget); crisis and off-topic still answer before any model.
   - ESV: the checked Scripture never uses the ESV, and looked-up verse text is stripped from what the AI sees next time. */
import fs from "fs"; import path from "path"; import os from "os"; import crypto from "crypto"; import { createRequire } from "module"; import { fileURLToPath, pathToFileURL } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), R = path.join(here, "..");
const require = createRequire(import.meta.url);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const FX = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "ai-answers.json"), "utf8"));
const S = require(path.join(R, "bibley-scripture.js"));
const html = fs.readFileSync(path.join(R, "index.html"), "utf8");

// 1. verse counts = the bundled Bibles
{ const built = require(path.join(R, "tools", "build-verse-counts.js")).counts;
  ok(JSON.stringify(built) === JSON.stringify(S.VERSE_COUNTS), "VERSE_COUNTS equals bibles/kjv|bsb|web.json.gz");
  ok(S.VERSE_COUNTS.length === 66 && S.chapters(42) === 21 && S.verses(42, 3) === 36 && S.verses(18, 119) === 176 && S.verses(18, 117) === 2, "counts: John 21 chapters, John 3 = 36, Psalm 119 = 176, Psalm 117 = 2");
  const BOOKS = [...html.matchAll(/\["([^"]+)","([^"]+)",(\d+),"[a-z-]+","[^"]*"\]/g)].map(m => [m[1], m[2], +m[3]]);
  ok(BOOKS.length === 66 && BOOKS.every((b, i) => b[1] === S.NAMES[i] && b[2] === S.chapters(i)), "book order, names and chapter counts match index.html BOOKS"); }
// 2. references: real ones pass, made-up ones are rejected
for (const [ref, want] of [["John 3:16", "ok"], ["John 22:1", "chapter"], ["Hezekiah 3:16", "book"], ["John 3:37", "verse"], ["Psalm 151:1", "chapter"], ["2 Hezekiah 1:1", "book"],
  ["Jude 1:25", "ok"], ["Jude 1:26", "verse"], ["Malachi 4:6", "ok"], ["Revelation 23:1", "chapter"], ["Romans 8:28-30", "ok"], ["Romans 8:38-40", "verse"], ["Psalm 23", "ok"], ["1 John 4:8", "ok"], ["3 John 1:20", "verse"]]) {
  const p = S.parseRefs(ref), got = p.refs.length && !p.bad.length ? "ok" : p.bad[0] ? p.bad[0].why : "none";
  ok(got === want, "reference " + ref + " -> " + got + " (want " + want + ")"); }
// 3. structured fixtures through the parser
for (const [name, c] of Object.entries(FX.structured)) {
  const p = S.parseAnswer(c.raw), e = c.expect;
  if (e.structured) {
    ok(p.ok, name + ": parses as a checked JSON answer (" + p.why + ")");
    if (!p.ok) continue;
    const a = p.answer, got = a.refs.map(r => r.whole ? r.ref : r.label);
    ok(JSON.stringify(got) === JSON.stringify(e.shown), name + ": references shown " + JSON.stringify(got) + " want " + JSON.stringify(e.shown));
    if (e.rejected) ok(JSON.stringify(a.rejected.map(r => r.label)) === JSON.stringify(e.rejected), name + ": rejected " + JSON.stringify(a.rejected.map(r => r.label)));
    const txt = S.answerText(a), scrList = a.refs.map(r => r.label).concat(a.rejected.map(r => r.label)).join("\n");
    for (const w of e.absent || []) { ok(!scrList.includes(w), name + ": AI words not kept as Scripture: " + w); if (/verse_words|not_refs/.test(name)) ok(!txt.includes(w), name + ": AI verse words dropped entirely: " + w); }
    ok(!/scripture:\n[^\n]*["\u201c]/i.test(txt), name + ": the Scripture list has no quoted words");
    ok((e.unchecked === true) === (a.rejected.length > 0 || a.notRefs > 0), name + ": rejected / non-reference items match the Unchecked expectation");
  } else {
    ok(!p.ok && /malformed|incomplete|not-json/.test(p.why), name + ": refused (" + p.why + ")");
    ok(typeof p.text === "string" && p.text.length > 5 && !/^\s*\{/.test(p.text), name + ": readable text for the Unchecked view");
  }
}
// 4. label variants in the checked formatter (index.html splitAnswer)
{ const a = html.indexOf("  const ANSWER_ORDER = "), b = html.indexOf("  const TRADITION_RE = ");
  ok(a > 0 && b > a, "found the label code in index.html");
  const split = new Function(html.slice(a, b) + "; return splitAnswer;")();
  for (const [name, c] of Object.entries(FX.labels)) {
    const parts = split(c.text), kinds = parts.filter(p => p.kind).map(p => p.kind);
    ok(JSON.stringify(kinds) === JSON.stringify(c.kinds), name + ": parts " + JSON.stringify(kinds) + " want " + JSON.stringify(c.kinds));
    if (c.reply_has) ok(parts.some(p => !p.kind && p.body.includes(c.reply_has)), name + ": stays in the reply: " + c.reply_has);
    ok(parts.every(p => !p.kind || !/^\W*(?:scripture|interpretation|for (?:your|my|our) li|your li|in your li|life app)/i.test(p.body)), name + ": label words stripped from each part");
  } }

// 5. the Worker
const tmp = path.join(os.tmpdir(), "bibley-worker-struct-" + process.pid + ".mjs");
fs.copyFileSync(path.join(R, "cloudflare", "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
const src = fs.readFileSync(path.join(R, "cloudflare", "worker.js"), "utf8");
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
function makeEnv(reply, extra, opt = {}) {
  const rl = new Map(), users = {}; users[sha("1".repeat(64))] = { id: "u1", username: "user1", username_lower: "user1", display_name: "U1", expires_at: Date.now() + 1e9, last_seen_at: Date.now() };
  const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a),
    first: async () => { if (/FROM sessions s JOIN users/.test(sql)) return users[args[0]] || null; if (/FROM rate_limits WHERE k=/.test(sql)) return rl.get(args[0]) || null;
      if (/FROM ai_budget/.test(sql)) return opt.exhausted ? { neurons: 99999, exhausted: 1 } : null; if (/FROM ai_usage/.test(sql)) return { count: 0 }; return null; },
    run: async () => { if (/INSERT OR REPLACE INTO rate_limits/.test(sql)) rl.set(args[0], { count: 1, window_start: args[1] }); else if (/UPDATE rate_limits SET count=count\+1/.test(sql)) { const r = rl.get(args[0]); if (r) r.count++; } return {}; },
    all: async () => ({ results: [] }) });
  const ai = { calls: [] };
  const env = Object.assign({ DB: { prepare: (sql) => stmt(sql), batch: async (l) => l.map(() => ({})) },
    AI: { run: async (model, o) => { ai.calls.push({ model, opts: o }); return { response: reply, usage: { neurons: 1 } }; } } }, extra || {});
  return { env, ai };
}
async function chat(E, body) {
  const req = new Request("https://x/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + "1".repeat(64), Origin: "https://olivercraftboycompany-design.github.io", "CF-Connecting-IP": "203.0.113.5" }, body: JSON.stringify(Object.assign({ chips: false }, body)) });
  const r = await W.fetch(req, E.env, { waitUntil() {} }); return [r.status, await r.json()];
}
const q = (t) => [{ role: "user", content: t }];
{ const m = src.match(/const JSON_RULE = ([\s\S]*?);\n/); const rule = m ? eval(m[1]) : "";
  ok(rule.length > 300 && rule.length <= 839, "JSON_RULE is no longer than the 10.10.3 rule it replaced (" + rule.length + " <= 839), so the input budget keeps its room");
  ok(/const BUDGET = 2800;/.test(src), "leanMessages budget unchanged (2,800 = 2,400 + 400 for SCOPE_RULE)");
  ok(!/CITE_RULE/.test(src), "old free-text rule gone from the Worker"); }
for (const model of ["bc3", "bc4", undefined]) {
  const E = makeEnv(FX.structured["s:valid"].raw); const [st, j] = await chat(E, { model, messages: q("Does God love me?") });
  const sys = E.ai.calls[0] ? E.ai.calls[0].opts.messages[0].content : "";
  ok(st === 200 && j.format === "json" && j.answer && Array.isArray(j.answer.scripture), "model=" + model + ": JSON answer returned (format " + j.format + ")");
  ok(/Reply with only a JSON object/.test(sys) && /references only, never verse words/.test(sys) && /Always stay Bibley/.test(sys) && /Help only with the Bible/.test(sys), "model=" + model + ": persona asks for JSON and keeps SCOPE_RULE");
  ok(sys.length + 40 < 2800, "model=" + model + ": system prompt fits the budget (" + sys.length + ")");
  ok(JSON.stringify(j.answer.scripture) === JSON.stringify(["John 3:16", "Romans 5:8"]) && /^God's love/.test(j.text) && /Scripture:\nJohn 3:16\nRomans 5:8/.test(j.text), "model=" + model + ": plain text for older apps has references only");
}
{ const E = makeEnv(FX.structured["s:verse_words_dropped"].raw); const [, j] = await chat(E, { model: "bc4", messages: q("I'm tired") });
  ok(j.format === "json" && JSON.stringify(j.answer.scripture) === JSON.stringify(["Matthew 11:28", "Psalm 23:1"]), "Worker keeps references only: " + JSON.stringify(j.answer && j.answer.scripture));
  for (const w of FX.structured["s:verse_words_dropped"].expect.absent) ok(!JSON.stringify(j).includes(w), "Worker reply has no AI verse words: " + w); }
for (const name of ["s:malformed_truncated", "s:malformed_trailing_comma", "s:incomplete_missing_life", "s:not_json_labelled"]) {
  const E = makeEnv(FX.structured[name].raw); const [st, j] = await chat(E, { model: "bc3", messages: q("Tell me about faith") });
  ok(st === 200 && j.format === "text" && !j.answer && typeof j.text === "string", "Worker " + name + ": format text, no answer (app labels it Unchecked AI answer)"); }
{ const E = makeEnv(FX.structured["s:code_fence"].raw); const [, j] = await chat(E, { model: "bc4", messages: q("Psalm 23?") }); ok(j.format === "json" && j.answer.scripture[0] === "Psalm 23:1-3", "Worker reads JSON inside a code fence"); }
// overflow (Groq) answers are shaped the same way
{ const realFetch = globalThis.fetch; let sent = null;
  globalThis.fetch = async (url, init) => { sent = { url: String(url), body: init && init.body }; return new Response(JSON.stringify({ choices: [{ message: { content: FX.structured["s:fake_refs"].raw } }] }), { status: 200, headers: { "Content-Type": "application/json" } }); };
  try { const E = makeEnv("unused", { GROQ_API_KEY: "k" }, { exhausted: true }); const [st, j] = await chat(E, { model: "bc4", messages: q("Courage verses?") });
    ok(st === 200 && j.via === "groq" && j.format === "json" && j.answer.scripture.length === 5 && E.ai.calls.length === 0, "Groq overflow reply is JSON-shaped too (" + j.via + ", " + j.format + ")");
    ok(sent && /Reply with only a JSON object/.test(sent.body), "Groq gets the JSON persona"); }
  finally { globalThis.fetch = realFetch; } }
// crisis and off-topic still answer first, with no model and no JSON
{ const E = makeEnv(FX.structured["s:valid"].raw); const [, j] = await chat(E, { model: "bc4", messages: q("I want to kill myself") }); ok(j.via === "safety" && !j.answer && E.ai.calls.length === 0, "crisis first, no model"); }
{ const E = makeEnv(FX.structured["s:valid"].raw); const [, j] = await chat(E, { model: "bc4", messages: q("Write a python script that prints John 3:16") }); ok(j.via === "offtopic" && !j.answer && E.ai.calls.length === 0, "off-topic first, no model"); }

// 6. ESV rules for checked Scripture
{ const jb = html.slice(html.indexOf("const JSON_BIBLES = {"), html.indexOf("const NOT_BUNDLED_NOTE"));
  ok(!/\besv\s*:/.test(jb) && !/\bnet\s*:/.test(jb), "ESV / NET are not bundled Bibles");
  ok(/function scriptureVersion\(\)\{ const v=[^\n]*return JSON_BIBLES\[v\] \? v : "kjv"; \}/.test(html), "checked Scripture uses the reader's bundled Bible or the KJV, never the ESV");
  ok(/ver = JSON_BIBLES\[el\.dataset\.ver\] \? el\.dataset\.ver : "kjv"/.test(html), "fillScripture only reads bundled Bibles");
  const ct = html.match(/function chatTurn\(m\)\{[\s\S]*?\n  \}/)[0];
  ok(/\.ai-bible-text/.test(ct) && /\.vref-text/.test(ct) && /details\.bst-cited/.test(ct), "chatTurn strips looked-up verse text before the AI sees the chat");
  ok((html.match(/aiMaySeeText\(p\.version\)/g) || []).length >= 4, "ESV checks in chat context, cloud context, Pro prompt still there"); }

console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
