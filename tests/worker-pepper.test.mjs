import fs from "fs"; import path from "path"; import os from "os"; import crypto from "crypto"; import { fileURLToPath, pathToFileURL } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = path.join(os.tmpdir(), "bibley-worker-pepper-" + process.pid + ".mjs");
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
async function call(env, p, body) {
  const r = await W.fetch(new Request("https://x" + p, { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.9" }, body: JSON.stringify(body) }), env, ctx);
  return [r.status, await r.json()];
}
const PEPPER = "test-pepper-" + crypto.randomBytes(8).toString("hex");
const D = makeDB(), base = { IP_HASH_SALT: "test-ip-salt", DB: D.DB };

{ const [st, j] = await call(base, "/api/auth/register", { username: "anna", password: "secret123" });
  ok(st === 200 && j.token, "register without pepper works");
  const u = [...D.users.values()][0]; ok(u.pw_v === 2, "no pepper -> pw_v 2 (unchanged behaviour)");
  const [st2] = await call(base, "/api/auth/login", { username: "anna", password: "secret123" }); ok(st2 === 200, "v2 login without pepper");
  const peppered = Object.assign({ PASSWORD_PEPPER: PEPPER }, base);
  const [st3] = await call(peppered, "/api/auth/login", { username: "anna", password: "wrong-one" }); ok(st3 === 401 && u.pw_v === 2, "wrong password: no rehash");
  const old = u.password_hash;
  const [st4] = await call(peppered, "/api/auth/login", { username: "anna", password: "secret123" });
  ok(st4 === 200 && u.pw_v === 3 && u.password_hash !== old, "v2 login with pepper -> rehashed to pw_v 3");
  const [st5] = await call(peppered, "/api/auth/login", { username: "anna", password: "secret123" }); ok(st5 === 200, "v3 login with pepper");
  const [st6] = await call(peppered, "/api/auth/login", { username: "anna", password: "nope-nope" }); ok(st6 === 401, "v3 wrong password refused");
  const [st7] = await call(Object.assign({ PASSWORD_PEPPER: "other-pepper" }, base), "/api/auth/login", { username: "anna", password: "secret123" }); ok(st7 === 401, "v3 hash depends on the pepper");
  const err = console.error; console.error = () => {};
  const [st8, j8] = await call(base, "/api/auth/login", { username: "anna", password: "secret123" }); console.error = err;
  ok(st8 === 503 && j8.code === "not_configured", "v3 user with pepper missing fails closed");
  ok(/^[a-f0-9]{32}$/.test(u.password_salt), "per-user random salt kept"); }

{ const ckey = crypto.pbkdf2Sync("secret123", "bibley-v2:ben", 100000, 32, "sha256").toString("base64");
  const salt = crypto.randomBytes(16), hash = crypto.pbkdf2Sync("secret123", salt, 100000, 32, "sha256").toString("hex");
  D.users.set("u-ben", { id: "u-ben", username: "ben", username_lower: "ben", display_name: "ben", password_salt: salt.toString("hex"), password_hash: hash, pw_v: 1 });
  const peppered = Object.assign({ PASSWORD_PEPPER: PEPPER }, base);
  const [st] = await call(peppered, "/api/auth/login", { username: "ben", password: "secret123" }); ok(st === 200 && D.users.get("u-ben").pw_v === 1, "v1 password login still works");
  const [st2] = await call(peppered, "/api/auth/login", { username: "ben", password: "secret123", key: ckey }); ok(st2 === 200 && D.users.get("u-ben").pw_v === 3, "v1 + client key with pepper -> pw_v 3");
  const [st3] = await call(peppered, "/api/auth/login", { username: "ben", key: ckey }); ok(st3 === 200, "v3 login by client key"); }

{ const [st] = await call(Object.assign({ PASSWORD_PEPPER: PEPPER }, base), "/api/auth/register", { username: "cara", password: "secret123" });
  const u = [...D.users.values()].find((x) => x.username_lower === "cara"); ok(st === 200 && u.pw_v === 3, "register with pepper -> pw_v 3"); }

{ const src = fs.readFileSync(path.join(here, "..", "cloudflare", "worker.js"), "utf8"); ok(!/console\.(log|error)\([^)]*PASSWORD_PEPPER\)/.test(src), "pepper value never logged"); }

fs.unlinkSync(tmp);
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
