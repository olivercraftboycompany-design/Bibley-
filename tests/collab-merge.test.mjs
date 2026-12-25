// 10.11.7 bibley-collab.js: the 3-way merge used by live co-editing never loses text and keeps edits in different places,
// mapPos keeps a caret on the same words, and LiveDoc converges two editors through the real Worker (/api/fs/notes/:id/live).
import fs from "fs"; import path from "path"; import os from "os"; import { fileURLToPath, pathToFileURL } from "url"; import { createRequire } from "module";
process.removeAllListeners("warning"); process.on("warning", () => {});
const here = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url);
const C = require(path.join(here, "..", "bibley-collab.js"));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const { merge3, mapPos } = C;
const base = "In the beginning God created the heavens and the earth.\nAnd the earth was without form.\nAnd God said, Let there be light.";
ok(merge3(base, base, base) === base, "no change");
ok(merge3(base, base + "\nours", base) === base + "\nours", "only ours");
ok(merge3(base, base, "theirs\n" + base) === "theirs\n" + base, "only theirs");
const a = base.replace("heavens", "skies"), b = base.replace("light.", "light: and there was light.");
ok(merge3(base, a, b) === base.replace("heavens", "skies").replace("light.", "light: and there was light."), "edits in different places both survive");
const a2 = base.replace("without form", "formless"), b2 = base.replace("without form", "void");
const m2 = merge3(base, a2, b2); ok(m2.includes("formless") && m2.includes("void") && m2.indexOf("void") < m2.indexOf("formless"), "same words changed both ways: both kept, remote first: " + m2);
const a3 = base + "\nA", b3 = base + "\nB"; const m3 = merge3(base, a3, b3); ok(m3.includes("\nA") && m3.includes("B") && m3.startsWith(base), "two appends both kept: " + JSON.stringify(m3.slice(-6)));
ok(merge3(base, base.replace("God said", "God spoke"), base.replace("God said", "God spoke")) === base.replace("God said", "God spoke"), "the same edit once");
ok(merge3(base, "", base) === "", "ours cleared the note, theirs unchanged");
const del = base.replace("\nAnd the earth was without form.", ""), ins = base.replace("created", "made");
ok(merge3(base, del, ins) === base.replace("\nAnd the earth was without form.", "").replace("created", "made"), "delete and edit elsewhere");
// stale local text never overwrites newer remote text
const remoteNew = base + "\nRemote line added later.";
ok(merge3(base, base, remoteNew) === remoteNew, "stale local (unchanged) does not overwrite newer remote");
// caret mapping
const t0 = "hello brave world", t1 = "Oh, hello brave new world";
ok(mapPos(t0, t1, t0.indexOf("brave")) === t1.indexOf("brave"), "caret follows its word");
ok(mapPos(t0, t1, t0.length) === t1.length, "caret at the end stays at the end");
// random fuzz: disjoint edits on lines always both survive
let fz = 0;
for (let r = 0; r < 300; r++) {
  const lines = Array.from({ length: 12 }, (_, i) => "line " + i + " " + Math.random().toString(36).slice(2, 8));
  const B = lines.join("\n"), i = Math.floor(Math.random() * 6), j = 6 + Math.floor(Math.random() * 6);
  const A1 = lines.slice(); A1[i] = A1[i] + " ours" + r; const B1 = lines.slice(); B1[j] = "theirs" + r + " " + B1[j];
  const want = lines.slice(); want[i] = A1[i]; want[j] = B1[j];
  if (merge3(B, A1.join("\n"), B1.join("\n")) === want.join("\n")) fz++;
}
ok(fz === 300, "fuzz: disjoint line edits merge exactly (" + fz + "/300)");

