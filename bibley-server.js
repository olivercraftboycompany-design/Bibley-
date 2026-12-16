(() => {
  "use strict";
  if (window.BibleyServer) return;
  const NEW = "https://bibley-api.bibley.workers.dev";
  const TAB = "https://bibley.sites.tab.bot";
  const TAB_BASE = location.origin === TAB ? "" : TAB;
  const DEADLINE = new Date(2026, 11, 20, 23, 59, 59).getTime();
  const onNew = a => !!(a && a.srv === "cf");
  const base = a => onNew(a) ? NEW : TAB_BASE;
  function daysLeft(t) { const d = Math.ceil((DEADLINE - (t || Date.now())) / 864e5); return d < 0 ? 0 : d; }
  function deadlineText() { return "Sunday, December 20"; }
  const KDF_ROUNDS = 100000;
  let memo = null;
  function key(username, password) {
    const lower = String(username || "").trim().toLowerCase(), pw = String(password || "");
    if (memo && memo.u === lower && memo.p === pw) return memo.k;
    const C = window.crypto && window.crypto.subtle;
    if (!C) return Promise.resolve(null);
    const E = new TextEncoder();
    const k = C.importKey("raw", E.encode(pw), "PBKDF2", false, ["deriveBits"])
      .then(m => C.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: E.encode("bibley-v2:" + lower), iterations: KDF_ROUNDS }, m, 256))
      .then(b => { const u = new Uint8Array(b); let s = ""; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); })
      .catch(() => null);
    memo = { u: lower, p: pw, k }; clearTimeout(key.t); key.t = setTimeout(() => { memo = null; }, 60000);
    return k;
  }
  async function withKey(username, password, send, keyF, pwF) {
    keyF = keyF || "key"; pwF = pwF || "password";
    const k = await key(username, password), f = {};
    if (!k) { f[pwF] = password; return send(f); }
    f[keyF] = k; f.kv = 2;
    try { return await send(f); }
    catch (e) { if (!e || e.code !== "upgrade_needed") throw e; f[pwF] = password; return send(f); }
  }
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
