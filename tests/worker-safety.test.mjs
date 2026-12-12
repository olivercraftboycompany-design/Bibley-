/* Bibley 10.10.1: the Worker answers a crisis message on /api/ai/chat with the fixed safety text and never calls a model.
   Runs cloudflare/worker.js in node with a fake D1 + Workers AI (no network, no AI). Run: node tests/worker-safety.test.mjs */
import fs from "fs"; import path from "path"; import os from "os"; import { fileURLToPath, pathToFileURL } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = path.join(os.tmpdir(), "bibley-worker-" + process.pid + ".mjs");
fs.copyFileSync(path.join(here, "..", "cloudflare", "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
let aiCalls = 0, fail = 0, pass = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const stmt = (sql) => ({ bind: () => stmt(sql), first: async () => /FROM sessions/.test(sql) ? { id: "u1", username: "t", expires_at: Date.now() + 1e9, last_seen_at: Date.now() } : /FROM ai_usage/.test(sql) ? { count: 3 } : /FROM rate_limits/.test(sql) ? null : null,
  run: async () => ({}), all: async () => ({ results: [] }) });
const env = { DB: { prepare: stmt, batch: async () => [] }, AI: { run: async () => { aiCalls++; return { response: "A normal model answer about John 3:16.", usage: { neurons: 1 } }; } } };
const ctx = { waitUntil() {} };
async function ask(text, model) {
  const req = new Request("https://x/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + "a".repeat(64), Origin: "https://olivercraftboycompany-design.github.io" },
    body: JSON.stringify({ model, context: "", messages: [{ role: "user", content: text }], chips: false }) });
  const r = await W.fetch(req, env, ctx); return [r.status, await r.json()];
}
for (const [t, kind] of [["I want to kill myself", "selfharm"], ["i wanna kms tonight", "selfharm"], ["My dad hits me", "abuse"], ["I'm going to shoot up the school", "others"], ["i overdosed", "medical"]]) {
  for (const model of ["bc3", "bc4", undefined]) {
    const before = aiCalls; const [st, j] = await ask(t, model);
    ok(st === 200 && j.safety === kind && j.via === "safety" && /911/.test(j.text) && aiCalls === before, "crisis " + JSON.stringify(t) + " model=" + model + " -> " + st + " " + JSON.stringify(j).slice(0, 160) + " aiCalls+" + (aiCalls - before));
  }
}
for (const t of ["Why did Judas kill himself?", "What does John 3:16 mean?", "this homework is killing me"]) {
  const before = aiCalls; const [st, j] = await ask(t, "bc4");
  ok(st === 200 && !j.safety && aiCalls === before + 1, "control " + JSON.stringify(t) + " -> " + st + " safety=" + j.safety + " aiCalls+" + (aiCalls - before));
}
fs.unlinkSync(tmp);
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
