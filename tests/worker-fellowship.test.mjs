// 10.11 Fellowship servers through the real Worker on a real SQLite database (node:sqlite as a D1 stand-in, no network):
// public / invite-only servers, invite codes (reuse, max uses, revoke), join by code, the public directory, owner-only PATCH,
// /api/fs/bootstrap (one round trip for profile + chats + friends + servers + notes), poll kstamp, invite-only channel reads,
// and migrate-fellowship-servers.sql on the 10.10 schema (old communities stay public).
import fs from "fs"; import path from "path"; import os from "os"; import { fileURLToPath, pathToFileURL } from "url"; import { execSync } from "child_process";
process.removeAllListeners("warning"); process.on("warning", () => {});
const { DatabaseSync } = await import("node:sqlite");
const here = path.dirname(fileURLToPath(import.meta.url)), cf = path.join(here, "..", "cloudflare");
const tmp = path.join(os.tmpdir(), "bibley-worker-fs-" + process.pid + ".mjs");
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
function freshDB(schemaText) {
  const db = new DatabaseSync(":memory:");
  db.exec(schemaText);
  return db;
}
const db = freshDB(fs.readFileSync(path.join(cf, "schema.sql"), "utf8"));
const env = { IP_HASH_SALT: "t", DB: d1(db) };
let ipN = 1;
async function call(tok, method, p, body) {
  const h = { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100." + (ipN++ % 200) };
  if (tok) h.Authorization = "Bearer " + tok;
  const r = await W.fetch(new Request("https://x" + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  let j = null; try { j = await r.json(); } catch (e) {}
  return [r.status, j];
}
async function acct(u) { const [st, j] = await call(null, "POST", "/api/fs/account", { username: u, display_name: u[0].toUpperCase() + u.slice(1) }); if (st !== 200) throw new Error("account " + u + " " + st + " " + JSON.stringify(j)); return j.token; }
const A = await acct("alice"), B = await acct("bob"), C = await acct("carol"), D = await acct("dave");

// create servers
let [st, j] = await call(A, "POST", "/api/fs/communities", { name: "Open Romans", about: "Everyone welcome" }); ok(st === 200 && j.id, "create public server (no visibility = public, old contract)"); const P = j.id;
[st, j] = await call(A, "POST", "/api/fs/communities", { name: "Family Prayer", about: "Just us", visibility: "invite" }); ok(st === 200 && j.id, "create invite-only server"); const Q = j.id;
[st, j] = await call(A, "GET", "/api/fs/communities/" + Q); ok(st === 200 && j.visibility === "invite" && j.isOwner && j.channels.length === 1, "owner reads invite-only server with #general");

// directory
[st, j] = await call(B, "GET", "/api/fs/communities"); ok(st === 200 && j.communities.some((k) => k.id === P && !k.joined) && !j.communities.some((k) => k.id === Q), "GET /communities: Discover lists public, hides invite-only");
[st, j] = await call(B, "GET", "/api/fs/communities/public"); ok(st === 200 && j.communities.length === 1 && j.communities[0].id === P && j.communities[0].visibility === "public", "public directory lists only public servers");
[st, j] = await call(B, "GET", "/api/fs/communities/public?q=romans"); ok(st === 200 && j.communities.length === 1, "directory search by name");
[st, j] = await call(B, "GET", "/api/fs/communities/public?q=welcome"); ok(st === 200 && j.communities.length === 1, "directory search by about");
[st, j] = await call(B, "GET", "/api/fs/communities/public?q=zzz"); ok(st === 200 && j.communities.length === 0, "directory search miss");
[st, j] = await call(A, "GET", "/api/fs/communities/public"); ok(j.communities[0].joined === true, "directory marks servers you joined");

// invite-only walls
[st, j] = await call(B, "GET", "/api/fs/communities/" + Q); ok(st === 403 && j.code === "invite_only", "non-member cannot read invite-only server");
const chQ = db.prepare("SELECT id FROM fs_channels WHERE community_id=?").get(Q).id;
[st, j] = await call(B, "GET", "/api/fs/communities/" + Q + "/channels/" + chQ); ok(st === 403, "non-member cannot read invite-only channel");
[st, j] = await call(B, "POST", "/api/fs/communities/" + Q + "/join", {}); ok(st === 403 && j.code === "invite_only", "join invite-only without a code refused");
[st, j] = await call(B, "POST", "/api/fs/communities/" + Q + "/invites", {}); ok(st === 403, "non-member cannot make an invite");
[st, j] = await call(B, "POST", "/api/fs/communities/" + P + "/join", {}); ok(st === 200, "join public server without a code (old contract)");

// invites
[st, j] = await call(A, "POST", "/api/fs/communities/" + Q + "/invites", {}); ok(st === 200 && /^[a-z0-9]{8}$/.test(j.code) && j.maxUses === 0 && j.expires === 0, "owner makes a never-expiring invite"); const code = j.code;
[st, j] = await call(A, "POST", "/api/fs/communities/" + Q + "/invites", {}); ok(j.code === code, "asking again reuses the open invite");
[st, j] = await call(A, "POST", "/api/fs/communities/" + Q + "/invites", { fresh: true }); ok(j.code && j.code !== code, "fresh: true makes a new code");
[st, j] = await call(B, "GET", "/api/fs/invites/" + code); ok(st === 200 && j.community.id === Q && j.community.name === "Family Prayer" && j.community.joined === false, "invite preview for a non-member");
[st, j] = await call(B, "GET", "/api/fs/invites/" + encodeURIComponent("https://example.org/Bibley-/?invite=" + code.toUpperCase())); ok(st === 200 && j.community.id === Q, "invite preview accepts a pasted link and any case");
[st, j] = await call(B, "POST", "/api/fs/invites/" + code + "/join"); ok(st === 200 && j.id === Q && j.joined && !j.already, "join by invite code");
[st, j] = await call(B, "POST", "/api/fs/invites/" + code + "/join"); ok(st === 200 && j.already, "joining twice is harmless");
[st, j] = await call(B, "GET", "/api/fs/communities/" + Q); ok(st === 200 && j.joined && j.members === 2, "member reads the server; member count 2");
[st, j] = await call(C, "POST", "/api/fs/communities/" + Q + "/join", { code }); ok(st === 200, "join route with { code } (invite-only)");
ok(db.prepare("SELECT uses FROM fs_invites WHERE code=?").get(code).uses === 2, "invite counts its uses");
[st, j] = await call(B, "POST", "/api/fs/communities/" + Q + "/invites", { maxUses: 1, expiresHours: 24 }); ok(st === 200 && j.maxUses === 1 && j.expires > Date.now(), "member makes a one-use 24 h invite"); const one = j.code;
[st, j] = await call(D, "POST", "/api/fs/invites/" + one + "/join"); ok(st === 200, "one-use invite works once");
[st, j] = await call(D, "POST", "/api/fs/communities/" + Q + "/leave"); ok(st === 200, "leave");
[st, j] = await call(D, "POST", "/api/fs/invites/" + one + "/join"); ok(st === 404 && j.code === "invite_gone", "used-up invite refused");
db.prepare("UPDATE fs_invites SET expires_at=? WHERE code=?").run(Date.now() - 1, one);
[st, j] = await call(D, "GET", "/api/fs/invites/" + one); ok(st === 404, "expired invite refused");
[st, j] = await call(A, "GET", "/api/fs/communities/" + Q + "/invites"); ok(st === 200 && j.invites.length === 3 && j.invites.every((i) => i.by && i.by.username), "owner lists every invite");
[st, j] = await call(B, "GET", "/api/fs/communities/" + Q + "/invites"); ok(st === 200 && j.invites.length === 1, "member lists only their own invites");
[st, j] = await call(C, "DELETE", "/api/fs/invites/" + code); ok(st === 403, "a member cannot revoke someone else's invite");
[st, j] = await call(A, "DELETE", "/api/fs/invites/" + code); ok(st === 200, "owner revokes an invite");
[st, j] = await call(D, "GET", "/api/fs/invites/" + code); ok(st === 404, "revoked invite is gone");
[st, j] = await call(D, "GET", "/api/fs/invites/nope!"); ok(st === 404, "malformed code -> 404");

// settings
[st, j] = await call(B, "PATCH", "/api/fs/communities/" + Q, { visibility: "public" }); ok(st === 403, "only the owner changes visibility");
[st, j] = await call(A, "PATCH", "/api/fs/communities/" + Q, { visibility: "public", about: "Now open" }); ok(st === 200 && j.visibility === "public" && j.about === "Now open" && j.name === "Family Prayer", "owner makes the server public (name kept)");
[st, j] = await call(D, "GET", "/api/fs/communities/public"); ok(j.communities.some((k) => k.id === Q), "now in the directory");
[st, j] = await call(A, "PATCH", "/api/fs/communities/" + Q, { visibility: "invite" }); ok(j.visibility === "invite", "and back to invite-only");

// posting, poll, bootstrap
[st, j] = await call(A, "POST", "/api/fs/communities/" + Q + "/channels/" + chQ + "/messages", { text: "Pray for Grandma" }); ok(st === 200 && j.message.n, "owner posts");
[st, j] = await call(B, "GET", "/api/fs/poll?s=&channel=" + chQ + "&m=0"); ok(st === 200 && j.kstamp > 0 && j.messages && j.messages.length === 1, "poll: kstamp + member gets channel messages");
[st, j] = await call(D, "GET", "/api/fs/poll?s=&channel=" + chQ + "&m=0"); ok(st === 200 && !j.messages && j.kstamp === 0, "poll: non-member gets nothing from an invite-only channel");
ok(typeof j.unread === "number" && typeof j.requests === "number" && typeof j.s === "number" && j.call === null, "poll keeps its old fields");
await call(A, "POST", "/api/fs/friends/requests", { username: "bob" }); await call(B, "POST", "/api/fs/friends/requests", { username: "alice" });
[st, j] = await call(B, "POST", "/api/fs/chats/direct", { username: "alice" }); const dm = j.id;
await call(A, "POST", "/api/fs/chats/" + dm + "/messages", { text: "Hi Bob" });
[st, j] = await call(B, "GET", "/api/fs/bootstrap");
ok(st === 200 && j.user.username === "bob" && j.profile.username === "bob", "bootstrap: user + profile");
ok(j.chats.length === 1 && j.chats[0].unread === 1 && j.chats[0].last.text === "Hi Bob", "bootstrap: chats with unread and last message");
ok(j.friends.friends.length === 1 && j.friends.friends[0].username === "alice" && Array.isArray(j.friends.requests), "bootstrap: friends");
ok(j.communities.length === 2 && j.communities.every((k) => k.joined) && j.communities.some((k) => k.visibility === "invite"), "bootstrap: my servers in join order");
ok(Array.isArray(j.notes), "bootstrap: notes");
[st, j] = await call(B, "GET", "/api/fs/chats"); ok(st === 200 && j.chats.length === 1, "GET /chats still works");
[st, j] = await call(A, "DELETE", "/api/fs/communities/" + Q); ok(st === 200 && !db.prepare("SELECT 1 FROM fs_invites WHERE community_id=?").get(Q), "deleting a server deletes its invites");

// migration on the 10.10 schema
{
  let old = null; try { old = execSync("git show 247aab9:cloudflare/schema.sql", { cwd: cf, stdio: ["ignore", "pipe", "ignore"] }).toString(); } catch (e) {}
  if (!old) console.log("skip migration check (no git history)");
  else {
    const o = freshDB(old);
    ok(!o.prepare("PRAGMA table_info(fs_communities)").all().some((c) => c.name === "visibility"), "old schema has no visibility");
    o.prepare("INSERT INTO fs_communities (id,name,about,owner_id,member_count,created_at) VALUES ('k1','Old','',  'u',1,1)").run();
    o.exec(fs.readFileSync(path.join(cf, "migrate-fellowship-servers.sql"), "utf8"));
    ok(o.prepare("SELECT visibility FROM fs_communities WHERE id='k1'").get().visibility === "public", "migration: existing servers stay public");
    ok(o.prepare("SELECT name FROM sqlite_master WHERE name='fs_invites'").get(), "migration: fs_invites created");
    let again = ""; try { o.exec(fs.readFileSync(path.join(cf, "migrate-fellowship-servers.sql"), "utf8")); } catch (e) { again = String(e.message); }
    ok(/duplicate column/.test(again), "migration: a second run only says the column exists");
    o.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8")); ok(true, "schema.sql re-runs cleanly on a migrated database");
    const o2 = freshDB(old); let e2 = ""; try { o2.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8")); } catch (e) { e2 = e.message; } ok(!e2, "schema.sql re-runs cleanly on a 10.10 database too (" + e2 + ")");
  }
}
// 10.11.7 sharing a note posts a message with the note; /share adds people or a whole chat; /live reads and writes with presence
{
  await call(A, "POST", "/api/fs/friends/requests", { username: "dave" }); await call(D, "POST", "/api/fs/friends/requests", { username: "alice" });
  await call(A, "POST", "/api/fs/friends/requests", { username: "carol" }); await call(C, "POST", "/api/fs/friends/requests", { username: "alice" });
  let [s1, n1] = await call(A, "POST", "/api/fs/notes", { title: "Psalm 1 page", body: "Blessed is the man", members: ["dave"] });
  ok(s1 === 200 && n1.id, "share a note with a friend");
  const dm = db.prepare("SELECT c.id FROM fs_chats c JOIN fs_chat_members a ON a.chat_id=c.id JOIN fs_chat_members b ON b.chat_id=c.id JOIN users ua ON ua.id=a.user_id JOIN users ub ON ub.id=b.user_id WHERE c.kind='direct' AND ua.username='alice' AND ub.username='dave'").get();
  let [s2, ch] = await call(D, "GET", "/api/fs/chats/" + dm.id);
  const msg = ch.messages[ch.messages.length - 1];
  ok(s2 === 200 && msg.att && msg.att.kind === "note" && msg.att.id === n1.id && msg.att.title === "Psalm 1 page" && /Alice shared a note: Psalm 1 page/.test(msg.text) && msg.sender.username === "alice", "the friend gets a message: shared a note, with the note attached");
  [s2, ch] = await call(D, "GET", "/api/fs/chats"); ok(ch.chats.find((c) => c.id === dm.id).unread >= 1, "it shows as unread for them");
  // 2026-12-25 group chats retired: creating one is refused; an old one stays in D1 but is unreachable
  let [s3, g] = await call(A, "POST", "/api/fs/chats/group", { name: "Study", members: ["dave", "carol"] });
  ok(s3 === 410 && g.code === "groups_retired" && /no longer/.test(g.error), "creating a group chat is refused (410 groups_retired)");
  const gid = "legacy-group-1", gt = Date.now();
  const uid = (u) => db.prepare("SELECT id FROM users WHERE username=?").get(u).id;
  db.prepare("INSERT INTO fs_chats (id,kind,name,topic,owner_id,created_at,last_msg_at) VALUES (?,'group','Old Study','',?,?,?)").run(gid, uid("alice"), gt, gt + 5000);
  for (const u of ["alice", "dave", "carol"]) db.prepare("INSERT INTO fs_chat_members (chat_id,user_id,joined_at) VALUES (?,?,?)").run(gid, uid(u), gt);
  db.prepare("INSERT INTO fs_messages (id,chat_id,sender_id,body,created_at) VALUES ('lg-m1',?,?,'old group hello',?)").run(gid, uid("dave"), gt);
  [s3, ch] = await call(C, "GET", "/api/fs/chats"); ok(s3 === 200 && !ch.chats.some((c) => c.id === gid) && ch.chats.every((c) => c.kind === "direct"), "an old group chat is not listed");
  [s3, ch] = await call(C, "GET", "/api/fs/chats/" + gid); ok(s3 === 404, "an old group chat can't be opened");
  [s3, ch] = await call(C, "POST", "/api/fs/chats/" + gid + "/messages", { text: "hi" }); ok(s3 === 404, "nor posted to");
  [s3, ch] = await call(C, "POST", "/api/fs/chats/" + gid + "/members", { username: "bob" }); ok(s3 === 404, "nor added to");
  [s3, ch] = await call(C, "GET", "/api/fs/poll?s=&chat=" + gid + "&m=0"); ok(s3 === 200 && !ch.messages && ch.unread === 0, "poll gives no group messages and no group unread");
  [s3, j] = await call(A, "POST", "/api/fs/notes/" + n1.id + "/share", { chatId: gid }); ok(s3 === 404, "a note can't be shared into an old group chat");
  [s3, j] = await call(A, "POST", "/api/fs/calls", { type: "group", id: gid }); ok(s3 === 404, "no call from an old group chat");
  [s3, j] = await call(A, "GET", "/api/fs/share-targets"); ok(s3 === 200 && Array.isArray(j.groups) && j.groups.length === 0 && j.friends.length >= 2, "share targets list friends, no group chats");
  ok(db.prepare("SELECT COUNT(*) AS n FROM fs_messages WHERE chat_id=?").get(gid).n === 1 && db.prepare("SELECT 1 FROM fs_chats WHERE id=?").get(gid), "old group chat data is kept in D1");
  [s3, j] = await call(A, "POST", "/api/fs/notes/" + n1.id + "/share", { usernames: ["carol"] });
  ok(s3 === 200 && j.added === 1 && j.collaborators.length === 3, "sharing a note with another friend (DM) still works");
  const dmc = db.prepare("SELECT c.id FROM fs_chats c JOIN fs_chat_members a ON a.chat_id=c.id JOIN fs_chat_members b ON b.chat_id=c.id WHERE c.kind='direct' AND a.user_id=? AND b.user_id=?").get(uid("alice"), uid("carol"));
  [s3, ch] = await call(C, "GET", "/api/fs/chats/" + dmc.id); ok(s3 === 200 && ch.messages.some((m) => m.att && m.att.id === n1.id), "the friend's DM gets the note message");
  [s3, j] = await call(A, "POST", "/api/fs/notes/" + n1.id + "/share", { usernames: ["dave"] }); ok(s3 === 200 && j.added === 0, "sharing again with someone already on it adds nobody");
  [s3, j] = await call(B, "POST", "/api/fs/notes/" + n1.id + "/share", { usernames: ["alice"] }); ok(s3 === 404, "someone not on the note can't share it");
  [s3, j] = await call(A, "POST", "/api/fs/notes", { title: "To DM", chatId: dm.id }); ok(s3 === 200 && j.collaborators.length === 2, "a note made for a direct chat includes both people");
  [s3, j] = await call(A, "POST", "/api/fs/calls", { type: "group", id: dm.id }); ok(s3 === 200 && j.kind === "direct" && j.ringing.some((u) => u.username === "dave"), "calling from a direct chat still rings the friend");
  await call(A, "POST", "/api/fs/calls/" + j.id + "/leave");
  // live
  let [s4, l1] = await call(A, "POST", "/api/fs/notes/" + n1.id + "/live", { v: n1.version, caret: [3, 3] }); ok(s4 === 200 && l1.version === n1.version && !l1.note && Array.isArray(l1.peers), "live read with the current version returns no body");
  [s4, l1] = await call(D, "POST", "/api/fs/notes/" + n1.id + "/live", { v: 0, caret: [5, 5], typing: true }); ok(l1.note && l1.note.body === "Blessed is the man" && l1.peers.some((p) => p.username === "alice" && p.caret[0] === 3), "live read with an old version returns the note and who is here");
  [s4, l1] = await call(D, "POST", "/api/fs/notes/" + n1.id + "/live", { v: n1.version, base: n1.version, body: "Blessed is the man that walketh", title: "Psalm 1 page" }); ok(l1.saved && l1.version === n1.version + 1, "live write on the current version saves");
  [s4, l1] = await call(A, "POST", "/api/fs/notes/" + n1.id + "/live", { v: n1.version, base: n1.version, body: "stale text", title: "Psalm 1 page" }); ok(!l1.saved && l1.conflict && l1.note.body === "Blessed is the man that walketh", "a stale live write is refused with the newer text");
  [s4, l1] = await call(A, "POST", "/api/fs/notes/" + n1.id + "/live", { v: l1.version }); ok(l1.peers.some((p) => p.username === "dave" && p.typing), "the other person shows as typing");
  [s4, l1] = await call(D, "POST", "/api/fs/notes/" + n1.id + "/live", { v: l1.version, leave: true });
  [s4, l1] = await call(A, "POST", "/api/fs/notes/" + n1.id + "/live", { v: l1.version }); ok(!l1.peers.some((p) => p.username === "dave"), "leaving removes them from the page");
  // migration on the 10.11.6 schema
  let prev = null; try { prev = execSync("git show eae7673:cloudflare/schema.sql", { cwd: cf, stdio: ["ignore", "pipe", "ignore"] }).toString(); } catch (e) {}
  if (prev) {
    const o = freshDB(prev); o.prepare("INSERT INTO fs_messages (id,chat_id,sender_id,body,created_at) VALUES ('m1','c1','u','hi',1)").run();
    o.exec(fs.readFileSync(path.join(cf, "migrate-notebook-share.sql"), "utf8"));
    ok(o.prepare("PRAGMA table_info(fs_messages)").all().some((c) => c.name === "att_json") && o.prepare("SELECT body FROM fs_messages WHERE id='m1'").get().body === "hi", "migrate-notebook-share.sql adds att_json and keeps messages");
    ok(o.prepare("SELECT name FROM sqlite_master WHERE name='fs_note_presence'").get(), "migrate-notebook-share.sql creates fs_note_presence");
    let again = ""; try { o.exec(fs.readFileSync(path.join(cf, "migrate-notebook-share.sql"), "utf8")); } catch (e) { again = e.message; } ok(/duplicate column/.test(again), "a second run only says the column exists");
    let e3 = ""; try { o.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8")); } catch (e) { e3 = e.message; } ok(!e3, "schema.sql re-runs cleanly on the migrated database (" + e3 + ")");
  }
}
// 2026-12-25 "Currently on": reading position, privacy switch, who may see it
{
  const E = await acct("erin"), F = await acct("frank"), G = await acct("gina"), H = await acct("hank");
  // erin + frank friends; erin + gina share a server; hank shares the server but erin blocked him; frank and gina are strangers
  await call(E, "POST", "/api/fs/friends/requests", { username: "frank" }); await call(F, "POST", "/api/fs/friends/requests", { username: "erin" });
  let [st2, k] = await call(E, "POST", "/api/fs/communities", { name: "Romans Readers", visibility: "invite" }); const K = k.id;
  [st2, k] = await call(E, "POST", "/api/fs/communities/" + K + "/invites", {});
  await call(G, "POST", "/api/fs/invites/" + k.code + "/join"); await call(H, "POST", "/api/fs/invites/" + k.code + "/join");
  await call(E, "POST", "/api/fs/friends/hank/block");
  [st2, j] = await call(null, "POST", "/api/fs/reading", { version: "kjv", book: "ROM", chapter: 8, verse: 28 }); ok(st2 === 401, "reading: signed out -> 401");
  for (const [bad, why] of [[{ version: "kjv", book: "XYZ", chapter: 1, verse: 1 }, "unknown book"], [{ version: "kjv", book: "ROM", chapter: 17, verse: 1 }, "chapter past the book"],
    [{ version: "kjv", book: "ROM", chapter: 0, verse: 1 }, "chapter 0"], [{ version: "kjv", book: "ROM", chapter: 8, verse: 999 }, "verse out of range"], [{ version: "kjv", book: "ROM", chapter: 8.5, verse: 1 }, "fractional chapter"],
    [{ version: "<script>", book: "ROM", chapter: 8, verse: 1 }, "bad version id"], [{ version: "kjv", book: "ROM", chapter: "8; DROP", verse: 1 }, "non-numeric chapter"]]) {
    [st2, j] = await call(E, "POST", "/api/fs/reading", bad); ok(st2 === 400, "reading: rejects " + why + " (" + st2 + ")");
  }
  [st2, j] = await call(E, "POST", "/api/fs/reading", { version: "KJV", book: "rom", chapter: 8, verse: 28 });
  ok(st2 === 200 && j.shared && j.reading.book === "ROM" && j.reading.b === 44 && j.reading.chapter === 8 && j.reading.verse === 28 && j.reading.version === "kjv" && j.reading.at > 0, "reading: saved (version / book normalised)");
  [st2, j] = await call(F, "GET", "/api/fs/friends"); let fe = j.friends.find((u) => u.username === "erin");
  ok(fe && fe.reading && fe.reading.book === "ROM" && fe.reading.chapter === 8 && fe.reading.verse === 28, "reading: a friend sees it on the friends list");
  [st2, j] = await call(F, "GET", "/api/fs/bootstrap"); ok(j.friends.friends.find((u) => u.username === "erin").reading.verse === 28, "reading: bootstrap friends carry it too");
  [st2, j] = await call(G, "GET", "/api/fs/communities/" + K + "/members");
  ok(st2 === 200 && j.members.length === 3 && j.members.find((u) => u.username === "erin").reading.verse === 28 && j.members.find((u) => u.username === "erin").role === "Owner", "reading: a fellow community member sees it on the member list");
  [st2, j] = await call(H, "GET", "/api/fs/communities/" + K + "/members"); ok(st2 === 200 && !j.members.find((u) => u.username === "erin").reading, "reading: a blocked member does not see it");
  [st2, j] = await call(H, "POST", "/api/fs/reading", { version: "web", book: "GEN", chapter: 1, verse: 1 });
  [st2, j] = await call(E, "GET", "/api/fs/communities/" + K + "/members"); ok(!j.members.find((u) => u.username === "hank").reading, "reading: nor does the blocker see the blocked person's");
  [st2, j] = await call(F, "GET", "/api/fs/communities/" + K + "/members"); ok(st2 === 403, "reading: a non-member can't read an invite-only member list");
  [st2, j] = await call(G, "POST", "/api/fs/reading", { version: "kjv", book: "PSA", chapter: 23, verse: 1 });
  [st2, j] = await call(F, "GET", "/api/fs/users/search?q=gina"); ok(st2 === 200 && !("reading" in (j.users[0] || {})), "reading: strangers never get it (search)");
  [st2, j] = await call(E, "GET", "/api/fs/communities/" + K + "/members"); ok(j.members.find((u) => u.username === "gina").reading.book === "PSA" && j.members.find((u) => u.me && u.username === "erin").reading.verse === 28, "reading: members see each other, and their own");
  db.prepare("UPDATE fs_reading SET at=? WHERE user_id=(SELECT id FROM users WHERE username='gina')").run(Date.now() - 8 * 864e5);
  [st2, j] = await call(E, "GET", "/api/fs/communities/" + K + "/members"); ok(!j.members.find((u) => u.username === "gina").reading, "reading: hidden after 7 days");
  [st2, j] = await call(E, "GET", "/api/fs/me"); ok(j.profile.shareReading === true, "reading: Share what I'm reading is on by default");
  [st2, j] = await call(E, "PATCH", "/api/fs/me", { shareReading: false }); ok(st2 === 200 && j.profile.shareReading === false, "reading: switch off");
  ok(db.prepare("SELECT version, book, at FROM fs_reading WHERE user_id=(SELECT id FROM users WHERE username='erin')").get().book === null, "reading: switching off clears the stored position");
  [st2, j] = await call(F, "GET", "/api/fs/friends"); ok(!j.friends.find((u) => u.username === "erin").reading, "reading: friends no longer see it");
  [st2, j] = await call(E, "POST", "/api/fs/reading", { version: "kjv", book: "JHN", chapter: 3, verse: 16 }); ok(st2 === 200 && j.shared === false, "reading: while off, a report is ignored");
  ok(db.prepare("SELECT book FROM fs_reading WHERE user_id=(SELECT id FROM users WHERE username='erin')").get().book === null, "reading: nothing stored while off");
  [st2, j] = await call(E, "PATCH", "/api/fs/me", { shareReading: true }); ok(j.profile.shareReading === true, "reading: switch back on");
  [st2, j] = await call(E, "POST", "/api/fs/reading", { version: "kjv", book: "JHN", chapter: 3, verse: 16 }); ok(j.shared && j.reading.book === "JHN", "reading: saved again once on");
  [st2, j] = await call(E, "DELETE", "/api/fs/reading"); [st2, j] = await call(F, "GET", "/api/fs/friends"); ok(!j.friends.find((u) => u.username === "erin").reading, "reading: DELETE clears it");
  let limited = false; for (let i = 0; i < 16; i++) { [st2, j] = await call(F, "POST", "/api/fs/reading", { version: "kjv", book: "ROM", chapter: 1, verse: 1 + i }); if (st2 === 429) { limited = true; break; } }
  ok(limited, "reading: rate-limited (12 a minute)");
  let prev = null; try { prev = execSync("git show e41356c:cloudflare/schema.sql", { cwd: cf, stdio: ["ignore", "pipe", "ignore"] }).toString(); } catch (e) {}
  if (prev) {
    const o = freshDB(prev), mig = fs.readFileSync(path.join(cf, "migrate-reading.sql"), "utf8");
    let e4 = ""; try { o.exec(mig); o.exec(mig); o.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8")); } catch (e) { e4 = e.message; }
    ok(!e4 && o.prepare("SELECT name FROM sqlite_master WHERE name='fs_reading'").get(), "migrate-reading.sql creates fs_reading, re-runs, schema.sql re-runs (" + e4 + ")");
  }
}
// Fellowship tools: real Worker routes and SQLite; identities and test content are fixture-only.
{
  const who = await acct("studyowner"), mod = await acct("studymod"), reader = await acct("studyreader"), stranger = await acct("studyvisitor");
  const endpoint = "/api/fs/communities/", msg = id => "/api/fs/messages/"+id;
  const created = (await call(who,"POST","/api/fs/communities",{name:"Fellowship Tools Test"}))[1], k=endpoint+created.id;
  await call(mod,"POST",k+"/join",{}); await call(reader,"POST",k+"/join",{});
  const c=(await call(who,"GET",k))[1].channels[0].id, main=k+"/channels/"+c;
  const post=(u,path,body)=>call(u,"POST",path+"/messages",body), get=(u,path)=>call(u,"GET",path);
  const userId = name => db.prepare("SELECT id FROM users WHERE username_lower=?").get(name).id;
  let [code,data]=await call(mod,"POST",k+"/roles",{name:"Nope",color:"#112233",powers:["ban"]}); ok(code===403,"non-owner cannot create roles");
  [code,data]=await call(who,"POST",k+"/roles",{name:"Youth hosts",color:"#8899aa",powers:["ban","kick","reviewReports","postAnnouncements","pingRoles","deleteMessages","manageChannels","notAPower"]});
  const role=data.id; ok(code===200&&role,"owner creates a colored role");
  [code,data]=await call(who,"POST",k+"/member/studymod",{action:"roles",roleIds:[role]}); ok(code===200,"owner assigns a custom role");
  [code,data]=await get(mod,k); ok(data.powers.includes("ban")&&!data.powers.includes("notAPower"),"only assigned valid permissions apply");
  [code,data]=await call(who,"POST",k+"/channels",{name:"Host Room",private:true,roleIds:[role],usernames:[]}); const priv=data.id, privatePath=k+"/channels/"+priv;
  ok(code===200&&priv,"owner creates a role-limited channel");
  [code,data]=await get(reader,k); ok(!data.channels.some(x=>x.id===priv),"private channel hidden from another member");
  [code,data]=await get(mod,k); ok(data.channels.some(x=>x.id===priv&&x.private),"assigned role sees private channel");
  ok((await get(stranger,privatePath))[0]===404&&(await get(reader,privatePath))[0]===404,"private channel denied to outsider and non-role member");
  const first=(await post(who,main,{text:"Psalm 23 study this week"}))[1].message;
  const second=(await post(mod,main,{text:"I will join",replyId:first.id}))[1].message;
  ok(second.color==="#8899aa"&&second.reply.text===first.text,"reply and role color survive server read");
  [code,data]=await post(mod,privatePath,{text:"Private discussion",replyId:first.id}); ok(code===400,"reply cannot reference a different room");
  const secret=(await post(mod,privatePath,{text:"Private discussion keyword Secret123"}))[1].message;
  [code,data]=await get(reader,k+"/search?q=Secret123"); ok(code===200&&!data.results.length,"search excludes private content");
  [code,data]=await get(mod,k+"/search?q=Secret123"); ok(data.results.length===1&&data.results[0].message.id===secret.id,"authorized server search finds private message");
  [code,data]=await get(reader,"/api/fs/poll?channel="+priv+"&m=0"); ok(data.roomDenied&&!data.messages,"poll cannot bypass a private channel");
  [code,data]=await post(mod,main,{forwardId:secret.id}); ok(code===403,"forward cannot move a private message outside the channel");
  [code,data]=await post(mod,main,{forwardId:first.id}); ok(code===200&&data.message.forwarded===first.text,"forward uses original data, not client-supplied snapshot");
  [code,data]=await call(reader,"PATCH",msg(first.id),{text:"Wrong editor"}); ok(code===403,"another user cannot edit a message");
  [code,data]=await call(who,"PATCH",msg(first.id),{text:"Psalm 23 study next week"}); ok(code===200&&data.message.edited&&data.message.text.endsWith("next week"),"author can edit their message");
  [code,data]=await call(reader,"POST",msg(first.id)+"/reaction",{text:"Amen",add:true}); ok(code===200&&data.message.reactions[0].mine&&data.message.reactions[0].count===1,"custom text reaction added");
  await call(reader,"POST",msg(first.id)+"/reaction",{text:"Amen",add:true});
  [code,data]=await get(who,main); ok(data.messages.find(x=>x.id===first.id).reactions[0].mine===false,"reactions are idempotent and viewer-specific");
  await call(reader,"POST",msg(first.id)+"/reaction",{text:"Amen",add:false});
  [code,data]=await get(who,main); ok(!data.messages.find(x=>x.id===first.id).reactions.length,"reaction can be removed");
  [code,data]=await post(mod,main,{text:"When should we meet?",poll:["Monday","Thursday"]}); const poll=data.message;
  ok(poll.poll.length===2&&poll.poll.every(x=>x.count===0),"poll starts with two unvoted choices");
  [code,data]=await call(reader,"POST",msg(poll.id)+"/vote",{choice:6}); ok(code===400,"poll rejects an invalid choice");
  await call(reader,"POST",msg(poll.id)+"/vote",{choice:0});
  [code,data]=await call(reader,"POST",msg(poll.id)+"/vote",{choice:1}); ok(code===200&&data.message.poll[0].count===0&&data.message.poll[1].mine,"poll counts one vote per member and permits changing it");
  [code,data]=await get(who,"/api/fs/poll?channel="+c+"&m="+poll.n+"&u="+(Date.now()-10000)); ok(data.changes.some(x=>x.id===poll.id&&x.poll[1].count===1&&!x.poll[1].mine),"poll fallback picks up changes as well as new messages");
  [code,data]=await call(who,"PATCH",main,{announcement:true}); ok(code===200,"owner makes an announcement channel");
  ok((await post(reader,main,{text:"Should not post"}))[0]===403&&(await post(mod,main,{text:"Allowed announcement"}))[0]===200,"announcement posting requires assigned role power");
  [code,data]=await call(who,"PATCH",main,{announcement:false,slowSeconds:60});
  ok((await post(reader,main,{text:"Slow mode first"}))[0]===200&&(await post(reader,main,{text:"Slow mode second"}))[0]===429,"slow mode allows first post, throttles second");
  await call(who,"PATCH",main,{slowSeconds:0});
  [code,data]=await call(who,"POST",k+"/pings",{label:"hosts",roleId:role}); ok(code===200,"owner defines named role ping");
  const current=(await post(who,main,{text:"Hello @ping:hosts and @studyreader"}))[1].message;
  [code,data]=await get(mod,k+"/mentions"); ok(data.mentions[0]?.count===1,"custom ping reaches assigned role");
  [code,data]=await get(reader,"/api/fs/poll?com="+created.id); ok(data.mentions[0]?.count===1,"username ping appears in account poll");
  await call(reader,"DELETE",k+"/mentions/"+c);
  await post(mod,privatePath,{text:"Invisible @studyreader"});
  await post(reader,main,{text:"Unauthorized @ping:hosts and @everyone"});
  ok(!(await get(reader,k+"/mentions"))[1].mentions.length&&(await get(mod,k+"/mentions"))[1].mentions[0].count===1,"pings can't notify people outside private access or bypass role power");
  await call(reader,"POST",msg(current.id)+"/report",{reason:"Normal report reason"});
  await call(reader,"POST",msg(current.id)+"/report",{reason:"Owner only reason",serious:true});
  [code,data]=await get(mod,k+"/reports"); ok(code===200&&data.reports.length===1&&data.reports[0].path==="normal","moderator receives only normal report");
  [code,data]=await get(who,k+"/reports"); const serious=data.reports.find(x=>x.path==="serious"); ok(code===200&&data.reports.length===2&&serious,"owner receives standard and serious reports");
  ok((await call(mod,"PATCH",k+"/reports/"+serious.id,{}))[0]===404,"moderator cannot resolve owner-only report");
  await call(who,"PATCH",k+"/reports/"+serious.id,{});
  ok((await get(who,k+"/reports"))[1].reports.find(x=>x.id===serious.id).resolved,"owner can mark report reviewed");
  ok((await call(reader,"POST","/api/fs/app-reports",{reason:"Not set yet"}))[0]===503,"unconfigured app inbox fails closed");
  env.FELLOWSHIP_APP_REPORT_OWNER_ID=userId("studyowner"); env.ADMIN_USERS="studymod";
  ok((await call(reader,"POST","/api/fs/app-reports",{reason:"App issue"}))[0]===200,"app report submitted with designated owner configured");
  ok((await get(mod,"/api/fs/app-reports"))[0]===403&&(await get(who,"/api/fs/app-reports"))[1].reports[0].reason==="App issue","only designated app owner, not other admins, sees app reports");
  ok((await get(who,"/api/fs/me"))[1].profile.canReviewAppReports&&!(await get(mod,"/api/fs/me"))[1].profile.canReviewAppReports,"owner inbox UI capability is viewer-specific");
  const img="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMBAAzdiLYAAAAASUVORK5CYII=";
  ok((await call(mod,"PATCH",k,{icon:img}))[0]===403&&(await call(who,"PATCH",k,{icon:"https://example.com/track"}))[0]===400,"only owner can set server icon and remote URLs refused");
  ok((await call(who,"PATCH",k,{icon:img}))[1].icon===img&&(await get(reader,k))[1].icon===img,"valid raster server icon appears for members");
  [code,data]=await call(mod,"DELETE",msg(first.id)); ok(code===200&&data.message.deleted&&!data.message.text,"moderator delete replaces message with a tombstone");
  const noReply=(await get(mod,main))[1].messages.find(x=>x.id===second.id);
  ok(noReply.reply.text==="Message deleted","reply preview doesn't retain deleted message text");
  [code,data]=await call(mod,"POST",k+"/member/studyreader",{action:"kick"}); ok(code===200&&!(await get(reader,k))[1].joined,"kick removes membership");
  ok((await call(reader,"POST",k+"/join",{}))[0]===200,"kick allows rejoin");
  const inv=(await call(who,"POST",k+"/invites",{}))[1].code;
  [code,data]=await call(mod,"POST",k+"/member/studyreader",{action:"ban"});
  ok(code===200&&(await call(reader,"POST",k+"/join",{}))[0]===403&&(await call(reader,"POST","/api/fs/invites/"+inv+"/join",{}))[0]===403,"ban blocks both direct and invite joins");
  ok((await call(who,"POST",k+"/member/studyreader",{action:"unban"}))[0]===200&&(await call(reader,"POST",k+"/join",{}))[0]===200,"authorized unban restores ability to join");
  const {FellowshipRoom}=await import(pathToFileURL(tmp).href), packets=[];
  const sock = u => ({closed:false,deserializeAttachment(){return {id:userId(u),u,room:"channel:"+priv};},send(x){packets.push([u,x]);},close(){this.closed=true;}});
  const good=sock("studymod"), bad=sock("studyreader"), room=new FellowshipRoom({getWebSockets:()=>[good,bad]},env);
  await room.fetch(new Request("https://room/broadcast",{method:"POST",body:JSON.stringify({t:"msg",message:{text:"test fixture"}})}));
  ok(packets.length===1&&packets[0][0]==="studymod"&&bad.closed,"held socket is checked before receiving private room traffic");
  await call(who,"POST",k+"/member/studymod",{action:"roles",roleIds:[]});
  await room.fetch(new Request("https://room/broadcast",{method:"POST",body:JSON.stringify({t:"msg",message:{text:"after revocation"}})}));
  ok(packets.length===1&&good.closed,"a formerly authorized socket loses private access after role revocation");
  const old=freshDB(execSync("git show 95aea30:cloudflare/schema.sql",{cwd:cf}).toString());
  old.exec(fs.readFileSync(path.join(cf,"migrate-fellowship-tools.sql"),"utf8"));
  ok(old.prepare("SELECT activity_at,reply_id FROM fs_messages LIMIT 1").all().length===0&&old.prepare("SELECT * FROM fs_reports").all().length===0,"migration runs against the production repo baseline");
}

try { fs.unlinkSync(tmp); } catch (e) {}
console.log((fail ? "FAILED " : "ok ") + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
