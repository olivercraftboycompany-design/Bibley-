/* Bibley 10.10.6: privacy rules (node, no network).  Run: node tests/privacy.test.mjs
   1. Settings > Privacy names every outbound host found in the app's code (fetch / script / audio / links, comments removed)
      and the Worker's own outbound services.
   2. bibley-ai.js never sends personal memory, chat history or summaries to the public keyless services (Pollinations, LLM7):
      generate / raw / stream, with the main proxy failing; private:true skips them; publicUser is what they get.
   3. No prompt assumes the reader is a "Christian teenager" (or a 13-year-old).
   4. Memory is off by default when signed out, on when signed in, the person's choice wins; off = nothing sent.
   5. The Worker's scoped token for Supabase (POST /api/auth/scoped) carries only who you are, expires, and verifies with the secret. */
import fs from "fs"; import path from "path"; import vm from "vm"; import os from "os"; import crypto from "crypto"; import { fileURLToPath, pathToFileURL } from "url";
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(R, f), "utf8");
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };

// 1. every outbound host is on the Privacy page
const settings = read("bibley-settings.js");
const page = settings.slice(settings.indexOf("PAGES.privacy = {"), settings.indexOf("let taps = 0"));
const files = fs.readdirSync(R).filter((f) => /\.(js|html|mjs)$/.test(f) && !/^kokoro/.test(f)).concat(["theology/theology-bridge.mjs", "theology/retrieval.mjs", "theology/source-connector-v1.mjs"]);
const hosts = new Map();
for (const f of files) {
  if (!fs.existsSync(path.join(R, f))) continue;
  const s = read(f).replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1");
  for (const m of s.matchAll(/(?:https?|wss?):\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) { const h = m[1].toLowerCase(); if (!hosts.has(h)) hosts.set(h, new Set()); hosts.get(h).add(f); }
}
const NOT_NETWORK = new Set(["www.w3.org"]);   // SVG / XML namespace strings, never requested
ok(hosts.size >= 20, "found the app's hosts (" + hosts.size + ")");
for (const [h, fs_] of hosts) if (!NOT_NETWORK.has(h)) ok(page.includes(h), "Privacy page names " + h + " (used in " + [...fs_].join(", ") + ")");
for (const h of ["fonts.gstatic.com", "api.groq.com", "Lightning AI", "Groq", "Google Gemini", "Supabase", "Cloudflare", "Whisper"]) ok(page.includes(h), "Privacy page names " + h);
ok(!/No tracking\. If you sign in/.test(page) && !/saved only on this phone/.test(page), "old inaccurate Privacy text is gone");
ok(!/Everything stays on this phone/.test(read("bibley-memory.js")), "bibley-memory.js no longer claims everything stays on the phone");

// 2. public keyless services never get personal data
const MEM = "\n\nWHAT YOU REMEMBER ABOUT THIS PERSON from earlier chats on this phone (use it naturally):\n- Name is ZQSECRETNAME\n- Prayer request: ZQPRAYER";
const HIST = "\nWhat you remember about this ongoing conversation with the user:\nZQSUMMARY earlier talk\n\nRecent conversation:\nUser: ZQOLDQUESTION\nAssistant: ZQOLDANSWER\n";
const PERSONAL = /ZQSECRETNAME|ZQPRAYER|ZQSUMMARY|ZQOLDQUESTION|ZQOLDANSWER|WHAT YOU REMEMBER|Recent conversation/;
const PUB = /pollinations\.ai|api\.llm7\.io/;
function loadAI() {
  const sent = [];
  const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const okBody = (content) => ({ choices: [{ message: { content }, finish_reason: "stop" }], model: "stub" });
  const sse = (t) => new Response("data: " + JSON.stringify({ choices: [{ delta: { content: t } }] }) + "\n\ndata: [DONE]\n\n", { status: 200, headers: { "Content-Type": "text/event-stream" } });
  const fetch = async (url, o) => {
    const body = o && o.body ? String(o.body) : ""; sent.push({ url: String(url), body });
    if (/vercel\.app/.test(url)) return new Response("{}", { status: 500 });
    if (/gen\.pollinations/.test(url)) return new Response("{}", { status: 401 });
    const stream = /"stream":true/.test(body);
    if (stream) return sse("A complete answer about grace for you to read today.");
    return new Response(JSON.stringify(okBody("A complete answer about grace for you to read today.")), { status: 200 });
  };
  const win = { localStorage: store(), sessionStorage: store(), console: { info() {}, warn() {}, log() {} }, setTimeout, clearTimeout, AbortController, fetch, Response, TextDecoder, TextEncoder, navigator: { onLine: true }, JSON, Math, Date, Promise };
  win.window = win; win.self = win;
  vm.createContext(win); vm.runInContext(read("bibley-ai.js"), win);
  return { AI: win.BibleyAI, sent };
}
{ const { AI, sent } = loadAI();
  await AI.generate("You are a Bible helper." + MEM, "Currently reading \u2014 John 3:\n3:16 For God so loved" + MEM + HIST + "\nQuestion: What is grace?", 300, { labels: [] });
  const pub = sent.filter((x) => PUB.test(x.url));
  ok(sent.some((x) => /vercel/.test(x.url) && PERSONAL.test(x.body)), "generate: Bibley's own proxy gets the full prompt (disclosed)");
  ok(pub.length >= 1 && pub.every((x) => !PERSONAL.test(x.body)), "generate: public services get no memory / summary / history: " + pub.map((x) => x.body.slice(0, 120)).join(" | "));
  ok(pub.some((x) => /What is grace\?/.test(x.body)), "generate: public services still get the question"); }
{ const { AI, sent } = loadAI(); let threw = false;
  try { await AI.generate("Memory keeper", "Current memory:\nName is ZQSECRETNAME\n\nNew chat:\nPerson: hi", 200, { labels: [], private: true }); } catch (e) { threw = true; }
  ok(threw && !sent.some((x) => PUB.test(x.url)), "private:true (memory update): no request to any public service"); }
{ const { AI, sent } = loadAI();
  await AI.generate("You are a Bible helper.", "Full prompt" + MEM + HIST + "\nQuestion: Who was Ruth?", 300, { labels: [], publicUser: "Question: Who was Ruth?" });
  const pub = sent.filter((x) => PUB.test(x.url));
  ok(pub.length && pub.every((x) => JSON.parse(x.body).messages.slice(-1)[0].content === "Question: Who was Ruth?"), "publicUser is exactly what public services get"); }
{ const { AI, sent } = loadAI();
  await AI.raw("Grammar helper" + MEM, "Fix: ZQSECRETNAME's essay" + HIST, { maxTokens: 200 });
  ok(sent.filter((x) => PUB.test(x.url)).every((x) => !/WHAT YOU REMEMBER|ZQSUMMARY|ZQOLDQUESTION/.test(x.body)), "raw: memory and history scrubbed for public services"); }
{ const { AI, sent } = loadAI();
  await AI.stream("You are Bibley on a call." + MEM + "\n\nVoice rules.", [{ role: "user", content: "ZQOLDQUESTION about Moses" }, { role: "assistant", content: "ZQOLDANSWER" }, { role: "user", content: "And what about Aaron?" }], { maxTokens: 200 });
  const pub = sent.filter((x) => PUB.test(x.url));
  ok(pub.length >= 1 && pub.every((x) => !PERSONAL.test(x.body) && /And what about Aaron\?/.test(x.body)), "stream (Call Bibley, Scroll Ask): public services get only the newest question, no memory: " + pub.map((x) => x.body.slice(0, 160)).join(" | ")); }
const idx = read("index.html");
// 10.10.12: + lexBlock (Bibley's own Strong's data for the verses the question names; nothing personal); budgetMs 13 s when Bibley Cloud is the backup
ok(/const publicUser = `Currently reading \\u2014 \$\{book\[1\]\} \$\{p\.chapter\}\$\{lexBlock\}\\nQuestion: \$\{question\}\$\{CHAT_REMINDER\}`/.test(idx) && /generateWithAI\(system, user, 500, \{ publicUser, budgetMs: o\.budgetMs \|\| 20000, fast: true, noLocal: true \}\)/.test(idx) && !/lexiconContext[\s\S]{0,1200}(chatSummary|BibleyMemory|recentHistory)/.test(idx.slice(idx.indexOf("async function lexiconContext"), idx.indexOf("async function answerWithScripture"))), "Bibley API chat: public backups get only the question + chapter (+ Bibley's own lexicon data)");
ok(/generateWithAI\(system, user, 350, \{ private:true \}\)/.test(idx), "chat summaries are private");
ok(/if\(opts && opts\.private\) throw new Error\("ai-unavailable"\)/.test(idx), "old inline fallback (all public) refuses private requests");
ok(/private: true \}\) \|\| ""\)/.test(read("bibley-memory.js")), "memory updates are private");

