/* bibley-move.js - Bibley 10.1 (2026-12-06): Move my account (window.BibleyMove).
   Bibley's accounts, Cloud Sync and Writings move from the Tab server (bibley.sites.tab.bot, retiring after Sunday,
   December 20, 2026) to Bibley's own server on Cloudflare (bibley-server.js). The person types their password once:
     1. sign in to the Tab server (same API as always)            4. set up the same username + password on the new server
     2. read every synced item (/api/sync)                         5. copy the synced items (same cloud times) and the
     3. list their Writings (/api/writings?scope=mine, all pages)     Writings (the new server reads each one from Tab
        and read each one in full (kept for the backup file)          itself with the Tab sign-in, so nothing is forged)
                                                                   6. check the counts match, then switch this device
   Nothing is deleted on Tab. Running it again (another phone, a retry) is safe: the new server merges by newest time.
   Also here: Download my backup (a JSON file: synced items + Writings, from whichever server the account is on, or
   this device's own data when no server answers), Restore from a backup (into an account on the new server), and the
   banner with the countdown that shows while this device is signed in to an account still on Tab.
   Stored: "bibley_move_banner_v1" (when the banner was last closed; device-only, not synced). No native pop-ups:
   bConfirm/bAlert (bibley-dialog.js) and this file's own full-screen sheet (bibley-move.css).
   10.1: other devices switch by themselves. A device still signed in to an account on Tab asks the new server
   (POST /api/migrate/adopt with its Tab sign-in) on startup, when it comes back online and every 30 minutes; once that
   account has moved, the server answers with a new-server sign-in and the device adopts it (same user id, no second merge)
   and shows the welcome screen once (bibley-welcome.js). Not moved yet: the banner stays. Old server down: the banner
   stays and it asks again later. The old server refused the sign-in: it stops asking until the app is opened again.
   Public: window.BibleyMove = { open(), close(), moveFromTab(opts), downloadBackup(), pickRestore(), restoreText(text),
   needsMove(), autoSwitch(), banner: { refresh() } } */
