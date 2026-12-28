// 2026-12-28 Fellowship v2 through the real Worker on a real SQLite database (node:sqlite as a D1 stand-in, a fake Durable Object
// namespace that records every broadcast): @mentions (server-side hits, counts, read pointer, @everyone / @here permission, live push
// to the person's own room), replies (preview, "original deleted", reply ping on / off), reactions (add, toggle, who reacted, emoji
// check, non-members refused), edit / delete (author only, soft delete tombstone, DELETE without a body, moderators delete lower roles
// only), kick / ban / unban / ban list, reports to the admin dashboard (resolve, dismiss, delete the message), built-in and custom
// roles with the hierarchy enforced, every moderation action in admin_audit, and both migrations on the 2026-12-27 live schema.
import fs from "fs"; import path from "path"; import os from "os"; import { fileURLToPath, pathToFileURL } from "url";
process.removeAllListeners("warning"); process.on("warning", () => {});
const { DatabaseSync } = await import("node:sqlite");
const here = path.dirname(fileURLToPath(import.meta.url)), cf = path.join(here, "..", "cloudflare");
const tmp = path.join(os.tmpdir(), "bibley-worker-fs2-" + process.pid + ".mjs");
fs.copyFileSync(path.join(cf, "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const pending = []; const ctx = { waitUntil(p) { pending.push(Promise.resolve(p).catch(() => {})); } };
const settle = async () => { while (pending.length) await pending.shift(); };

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
const sent = []; // every Durable Object call: { room, path, body }
const ROOMS = { idFromName: (n) => n, get: (id) => ({ fetch: async (u, init) => { let b = null; try { b = init && init.body ? JSON.parse(init.body) : null; } catch (e) {} sent.push({ room: id, path: new URL(typeof u === "string" ? u : u.url).pathname, body: b }); return new Response(JSON.stringify({ ok: true })); } }) };

function makeEnv(db) { return { IP_HASH_SALT: "t", DB: d1(db), ROOMS, ADMIN_USERS: "alice" }; }
let db = new DatabaseSync(":memory:"); db.exec(fs.readFileSync(path.join(cf, "schema.sql"), "utf8"));
let env = makeEnv(db);
let ipN = 1;
async function call(tok, method, p, body) {
  const h = { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100." + (ipN++ % 200) };
  if (tok) h.Authorization = "Bearer " + tok;
  const r = await W.fetch(new Request("https://x" + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  let j = null; try { j = await r.json(); } catch (e) {}
  return [r.status, j];
}
async function acct(u) { const [st, j] = await call(null, "POST", "/api/fs/account", { username: u, display_name: u[0].toUpperCase() + u.slice(1) }); if (st !== 200) throw new Error("account " + u + " " + st + " " + JSON.stringify(j)); return j.token; }
const A = await acct("alice"), B = await acct("bob"), C = await acct("carol"), D = await acct("dave"), E = await acct("eve");
const uid = (u) => db.prepare("SELECT id FROM users WHERE username_lower=?").get(u).id;
const audit = (action) => db.prepare("SELECT * FROM admin_audit WHERE action=? ORDER BY id DESC").all(action);

// a server with a channel; bob, carol and dave join by invite
let [st, j] = await call(A, "POST", "/api/fs/communities", { name: "Romans Study", visibility: "invite" }); const K = j.id;
const CH = db.prepare("SELECT id FROM fs_channels WHERE community_id=?").get(K).id;
[st, j] = await call(A, "POST", "/api/fs/communities/" + K + "/channels", { name: "prayer" }); const CH2 = j.id;
[st, j] = await call(A, "POST", "/api/fs/communities/" + K + "/invites", {}); const code = j.code;
for (const t of [B, C, D]) { [st] = await call(t, "POST", "/api/fs/invites/" + code + "/join"); ok(st === 200, "join by invite"); }
const chPath = (c) => "/api/fs/communities/" + K + "/channels/" + (c || CH);
const post = async (t, text, extra, c) => { const [s2, r] = await call(t, "POST", chPath(c) + "/messages", Object.assign({ text }, extra || {})); return [s2, r && r.message, r]; };

// ---------- mentions ----------
sent.length = 0;
let [s1, m1] = await post(B, "hi @alice and @Carol, and @eve who isn't here, and @nobody");
await settle();
ok(s1 === 200 && m1.mentions && m1.mentions.users.sort().join() === "alice,carol", "mentions stored: only people in the server (case-insensitive), not outsiders");
ok(db.prepare("SELECT COUNT(*) AS n FROM fs_mention_hits WHERE message_id=?").get(m1.id).n === 2, "one mention hit per pinged person");
ok(sent.some((x) => x.room === "user:" + uid("alice") && x.body.t === "mention" && x.body.room === "channel:" + CH) && sent.some((x) => x.room === "user:" + uid("carol")), "pinged people get a live 'mention' in their own room");
ok(sent.some((x) => x.room === "channel:" + CH && x.body.t === "msg" && x.body.message.id === m1.id), "message broadcast to the channel room");
[st, j] = await call(A, "GET", "/api/fs/mentions"); ok(st === 200 && j.total === 1 && j.rooms["channel:" + CH] === 1 && j.servers[K] === 1, "mention counts per room and per server");
[st, j] = await call(A, "GET", "/api/fs/poll?s=0"); ok(j.mentions && j.mentions.total === 1, "poll carries mention counts");
[st, j] = await call(A, "GET", "/api/fs/bootstrap"); ok(j.mentions && j.mentions.servers[K] === 1, "bootstrap carries mention counts");
[s1, j] = await post(B, "@everyone come pray"); ok(s1 === 200 && !j.mentions, "@everyone from a plain member pings no one");
ok(db.prepare("SELECT COUNT(*) AS n FROM fs_mention_hits WHERE message_id=?").get(j.id).n === 0, "no hits for a member's @everyone");
[s1, j] = await post(A, "@everyone meeting tonight"); ok(s1 === 200 && j.mentions && j.mentions.everyone, "owner's @everyone");
ok(db.prepare("SELECT COUNT(*) AS n FROM fs_mention_hits WHERE message_id=?").get(j.id).n === 3, "@everyone pings every other member");
db.prepare("UPDATE fs_profiles SET last_seen=? WHERE user_id IN (?,?)").run(Date.now(), uid("carol"), uid("dave"));
db.prepare("UPDATE fs_profiles SET last_seen=0 WHERE user_id=?").run(uid("bob"));
[s1, j] = await post(A, "@here quick question"); ok(j.mentions && j.mentions.here, "@here stored");
ok(db.prepare("SELECT user_id FROM fs_mention_hits WHERE message_id=?").all(j.id).map((x) => x.user_id).sort().join() === [uid("carol"), uid("dave")].sort().join(), "@here pings only people online");
[st, j] = await call(B, "PATCH", "/api/fs/communities/" + K + "/roles/member", { perms: ["everyone", "invites"] }); ok(st === 403, "a member can't change member permissions");
[st, j] = await call(A, "PATCH", "/api/fs/communities/" + K + "/roles/member", { perms: ["everyone", "invites"] }); ok(st === 200 && j.memberPerms.includes("everyone"), "owner lets members mention everyone");
[st, j] = await call(A, "PATCH", "/api/fs/communities/" + K + "/roles/member", { perms: ["kick"] }); ok(st === 400, "members can't be given kick");
[s1, j] = await post(B, "@everyone now it works"); ok(j.mentions && j.mentions.everyone, "member @everyone once allowed");
await call(A, "PATCH", "/api/fs/communities/" + K + "/roles/member", { perms: ["invites"] });
[st, j] = await call(A, "GET", "/api/fs/mentions"); const aBefore = j.rooms["channel:" + CH];
ok(aBefore >= 1, "alice has unread pings (" + aBefore + "; her own posts count as reading)");
const lastN = db.prepare("SELECT MAX(n) AS n FROM fs_messages WHERE channel_id=?").get(CH).n;
sent.length = 0;
[st, j] = await call(A, "POST", chPath() + "/read", { n: lastN }); await settle();
ok(st === 200, "channel read pointer");
[st, j] = await call(A, "GET", "/api/fs/mentions"); ok(!j.rooms["channel:" + CH], "opening the channel clears its count");
ok(db.prepare("SELECT last_read_n FROM fs_channel_reads WHERE user_id=? AND channel_id=?").get(uid("alice"), CH).last_read_n === lastN, "per-user read pointer stored server-side");
ok(sent.some((x) => x.room === "user:" + uid("alice") && x.body.t === "read"), "other devices hear about the read");
// DM mentions
await call(A, "POST", "/api/fs/friends/requests", { username: "bob" }); await call(B, "POST", "/api/fs/friends/requests", { username: "alice" });
[st, j] = await call(A, "POST", "/api/fs/chats/direct", { username: "bob" }); const DM = j.id;
[st, j] = await call(A, "POST", "/api/fs/chats/" + DM + "/messages", { text: "@bob did you see this?" }); ok(st === 200 && j.message.mentions.users[0] === "bob", "DM mention");
[st, j] = await call(B, "GET", "/api/fs/mentions"); ok(j.rooms["chat:" + DM] === 1, "DM mention counted for the friend");
const dmN = j && db.prepare("SELECT MAX(n) AS n FROM fs_messages WHERE chat_id=?").get(DM).n;
await call(B, "POST", "/api/fs/chats/" + DM + "/read", { n: dmN });
[st, j] = await call(B, "GET", "/api/fs/mentions"); ok(!j.rooms["chat:" + DM], "reading the DM clears the mention");

// ---------- replies ----------
[s1, j] = await post(C, "Amen to that", { replyTo: m1.id }); const r1 = j;
ok(s1 === 200 && r1.replyTo && r1.replyTo.id === m1.id && r1.replyTo.sender.username === "bob" && /hi @alice/.test(r1.replyTo.text) && r1.replyPing === true, "reply carries a quoted preview");
ok(db.prepare("SELECT 1 FROM fs_mention_hits WHERE message_id=? AND user_id=?").get(r1.id, uid("bob")), "a reply pings the author");
[s1, j] = await post(C, "quiet reply", { replyTo: m1.id, replyPing: false });
ok(s1 === 200 && j.replyPing === false && !db.prepare("SELECT 1 FROM fs_mention_hits WHERE message_id=?").get(j.id), "reply ping can be turned off");
[s1, j] = await post(C, "wrong room", { replyTo: m1.id }, CH2); ok(s1 === 400, "reply to a message in another channel refused");
[s1, j] = await call(B, "POST", "/api/fs/chats/" + DM + "/messages", { text: "x", replyTo: m1.id }); ok(s1 === 400, "reply across rooms refused (DM -> channel)");

// ---------- reactions ----------
const rx = (t, mid, e, method) => call(t, method || "PUT", chPath() + "/message/" + mid + "/reactions/" + encodeURIComponent(e));
sent.length = 0;
[st, j] = await rx(B, r1.id, "🙏"); await settle(); ok(st === 200 && j.reactions[0].e === "🙏" && j.reactions[0].n === 1 && j.reactions[0].users[0] === "bob", "react");
ok(sent.some((x) => x.room === "channel:" + CH && x.body.t === "react" && x.body.id === r1.id), "reaction broadcast");
[st, j] = await rx(D, r1.id, "🙏"); ok(j.reactions[0].n === 2, "second person, same emoji");
[st, j] = await rx(D, r1.id, "🙏"); ok(j.reactions[0].n === 2, "same reaction twice is one");
[st, j] = await rx(A, r1.id, "❤️"); ok(j.reactions.length === 2 && j.reactions[1].e === "❤️", "another emoji, in order of first use");
[st, j] = await rx(B, r1.id, "🙏", "DELETE"); ok(st === 200 && j.reactions[0].n === 1 && !j.reactions[0].users.includes("bob"), "toggle off (DELETE, no body)");
[st, j] = await rx(B, r1.id, "abc"); ok(st === 400, "non-emoji refused");
[st, j] = await rx(B, r1.id, "<b>"); ok(st === 400, "markup refused");
[st, j] = await call(B, "GET", chPath() + "/message/" + r1.id + "/reactions"); ok(st === 200 && j.reactions.find((x) => x.e === "🙏").users[0].username === "dave", "who reacted");
[st, j] = await call(E, "PUT", chPath() + "/message/" + r1.id + "/reactions/" + encodeURIComponent("👍")); ok(st === 403, "outsider can't react in an invite-only server");
[st, j] = await call(A, "GET", chPath()); const r1o = j.messages.find((x) => x.id === r1.id);
ok(r1o.reactions && r1o.reactions.length === 2 && r1o.replyTo.id === m1.id, "channel history carries reactions and reply previews");

// ---------- edit / delete ----------
[s1, j] = await post(B, "typo here @carol"); const e1 = j;
ok(db.prepare("SELECT 1 FROM fs_mention_hits WHERE message_id=? AND user_id=?").get(e1.id, uid("carol")), "carol pinged before the edit");
sent.length = 0;
[st, j] = await call(B, "PATCH", chPath() + "/message/" + e1.id, { text: "fixed, no ping" }); await settle();
ok(st === 200 && j.message.text === "fixed, no ping" && j.message.edited > 0, "author edits; edited mark");
ok(!db.prepare("SELECT 1 FROM fs_mention_hits WHERE message_id=?").get(e1.id), "edit that drops a mention takes the ping back");
ok(sent.some((x) => x.body && x.body.t === "edit" && x.body.message.id === e1.id), "edit broadcast");
[st, j] = await call(B, "PATCH", chPath() + "/message/" + e1.id, { text: "now @alice" }); ok(st === 200 && !db.prepare("SELECT 1 FROM fs_mention_hits WHERE message_id=?").get(e1.id), "edits never ping anyone new");
[st, j] = await call(A, "PATCH", chPath() + "/message/" + e1.id, { text: "owner rewrite" }); ok(st === 403, "nobody edits someone else's message, not even the owner");
[st, j] = await call(B, "PATCH", chPath() + "/message/" + e1.id, { text: "" }); ok(st === 400, "empty edit refused");
[st, j] = await call(C, "DELETE", chPath() + "/message/" + e1.id); ok(st === 403, "a member can't delete someone else's message");
sent.length = 0;
[st, j] = await call(B, "DELETE", chPath() + "/message/" + m1.id); await settle();
ok(st === 200 && j.deleted, "author deletes own message (DELETE, no body)");
ok(sent.some((x) => x.body && x.body.t === "delete" && x.body.id === m1.id), "delete broadcast");
const row = db.prepare("SELECT body, deleted_at, deleted_by FROM fs_messages WHERE id=?").get(m1.id);
ok(row.deleted_at > 0 && row.deleted_by === uid("bob") && row.body.length > 0, "soft delete: row kept with its text for moderation");
[st, j] = await call(A, "GET", chPath());
const tomb = j.messages.find((x) => x.id === m1.id), rep = j.messages.find((x) => x.id === r1.id);
ok(tomb.deleted === true && tomb.text === "" && !tomb.mentions && !tomb.reactions, "tombstone: no text, mentions or reactions sent");
ok(rep.replyTo.deleted === true && !rep.replyTo.text, "reply to a deleted message says original deleted");
[s1, j] = await post(C, "reply to gone", { replyTo: m1.id }); ok(s1 === 400, "can't reply to a deleted message");
[st, j] = await call(B, "PATCH", chPath() + "/message/" + m1.id, { text: "revive" }); ok(st === 410, "can't edit a deleted message");
[st, j] = await rx(A, m1.id, "🙏"); ok(st === 410, "can't react to a deleted message");
// DMs: only your own
[st, j] = await call(B, "POST", "/api/fs/chats/" + DM + "/messages", { text: "my dm" }); const dm1 = j.message;
[st, j] = await call(A, "DELETE", "/api/fs/chats/" + DM + "/message/" + dm1.id); ok(st === 403, "in a DM you can only delete your own");
[st, j] = await call(B, "PATCH", "/api/fs/chats/" + DM + "/message/" + dm1.id, { text: "my dm, edited" }); ok(st === 200 && j.message.edited, "edit in a DM");
[st, j] = await call(A, "PUT", "/api/fs/chats/" + DM + "/message/" + dm1.id + "/reactions/" + encodeURIComponent("😂")); ok(st === 200 && j.reactions[0].n === 1, "react in a DM");
[st, j] = await call(C, "PUT", "/api/fs/chats/" + DM + "/message/" + dm1.id + "/reactions/" + encodeURIComponent("😂")); ok(st === 404, "outsider can't touch a DM");
[st, j] = await call(B, "DELETE", "/api/fs/chats/" + DM + "/message/" + dm1.id); ok(st === 200, "delete own DM message");
[st, j] = await call(A, "GET", "/api/fs/chats"); ok(j.chats.find((c) => c.id === DM).last.text === "Message deleted", "chat list shows Message deleted for a deleted last message");
// poll picks up edits/deletes it missed (e = last poll time)
const t0 = Date.now() - 1;
[s1, j] = await post(D, "to be edited"); const pe = j;
await call(D, "PATCH", chPath() + "/message/" + pe.id, { text: "edited later" });
[st, j] = await call(A, "GET", "/api/fs/poll?s=0&channel=" + CH + "&m=" + (pe.n) + "&e=" + t0);
ok(j.changed && j.changed.some((x) => x.id === pe.id && x.text === "edited later"), "poll returns changed messages since e");

// ---------- roles ----------
[st, j] = await call(B, "PATCH", "/api/fs/communities/" + K + "/members/dave", { role: "mod" }); ok(st === 403, "member can't set roles");
[st, j] = await call(A, "PATCH", "/api/fs/communities/" + K + "/members/dave", { role: "mod" }); ok(st === 200 && j.member.role === "Moderator" && j.member.color === "sage", "owner makes dave a moderator");
[st, j] = await call(A, "PATCH", "/api/fs/communities/" + K + "/members/alice", { role: "member" }); ok(st >= 400, "owner's role can't be changed");
[st, j] = await call(D, "PATCH", "/api/fs/communities/" + K + "/members/bob", { role: "mod" }); ok(st === 403, "a moderator can't hand out roles");
[st, j] = await call(A, "GET", "/api/fs/communities/" + K); ok(j.me && j.me.role === "owner" && j.me.perms.includes("ban"), "server tells you your permissions");
[st, j] = await call(D, "GET", "/api/fs/communities/" + K); ok(j.me.role === "mod" && j.me.perms.includes("kick") && !j.me.perms.includes("roles"), "moderator permissions");
[st, j] = await call(A, "POST", "/api/fs/communities/" + K + "/roles", { name: "Prayer Team", color: "plum", perms: ["del"] }); ok(st === 200 && j.role.color === "plum" && j.role.perms.join() === "del", "owner makes a custom role"); const PT = j.role.id;
[st, j] = await call(A, "POST", "/api/fs/communities/" + K + "/roles", { name: "prayer team", color: "plum", perms: [] }); ok(st === 409, "duplicate role name refused");
[st, j] = await call(A, "POST", "/api/fs/communities/" + K + "/roles", { name: "Admin", color: "plum", perms: [] }); ok(st === 400, "built-in role name refused");
[st, j] = await call(A, "POST", "/api/fs/communities/" + K + "/roles", { name: "Neon", color: "#ff00ff", perms: [] }); ok(st === 400, "colour must come from the palette");
[st, j] = await call(A, "POST", "/api/fs/communities/" + K + "/roles", { name: "Bad", color: "sage", perms: ["fly"] }); ok(st === 400, "unknown permission refused");
[st, j] = await call(D, "POST", "/api/fs/communities/" + K + "/roles", { name: "Mods pick", color: "sage", perms: [] }); ok(st === 403, "moderator can't make roles");
[st, j] = await call(A, "PUT", "/api/fs/communities/" + K + "/members/carol/roles/" + PT); ok(st === 200 && j.member.roles[0].name === "Prayer Team" && j.member.color === "plum", "give carol a custom role; her name takes its colour");
[st, j] = await call(B, "GET", "/api/fs/communities/" + K + "/members");
ok(st === 200 && j.members[0].username === "alice" && j.members[0].role === "Owner" && j.members[1].username === "dave" && j.members[2].username === "carol" && j.members[3].username === "bob", "members ordered by role (owner, mod, custom role, member)");
ok(j.members.find((x) => x.username === "carol").top.name === "Prayer Team", "member's top custom role for grouping");
[st, j] = await call(B, "GET", "/api/fs/communities/" + K + "/roles"); ok(st === 200 && j.roles.length === 1 && j.roles[0].members === 1 && j.colors.length >= 6, "roles list for members");
[s1, j] = await post(B, "plain member post"); const bp = j;
[s1, j] = await post(D, "mod post"); const dp = j;
[st, j] = await call(C, "DELETE", chPath() + "/message/" + bp.id); ok(st === 200, "custom role with delete permission removes a member's message");
[st, j] = await call(C, "DELETE", chPath() + "/message/" + dp.id); ok(st === 403 && j.code === "hierarchy", "...but not a moderator's (higher role)");
[st, j] = await call(D, "DELETE", chPath() + "/message/" + dp.id); ok(st === 200, "moderator deletes own");
[s1, j] = await post(A, "owner post"); const ap = j;
[st, j] = await call(D, "DELETE", chPath() + "/message/" + ap.id); ok(st === 403, "moderator can't delete the owner's message");
ok(audit("fs_delete_message").length >= 1 && JSON.parse(audit("fs_delete_message")[0].detail).community === K, "moderator delete is audit-logged");
// message authors carry their role colour in the channel
[st, j] = await call(B, "GET", chPath()); ok(j.messages.find((x) => x.sender.username === "alice").sender.color === "gold" && j.messages.find((x) => x.sender.username === "dave").sender.color === "sage", "role colours on usernames in messages");
// admin hierarchy
[st, j] = await call(A, "PATCH", "/api/fs/communities/" + K + "/members/bob", { role: "admin" }); ok(st === 200 && j.member.role === "Admin", "owner makes bob an admin");
[st, j] = await call(B, "PATCH", "/api/fs/communities/" + K + "/members/dave", { role: "member" }); ok(st === 200 && j.member.role === "Member", "admin demotes a moderator");
[st, j] = await call(B, "PATCH", "/api/fs/communities/" + K + "/members/carol", { role: "admin" }); ok(st === 403, "admin can't make another admin (equal rank)");
[st, j] = await call(B, "POST", "/api/fs/communities/" + K + "/members/alice/kick"); ok(st === 403, "admin can't kick the owner");
[st, j] = await call(B, "POST", "/api/fs/communities/" + K + "/roles", { name: "Helpers", color: "teal", perms: ["roles", "kick"] }); ok(st === 200, "admin makes a role with manage roles + kick"); const HL = j.role.id;
[st, j] = await call(B, "PUT", "/api/fs/communities/" + K + "/members/dave/roles/" + HL); ok(st === 200, "admin gives dave Helpers");
[st, j] = await call(D, "POST", "/api/fs/communities/" + K + "/roles", { name: "Greeters", color: "rose", perms: ["ban"] }); ok(st === 403, "can't grant a permission you don't have");
[st, j] = await call(D, "POST", "/api/fs/communities/" + K + "/roles", { name: "Greeters", color: "rose", perms: ["kick"] }); ok(st === 200 && j.role.rank < 200 + 2, "role manager's new role goes below theirs"); const GR = j.role.id;
[st, j] = await call(D, "PATCH", "/api/fs/communities/" + K + "/roles/" + HL, { name: "Helpers+" }); ok(st === 403, "can't edit your own (equal) role");
[st, j] = await call(D, "PUT", "/api/fs/communities/" + K + "/members/dave/roles/" + HL); ok(st === 403, "can't give a role as high as yours");
[st, j] = await call(D, "PUT", "/api/fs/communities/" + K + "/members/bob/roles/" + GR); ok(st === 403, "can't change the roles of someone ranked above you (bob is an admin)");
[st, j] = await call(D, "PUT", "/api/fs/communities/" + K + "/members/carol/roles/" + GR); ok(st === 200, "can give a lower role to someone ranked below you (Helpers is above Prayer Team)");
[st, j] = await call(A, "PATCH", "/api/fs/communities/" + K + "/roles/" + GR, { move: "up" }); ok(st === 200, "owner reorders roles");
[st, j] = await call(A, "DELETE", "/api/fs/communities/" + K + "/roles/" + GR); ok(st === 200 && !db.prepare("SELECT 1 FROM fs_roles WHERE id=?").get(GR), "delete a role");
ok(audit("fs_role_set").length >= 2 && audit("fs_role_create").length >= 2 && audit("fs_role_give").length >= 1, "role changes are audit-logged");

// ---------- kick / ban ----------
[st, j] = await call(C, "POST", "/api/fs/communities/" + K + "/members/dave/kick"); ok(st === 403, "kick needs the kick permission");
sent.length = 0;
[s1, j] = await post(A, "@carol before the kick");
[st, j] = await call(D, "POST", "/api/fs/communities/" + K + "/members/bob/kick"); ok(st === 403 && j.code === "hierarchy", "Helpers can't kick an admin (higher role)");
[st, j] = await call(D, "POST", "/api/fs/communities/" + K + "/members/carol/kick"); await settle();
ok(st === 200 && j.kicked, "custom role with kick removes carol (ranked below)");
ok(!db.prepare("SELECT 1 FROM fs_community_members WHERE community_id=? AND user_id=?").get(K, uid("carol")), "carol is out");
ok(!db.prepare("SELECT 1 FROM fs_member_roles WHERE community_id=? AND user_id=?").get(K, uid("carol")), "her custom roles in that server are gone");
ok(!db.prepare("SELECT 1 FROM fs_mention_hits WHERE user_id=? AND community_id=?").get(uid("carol"), K), "her pings from that server are cleared");
ok(sent.some((x) => x.path === "/drop" && x.body.u === "carol" && x.room === "channel:" + CH), "her open channel sockets are closed");
ok(sent.some((x) => x.room === "user:" + uid("carol") && x.body.t === "kicked"), "she's told she was removed");
[st, j] = await call(C, "GET", chPath()); ok(st === 403, "kicked member can't read the invite-only server");
[st, j] = await call(C, "POST", "/api/fs/invites/" + code + "/join"); ok(st === 200, "kicked member can rejoin with an invite");
ok(audit("fs_kick").length === 1, "kick audit-logged");
[st, j] = await call(B, "POST", "/api/fs/communities/" + K + "/members/carol/ban", { reason: "Spamming the prayer channel" }); ok(st === 200 && j.banned && j.removed, "admin bans carol with a reason");
[st, j] = await call(C, "POST", "/api/fs/invites/" + code + "/join"); ok(st === 403 && j.code === "banned", "banned person can't rejoin by invite");
[st, j] = await call(C, "POST", "/api/fs/communities/" + K + "/join", { code }); ok(st === 403, "...nor by the join route");
[st, j] = await call(E, "POST", "/api/fs/communities/" + K + "/members/eve/ban"); ok(st === 403, "outsider can't ban");
[st, j] = await call(A, "POST", "/api/fs/communities/" + K + "/members/eve/ban", {}); ok(st === 200 && !j.removed, "ban someone who isn't a member (pre-emptive)");
[st, j] = await call(D, "GET", "/api/fs/communities/" + K + "/bans"); ok(st === 403, "ban list needs the ban permission");
[st, j] = await call(B, "GET", "/api/fs/communities/" + K + "/bans"); ok(st === 200 && j.bans.length === 2 && j.bans.find((x) => x.user.username === "carol").reason === "Spamming the prayer channel" && j.bans.find((x) => x.user.username === "carol").by === "bob", "ban list with reason and who banned");
[st, j] = await call(B, "POST", "/api/fs/communities/" + K + "/members/alice/ban"); ok(st === 403, "the owner can't be banned");
[st, j] = await call(B, "DELETE", "/api/fs/communities/" + K + "/bans/carol"); ok(st === 200 && j.unbanned, "unban (DELETE, no body)");
[st, j] = await call(C, "POST", "/api/fs/invites/" + code + "/join"); ok(st === 200, "unbanned person rejoins");
ok(audit("fs_ban").length === 2 && audit("fs_unban").length === 1 && JSON.parse(audit("fs_ban")[1].detail).reason === "Spamming the prayer channel", "ban / unban audit-logged with reason");
// public server bans
[st, j] = await call(A, "POST", "/api/fs/communities", { name: "Open Hall", visibility: "public" }); const PK = j.id;
await call(A, "POST", "/api/fs/communities/" + PK + "/members/eve/ban", { reason: "x" });
[st, j] = await call(E, "POST", "/api/fs/communities/" + PK + "/join", {}); ok(st === 403 && j.code === "banned", "banned from a public server");
[st, j] = await call(E, "GET", "/api/fs/communities/" + PK); ok(st === 403, "banned person can't preview the public server");

// ---------- reports ----------
[s1, j] = await post(A, "something reportable"); const rp = j;
[st, j] = await call(B, "POST", "/api/fs/reports", { message: rp.id, reason: "spam", note: "Looks like an ad" }); ok(st === 200 && j.id, "report a message"); const RID = j.id;
[st, j] = await call(B, "POST", "/api/fs/reports", { message: rp.id, reason: "spam" }); ok(st === 200 && j.already && j.id === RID, "same open report isn't filed twice");
[st, j] = await call(B, "POST", "/api/fs/reports", { message: rp.id, reason: "rude" }); ok(st === 400, "reason must be one of the list");
[st, j] = await call(A, "POST", "/api/fs/reports", { message: rp.id, reason: "spam" }); ok(st === 400, "can't report your own message");
[st, j] = await call(E, "POST", "/api/fs/reports", { message: rp.id, reason: "spam" }); ok(st === 404, "can't report a message you can't see");
[st, j] = await call(C, "POST", "/api/fs/reports", { username: "dave", reason: "impersonation", note: "Says he's a pastor", community: K }); ok(st === 200, "report a person");
[st, j] = await call(B, "GET", "/api/admin/reports"); ok(st === 403, "reports are for admins");
[st, j] = await call(A, "GET", "/api/admin/reports"); const rr = j.reports.find((x) => x.id === RID);
ok(st === 200 && j.reports.length === 2 && rr.reporter.username === "bob" && rr.target.username === "alice" && rr.excerpt === "something reportable" && rr.note === "Looks like an ad" && rr.where === "Romans Study #general" && rr.reasonLabel === "Spam", "admin dashboard lists reports with context");
ok(j.reports.find((x) => x.kind === "user").target.username === "dave", "person report listed");
sent.length = 0;
[st, j] = await call(A, "POST", "/api/admin/reports/" + RID, { action: "resolve", deleteMessage: true }); await settle();
ok(st === 200 && j.status === "resolved" && j.deletedMessage, "resolve and delete the message");
ok(db.prepare("SELECT deleted_at FROM fs_messages WHERE id=?").get(rp.id).deleted_at > 0 && sent.some((x) => x.body && x.body.t === "delete" && x.body.id === rp.id), "reported message soft-deleted and the room told");
const other = db.prepare("SELECT id FROM fs_reports WHERE id!=?").get(RID).id;
[st, j] = await call(A, "POST", "/api/admin/reports/" + other, { action: "dismiss" }); ok(st === 200 && j.status === "dismissed", "dismiss");
[st, j] = await call(A, "GET", "/api/admin/reports"); ok(j.reports.length === 0 && j.counts.resolved === 1 && j.counts.dismissed === 1, "open list empties; counts by status");
[st, j] = await call(A, "GET", "/api/admin/reports?status=all"); ok(j.reports.length === 2 && j.reports.find((x) => x.id === RID).messageGone, "all reports; message marked gone");
ok(audit("fs_report_resolve").length === 1 && audit("fs_report_dismiss").length === 1, "report decisions audit-logged");

// ---------- the live room for one person ----------
async function ws(tok, room) {
  try { const r = await W.fetch(new Request("https://x/ws/fellowship/" + encodeURIComponent(room), { headers: { Upgrade: "websocket", "Sec-WebSocket-Protocol": "bibley, bt." + tok } }), env, ctx); return r.status; } catch (e) { return "err:" + e.message; }
}
const wsMine = await ws(A, "user:" + uid("alice")), wsOther = await ws(A, "user:" + uid("bob"));
ok(wsOther === 403, "you can't open someone else's user room (got " + wsOther + ")");
ok(wsMine !== 403 && wsMine !== 404, "you can open your own user room (got " + wsMine + ")");

// ---------- leaving / deleting cleans up ----------
await call(A, "PUT", "/api/fs/communities/" + K + "/members/carol/roles/" + PT);
[s1, j] = await post(A, "@carol one more");
await call(C, "POST", "/api/fs/communities/" + K + "/leave");
ok(!db.prepare("SELECT 1 FROM fs_member_roles WHERE community_id=? AND user_id=?").get(K, uid("carol")) && !db.prepare("SELECT 1 FROM fs_mention_hits WHERE user_id=? AND community_id=?").get(uid("carol"), K), "leaving drops your roles and pings in that server");
[st, j] = await call(A, "DELETE", "/api/fs/communities/" + K);
ok(st === 200 && !db.prepare("SELECT 1 FROM fs_roles WHERE community_id=?").get(K) && !db.prepare("SELECT 1 FROM fs_bans WHERE community_id=?").get(K), "deleting a server removes its roles and bans");

// ---------- CORS: the app's PUT (reactions, giving a role) passes the browser's preflight ----------
{ const r = await W.fetch(new Request("https://x/api/fs/communities/a/members/b/roles/c", { method: "OPTIONS", headers: { Origin: "https://olivercraftboycompany-design.github.io", "Access-Control-Request-Method": "PUT" } }), env, ctx);
  const m = r.headers.get("Access-Control-Allow-Methods") || ""; ok(r.status === 204 && /\bPUT\b/.test(m) && /\bDELETE\b/.test(m) && /\bPATCH\b/.test(m), "CORS preflight allows PUT, PATCH and DELETE (" + m + ")"); }

// ---------- migrations on the 2026-12-27 live schema ----------
for (const withPr49 of [true, false]) {
  const mdb = new DatabaseSync(":memory:");
  mdb.exec(fs.readFileSync(path.join(here, "fixtures", "schema-2026-12-27.sql"), "utf8"));
  mdb.exec("INSERT INTO users (id,username,username_lower,display_name,password_salt,password_hash,pw_v,created_at,updated_at) VALUES ('u1','olduser','olduser','Old','','',-1,1,1)");
  mdb.exec("INSERT INTO fs_communities (id,name,owner_id,member_count,created_at) VALUES ('k1','Old Server','u1',1,1)");
  mdb.exec("INSERT INTO fs_messages (id,channel_id,sender_id,body,created_at) VALUES ('m1','c1','u1','an old message',1)");
  if (withPr49) mdb.exec(fs.readFileSync(path.join(here, "fixtures", "migrate-fellowship-tools-pr49.sql"), "utf8"));
  else mdb.exec(fs.readFileSync(path.join(cf, "migrate-fellowship-v2-pre.sql"), "utf8"));
  let err = null; try { mdb.exec(fs.readFileSync(path.join(cf, "migrate-fellowship-v2.sql"), "utf8")); } catch (e) { err = e; }
  const tag = withPr49 ? " (live: after PR #49's migration)" : " (fresh: pre + v2)";
  ok(!err, "migrate-fellowship-v2.sql runs" + tag + (err ? ": " + err.message : ""));
  ok(mdb.prepare("SELECT body FROM fs_messages WHERE id='m1'").get().body === "an old message" && mdb.prepare("SELECT member_perms FROM fs_communities WHERE id='k1'").get().member_perms === 64, "old rows kept, member_perms defaults to invites" + tag);
  // and the Worker works on the migrated database
  db = mdb; env = makeEnv(mdb);
  const X = await acct("mx" + (withPr49 ? "a" : "b")), Y = await acct("my" + (withPr49 ? "a" : "b"));
  [st, j] = await call(X, "POST", "/api/fs/communities", { name: "Migrated", visibility: "invite" }); const MK = j.id;
  const MC = mdb.prepare("SELECT id FROM fs_channels WHERE community_id=?").get(MK).id;
  [st, j] = await call(X, "POST", "/api/fs/communities/" + MK + "/invites", {}); await call(Y, "POST", "/api/fs/invites/" + j.code + "/join");
  [st, j] = await call(X, "POST", "/api/fs/communities/" + MK + "/channels/" + MC + "/messages", { text: "hello @my" + (withPr49 ? "a" : "b") });
  ok(st === 200 && j.message.mentions.users.length === 1, "mention works on the migrated database" + tag);
  const mm = j.message.id;
  [st, j] = await call(Y, "PUT", "/api/fs/communities/" + MK + "/channels/" + MC + "/message/" + mm + "/reactions/" + encodeURIComponent("🙌")); ok(st === 200, "reaction works" + tag);
  [st, j] = await call(Y, "POST", "/api/fs/communities/" + MK + "/channels/" + MC + "/messages", { text: "re", replyTo: mm }); ok(st === 200 && j.message.replyTo.id === mm, "reply works" + tag);
  [st, j] = await call(X, "POST", "/api/fs/communities/" + MK + "/roles", { name: "Readers", color: "gold", perms: ["invites"] }); ok(st === 200, "roles work" + tag);
  [st, j] = await call(X, "POST", "/api/fs/communities/" + MK + "/members/my" + (withPr49 ? "a" : "b") + "/ban", { reason: "test" }); ok(st === 200, "ban works" + tag);
  [st, j] = await call(X, "POST", "/api/fs/reports", { username: "olduser", reason: "other" }); ok(st === 200, "report works" + tag);
  [st, j] = await call(X, "DELETE", "/api/fs/communities/" + MK + "/channels/" + MC + "/message/" + mm); ok(st === 200, "delete works" + tag);
}

await settle();
fs.unlinkSync(tmp);
console.log((fail ? "FAILED " : "ok ") + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