// 2026-12-25 [[note links]] and the new format tags are single merge tokens: edits next to them never split them
{
  const b0 = "See [[sn_a|Romans study]] and <hl:green>grace</hl> today.";
  const m1 = merge3(b0, b0.replace("See", "Please see"), b0.replace("today", "tonight"));
  ok(m1 === "Please see [[sn_a|Romans study]] and <hl:green>grace</hl> tonight.", "edits around a link and a highlight: " + m1);
  const m2 = merge3(b0, b0.replace("[[sn_a|Romans study]]", "[[sn_a|Romans study]] chapter 5"), b0.replace("and <hl:green>", "and also <hl:green>"));
  ok(m2.includes("[[sn_a|Romans study]] chapter 5") && m2.includes("also <hl:green>grace</hl>"), "insert right after a link: " + m2);
  const m3 = merge3(b0, b0.replace("[[sn_a|Romans study]]", "[[sn_b|Prayer list]]"), b0.replace("[[sn_a|Romans study]]", "[[sn_c|Psalms]]"));
  ok((m3.match(/\[\[/g) || []).length === (m3.match(/\[\[[^\[\]\n]+\]\]/g) || []).length && m3.includes("[[sn_c|Psalms]]") && m3.includes("[[sn_b|Prayer list]]"), "both sides relink the same spot: both whole links kept: " + m3);
  let good = 0; const words = ["grace", "faith", "[[sn_x|Hope]]", "<u>love</u>", "==peace==", "~~old~~", "<color:blue>joy</color>", "[link](https://example.org/a)", "<size:large>Big</size>", "<hl:pink>pink</hl>"];
  for (let r = 0; r < 300; r++) {
    const toksB = Array.from({ length: 16 }, () => words[Math.floor(Math.random() * words.length)]);
    const B = toksB.join(" "), A1 = toksB.slice(), B1 = toksB.slice();
    A1.splice(Math.floor(Math.random() * 16), 0, "ours" + r); B1.splice(Math.floor(Math.random() * 16), 0, "theirs" + r, words[r % words.length]);
    const m = merge3(B, A1.join(" "), B1.join(" "));
    const whole = (m.match(/\[\[/g) || []).length === (m.match(/\[\[[^\[\]\n]+\]\]/g) || []).length
      && (m.match(/<u>/g) || []).length === (m.match(/<\/u>/g) || []).length && (m.match(/<hl:pink>/g) || []).length === (m.match(/<\/hl>/g) || []).length
      && (m.match(/\]\(https:\/\/example\.org\/a\)/g) || []).length === (m.match(/\[link\]/g) || []).length;
    if (whole && m.includes("ours" + r) && m.includes("theirs" + r)) good++;
  }
  ok(good === 300, "fuzz: links, link targets and format tags stay whole under concurrent inserts (" + good + "/300)");
}

// LiveDoc against the real Worker on SQLite
const { DatabaseSync } = await import("node:sqlite");
const cf = path.join(here, "..", "cloudflare"), tmp = path.join(os.tmpdir(), "bibley-collab-w-" + process.pid + ".mjs");
fs.copyFileSync(path.join(cf, "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
const db = new DatabaseSync(":memory:"); db.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8"));
const norm = (v) => v.map((x) => x === undefined ? null : typeof x === "boolean" ? (x ? 1 : 0) : x);
const D1 = { prepare(sql) { let a = []; const o = { bind(...v) { a = norm(v); return o; }, async first() { return db.prepare(sql).get(...a) || null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { meta: { changes: db.prepare(sql).run(...a).changes } }; }, _run() { return { meta: { changes: db.prepare(sql).run(...a).changes }, results: [] }; } }; return o; },
  async batch(l) { db.exec("BEGIN"); try { const r = l.map((s) => s._run()); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } } };
const env = { IP_HASH_SALT: "t", DB: D1 }, ctx = { waitUntil() {} };
let ipn = 1;
async function call(tok, method, p, body) {
  const h = { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113." + (ipn++ % 200) }; if (tok) h.Authorization = "Bearer " + tok;
  const r = await W.fetch(new Request("https://x" + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  const j = await r.json(); if (r.status >= 400) { const e = new Error(j.error || "err"); e.status = r.status; e.data = j; throw e; } return j;
}
const tk = {}; for (const u of ["anna", "ben"]) tk[u] = (await call(null, "POST", "/api/fs/account", { username: u, display_name: u })).token;
await call(tk.anna, "POST", "/api/fs/friends/requests", { username: "ben" }); await call(tk.ben, "POST", "/api/fs/friends/requests", { username: "anna" });
const note = await call(tk.anna, "POST", "/api/fs/notes", { title: "Romans 8", body: base, members: ["ben"] });
const apiFor = (t) => ({ liveNote: (id, b) => call(t, "POST", "/api/fs/notes/" + id + "/live", b) });
function editor(t) {
  const ed = { title: note.title, body: base, caret: 0, peers: [] };
  ed.doc = C.live({ id: note.id, api: apiFor(t), every: 30, get: () => ({ title: ed.title, body: ed.body }), set: (v, map) => { ed.caret = map(ed.caret); ed.title = v.title; ed.body = v.body; }, caret: () => [ed.caret, ed.caret], onPeers: (p) => { ed.peers = p; } });
  ed.doc.start({ version: note.version, title: note.title, body: base });
  return ed;
}
const A = editor(tk.anna), Bn = editor(tk.ben);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(150);
A.body = A.body.replace("heavens", "skies"); A.doc.input();
Bn.body = Bn.body + "\nAnd there was light."; Bn.caret = Bn.body.length; Bn.doc.input();
for (let i = 0; i < 60 && !(A.body === Bn.body && A.body.includes("skies") && A.body.includes("there was light")); i++) await wait(60);
ok(A.body === Bn.body && A.body.includes("skies") && A.body.includes("And there was light."), "two live editors converge with both edits: " + JSON.stringify(A.body.slice(-40)));
ok(Bn.caret === Bn.body.length, "the remote edit kept Ben's caret at his spot");
const srv = await call(tk.ben, "GET", "/api/fs/notes/" + note.id);
ok(srv.body === A.body, "the Worker holds the merged text (saved for everyone)");
ok(A.peers.some((p) => p.username === "ben") && Bn.peers.some((p) => p.username === "anna"), "each sees the other as present");
// a stale write is refused with the current note
const r409 = await call(tk.ben, "POST", "/api/fs/notes/" + note.id + "/live", { v: note.version, base: note.version, body: "stale", title: "x" });
ok(r409.conflict === true && r409.saved === false && r409.note && r409.note.body === A.body, "a stale write is refused and the current text comes back");
A.doc.stop(); Bn.doc.stop(); await wait(50);
// a third person can't read it
const tc = (await call(null, "POST", "/api/fs/account", { username: "cara", display_name: "Cara" })).token;
let s404 = 0; try { await call(tc, "POST", "/api/fs/notes/" + note.id + "/live", { v: 0 }); } catch (e) { s404 = e.status; }
ok(s404 === 404, "someone the note isn't shared with gets 404");
console.log((fail ? "FAILED " : "ok ") + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