(() => {
  "use strict";
  if (window.BibleyMove) return;
  const S = window.BibleyServer;
  if (!S) return;
  const K_ACC = "bibley_account_v1", K_BAN = "bibley_move_banner_v1";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, ms) => { try { const FX = window.BibleyFX; if (FX && FX.ui && FX.ui.toast) return FX.ui.toast(m, ms); } catch {} try { if (window.bibleyToast) window.bibleyToast(m); } catch {} };
  const acc = () => { try { const a = JSON.parse(localStorage.getItem(K_ACC)); return a && a.token && a.user ? a : null; } catch { return null; } };
  const SY = () => window.BibleySync || null;
  const needsMove = () => { const a = acc(); return !!a && !S.onNew(a); };
  const sv = (d, s) => '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const I = {
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'), x: sv('<path d="M6 6l12 12M18 6L6 18"/>', 16),
    move: sv('<path d="M7 17.5h9.5a3.6 3.6 0 0 0 .5-7.15A5.4 5.4 0 0 0 6.6 9 4.2 4.2 0 0 0 7 17.5z"/><path d="M10 13.5h5M13 11.5l2 2-2 2"/>', 26),
    ok: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16), warn: sv('<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.5v.01"/>', 16),
    down: sv('<path d="M12 4.5v11M7.5 11l4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>', 18), up: sv('<path d="M12 19.5v-11M7.5 13l4.5-4.5 4.5 4.5"/><path d="M5 4.5h14"/>', 18),
    shield: sv('<path d="M12 3.5l7 3v5.5c0 4.2-3 7.4-7 8.5-4-1.1-7-4.3-7-8.5V6.5z"/><path d="M9 12l2.2 2.2L15.5 10"/>', 18)
  };

  /* ---------- network ---------- */
  async function req(base, path, opts) {
    opts = opts || {};
    const h = { "Content-Type": "application/json" }; if (opts.token) h.Authorization = "Bearer " + opts.token;
    let r;
    try { r = await fetch(base + path, { method: opts.method || "GET", headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined, cache: "no-store" }); }
    catch (e) { const err = new Error("offline"); err.offline = true; throw err; }
    let j = null; try { j = await r.json(); } catch {}
    if (!r.ok || !j || j.ok === false) { const err = new Error((j && j.error) || ("Server error " + r.status)); err.status = r.status; err.code = j && j.code; err.data = j; throw err; }
    return j;
  }
  const tab = (path, opts) => req(S.TAB_BASE, path, opts);
  const neu = (path, opts) => req(S.NEW, path, opts);
  async function pool(list, n, fn) { const out = new Array(list.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); } })); return out; }

  /* ---------- reading everything from the Tab server ---------- */
  async function readTab(token, onStep) {
    const pull = await tab("/api/sync", { token });
    const items = pull.items || {};
    onStep && onStep("sync", realKeys(items).length);
    const ids = []; let before = null, guard = 0;
    do {
      const j = await tab("/api/writings?scope=mine&limit=50" + (before ? "&before=" + encodeURIComponent(before) : ""), { token });
      (j.items || []).forEach(w => { if (w && w.id && ids.indexOf(w.id) < 0) ids.push(w.id); });
      before = j.has_more && j.next_before && j.next_before !== before ? j.next_before : null;
    } while (before && ++guard < 200);
    let done = 0;
    const writings = (await pool(ids, 4, async id => { try { const j = await tab("/api/writings/" + encodeURIComponent(id), { token }); done++; onStep && onStep("writings", ids.length, done); return j.writing || j; } catch (e) { if (e.offline) throw e; return null; } })).filter(Boolean);
    return { items, ids, writings };
  }
  const realKeys = items => Object.keys(items).filter(k => items[k] && items[k].value != null);
  function backupObj(user, server, items, writings, note) {
    return { kind: "bibley-backup", format: 1, app: "Bibley", made_at: Date.now(), server, note: note || undefined,
      user: user ? { id: user.id, username: user.username, display_name: user.display_name } : null, sync: items, writings: writings || [] };
  }

  /* ---------- the move ---------- */
  // opts: { username, password, tabToken?, tabUser?, onStep(step, state, info) }. Resolves { token, user, srv:"cf", counts, backup }.
  async function moveFromTab(opts) {
    const step = (k, st, info) => { try { opts.onStep && opts.onStep(k, st, info || {}); } catch {} };
    const username = String(opts.username || "").trim(), password = String(opts.password || "");
    let token = opts.tabToken, user = opts.tabUser;
    step("signin", "run");
    if (!token) {
      try { const r = await tab("/api/auth/login", { method: "POST", body: { username, password } }); token = r.token; user = r.user; }
      catch (e) { step("signin", "fail"); throw kind(e, "tab-signin"); }
    }
    step("signin", "ok", { user });
    step("sync", "run");
    let data;
    try { data = await readTab(token, (k, n, d) => { if (k === "sync") { step("sync", "ok", { n }); step("writings", "run", { n: 0 }); } else step("writings", "run", { n, d }); }); }
    catch (e) { step("sync", "fail"); throw kind(e, "tab-read"); }
    const backup = backupObj(user, "tab", data.items, data.writings);
    lastBackup = backup;
    step("writings", "ok", { n: data.ids.length });
    step("account", "run");
    let moved;
    // 10.2.1: the password only signed in to Tab (above); the new server gets the key made on this device (and the password
    // once more only if the account is already there with its old kind of hash: see BibleyServer.withKey)
    const mv = f => neu("/api/migrate/account", { method: "POST", body: Object.assign({ username, tab_token: token, display_name: user && user.display_name }, f) });
    try { moved = S.withKey ? await S.withKey(username, password, mv) : await mv({ password }); }
    catch (e) { step("account", "fail"); throw kind(e, "new-account"); }
    step("account", "ok");
    step("copy", "run");
    try {
      const keys = Object.keys(data.items);
      for (let i = 0; i < keys.length; i += 40) {
        const part = {}; keys.slice(i, i + 40).forEach(k => { const it = data.items[k]; part[k] = { value: it.value == null ? null : (typeof it.value === "string" ? it.value : JSON.stringify(it.value)), updated_at: it.updated_at }; });
        await neu("/api/sync", { method: "POST", token: moved.token, body: { items: part } });
        step("copy", "run", { d: Math.min(keys.length, i + 40), n: keys.length + data.ids.length });
      }
      for (let i = 0; i < data.ids.length; i += 20) {
        const ids = data.ids.slice(i, i + 20);
        try { await neu("/api/migrate/writings", { method: "POST", token: moved.token, body: { tab_token: token, ids } }); }
        catch (e) {
          if (e.code !== "tab_unreachable") throw e;      // the new server can't reach Tab: send what this phone read (own words only)
          const ws = data.writings.filter(w => ids.indexOf(w.id) >= 0);
          for (let k = 0; k < ws.length; k += 25) await neu("/api/migrate/writings", { method: "POST", token: moved.token, body: { restore: true, writings: ws.slice(k, k + 25) } });
        }
        step("copy", "run", { d: keys.length + Math.min(data.ids.length, i + 20), n: keys.length + data.ids.length });
      }
    } catch (e) { step("copy", "fail"); throw kind(e, "copy"); }
    step("copy", "ok");
    step("check", "run");
    const want = { sync: realKeys(data.items).length, writings: data.ids.length };
    let got;
    try {
      const pull = await neu("/api/sync", { token: moved.token });
      const mine = []; let before = null, guard = 0;
      do { const j = await neu("/api/writings?scope=mine&limit=50" + (before ? "&before=" + encodeURIComponent(before) : ""), { token: moved.token }); (j.items || []).forEach(w => mine.push(w.id)); before = j.has_more ? j.next_before : null; } while (before && ++guard < 200);
      got = { sync: realKeys(pull.items || {}).length, writings: mine.length, missingKeys: realKeys(data.items).filter(k => !(pull.items || {})[k]), missingWritings: data.ids.filter(id => mine.indexOf(id) < 0) };
    } catch (e) { step("check", "fail"); throw kind(e, "check"); }
    if (got.missingKeys.length || got.missingWritings.length) { step("check", "fail", got); const e = new Error("Some things didn't arrive (" + got.missingKeys.length + " synced items, " + got.missingWritings.length + " writings). Nothing was switched; try again."); e.kind = "verify"; throw e; }
    step("check", "ok", { want, got });
    try { await neu("/api/migrate/done", { method: "POST", token: moved.token, body: { sync_keys: want.sync, writings: want.writings } }); } catch {}
    try { if (token !== opts.tabToken) await tab("/api/auth/logout", { method: "POST", token }); } catch {}
    return { token: moved.token, user: moved.user, srv: "cf", counts: want, backup };
  }
  function kind(e, where) {
    if (e && e.kind) return e;
    const out = new Error(e && e.message || String(e)); out.where = where; out.status = e && e.status; out.code = e && e.code;
    if (e && (e.offline || e.code === "tab_unreachable" || (e.status >= 500 && where && where.indexOf("tab") === 0))) out.kind = where && where.indexOf("tab") === 0 || e.code === "tab_unreachable" ? "tab-down" : "offline";
    else if (where === "tab-signin" && e && e.status === 401) out.kind = "tab-password";
    else if (where === "new-account" && e && e.code === "moved_other_password") out.kind = "moved-other";
    else out.kind = "other";
    if (e && e.offline && where && where.indexOf("tab") !== 0 && navigator.onLine === false) out.kind = "offline";
    return out;
  }

  /* ---------- backup + restore ---------- */
  let lastBackup = null;
  function localBackup() {
    const B = SY(), items = {}, lt = (B && B._test && B._test.meta && B._test.meta().lt) || {};
    const keys = B && B._test && B._test.localKeys ? B._test.localKeys() : [];
    keys.forEach(k => { const v = localStorage.getItem(k); if (v != null) items[k] = { value: v, updated_at: lt[k] || Date.now() }; });
    const a = acc();
    return backupObj(a ? a.user : null, "device", items, [], "Made from this device because no server answered. It has everything stored on this device; Writings live on the server and aren't included.");
  }
  async function buildBackup() {
    const a = acc();
    if (a && S.onNew(a)) { try { const j = await neu("/api/backup", { token: a.token }); delete j.ok; return j; } catch (e) { if (!e.offline && e.status !== 0 && !(e.status >= 500)) throw e; } }
    else if (a) { try { const d = await readTab(a.token); return backupObj(a.user, "tab", d.items, d.writings); } catch (e) { if (e.status === 401) throw e; } }
    if (lastBackup) return lastBackup;
    return localBackup();
  }
  function saveFile(obj) {
    const u = obj.user && obj.user.username ? "-" + obj.user.username : "";
    const name = "bibley-backup" + u + "-" + new Date().toISOString().slice(0, 10) + ".json";
    const blob = new Blob([JSON.stringify(obj, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    return name;
  }
  async function downloadBackup(btn) {
    const was = btn && btn.innerHTML; if (btn) { btn.disabled = true; btn.textContent = "Preparing your backup\u2026"; }
    try {
      const b = await buildBackup(), n = realKeys(b.sync || {}).length, w = (b.writings || []).length;
      const name = saveFile(b);
      toast("Saved " + name + " \u00b7 " + n + " items" + (w ? ", " + w + " writings" : ""), 4500);
      return b;
    } catch (e) { toast("Couldn't make the backup: " + String(e && e.message || e).slice(0, 80), 4500); return null; }
    finally { if (btn) { btn.disabled = false; btn.innerHTML = was; } }
  }
  function pickRestore() {
    const f = document.createElement("input"); f.type = "file"; f.accept = "application/json,.json";
    f.onchange = () => { const file = f.files && f.files[0]; if (file) file.text().then(restoreText); };
    f.click();
  }
  async function restoreText(text) {
    let b; try { b = JSON.parse(text); } catch { await bAlert("That file isn't a Bibley backup.", { title: "Can't restore" }); return false; }
    if (!b || b.kind !== "bibley-backup" || typeof b.sync !== "object") { await bAlert("That file isn't a Bibley account backup. (Settings > Data & backup files are restored there instead.)", { title: "Can't restore" }); return false; }
    const a = acc();
    if (!a || !S.onNew(a)) {
      await bAlert("Restoring puts the backup into an account on Bibley's new server. Sign in or create your account in Settings > Account & Cloud Sync first, then restore.", { title: "Sign in first" });
      try { const St = window.BibleySettings; if (St && St.open) St.open("account"); } catch {}
      return false;
    }
    const n = realKeys(b.sync).length, w = (b.writings || []).length;
    if (!(await bConfirm("Add " + n + " synced items" + (w ? " and " + w + " writings" : "") + " from this backup to @" + a.user.username + "? Newer copies already in your account are kept.", { title: "Restore this backup?", okLabel: "Restore" }))) return false;
    try {
      const keys = Object.keys(b.sync).filter(k => /^bibley?_/.test(k));
      const cur = (await neu("/api/sync", { token: a.token })).items || {};
      const push = keys.filter(k => !cur[k] || (b.sync[k].updated_at || 0) > cur[k].updated_at);
      for (let i = 0; i < push.length; i += 40) {
        const part = {}; push.slice(i, i + 40).forEach(k => { const it = b.sync[k]; part[k] = { value: it.value == null ? null : (typeof it.value === "string" ? it.value : JSON.stringify(it.value)), updated_at: it.updated_at }; });
        await neu("/api/sync", { method: "POST", token: a.token, body: { items: part } });
      }
      const ws = b.writings || [];
      for (let i = 0; i < ws.length; i += 25) await neu("/api/migrate/writings", { method: "POST", token: a.token, body: { restore: true, writings: ws.slice(i, i + 25) } });
      const B = SY(); if (B) { try { B._test.meta().user = null; } catch {} B.sync({ reload: true }).catch(() => {}); }
      toast("Restored " + push.length + " items" + (ws.length ? " and " + ws.length + " writings" : "") + " \u2713", 4500);
      if (isOpen()) paint();
      return true;
    } catch (e) { await bAlert(e.offline ? "You're offline. Connect to the internet and try again." : "The restore stopped: " + String(e.message || e).slice(0, 140), { title: "Couldn't restore" }); return false; }
  }

  /* ---------- the screen ---------- */
  let root = null, running = false, view = { steps: null, result: null, error: null };
  const STEPS = [["signin", "Sign in to the old server"], ["sync", "Read your synced data"], ["writings", "Read your Writings"], ["account", "Set up your account on the new server"], ["copy", "Copy everything over"], ["check", "Check everything arrived"], ["switch", "Switch this device"]];
  const isOpen = () => !!(root && root.classList.contains("open"));
  function build() {
    if (root && root.isConnected) return;
    root = document.createElement("section"); root.className = "bmv"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Move my account");
    root.innerHTML = '<header class="bmv-h"><button type="button" class="bmv-hb" data-x aria-label="Back">' + I.back + '</button><div class="bmv-ht">Move my account</div></header><div class="bmv-scroll"><div class="bmv-body"></div></div>';
    document.body.appendChild(root);
    root.querySelector("[data-x]").onclick = () => close();
  }
  function open() {
    build(); if (!running) view = { steps: null, result: null, error: null };
    paint(); root.classList.add("open"); document.documentElement.classList.add("bmv-on");
    try { history.pushState({ bmv: 1 }, ""); } catch {}
  }
  function close(fromPop) {
    if (!root) return; root.classList.remove("open"); document.documentElement.classList.remove("bmv-on"); banner.refresh();
    if (!fromPop) { try { if (history.state && history.state.bmv) history.back(); } catch {} }
  }
  window.addEventListener("popstate", () => { if (isOpen()) close(true); });
  const daysTxt = () => { const d = S.daysLeft(); return d > 1 ? d + " days left" : d === 1 ? "1 day left" : "Last day"; };
  function stepsHtml() {
    if (!view.steps) return "";
    return '<ol class="bmv-steps">' + STEPS.map(([k, t]) => { const s = view.steps[k] || { st: "wait" }; const ic = s.st === "ok" ? I.ok : s.st === "fail" ? I.warn : s.st === "run" ? '<i class="bmv-spin"></i>' : "<i class=\"bmv-dot\"></i>";
      return '<li class="bmv-step ' + s.st + '"><span class="bmv-si">' + ic + '</span><span class="bmv-st">' + esc(t) + (s.note ? "<small>" + esc(s.note) + "</small>" : "") + "</span></li>"; }).join("") + "</ol>";
  }
  function errorHtml(e) {
    const k = e.kind;
    const t = k === "tab-down" ? ["The old server isn't answering right now", "Nothing is lost: your notes and highlights are still on this device. Try again in a little while. If it keeps not answering, download a backup from this device below, then create your account on the new server and restore it."] :
      k === "tab-password" ? ["That password didn't work on the old server", "Type the password you use for Bibley now. The username has to match too."] :
      k === "moved-other" ? ["Your account is already on the new server", "It has a different password there. Sign in with that password in Settings > Account & Cloud Sync."] :
      k === "offline" ? ["You're offline", "Connect to the internet and tap Move my account again. Nothing has changed yet."] :
      k === "verify" ? ["Not everything arrived yet", String(e.message || "")] :
      ["The move stopped", String(e.message || e) + " Nothing was switched, so you can safely try again."];
    return '<div class="bmv-card bmv-err" role="alert"><b>' + esc(t[0]) + "</b><p>" + esc(t[1]) + "</p></div>";
  }
  function paint() {
    if (!root) return;
    const a = acc(), body = root.querySelector(".bmv-body"), moved = a && S.onNew(a);
    let h = "";
    if (view.result) {
      const c = view.result.counts;
      h += '<div class="bmv-card bmv-done"><span class="bmv-big">' + I.ok + '</span><b>All moved</b><p>' + c.sync + " synced item" + (c.sync === 1 ? "" : "s") + " and " + c.writings + " writing" + (c.writings === 1 ? "" : "s") + " are on Bibley's new server, and this device is signed in as @" + esc(view.result.user.username) + ". Your other devices switch by themselves the next time Bibley opens on them.</p>" +
        '<div class="bmv-row"><button type="button" class="fx-btn" data-a="savecopy">' + I.down + 'Save a backup copy</button><button type="button" class="fx-btn primary" data-x2>Done</button></div></div>' + stepsHtml();
    } else if (moved && !running) {
      h += '<div class="bmv-card bmv-done"><span class="bmv-big">' + I.ok + '</span><b>Your account is on the new server</b><p>@' + esc(a.user.username) + " already uses Bibley's own server. There's nothing left to move.</p></div>";
    } else {
      h += '<div class="bmv-hero"><span class="bmv-hic">' + I.move + '</span><h2>Bibley is moving to a new server</h2><p>Your account, Cloud Sync and Writings are moving to Bibley\'s own server. Move before <b>' + esc(S.deadlineText()) + "</b>. It takes about a minute and nothing is lost.</p><span class=\"bmv-pill\">" + esc(daysTxt()) + "</span></div>";
      h += '<form class="bmv-form" autocomplete="on" novalidate><label class="bmv-l">Username<input class="fx-input" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24" value="' + esc(a ? a.user.username : "") + '"' + (a ? " readonly" : "") + '></label>' +
        '<label class="bmv-l">Password<input class="fx-input" name="password" type="password" autocomplete="current-password" maxlength="200" placeholder="Your Bibley password"></label>' +
        '<p class="bmv-fine">' + I.shield + "<span>Your password is used once to sign in to the old server and set up the same account on the new one. Use the same username and password afterwards.</span></p>" +
        '<button type="submit" class="fx-btn primary block bmv-go"' + (running ? " disabled" : "") + ">" + (running ? "Moving\u2026" : "Move my account") + "</button></form>";
      if (view.error) h += errorHtml(view.error);
      h += stepsHtml();
    }
    h += '<div class="bmv-gl">Backup</div><div class="bmv-card bmv-list">' +
      '<button type="button" class="bmv-item" data-a="backup">' + I.down + "<span>Download my backup<small>A file with your synced data and Writings, to keep</small></span></button>" +
      '<button type="button" class="bmv-item" data-a="restore">' + I.up + "<span>Restore from a backup<small>Put a backup file into your account on the new server</small></span></button></div>";
    body.innerHTML = h;
    const f = body.querySelector(".bmv-form"); if (f) f.onsubmit = e => { e.preventDefault(); start(f); };
    body.querySelectorAll("[data-a]").forEach(b => b.onclick = () => { const x = b.dataset.a; if (x === "backup") downloadBackup(b); if (x === "restore") pickRestore(); if (x === "savecopy" && view.result) { saveFile(view.result.backup); toast("Backup saved"); } });
    const d = body.querySelector("[data-x2]"); if (d) d.onclick = () => close();
  }
  async function start(f) {
    if (running) return;
    const username = f.username.value.trim(), password = f.password.value;
    if (!/^[A-Za-z0-9_-]{3,24}$/.test(username)) { view.error = { kind: "other", message: "Type your Bibley username (3-24 letters, numbers, _ or -)." }; paint(); return; }
    if (password.length < 6) { view.error = { kind: "tab-password" }; paint(); return; }
    running = true; view = { steps: {}, result: null, error: null }; paint();
    try { const W = window.BibleyWelcome; if (W && W.prime) W.prime(); } catch {}   // this tap lets the welcome music play later
    const a = acc(), useTok = null;   // always sign in fresh to Tab: it checks the password before the new server gets it
    try {
      const r = await moveFromTab({ username, password, tabToken: useTok, onStep: (k, st, info) => {
        const s = view.steps[k] = { st, note: "" };
        if (k === "sync" && st === "ok") s.note = info.n + " item" + (info.n === 1 ? "" : "s");   // counts items that hold something
        if (k === "writings" && info.n != null) s.note = st === "ok" ? info.n + " writing" + (info.n === 1 ? "" : "s") : info.d ? info.d + " of " + info.n : "";
        if (k === "copy" && info.n) s.note = (info.d || 0) + " of " + info.n;
        if (k === "check" && st === "ok") s.note = "Everything matches";
        paint();
      } });
      view.steps.switch = { st: "run" }; paint();
      const B = SY(); if (B && B.adopt) B.adopt({ token: r.token, user: r.user, srv: "cf" });
      try { if (a && a.token && !S.onNew(a)) tab("/api/auth/logout", { method: "POST", token: a.token }).catch(() => {}); } catch {}
      view.steps.switch = { st: "ok" }; view.result = r; running = false; paint();
      const W = window.BibleyWelcome;
      if (W && W.show && W.show({ user: r.user, how: "move" })) {} else toast("Your account moved to Bibley's new server \u2713", 4000);
    } catch (e) { running = false; view.error = e; paint(); }
  }

  /* ---------- the banner (while this device is signed in to an account still on Tab) ---------- */
  const banner = {
    el: null,
    refresh() {
      const show = !holdBanner && needsMove() && !isOpen() && !(Number(localStorage.getItem(K_BAN) || 0) > Date.now() - 20 * 3600e3) && !document.querySelector(".bwr.open, .snb.open");
      if (!show) { if (this.el) { this.el.remove(); this.el = null; } return; }
      if (this.el && this.el.isConnected) { const p = this.el.querySelector(".bmv-bd"); if (p) p.textContent = daysTxt(); return; }
      const el = this.el = document.createElement("div"); el.className = "bmv-ban"; el.setAttribute("role", "status");
      el.innerHTML = '<span class="bmv-bi">' + I.move.replace('width="26" height="26"', 'width="22" height="22"') + '</span><span class="bmv-bt"><b>Bibley is moving to a new server</b><small>Move your account before ' + esc(S.deadlineText()) + ' \u00b7 <span class="bmv-bd">' + esc(daysTxt()) + '</span></small></span>' +
        '<button type="button" class="fx-btn small primary bmv-bgo">Move my account</button><button type="button" class="bmv-bx" aria-label="Remind me later">' + I.x + "</button>";
      el.querySelector(".bmv-bgo").onclick = () => open();
      el.querySelector(".bmv-bx").onclick = () => { try { localStorage.setItem(K_BAN, String(Date.now())); } catch {} el.remove(); this.el = null; toast("Bibley will remind you tomorrow. Move my account is also in Settings."); };
      document.body.appendChild(el);
    }
  };
  /* ---------- other devices switch by themselves (10.1) ---------- */
  let auto = { busy: false, last: 0, stop: false }, holdBanner = true;   // at startup: ask the server first (up to 4 s), then show the banner
  async function autoSwitch(force) {
    const a = acc();
    if (!a || S.onNew(a) || auto.busy || auto.stop || running) return { state: a && S.onNew(a) ? "moved" : "idle" };
    if (!force && Date.now() - auto.last < 5 * 60e3) return { state: "wait" };
    if (navigator.onLine === false) return { state: "offline" };
    auto.busy = true; auto.last = Date.now();
    try {
      const r = await neu("/api/migrate/adopt", { method: "POST", body: { tab_token: a.token } });
      if (!r.moved || !r.token || !r.user) return { state: "not-moved" };          // not moved yet: the banner stays
      const now = acc(); if (!now || now.token !== a.token) return { state: "changed" };   // signed out / in meanwhile
      const B = SY(); if (B && B.adopt) B.adopt({ token: r.token, user: r.user, srv: "cf" });
      try { tab("/api/auth/logout", { method: "POST", token: a.token }).catch(() => {}); } catch {}
      banner.refresh(); if (isOpen()) paint();
      const W = window.BibleyWelcome;
      if (!(W && W.show && W.show({ user: r.user, how: "auto" }))) toast("Your account is on Bibley's new server now. This device switched by itself \u2713", 4500);
      return { state: "switched" };
    } catch (e) {
      if (e.status === 401 || e.status === 400) auto.stop = true;                   // the old server refused this sign-in: Move my account (password) is the way
      return { state: e.offline || e.code === "tab_unreachable" || e.status >= 500 ? "retry" : "error", error: e.message };   // Tab or the network is down: ask again later
    } finally { auto.busy = false; }
  }
  function boot() {
    Promise.race([autoSwitch(true), new Promise(r => setTimeout(r, 4000))]).then(() => { holdBanner = false; banner.refresh(); });
    window.addEventListener("online", () => autoSwitch(true));
    setInterval(() => autoSwitch(true), 30 * 60e3);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") autoSwitch(false); });
    banner.refresh();
    const B = SY(); if (B && B.on) B.on(() => { banner.refresh(); autoSwitch(false); });
    setInterval(() => banner.refresh(), 60000);
    try { const u = new URLSearchParams(location.search); if (u.get("move") === "1") open(); } catch {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 1200)); else setTimeout(boot, 1200);

  window.BibleyMove = { open, close, isOpen, moveFromTab, downloadBackup, pickRestore, restoreText, needsMove, autoSwitch, banner, _test: { buildBackup, localBackup, readTab } };
})();
