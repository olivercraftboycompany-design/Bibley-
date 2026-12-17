import fs from "fs"; import path from "path"; import os from "os"; import crypto from "crypto"; import { fileURLToPath, pathToFileURL } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = path.join(os.tmpdir(), "bibley-worker-migrate-" + process.pid + ".mjs");
fs.copyFileSync(path.join(here, "..", "cloudflare", "worker.js"), tmp);
const W = (await import(pathToFileURL(tmp).href)).default;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const ctx = { waitUntil() {} };
function makeDB() {
  const users = new Map(), rl = new Map(), af = new Map();
  const stmt = (sql) => {
    let a = [];
    const o = {
      bind(...v) { a = v; return o; },
      async first() {
        if (/FROM users WHERE username_lower=\?/.test(sql)) return [...users.values()].find((u) => u.username_lower === a[0]) || null;
        if (/FROM users WHERE id=\?/.test(sql)) return users.get(a[0]) || null;
        if (/FROM rate_limits WHERE k=\?/.test(sql)) return rl.get(a[0]) || null;
        if (/FROM auth_failures WHERE k=\?/.test(sql)) return af.get(a[0]) || null;
        return null;
      },
      async run() {
        if (/^INSERT INTO users/.test(sql)) { const [id, username, username_lower, display_name, password_salt, password_hash, pw_v, created_at, updated_at] = a;
          users.set(id, { id, username, username_lower, display_name, password_salt, password_hash, pw_v, created_at, updated_at }); }
        else if (/^UPDATE users SET password_salt=\?, password_hash=\?, pw_v=\?/.test(sql)) { const u = users.get(a[4]); Object.assign(u, { password_salt: a[0], password_hash: a[1], pw_v: a[2] }); }
        else if (/INSERT OR REPLACE INTO rate_limits/.test(sql)) rl.set(a[0], { count: 1, window_start: a[1] });
        else if (/UPDATE rate_limits SET count=count\+1/.test(sql)) rl.get(a[0]).count++;
        else if (/INSERT OR REPLACE INTO auth_failures/.test(sql)) af.set(a[0], { count: 1, window_start: a[1] });
        else if (/UPDATE auth_failures SET count=count\+1/.test(sql)) af.get(a[0]).count++;
        return {};
      },
      async all() { return { results: [] }; }
    };
    return o;
  };
  return { users, DB: { prepare: stmt, batch: async (l) => l.map(() => ({ results: [{ count: 1 }] })) } };
}
async function call(env, p, body, token) {
  const h = { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.9" }; if (token) h.Authorization = "Bearer " + token;
  const r = await W.fetch(new Request("https://x" + p, { method: "POST", headers: h, body: JSON.stringify(body) }), env, ctx);
  return [r.status, await r.json()];
}
const TU = { id: "tab-user-1", username: "Dana", display_name: "Dana", created_at: 1700000000000 }, TK = "a".repeat(64), PW = "hunter22";
const tabCalls = []; let tabUp = true;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, o) => {
  const u = String(url), b = o && o.body ? JSON.parse(o.body) : null; tabCalls.push(u);
  if (!u.startsWith("https://bibley.sites.tab.bot")) throw new Error("unexpected " + u);
  if (!tabUp) throw new Error("down");
  const res = (st, j) => new Response(JSON.stringify(j), { status: st, headers: { "Content-Type": "application/json" } });
  if (u.endsWith("/api/auth/me")) return (o.headers.Authorization === "Bearer " + TK) ? res(200, { ok: true, user: TU, synced_keys: 3 }) : res(401, { ok: false });
  if (u.endsWith("/api/auth/login")) return b.username.toLowerCase() === "dana" && b.password === PW ? res(200, { ok: true, user: TU, token: "b".repeat(64) }) : res(401, { ok: false });
  if (u.endsWith("/api/auth/logout")) return res(200, { ok: true });
  return res(404, {});
};
const D = makeDB(), env = { IP_HASH_SALT: "test-ip-salt", DB: D.DB };
const ckey = crypto.pbkdf2Sync(PW, "bibley-v2:dana", 100000, 32, "sha256").toString("base64");

{ const [st, j] = await call(env, "/api/migrate/account", { username: "Dana", tab_token: TK });
  const u = D.users.get(TU.id);
  ok(st === 200 && j.token && j.user && j.user.id === TU.id, "silent move: no password, tab token only -> account + session");
  ok(u && u.pw_v === 0 && u.password_hash === "", "silent move stores no password (pw_v 0)"); }
{ const [st, j] = await call(env, "/api/migrate/account", { username: "Dana", tab_token: TK });
  ok(st === 200 && j.token, "silent move again (second device) -> session, no password asked"); }
{ const [st] = await call(env, "/api/migrate/account", { username: "Dana", tab_token: "c".repeat(64) }); ok(st === 401, "silent move with a bad tab token refused"); }
{ const [st] = await call(env, "/api/migrate/account", { username: "Other", tab_token: TK }); ok(st === 403, "silent move for a different username refused"); }
{ const [st, j] = await call(env, "/api/auth/login", { username: "Dana", key: ckey, kv: 2 }); ok(st === 409 && j.code === "upgrade_needed", "sign-in with key only on a silent account asks for the password (withKey retries)"); }
{ const [st] = await call(env, "/api/auth/login", { username: "Dana", key: ckey, password: "wrong-pass" }); ok(st === 401 && D.users.get(TU.id).pw_v === 0, "wrong password: still no password stored"); }
{ tabUp = false; const [st, j] = await call(env, "/api/auth/login", { username: "Dana", key: ckey, password: PW }); tabUp = true; ok(st === 503 && j.code === "tab_unreachable", "old server down: sign-in says so, nothing stored"); }
{ const [st, j] = await call(env, "/api/auth/login", { username: "Dana", key: ckey, password: PW }); const u = D.users.get(TU.id);
  ok(st === 200 && j.token && u.pw_v === 2, "first password sign-in checks the old server and stores the password (pw_v 2)"); }
{ const n = tabCalls.length; const [st] = await call(env, "/api/auth/login", { username: "Dana", key: ckey, kv: 2 }); ok(st === 200 && tabCalls.length === n, "after that, key sign-in works without the old server"); }
{ const D2 = makeDB(), env2 = { IP_HASH_SALT: "test-ip-salt", DB: D2.DB };
  const [st] = await call(env2, "/api/migrate/account", { username: "Dana", tab_token: TK, key: ckey, kv: 2 }); ok(st === 200 && D2.users.get(TU.id).pw_v === 2, "older app move with key still stores the password (unchanged)");
  const [st2, j2] = await call(env2, "/api/migrate/account", { username: "Dana", tab_token: TK, password: "abc" }); ok(st2 === 400, "older app move with a short password still refused (unchanged)"); }

globalThis.fetch = realFetch;
fs.unlinkSync(tmp);
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
