// 2026-12-25 notes editor batch through the real Worker on a real SQLite database (node:sqlite as D1, no network).
// The Worker did not change for this batch (notes sync as an opaque per-key JSON value, shared notes as text); these checks pin
// the contract the new client features rely on:
//  - /api/sync stores and returns the notes value byte for byte: [[note links]] by id, highlighter colours, tables with a link in a cell,
//    an encrypted locked note (empty body + AES-GCM ciphertext + link ids only) and the tombstone of a note deleted forever
//  - the server copy of a locked note never holds its words
//  - the app's sync merge (bibley-sync.js mergeRaw) keeps a tombstone over an older cloud copy, keeps the newer re-encrypted lock,
//    and keeps links added on two devices to different notes
//  - live co-editing of a shared note (/api/fs/notes/:id/live + bibley-collab.js LiveDoc) keeps [[links]] and the new format tags
//    intact while two people edit right next to them
import fs from "fs"; import path from "path"; import os from "os"; import vm from "vm"; import { webcrypto } from "crypto"; import { fileURLToPath, pathToFileURL } from "url"; import { createRequire } from "module";
process.removeAllListeners("warning"); process.on("warning", () => {});
const { DatabaseSync } = await import("node:sqlite");
const here = path.dirname(fileURLToPath(import.meta.url)), cf = path.join(here, "..", "cloudflare"), require = createRequire(import.meta.url);
const tmp = path.join(os.tmpdir(), "bibley-worker-notes-" + process.pid + ".mjs");
fs.copyFileSync(path.join(cf, "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
const C = require(path.join(here, "..", "bibley-collab.js"));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };

const db = new DatabaseSync(":memory:"); db.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8"));
const norm = (v) => v.map((x) => x === undefined ? null : typeof x === "boolean" ? (x ? 1 : 0) : x);
const D1 = { prepare(sql) { let a = []; const o = { bind(...v) { a = norm(v); return o; }, async first() { return db.prepare(sql).get(...a) || null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { meta: { changes: db.prepare(sql).run(...a).changes } }; }, _run() { return { meta: { changes: db.prepare(sql).run(...a).changes }, results: [] }; } }; return o; },
  async batch(l) { db.exec("BEGIN"); try { const r = l.map((s) => s._run()); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } } };
const env = { IP_HASH_SALT: "t", DB: D1 }, ctx = { waitUntil(p) { Promise.resolve(p).catch(() => {}); } };
let ipn = 1;
async function call(tok, method, p, body) {
  const h = { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100." + (ipn++ % 200) }; if (tok) h.Authorization = "Bearer " + tok;
  const r = await W.fetch(new Request("https://x" + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  const j = await r.json(); if (r.status >= 400) { const e = new Error(j.error || "err"); e.status = r.status; throw e; } return j;
}
const tk = {}; for (const u of ["anna", "ben"]) tk[u] = (await call(null, "POST", "/api/fs/account", { username: u, display_name: u })).token;

// ---- an encrypted note made the way the app makes it (PBKDF2-SHA256 -> AES-GCM, note id as associated data)
const subtle = webcrypto.subtle, te = new TextEncoder(), b64 = (u) => Buffer.from(u).toString("base64"), unb = (s) => new Uint8Array(Buffer.from(s, "base64"));
async function keyFor(pin, salt, iter) { const base = await subtle.importKey("raw", te.encode(pin), "PBKDF2", false, ["deriveKey"]); return subtle.deriveKey({ name: "PBKDF2", salt: unb(salt), iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
async function seal(id, pin, body, links) {
  const salt = b64(webcrypto.getRandomValues(new Uint8Array(16))), iv = webcrypto.getRandomValues(new Uint8Array(12)), iter = 310000, key = await keyFor(pin, salt, iter);
  const ct = await subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(id) }, key, te.encode(JSON.stringify({ body })));
  return { v: 2, kdf: "PBKDF2-SHA256", iter, salt, iv: b64(iv), ct: b64(new Uint8Array(ct)), links };
}
async function unseal(id, pin, L) { const key = await keyFor(pin, L.salt, L.iter); return JSON.parse(new TextDecoder().decode(await subtle.decrypt({ name: "AES-GCM", iv: unb(L.iv), additionalData: te.encode(id) }, key, unb(L.ct)))).body; }

const T0 = 1766700000000, SECRET = "My private prayer about my brother";
const notesA = [
  { id: "sn_a", nb: "nb1", title: "Romans study", body: "## Grace\n\nSee [[sn_b|Prayer list]] and ==yellow== <hl:green>green</hl> <u>u</u> ~~s~~ <color:blue>c</color> <size:large>L</size>\n\n| Note | Ref |\n| --- | --- |\n| [[sn_b|Prayer list]] | Rom 5:8 |", tags: [], tpl: "blank", created: T0, updated: T0 + 10 },
  { id: "sn_b", nb: "nb1", title: "Prayer list", body: "", tags: [], tpl: "blank", created: T0, updated: T0 + 20, lock: await seal("sn_b", "river-1234", SECRET + " [[sn_a|Romans study]]", ["sn_a"]) },
  { id: "sn_c", purged: true, updated: T0 + 30 },
  { id: "sn_d", nb: "nb1", title: "Old", body: "x", tags: [], tpl: "blank", created: T0, updated: T0 + 5, trash: true, trashedAt: T0 + 5 },
];
const raw = JSON.stringify(notesA);
let r = await call(tk.anna, "POST", "/api/sync", { items: { bibley_nb_v1_notes: { value: raw, updated_at: T0 + 40 } } });
ok(r.ok && r.accepted.includes("bibley_nb_v1_notes"), "push notes value");
const pulled = await call(tk.anna, "GET", "/api/sync");
ok(pulled.items.bibley_nb_v1_notes && pulled.items.bibley_nb_v1_notes.value === raw, "pull returns the notes value byte for byte (links, formatting, table, lock, tombstone)");
const stored = db.prepare("SELECT value_json FROM user_sync_state WHERE key='bibley_nb_v1_notes'").get().value_json;
ok(!stored.includes("private prayer") && !stored.includes("brother"), "the server copy of a locked note holds no words");
const back = JSON.parse(pulled.items.bibley_nb_v1_notes.value);
ok(back[1].body === "" && back[1].lock.v === 2 && back[1].lock.links[0] === "sn_a", "locked note comes back as empty body + ciphertext + link ids");
ok((await unseal("sn_b", "river-1234", back[1].lock)).startsWith(SECRET), "the ciphertext from the server decrypts with the passcode on the device");
let wrong = false; try { await unseal("sn_b", "wrong-0000", back[1].lock); } catch { wrong = true; }
ok(wrong, "a wrong passcode can't decrypt");
let swapped = false; try { await unseal("sn_x", "river-1234", back[1].lock); } catch { swapped = true; }
ok(swapped, "ciphertext is bound to its note id (copying it onto another note fails)");
const other = await call(tk.ben, "GET", "/api/sync");
ok(!other.items.bibley_nb_v1_notes, "another account doesn't see the notes");

// ---- the app's merge (bibley-sync.js) on these values
function loadSync() {
  const store = new Map();
  class Storage { getItem(k) { return store.has(k) ? store.get(k) : null; } setItem(k, v) { store.set(k, String(v)); } removeItem(k) { store.delete(k); } key(i) { return [...store.keys()][i] ?? null; } get length() { return store.size; } }
  const win = { BibleyAPI: { OLD_BASE: "https://x" }, localStorage: new Storage(), addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, setInterval() { return 0; }, clearInterval() {}, console, navigator: { onLine: true }, location: { origin: "http://localhost", href: "http://localhost/" }, document: { addEventListener() {}, visibilityState: "visible" }, fetch: async () => { throw new Error("offline"); } };
  win.window = win; win.Storage = Storage; win.self = win;
  vm.runInNewContext(fs.readFileSync(path.join(here, "..", "bibley-sync.js"), "utf8"), win);
  return win.BibleySync._test;
}
let S = null; try { S = loadSync(); } catch (e) { console.log("note: bibley-sync.js would not load in node: " + e.message); }
ok(!!S, "bibley-sync.js merge helpers load");
if (S) {
  const K = "bibley_nb_v1_notes";
  // device 2 still has sn_c (older) and an older lock for sn_b; device 1 links sn_a -> sn_e, device 2 links sn_d's sibling
  const relock = await seal("sn_b", "river-1234", SECRET + " edited", ["sn_a"]);
  const local = JSON.stringify([Object.assign({}, notesA[0], { body: notesA[0].body + "\n[[sn_e|New]]", updated: T0 + 100 }), Object.assign({}, notesA[1], { lock: relock, updated: T0 + 90 }), notesA[2], { id: "sn_e", nb: "nb1", title: "New", body: "", tags: [], tpl: "blank", created: T0 + 99, updated: T0 + 99 }]);
  const cloud = JSON.stringify([notesA[0], notesA[1], { id: "sn_c", nb: "nb1", title: "Back from the dead?", body: "old", tags: [], tpl: "blank", created: T0, updated: T0 + 1 }, Object.assign({}, notesA[3]), { id: "sn_f", nb: "nb1", title: "From phone", body: "see [[sn_a|Romans study]]", tags: [], tpl: "blank", created: T0 + 80, updated: T0 + 80 }]);
  const m = JSON.parse(S.mergeRaw(K, local, cloud, T0 + 100, T0 + 80));
  const by = (id) => m.find((x) => x.id === id);
  ok(by("sn_c") && by("sn_c").purged && !by("sn_c").body, "a note deleted forever stays deleted after a merge with an older cloud copy");
  ok(by("sn_b").lock.ct === relock.ct && by("sn_b").body === "", "the newer re-encrypted lock wins and the body stays empty");
  ok(by("sn_a").body.includes("[[sn_e|New]]") && by("sn_f") && by("sn_f").body.includes("[[sn_a|Romans study]]"), "links made on two devices both survive the merge");
  ok(by("sn_d") && by("sn_d").trash && by("sn_d").trashedAt === T0 + 5, "trash date syncs (for the 30-day purge)");
}

// ---- live co-editing keeps links and format tags whole
await call(tk.anna, "POST", "/api/fs/friends/requests", { username: "ben" }); await call(tk.ben, "POST", "/api/fs/friends/requests", { username: "anna" });
const base = "Read [[sn_a|Romans study]] first today.\n<hl:green>Grace</hl> and <u>mercy</u> with ==peace==.\n| A | B |\n| --- | --- |\n| [[sn_b|Prayer list]] | x |";
const note = await call(tk.anna, "POST", "/api/fs/notes", { title: "Shared study", body: base, members: ["ben"] });
const got = await call(tk.ben, "GET", "/api/fs/notes/" + note.id);
ok(got.body === base, "a shared note keeps [[links]], highlighter colours and tables as written");
const apiFor = (t) => ({ liveNote: (id, b) => call(t, "POST", "/api/fs/notes/" + id + "/live", b) });
function editor(t) {
  const ed = { title: note.title, body: base, caret: 0 };
  ed.doc = C.live({ id: note.id, api: apiFor(t), every: 30, get: () => ({ title: ed.title, body: ed.body }), set: (v, map) => { ed.caret = map(ed.caret); ed.title = v.title; ed.body = v.body; }, caret: () => [ed.caret, ed.caret], onPeers() {} });
  ed.doc.start({ version: note.version, title: note.title, body: base });
  return ed;
}
const A = editor(tk.anna), B = editor(tk.ben), wait = (ms) => new Promise((res) => setTimeout(res, ms));
await wait(120);
A.body = A.body.replace("Read [[sn_a|Romans study]]", "Please read [[sn_a|Romans study]]").replace("<u>mercy</u>", "<u>tender mercy</u>"); A.doc.input();
B.body = B.body.replace("[[sn_a|Romans study]] first", "[[sn_a|Romans study]] chapter five first").replace("==peace==", "==perfect peace== <hl:pink>joy</hl>") + "\nSee also [[sn_c|Psalms]]."; B.doc.input();
for (let i = 0; i < 80 && !(A.body === B.body && A.body.includes("Please") && A.body.includes("chapter five")); i++) await wait(60);
ok(A.body === B.body, "two live editors converge");
const fin = A.body;
ok(fin.includes("Please read [[sn_a|Romans study]] chapter five first"), "edits on both sides of a link keep the link whole: " + JSON.stringify(fin.split("\n")[0]));
ok(fin.includes("<u>tender mercy</u>") && fin.includes("==perfect peace== <hl:pink>joy</hl>") && fin.includes("<hl:green>Grace</hl>"), "format tags survive the merge: " + JSON.stringify(fin.split("\n")[1]));
ok(fin.includes("| [[sn_b|Prayer list]] | x |") && fin.includes("[[sn_c|Psalms]]"), "table link and a new link both survive");
ok((fin.match(/\[\[/g) || []).length === (fin.match(/\[\[[^\[\]\n]+\]\]/g) || []).length, "no half links after the merge");
const srv = await call(tk.ben, "GET", "/api/fs/notes/" + note.id);
ok(srv.body === fin, "the Worker holds the merged text");
A.doc.stop(); B.doc.stop(); await wait(40);
console.log((fail ? "FAILED " : "ok ") + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