// 3. no hard-coded audience assumption
for (const f of files.concat(["cloudflare/worker.js"])) { if (!fs.existsSync(path.join(R, f))) continue; const s = read(f); ok(!/christian teenager|13-year-old/i.test(s), f + " has no 'Christian teenager' / '13-year-old' assumption"); }

// 4. memory default and switch
function loadMem(ls) {
  const m = new Map(Object.entries(ls)); let aiCalls = 0;
  const win = { localStorage: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }, CustomEvent: class { constructor(t) { this.type = t; } }, dispatchEvent() {}, console: { warn() {} }, setTimeout, Promise, JSON, Date, Object, Math,
    BibleyAI: { generate: async () => { aiCalls++; return "Name is Sam"; } } };
  win.window = win; vm.createContext(win); vm.runInContext(read("bibley-memory.js"), win);
  return { M: win.BibleyMemory, calls: () => aiCalls };
}
const LINES = JSON.stringify({ lines: ["Name is ZQSECRETNAME"], updated: 1, seen: {} }), ACC = JSON.stringify({ token: "a".repeat(64), user: { id: "u1", username: "t" }, srv: "cf" });
{ const { M, calls } = loadMem({ bibley_memory_v1: LINES });
  ok(M.enabled() === false && M.block() === "", "signed out, no choice: memory off, nothing in prompts");
  ok(await new Promise((res) => res(calls() === 0)), "signed out: no memory AI call"); }
{ const { M } = loadMem({ bibley_memory_v1: LINES, bibley_account_v1: ACC }); ok(M.enabled() === true && /ZQSECRETNAME/.test(M.block()), "signed in, no choice: memory on"); }
{ const { M } = loadMem({ bibley_memory_v1: LINES, bibley_account_v1: ACC, bibley_memory_prefs_v1: JSON.stringify({ on: false }) }); ok(M.enabled() === false && M.block() === "", "signed in but turned off: off"); }
{ const { M } = loadMem({ bibley_memory_v1: LINES, bibley_memory_prefs_v1: JSON.stringify({ on: true }) }); ok(M.enabled() === true, "signed out but turned on: on");
  M.setEnabled(false); ok(M.enabled() === false && M.block() === "", "setEnabled(false) takes effect"); }
