// 2026-12-26 premade profile pictures through the real Worker on a real SQLite database (node:sqlite as D1, no network):
// PATCH /api/fs/me accepts only "preset:<id>" from the 24 Bibley pictures (or "" / null / "none" to go back to initials) and refuses
// image data, URLs, unknown ids, other types and over-long strings with 400 without storing anything; leaving avatar out keeps it;
// /me, /bootstrap, friends, requests, search, chats (direct title), messages, community members and the admin dashboard all carry
// `avatar`; a bad value already in D1 is never sent out; the ids match avatars/*.svg and bibley-avatars.js; migrate-avatars.sql
// adds the column to the previous schema and schema.sql still re-runs.
import fs from "fs"; import path from "path"; import os from "os"; import { fileURLToPath, pathToFileURL } from "url"; import { execSync } from "child_process";
process.removeAllListeners("warning"); process.on("warning", () => {});
const { DatabaseSync } = await import("node:sqlite");
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, ".."), cf = path.join(root, "cloudflare");
const tmp = path.join(os.tmpdir(), "bibley-worker-av-" + process.pid + ".mjs");
fs.copyFileSync(path.join(cf, "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const ctx = { waitUntil(p) { Promise.resolve(p).catch(() => {}); } };
function d1(db) {
  const norm = (v) => v.map((x) => x === undefined ? null : typeof x === "boolean" ? (x ? 1 : 0) : x);
  const stmt = (sql) => { let a = []; const o = {
    bind(...v) { a = norm(v); return o; },
    async first() { return db.prepare(sql).get(...a) || null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { const r = db.prepare(sql).run(...a); return { meta: { changes: r.changes } }; },
    _run() { const r = db.prepare(sql).run(...a); return { meta: { changes: r.changes }, results: [] }; } }; return o; };
  return { prepare: stmt, async batch(l) { db.exec("BEGIN"); try { const r = l.map((s) => s._run()); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } } };
}
const db = new DatabaseSync(":memory:"); db.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8"));
const env = { IP_HASH_SALT: "t", DB: d1(db), ADMIN_USERS: "alice" };
let ipN = 1;
async function call(tok, method, p, body) {
  const h = { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100." + (ipN++ % 200) };
  if (tok) h.Authorization = "Bearer " + tok;
  const r = await W.fetch(new Request("https://x" + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  let j = null; try { j = await r.json(); } catch (e) {}
  return [r.status, j];
}
async function acct(u) { const [st, j] = await call(null, "POST", "/api/fs/account", { username: u, display_name: u[0].toUpperCase() + u.slice(1) }); if (st !== 200) throw new Error("account " + u + " " + st + " " + JSON.stringify(j)); return j.token; }
const A = await acct("alice"), B = await acct("bob");
const stored = (u) => db.prepare("SELECT p.avatar FROM fs_profiles p JOIN users u ON u.id=p.user_id WHERE u.username=?").get(u).avatar;

// the three lists agree
const workerIds = [...fs.readFileSync(path.join(cf, "worker.js"), "utf8").match(/const AVATAR_PRESETS = new Set\(\[([^\]]+)\]/)[1].matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);
const appIds = [...fs.readFileSync(path.join(root, "bibley-avatars.js"), "utf8").matchAll(/\["([a-z-]+)", "/g)].map((m) => m[1]);
const files = fs.readdirSync(path.join(root, "avatars")).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4));
ok(workerIds.length === 24, "Worker has 24 picture ids (" + workerIds.length + ")");
ok(JSON.stringify([...workerIds].sort()) === JSON.stringify([...appIds].sort()), "Worker ids match bibley-avatars.js");
ok(JSON.stringify([...workerIds].sort()) === JSON.stringify([...files].sort()), "Worker ids match avatars/*.svg");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
ok(workerIds.every((id) => sw.includes("'./avatars/" + id + ".svg'")), "every picture is in the service worker precache");
for (const f of files) {
  const s = fs.readFileSync(path.join(root, "avatars", f + ".svg"), "utf8");
  ok(s.length < 3000 && /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 96 96"/.test(s) && !/<image|href=|<script|<text|url\(|@import|on\w+=/i.test(s), f + ".svg is small and self-contained");
}

// defaults
let [st, j] = await call(A, "GET", "/api/fs/me"); ok(st === 200 && j.profile.avatar === "" && j.user.avatar === "", "new account: avatar ''");
// accept every preset
for (const id of workerIds) { [st, j] = await call(A, "PATCH", "/api/fs/me", { avatar: "preset:" + id }); if (st !== 200 || j.profile.avatar !== "preset:" + id) { ok(false, "accept preset:" + id + " " + st); break; } }
ok(stored("alice") === "preset:" + workerIds[workerIds.length - 1], "last preset stored in D1");
[st, j] = await call(A, "PATCH", "/api/fs/me", { avatar: "  preset:dove " }); ok(st === 200 && j.profile.avatar === "preset:dove" && j.user.avatar === "preset:dove", "spaces trimmed, preset:dove saved");
[st, j] = await call(A, "PATCH", "/api/fs/me", { status: "Reading Isaiah" }); ok(st === 200 && j.profile.avatar === "preset:dove" && stored("alice") === "preset:dove", "PATCH without avatar keeps it");
[st, j] = await call(A, "PATCH", "/api/fs/me", { name: "Alice A", avatar: "preset:lamb" }); ok(st === 200 && j.profile.avatar === "preset:lamb" && j.profile.name === "Alice A", "avatar + name in one PATCH");
// refuse
db.exec("DELETE FROM rate_limits");
const bad = ["preset:unicorn", "preset:", "dove", "preset:DOVE", "preset:dove;drop", "data:image/png;base64,iVBORw0KGgo=", "https://evil.example/a.png", "javascript:alert(1)", "preset:" + "a".repeat(40),
  "<img src=x onerror=alert(1)>", 12, true, { id: "dove" }, ["preset:dove"]];
for (const v of bad) { [st, j] = await call(A, "PATCH", "/api/fs/me", { avatar: v }); ok(st === 400 && stored("alice") === "preset:lamb", "refuse " + JSON.stringify(v).slice(0, 40) + " (" + st + ")"); }
[st, j] = await call(A, "PATCH", "/api/fs/me", { avatar: "x".repeat(200000) }); ok(st >= 400 && stored("alice") === "preset:lamb", "refuse a huge string (" + st + ")");
ok(stored("alice") === "preset:lamb", "nothing stored by refused PATCHes");
// clearing
db.exec("DELETE FROM rate_limits");
for (const v of ["", null, "none"]) { await call(A, "PATCH", "/api/fs/me", { avatar: "preset:cross" }); [st, j] = await call(A, "PATCH", "/api/fs/me", { avatar: v }); ok(st === 200 && j.profile.avatar === "" && stored("alice") === "", "clear with " + JSON.stringify(v)); }
await call(A, "PATCH", "/api/fs/me", { avatar: "preset:lion" });
await call(B, "PATCH", "/api/fs/me", { avatar: "preset:anchor" });

// limits: picture-only taps have a roomier bucket than other profile edits, and still stop
db.exec("DELETE FROM rate_limits");
{ let n = 0; for (let i = 0; i < 95; i++) { [st, j] = await call(A, "PATCH", "/api/fs/me", { avatar: "preset:" + workerIds[i % 24] }); if (st === 429) break; n++; }
  ok(n >= 60 && n < 95, "picture taps: at least 60 in 10 minutes, then 429 (" + n + ")"); }
db.exec("DELETE FROM rate_limits");
await call(A, "PATCH", "/api/fs/me", { avatar: "preset:lion" });
// everywhere a person comes back
[st, j] = await call(A, "POST", "/api/fs/friends/requests", { username: "bob" }); ok(st === 200 && j.user.avatar === "preset:anchor", "friend request answer carries avatar");
[st, j] = await call(B, "GET", "/api/fs/friends"); const rq = (j.requests || []).find((r) => r.user.username === "alice");
ok(rq && rq.user.avatar === "preset:lion", "friend request carries avatar");
if (rq) await call(B, "POST", "/api/fs/friends/requests/" + rq.id + "/accept", {});
[st, j] = await call(A, "GET", "/api/fs/friends"); const fb = (j.friends || []).find((u) => u.username === "bob");
ok(fb && fb.avatar === "preset:anchor", "friends list carries avatar (" + JSON.stringify(fb) + ")");
[st, j] = await call(A, "GET", "/api/fs/users/search?q=bob"); ok(st === 200 && JSON.stringify(j).includes('"avatar":"preset:anchor"'), "user search carries avatar");
[st, j] = await call(A, "POST", "/api/fs/chats/direct", { username: "bob" }); const chatId = j && (j.id || (j.chat && j.chat.id));
ok(st === 200 && chatId, "open DM");
[st, j] = await call(A, "POST", "/api/fs/chats/" + chatId + "/messages", { text: "Peace be with you" });
ok(st === 200, "send DM (" + st + ")");
[st, j] = await call(B, "GET", "/api/fs/chats"); const ch = (j.chats || j).find ? (j.chats || j).find((c) => c.id === chatId) : null;
ok(ch && ch.avatar === "preset:lion" && ch.username === "alice", "chat list: direct chat carries the other person's avatar");
[st, j] = await call(B, "GET", "/api/fs/chats/" + chatId); ok(st === 200 && JSON.stringify(j).includes('"username":"alice"') && JSON.stringify(j).includes('"avatar":"preset:lion"'), "chat messages: sender carries avatar");
[st, j] = await call(B, "GET", "/api/fs/bootstrap"); ok(st === 200 && j.user.avatar === "preset:anchor" && j.profile.avatar === "preset:anchor", "bootstrap: my avatar");
[st, j] = await call(A, "POST", "/api/fs/communities", { name: "Psalms", about: "x" }); const K = j.id;
await call(B, "POST", "/api/fs/communities/" + K + "/join", {});
[st, j] = await call(A, "GET", "/api/fs/communities/" + K + "/members"); ok(st === 200 && JSON.stringify(j).includes('"avatar":"preset:anchor"'), "community members carry avatar");
// a bad value already in D1 is never sent out
db.prepare("UPDATE fs_profiles SET avatar=? WHERE user_id=(SELECT id FROM users WHERE username='bob')").run("javascript:alert(1)");
[st, j] = await call(A, "GET", "/api/fs/friends"); ok(j.friends.find((u) => u.username === "bob").avatar === "", "bad stored value goes out as ''");
db.prepare("UPDATE fs_profiles SET avatar=? WHERE user_id=(SELECT id FROM users WHERE username='bob')").run("preset:anchor");
// admin dashboard
[st, j] = await call(A, "GET", "/api/admin/users");
if (st === 404) [st, j] = await call(A, "GET", "/api/admin/stats");
const au = j && JSON.stringify(j).includes('"username":"bob"') ? JSON.stringify(j) : "";
ok(au.includes('"avatar":"preset:anchor"'), "admin dashboard lists avatar (" + st + ")");
// signed out cannot set
[st, j] = await call(null, "PATCH", "/api/fs/me", { avatar: "preset:dove" }); ok(st === 401, "signed out PATCH refused");

// migration
let prev = null; try { prev = execSync("git show 54dac1f:cloudflare/schema.sql", { cwd: cf, stdio: ["ignore", "pipe", "ignore"] }).toString(); } catch (e) {}
if (prev) {
  const o = new DatabaseSync(":memory:"); o.exec(prev);
  ok(!o.prepare("PRAGMA table_info(fs_profiles)").all().some((c) => c.name === "avatar"), "previous schema has no avatar column");
  let e = ""; try { o.exec(fs.readFileSync(path.join(cf, "migrate-avatars.sql"), "utf8")); o.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8")); } catch (x) { e = x.message; }
  ok(!e && o.prepare("PRAGMA table_info(fs_profiles)").all().some((c) => c.name === "avatar" && c.dflt_value === "''"), "migrate-avatars.sql adds avatar '' and schema.sql re-runs (" + e + ")");
} else ok(false, "git show 54dac1f:cloudflare/schema.sql");
try { fs.unlinkSync(tmp); } catch (e) {}
console.log((fail ? "FAILED " : "ok ") + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
