/* bibley-server.js - Bibley 10.1 (2026-12-06): which server an account lives on (window.BibleyServer).
   Accounts, Cloud Sync and Writings moved from the Tab server (https://bibley.sites.tab.bot, retiring after
   Sunday, December 20, 2026) to Bibley's own server on Cloudflare (https://bibley-api.bibley.workers.dev, Worker + D1).
   The account record "bibley_account_v1" {token, user, auto} gets srv: "cf" once it lives on the new server; an
   account saved before 10.1 (no srv) is still on Tab until its owner taps Move my account (bibley-move.js).
   Friends and share links stay on Supabase (bibley-friends.js, bibley-share.js). Load before bibley-sync.js.
   10.2.1 (2026-12-06): passwords are stretched on this device. key(username, password) = base64 of PBKDF2-SHA256
   (100,000 rounds, salt "bibley-v2:" + lowercased username, 32 bytes) and the new server only stores a cheap hash of it,
   so signing in never runs into Cloudflare's free-plan CPU limit. withKey(username, password, send) sends {key, kv:2}; if the
   account still has its old (server-made) hash the server answers "upgrade_needed" and it is sent once more with the password,
   so the server checks it the old way one last time and keeps only the new kind from then on. The Tab server still gets
   the password itself (it never changes). */
(() => {
  "use strict";
  if (window.BibleyServer) return;
  const NEW = "https://bibley-api.bibley.workers.dev";
  const TAB = "https://bibley.sites.tab.bot";
  const TAB_BASE = location.origin === TAB ? "" : TAB;          // the old Tab copy of the app talks to its own origin
  const DEADLINE = new Date(2026, 11, 20, 23, 59, 59).getTime();  // end of Sunday, December 20, 2026 (this device's time)
  const onNew = a => !!(a && a.srv === "cf");
  const base = a => onNew(a) ? NEW : TAB_BASE;
  function daysLeft(t) { const d = Math.ceil((DEADLINE - (t || Date.now())) / 864e5); return d < 0 ? 0 : d; }
  function deadlineText() { return "Sunday, December 20"; }
  // 10.2.1: the sign-in key made on this device (kept for a minute so one sign-in/move doesn't make it twice)
  const KDF_ROUNDS = 100000;   // must match cloudflare/worker.js
  let memo = null;
  function key(username, password) {
    const lower = String(username || "").trim().toLowerCase(), pw = String(password || "");
    if (memo && memo.u === lower && memo.p === pw) return memo.k;
    const C = window.crypto && window.crypto.subtle;
    if (!C) return Promise.resolve(null);                                  // no WebCrypto (not https): the password goes as before
    const E = new TextEncoder();
    const k = C.importKey("raw", E.encode(pw), "PBKDF2", false, ["deriveBits"])
      .then(m => C.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: E.encode("bibley-v2:" + lower), iterations: KDF_ROUNDS }, m, 256))
      .then(b => { const u = new Uint8Array(b); let s = ""; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); })
      .catch(() => null);
    memo = { u: lower, p: pw, k }; clearTimeout(key.t); key.t = setTimeout(() => { memo = null; }, 60000);
    return k;
  }
  // send(fields) -> Promise; fields is {key, kv:2} (or {password} without WebCrypto), and {key, kv:2, password} on the one retry
  async function withKey(username, password, send, keyF, pwF) {
    keyF = keyF || "key"; pwF = pwF || "password";
    const k = await key(username, password), f = {};
    if (!k) { f[pwF] = password; return send(f); }
    f[keyF] = k; f.kv = 2;
    try { return await send(f); }
    catch (e) { if (!e || e.code !== "upgrade_needed") throw e; f[pwF] = password; return send(f); }
  }
  // 10.10.6: the credential sent to the Supabase Friends / share-link function. SCOPED_SOCIAL = true sends a 15-minute token that
  // only says who you are (POST /api/auth/scoped on Bibley's server) instead of the account's session token. It stays false
  // until the Supabase function checks those tokens (docs/PRIVACY-DATA-FLOWS.md); until then the session token is sent, as before.
  const SCOPED_SOCIAL = false;
  let scoped = null;
  async function socialAuth(a) {
    if (!a || !a.token) return null;
    if (!SCOPED_SOCIAL || !onNew(a)) return a.token;
    if (scoped && scoped.u === a.user.id && scoped.exp - 60e3 > Date.now()) return "bsc." + scoped.token;
    const r = await fetch(NEW + "/api/auth/scoped", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + a.token }, body: JSON.stringify({ aud: "social" }), cache: "no-store" });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.token) throw Object.assign(new Error((j && j.error) || "Couldn't sign in to Friends"), { status: r.status });
    scoped = { u: a.user.id, token: j.token, exp: j.exp };
    return "bsc." + j.token;
  }
  window.BibleyServer = { NEW, TAB, TAB_BASE, DEADLINE, base, onNew, daysLeft, deadlineText, key, withKey, KDF_ROUNDS, socialAuth, SCOPED_SOCIAL };
})();