ok(/swRow\("memOn", "Remember things about me"/.test(settings), "Settings has the memory switch");

// 5. scoped token for Supabase
{ const tmp = path.join(os.tmpdir(), "bibley-worker-priv-" + process.pid + ".mjs"); fs.copyFileSync(path.join(R, "cloudflare", "worker.js"), tmp);
  const W = (await import(pathToFileURL(tmp).href)).default; fs.unlinkSync(tmp);
  const sha = (s) => crypto.createHash("sha256").update(s).digest("hex"), TOK = "7".repeat(64);
  const user = { id: "u7", username: "ruth", username_lower: "ruth", display_name: "Ruth", expires_at: Date.now() + 1e9, last_seen_at: Date.now() };
  const stmt = (sql) => ({ bind: (...a) => ({ first: async () => (/FROM sessions s JOIN users/.test(sql) && a[0] === sha(TOK) ? user : null), run: async () => ({}), all: async () => ({ results: [] }) }), first: async () => null, run: async () => ({}) });
  const env = { DB: { prepare: stmt, batch: async () => [] }, SOCIAL_TOKEN_SECRET: "test-secret" };
  const call = async (aud, e) => { const r = await W.fetch(new Request("https://x/api/auth/scoped", { method: "POST", headers: { Authorization: "Bearer " + TOK, "Content-Type": "application/json" }, body: JSON.stringify({ aud }) }), e || env, { waitUntil() {} }); return [r.status, await r.json()]; };
  const [st, j] = await call("social");
  const [pl, sig] = String(j.token || "").split(".");
  const good = crypto.createHmac("sha256", "test-secret").update(pl || "").digest("base64url");
  const claims = pl ? JSON.parse(Buffer.from(pl, "base64url").toString()) : {};
  ok(st === 200 && sig === good, "scoped token verifies with the shared secret");
  ok(claims.sub === "u7" && claims.u === "ruth" && claims.aud === "social" && claims.exp - claims.iat === 15 * 60e3 && !JSON.stringify(claims).includes(TOK), "scoped token says only who you are, 15 minutes, no session token inside");
  ok((await call("everything"))[0] === 400, "unknown audience refused");
  ok((await call("social", { DB: env.DB }))[0] === 501, "not configured -> 501");
  ok(/const SCOPED_SOCIAL = false;/.test(read("bibley-server.js")) && /socialAuth\(a\)/.test(read("bibley-friends.js")) && /socialAuth\(a\)/.test(read("bibley-share.js")), "Friends / share links get their credential from socialAuth (switch documented)"); }

console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
