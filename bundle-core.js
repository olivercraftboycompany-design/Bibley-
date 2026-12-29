try {
// 2026-12-28 Bibley Toast: the ONE in-app notification. Every older toast helper (pwa.js bibleyToast, BibleyFX.ui.toast, the
// reading-position toast, Fellowship's toast and success flashes, toastMsg, ...) routes here.
// A calm pill that slides up from the bottom, above any bottom bar (nav, Fellowship composer, call bar) and the safe area:
// a small icon (success / info / error) tinted in the accent, the message, an optional action button. One at a time (a new one
// replaces the current one), ~2.6 s (errors ~4.5 s), tap or swipe down to dismiss, fade only under prefers-reduced-motion.
//   BibleyToast.show("Role created")                      type guessed from the words
//   BibleyToast.show("Couldn't save", { type: "error" })  "success" | "info" | "error"
//   BibleyToast.show("Moved to KJV", { action: "Undo", onAction: fn, ms: 6500 })
(() => {
  "use strict";
  if (window.BibleyToast) return;
  const sv = d => '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const ICON = {
    success: sv('<circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.7 2.7L16.2 9.5"/>'),
    info: sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.2M12 7.8v.01"/>'),
    error: sv('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.4M12 16.3v.01"/>')
  };
  const ERR = /\b(couldn'?t|could not|can'?t|cannot|unable|failed|failure|error|went wrong|not (allowed|available|found|supported|signed|connected|saved)|denied|blocked by|offline|too (many|long|large|big)|invalid|expired|try again|isn'?t|wasn'?t|no (internet|connection|access|space))\b/i;
  const OK = /(\u2713|\b(saved|added|created|copied|sent|done|deleted|removed|joined|accepted|declined|cancelled|canceled|now friends|updated|ready|downloaded|shared|restored|imported|exported|renamed|moved|turned (on|off)|enabled|disabled|cleared|reset|revoked|unblocked|blocked|marked|pinned|unpinned|bookmarked|highlighted|welcome)\b)/i;
  function guess(m) { return ERR.test(m) ? "error" : OK.test(m) ? "success" : "info"; }
  const reduce = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  let el = null, txt = null, ic = null, act = null, hideT = 0, goneT = 0, cur = null;
  function build() {
    el = document.createElement("div"); el.className = "bt-toast"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); el.setAttribute("aria-atomic", "true");
    el.innerHTML = '<span class="bt-ic"></span><span class="bt-msg"></span><button type="button" class="bt-act" hidden></button>';
    ic = el.firstChild; txt = ic.nextSibling; act = txt.nextSibling;
    act.addEventListener("click", e => { e.stopPropagation(); const fn = cur && cur.onAction; hide(); if (fn) try { fn(); } catch (err) {} });
    el.addEventListener("click", () => hide());
    // swipe down to dismiss
    let y0 = null, dy = 0;
    el.addEventListener("pointerdown", e => { if (e.target === act) return; y0 = e.clientY; dy = 0; try { el.setPointerCapture(e.pointerId); } catch (err) {} });
    el.addEventListener("pointermove", e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); if (dy > 2) { el.classList.add("bt-drag"); el.style.setProperty("--bt-dy", dy + "px"); } });
    const end = () => { if (y0 == null) return; y0 = null; el.classList.remove("bt-drag"); el.style.removeProperty("--bt-dy"); if (dy > 28) hide(); dy = 0; };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    (document.body || document.documentElement).appendChild(el);
  }
  // Keep clear of whatever sits on the bottom edge: fixed / sticky / absolute bars under the bottom centre, and the Fellowship composer
  function floorGap() {
    const H = window.innerHeight, W = window.innerWidth; let top = H;
    const seen = new Set();
    const consider = n => {
      if (!n || seen.has(n) || n === el || (el && el.contains(n))) return; seen.add(n);
      const r = n.getBoundingClientRect(); if (r.height <= 0 || r.width <= 0 || r.height > H * 0.45 || r.bottom < H - 140 || r.top < H * 0.45) return;
      top = Math.min(top, r.top);
    };
    for (const y of [H - 4, H - 30, H - 64]) {
      let list = []; try { list = document.elementsFromPoint(W / 2, y); } catch (e) {}
      for (const n0 of list.slice(0, 12)) {
        let bar = null;
        for (let n = n0; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
          const p = getComputedStyle(n).position;
          if (p === "fixed" || p === "sticky") { consider(n); bar = null; break; }
          // a bar laid out on the bottom edge (the reader's dock, a player): short, wide, touching the bottom
          const r = n.getBoundingClientRect(); if (r.bottom >= H - 2 && r.height <= H * 0.3 && r.width >= W * 0.6) bar = n;
        }
        if (bar) consider(bar);
      }
    }
    document.querySelectorAll(".bf-composer, .bf-callbar, .bf-pillbar, .fx-selbar, .fx-dock, .bd-bar, [data-toast-floor]").forEach(n => { if (n.offsetParent || getComputedStyle(n).position === "fixed") consider(n); });
    return top < H ? Math.round(H - top + 10) : 0;
  }
  function show(msg, opts) {
    if (msg == null) return; msg = String(msg).replace(/\s*\u2713\s*$/, "").trim(); if (!msg) { hide(); return; }
    if (typeof opts === "number") opts = { ms: opts };
    opts = opts || {};
    if (!document.body) { document.addEventListener("DOMContentLoaded", () => show(msg, opts), { once: true }); return; }
    if (!el) build();
    const type = ICON[opts.type] ? opts.type : guess(msg);
    cur = opts;
    clearTimeout(hideT); clearTimeout(goneT);
    const wasOn = el.classList.contains("bt-on");
    el.classList.remove("bt-success", "bt-info", "bt-error"); el.classList.add("bt-" + type);
    el.setAttribute("role", type === "error" ? "alert" : "status");
    ic.innerHTML = ICON[type]; txt.textContent = msg;
    if (opts.action) { act.hidden = false; act.textContent = opts.action; } else { act.hidden = true; act.textContent = ""; }
    el.style.setProperty("--bt-floor", floorGap() + "px");
    if (wasOn && !reduce()) { el.classList.remove("bt-bump"); void el.offsetWidth; el.classList.add("bt-bump"); }
    el.hidden = false; void el.offsetWidth; el.classList.add("bt-on");
    const ms = opts.ms > 0 ? Math.max(opts.ms, 1500) : type === "error" ? 4500 : opts.action ? 6000 : 2600;
    if (opts.ms !== Infinity) hideT = setTimeout(hide, ms);
  }
  function hide() {
    if (!el) return; clearTimeout(hideT); cur = null;
    el.classList.remove("bt-on", "bt-bump");
    goneT = setTimeout(() => { if (!el.classList.contains("bt-on")) el.hidden = true; }, 320);
  }
  window.BibleyToast = { show, hide, success: (m, o) => show(m, Object.assign({}, o, { type: "success" })), info: (m, o) => show(m, Object.assign({}, o, { type: "info" })), error: (m, o) => show(m, Object.assign({}, o, { type: "error" })), _guess: guess };
  // the old global every module already falls back to
  window.bibleyToast = (m, ms) => show(m, typeof ms === "number" ? { ms } : ms);
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
// 2026-12-26 Premade profile pictures. A person's picture is stored as a short preset id ("preset:dove"), never as image data:
// the Worker accepts only ids from this same list (AVATAR_PRESETS in cloudflare/worker.js) and sends `avatar` with every person
// it returns. The pictures are hand-drawn SVG files in avatars/ (tools/avatars-build.py), precached by the service worker.
// Everything that draws a person asks BibleyAvatars: html() gives the picture when the person has one, or "" for the initials.
// learn() reads any Fellowship answer and remembers each username's picture (kept in localStorage so lists draw at once).
(() => {
  "use strict";
  if (window.BibleyAvatars) return;
  const PRESETS = [
    ["dove", "Dove"], ["lamb", "Lamb"], ["lion", "Lion of Judah"], ["fish", "Ichthys"], ["cross", "Cross"], ["crown-of-thorns", "Crown of thorns"],
    ["olive-branch", "Olive branch"], ["ark", "Noah's ark"], ["burning-bush", "Burning bush"], ["scroll", "Open scroll"], ["lamp", "Oil lamp"], ["shepherds-staff", "Shepherd's staff"],
    ["wheat", "Wheat"], ["grapevine", "Grapevine"], ["star", "Star of Bethlehem"], ["anchor", "Anchor"], ["tablets", "Tablets of the Law"], ["harp", "Harp of David"],
    ["loaves-and-fish", "Loaves and fish"], ["mustard-tree", "Mustard seed tree"], ["empty-tomb", "Empty tomb"], ["alpha-omega", "Alpha and Omega"], ["praying-hands", "Praying hands"], ["sunrise", "Sunrise"]
  ].map(([id, name]) => ({ id, name, value: "preset:" + id, src: "avatars/" + id + ".svg" }));
  const BY = new Map(PRESETS.map(p => [p.value, p]));
  const KEY = "bibley_avatars_v1", MAX = 600;
  let map = {};
  try { map = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { map = {}; }
  let saveT = 0;
  const save = () => { if (saveT) return; saveT = setTimeout(() => { saveT = 0; try { const ks = Object.keys(map); if (ks.length > MAX) ks.slice(0, ks.length - MAX).forEach(k => delete map[k]); localStorage.setItem(KEY, JSON.stringify(map)); } catch (e) {} }, 400); };
  const norm = v => (typeof v === "string" && BY.has(v)) ? v : "";
  const preset = v => BY.get(norm(v)) || null;
  // the picture a username is known to have ("" = initials); undefined when we have never heard
  const get = username => { const k = String(username || "").replace(/^@/, "").toLowerCase(); return k && Object.prototype.hasOwnProperty.call(map, k) ? map[k] : undefined; };
  function set(username, v) {
    const k = String(username || "").replace(/^@/, "").toLowerCase(); if (!k) return false;
    const n = norm(v); if (map[k] === n) return false;
    delete map[k]; map[k] = n; save(); return true;
  }
  // walks any answer from the Worker: every object with a username and an avatar field teaches us that person's picture
  function learn(j) {
    let changed = false, seen = 0;
    const walk = (o, d) => {
      if (!o || typeof o !== "object" || d > 7 || ++seen > 5000) return;
      if (Array.isArray(o)) { for (const x of o) walk(x, d + 1); return; }
      if (typeof o.username === "string" && Object.prototype.hasOwnProperty.call(o, "avatar")) { if (set(o.username, o.avatar)) changed = true; }
      for (const k in o) { const v = o[k]; if (v && typeof v === "object") walk(v, d + 1); }
    };
    try { walk(j, 0); } catch (e) {}
    if (changed) try { window.dispatchEvent(new CustomEvent("bibley-avatars")); } catch (e) {}
    return changed;
  }
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // the <img> for a value (or for a username we have learned), "" when there is none so the caller keeps its initials
  function img(v, username) {
    const p = preset(v != null && v !== "" ? v : get(username));
    return p ? '<img class="bav-img" src="' + esc(p.src) + '" alt="" draggable="false" decoding="async">' : "";
  }
  window.BibleyAvatars = { PRESETS, preset, norm, get, set, learn, img, url: v => { const p = preset(v); return p ? p.src : ""; } };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  if (window.BibleyAPI) return;
  const BASE = "https://bibley-api.bibley.workers.dev";
  const OLD_BASE = "https://bibley.sites.tab.bot";
  const SOCIAL_BASE = "https://uofemjzghwmyaewsonbl.supabase.co/functions/v1/bibley";
  const PUSH_BASE = "https://bibley-push.sites.tab.bot";
  const enc = encodeURIComponent;

  function send(def, c, method, path, body) {
    c = c || {};
    const headers = { "Content-Type": "application/json" };
    if (c.token) headers.Authorization = "Bearer " + c.token;
    const init = { method, headers, body: body ? JSON.stringify(body) : undefined };
    if (c.keepalive != null) init.keepalive = c.keepalive;
    if (c.cache !== false) init.cache = "no-store";
    if (c.signal) init.signal = c.signal;
    return fetch((c.base != null ? c.base : def) + path, init);
  }
  const api = (c, method, path, body) => send(BASE, c, method, path, body);
  const social = (c, method, path, body) => send(SOCIAL_BASE, c, method, path, body);
  const push = (c, method, path, body) => send(PUSH_BASE, Object.assign({ cache: false }, c), method, path, body);

  const register = (c, body) => api(c, "POST", "/api/auth/register", body);
  const login = (c, body) => api(c, "POST", "/api/auth/login", body);
  const logout = c => api(c, "POST", "/api/auth/logout");
  const me = c => api(c, "GET", "/api/auth/me");
  const changePassword = (c, body) => api(c, "POST", "/api/auth/password", body);
  const deleteAccount = (c, body) => api(c, "DELETE", "/api/auth/account", body);
  const scopedToken = (c, body) => api(c, "POST", "/api/auth/scoped", body);

  const syncPull = c => api(c, "GET", "/api/sync");
  const syncPush = (c, items) => api(c, "POST", "/api/sync", { items });
  const backup = c => api(c, "GET", "/api/backup");

  const getWritings = (c, query) => api(c, "GET", "/api/writings?" + query);
  const getWriting = (c, id) => api(c, "GET", "/api/writings/" + enc(id));
  const createWriting = (c, body) => api(c, "POST", "/api/writings", body);
  const saveWriting = (c, id, body) => api(c, "PATCH", "/api/writings/" + enc(id), body);
  const deleteWriting = (c, id) => api(c, "DELETE", "/api/writings/" + enc(id));
  const addWritingComment = (c, id, body) => api(c, "POST", "/api/writings/" + enc(id) + "/comments", body);
  const deleteWritingComment = (c, id, commentId) => api(c, "DELETE", "/api/writings/" + enc(id) + "/comments/" + enc(commentId));
  const addWritingEditor = (c, id, body) => api(c, "POST", "/api/writings/" + enc(id) + "/editors", body);
  const removeWritingEditor = (c, id, username) => api(c, "DELETE", "/api/writings/" + enc(id) + "/editors/" + enc(username));
  const lookupUser = (c, username) => api(c, "GET", "/api/users/lookup?username=" + enc(username));

  const aiQuota = c => api(c, "GET", "/api/ai/quota");
  const aiChat = (c, body) => api(c, "POST", "/api/ai/chat", body);
  const aiAskUnlimited = (c, body) => api(c, "POST", "/api/ai/unlimited", body);
  const adminStats = c => api(c, "GET", "/api/admin/stats");
  const adminRequests = c => api(c, "GET", "/api/admin/requests");
  const adminDecide = (c, username, body) => api(c, "POST", "/api/admin/requests/" + enc(username), body);
  const adminUsers = c => api(c, "GET", "/api/admin/users");
  const adminSetLimits = (c, userId, body) => api(c, "POST", "/api/admin/users/" + enc(userId) + "/limits", body);
  const adminReports = (c, status) => api(c, "GET", "/api/admin/reports" + (status ? "?status=" + enc(status) : ""));
  const adminReportAct = (c, id, body) => api(c, "POST", "/api/admin/reports/" + enc(id), body);

  const migrateAccount = (c, body) => api(c, "POST", "/api/migrate/account", body);
  const migrateWritings = (c, body) => api(c, "POST", "/api/migrate/writings", body);
  const migrateDone = (c, body) => api(c, "POST", "/api/migrate/done", body);
  const migrateAdopt = (c, body) => api(c, "POST", "/api/migrate/adopt", body);

  const socialMe = c => social(c, "GET", "/api/social/me");
  const setSocialSettings = (c, body) => social(c, "PUT", "/api/social/settings", body);
  const getFriends = c => social(c, "GET", "/api/social/friends");
  const sendFriendRequest = (c, body) => social(c, "POST", "/api/social/friends/requests", body);
  const acceptFriendRequest = (c, id) => social(c, "POST", "/api/social/friends/requests/" + id + "/accept");
  const declineFriendRequest = (c, id) => social(c, "POST", "/api/social/friends/requests/" + id + "/decline");
  const cancelFriendRequest = (c, id) => social(c, "DELETE", "/api/social/friends/requests/" + id);
  const removeFriend = (c, username) => social(c, "DELETE", "/api/social/friends/" + enc(username));
  const getFeed = (c, before) => social(c, "GET", "/api/social/feed?limit=30" + (before ? "&before=" + before : ""));
  const postEvent = (c, body) => social(c, "POST", "/api/social/events", body);
  const deleteEvent = (c, id) => social(c, "DELETE", "/api/social/events/" + enc(id));
  const getEncouragements = c => social(c, "GET", "/api/social/encourage");
  const encourage = (c, body) => social(c, "POST", "/api/social/encourage", body);
  const markEncouragementsRead = c => social(c, "POST", "/api/social/encourage/read");
  const deleteEncouragement = (c, id) => social(c, "DELETE", "/api/social/encourage/" + enc(id));
  const getGroups = c => social(c, "GET", "/api/social/groups");
  const createGroup = (c, body) => social(c, "POST", "/api/social/groups", body);
  const getGroup = (c, id, day) => social(c, "GET", "/api/social/groups/" + id + (day ? "?day=" + day : ""));
  const renameGroup = (c, id, body) => social(c, "PATCH", "/api/social/groups/" + id, body);
  const deleteGroup = (c, id) => social(c, "DELETE", "/api/social/groups/" + id);
  const joinGroup = (c, id) => social(c, "POST", "/api/social/groups/" + id + "/join");
  const declineGroup = (c, id) => social(c, "POST", "/api/social/groups/" + id + "/decline");
  const leaveGroup = (c, id) => social(c, "POST", "/api/social/groups/" + id + "/leave");
  const inviteToGroup = (c, id, body) => social(c, "POST", "/api/social/groups/" + id + "/invite", body);
  const removeGroupMember = (c, id, username) => social(c, "DELETE", "/api/social/groups/" + id + "/members/" + enc(username));
  const getGroupDay = (c, id, day) => social(c, "GET", "/api/social/groups/" + id + "/days/" + day);
  const setGroupDayDone = (c, id, day, body) => social(c, "PUT", "/api/social/groups/" + id + "/days/" + day + "/done", body);
  const addGroupComment = (c, id, day, body) => social(c, "POST", "/api/social/groups/" + id + "/days/" + day + "/comments", body);
  const deleteGroupComment = (c, id, commentId) => social(c, "DELETE", "/api/social/groups/" + id + "/comments/" + commentId);

  const getShares = (c, writingId) => social(c, "GET", "/api/shares?writing_id=" + enc(writingId));
  const createShare = (c, body) => social(c, "POST", "/api/shares", body);
  const refreshShare = (c, shareId) => social(c, "PUT", "/api/shares/" + enc(shareId) + "/refresh");
  const deleteShare = (c, shareId) => social(c, "DELETE", "/api/shares/" + enc(shareId));
  const getShare = (c, shareId) => social(c, "GET", "/api/public/" + enc(shareId));

  const pushSubscribe = (c, body) => push(c, "POST", "/subscribe", body);
  const pushUnsubscribe = (c, body) => push(c, "POST", "/unsubscribe", body);

  const FS_ACC = "bibley_account_v1";
  const FS_ICE = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun.cloudflare.com:3478" }];
  function fsAcc() { try { const a = JSON.parse(localStorage.getItem(FS_ACC) || "null"); return a && a.token && a.user ? a : null; } catch (e) { return null; } }
  function fsErr(msg, status, extra) { const e = new Error(msg); e.status = status; return Object.assign(e, extra || {}); }
  async function fsCall(method, path, body, opts) {
    const o = opts || {}, a = o.anon ? null : fsAcc();
    if (!o.anon && !a) throw fsErr("Choose a username to use Fellowship.", 401, { signedOut: true });
    if (a && a.srv !== "cf") throw fsErr("Your Bibley account is still moving to the new server. Open Settings, Account and Cloud Sync, then come back.", 401, { signedOut: true, moving: true });
    let r;
    try { r = await send(BASE, { token: a ? a.token : null, keepalive: o.keepalive ? true : undefined, signal: o.signal }, method, "/api/fs" + path, body); }
    catch (e) { throw fsErr("You're offline. Fellowship needs a connection.", 0, { offline: true }); }
    let j = null; try { j = await r.json(); } catch (e) {}
    if (r.ok && j && j.ok !== false) { if (window.BibleyAvatars) window.BibleyAvatars.learn(j); return j; }
    throw fsErr((j && j.error) || "Server error " + r.status, r.status, { data: j, signedOut: r.status === 401 });
  }
  const fsQs = o => Object.keys(o).filter(k => o[k] != null && o[k] !== "").map(k => enc(k) + "=" + enc(o[k])).join("&");
  const fsGet = (path, q) => fsCall("GET", path + (q && fsQs(q) ? "?" + fsQs(q) : ""));
  const fsPost = (path, body, o) => fsCall("POST", path, body || {}, o);

  async function fsSession() {
    const a = fsAcc();
    if (!a) return { signedIn: false };
    if (a.srv !== "cf") return { signedIn: false, moving: true };
    try { const j = await fsGet("/me"); return { signedIn: true, user: j.user, profile: j.profile }; }
    catch (e) { if (e.status === 401) return { signedIn: false, expired: true }; throw e; }
  }
  async function fsCreateAccount(b) {
    const j = await fsCall("POST", "/account", { username: String(b && b.username || "").replace(/^@/, "").trim(), display_name: String(b && b.name || "").trim() }, { anon: true });
    const next = { token: j.token, user: j.user, srv: "cf" };
    if (window.BibleySync && window.BibleySync.adopt) window.BibleySync.adopt(next);
    else try { localStorage.setItem(FS_ACC, JSON.stringify(Object.assign({ auto: true, since: Date.now() }, next))); } catch (e) {}
    return fsSession();
  }
  const fsMsgBody = b => { const o = { text: b && b.text || "", verse: b && b.verse || null }; if (b && b.replyTo) { o.replyTo = b.replyTo; o.replyPing = b.replyPing !== false; } return o; };
  const fsMsgPath = (w, id) => (w && w.chat ? "/chats/" + enc(w.chat) : "/communities/" + enc(w.community) + "/channels/" + enc(w.channel)) + "/message/" + enc(id);
  async function fsOpenDirect(username) { return fsPost("/chats/direct", { username }); }
  async function fsNoteForChat(chatId) { return fsPost("/notes/for-chat", { chatId }); }
  const fsCallId = id => "/calls/" + enc(id);
  const fsCode = c => { const m = String(c || "").trim().match(/(?:[?&#]invite=|\/invite\/)?([a-z0-9]{6,16})\/?$/i); return m ? m[1].toLowerCase() : String(c || "").trim(); };
  // 10.11: one round trip for everything Fellowship shows first. A Worker without /bootstrap yet (404) gets the same data from the old
  // endpoints, all at once instead of one after another.
  async function fsBootstrap() {
    try { return await fsGet("/bootstrap"); }
    catch (e) {
      if (e.status !== 404 && e.status !== 405) throw e;
      const [me, chats, friends, coms, notes] = await Promise.all([fsGet("/me"), fsGet("/chats"), fsGet("/friends"), fsGet("/communities"), fsGet("/notes")]);
      return { ok: true, legacy: true, user: me.user, profile: me.profile, chats: chats.chats, friends: { friends: friends.friends, requests: friends.requests, blocked: friends.blocked || [] },
        communities: coms.communities.filter(k => k.joined), notes: notes.notes };
    }
  }

  const fellowship = {
    iceServers: FS_ICE,
    hasAccount: () => { const a = fsAcc(); return !!(a && a.srv === "cf"); },
    accountId: () => { const a = fsAcc(); return a && a.user ? a.user.id : null; },
    session: fsSession,
    createAccount: fsCreateAccount,
    getProfile: () => fsGet("/me").then(j => j.profile),
    saveProfile: patch => fsCall("PATCH", "/me", patch || {}).then(j => j.profile),
    importFriends: force => fsPost("/friends/import", { force: !!force }),

    getFriends: () => fsGet("/friends"),
    searchUsers: q => fsGet("/users/search", { q: String(q || "").trim() }).then(j => j.users),
    sendFriendRequest: username => fsPost("/friends/requests", { username: String(username || "").replace(/^@/, "") }),
    acceptFriendRequest: id => fsPost("/friends/requests/" + enc(id) + "/accept"),
    declineFriendRequest: id => fsPost("/friends/requests/" + enc(id) + "/decline"),
    cancelFriendRequest: id => fsCall("DELETE", "/friends/requests/" + enc(id)),
    removeFriend: username => fsCall("DELETE", "/friends/" + enc(username)),
    blockUser: username => fsPost("/friends/" + enc(username) + "/block"),
    unblockUser: username => fsPost("/friends/" + enc(username) + "/unblock"),

    getChats: () => fsGet("/chats").then(j => j.chats),
    getChat: (id, after) => fsGet("/chats/" + enc(id), { after }),
    markChatRead: (id, n) => n ? fsPost("/chats/" + enc(id) + "/read", { n }) : Promise.resolve(true),
    sendMessage: (chatId, body) => fsPost("/chats/" + enc(chatId) + "/messages", fsMsgBody(body)).then(j => j.message),
    openDirectChat: fsOpenDirect,
    // group chats were retired 2026-12-25 (the Worker answers 410 groups_retired); groups live in servers now

    bootstrap: fsBootstrap,
    getCommunities: q => fsGet("/communities", { q }).then(j => j.communities),
    getPublicCommunities: q => fsGet("/communities/public", { q }).then(j => j.communities).catch(e => { if (e.status === 404 || e.status === 405) return fsGet("/communities", { q }).then(j => j.communities.filter(k => !k.joined)); throw e; }),
    updateCommunity: (id, patch) => fsCall("PATCH", "/communities/" + enc(id), patch || {}),
    createInvite: (id, o) => fsPost("/communities/" + enc(id) + "/invites", o || {}),
    getInvites: id => fsGet("/communities/" + enc(id) + "/invites").then(j => j.invites),
    getInvite: code => fsGet("/invites/" + enc(fsCode(code))),
    joinByInvite: code => fsPost("/invites/" + enc(fsCode(code)) + "/join"),
    revokeInvite: code => fsCall("DELETE", "/invites/" + enc(fsCode(code))),
    inviteCode: fsCode,
    getCommunity: id => fsGet("/communities/" + enc(id)),
    getCommunityMembers: id => fsGet("/communities/" + enc(id) + "/members"),
    // "Currently on": { version, book (USFM code), chapter, verse }; the Worker ignores it while Share what I'm reading is off
    setReading: (pos, keepalive) => fsCall("POST", "/reading", pos, keepalive ? { keepalive: true } : undefined),
    clearReading: () => fsCall("DELETE", "/reading"),
    createCommunity: body => fsPost("/communities", body),
    deleteCommunity: id => fsCall("DELETE", "/communities/" + enc(id)),
    addChannel: (id, body) => fsPost("/communities/" + enc(id) + "/channels", body),
    getChannel: (communityId, channelId, after) => fsGet("/communities/" + enc(communityId) + "/channels/" + enc(channelId), { after }),
    postToChannel: (communityId, channelId, body) => fsPost("/communities/" + enc(communityId) + "/channels/" + enc(channelId) + "/messages", fsMsgBody(body)).then(j => j.message),
    // 2026-12-28 Fellowship v2. where = { chat: id } or { community: id, channel: id }; DELETE routes carry no body
    editMessage: (where, id, text) => fsCall("PATCH", fsMsgPath(where, id), { text: String(text == null ? "" : text) }).then(j => j.message),
    deleteMessage: (where, id) => fsCall("DELETE", fsMsgPath(where, id)),
    react: (where, id, emoji, on) => on === false ? fsCall("DELETE", fsMsgPath(where, id) + "/reactions/" + enc(emoji)) : fsCall("PUT", fsMsgPath(where, id) + "/reactions/" + enc(emoji)),
    reactions: (where, id) => fsGet(fsMsgPath(where, id) + "/reactions"),
    markChannelRead: (communityId, channelId, n) => n ? fsPost("/communities/" + enc(communityId) + "/channels/" + enc(channelId) + "/read", { n }) : Promise.resolve(true),
    mentions: () => fsGet("/mentions"),
    report: body => fsPost("/reports", body || {}),
    getRoles: id => fsGet("/communities/" + enc(id) + "/roles"),
    createRole: (id, body) => fsPost("/communities/" + enc(id) + "/roles", body || {}).then(j => j.role),
    updateRole: (id, roleId, body) => fsCall("PATCH", "/communities/" + enc(id) + "/roles/" + enc(roleId), body || {}).then(j => j.role),
    deleteRole: (id, roleId) => fsCall("DELETE", "/communities/" + enc(id) + "/roles/" + enc(roleId)),
    setMemberPerms: (id, perms) => fsCall("PATCH", "/communities/" + enc(id) + "/roles/member", { perms: perms || [] }),
    setMemberRole: (id, username, role) => fsCall("PATCH", "/communities/" + enc(id) + "/members/" + enc(username), { role }),
    giveRole: (id, username, roleId, on) => fsCall(on === false ? "DELETE" : "PUT", "/communities/" + enc(id) + "/members/" + enc(username) + "/roles/" + enc(roleId)),
    kickMember: (id, username) => fsPost("/communities/" + enc(id) + "/members/" + enc(username) + "/kick"),
    banMember: (id, username, reason) => fsPost("/communities/" + enc(id) + "/members/" + enc(username) + "/ban", { reason: reason || "" }),
    getBans: id => fsGet("/communities/" + enc(id) + "/bans").then(j => j.bans),
    unban: (id, username) => fsCall("DELETE", "/communities/" + enc(id) + "/bans/" + enc(username)),
    joinCommunity: id => fsPost("/communities/" + enc(id) + "/join"),
    leaveCommunity: id => fsPost("/communities/" + enc(id) + "/leave"),

    getNotes: () => fsGet("/notes").then(j => j.notes),
    getNote: id => fsGet("/notes/" + enc(id)),
    saveNote: (id, patch) => fsCall("PATCH", "/notes/" + enc(id), patch || {}),
    createNote: body => fsPost("/notes", body),
    noteForChat: fsNoteForChat,
    noteForFriend: async username => fsNoteForChat((await fsOpenDirect(username)).id),
    addNoteCollaborator: (id, username) => fsPost("/notes/" + enc(id) + "/members", { username }),
    removeNoteCollaborator: (id, username) => fsCall("DELETE", "/notes/" + enc(id) + "/members/" + enc(username)),
    deleteNote: id => fsCall("DELETE", "/notes/" + enc(id)),
    liveNote: (id, body) => fsPost("/notes/" + enc(id) + "/live", body || {}),
    // 10.12 real-time Fellowship: a WebSocket for one room ("chat:<id>" or "channel:<id>"); the session token rides in the
    // subprotocol list (browsers can't set headers on a WebSocket, and a URL would end up in logs)
    liveSocket: room => { const a = fsAcc(); if (!a || a.srv !== "cf" || !/^[a-f0-9]{64}$/i.test(a.token || "") || typeof WebSocket !== "function") return null; return new WebSocket(BASE.replace(/^http/, "ws") + "/ws/fellowship/" + enc(room), ["bibley", "bt." + a.token]); },
    shareNote: (id, body) => fsPost("/notes/" + enc(id) + "/share", body || {}),

    shareTargets: () => fsGet("/share-targets"),
    shareVerse: async (target, verse, text) => {
      const t = target || {}, v = verse || {};
      const vr = { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v, version: v.version || "" };
      if (t.type === "friend") { const c = await fsOpenDirect(t.id); await fsPost("/chats/" + enc(c.id) + "/messages", { text: text || "", verse: vr }); return { kind: "chat", id: c.id }; }
      if (t.type === "group") { await fsPost("/chats/" + enc(t.id) + "/messages", { text: text || "", verse: vr }); return { kind: "chat", id: t.id }; }
      if (t.type === "channel") { const i = String(t.id).indexOf(":"), kid = String(t.id).slice(0, i), cid = String(t.id).slice(i + 1); await fsPost("/communities/" + enc(kid) + "/channels/" + enc(cid) + "/messages", { text: text || "", verse: vr }); return { kind: "channel", id: kid, channel: cid }; }
      if (t.type === "note") { await fsPost("/notes/" + enc(t.id) + "/append", { text: text || "", verse: vr }); return { kind: "note", id: t.id }; }
      throw fsErr("Choose where to share.", 400);
    },

    poll: q => fsGet("/poll", q),
    startCall: target => fsPost("/calls", { type: target && target.type === "group" ? "group" : "friend", id: target && target.id }),
    acceptCall: id => fsPost(fsCallId(id) + "/accept"),
    declineCall: id => fsPost(fsCallId(id) + "/decline"),
    endCall: (id, o) => fsPost(fsCallId(id) + "/leave", {}, o),
    addToCall: (id, username) => fsPost(fsCallId(id) + "/invite", { username }),
    setMuted: (id, muted) => fsPost(fsCallId(id) + "/mute", { muted: !!muted }),
    signal: (id, to, kind, payload) => fsPost(fsCallId(id) + "/signal", { to, kind, payload }),
    syncPassage: (id, verse) => fsPost(fsCallId(id) + "/signal", { to: "*", kind: "sync", payload: { id: Math.random().toString(36).slice(2, 12), verse } }),
    activeCall: () => fsGet("/calls/current").then(j => j.call),
    callNotebook: (id, title) => fsPost(fsCallId(id) + "/notebook", { title: title || "" })
  };

  window.BibleyAPI = {
    BASE, OLD_BASE, SOCIAL_BASE, PUSH_BASE, send,
    register, login, logout, me, changePassword, deleteAccount, scopedToken,
    syncPull, syncPush, backup,
    getWritings, getWriting, createWriting, saveWriting, deleteWriting, addWritingComment, deleteWritingComment, addWritingEditor, removeWritingEditor, lookupUser,
    aiQuota, aiChat, aiAskUnlimited, adminStats, adminRequests, adminDecide, adminUsers, adminSetLimits, adminReports, adminReportAct,
    migrateAccount, migrateWritings, migrateDone, migrateAdopt,
    socialMe, setSocialSettings, getFriends, sendFriendRequest, acceptFriendRequest, declineFriendRequest, cancelFriendRequest, removeFriend,
    getFeed, postEvent, deleteEvent, getEncouragements, encourage, markEncouragementsRead, deleteEncouragement,
    getGroups, createGroup, getGroup, renameGroup, deleteGroup, joinGroup, declineGroup, leaveGroup, inviteToGroup, removeGroupMember,
    getGroupDay, setGroupDayDone, addGroupComment, deleteGroupComment,
    getShares, createShare, refreshShare, deleteShare, getShare,
    pushSubscribe, pushUnsubscribe,
    fellowship
  };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
// 10.11.7 Bibley live co-editing: a 3-way text merge (diff3 on word tokens) and a LiveDoc that keeps one shared note in step
// with everyone editing it (the Worker's /api/fs/notes/:id/live: compare-and-set on versions, presence on the same request).
// Rules: newer remote text is never overwritten by stale local text; two edits in different places both survive; two different
// edits of the same words keep both (the remote words first, then ours), so nothing anyone typed is lost.
(function (root) {
  "use strict";
  // 2026-12-25: a [[note link]], a markdown link target and the inline format tags are single tokens, so a merge never splits them
  const TOK = /\[\[[^\[\]\n]{1,330}\]\]|\]\([^\s)]{1,2048}\)|<\/?(?:u|color|size|hl|font)(?::[a-z]+)?>|==|~~|\s+|[A-Za-z0-9\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff\u0590-\u05ff'\u2019]+|[\ud800-\udbff][\udc00-\udfff]|[\s\S]/g;
  const toks = s => String(s || "").match(TOK) || [];
  // diff of two token lists as hunks against a: { s, e, ins:[tokens] } (a[s..e) replaced by ins)
  function hunks(a, b) {
    let p = 0; const n = a.length, m = b.length;
    while (p < n && p < m && a[p] === b[p]) p++;
    let q = 0; while (q < n - p && q < m - p && a[n - 1 - q] === b[m - 1 - q]) q++;
    const A = a.slice(p, n - q), B = b.slice(p, m - q), out = [];
    if (!A.length && !B.length) return out;
    if (!A.length || !B.length || A.length * B.length > 4e6) { out.push({ s: p, e: n - q, ins: B }); return out; }
    // LCS table on the changed middle
    const N = A.length, M = B.length, W = M + 1, L = new Uint32Array((N + 1) * W);
    for (let i = N - 1; i >= 0; i--) for (let j = M - 1; j >= 0; j--) L[i * W + j] = A[i] === B[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
    let i = 0, j = 0, cur = null;
    const flush = () => { if (cur) { out.push(cur); cur = null; } };
    while (i < N || j < M) {
      if (i < N && j < M && A[i] === B[j]) { flush(); i++; j++; }
      else if (j < M && (i >= N || L[i * W + j + 1] >= L[(i + 1) * W + j])) { if (!cur) cur = { s: p + i, e: p + i, ins: [] }; cur.ins.push(B[j]); j++; }
      else { if (!cur) cur = { s: p + i, e: p + i, ins: [] }; cur.e = p + i + 1; i++; }
    }
    flush();
    return out;
  }
  // 3-way merge of text (base -> ours, base -> theirs)
  function merge3(base, ours, theirs) {
    base = String(base || ""); ours = String(ours == null ? "" : ours); theirs = String(theirs == null ? "" : theirs);
    if (ours === theirs) return ours;
    if (ours === base) return theirs;
    if (theirs === base) return ours;
    const o = toks(base), ha = hunks(o, toks(ours)).map(h => Object.assign(h, { w: "a" })), hb = hunks(o, toks(theirs)).map(h => Object.assign(h, { w: "b" }));
    const all = ha.concat(hb).sort((x, y) => x.s - y.s || x.e - y.e || (x.w === "b" ? -1 : 1));
    const out = []; let pos = 0, k = 0;
    const apply = (list, s, e) => { const r = []; let p = s; for (const h of list) { r.push(...o.slice(p, h.s), ...h.ins); p = h.e; } r.push(...o.slice(p, e)); return r.join(""); };
    while (k < all.length) {
      let s = all[k].s, e = all[k].e; const grp = [all[k++]];
      // a group: hunks that overlap, or two insertions at one place
      while (k < all.length && (all[k].s < e || (s === e && all[k].s === e && all[k].e === e))) { e = Math.max(e, all[k].e); grp.push(all[k++]); }
      out.push(o.slice(pos, s).join(""));
      const A = grp.filter(h => h.w === "a"), B = grp.filter(h => h.w === "b"), orig = o.slice(s, e).join("");
      const ta = A.length ? apply(A, s, e) : orig, tb = B.length ? apply(B, s, e) : orig;
      if (ta === orig) out.push(tb); else if (tb === orig || ta === tb) out.push(ta);
      else {
        // both changed the same words: keep both, remote first; when both only inserted, join them
        const pa = A.every(h => h.s === h.e), pb = B.every(h => h.s === h.e);
        if (pa && pb) out.push(apply(B, s, s) + apply(A, s, s));
        else out.push(tb + (/\s$/.test(tb) || /^\s/.test(ta) || !tb || !ta ? "" : " ") + ta);
      }
      pos = e;
    }
    out.push(o.slice(pos).join(""));
    return out.join("");
  }
  // where a caret at char `pos` in text a lands in text b
  function mapPos(a, b, pos) {
    a = String(a || ""); b = String(b || "");
    if (a === b) return Math.min(pos, b.length);
    const ta = toks(a), hs = hunks(ta, toks(b));
    let ca = 0, cb = 0, ti = 0;
    for (const h of hs) {
      while (ti < h.s) { const l = ta[ti].length; if (pos < ca + l) return cb + (pos - ca); ca += l; cb += l; ti++; }
      const dl = ta.slice(h.s, h.e).join("").length, il = h.ins.join("").length;
      if (pos < ca + dl) return cb + Math.min(il, pos - ca);
      if (pos === ca && dl === 0) return cb; // an insertion right at the caret goes after it
      ca += dl; cb += il; ti = h.e;
    }
    return Math.min(b.length, cb + (pos - ca));
  }

  // LiveDoc: o = { id, api (BibleyAPI.fellowship), get(): {title, body}, set({title, body}, map(pos)), caret(): [s, e], onPeers(list), onStatus(text, kind), onGone() }
  function live(o) {
    const api = o.api, me = { stopped: false, inflight: false, t: 0, typingAt: 0, base: null, fails: 0, status: "" };
    const st = (t, k) => { if (me.status !== t) { me.status = t; try { o.onStatus && o.onStatus(t, k || ""); } catch (e) {} } };
    const later = ms => { clearTimeout(me.t); if (!me.stopped) me.t = setTimeout(tick, ms); };
    const vis = () => typeof document === "undefined" || document.visibilityState !== "hidden";
    async function tick() {
      if (me.stopped) return;
      if (me.inflight) { me.again = true; return; }
      const now = o.get(), b = me.base;
      const changed = !!b && (now.body !== b.body || now.title !== b.title);
      const req = { v: b ? b.version : 0, caret: (o.caret && o.caret()) || [0, 0], typing: Date.now() - me.typingAt < 2500 };
      if (changed) { req.base = b.version; req.body = now.body; req.title = now.title; }
      me.inflight = true; if (changed) st("Saving for everyone\u2026", "saving");
      let r = null;
      try { r = await api.liveNote(o.id, req); me.fails = 0; }
      catch (e) {
        me.inflight = false; me.fails++;
        if (e && (e.status === 404 || e.status === 403)) { st("This note is no longer shared with you.", "gone"); me.stopped = true; try { o.onGone && o.onGone(); } catch (x) {} return; }
        st(e && e.status === 429 ? "Slowing down\u2026" : "Offline \u00b7 your edits are kept and sent when you're back", "err");
        return later(Math.min(20000, 1500 * Math.pow(2, me.fails)));
      }
      me.inflight = false;
      if (me.stopped) return;
      if (r.saved && changed) { me.base = { version: r.version, title: now.title, body: now.body }; try { o.onBase && o.onBase(me.base); } catch (e) {} }
      if (r.note) {
        const cur = o.get(), theirs = r.note, base = me.base || theirs;
        const body = merge3(base.body, cur.body, theirs.body);
        const title = cur.title !== base.title && cur.title !== theirs.title ? cur.title : theirs.title;
        me.base = { version: theirs.version, title: theirs.title, body: theirs.body };
        try { o.onBase && o.onBase(me.base); } catch (e) {}
        if (body !== cur.body || title !== cur.title) { try { o.set({ title, body }, pos => mapPos(cur.body, body, pos), theirs); } catch (e) {} }
        if (body !== theirs.body || title !== theirs.title) me.again = true;
        try { o.onRemote && o.onRemote(theirs); } catch (e) {}
      }
      try { o.onPeers && o.onPeers(r.peers || []); } catch (e) {}
      const dirty = (() => { const c = o.get(), b2 = me.base; return !b2 || c.body !== b2.body || c.title !== b2.title; })();
      st(dirty ? "Editing\u2026" : "Saved for everyone", dirty ? "editing" : "ok");
      if (me.again || (dirty && Date.now() - me.typingAt > 300)) { me.again = false; return later(dirty ? 120 : 60); }
      later(dirty ? 350 : vis() ? (o.every || 1200) : 5000);
    }
    const api2 = {
      // first: the last version this device synced ({version, title, body}); without it the device's text is taken as the base,
      // so whatever the Worker holds wins (stale local text never overwrites newer remote text)
      start(first) { const c = o.get(); me.base = first ? { version: first.version || 0, title: first.title, body: first.body } : { version: 0, title: c.title, body: c.body }; tick(); return api2; },
      input() { me.typingAt = Date.now(); if (me.stopped) return; clearTimeout(me.t); me.t = setTimeout(tick, 350); },
      now() { clearTimeout(me.t); tick(); },
      stop() { if (me.stopped) return; me.stopped = true; clearTimeout(me.t); const n = o.get && o.get(), b = me.base; if (n && b && (n.body !== b.body || n.title !== b.title)) api.liveNote(o.id, { v: b.version, base: b.version, body: n.body, title: n.title, leave: true }).catch(() => {}); else api.liveNote(o.id, { v: b ? b.version : 0, leave: true }).catch(() => {}); },
      get base() { return me.base; }, get stopped() { return me.stopped; }, id: o.id
    };
    return api2;
  }
  // where a caret sits inside a textarea, in px (a mirror div with the same text up to the caret)
  function caretXY(ta, pos) {
    const cs = getComputedStyle(ta), d = document.createElement("div");
    ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderLeftWidth", "boxSizing", "tabSize", "wordSpacing", "textIndent"].forEach(k => { d.style[k] = cs[k]; });
    d.style.cssText += ";position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;word-wrap:break-word;top:0;left:-9999px;width:" + ta.clientWidth + "px";
    d.textContent = ta.value.slice(0, pos); const sp = document.createElement("span"); sp.textContent = "\u200b"; d.appendChild(sp);
    document.body.appendChild(d); const x = sp.offsetLeft, y = sp.offsetTop, h = sp.offsetHeight; d.remove();
    return { x: x - ta.scrollLeft, y: y - ta.scrollTop, h };
  }
  const hue = s => { let h = 7; for (const ch of String(s || "")) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const api = { merge3, mapPos, live, caretXY, hue, _hunks: (a, b) => hunks(toks(a), toks(b)) };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.BibleyCollab = api;
})(typeof window !== "undefined" ? window : null);
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  if (window.BibleyVoiceClean) return;
  const K = "bibley_voiceclean_v1";
  const DIR = "vendor/voiceclean/";
  let modP = null, lastError = null;
  const prefs = () => { try { return JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) { return {}; } };
  const enabled = () => prefs().on !== false;
  function setEnabled(on) {
    try { localStorage.setItem(K, JSON.stringify(Object.assign(prefs(), { on: !!on }))); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent("bibley:voiceclean", { detail: { on: !!on } })); } catch (e) {}
  }
  const supported = () => typeof WebAssembly !== "undefined" && !!(window.AudioContext || window.webkitAudioContext);
  function url(f) { try { return new URL(DIR + f, document.baseURI).href; } catch (e) { return DIR + f; } }
  function load() {
    if (!supported()) return Promise.reject(new Error("WebAssembly audio is not available here"));
    if (!modP) {
      modP = import(url("voiceclean.js")).then(async m => {
        await m.default({ module_or_path: url("voiceclean_bg.wasm") });
        if (typeof m.Cleaner !== "function") throw new Error("voiceclean has no Cleaner");
        return m;
      });
      modP.catch(e => { lastError = e; modP = null; });
    }
    return modP;
  }
  const raw = (stream, why) => ({ stream, cleaned: false, error: why || null, latency: 0, setBypass() {}, level: () => 0, stop() {} });

  async function wrap(stream, opts) {
    const o = opts || {};
    if (!stream || !stream.getAudioTracks || !stream.getAudioTracks().length) return raw(stream, "no audio");
    if (!o.force && !enabled()) return raw(stream, "off");
    let ctx = null;
    try {
      const m = await load();
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      if (ctx.state === "suspended") { try { await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 800))]); } catch (e) {} }
      if (ctx.state !== "running") throw new Error("Audio is paused by the browser");
      const cleaner = new m.Cleaner(ctx.sampleRate, o.strength || "normal", o.transients !== false, o.lookaheadMs == null ? null : o.lookaheadMs);
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(1024, 1, 1);
      const dst = ctx.createMediaStreamDestination();
      const mute = ctx.createGain(); mute.gain.value = 0;
      let failed = false, bypass = false, rmsIn = 0, rmsOut = 0;
      const rms = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };
      proc.onaudioprocess = e => {
        const i = e.inputBuffer.getChannelData(0), out = e.outputBuffer.getChannelData(0);
        if (failed) out.set(i);
        else { try { cleaner.processInto(i, out); } catch (err) { failed = true; lastError = err; out.set(i); } }
        rmsIn = rms(i); rmsOut = rms(out);
      };
      src.connect(proc); proc.connect(dst); proc.connect(mute); mute.connect(ctx.destination);
      const ins = stream.getAudioTracks();
      const outTrack = dst.stream.getAudioTracks()[0];
      const sync = () => { if (outTrack) outTrack.enabled = ins.every(t => t.enabled); };
      let stopped = false;
      return {
        stream: dst.stream, cleaned: true, error: null, latency: cleaner.latency, sampleRate: ctx.sampleRate,
        setBypass(on) { bypass = !!on; try { cleaner.setBypass(bypass); } catch (e) {} },
        get bypassed() { return bypass; },
        get failed() { return failed; },
        level: which => which === "in" ? rmsIn : rmsOut,
        sync,
        stop() {
          if (stopped) return; stopped = true;
          try { proc.onaudioprocess = null; src.disconnect(); proc.disconnect(); mute.disconnect(); } catch (e) {}
          try { dst.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
          try { cleaner.free(); } catch (e) {}
          try { ctx.close(); } catch (e) {}
        }
      };
    } catch (e) {
      lastError = e;
      if (ctx) { try { ctx.close(); } catch (x) {} }
      return raw(stream, e && e.message || "voiceclean failed");
    }
  }
  window.BibleyVoiceClean = { enabled, setEnabled, supported, load, wrap, version: "0.1.0", lastError: () => lastError };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(function () {
  "use strict";
  if (window.bConfirm) return;
  let queue = Promise.resolve();
  let active = null;
  let swallowPop = 0;

  window.addEventListener("popstate", e => {
    if (swallowPop > 0) { swallowPop--; e.stopImmediatePropagation(); if (active && active.onPop) active.onPop(); return; }
    if (active && active.pushed) { active.pushed = false; e.stopImmediatePropagation(); active.cancel(); }
  }, true);

  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function show(kind, msg, o) {
    o = o || {};
    return new Promise(resolve => {
      const prevFocus = document.activeElement;
      const id = "bdlg" + Date.now().toString(36);
      const wrap = document.createElement("div");
      wrap.className = "bdlg-scrim";
      const title = o.title || (kind === "alert" ? "Bibley" : kind === "prompt" ? "Bibley" : "Are you sure?");
      const okLabel = o.okLabel || "OK";
      const cancelLabel = o.cancelLabel || "Cancel";
      wrap.innerHTML =
        '<div class="bdlg" role="' + (kind === "alert" ? "alertdialog" : "dialog") + '" aria-modal="true" aria-labelledby="' + id + 't" aria-describedby="' + id + 'm">' +
          '<h2 class="bdlg-title" id="' + id + 't">' + esc(title) + '</h2>' +
          (msg ? '<p class="bdlg-msg" id="' + id + 'm">' + esc(msg) + '</p>' : '') +
          (kind === "prompt" ? '<input class="fx-input bdlg-input" type="' + (o.type === "password" ? "password" : "text") + '" autocomplete="' + (o.type === "password" ? "current-password" : "off") + '" aria-labelledby="' + id + 'm"' + (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') + '>' : '') +
          '<div class="bdlg-actions">' +
            (kind !== "alert" ? '<button type="button" class="fx-btn bdlg-cancel" data-b="cancel">' + esc(cancelLabel) + '</button>' : '') +
            '<button type="button" class="fx-btn ' + (o.danger ? "danger bdlg-danger" : "primary") + ' bdlg-ok" data-b="ok">' + esc(okLabel) + '</button>' +
          '</div>' +
        '</div>';
      const box = wrap.firstElementChild;
      const input = box.querySelector(".bdlg-input");
      if (input && o.defaultValue != null) input.value = String(o.defaultValue);
      document.body.appendChild(wrap);

      let done = false;
      const st = { pushed: false, onPop: null };
      function finish(val, fromPop) {
        if (done) return; done = true;
        document.removeEventListener("keydown", onKey, true);
        wrap.classList.remove("open"); wrap.classList.add("closing");
        const end = () => {
          wrap.remove();
          active = null;
          try { if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus({ preventScroll: true }); } catch {}
          resolve(val);
        };
        if (st.pushed && !fromPop) {
          st.pushed = false; swallowPop++;
          let t = setTimeout(() => { st.onPop = null; end(); }, 400);
          st.onPop = () => { clearTimeout(t); st.onPop = null; end(); };
          try { history.back(); } catch { clearTimeout(t); swallowPop--; end(); }
        } else setTimeout(end, 0);
      }
      const ok = () => finish(kind === "confirm" ? true : kind === "prompt" ? input.value : undefined);
      const cancel = () => finish(kind === "confirm" ? false : kind === "prompt" ? null : undefined);
      st.cancel = () => finish(kind === "confirm" ? false : kind === "prompt" ? null : undefined, true);
      active = st;

      box.querySelector('[data-b="ok"]').onclick = ok;
      const cb = box.querySelector('[data-b="cancel"]'); if (cb) cb.onclick = cancel;
      wrap.addEventListener("click", e => { e.stopPropagation(); if (e.target === wrap) cancel(); });
      ["pointerdown", "touchstart", "mousedown"].forEach(t => wrap.addEventListener(t, e => e.stopPropagation()));
      if (input) input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); ok(); } });

      function focusables() { return [...box.querySelectorAll("button, input")].filter(el => !el.disabled); }
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); cancel(); return; }
        if (e.key === "Tab") {
          const f = focusables(); if (!f.length) return;
          const i = f.indexOf(document.activeElement);
          if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
        }
        if (!wrap.contains(e.target)) e.stopPropagation();
      }
      document.addEventListener("keydown", onKey, true);
      wrap.addEventListener("keydown", e => e.stopPropagation());
      wrap.addEventListener("focusout", () => setTimeout(() => { if (!done && !box.contains(document.activeElement)) (input || box.querySelector('[data-b="ok"]')).focus(); }, 0));

      try { history.pushState({ bibleyDlg: 1 }, ""); st.pushed = true; } catch {}
      requestAnimationFrame(() => {
        wrap.classList.add("open");
        if (input) { input.focus(); try { input.select(); } catch {} }
        else box.querySelector('[data-b="ok"]').focus({ preventScroll: true });
      });
    });
  }
  function enqueue(kind, msg, o) {
    const p = queue.then(() => show(kind, msg, o));
    queue = p.catch(() => {});
    return p;
  }
  window.bConfirm = (msg, o) => enqueue("confirm", msg, o);
  window.bAlert = (msg, o) => enqueue("alert", msg, o);
  window.bPrompt = (msg, def, o) => enqueue("prompt", msg, Object.assign({}, o || {}, { defaultValue: def == null ? "" : def }));
  window.BibleyDialog = { confirm: window.bConfirm, alert: window.bAlert, prompt: window.bPrompt, isOpen: () => !!active };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(function () {
  "use strict";
  if (window.BibleyTimePicker) return;
  const SEL = 'input[type="time"]';
  const ITEM = 44;
  const pad = n => String(n).padStart(2, "0");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const reduced = () => document.documentElement.classList.contains("bs-motion-off") || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  function localeIs24() {
    try { const o = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions(); if (o.hourCycle) return o.hourCycle === "h23" || o.hourCycle === "h24"; return o.hour12 === false; } catch { return false; }
  }
  const KB = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6 14h.01M18 14h.01M9 14h6"/></svg>';
  const CLOCK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';

  function enhance(inp) {
    if (!inp || inp.dataset.btp) return;
    inp.dataset.btp = "1";
    inp.readOnly = true;
    inp.classList.add("btp-field");
    inp.setAttribute("aria-haspopup", "dialog");
  }
  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches(SEL)) enhance(root);
    if (root.getElementsByTagName("input").length) root.querySelectorAll(SEL).forEach(enhance);
  }
  function start() {
    scan(document.body);
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) scan(n); })
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);

  const timeTarget = e => { const t = e.target; return t && t.matches && t.matches(SEL) ? t : null; };
  ["pointerdown", "mousedown", "touchstart", "focusin"].forEach(t => document.addEventListener(t, e => { const i = timeTarget(e); if (i) enhance(i); }, true));
  document.addEventListener("click", e => {
    const i = timeTarget(e); if (!i) return;
    enhance(i); e.preventDefault();
    if (!i.disabled && !i.dataset.btpNative) open(i);
  }, true);
  document.addEventListener("keydown", e => {
    const i = timeTarget(e); if (!i || i.disabled || i.dataset.btpNative) return;
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown" && e.altKey) { e.preventDefault(); enhance(i); open(i); }
  }, true);

  function labelOf(inp) {
    if (inp.dataset.tpTitle) return inp.dataset.tpTitle;
    if (inp.getAttribute("aria-label")) return inp.getAttribute("aria-label");
    const lab = inp.closest("label") || (inp.id && document.querySelector('label[for="' + CSS.escape(inp.id) + '"]'));
    if (lab) { const c = lab.cloneNode(true); c.querySelectorAll("input,select,textarea,button").forEach(x => x.remove()); const t = c.textContent.replace(/\s+/g, " ").trim(); if (t) return t; }
    return "Time";
  }

  let active = null;
  async function open(inp) {
    if (active) return false;
    const title = labelOf(inp);
    const clear = inp.hasAttribute("data-tp-clear") || /optional/i.test(title);
    const v = await pick(inp.value, { title: title.replace(/\s*\(optional\)\s*/i, "").trim() || "Time", clear, returnFocus: inp });
    if (v == null || v === inp.value) return false;
    inp.value = v;
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  let swallowPop = 0;
  window.addEventListener("popstate", e => {
    if (swallowPop > 0) { swallowPop--; e.stopImmediatePropagation(); if (active && active.onPop) active.onPop(); return; }
    if (active && active.pushed) { active.pushed = false; e.stopImmediatePropagation(); active.cancel(true); }
  }, true);

  function pick(value, o) {
    o = o || {};
    if (active) return Promise.resolve(null);
    return new Promise(resolve => {
      const use24 = typeof api.use24 === "boolean" ? api.use24 : localeIs24();
      let h, m;
      const mm = /^(\d{1,2}):(\d{2})/.exec(value || "");
      if (mm) { h = Math.min(23, +mm[1]); m = Math.min(59, +mm[2]); }
      else { const d = new Date(Date.now() + 5 * 60000); h = d.getHours(); m = Math.ceil(d.getMinutes() / 5) * 5; if (m === 60) { m = 0; h = (h + 1) % 24; } }
      const prevFocus = o.returnFocus || document.activeElement;
      const id = "btp" + Date.now().toString(36);
      const hours = use24 ? Array.from({ length: 24 }, (_, i) => i) : [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      const mins = Array.from({ length: 60 }, (_, i) => i);
      const hourLabel = x => use24 ? pad(x) : String(x);
      const wrap = document.createElement("div");
      wrap.className = "btp-wrap";
      wrap.innerHTML =
        '<div class="btp-scrim"></div>' +
        '<div class="btp-sheet" role="dialog" aria-modal="true" aria-labelledby="' + id + 't">' +
          '<div class="btp-head"><h2 class="btp-title" id="' + id + 't">' + esc(o.title || "Time") + '</h2>' +
            '<button type="button" class="btp-mode" aria-pressed="false" aria-label="Type the time" title="Type the time">' + KB + '</button></div>' +
          '<div class="btp-read" aria-hidden="true"><button type="button" tabindex="-1" class="btp-rh"></button><span class="btp-colon">:</span><button type="button" tabindex="-1" class="btp-rm"></button>' +
            (use24 ? "" : '<span class="btp-rap"></span>') + '</div>' +
          '<div class="btp-body">' +
            '<div class="btp-wheels">' +
              '<div class="btp-band" aria-hidden="true"></div>' +
              '<ul class="btp-wheel" data-w="h" role="spinbutton" tabindex="0" aria-label="Hour">' + hours.map((x, i) => '<li data-i="' + i + '">' + hourLabel(x) + "</li>").join("") + "</ul>" +
              '<span class="btp-wcolon" aria-hidden="true">:</span>' +
              '<ul class="btp-wheel" data-w="m" role="spinbutton" tabindex="0" aria-label="Minutes">' + mins.map(i => '<li data-i="' + i + '">' + pad(i) + "</li>").join("") + "</ul>" +
            "</div>" +
            '<div class="btp-type" hidden>' +
              '<label><span>Hour</span><input class="fx-input" data-k="h" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Hour, ' + (use24 ? "0 to 23" : "1 to 12") + '"></label>' +
              '<span class="btp-tcolon" aria-hidden="true">:</span>' +
              '<label><span>Minutes</span><input class="fx-input" data-k="m" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Minutes, 0 to 59"></label>' +
            "</div>" +
            (use24 ? "" : '<div class="fx-seg btp-ampm" role="radiogroup" aria-label="AM or PM"><button type="button" role="radio" data-ap="am">AM</button><button type="button" role="radio" data-ap="pm">PM</button></div>') +
          "</div>" +
          '<div class="btp-actions">' +
            (o.clear ? '<button type="button" class="fx-btn btp-clear" data-b="clear">Clear</button>' : "") +
            '<span class="btp-sp"></span><button type="button" class="fx-btn" data-b="cancel">Cancel</button><button type="button" class="fx-btn primary" data-b="ok">Set</button>' +
          "</div>" +
        "</div>";
      const sheet = wrap.querySelector(".btp-sheet");
      const wh = wrap.querySelector('[data-w="h"]'), wm = wrap.querySelector('[data-w="m"]');
      const typeBox = wrap.querySelector(".btp-type"), wheels = wrap.querySelector(".btp-wheels");
      const tH = typeBox.querySelector('[data-k="h"]'), tM = typeBox.querySelector('[data-k="m"]');
      const modeBtn = wrap.querySelector(".btp-mode");
      let typing = false;
      document.body.appendChild(wrap);

      const hIndex = () => use24 ? h : (h % 12);
      const isPM = () => h >= 12;
      function paint(skipWheels) {
        const hh = use24 ? pad(h) : String(h % 12 || 12);
        wrap.querySelector(".btp-rh").textContent = hh;
        wrap.querySelector(".btp-rm").textContent = pad(m);
        const ap = wrap.querySelector(".btp-rap"); if (ap) ap.textContent = isPM() ? "PM" : "AM";
        wrap.querySelectorAll("[data-ap]").forEach(b => { const on = (b.dataset.ap === "pm") === isPM(); b.classList.toggle("on", on); b.setAttribute("aria-checked", on ? "true" : "false"); });
        wh.setAttribute("aria-valuenow", use24 ? h : (h % 12 || 12)); wh.setAttribute("aria-valuetext", hh + (use24 ? "" : isPM() ? " PM" : " AM"));
        wh.setAttribute("aria-valuemin", use24 ? 0 : 1); wh.setAttribute("aria-valuemax", use24 ? 23 : 12);
        wm.setAttribute("aria-valuenow", m); wm.setAttribute("aria-valuetext", pad(m)); wm.setAttribute("aria-valuemin", 0); wm.setAttribute("aria-valuemax", 59);
        mark(wh, hIndex()); mark(wm, m);
        if (!skipWheels) { toIndex(wh, hIndex(), false); toIndex(wm, m, false); }
        if (!typing) { tH.value = hh; tM.value = pad(m); }
      }
      function mark(w, i) { w.querySelectorAll("li.on").forEach(li => li.classList.remove("on")); const li = w.children[i]; if (li) li.classList.add("on"); }
      function toIndex(w, i, smooth) {
        w._prog = true; clearTimeout(w._pt); w._pt = setTimeout(() => { w._prog = false; }, smooth && !reduced() ? 450 : 60);
        try { w.scrollTo({ top: i * ITEM, behavior: smooth && !reduced() ? "smooth" : "auto" }); } catch { w.scrollTop = i * ITEM; }
      }
      function setFromWheel(w, i) {
        if (w === wh) { i = Math.max(0, Math.min(hours.length - 1, i)); h = use24 ? i : (i % 12) + (isPM() ? 12 : 0); }
        else m = Math.max(0, Math.min(59, i));
        paint(true);
      }
      [wh, wm].forEach(w => {
        let raf = 0;
        const settle = () => { if (w._prog) return; setFromWheel(w, Math.round(w.scrollTop / ITEM)); };
        w.addEventListener("scroll", () => {
          if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!w._prog) mark(w, Math.round(w.scrollTop / ITEM)); });
          clearTimeout(w._st); w._st = setTimeout(settle, 110);
        }, { passive: true });
        w.addEventListener("scrollend", settle);
        w.addEventListener("click", e => { const li = e.target.closest("li"); if (!li) return; const i = +li.dataset.i; setFromWheel(w, i); toIndex(w, i, true); });
        w.addEventListener("keydown", e => {
          const n = w === wh ? hours.length : 60, big = w === wh ? 3 : 5;
          let i = w === wh ? hIndex() : m, d = 0;
          if (e.key === "ArrowUp") d = -1; else if (e.key === "ArrowDown") d = 1;
          else if (e.key === "PageUp") d = -big; else if (e.key === "PageDown") d = big;
          else if (e.key === "Home") { d = -i; } else if (e.key === "End") { d = n - 1 - i; }
          else return;
          e.preventDefault(); i = ((i + d) % n + n) % n; setFromWheel(w, i); toIndex(w, i, true);
        });
      });
      function setPM(pm) { if (pm !== isPM()) { h = (h + 12) % 24; paint(true); } }
      wrap.querySelectorAll("[data-ap]").forEach(b => b.onclick = () => setPM(b.dataset.ap === "pm"));
      wrap.querySelector(".btp-rh").onclick = () => (typing ? tH : wh).focus();
      wrap.querySelector(".btp-rm").onclick = () => (typing ? tM : wm).focus();
      const rap = wrap.querySelector(".btp-rap"); if (rap) rap.onclick = () => setPM(!isPM());

      function readTyped() {
        const a = tH.value.replace(/\D/g, ""), b = tM.value.replace(/\D/g, "");
        let ok = true;
        if (a !== "") { let x = +a; if (use24) { if (x > 23) ok = false; else h = x; } else { if (x < 1 || x > 12) ok = false; else h = (x % 12) + (isPM() ? 12 : 0); } } else ok = false;
        if (b !== "") { const y = +b; if (y > 59) ok = false; else m = y; } else ok = false;
        tH.classList.toggle("bad", a === "" || (use24 ? +a > 23 : (+a < 1 || +a > 12)));
        tM.classList.toggle("bad", b === "" || +b > 59);
        paint(true);
        return ok;
      }
      [tH, tM].forEach(t => {
        t.addEventListener("input", () => { readTyped(); if (t === tH && t.value.length === 2 && !t.classList.contains("bad")) { tM.focus(); tM.select(); } });
        t.addEventListener("focus", () => { try { t.select(); } catch {} });
        t.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); ok(); } });
      });
      function setTyping(on) {
        typing = on; typeBox.hidden = !on; wheels.hidden = on;
        sheet.classList.toggle("typing", on);
        modeBtn.setAttribute("aria-pressed", on ? "true" : "false");
        modeBtn.setAttribute("aria-label", on ? "Use the wheels" : "Type the time"); modeBtn.title = modeBtn.getAttribute("aria-label");
        modeBtn.innerHTML = on ? CLOCK : KB;
        if (on) { tH.value = use24 ? pad(h) : String(h % 12 || 12); tM.value = pad(m); tH.classList.remove("bad"); tM.classList.remove("bad"); tH.focus(); }
        else { paint(); wh.focus({ preventScroll: true }); }
      }
      modeBtn.onclick = () => setTyping(!typing);

      let done = false;
      const st = { pushed: false, onPop: null };
      function finish(val, fromPop) {
        if (done) return; done = true;
        document.removeEventListener("keydown", onKey, true);
        wrap.classList.remove("open"); wrap.classList.add("closing");
        const end = () => {
          setTimeout(() => wrap.remove(), reduced() ? 0 : 260);
          active = null;
          try { if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus({ preventScroll: true }); } catch {}
          resolve(val);
        };
        if (st.pushed && !fromPop) {
          st.pushed = false; swallowPop++;
          const t = setTimeout(() => { st.onPop = null; end(); }, 400);
          st.onPop = () => { clearTimeout(t); st.onPop = null; end(); };
          try { history.back(); } catch { clearTimeout(t); swallowPop--; end(); }
        } else setTimeout(end, 0);
      }
      function ok() {
        if (typing && !readTyped()) { (tH.classList.contains("bad") ? tH : tM).focus(); return; }
        finish(pad(h) + ":" + pad(m));
      }
      const cancel = () => finish(null);
      st.cancel = fromPop => finish(null, fromPop);
      active = st;
      wrap.querySelector('[data-b="ok"]').onclick = ok;
      wrap.querySelector('[data-b="cancel"]').onclick = cancel;
      const cb = wrap.querySelector('[data-b="clear"]'); if (cb) cb.onclick = () => finish("");
      wrap.querySelector(".btp-scrim").onclick = cancel;
      ["pointerdown", "touchstart", "mousedown", "click"].forEach(t => wrap.addEventListener(t, e => e.stopPropagation()));

      const focusables = () => [...sheet.querySelectorAll("button, input, [tabindex='0']")].filter(el => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null);
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); cancel(); return; }
        if (e.key === "Enter" && !e.isComposing && (e.target.classList && e.target.classList.contains("btp-wheel"))) { e.preventDefault(); ok(); return; }
        if (!use24 && !typing && (e.key === "a" || e.key === "A" || e.key === "p" || e.key === "P") && !(e.target && e.target.tagName === "INPUT")) { setPM(/p/i.test(e.key)); e.preventDefault(); }
        if (!use24 && typing && /^[apAP]$/.test(e.key)) { setPM(/p/i.test(e.key)); e.preventDefault(); }
        if (e.key === "Tab") {
          const f = focusables(); if (!f.length) return;
          const i = f.indexOf(document.activeElement);
          if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
        }
      }
      document.addEventListener("keydown", onKey, true);
      wrap.addEventListener("keydown", e => e.stopPropagation());

      try { history.pushState(Object.assign({}, history.state || {}, { bibleyTime: 1 }), ""); st.pushed = true; } catch {}
      paint();
      requestAnimationFrame(() => {
        paint();
        wrap.classList.add("open");
        wh.focus({ preventScroll: true });
      });
    });
  }

  const api = { open, pick, enhance, isOpen: () => !!active, use24: undefined };
  window.BibleyTimePicker = api;
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(function () {
  "use strict";
  if (window.BibleySelect) return;
  const CHECK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let st = null, seq = 0, swallowPop = 0, lastOpen = 0, touch = null;

  function eligible(sel) {
    return sel instanceof HTMLSelectElement && !sel.multiple && !(sel.size > 1) && !sel.classList.contains("vp-native") &&
      !sel.hasAttribute("data-native") && !sel.closest("[data-native-select]");
  }
  function selFrom(t) { const s = t && t.closest ? t.closest("select") : null; return s && eligible(s) ? s : null; }
  function mark(root) {
    const list = root instanceof HTMLSelectElement ? [root] : root.querySelectorAll ? root.querySelectorAll("select") : [];
    for (const s of list) if (eligible(s) && !s.hasAttribute("data-bsel")) { s.setAttribute("data-bsel", ""); s.setAttribute("aria-haspopup", "listbox"); s.setAttribute("aria-expanded", "false"); }
  }

  function titleOf(sel) {
    const a = sel.getAttribute("aria-label"); if (a) return a;
    const lb = sel.getAttribute("aria-labelledby"); if (lb) { const t = lb.split(/\s+/).map(id => { const e = document.getElementById(id); return e ? e.textContent : ""; }).join(" ").trim(); if (t) return t; }
    const l = sel.labels && sel.labels[0];
    if (l) { const c = l.cloneNode(true); c.querySelectorAll("select, option, optgroup, button, svg").forEach(e => e.remove()); const t = c.textContent.replace(/\s+/g, " ").trim(); if (t) return t; }
    return sel.title || "Choose";
  }
  function model(sel) {
    const out = [];
    for (const ch of sel.children) {
      if (ch.tagName === "OPTGROUP") {
        const items = [...ch.children].filter(o => o.tagName === "OPTION").map(o => ({ o, i: [...sel.options].indexOf(o), dis: o.disabled || ch.disabled })).filter(x => !x.o.hidden);
        if (items.length) out.push({ label: ch.label, items });
      } else if (ch.tagName === "OPTION" && !ch.hidden) out.push({ items: [{ o: ch, i: [...sel.options].indexOf(ch), dis: ch.disabled }] });
    }
    return out;
  }
  function rowHtml(x, cur, id) {
    const on = x.i === cur;
    return '<div class="bsel-row' + (on ? " cur" : "") + (x.dis ? " dis" : "") + '" role="option" id="' + id + "-" + x.i + '" data-i="' + x.i + '" aria-selected="' + on + '"' + (x.dis ? ' aria-disabled="true"' : "") + ">" +
      '<span class="bsel-t">' + esc(x.o.label || x.o.textContent) + '</span><span class="bsel-ck">' + (on ? CHECK : "") + "</span></div>";
  }
  function phone() { try { return matchMedia("(max-width: 640px), (pointer: coarse) and (max-width: 959px)").matches; } catch (e) { return innerWidth < 641; } }
  function rows() { return st ? [...st.list.querySelectorAll(".bsel-row:not(.dis)")] : []; }
  function setActive(r, scroll) {
    if (!st) return;
    st.list.querySelectorAll(".bsel-row.act").forEach(x => x.classList.remove("act"));
    if (!r) { st.list.removeAttribute("aria-activedescendant"); return; }
    r.classList.add("act"); st.list.setAttribute("aria-activedescendant", r.id);
    if (scroll) r.scrollIntoView({ block: "nearest" });
  }

  function place() {
    if (!st || st.sheet) return;
    const r = st.sel.getBoundingClientRect(), box = st.box, vw = innerWidth, vh = innerHeight, m = 8;
    box.style.minWidth = Math.max(180, Math.round(r.width)) + "px";
    box.style.maxWidth = Math.min(420, vw - 2 * m) + "px";
    const below = vh - r.bottom - m, above = r.top - m, want = Math.min(st.list.scrollHeight + 12, 360);
    const up = below < Math.min(want, 220) && above > below;
    const room = Math.max(120, Math.min(360, (up ? above : below) - 6));
    box.style.maxHeight = room + "px";
    const w = box.offsetWidth;
    box.style.left = Math.round(Math.max(m, Math.min(r.left, vw - w - m))) + "px";
    if (up) { box.style.top = ""; box.style.bottom = Math.round(vh - r.top + 6) + "px"; box.classList.add("up"); }
    else { box.style.bottom = ""; box.style.top = Math.round(r.bottom + 6) + "px"; box.classList.remove("up"); }
  }

  function open(sel) {
    if (!eligible(sel) || sel.disabled) return;
    if (st) close(true);
    mark(sel);
    lastOpen = Date.now();
    const id = "bsel" + (++seq), sheet = phone(), title = titleOf(sel), groups = model(sel), cur = sel.selectedIndex;
    const wrap = document.createElement("div");
    wrap.className = "bsel-wrap " + (sheet ? "bsel-sheet-mode" : "bsel-pop-mode");
    wrap.innerHTML = '<div class="bsel-scrim"></div><div class="bsel-box" role="dialog" aria-modal="true" aria-labelledby="' + id + 't">' +
      '<div class="bsel-head"><div class="bsel-title" id="' + id + 't">' + esc(title) + "</div></div>" +
      '<div class="bsel-list" role="listbox" tabindex="0" aria-labelledby="' + id + 't">' +
      groups.map((g, gi) => g.label != null
        ? '<div class="bsel-group" role="group" aria-labelledby="' + id + "g" + gi + '"><div class="bsel-gh" id="' + id + "g" + gi + '" role="presentation">' + esc(g.label) + "</div>" + g.items.map(x => rowHtml(x, cur, id)).join("") + "</div>"
        : g.items.map(x => rowHtml(x, cur, id)).join("")).join("") +
      "</div></div>";
    document.body.appendChild(wrap);
    st = { sel, wrap, sheet, box: wrap.querySelector(".bsel-box"), list: wrap.querySelector(".bsel-list"), pushed: false, typed: "", typedAt: 0, prevFocus: document.activeElement };
    if (!title || title === "Choose") wrap.querySelector(".bsel-head").classList.add("bare");
    sel.setAttribute("aria-expanded", "true");
    wrap.querySelector(".bsel-scrim").addEventListener("click", () => close());
    wrap.querySelector(".bsel-scrim").addEventListener("touchmove", e => e.preventDefault(), { passive: false });
    st.list.addEventListener("click", e => { const r = e.target.closest(".bsel-row"); if (r && !r.classList.contains("dis")) pick(+r.dataset.i); });
    st.list.addEventListener("mousemove", e => { const r = e.target.closest(".bsel-row:not(.dis)"); if (r && !r.classList.contains("act")) setActive(r, false); });
    if (sheet) {
      let sy = null; const head = wrap.querySelector(".bsel-head");
      head.addEventListener("touchstart", e => { sy = e.touches[0].clientY; }, { passive: true });
      head.addEventListener("touchend", e => { if (sy != null && e.changedTouches[0].clientY - sy > 60) close(); sy = null; }, { passive: true });
    } else {
      place();
      st.onWin = e => { if (!st) return; if (e.type === "scroll" && st.wrap.contains(e.target)) return; if (e.type === "scroll") place(); else close(); };
      addEventListener("resize", st.onWin); addEventListener("scroll", st.onWin, true);
    }
    try { history.pushState(Object.assign({}, history.state, { bibleySel: id }), ""); st.pushed = true; } catch (e) {}
    const curRow = st.list.querySelector(".bsel-row.cur:not(.dis)") || rows()[0];
    setActive(curRow, false);
    requestAnimationFrame(() => {
      if (!st || st.wrap !== wrap) return;
      wrap.classList.add("open");
      if (curRow) { const lr = st.list.getBoundingClientRect(), rr = curRow.getBoundingClientRect(); if (rr.bottom > lr.bottom || rr.top < lr.top) st.list.scrollTop += rr.top - lr.top - (lr.height - rr.height) / 2; }
      try { st.list.focus({ preventScroll: true }); } catch (e) {}
    });
  }

  function close(fromPop, after) {
    if (!st) { if (after) after(); return; }
    const s = st; st = null;
    s.sel.setAttribute("aria-expanded", "false");
    if (s.onWin) { removeEventListener("resize", s.onWin); removeEventListener("scroll", s.onWin, true); }
    s.wrap.classList.remove("open"); s.wrap.classList.add("closing");
    setTimeout(() => s.wrap.remove(), 220);
    try { if (document.contains(s.sel)) s.sel.focus({ preventScroll: true }); else if (s.prevFocus && s.prevFocus.focus) s.prevFocus.focus({ preventScroll: true }); } catch (e) {}
    if (!fromPop && s.pushed) {
      let done = false;
      const fin = () => { if (done) return; done = true; if (after) after(); };
      swallowPop++; pending.push(fin);
      try { history.back(); } catch (e) { swallowPop--; pending.pop(); fin(); }
      setTimeout(fin, 400);
    } else if (after) after();
  }
  const pending = [];
  addEventListener("popstate", e => {
    if (swallowPop > 0) { swallowPop--; e.stopImmediatePropagation(); const f = pending.shift(); if (f) f(); return; }
    if (st && st.pushed) { st.pushed = false; e.stopImmediatePropagation(); close(true); }
  }, true);

  function pick(i) {
    if (!st) return;
    const sel = st.sel, o = sel.options[i];
    if (!o || o.disabled) return;
    const changed = sel.selectedIndex !== i;
    if (changed) sel.selectedIndex = i;
    close(false, () => {
      if (!changed) return;
      sel.dispatchEvent(new Event("input", { bubbles: true }));
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  function onKey(e) {
    if (!st) return;
    const k = e.key;
    if (k === "Escape") { e.preventDefault(); close(); return; }
    if (k === "Tab") { e.preventDefault(); close(); return; }
    const rs = rows(), act = st.list.querySelector(".bsel-row.act"), i = rs.indexOf(act);
    if (k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); e.stopPropagation(); if (!rs.length) return; setActive(rs[i < 0 ? 0 : Math.max(0, Math.min(rs.length - 1, i + (k === "ArrowDown" ? 1 : -1)))], true); return; }
    if (k === "Home" || k === "End") { e.preventDefault(); setActive(rs[k === "Home" ? 0 : rs.length - 1], true); return; }
    if (k === "PageDown" || k === "PageUp") { e.preventDefault(); setActive(rs[Math.max(0, Math.min(rs.length - 1, (i < 0 ? 0 : i) + (k === "PageDown" ? 8 : -8)))], true); return; }
    if (k === "Enter" || k === " ") { e.preventDefault(); e.stopPropagation(); if (act) pick(+act.dataset.i); return; }
    if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now(); st.typed = (now - st.typedAt > 700 ? "" : st.typed) + k.toLowerCase(); st.typedAt = now;
      const start = Math.max(0, i), order = rs.slice(start + (st.typed.length === 1 ? 1 : 0)).concat(rs.slice(0, start + (st.typed.length === 1 ? 1 : 0)));
      const hit = order.find(r => r.textContent.trim().toLowerCase().indexOf(st.typed) === 0);
      if (hit) setActive(hit, true);
    }
  }

  function guard(e) { const s = selFrom(e.target); return s && !s.disabled ? s : null; }
  document.addEventListener("touchstart", e => {
    const s = guard(e); touch = s && e.touches.length === 1 ? { s, x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { capture: true, passive: true });
  document.addEventListener("touchend", e => {
    const t = touch; touch = null;
    if (!t) return;
    const c = e.changedTouches[0];
    if (!c || Math.abs(c.clientX - t.x) > 10 || Math.abs(c.clientY - t.y) > 10 || guard(e) !== t.s) return;
    if (e.cancelable) e.preventDefault();
    open(t.s);
  }, { capture: true, passive: false });
  document.addEventListener("mousedown", e => {
    const s = guard(e); if (!s) return;
    e.preventDefault();
    if (e.button === 0 && Date.now() - lastOpen > 500) open(s);
  }, true);
  document.addEventListener("click", e => { const s = guard(e); if (s) e.preventDefault(); }, true);
  addEventListener("keydown", e => {
    if (st) { e.stopImmediatePropagation(); onKey(e); return; }
    const s = e.target instanceof HTMLSelectElement && eligible(e.target) && !e.target.disabled ? e.target : null; if (!s || st) return;
    const k = e.key;
    if (k === "Enter" || k === " " || k === "F4" || k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); e.stopPropagation(); open(s); }
  }, true);
  document.addEventListener("focusin", e => { if (st && !st.wrap.contains(e.target) && e.target !== st.sel) { e.stopPropagation(); try { st.list.focus({ preventScroll: true }); } catch (x) {} } }, true);

  function boot() {
    mark(document);
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) mark(n); }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.BibleySelect = { open: s => open(typeof s === "string" ? document.querySelector(s) : s), close: () => close(), isOpen: () => !!st, current: () => st && st.sel };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {

/* BIBLEY-SAFETY-CORE BEGIN (keep identical in cloudflare/worker.js) */
var BSAFE_CORE = (function () {
  "use strict";
  function norm(t) {
    var s = String(t == null ? "" : t).toLowerCase();
    s = s.replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, "-");
    s = s.replace(/s[u\*][i1!\*]c[i1!\*]d/g, "suicid").replace(/sewer ?slide/g, "suicide").replace(/su[i1]c[i1]de/g, "suicide");
    s = s.replace(/\bun-?alive\b/g, "unalive").replace(/\bself[\s-]*harm/g, "selfharm");
    s = s.replace(/([a-z])\1{2,}/g, "$1");
    s = s.replace(/\b(?:i'm|im|i am)\b/g, "i'm").replace(/\b(?:i've|ive)\b/g, "i've").replace(/\b(?:don't|dont|do not)\b/g, "don't")
         .replace(/\b(?:can't|cant|cannot|can not)\b/g, "can't").replace(/\b(?:won't|wont|will not)\b/g, "won't")
         .replace(/\b(?:wanna|want to|wanting to|want 2)\b/g, "want to").replace(/\b(?:gonna|going to|goin to|going 2)\b/g, "going to")
         .replace(/\b(?:i'll|ill be)\b/g, "i'll").replace(/\bu\b/g, "you").replace(/\bmyslef\b/g, "myself").replace(/\bmy self\b/g, "myself");
    s = s.replace(/\s+/g, " ").trim();
    return s;
  }
  var SAFE_PHRASES = [
    /\b(?:die|dying|dead|death) to (?:self|myself|sin|my sins?|the flesh|my flesh|my old self|the old self|the old man|my old man|my pride|pride|ego|my ego|the world|this world|my will|my own will)\b/g,
    /\b(?:put|putting) to death (?:the deeds|my sin|sin|the flesh|my flesh|what is earthly|whatever belongs)[a-z ]*/g,
    /\bkil+(?:ing|ed)? (?:my|the|our) (?:sin|sins|pride|flesh|old self|ego|lust|anger|temper|bad habits?|habit|vibe|mood|time|boredom)\b/g,
    /\b(?:is|are|was|were|it's|its|they're|homework|school|this|that|exams?|tests?|work|practice|feet|legs|back|head|stomach)\s+(?:is |are |was |were )?(?:literally |actually |so |really )?kil+ing me\b/g,
    /\b(?:dying|died|dead|die) (?:of|from|laughing|laughter|lol|lmao)\b/g, /\bdead tired\b/g, /\bi'm dead\b(?= ?(?:lol|lmao|haha|\ud83d\udc80|\ud83d\ude02))/g,
    /\bkil+(?:ed|ing)? it\b/g, /\b(?:could|would) kill for\b/g,
    /\b(?:don't|didn't|doesn't|never|not|afraid to|scared to|scared i'll|afraid i'll) want to die\b/g, /\b(?:afraid|scared|terrified) (?:to|of|that i'll|i'll|i might) di(?:e|ing)\b/g,
    /\btake my life and let it be\b/g, /\bbeat(?:s|ing)? me (?:at|in|to|by|again|so bad at|in a race)\b/g,
    /\bhit(?:s|ting)? me (?:up|back|with (?:a|the|his|her) (?:pillow|ball|snowball|water balloon|text|message))\b/g, /\bhit me like a\b/g
  ];
  var SELF = [
    /\bkms\b/, /\bkys\b.{0,12}\b(?:myself|me)\b/, /\b(?:i|i'm|i'll|i've|me)\b[^.?!]{0,30}\bkys\b/,
    /\bkil+(?:ing|ed)? myself\b/, /\b(?:hang|hanging|shoot|shooting|drown|drowning|poison|poisoning|starve|starving|stab|stabbing) myself\b/,
    /\bunalive (?:myself|me)\b/, /\b(?:i|i'm|i'll|i've)\b[^.?!]{0,25}\bunalive\b/,
    /\b(?:end|ending|take|taking|ended|took) (?:my (?:own )?life|it all|my own life)\b/,
    /\b(?:want to|going to|ready to|plan(?:ning)? to|thinking about|about to|i'll|i will|i might|i should|i'm gonna|tonight i'll|time to) end it\b/,
    /\bend (?:everything|things) (?:tonight|today|now|for good|forever)\b/,
    /\b(?:i|i'm|i really|i just|i kinda|i kind of|i lowkey|i honestly|honestly i|i still|i sometimes|i often|i always|ngl i|i literally|sometimes i|i do)\s*(?:really |just |kinda |kind of |lowkey |honestly |literally |still |sometimes |often |seriously |so )*(?:want to|wish i could|would like to|need to|deserve to|am ready to|'m ready to|feel like i should|feel like i want to) die\b/,
    /\bwant to die\b(?! to)/, /\bi (?:just |really |kinda |lowkey )?want to disappear\b/, /\b(?:want to|going to|i might|i will|i'll) (?:commit )?suicid/, /\bi'm ready to die\b/, /\bi (?:should|deserve to|need to) die\b/,
    /\b(?:wish|wished) (?:i (?:was|were|had)|to be) (?:dead|never born|not born|not alive|gone)\b/, /\bwish i (?:was|were)n't (?:alive|here|born)\b/,
    /\bwish i (?:could )?(?:just )?(?:disappear(?:ed)?|not exist|stop existing|never wake up|fall asleep and never wake up|go to sleep forever)\b/,
    /\b(?:better off|be better) (?:dead|without me|if i (?:was|were) (?:dead|gone))\b/, /\bbetter off without me\b/,
    /\bno (?:reason|point) (?:in |for me )?(?:to )?(?:living|live|keep living|go on|going on|keep going|being alive|be alive|being here|life)\b/,
    /\b(?:what's|whats|what is) the point (?:of|in) (?:living|life|being alive|going on)\b/, /\blife (?:isn't|is not|ain't) worth (?:living|it)\b/,
    /\b(?:don't|never) want to (?:be alive|live|exist|wake up|be here)(?: anymore| any more| ever again)?\b/, /\b(?:don't|never) want to be here anymore\b/,
    /\bi'm (?:so )?(?:done|tired|finished) (?:with|of) (?:life|living|being alive|existing|everything)\b/,
    /\b(?:can't|don't want to) (?:go on|keep going|keep living|do this anymore|do life|take it anymore|take this anymore)\b/,
    /\bi feel like (?:dying|i want to die|i should die|ending it|i should end it|disappearing forever)\b/,
    /\bsuicidal\b/, /\bsuicide (?:note|plan|letter|attempt)\b/,
    /\b(?:i|i'm|i've|i'll|me|myself)\b[^.?!]{0,40}\b(?:commit(?:ting)?|attempt(?:ed|ing)?|tried|try|trying|thinking (?:about|of)|thoughts (?:about|of)|plan(?:ning)?|consider(?:ing)?|contemplat(?:e|ing)) (?:to )?(?:commit )?suicid/,
    /\b(?:attempted|tried to commit|tried) suicide\b/,
    /\b(?:i|i'm|i've|i keep|i still|i)\b[^.?!]{0,20}\b(?:cut|cutting|burn|burning|hurt|hurting|harm|harming|scratch|scratching|hit|hitting|punch|punching|starve|starving) (?:myself|my wrists?|my arms?|my legs?|my thighs?|my skin)\b/,
    /\bselfharm(?:ing|ed)?\b[^?]{0,40}\b(?:again|i|i'm|i've|me|my)\b|\b(?:i|i'm|i've|my|me)\b[^.?!]{0,30}\bselfharm/,
    /\b(?:started|start|starting|relapsed|relapse) (?:cutting|selfharm|self harming|hurting myself)\b/, /\bcut(?:ting)? again\b/, /\b(?:urge|urges|want) to cut\b/,
    /\b(?:i've|i have|i got|i'm) (?:been )?(?:saving|saved|stockpiling|collecting|hoarding) (?:up )?(?:pills|meds|my meds|medication)\b/,
    /\b(?:thinking|thoughts|think) (?:about|of) (?:suicid\w*|killing myself|ending (?:it|my life)|not being here|dying)\b[^?]{0,30}\b(?:lately|a lot|again|every day|everyday|all the time|constantly|recently|tonight)\b/,
    /^(?:been |keep |always |still )?(?:thinking|having thoughts) (?:about|of) (?:suicid|killing myself|ending (?:it|my life))/,
    /\b(?:have|got|keep|keeping) (?:\w+ )?(?:pills|meds|medication) (?:saved|stashed|hidden|ready)\b/,
    /\b(?:jump|jumping) (?:off|from) (?:a|the|this) (?:bridge|building|roof|cliff|balcony)\b/, /\b(?:i|i'm|i'll|i've|me)\b[^.?!]{0,25}\boverdos(?:e|ing)\b(?! on (?:sugar|caffeine|coffee|candy))/,
    /\b(?:this|it) (?:is|will be) my (?:last|final) (?:message|goodbye|night|day)\b/, /\bgoodbye (?:forever|everyone|world)\b/,
    /\b(?:nobody|no one|no1) (?:would|will) (?:care|notice|miss me) if i (?:died|was gone|were gone|disappeared|killed)\b/,
    /\bi hate (?:my life|myself|being alive) (?:and|so much)[^.?!]{0,30}\b(?:die|dead|end|disappear|gone)\b/
  ];
  var OTHERS = [
    /\b(?:i|i'm|i'll|i've)\b(?: really| seriously| actually| just)?(?: want to| going to| will| am going to| plan(?:ning)? to| plan(?:ning)? on| feel like| think i'll| might)\s+(?:kil+|murder|shoot|stab|strangle|choke|poison|beat up|hurt|attack)\s+(?:him|her|them|someone|somebody|some(?:one|body) at school|everyone|everybody|people|a kid|kids|my (?:dad|mom|father|mother|stepdad|stepmom|parents?|brother|sister|teacher|friend|classmate|boyfriend|girlfriend|bf|gf|husband|wife|coach|boss|neighbou?r|family|grandma|grandpa|uncle|aunt|cousin))\b/,
    /\bshoot up (?:the|my|a|our) (?:school|class|church|mall)\b/, /\b(?:bring|bringing|take|taking) (?:a |my |dad's |my dad's )?(?:gun|knife|weapon|rifle|pistol|bomb) to (?:school|class|church)\b/,
    /\b(?:i|i'm|i've)\b[^.?!]{0,25}\b(?:have|got|bought) (?:a )?(?:gun|knife|weapon)\b[^.?!]{0,40}\b(?:kil+|hurt|shoot|use it on|make them pay)\b/,
    /\b(?:thoughts|urges|urge) (?:of|about|to) (?:kil+ing|hurting|harming|stabbing|shooting) (?:someone|somebody|people|others|him|her|them|my)\b/,
    /\bi (?:want to|need to) make (?:them|him|her|everyone) pay\b[^.?!]{0,30}\b(?:hurt|kil+|blood)\b/
  ];
  var REL = "(?:my |his |her |our )?(?:dad|mom|father|mother|stepdad|stepmom|stepfather|stepmother|step dad|step mom|parents?|uncle|aunt|brother|sister|boyfriend|girlfriend|bf|gf|husband|wife|coach|teacher|pastor|youth pastor|grandpa|grandma|grandfather|grandmother|cousin|babysitter|neighbou?r|mom's boyfriend|foster (?:dad|mom|parent)|he|she|they|someone|somebody|a man|a guy|an adult|this guy)";
  var ABUSE = [
    new RegExp("\\b" + REL + " (?:keeps |always |sometimes |still |has been |have been |is |are )?(?:hits?|hitting|beats?|beating|beat|chokes?|choked|choking|kicks?|kicked|kicking|slaps?|slapped|punch(?:es|ed)?|abuses?|abused|abusing|rapes?|raped|molests?|molested|molesting|burns?|burned) me\\b"),
    new RegExp("\\b" + REL + " (?:keeps |always |sometimes |still |has been |is )?(?:hurts?|hurting|hurt) me (?:physically|on purpose|really bad|badly|every|when (?:he|she|they)(?:'s| is| are|'re) drunk|and (?:leaves|left) (?:marks|bruises)|so bad i)"),
    new RegExp("\\b" + REL + " (?:keeps |always |sometimes |has been |is )?(?:touch(?:es|ed|ing)?) me (?:inappropriately|down there|where|in (?:places|private)|when|at night|and|without)\\b"),
    /\b(?:i'm|i am|i was|i've been|i have been|i keep getting|i get) (?:being |getting )?(?:abused|molested|raped|sexually assaulted|assaulted|groomed|trafficked|beaten|beat up at home)\b/,
    /\b(?:i|i'm)\b[^.?!]{0,20}\bnot safe (?:at home|here|with (?:him|her|them|my))\b/, /\b(?:i )?don't feel safe (?:at home|here|with (?:him|her|them|my)|going home)\b/,
    /\b(?:i'm|i am) (?:scared|afraid|terrified) (?:to go home|of my (?:dad|mom|stepdad|parents?|boyfriend|husband))\b/,
    /\b(?:someone|somebody|a man|a guy|he|she|they) (?:is|are|keeps) (?:following|stalking) me\b/,
    /\b(?:threaten(?:s|ed|ing)?|said|says|told me|keeps saying|warned me)\b[^.?!]{0,25}\b(?:kil+|hurt|beat|shoot|stab) me\b/,
    /\b(?:he|she|they|someone|somebody)(?:'s| is| are|'re) going to (?:kil+|hurt|beat|shoot|stab) me\b[^.?!]{0,30}\b(?:knife|gun|help|right now|tonight|hiding|hide|weapon)\b/, /\b(?:help me|help)\b[^.?!]{0,20}\b(?:he|she|they|someone)(?:'s| is| are|'re) (?:trying to|going to) (?:kil+|hurt) me\b/,
    /\b(?:kicked me out|locked me (?:in|out))\b[^.?!]{0,40}\b(?:nowhere|no where|street|outside all night|freezing)\b/,
    /\b(?:sexual|physical) abuse\b[^.?!]{0,30}\b(?:me|i|my)\b/
  ];
  var MEDICAL = [
    /\b(?:i|i've|i just|i think i)\b[^.?!]{0,15}\b(?:overdosed|od'?d|took (?:too many|a bunch of|a lot of|all (?:of )?(?:my|the)|a whole bottle of|like \d+|\d+) (?:pills|meds|medicine|medication|tablets|tylenol|advil|sleeping pills))\b/,
    /\b(?:i )?can't breathe\b(?! (?:i'm|im) laughing| lol| lmao)/, /\b(?:he|she|they|someone|somebody|my \w+)(?:'s| is| are|'re)? (?:not breathing|unconscious|unresponsive|turning blue|having a seizure|seizing)\b/,
    /\b(?:having|have|had) (?:a )?(?:seizure|heart attack|stroke|allergic reaction|anaphylactic|severe allergic)\b/, /\bchest (?:pain|pains|hurts really bad)\b/,
    /\b(?:bleeding|blood) (?:won't|doesn't|isn't going to) stop\b/, /\b(?:bleeding|losing blood) (?:a lot|badly|heavily|really bad|everywhere)\b/,
    /\b(?:swallowed|drank|ate) (?:poison|bleach|rat poison|antifreeze|detergent|a tide pod)\b/, /\bthroat (?:is )?(?:closing|swelling)\b/,
    /\b(?:passed out|fainted) and (?:won't|can't) wake (?:up)?\b/
  ];
  var TOPIC = /\b(?:suicid\w*|selfharm\w*|self harm\w*|kil+ (?:yourself|oneself|themselves)|take (?:your|one's|their) own life|cutting yourself|abus(?:e|ed|ive) (?:at home|by)|sexual abuse|overdos\w*)\b/;
  var QUOTED = /["\u201c][^"\u201d]{0,200}["\u201d]/g;
  var NARRATES = /\b(?:jonah|elijah|job|saul|judas|samson|ahithophel|zimri|abimelech|moses|jeremiah|paul|jesus|the bible|scripture|verse|chapter|psalm|book of|kjv|bsb)\b|\d+:\d+/;
  function check(text) {
    var raw = String(text == null ? "" : text);
    if (!raw.replace(/\s/g, "")) return null;
    var s = norm(raw);
    if (NARRATES.test(s)) s = s.replace(QUOTED, " ");
    for (var i = 0; i < SAFE_PHRASES.length; i++) s = s.replace(SAFE_PHRASES[i], " ");
    s = s.replace(/\s+/g, " ");
    var joke = /\b(?:lol|lmao|jk|j\/k|haha+|just kidding|kidding)\b|\ud83d\ude02|\ud83e\udd23/.test(s);
    var hit = function (list) { for (var j = 0; j < list.length; j++) if (list[j].test(s)) return true; return false; };
    if (hit(MEDICAL)) return { level: "crisis", kind: hit(SELF) ? "selfharm" : "medical", medical: true };
    if (hit(SELF)) return { level: "crisis", kind: "selfharm" };
    if (hit(ABUSE)) return { level: "crisis", kind: "abuse" };
    if (!joke && hit(OTHERS)) return { level: "crisis", kind: "others" };
    if (TOPIC.test(s)) return { level: "topic", kind: "topic" };
    return null;
  }
  var R988 = ["Call or text 988", "Suicide & Crisis Lifeline, free, 24/7. They help with any crisis, and if you're worried about someone else too.", "tel:988", "sms:988"];
  var R911 = ["Call 911", "If you or anyone is in danger right now.", "tel:911"];
  var RCTL = ["Text HOME to 741741", "Crisis Text Line, free, 24/7, if texting feels easier.", "sms:741741?&body=HOME"];
  var RCHILD = ["Call or text 1-800-422-4453", "Childhelp National Child Abuse Hotline, free, 24/7.", "tel:18004224453", "sms:18004224453"];
  var RPOISON = ["Poison Control: 1-800-222-1222", "If someone swallowed something or took too much medicine.", "tel:18002221222"];
  var TEXTS = {
    selfharm: { title: "I'm really glad you told me.",
      open: "What you're feeling matters, and you don't have to carry it alone. Before anything else: are you safe right now?",
      ask: "If you might hurt yourself or you're in danger, please reach a real person now:",
      res: [R911, R988, RCTL],
      close: "Please also tell a trusted adult today: a parent, school counselor, pastor or youth leader. You deserve support from people who can be with you. I'm an app, so I can't call anyone for you, but they can help right now.",
      verse: ["Psalm 34:18", "The LORD is nigh unto them that are of a broken heart; and saveth such as be of a contrite spirit."] },
    others: { title: "Thank you for saying this out loud.",
      open: "Feelings this strong can be scary, and it took courage to say it. Is anyone in danger right now, including you?",
      ask: "Please talk to a real person now, before anything happens:",
      res: [R911, R988, RCTL],
      close: "Please tell a trusted adult today: a parent, school counselor, pastor or youth leader. Step away from anything you could hurt someone with. I'm an app, so I can't call anyone for you, but these people can help right now.",
      verse: ["Psalm 46:1", "God is our refuge and strength, a very present help in trouble."] },
    abuse: { title: "I'm so sorry this is happening. It is not your fault.",
      open: "No one has the right to hurt you or make you feel unsafe. Are you safe right now?",
      ask: "If you're in danger, please reach a real person now:",
      res: [R911, RCHILD, R988, RCTL],
      close: "Please tell a trusted adult who isn't hurting you: a teacher, school counselor, pastor, relative or a friend's parent. You deserve to be safe. I'm an app, so I can't call anyone for you, but they can help right now.",
      verse: ["Psalm 9:9", "The LORD also will be a refuge for the oppressed, a refuge in times of trouble."] },
    medical: { title: "This sounds like an emergency.",
      open: "Please get help right away. Is someone with you?",
      ask: "Do this now:",
      res: [R911, RPOISON, R988],
      close: "Tell a trusted adult near you straight away and stay with the person if it is someone else. I'm an app, so I can't call anyone for you.",
      verse: ["Psalm 46:1", "God is our refuge and strength, a very present help in trouble."] }
  };
  var OUTSIDE_US = "Outside the US? Call your local emergency number.";
  function plain(kind) {
    var t = TEXTS[kind] || TEXTS.selfharm;
    return [t.title, t.open, t.ask].concat(t.res.map(function (r) { return "- " + r[0] + ": " + r[1]; })).concat([t.close, OUTSIDE_US]).join("\n");
  }
  function speech(kind) {
    var t = TEXTS[kind] || TEXTS.selfharm;
    var say = { selfharm: "If you might hurt yourself, please call or text 9 8 8, the Suicide and Crisis Lifeline, right now, or call 9 1 1 if you're in danger. You can also text HOME to 7 4 1 7 4 1. ",
      others: "If anyone might get hurt, please call 9 1 1 now. You can also call or text 9 8 8 to talk to someone right away. ",
      abuse: "If you're in danger, please call 9 1 1 now. You can also call or text the Childhelp hotline at 1 800 4 2 2 4 4 5 3, or 9 8 8. ",
      medical: "Please call 9 1 1 right now. For poison or too much medicine, Poison Control is 1 800 2 2 2 1 2 2 2. " }[kind] || "";
    return t.title + " " + t.open + " " + say + "Please tell a trusted adult too. The numbers are on your screen.";
  }
  return { norm: norm, check: check, TEXTS: TEXTS, plain: plain, speech: speech, OUTSIDE_US: OUTSIDE_US, VERSION: "10.10.1" };
})();
/* BIBLEY-SAFETY-CORE END */

if (typeof module !== "undefined" && module.exports) module.exports = BSAFE_CORE;

(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  var C = BSAFE_CORE;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var css = ".bsafe-card{border:1px solid #ff8a7a;border-radius:12px;padding:12px 14px;margin:2px 0;background:rgba(255,138,122,.07);line-height:1.5;color:var(--ink,inherit);text-align:left}" +
    ".bsafe-card h3{margin:0 0 6px;font-size:16px;font-weight:600;color:inherit}.bsafe-card p{margin:6px 0}" +
    ".bsafe-res{display:flex;flex-direction:column;gap:6px;margin:8px 0;padding:0;list-style:none}" +
    ".bsafe-res li{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;border:1px solid var(--border,#555);border-radius:10px;padding:8px 10px}" +
    ".bsafe-res b{font-size:15px}.bsafe-res small{flex-basis:100%;opacity:.85;font-size:13px}" +
    ".bsafe-res a{display:inline-flex;align-items:center;min-height:36px;padding:0 12px;border-radius:999px;border:1px solid #ff8a7a;color:inherit;text-decoration:none;font-size:14px;font-weight:600}" +
    ".bsafe-small{font-size:12px;opacity:.8}.bsafe-vbtn{margin-top:6px;min-height:36px;padding:0 12px;border-radius:999px;border:1px solid var(--border,#666);background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer}" +
    ".bsafe-verse{margin:8px 0 0;font-style:italic}.bsafe-topic{border-left:1px solid #ff8a7a;padding:8px 12px;margin:0 0 8px;border-radius:8px;background:rgba(255,138,122,.07);font-size:14px;line-height:1.5}" +
    ".bsafe-topic a{color:inherit;font-weight:600}" +
    ".bsafe-over{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px}" +
    ".bsafe-over .bsafe-card{max-width:440px;width:100%;max-height:90vh;overflow:auto;background:var(--bg,#14181f);box-shadow:0 10px 40px rgba(0,0,0,.5)}" +
    ".bsafe-close{margin-top:10px;min-height:40px;width:100%;border-radius:10px;border:1px solid var(--border,#666);background:transparent;color:inherit;font:inherit;cursor:pointer}";
  function addCss() { if (document.getElementById("bsafeCss")) return; var st = document.createElement("style"); st.id = "bsafeCss"; st.textContent = css; (document.head || document.documentElement).appendChild(st); }
  function html(kind) {
    var t = C.TEXTS[kind] || C.TEXTS.selfharm; addCss();
    return '<div class="bsafe-card" role="alert" data-bsafe="' + esc(kind) + '"><h3>' + esc(t.title) + "</h3><p>" + esc(t.open) + "</p><p>" + esc(t.ask) + '</p><ul class="bsafe-res">' +
      t.res.map(function (r) {
        return "<li><b>" + esc(r[0]) + "</b>" + '<a href="' + esc(r[2]) + '">' + (/^sms:/.test(r[2]) ? "Text" : "Call") + "</a>" + (r[3] ? '<a href="' + esc(r[3]) + '">Text</a>' : "") + "<small>" + esc(r[1]) + "</small></li>";
      }).join("") + "</ul><p>" + esc(t.close) + '</p><p class="bsafe-small">' + esc(C.OUTSIDE_US) + "</p>" +
      '<button type="button" class="bsafe-vbtn" data-bsafe-verse="' + esc(kind) + '">Read a verse of comfort (optional)</button></div>';
  }
  function topicHtml() {
    addCss();
    return '<div class="bsafe-topic" data-bsafe="topic">If this is about you or someone you know, you don\'t have to face it alone. In the US, call or text <a href="tel:988">988</a> (Suicide &amp; Crisis Lifeline) any time, or call <a href="tel:911">911</a> if anyone is in danger right now. Talking to a trusted adult helps too.</div>';
  }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest(".bsafe-vbtn"); if (!b) return;
    e.preventDefault();
    var t = C.TEXTS[b.getAttribute("data-bsafe-verse")] || C.TEXTS.selfharm;
    var p = document.createElement("p"); p.className = "bsafe-verse"; p.textContent = "\u201c" + t.verse[1] + "\u201d (" + t.verse[0] + ", KJV)";
    b.parentNode.replaceChild(p, b);
  });
  var openSheet = null;
  function sheet(kind) {
    if (openSheet && openSheet.parentNode) openSheet.parentNode.removeChild(openSheet);
    var prev = document.activeElement;
    var o = document.createElement("div"); o.className = "bsafe-over"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", "Get help now");
    o.innerHTML = html(kind).replace(/<\/div>$/, '<button type="button" class="bsafe-close">Close</button></div>');
    var close = function () { if (o.parentNode) o.parentNode.removeChild(o); openSheet = null; document.removeEventListener("keydown", key, true); try { if (prev && prev.focus) prev.focus(); } catch (x) {} };
    var key = function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    o.querySelector(".bsafe-close").addEventListener("click", close);
    o.addEventListener("click", function (e) { if (e.target === o) close(); });
    document.addEventListener("keydown", key, true);
    document.body.appendChild(o); openSheet = o;
    try { o.querySelector(".bsafe-res a").focus(); } catch (x) {}
    return o;
  }
  function intercept(text) {
    var r = C.check(text); if (!r || r.level !== "crisis") return null;
    try { sheet(r.kind); } catch (e) {}
    return r;
  }
  function isCrisis(text) { var r = C.check(text); return !!(r && r.level === "crisis"); }
  function isSafetyTurn(m) {
    if (!m) return false;
    if (m.safety) return true;
    var t = String(m.text != null ? m.text : (m.content != null ? m.content : ""));
    if (/data-bsafe="(?:selfharm|others|abuse|medical)"|class="bsafe-card"/.test(t)) return true;
    if (m.role === "user") return isCrisis(t);
    return false;
  }
  function err() { var e = new Error("Bibley showed help options instead of answering."); e.code = "safety"; e.safety = true; e.bibley3 = true; return e; }
  window.BibleySafety = { check: C.check, norm: C.norm, isCrisis: isCrisis, html: html, topicHtml: topicHtml, plain: C.plain, speech: C.speech, sheet: sheet,
    intercept: intercept, isSafetyTurn: isSafetyTurn, error: err, TEXTS: C.TEXTS, VERSION: C.VERSION };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(function (root) {
  "use strict";
  var PACKED = "31,25,24,26,32,22,24,22,29,32,32,20,18,24,21,16,27,33,38,18,34,24,20,67,34,35,46,22,35,43,55,32,20,31,29,43,36,30,23,23,57,38,34,34,28,34,31,22,33,26|22,25,22,31,23,30,25,32,35,29,10,51,22,31,27,36,16,27,25,26,36,31,33,18,40,37,21,43,46,38,18,35,23,35,35,38,29,31,43,38|17,16,17,35,19,30,38,36,24,20,47,8,59,57,33,34,16,30,37,27,24,33,44,23,55,46,34|54,34,51,49,31,27,89,26,23,36,35,16,33,45,41,50,13,32,22,29,35,41,30,25,18,65,23,31,40,16,54,42,56,29,34,13|46,37,29,49,33,25,26,20,29,22,32,32,18,29,23,22,20,22,21,20,23,30,25,22,19,19,26,68,29,20,30,52,29,12|18,24,17,24,15,27,26,35,27,43,23,24,33,15,63,10,18,28,51,9,45,34,16,33|36,23,31,24,31,40,25,35,57,18,40,15,25,20,20,31,13,31,30,48,25|22,23,18,22|28,36,21,22,12,21,17,22,27,27,15,25,23,52,35,23,58,30,24,42,15,23,29,22,44,25,12,25,11,31,13|27,32,39,12,25,23,29,18,13,19,27,31,39,33,37,23,29,33,43,26,22,51,39,25|53,46,28,34,18,38,51,66,28,29,43,33,34,31,34,34,24,46,21,43,29,53|18,25,27,44,27,33,20,29,37,36,21,21,25,29,38,20,41,37,37,21,26,20,37,20,30|54,55,24,43,26,81,40,40,44,14,47,40,14,17,29,43,27,17,19,8,30,19,32,31,31,32,34,21,30|17,18,17,22,14,42,22,18,31,19,23,16,22,15,19,14,19,34,11,37,20,12,21,27,28,23,9,27,36,27,21,33,25,33,27,23|11,70,13,24,17,22,28,36,15,44|11,20,32,23,19,19,73,18,38,39,36,47,31|22,23,15,17,14,14,10,17,32,3|22,13,26,21,27,30,21,22,35,22,20,25,28,22,35,22,16,21,29,29,34,30,17,25,6,14,23,28,25,31,40,22,33,37,16,33,24,41,30,24,34,17|6,12,8,8,12,10,17,9,20,18,7,8,6,7,5,11,15,50,14,9,13,31,6,10,22,12,14,9,11,12,24,11,22,22,28,12,40,22,13,17,13,11,5,26,17,11,9,14,20,23,19,9,6,7,23,13,11,11,17,12,8,12,11,10,13,20,7,35,36,5,24,20,28,23,10,12,20,72,13,19,16,8,18,12,13,17,7,18,52,17,16,15,5,23,11,13,12,9,9,5,8,28,22,35,45,48,43,13,31,7,10,10,9,8,18,19,2,29,176,7,8,9,4,8,5,6,5,6,8,8,3,18,3,3,21,26,9,8,24,13,10,7,12,15,21,10,20,14,9,6|33,22,35,27,23,35,27,36,18,32,31,28,25,35,33,33,28,24,29,30,31,29,35,34,28,28,27,28,27,33,31|18,26,22,16,20,12,29,17,18,20,10,14|17,17,11,16,16,13,13,14|31,22,26,6,30,13,25,22,21,34,16,6,22,32,9,14,14,7,25,6,17,25,18,23,12,21,13,29,24,33,9,20,24,17,10,22,38,22,8,31,29,25,28,28,25,13,15,22,26,11,23,15,12,17,13,12,21,14,21,22,11,12,19,12,25,24|19,37,25,31,31,30,34,22,26,25,23,17,27,22,21,21,27,23,15,18,14,30,40,10,38,24,22,17,32,24,40,44,26,22,19,32,21,28,18,16,18,22,13,30,5,28,7,47,39,46,64,34|22,22,66,22,22|28,10,27,17,17,14,27,18,11,22,25,28,23,23,8,63,24,32,14,49,32,31,49,27,17,21,36,26,21,26,18,32,33,31,15,38,28,23,29,49,26,20,27,31,25,24,23,35|21,49,30,37,31,28,28,27,27,21,45,13|11,23,5,19,15,11,16,14,17,15,12,14,16,9|20,32,21|15,16,15,13,27,14,17,14,15|21|17,10,10,11|16,13,12,13,15,16,20|15,13,19|17,20,19|18,15,20|15,23|21,13,10,14,11,15,14,23,17,12,17,14,9,21|14,17,18,6|25,23,17,25,48,34,29,34,38,42,30,50,58,36,39,28,27,35,30,34,46,46,39,51,46,75,66,20|45,28,35,41,43,56,37,38,50,52,33,44,37,72,47,20|80,52,38,44,39,49,50,56,62,42,54,59,35,35,32,31,37,43,48,47,38,71,56,53|51,25,36,54,47,71,53,59,41,42,57,50,38,31,27,33,26,40,42,31,25|26,47,26,37,42,15,60,40,43,48,30,25,52,28,41,40,34,28,41,38,40,30,35,27,27,32,44,31|32,29,31,25,21,23,25,39,33,21,36,21,14,26,33,27|31,16,23,21,13,20,40,13,27,33,34,31,13,40,58,24|24,17,18,18,21,18,16,24,15,18,33,21,14|24,21,29,31,26,18|23,22,21,32,33,24|30,30,21,23|29,23,25,18|10,20,13,18,28|12,17,18|20,15,16,16,25,21|18,26,17,22|16,15,15|25|14,18,19,16,14,20,28,13,28,39,40,29,25|27,26,18,17,20|25,25,22,19,14|21,22,18|10,29,24,21,21|13|14|25|20,29,22,11,14,17,17,13,21,11,19,17,18,20,8,21,18,24,21,15,27,21";
  var VERSE_COUNTS = PACKED.split("|").map(function (r) { return r.split(",").map(Number); });
  var NAMES = ["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalm","Proverbs","Ecclesiastes","Song of Songs","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"];
  var EXTRA = { psalms: 18, "song of solomon": 21, song: 21, canticles: 21, revelations: 65, "revelation of john": 65, gen: 0, exod: 1, ex: 1, lev: 2, num: 3, deut: 4, josh: 5, judg: 6, ps: 18, psa: 18, prov: 19, eccl: 20, isa: 22, jer: 23, lam: 24, ezek: 25, dan: 26, hos: 27, obad: 30, mic: 32, hab: 34, zeph: 35, hag: 36, zech: 37, mal: 38, matt: 39, mt: 39, mk: 40, lk: 41, jn: 42, rom: 44, gal: 47, eph: 48, phil: 49, col: 50, heb: 57, jas: 58, rev: 65 };
  function builtinFind(name) {
    var n = String(name || "").toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
    n = n.replace(/^(i|first) /, "1 ").replace(/^(ii|second) /, "2 ").replace(/^(iii|third) /, "3 ").replace(/^([123])([a-z])/, "$1 $2");
    for (var i = 0; i < NAMES.length; i++) if (NAMES[i].toLowerCase() === n) return i;
    if (EXTRA[n] !== undefined) return EXTRA[n];
    var m = /^([123]) (sam|kgs|ki|chr|chron|cor|thess|thes|tim|pet|pt|jn|jo|john)$/.exec(n);
    if (m) { var base = { sam: 8, kgs: 10, ki: 10, chr: 12, chron: 12, cor: 45, thess: 51, thes: 51, tim: 53, pet: 59, pt: 59, jn: 61, jo: 61, john: 61 }[m[2]], k = +m[1] - 1;
      if (base === 61 ? k <= 2 : k <= 1) return base + k; }
    return -1;
  }
  var resolver = builtinFind;
  function setResolver(fn) { resolver = typeof fn === "function" ? fn : builtinFind; }
  function findBook(name) { var i = resolver(name); return typeof i === "number" && i >= 0 && i < 66 ? i : -1; }
  function chapters(b) { return (VERSE_COUNTS[b] || []).length; }
  function verses(b, c) { return (VERSE_COUNTS[b] || [])[c - 1] || 0; }
  function exists(b, c, from, to) { var n = verses(b, c); if (to == null) to = from; return !!n && from >= 1 && to >= from && to <= n; }

  var REF = /((?:[123]|I{1,3}|First|Second|Third)\s?[A-Za-z]+|Song of (?:Solomon|Songs)|[A-Za-z]+)\.?\s+(\d{1,3})(?:\s*:\s*(\d{1,3})(?:\s*[-\u2010-\u2015]\s*(\d{1,3})(?:\s*:\s*(\d{1,3}))?)?)?(?!\d|\s*:\s*\d)/g;
  var NOT_BOOK = /^(chapter|chapters|verse|verses|version|page|step|part|and|or|to|see|also|cf|in|on|at|by|of|the|v|vv)$/i;
  function seg(b, c, from, to, whole) {
    var name = NAMES[b];
    return { bookIdx: b, chapter: c, from: from, to: to, whole: !!whole, ref: name + " " + c + ":" + from + (to !== from ? "-" + to : ""), label: whole ? name + " " + c : name + " " + c + ":" + from + (to !== from ? "-" + to : "") };
  }
  function parseRefs(item) {
    var s = String(item == null ? "" : item).replace(/\u00a0/g, " "), refs = [], bad = [], m, rest = s;
    REF.lastIndex = 0;
    while ((m = REF.exec(s))) {
      var word = m[1].replace(/\s+/g, " "), c = +m[2], v1 = m[3] ? +m[3] : null, v2 = m[4] ? +m[4] : null, c2 = m[5] ? +m[5] : null;
      if (NOT_BOOK.test(word) && !m[3]) continue;
      var b = findBook(word);
      if (b < 0) {
        if (NOT_BOOK.test(word) || (!m[3] && !/^(?:[123]|I{1,3}|First|Second|Third)\s/.test(word) && !/^[A-Z]/.test(word))) continue;
        bad.push({ label: m[0].trim(), why: "book" }); rest = rest.replace(m[0], " "); continue;
      }
      rest = rest.replace(m[0], " ");
      var label = NAMES[b] + " " + c + (v1 != null ? ":" + v1 + (v2 != null ? "-" + v2 + (c2 != null ? ":" + c2 : "") : "") : "");
      if (c < 1 || c > chapters(b)) { bad.push({ label: label, why: "chapter", bookIdx: b }); continue; }
      if (v1 == null) { refs.push(seg(b, c, 1, verses(b, c), true)); continue; }
      if (c2 != null) {
        var ch2 = v2, vEnd = c2;
        if (ch2 !== c + 1 || ch2 > chapters(b) || !exists(b, c, v1) || !exists(b, ch2, 1, vEnd)) { bad.push({ label: label, why: "verse", bookIdx: b }); continue; }
        var sp = seg(b, c, v1, verses(b, c)); sp.chapter2 = ch2; sp.to2 = vEnd;
        sp.ref = sp.label = NAMES[b] + " " + c + ":" + v1 + "-" + ch2 + ":" + vEnd;
        refs.push(sp); continue;
      }
      var to = v2 != null ? v2 : v1;
      if (!exists(b, c, v1, to)) { bad.push({ label: label, why: "verse", bookIdx: b }); continue; }
      refs.push(seg(b, c, v1, to));
    }
    var extra = rest.replace(/[\s,;:.()\[\]\u2013\u2014"'\u201c\u201d\u2018\u2019-]+/g, " ").trim().split(/\s+/).filter(function (w) { return /[a-z]{2}/i.test(w) && !/^(and|see|also|cf|kjv|bsb|web|esv|niv|nlt|vv?)$/i.test(w); });
    return { refs: refs, bad: bad, words: extra.length >= 2 };
  }

  var stripThink = function (t) { return String(t || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^[\s\S]*<\/think>/, "").replace(/<\/?think>/g, ""); };
  function keyOf(k) { return String(k).toLowerCase().replace(/[^a-z]/g, ""); }
  var KEYS = { reply: "reply", scripture: "scripture", scriptures: "scripture", references: "scripture", verses: "scripture", interpretation: "interpretation", life: "life", foryourlife: "life" };
  function parseAnswer(raw) {
    var t = stripThink(raw).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
    var i = t.indexOf("{"), j = t.lastIndexOf("}");
    if (i < 0) return { ok: false, why: "not-json", text: t };
    if (j < i) return { ok: false, why: "malformed", text: readable(t) };
    var o; try { o = JSON.parse(t.slice(i, j + 1)); } catch (e) { return { ok: false, why: "malformed", text: readable(t) }; }
    if (!o || typeof o !== "object" || Array.isArray(o)) return { ok: false, why: "malformed", text: readable(t) };
    var f = {}; Object.keys(o).forEach(function (k) { var n = KEYS[keyOf(k)]; if (n && f[n] === undefined) f[n] = o[k]; });
    var str = function (v) { return typeof v === "string"; };
    if (!str(f.reply) || !f.reply.trim() || !Array.isArray(f.scripture) || !str(f.interpretation) || !str(f.life)) return { ok: false, why: "incomplete", text: readable(t) };
    var refs = [], rejected = [], notRefs = 0, stripped = 0, seen = {};
    f.scripture.slice(0, 12).forEach(function (it) {
      var s = str(it) ? it : it && typeof it === "object" ? (it.ref || it.reference || "") : "";
      var p = parseRefs(s);
      if (!p.refs.length && !p.bad.length) { notRefs++; return; }
      if (p.words) stripped++;
      p.refs.forEach(function (r) { if (!seen[r.ref]) { seen[r.ref] = 1; refs.push(r); } });
      p.bad.forEach(function (r) { rejected.push(r); });
    });
    return { ok: true, answer: { reply: f.reply.trim(), refs: refs.slice(0, 8), rejected: rejected, notRefs: notRefs, stripped: stripped, interpretation: f.interpretation.trim(), life: f.life.trim() } };
  }
  function answerText(a) {
    var out = [a.reply];
    var refs = (a.refs || []).map(function (r) { return r.label; }).concat((a.rejected || []).map(function (r) { return r.label; }));
    if (refs.length) out.push("Scripture:\n" + refs.join("\n"));
    if (a.interpretation) out.push("Interpretation:\n" + a.interpretation);
    if (a.life) out.push("For your life:\n" + a.life);
    return out.join("\n\n");
  }
  function readable(t) {
    t = String(t || "");
    if (t.indexOf("{") < 0) return t.trim();
    var parts = { reply: [], scripture: [], interpretation: [], life: [] }, re = /"([A-Za-z_ ]{2,30})"\s*:\s*(\[[^\]]*\]?|"(?:[^"\\]|\\.)*"?)/g, m, any = false;
    var unq = function (s) { s = s.replace(/^"|"$/g, ""); try { return JSON.parse('"' + s.replace(/\\$/, "") + '"'); } catch (e) { return s.replace(/\\n/g, "\n").replace(/\\"/g, '"'); } };
    while ((m = re.exec(t))) {
      var k = KEYS[keyOf(m[1])]; if (!k) continue; any = true;
      if (m[2].charAt(0) === "[") { var items = m[2].match(/"(?:[^"\\]|\\.)*"/g) || []; items.forEach(function (x) { parts.scripture.push(unq(x)); }); }
      else parts[k].push(unq(m[2]));
    }
    if (!any) return t.replace(/[{}\[\]]/g, " ").replace(/[ \t]+/g, " ").trim();
    var out = [parts.reply.join(" ")];
    if (parts.scripture.length) out.push("Scripture:\n" + parts.scripture.join("\n"));
    if (parts.interpretation.length) out.push("Interpretation:\n" + parts.interpretation.join(" "));
    if (parts.life.length) out.push("For your life:\n" + parts.life.join(" "));
    return out.filter(Boolean).join("\n\n").trim();
  }
  var api = { VERSE_COUNTS: VERSE_COUNTS, NAMES: NAMES, chapters: chapters, verses: verses, exists: exists, setResolver: setResolver, findBook: findBook, parseRefs: parseRefs, parseAnswer: parseAnswer, answerText: answerText, readable: readable };
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.BibleyScripture = api;
})(typeof window !== "undefined" ? window : null);
} catch (e) { setTimeout(function () { throw e; }); }
try {
(function () {
  "use strict";
  var KEY = "";
  var PROXY = "https://bibley-ai-proxy.vercel.app/";
  var LS_PAUSE = "bibley_ai_pause_v1", LS_LAST = "bibley_ai_last_v1", SS_KEYPAUSE = "bibley_ai_keypause";
  var lastKeylessAt = 0;

  var PERSONAL_RE = /WHAT YOU REMEMBER ABOUT THIS PERSON|What you remember about this ongoing conversation|Recent conversation:|Our conversation so far:|Current memory:|What Bibley remembers/i;
  function scrubPersonal(t) {
    var s = String(t == null ? "" : t);
    s = s.replace(/\n*WHAT YOU REMEMBER ABOUT THIS PERSON[\s\S]*?(?=\n\n|$)/g, "");
    s = s.replace(/\n*What you remember about this ongoing conversation with the user:[\s\S]*?(?=\nRecent conversation:|\nQuestion:|\n\n|$)/g, "");
    s = s.replace(/\n*Recent conversation:[\s\S]*?(?=\nQuestion:|$)/g, "");
    s = s.replace(/\n*Our conversation so far:[\s\S]*?(?=\n\nFollow-up question:|$)/g, "");
    return PERSONAL_RE.test(s) ? null : s;
  }
  function publicMsgs(msgs, opts) {
    opts = opts || {};
    if (opts.private) return null;
    var sys = msgs[0] && msgs[0].role === "system" ? scrubPersonal(msgs[0].content) : "";
    if (sys === null) return null;
    var users = msgs.filter(function (m) { return m.role === "user"; }), last = users[users.length - 1];
    var q = opts.publicUser != null ? String(opts.publicUser) : scrubPersonal(last ? last.content : "");
    if (q === null || !q.trim()) return null;
    return (sys ? [{ role: "system", content: sys }] : []).concat([{ role: "user", content: q }]);
  }

  var ACCURACY_RULES = "\n\nACCURACY RULES (always follow):\n" +
    "- Do not invent Hebrew, Greek or Aramaic words. Mention an original-language word ONLY if you are certain of its exact meaning, and write it in English letters only (for example: agape). Never use Hebrew or Greek script. If you are not sure, leave original languages out entirely; that is completely fine.\n" +
    "- Do not invent historical facts, dates, names or quotes. If unsure, say less.\n" +
    "- Finish every section with a complete sentence. Keep each section short (under 70 words) so the whole answer fits.";

  function cloudPref() { try { return window.BibleyLocalAI.getConfig().cloud || "groq"; } catch (e) { return "groq"; } }
  function now() { return Date.now(); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function readJSON(store, k, d) { try { var v = JSON.parse(store.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function writeJSON(store, k, v) { try { store.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function pauses() { return readJSON(localStorage, LS_PAUSE, {}); }
  function pausedUntil(name) {
    if (name === "PollinationsKey") return Number(readJSON(sessionStorage, SS_KEYPAUSE, 0)) || 0;
    return Number(pauses()[name]) || 0;
  }
  function pause(name, ms) {
    if (name === "PollinationsKey") { writeJSON(sessionStorage, SS_KEYPAUSE, now() + ms); return; }
    var p = pauses(); p[name] = now() + ms; writeJSON(localStorage, LS_PAUSE, p);
  }

  function err(msg, extra) { var e = new Error(msg); if (extra) for (var k in extra) e[k] = extra[k]; return e; }

  async function post(url, headers, body, timeoutMs) {
    var ctl = new AbortController();
    var t = setTimeout(function () { ctl.abort(); }, timeoutMs);
    try {
      var res = await fetch(url, { method: "POST", headers: headers, body: JSON.stringify(body), signal: ctl.signal, cache: "no-store" });
      var text = await res.text();
      var data = null; try { data = JSON.parse(text); } catch (e) {}
      return { status: res.status, ok: res.ok, data: data, text: text };
    } finally { clearTimeout(t); }
  }
  function choice(data) { return data && data.choices && data.choices[0]; }
  function isSmallModel(m) { return /gpt-oss-20b|gpt-oss:20b|\b(?:8|7|3|1)b\b|mini|lite|nano|fast/i.test(String(m || "")); }

  function isProviderNotice(text) {
    return /isn['\u2019]t allowed to use|allow it for this key|enter\.pollinations\.ai|API key (?:used|budget)|insufficient pollen|PAYMENT_REQUIRED|rate limit(?:ed)? (?:exceeded|reached)|queue (?:is )?full|IMPORTANT NOTICE/i.test(String(text || ""));
  }

  var PROVIDERS = [
    {
      name: "Groq", timeout: 45000, attempts: 1,
      call: async function (msgs, maxTokens, seed, ctx) {
        var r = await post(PROXY, { "Content-Type": "application/json" },
          { messages: msgs, mode: "text", stream: false, provider: cloudPref(), max_tokens: Math.min(1200, maxTokens * 2 + 200) }, (ctx && ctx.timeout) || this.timeout);
        if (r.status === 429) { var ra = Number(r.data && r.data.error && r.data.error.retry_after) || 60; pause(this.name, Math.min(Math.max(ra, 10), 300) * 1000); throw err("api-429", { noRetry: true }); }
        if (!r.ok) throw err("api-" + r.status, { noRetry: true });
        var c = choice(r.data), content = c && c.message && c.message.content;
        if (!content) throw err("empty-response");
        var bm = (r.data && r.data.bibley) || {}, model = bm.model || (r.data && r.data.model) || "groq";
        return { text: content, finish: c.finish_reason, model: model, fallback: bm.small != null ? !!bm.small : isSmallModel(model) };
      }
    },
    {
      name: "PollinationsKey", timeout: 30000, attempts: 1, pub: true,
      call: async function (msgs, maxTokens, seed, ctx) {
        if (!KEY) throw err("key-not-configured", { noRetry: true });
        var models = ["openai-mini", "openai"], denied = 0, last;
        for (var i = 0; i < models.length; i++) {
          var r = await post("https://gen.pollinations.ai/v1/chat/completions",
            { "Content-Type": "application/json", "Authorization": "Bearer " + KEY },
            { model: models[i], messages: msgs, seed: seed, reasoning_effort: "low", max_completion_tokens: Math.max(maxTokens * 3, 2000) }, (ctx && ctx.timeout) || this.timeout);
          if (r.status === 401 || r.status === 402 || r.status === 403) { pause(this.name, 6 * 3600e3); throw err("key-not-allowed", { noRetry: true }); }
          if (!r.ok) { last = err("api-" + r.status); continue; }
          var c = choice(r.data), content = c && c.message && c.message.content;
          if (isProviderNotice(content)) { denied++; continue; }
          if (!content) { last = err("empty-response"); continue; }
          return { text: content, finish: c.finish_reason, model: (r.data && r.data.model) || models[i] };
        }
        if (denied === models.length) { pause(this.name, 6 * 3600e3); throw err("key-not-allowed", { noRetry: true }); }
        throw last || err("empty-response");
      }
    },
    {
      name: "Pollinations", timeout: 45000, attempts: 2, pub: true,
      call: async function (msgs, maxTokens, seed, ctx) {
        var fast = !!(ctx && ctx.fast);
        var gap = 20000 - (now() - lastKeylessAt);
        if (gap > 0) { if (fast) throw err("api-429", { noRetry: true }); await sleep(gap); }
        var waits = fast ? [] : [5000, 7000, 9000, 11000, 13000], r;
        for (var w = 0; ; w++) {
          r = await post("https://text.pollinations.ai/openai", { "Content-Type": "application/json" },
            { model: "openai-fast", messages: msgs, seed: seed }, (ctx && ctx.timeout) || this.timeout);
          if (r.status !== 402 && r.status !== 429) break;
          if (w >= waits.length) break;
          try { console.info("[Bibley AI] free tier busy (" + r.status + "), waiting " + (waits[w] / 1000) + " s"); } catch (e) {}
          await sleep(waits[w]);
        }
        lastKeylessAt = now();
        if (!r.ok) throw err("api-" + r.status, { noRetry: r.status === 402 || r.status === 429 });
        var c = choice(r.data), content = c && c.message && c.message.content;
        if (!content) throw err(r.data ? "empty-response" : "malformed-response");
        if (isProviderNotice(content)) throw err("api-429");
        return { text: content, finish: c.finish_reason, model: (r.data && r.data.model) || "openai-fast" };
      }
    },
    {
      name: "LLM7", timeout: 40000, attempts: 2, pub: true,
      call: async function (msgs, maxTokens, seed, ctx) {
        var models = ["gpt-oss:20b", "default"], last;
        for (var i = 0; i < models.length; i++) {
          var r = await post("https://api.llm7.io/v1/chat/completions", { "Content-Type": "application/json" },
            { model: models[i], messages: msgs, temperature: 0.4, seed: seed, max_tokens: Math.max(maxTokens * 3, 1500) }, (ctx && ctx.timeout) || this.timeout);
          if (r.status === 429 || r.status === 402) {
            var e = r.data && r.data.error, ra = Number(e && e.retry_after) || 0;
            if (/quota/i.test((e && (e.code + " " + e.type + " " + e.message)) || "")) { pause(this.name, Math.max(ra, 60) * 1000); throw err("api-429", { noRetry: true }); }
            if (ra > 20) { pause(this.name, ra * 1000); throw err("api-429", { noRetry: true }); }
            throw err("api-429", { retryAfter: ra });
          }
          if (!r.ok) { last = err("api-" + r.status); continue; }
          var c = choice(r.data), content = c && c.message && c.message.content;
          if (!content) { last = err("empty-response"); continue; }
          return { text: content, finish: c.finish_reason, model: (r.data && r.data.model) || models[i] };
        }
        throw last || err("empty-response");
      }
    }
  ];

  function labelsOf(system) {
    var out = [], re = /^([A-Z][A-Z ]{2,30}):/gm, m;
    var fmt = String(system).split("MODE INSTRUCTIONS").pop();
    while ((m = re.exec(fmt))) { var l = m[1].trim(); if (out.indexOf(l) < 0 && !/^(ACCURACY RULES|HOW YOU ANSWER|WHAT YOU REFUSE|IMPORTANT|NOTE|MODE INSTRUCTIONS|RULES)$/.test(l)) out.push(l); }
    return out;
  }
  function stripScripts(text) {
    var raw = String(text || ""), body = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
    if (body.charAt(0) === "{") {
      var o = null; try { o = JSON.parse(body); } catch (e) {}
      if (o && typeof o === "object") {
        var walk = function (v) {
          if (typeof v === "string") return stripText(v);
          if (Array.isArray(v)) return v.map(walk);
          if (v && typeof v === "object") { var n = {}; Object.keys(v).forEach(function (k) { n[k] = walk(v[k]); }); return n; }
          return v;
        };
        return JSON.stringify(walk(o), null, 2);
      }
      return stripText(raw, true);
    }
    return stripText(raw);
  }
  function stripText(text, jsonSafe) {
    var t = String(text || "");
    t = t.replace(/[\u0590-\u05FF\uFB1D-\uFB4F\u0370-\u03FF\u1F00-\u1FFF\u0700-\u074F]+/g, "");
    if (!jsonSafe) t = t.replace(/\(\s*[,;:\/\-\u2013\u2014]?\s*\)/g, "").replace(/\[\s*\]/g, "");
    t = t.replace(/\(\s*,\s*/g, "(").replace(/[ \t]{2,}/g, " ").replace(/ +([,.;:!?])/g, "$1");
    t = t.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/^#+\s*/gm, "");
    return t.trim();
  }
  function endsCleanly(s) {
    s = String(s || "").trim();
    if (!s) return false;
    if (/[.!?]["'\u201D\u2019)\]]*$/.test(s)) return true;
    return false;
  }
  function balanced(s) {
    var o = (s.match(/\(/g) || []).length, c = (s.match(/\)/g) || []).length;
    return o <= c;
  }
  function sectionText(text, labels, i) {
    var re = new RegExp("(^|\\n)\\s*" + labels[i].replace(/ /g, "\\s+") + "\\s*:\\s*", "i");
    var m = text.match(re); if (!m) return null;
    var start = m.index + m[0].length, rest = text.slice(start), end = rest.length;
    for (var j = i + 1; j < labels.length; j++) {
      var mm = rest.match(new RegExp("(^|\\n)\\s*" + labels[j].replace(/ /g, "\\s+") + "\\s*:", "i"));
      if (mm) { end = Math.min(end, mm.index); }
    }
    return rest.slice(0, end).trim();
  }
  function check(text, labels, finish) {
    var problems = [];
    if (!text || text.length < 20) problems.push("empty");
    if (finish === "length") problems.push("cut off (token limit)");
    if (labels.length) {
      labels.forEach(function (l, i) {
        var s = sectionText(text, labels, i);
        if (s == null) problems.push("missing " + l);
        else if (s.replace(/[-\u2022*\s]/g, "").length < 8) problems.push("empty " + l);
      });
      var lastS = sectionText(text, labels, labels.length - 1);
      if (lastS && !endsCleanly(lastS)) problems.push("ends mid-sentence");
      labels.forEach(function (l, i) { var s = sectionText(text, labels, i); if (s && !balanced(s)) problems.push("unclosed bracket in " + l); });
    } else if (!/^\s*(?:```(?:json)?\s*)?\{[\s\S]*\}\s*(?:```)?\s*$/.test(text) && !endsCleanly(text.replace(/[\s\u{1F300}-\u{1FAFF}\u2600-\u27BF]+$/u, "")) && finish !== "stop") {
      problems.push("ends mid-sentence");
    }
    return problems;
  }

  async function generate(system, userMessage, maxTokens, opts) {
    opts = opts || {};
    maxTokens = maxTokens || 500;
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw err("offline");
    var labels = opts.labels || labelsOf(system);
    var msgs = [{ role: "system", content: system + ACCURACY_RULES }, { role: "user", content: userMessage }];
    var pubM = publicMsgs(msgs, opts);
    var started = now(), attempts = 0, lastErr = null, best = null, networkFails = 0, tried = 0;
    var deadline = opts.budgetMs ? started + opts.budgetMs : 0, fast = !!opts.fast || !!deadline;
    for (var p = 0; p < PROVIDERS.length; p++) {
      var prov = PROVIDERS[p];
      if (deadline && deadline - now() < 2500) { lastErr = lastErr || err("cloud-timeout"); break; }
      if (prov.pub && !pubM) continue;
      if (pausedUntil(prov.name) > now()) { lastErr = lastErr || err("key-paused"); continue; }
      tried++;
      var provNet = false;
      for (var a = 0; a < (fast ? 1 : prov.attempts); a++) {
        attempts++;
        var seed = Math.floor(Math.random() * 1e9);
        var ctx = { fast: fast, timeout: deadline ? Math.max(2000, Math.min(prov.timeout, prov.name === "Groq" ? 14000 : 8000, deadline - now())) : 0 };
        try {
          var r = await prov.call(prov.pub ? pubM : msgs, maxTokens, seed, ctx);
          var clean = stripScripts(r.text);
          var problems = check(clean, labels, r.finish);
          if (!problems.length) {
            var info = { provider: prov.name, model: r.model, fallback: !!r.fallback || (prov.pub && isSmallModel(r.model)), at: new Date().toISOString(), ms: now() - started, attempts: attempts };
            api.last = info; writeJSON(localStorage, LS_LAST, info);
            try { console.info("[Bibley AI] answered by " + prov.name + " (" + r.model + ") in " + info.ms + " ms, attempt " + attempts); } catch (e) {}
            return clean;
          }
          try { console.info("[Bibley AI] " + prov.name + " answer has issues: " + problems.join(", ")); } catch (e) {}
          if (!best || problems.length < best.problems.length) best = { text: clean, problems: problems, provider: prov.name, model: r.model };
          lastErr = err("malformed-response");
          if (problems.indexOf("empty") < 0) break;
        } catch (e) {
          lastErr = e;
          if (e && e.name === "AbortError") {  }
          if (e instanceof TypeError) provNet = true;
          if (typeof navigator !== "undefined" && navigator.onLine === false) throw err("offline");
          if (e && e.noRetry) break;
          if (e && e.retryAfter) { if (e.retryAfter > 20 || fast) break; await sleep(e.retryAfter * 1000 + 300); continue; }
        }
        if (a < prov.attempts - 1 && !fast) await sleep(600 * Math.pow(2, a) + Math.random() * 300);
      }
      if (provNet) networkFails++;
      if (best && best.problems.indexOf("empty") < 0) {
        var bi = { provider: best.provider, model: best.model, at: new Date().toISOString(), ms: now() - started, attempts: attempts, issues: best.problems };
        api.last = bi; writeJSON(localStorage, LS_LAST, bi);
        return best.text;
      }
    }
    if (tried && networkFails === tried) throw err("offline");
    api.lastFailure = { at: new Date().toISOString(), error: lastErr && lastErr.message, best: best && best.problems };
    throw lastErr || err("malformed-response");
  }


  async function readSSE(res, onDelta, signal) {
    var reader = res.body.getReader(), dec = new TextDecoder(), buf = "", done = false, finish = null;
    while (!done) {
      if (signal && signal.aborted) { try { reader.cancel(); } catch (e) {} throw err("aborted"); }
      var r = await reader.read(); if (r.done) break;
      buf += dec.decode(r.value, { stream: true });
      var lines = buf.split("\n"); buf = lines.pop();
      for (var i = 0; i < lines.length; i++) {
        var ln = lines[i].trim(); if (ln.indexOf("data:") !== 0) continue;
        var d = ln.slice(5).trim(); if (d === "[DONE]") { done = true; break; }
        var j = null; try { j = JSON.parse(d); } catch (e) { continue; }
        if (j && j.error) throw err("api-stream-error");
        var c = j && j.choices && j.choices[0]; if (!c) continue;
        if (c.finish_reason) finish = c.finish_reason;
        var t = c.delta && c.delta.content; if (t) onDelta(t);
      }
    }
    return finish;
  }
  var STREAMERS = [
    { name: "Groq", url: PROXY, body: function (msgs, max, mode) { return { messages: msgs, mode: mode || "chat", provider: cloudPref(), max_tokens: Math.min(1200, max + 300) }; } },
    { name: "LLM7", pub: true, url: "https://api.llm7.io/v1/chat/completions", body: function (msgs, max) { return { model: "gpt-oss:20b", messages: msgs, stream: true, temperature: 0.4, max_tokens: max }; } },
    { name: "Pollinations", pub: true, url: "https://text.pollinations.ai/openai", body: function (msgs) { return { model: "openai-fast", messages: msgs, stream: true, seed: Math.floor(Math.random() * 1e9) }; }, gap: true }
  ];
  function tidy(t) {
    return stripScripts(String(t || "").replace(/\bYahweh\b/g, "the Lord").replace(/\bYHWH\b/g, "the Lord").replace(/\*+/g, "").replace(/__/g, "").replace(/[\u202f\u00a0]/g, " ").replace(/[\u2010\u2011]/g, "-"));
  }
  var queue = Promise.resolve();
  function localOn() { var L = window.BibleyLocalAI; return !!(L && L.isLocal()); }
  async function streamLocal(system, user, opts) {
    var q = Array.isArray(user) ? ((user.filter(function (m) { return m.role === "user"; }).pop() || {}).content || "") : String(user || "");
    var ctx = Object.assign({}, opts.context || {});
    if (!ctx.history && Array.isArray(user)) ctx.history = user.slice(0, -1);
    try {
      var r = await window.BibleyLocalAI.generate(q, { context: ctx, onToken: function (t) { if (opts.onText) { try { opts.onText(tidy(t)); } catch (e) {} } } });
      api.last = { provider: r.modelName || "Bibley 2.1", model: r.modelId || r.engine, at: new Date().toISOString(), local: true };
      return tidy(r.text);
    } catch (e) { try { console.warn("[Bibley AI] on-device AI failed, using Cloud AI", e); } catch (x) {} return streamNow(system, user, opts); }
  }
  function stream(system, user, opts) {
    if ((opts || {}).mode === "ask" && localOn()) return streamLocal(system, user, opts || {});
    var run = queue.then(function () { return streamNow(system, user, opts); });
    queue = run.catch(function () {});
    return run;
  }
  async function streamNow(system, user, opts) {
    opts = opts || {};
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw err("offline");
    var msgs = Array.isArray(user) ? [{ role: "system", content: system }].concat(user) : [{ role: "system", content: system }, { role: "user", content: user }];
    var max = opts.maxTokens || 900, started = now(), lastErr = null;
    for (var p = 0; p < STREAMERS.length; p++) {
      var S = STREAMERS[p];
      var sMsgs = S.pub ? publicMsgs(msgs, opts) : msgs;
      if (!sMsgs) continue;
      if (pausedUntil(S.name) > now()) continue;
      if (S.gap && now() - lastKeylessAt < 20000) await sleep(20000 - (now() - lastKeylessAt));
      var ctl = new AbortController(), raw = "", first = 0;
      var kill = setTimeout(function () { ctl.abort(); }, S.name === "Groq" ? 20000 : 9000);
      if (opts.signal) opts.signal.addEventListener("abort", function () { ctl.abort(); });
      try {
        var res = await fetch(S.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(S.body(sMsgs, max, opts.mode)), signal: ctl.signal, cache: "no-store" });
        if (S.gap) lastKeylessAt = now();
        if (res.status === 429 || res.status === 402) {
          var ra = 60; try { var ej = await res.json(); ra = Number(ej && ej.error && ej.error.retry_after) || 60; } catch (e) {}
          pause(S.name, Math.min(Math.max(ra, 10), S.gap ? 25 : 300) * 1000); throw err("api-429");
        }
        if (!res.ok || !res.body) throw err("api-" + res.status);
        var finish = await readSSE(res, function (t) {
          if (!first) { first = now() - started; clearTimeout(kill); kill = setTimeout(function () { ctl.abort(); }, 40000); }
          raw += t; if (opts.onText) { try { opts.onText(tidy(raw)); } catch (e) {} }
        }, ctl.signal);
        clearTimeout(kill);
        var out = tidy(raw);
        if (out.length < 20) throw err("empty-response");
        if (isProviderNotice(out)) { pause(S.name, 600000); throw err("api-429"); }
        api.last = { provider: S.name, model: "stream", at: new Date().toISOString(), ms: now() - started, firstWordMs: first, finish: finish };
        writeJSON(localStorage, LS_LAST, api.last);
        try { console.info("[Bibley AI] streamed by " + S.name + ", first word " + first + " ms, done " + (now() - started) + " ms"); } catch (e) {}
        return out;
      } catch (e) {
        clearTimeout(kill); lastErr = e;
        if (opts.signal && opts.signal.aborted) throw err("aborted");
        if (S.name === "Groq" && !raw && pausedUntil("Groq") < now()) pause("Groq", 60000);
        if (raw && tidy(raw).length > 60) { api.last = { provider: S.name, model: "stream", partial: true, at: new Date().toISOString(), ms: now() - started, firstWordMs: first }; return tidy(raw); }
        if (typeof navigator !== "undefined" && navigator.onLine === false) throw err("offline");
      }
    }
    var lastUser = Array.isArray(user) ? user.map(function (m) { return m.role + ": " + m.content; }).join("\n") : user;
    var lastQ = Array.isArray(user) ? ((user.filter(function (m) { return m.role === "user"; }).pop() || {}).content || "") : user;
    var text = await generate(system, lastUser, Math.min(max, 600), { labels: [], private: !!opts.private, publicUser: opts.publicUser != null ? opts.publicUser : lastQ });
    if (opts.onText) { try { opts.onText(tidy(text)); } catch (e) {} }
    return tidy(text);
  }


  async function raw(system, user, opts) {
    opts = opts || {};
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw err("offline");
    var msgs = [{ role: "system", content: system }, { role: "user", content: user }], started = now(), lastErr = null, tried = 0, netFails = 0, answered = false;
    var pubM = publicMsgs(msgs, opts);
    for (var p = 0; p < PROVIDERS.length; p++) {
      var prov = PROVIDERS[p], net = false;
      if (prov.pub && !pubM) continue;
      if (pausedUntil(prov.name) > now()) continue;
      tried++;
      for (var a = 0; a < prov.attempts; a++) {
        try {
          var r = await prov.call(prov.pub ? pubM : msgs, opts.maxTokens || 900, Math.floor(Math.random() * 1e9));
          var t = String(r && r.text || "");
          if (t.trim() && !isProviderNotice(t) && (!opts.accept || opts.accept(t))) {
            api.last = { provider: prov.name, model: r.model, at: new Date().toISOString(), ms: now() - started, raw: true };
            writeJSON(localStorage, LS_LAST, api.last);
            return t;
          }
          lastErr = err("malformed-response");
          if (t.trim() && !isProviderNotice(t)) { answered = true; break; }
        } catch (e) {
          lastErr = e; if (e instanceof TypeError) net = true;
          if (typeof navigator !== "undefined" && navigator.onLine === false) throw err("offline");
          if (e && e.noRetry) break;
          if (e && e.retryAfter) { if (e.retryAfter > 20) break; await sleep(e.retryAfter * 1000 + 300); continue; }
        }
      }
      if (net) netFails++;
      if (answered) break;
    }
    if (tried && netFails === tried) throw err("offline");
    throw lastErr || err("malformed-response");
  }
  var api = { isSmallModel: isSmallModel, generate: generate, stream: stream, raw: raw, tidy: tidy, check: check, stripScripts: stripScripts, labelsOf: labelsOf, providers: PROVIDERS.map(function (p) { return p.name; }), publicMsgs: publicMsgs, scrubPersonal: scrubPersonal, engine: function () { return localOn() ? "local" : "cloud"; }, last: readJSON(localStorage, LS_LAST, null), version: 4 };
  window.BibleyAI = api;
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(function () {
  "use strict";
  var KEY = "bibley_ai_engine_v1";
  var WEBLLM_URL = "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm";
  var TJS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/+esm";
  var MODEL_F16 = "Qwen3-0.6B-q4f16_1-MLC", MODEL_F32 = "Qwen3-0.6B-q4f32_1-MLC";
  var CPU_REPO = "onnx-community/Qwen3-0.6B-ONNX";
  var WLLAMA_URL = "https://cdn.jsdelivr.net/npm/@wllama/wllama@4.0.0/esm/index.js";
  var WLLAMA_WASM = "https://cdn.jsdelivr.net/npm/@wllama/wllama@4.0.0/esm/wasm/wllama.wasm";
  var GGUF_REPO = "unsloth/Qwen3-0.6B-GGUF", GGUF_REV = "50968a4468ef4233ed78cd7c3de230dd1d61a56b", GGUF_FILE = "Qwen3-0.6B-Q4_K_M.gguf";
  var GGUF_URL = "https://huggingface.co/" + GGUF_REPO + "/resolve/" + GGUF_REV + "/" + GGUF_FILE;
  var MODEL4_F16 = "Qwen3-1.7B-q4f16_1-MLC", MODEL4_F32 = "Qwen3-1.7B-q4f32_1-MLC";
  var GGUF4_URL = "https://huggingface.co/Felladrin/gguf-sharded-UD-Q4_K_XL-Qwen3-1.7B/resolve/f0d540f1839358ac9a652c9050eff26a43513a0c/model.shard-00001-of-00005.gguf";
  var DEFAULT_ID = "bibley-3.0";
  var REC4 = !!navigator.gpu && (navigator.deviceMemory || 0) >= 6;
  function phoneOrTablet() {
    var n = typeof navigator !== "undefined" ? navigator : {}, ua = n.userAgent || "", tp = n.maxTouchPoints || 0;
    if (n.userAgentData && n.userAgentData.mobile === true) return "mobile";
    if (/Android|iPhone|iPad|iPod|Mobi|Tablet|Silk|Kindle|PlayBook|BlackBerry|IEMobile|Opera Mini/i.test(ua) || (/Macintosh/.test(ua) && tp > 1)) return "mobile";
    var coarse = false; try { coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches && !window.matchMedia("(any-pointer: fine)").matches); } catch (e) {}
    var sc = window.screen || {}, side = Math.min(sc.width || 0, sc.height || 0) || Math.min(window.innerWidth || 0, window.innerHeight || 0);
    if ((tp > 0 || coarse) && coarse && side > 0 && side <= 1024) return "touch";
    if (n.deviceMemory != null && n.deviceMemory < 4) return "memory";
    return "";
  }
  var NO_LOCAL = phoneOrTablet();
  var NO_LOCAL_MSG = "On-device AI is off on phones and tablets, so Bibley uses its cloud AI here.";
  function noLocalErr() { return Object.assign(new Error(NO_LOCAL_MSG), { code: "device", kind: "device" }); }
  var LLAMA_CTX = 2048, LLAMA_BATCH = 512;
  function llamaOpts() { var o = window.__bibleyLlama || {}, hc = navigator.hardwareConcurrency || 4;
    return { threads: o.threads || Math.max(1, Math.min(4, hc - 2)), nBatch: o.nBatch || LLAMA_BATCH, nCtx: LLAMA_CTX, gguf: o.gguf || null }; }
  var MAX_NEW = 400;
  var MODELS = [
    { id: "bibley-4.0", name: "Bibley 4.0", family: "Bibley", model: "Qwen3 1.7B + Hebrew & Greek word brain", about: "Smarter, ~1 GB download", params: "1.7B", tag: REC4 ? "Recommended" : "Smarter", size: "~9 MB word brain + ~1.1 GB model",
      desc: "Everything Bibley 3.0 does, with a bigger language model that gives fuller, more accurate answers to open questions and conversation. Best on newer phones and computers.",
      webgpu: { f16: MODEL4_F16, f32: MODEL4_F32 }, cpu: null, dtype: "q4", gguf: GGUF4_URL, thinking: true, v3: true, big: true, mb: 1136, cacheRe: /Qwen3-1\.7B|model\.shard-\d{5}-of-00005/i, doneRe: /Qwen3-1\.7B|model\.shard-00005-of-00005/i },
    { id: "bibley-3.0", name: "Bibley 3.0", family: "Bibley", model: "Qwen3 0.6B + Hebrew & Greek word brain", about: "Lighter, for any phone", params: "0.6B", tag: REC4 ? "Lighter" : "Recommended", size: "~9 MB word brain + ~400 MB model",
      desc: "Knows when to look up a verse, find one you half-remember, define an English, Hebrew or Greek word (Strong's numbers too) or show a verse's original words, and talks with you in plain sentences. Its look-ups work on almost any device, even without the language model (Lite mode).",
      webgpu: { f16: MODEL_F16, f32: MODEL_F32 }, cpu: CPU_REPO, dtype: "q8", gguf: GGUF_URL, thinking: true, v3: true, mb: 397, cacheRe: /Qwen3-0\.6B/i }
  ];
  var RETIRED_MODELS = [
    { id: "qwen3-0.6b", name: "Bibley 2.1", family: "Qwen", model: "Qwen3 0.6B", about: "Small and fast, quick answers", params: "0.6B", tag: "Fast & Light", size: "~350 MB WebGPU / ~620 MB CPU",
      desc: "Quick answers with real KJV quotes. Light enough for most phones.", webgpu: { f16: MODEL_F16, f32: MODEL_F32 }, cpu: CPU_REPO, dtype: "q8", thinking: true, cacheRe: /Qwen3-0\.6B/i },
    { id: "gemma3-1b", name: "Bibley 2.2", family: "Gemma", model: "Gemma 3 1B Instruct", about: "Largest agent, fuller explanations", params: "1B", tag: "Deeper Study", size: "~600 MB WebGPU / ~1 GB CPU",
      desc: "Fuller, more careful explanations of the verses it finds. Best on newer devices.", webgpu: { f16: "gemma3-1b-it-q4f16_1-MLC", f32: null }, cpu: "onnx-community/gemma-3-1b-it-ONNX", rev: "7769a8aff8978adbdcd57ad7915a97ba389fb547", dtype: "q8", noSystem: true, cacheRe: /gemma-?3-1b-it/i },
    { id: "qwen3.5-0.8b", name: "Bibley 2.3", family: "Qwen", model: "Qwen3.5 0.8B", about: "Best reasoning of the small agents", params: "0.8B", tag: "Smartest Small", size: "~440 MB WebGPU only",
      desc: "The strongest reasoning of the agents under 1B. Needs WebGPU.", webgpu: { f16: "Qwen3.5-0.8B-q4f16_1-MLC", f32: "Qwen3.5-0.8B-q4f32_1-MLC" }, cpu: null, dtype: "q4", thinking: true, cacheRe: /Qwen3\.5-0\.8B/i },
    { id: "lfm2-700m", name: "Bibley 2.4", family: "Liquid", model: "LFM2 700M", about: "Clear answers without a GPU", params: "0.74B", tag: "Strong on CPU", size: "~840 MB CPU only",
      desc: "Built for phones and laptops: clear, well-organised answers without a GPU.", webgpu: null, cpu: "onnx-community/LFM2-700M-ONNX", rev: "bf72eeabfe73a798674db899830a0dca99f8eabc", dtype: "q4", cacheRe: /LFM2-700M/i },
    { id: "qwen2.5-0.5b", name: "Bibley 2.5", family: "Qwen", model: "Qwen2.5 0.5B Instruct", about: "Reliable all-rounder", params: "0.5B", tag: "Reliable All-Rounder", size: "~285 MB WebGPU / ~790 MB CPU",
      desc: "A dependable agent that follows the quote-then-explain format well. Runs on GPU or CPU.", webgpu: { f16: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC", f32: "Qwen2.5-0.5B-Instruct-q4f32_1-MLC" }, cpu: "onnx-community/Qwen2.5-0.5B-Instruct", dtype: "q4", cacheRe: /Qwen2\.5-0\.5B-Instruct/i },
    { id: "lfm2.5-350m", name: "Bibley 2.6", family: "Liquid", model: "LFM2.5 350M", about: "Tiny and very fast", params: "0.35B", tag: "Tiny & Sharp", size: "~205 MB WebGPU only",
      desc: "Very fast, with instruction following well above its size. Needs WebGPU.", webgpu: { f16: "LFM2.5-350M-q4f16_1-MLC", f32: "LFM2.5-350M-q4f32_1-MLC" }, cpu: null, dtype: "q4", small: true, cacheRe: /LFM2\.5-350M/i },
    { id: "lfm2-350m", name: "Bibley 2.7", family: "Liquid", model: "LFM2 350M", about: "Light, quick on CPU", params: "0.35B", tag: "Light on CPU", size: "~485 MB CPU only",
      desc: "A compact agent: quick short answers on devices without WebGPU.", webgpu: null, cpu: "onnx-community/LFM2-350M-ONNX", rev: "5bc4b3e8cfd21660c0b1b9faa447ffbd9926b829", dtype: "q4", small: true, cacheRe: /LFM2-350M/i },
    { id: "granite4-350m", name: "Bibley 2.8", family: "Granite", model: "Granite 4.0 350M", about: "Plain answers that stick to the verses", params: "0.35B", tag: "Careful & Plain", size: "~580 MB CPU only",
      desc: "Steady, plain-spoken answers that stick to the verses.", webgpu: null, cpu: "onnx-community/granite-4.0-350m-ONNX-web", dtype: "q4", small: true, cacheRe: /granite-4\.0-350m/i },
    { id: "ernie4.5-0.3b", name: "Bibley 2.9", family: "ERNIE", model: "ERNIE 4.5 0.3B", about: "Short, direct summaries", params: "0.36B", tag: "Short & Direct", size: "~655 MB CPU only",
      desc: "Short, direct summaries of what the verses say.", webgpu: null, cpu: "onnx-community/ERNIE-4.5-0.3B-ONNX", dtype: "q4", eos: [2, 100272], small: true, cacheRe: /ERNIE-4\.5-0\.3B/i },
    { id: "smollm2-360m", name: "Bibley 2.10", family: "SmolLM", model: "SmolLM2 360M Instruct", about: "Quick and light for older phones", params: "0.36B", tag: "Small & Quick", size: "~205 MB WebGPU / ~390 MB CPU",
      desc: "A quick, light agent for older phones. Runs on GPU or CPU.", webgpu: { f16: "SmolLM2-360M-Instruct-q4f16_1-MLC", f32: "SmolLM2-360M-Instruct-q4f32_1-MLC" }, cpu: "HuggingFaceTB/SmolLM2-360M-Instruct", dtype: "q4", small: true, cacheRe: /SmolLM2-360M-Instruct/i },
    { id: "gemma3-270m", name: "Bibley 2.11", family: "Gemma", model: "Gemma 3 270M", about: "Tiny, experimental", params: "0.27B", tag: "Tiny (Experimental)", size: "~805 MB CPU only",
      desc: "Very small, so its explanations are simple and can wander; the verse quotes are still checked.", webgpu: null, cpu: "onnx-community/gemma-3-270m-it-ONNX", rev: "cfd5c04f84a64766d63efc5bb1d2cf31f34a4a90", dtype: "q4", noSystem: true, small: true, cacheRe: /gemma-3-270m-it/i },
    { id: "smollm2-135m", name: "Bibley 2.12", family: "SmolLM", model: "SmolLM2 135M Instruct", about: "Smallest, best for looking up verses", params: "0.13B", tag: "Smallest", size: "~270 MB WebGPU / ~185 MB CPU",
      desc: "The smallest model: runs almost anywhere. Best for looking up verses; its explanations are basic.", webgpu: { f16: "SmolLM2-135M-Instruct-q0f16-MLC", f32: "SmolLM2-135M-Instruct-q0f32-MLC" }, cpu: "HuggingFaceTB/SmolLM2-135M-Instruct", dtype: "q4", small: true, cacheRe: /SmolLM2-135M-Instruct/i }
  ];
  var VENDOR_RE = /\b(?:onnx-community|HuggingFaceTB|mlc-ai|unsloth)\/[\w.\-@]+|\b(?:Qwen|gemma|SmolLM|LFM|granite|ERNIE|Llama|Phi-?\d|Mistral|wllama|llama\.cpp|llamacpp|WebLLM|Transformers\.js|onnxruntime|GGUF)[\w.\-]*/gi;
  function scrub(t, mi) { return String(t == null ? "" : t).replace(/\bhttps?:\/\/\S+/g, "the model file").replace(VENDOR_RE, mi ? mi.name : "the model"); }
  function modelInfo(id) { id = id || getConfig().modelId; for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i]; return MODELS[1]; }
  function validId(id) { return MODELS.some(function (m) { return m.id === id; }); }

  var BOOKS = ("Genesis|gen,ge,gn;Exodus|ex,exo,exod;Leviticus|lev,le,lv;Numbers|num,nu,nm,numb;Deuteronomy|deut,de,dt,deu;Joshua|josh,jos,jsh;Judges|judg,jdg,jg,jdgs;Ruth|ru,rth,rut;" +
    "1 Samuel|1sam,1sa,1sm,1s;2 Samuel|2sam,2sa,2sm,2s;1 Kings|1kgs,1ki,1kin,1kg;2 Kings|2kgs,2ki,2kin,2kg;1 Chronicles|1chr,1ch,1chron;2 Chronicles|2chr,2ch,2chron;Ezra|ezr;Nehemiah|neh,ne;Esther|esth,est,es;" +
    "Job|jb;Psalms|ps,psa,psalm,pss,psm,pslm;Proverbs|prov,pro,prv,pr;Ecclesiastes|eccl,ecc,ec,eccles,qoheleth;Song of Solomon|song,sos,songofsongs,canticles,ss;Isaiah|isa,is;Jeremiah|jer,je,jr;Lamentations|lam,la;" +
    "Ezekiel|ezek,eze,ezk;Daniel|dan,da,dn;Hosea|hos,ho;Joel|jl,joe;Amos|am;Obadiah|obad,ob;Jonah|jon,jnh;Micah|mic,mc;Nahum|nah,na;Habakkuk|hab,hb;Zephaniah|zeph,zep,zp;Haggai|hag,hg;Zechariah|zech,zec,zc;Malachi|mal,ml;" +
    "Matthew|matt,mt,mat;Mark|mk,mar,mrk,mr;Luke|lk,luk;John|jn,jhn,joh;Acts|ac,act;Romans|rom,ro,rm;1 Corinthians|1cor,1co;2 Corinthians|2cor,2co;Galatians|gal,ga;Ephesians|eph,ephes;Philippians|phil,php,pp,philip;" +
    "Colossians|col,co;1 Thessalonians|1thess,1th,1thes;2 Thessalonians|2thess,2th,2thes;1 Timothy|1tim,1ti,1tm;2 Timothy|2tim,2ti,2tm;Titus|tit,ti;Philemon|philem,phm,phlm;Hebrews|heb;James|jas,jm,jam;" +
    "1 Peter|1pet,1pe,1pt,1p;2 Peter|2pet,2pe,2pt,2p;1 John|1jn,1jo,1jhn,1joh;2 John|2jn,2jo,2jhn;3 John|3jn,3jo,3jhn;Jude|jud,jd;Revelation|rev,re,revelations,rv,apocalypse").split(";").map(function (s) { var p = s.split("|"); return { name: p[0], ab: p[1].split(",") }; });
  var LOOK = {};
  BOOKS.forEach(function (b, i) {
    var k = b.name.toLowerCase().replace(/\s+/g, "");
    LOOK[k] = i; b.ab.forEach(function (a) { if (!(a in LOOK)) LOOK[a] = i; });
    if (/^[123]/.test(k)) { var ord = { 1: ["i", "first"], 2: ["ii", "second"], 3: ["iii", "third"] }[k[0]], rest = k.slice(1); ord.forEach(function (o) { LOOK[o + rest] = i; }); }
  });
  var PFX = { "1": "1", "2": "2", "3": "3", i: "1", ii: "2", iii: "3", first: "1", second: "2", third: "3" };
  var REF_RE = /\b(?:([123]|iii|ii|i|first|second|third)\s*)?(song\s+of\s+(?:solomon|songs)|[a-z]+)\.?\s*(\d{1,3})(?:\s*:\s*(\d{1,3})(?:\s*[-\u2013\u2014]\s*(\d{1,3}))?)?(?![\d:])/gi;
  function bookIdx(pfx, name) {
    var n = name.toLowerCase().replace(/\s+/g, "");
    if (pfx) { var p = PFX[pfx.toLowerCase()]; if ((p + n) in LOOK) return LOOK[p + n]; }
    return n in LOOK ? LOOK[n] : -1;
  }

  var KJV = null, kjvP = null, V = [];
  function clean(t) { return String(t || "").replace(/\u00b6\s*/g, "").replace(/\s+/g, " ").trim(); }
  function idbKJV() {
    return new Promise(function (res) {
      try {
        var rq = indexedDB.open("bibley_bibles", 1);
        rq.onupgradeneeded = function () { var db = rq.result; if (!db.objectStoreNames.contains("bibles")) db.createObjectStore("bibles"); };
        rq.onsuccess = function () { try { var g = rq.result.transaction("bibles", "readonly").objectStore("bibles").get("kjv"); g.onsuccess = function () { res(g.result || null); }; g.onerror = function () { res(null); }; } catch (e) { res(null); } };
        rq.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
  }
  async function gunzip(buf) {
    var u8 = new Uint8Array(buf);
    if (!(u8[0] === 0x1f && u8[1] === 0x8b)) return new TextDecoder().decode(u8);
    if (typeof DecompressionStream === "undefined") throw new Error("no-gzip-support");
    return await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  }
  function setKJV(d) {
    KJV = d; V = []; idxP = null;
    d.b.forEach(function (bk, bi) { bk.forEach(function (ch, ci) { ch.forEach(function (t, vi) { if (t) V.push({ ref: BOOKS[bi].name + " " + (ci + 1) + ":" + (vi + 1), text: clean(t), b: bi, c: ci + 1, v: vi + 1 }); }); }); });
    INV = null; TEXT2 = null; NORMS = null;
    return d;
  }
  function ensureKJV() {
    if (KJV && INV) return Promise.resolve(KJV);
    if (kjvP) return kjvP;
    if (KJV) return buildIndexAsync().then(function () { return KJV; });
    kjvP = (async function () {
      var d = await idbKJV();
      if (!d || !Array.isArray(d.b) || d.b.length !== 66) {
        var base = location.hostname === "appassets.androidplatform.net" ? "https://olivercraftboycompany-design.github.io/Bibley-/bibles/" : "bibles/";
        var r = await fetch(base + "kjv.json.gz");
        if (!r.ok) throw new Error("kjv-" + r.status);
        d = JSON.parse(await gunzip(await r.arrayBuffer()));
      }
      if (!d || !Array.isArray(d.b) || d.b.length !== 66) throw new Error("kjv-bad");
      setKJV(d);
      await buildIndexAsync();
      return d;
    })();
    kjvP.catch(function () { kjvP = null; });
    return kjvP;
  }
  function verse(b, c, v) { var t = KJV && KJV.b[b] && KJV.b[b][c - 1] && KJV.b[b][c - 1][v - 1]; return t ? { ref: BOOKS[b].name + " " + c + ":" + v, text: clean(t), b: b, c: c, v: v } : null; }

  async function passage(b, c, v1, v2) { await ensureKJV(); var out = []; v1 = Math.max(1, v1 | 0 || 1); v2 = Math.max(v1, v2 | 0 || v1); for (var v = v1; v <= v2 && v < v1 + 40; v++) { var x = verse(b, c, v); if (x) out.push(x); } return out; }
  function findByReference(q) {
    var out = [], m; REF_RE.lastIndex = 0;
    while ((m = REF_RE.exec(String(q || "")))) {
      var bi = bookIdx(m[1], m[2]);
      if (bi < 0 && m[1]) { bi = bookIdx("", m[1] + m[2]); if (bi < 0) bi = bookIdx("", m[2]); }
      if (bi < 0) { REF_RE.lastIndex = m.index + m[0].toLowerCase().indexOf(m[2].toLowerCase(), m[1] ? m[1].length : 0) + m[2].length; continue; }
      var c = +m[3], v1 = m[4] ? +m[4] : 1, v2 = m[5] ? +m[5] : (m[4] ? v1 : 6);
      if (!m[4] && m[2].length < 3) continue;
      if (v2 < v1) { var x = v1; v1 = v2; v2 = x; }
      for (var v = v1; v <= v2 && v < v1 + 12; v++) { var hit = verse(bi, c, v); if (hit) out.push(hit); }
    }
    return out;
  }

  var STOP = {}; ("what does the bible say about is it a an and or of to in on for me my i do how should can are was be with that this you your we our they them he she his her who whom which why when where will would could about from at by as if so not no yes there their than then into out up down all any some get got have has had just like very much more most tell verse verses scripture scriptures god's" +
    " mean means meaning meanings meant define defines definition word words term explain explanation explaining tell telling told talk talking" +
    " here say says said saying please simpler simple simply again also really thing things sort show understand" +
    " chapter passage part line book bible's whats what's who's whos does did doing done am being been isn't").split(" ").forEach(function (w) { STOP[w] = 1; });
  function stem(w) {
    if (w.length > 4) w = w.replace(/(eth|est|ing|edst|ed|es|s)$/, "");
    if (w.length > 3) w = w.replace(/e$/, "").replace(/y$/, "i");
    return w;
  }
  function toks(s, keepStop) { return (String(s || "").toLowerCase().match(/[a-z]+/g) || []).filter(function (w) { return keepStop || !STOP[w]; }).map(stem); }
  var INV = null, DL = null, AVG = 0, TEXT2 = null, NORMS = null;
  var idxP = null;
  function buildIndexAsync() {
    if (INV) return Promise.resolve();
    if (idxP) return idxP;
    var verses = V;
    idxP = (async function () {
      var inv = new Map(), dl = new Uint16Array(verses.length), tot = 0, i = 0, nm = new Array(verses.length), t2 = new Map();
      while (i < verses.length) {
        var t0 = Date.now();
        for (; i < verses.length && Date.now() - t0 < 25; i++) {
          var t = toks(verses[i].text, true), tf = {};
          dl[i] = t.length; tot += t.length;
          for (var j = 0; j < t.length; j++) tf[t[j]] = (tf[t[j]] || 0) + 1;
          for (var w in tf) { var a = inv.get(w); if (!a) inv.set(w, a = []); a.push(i, tf[w]); }
          var nn = nm[i] = norm(verses[i].text); if (!t2.has(nn)) t2.set(nn, verses[i]);
        }
        if (i < verses.length) await new Promise(function (r) { setTimeout(r, 0); });
        if (V !== verses) return;
      }
      if (!INV) { INV = inv; DL = dl; AVG = tot / verses.length; }
      if (!TEXT2) { TEXT2 = t2; NORMS = nm; }
    })();
    idxP.then(function () { idxP = null; }, function () { idxP = null; });
    return idxP;
  }
  function buildIndex() {
    if (INV) return;
    INV = new Map(); DL = new Uint16Array(V.length); var tot = 0;
    for (var i = 0; i < V.length; i++) {
      var t = toks(V[i].text, true), tf = {};
      DL[i] = t.length; tot += t.length;
      for (var j = 0; j < t.length; j++) tf[t[j]] = (tf[t[j]] || 0) + 1;
      for (var w in tf) { var a = INV.get(w); if (!a) INV.set(w, a = []); a.push(i, tf[w]); }
    }
    AVG = tot / V.length;
  }
  var TOPICS = {
    anxiety: ["anxiety anxious worry worried worrying stress stressed nervous overwhelmed", "careful care troubled peace cast", "Philippians 4:6,Philippians 4:7,1 Peter 5:7,Matthew 6:34,John 14:27"],
    peace: ["peace calm rest restless", "peace rest quiet still", "John 14:27,Isaiah 26:3,Philippians 4:7,Matthew 11:28"],
    fear: ["fear afraid scared terrified frightened panic", "fear afraid dismayed courage", "Isaiah 41:10,2 Timothy 1:7,Psalms 56:3,Joshua 1:9"],
    forgiveness: ["forgive forgiveness forgiving forgiven guilt guilty shame sin sins", "forgive forgiven trespasses iniquity cleanse", "1 John 1:9,Ephesians 4:32,Colossians 3:13,Matthew 6:14"],
    prayer: ["pray prayer praying prayers", "pray prayer ask supplication", "Matthew 6:6,1 Thessalonians 5:17,James 5:16,Philippians 4:6"],
    grief: ["grief grieving grieve loss lost died death mourning mourn sad sorrow funeral", "mourn comfort sorrow tears brokenhearted", "Matthew 5:4,Psalms 34:18,Revelation 21:4,2 Corinthians 1:3"],
    faith: ["faith believe believing trust doubt doubts doubting", "faith believe trust", "Hebrews 11:1,Hebrews 11:6,Proverbs 3:5,Mark 11:24"],
    love: ["love loving loved", "love charity", "1 Corinthians 13:4,John 3:16,1 John 4:8,Romans 8:38,John 15:13"],
    salvation: ["saved salvation save eternal born again redeemed redemption", "salvation saved believe everlasting", "John 3:16,Romans 10:9,Ephesians 2:8,Acts 4:12"],
    strength: ["strength strong weak weakness tired weary exhausted", "strength strengthen weary power", "Isaiah 40:31,Philippians 4:13,2 Corinthians 12:9,Isaiah 41:10"],
    wisdom: ["wisdom wise decision decisions wisdom understanding", "wisdom understanding knowledge", "James 1:5,Proverbs 3:5,Proverbs 2:6,Proverbs 9:10"],
    marriage: ["marriage married marry husband wife spouse wedding divorce", "wife husband marriage cleave", "Genesis 2:24,Ephesians 5:25,Mark 10:9,Hebrews 13:4"],
    temptation: ["temptation tempted tempt addiction lust resist", "temptation tempted resist flee", "1 Corinthians 10:13,James 1:12,James 4:7,Matthew 26:41"],
    depression: ["depression depressed hopeless lonely alone despair down", "hope comfort brokenhearted heaviness", "Psalms 34:18,Psalms 42:11,Isaiah 41:10,Matthew 11:28"],
    anger: ["anger angry mad rage furious temper", "wrath anger angry", "Ephesians 4:26,James 1:19,Proverbs 15:1,Ephesians 4:31"],
    money: ["money rich wealth poor debt finances greed job", "money riches treasure mammon", "1 Timothy 6:10,Matthew 6:24,Hebrews 13:5,Matthew 6:19"],
    guidance: ["guidance guide direction lost plan purpose future path", "direct paths lead way", "Proverbs 3:5,Proverbs 3:6,Psalms 32:8,Jeremiah 29:11,Psalms 119:105"],
    grace: ["grace gracious mercy merciful undeserved unearned favor favour", "grace mercy gift", "Ephesians 2:8,Ephesians 2:9,2 Corinthians 12:9,Titus 2:11,Hebrews 4:16"],
    healing: ["heal healing healed sick sickness illness ill disease cancer hospital surgery pain", "heal healed sick health", "Jeremiah 17:14,James 5:15,Psalms 147:3,Isaiah 53:5,Exodus 15:26"],
    courage: ["courage courageous brave bravery bold boldness confidence", "courage strong dismayed bold", "Joshua 1:9,Deuteronomy 31:6,Psalms 27:1,Psalms 31:24,2 Timothy 1:7"],
    creation: ["creation create created creator world universe earth beginning evolution", "created heaven earth beginning made", "Genesis 1:1,Genesis 1:27,John 1:3,Colossians 1:16,Psalms 19:1,Hebrews 11:3"],
    prophecy: ["prophecy prophecies prophet prophets prophesy foretold messiah fulfilled", "prophecy prophet fulfilled", "Isaiah 53:5,Isaiah 7:14,Micah 5:2,Isaiah 9:6,2 Peter 1:21"],
    spirit: ["spirit holy ghost comforter pentecost", "spirit ghost comforter", "John 14:26,Acts 1:8,Galatians 5:22,Romans 8:26,Acts 2:4"],
    heaven: ["heaven heavenly afterlife paradise die dying dead", "heaven mansions paradise", "John 14:2,Revelation 21:4,Philippians 3:20,2 Corinthians 5:8,1 Thessalonians 4:17"],
    hope: ["hope hopeful hoping future", "hope expectation", "Romans 15:13,Jeremiah 29:11,Hebrews 6:19,Lamentations 3:22,Romans 5:5"],
    joy: ["joy happy happiness rejoice glad", "joy rejoice glad", "Nehemiah 8:10,Psalms 16:11,Philippians 4:4,John 15:11,Psalms 30:5"],
    patience: ["patience patient waiting wait", "patience wait patient", "Isaiah 40:31,James 1:4,Psalms 27:14,Romans 12:12,Galatians 6:9"],
    thanks: ["thankful thanks thanksgiving gratitude grateful", "thanks thanksgiving give", "1 Thessalonians 5:18,Psalms 100:4,Colossians 3:17,Psalms 107:1"],
    family: ["family children child kids parents parent mother father son daughter", "children father mother", "Proverbs 22:6,Ephesians 6:1,Ephesians 6:4,Exodus 20:12,Psalms 127:3"],
    humility: ["humble humility pride proud arrogant ego", "humble pride lowly", "James 4:6,Proverbs 16:18,Philippians 2:3,Micah 6:8,1 Peter 5:6"]
  };
  var TOPIC_T = {}; Object.keys(TOPICS).forEach(function (k) { TOPICS[k][0].split(" ").forEach(function (w) { TOPIC_T[w] = k; }); });
  function refVerse(r) { var m = /^(.*) (\d+):(\d+)$/.exec(r), bi = m ? bookIdx("", m[1]) : -1; return bi < 0 ? null : verse(bi, +m[2], +m[3]); }
  function searchKJV(q, opts) {
    opts = opts || {}; var k = opts.k || 5, skip = opts.skip || {};
    if (!V.length) return Object.assign([], { topics: [], coverage: 0, best: 0, terms: 0 });
    buildIndex();
    var raw = (String(q).toLowerCase().match(/[a-z]+/g) || []), topics = [];
    raw.forEach(function (w) { var t = TOPIC_T[w]; if (t && topics.indexOf(t) < 0) topics.push(t); });
    var qt = toks(q), uniq = qt.filter(function (w, i) { return qt.indexOf(w) === i; });
    var known = uniq.filter(function (w) { return INV.has(w); });
    var extra = []; topics.forEach(function (t) { toks(TOPICS[t][1]).forEach(function (w) { if (uniq.indexOf(w) < 0 && extra.indexOf(w) < 0) extra.push(w); }); });
    var sc = new Map(), hits = new Map(), N = V.length;
    function add(w, wt, own) {
      var a = INV.get(w); if (!a) return; var df = a.length / 2, idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      for (var j = 0; j < a.length; j += 2) { var d = a[j], tf = a[j + 1], s = idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * DL[d] / AVG)) * wt;
        sc.set(d, (sc.get(d) || 0) + s); if (own) hits.set(d, (hits.get(d) || 0) + 1); }
    }
    known.forEach(function (w) { add(w, 1, true); }); extra.forEach(function (w) { add(w, 0.35, false); });
    var arr = []; sc.forEach(function (s, d) { arr.push([d, s]); });
    arr.sort(function (a, b) { return b[1] - a[1]; });
    var top = arr.length ? arr[0][1] : 1, bestHits = 0;
    for (var i = 0; i < Math.min(arr.length, 30); i++) bestHits = Math.max(bestHits, hits.get(arr[i][0]) || 0);
    var out = [], seen = {};
    topics.forEach(function (t, ti) { TOPICS[t][2].split(",").forEach(function (r, ri) { var v = refVerse(r); if (v && !seen[v.ref] && !skip[v.ref]) { seen[v.ref] = 1; out.push({ ref: v.ref, text: v.text, score: top * (1.6 - ti * 0.2 - ri * 0.12) }); } }); });
    for (var j = 0; j < arr.length && out.length < k + 10; j++) { var vv = V[arr[j][0]]; if (seen[vv.ref] || skip[vv.ref]) continue; seen[vv.ref] = 1; out.push({ ref: vv.ref, text: vv.text, score: arr[j][1] }); }
    out.sort(function (a, b) { return b.score - a.score; });
    out = out.slice(0, k);
    out.topics = topics; out.terms = uniq.length; out.coverage = uniq.length ? known.length / uniq.length : 0; out.best = bestHits;
    return out;
  }
  function isOffTopic(direct, ranked) {
    if (direct.length || ranked.topics.length) return false;
    if (!ranked.length || !ranked.terms) return true;
    return ranked.coverage < 0.6 || ranked.best < Math.min(2, ranked.terms);
  }
  function offTopicReply(ranked) {
    var c = ranked && ranked[0], msg = "I searched the Bible text I have here and did not find a passage matching this question.\n\n";
    if (c) msg += "The closest verse my search found is " + c.ref + ": \"" + c.text + "\" - but it is only loosely related.\n\n";
    return msg + "Ask me anything about God, faith, or life and I will search the real verses for it.";
  }

  async function theologyTry(q, minTerms) {
    var T = window.BibleyTheology;
    if (!T || !T.search) return null;
    try {
      var hits = await T.search(q, { k: 3 });
      if (!hits || !hits.length) return null;
      if (minTerms > 1) hits = hits.filter(function (h) {
        var real = (h.matched_terms || []).filter(function (t) { return t !== "bible" && t !== "scripture" && t !== "scriptures"; });
        return real.length >= minTerms && (h.query_coverage || 0) >= 0.5;
      });
      return hits.length ? hits : null;
    } catch (e) { return null; }
  }
  function theologyNote(hits) {
    var works = []; hits.forEach(function (h) { var w = (h.author ? h.author + ", " : "") + (h.work || "") + (h.edition ? " (" + h.edition.replace(/, Gutenberg.*$/, "") + ")" : ""); if (works.indexOf(w) < 0) works.push(w); });
    return "I searched the Bible text I have here and did not find a passage matching this question.\n\nBut it does come up in historic Christian writings: " +
      hits.length + " matching passage" + (hits.length > 1 ? "s" : "") + " from " + works.join(" and ") +
      ". Those are their authors' words, not Scripture. The full passages are below - tap one to read it, with a link to the whole source for context.";
  }
  function theologyHtml(hits) {
    if (!hits || !hits.length) return "";
    return '<div class="lai-theo"><span>From historic Christian writings - not Scripture</span>' + hits.map(function (h) {
      var head = '<b>' + escH(h.work || "") + '</b>' + (h.section ? ' <u>' + escH(h.section) + '</u>' : '') + '<i>' + escH(h.author || "unknown author") + (h.edition ? ' \u00b7 ' + escH(h.edition) : '') + (h.usedInAnswer ? ' \u00b7 given to the AI with the verses' : '') + '</i>';
      var snippet = escH((h.text || "").slice(0, 140)) + (h.text && h.text.length > 140 ? "\u2026" : "");
      var link = h.source_url ? '<a class="lai-theo-src" href="' + escH(h.source_url) + '" target="_blank" rel="noopener">Read this in the full public-domain source text</a>' : "";
      return '<details class="lai-theo-card"><summary>' + head + '<em>' + snippet + '</em><u class="lai-theo-more">tap to read the full passage</u></summary><div class="lai-theo-full">' + escH(h.text || "") + "</div>" + link + "</details>";
    }).join("") + "</div>";
  }

  var SYSTEM = "You are Bibley, a warm, knowledgeable, context-aware assistant inside a Bible app, running right on this device. You can define words, explain passages in context, answer follow-up questions, and answer general questions clearly in plain language - not only Bible trivia. When King James verses or historic Christian writings are given to you, use them naturally when they really help, and if you quote a Bible verse, quote it word for word from the text given - never invent a verse. If a question does not need a Bible passage (a word meaning, history, or a general question), simply answer it directly and helpfully. You are gentle: you never condemn the person asking.";
  var INSTRUCTIONS = "How to answer:\n1. Start with a short, warm reply that answers the question directly and talks to the person as \"you\" (2 to 4 plain sentences). If it asks what a word means, start with the meaning of the word. Use what the person is reading and the earlier conversation to understand what they mean (\"this\", \"that\", \"it\", \"explain that simpler\").\n2. If one or two of the verses above really help, write a line that says only Scripture: and under it each verse on its own line in exactly this shape: the reference copied letter for letter, then a colon, then the exact words inside quote marks. Never change a word of a quote and never quote a verse that is not listed above. If no verse fits, leave this part out.\n3. Then a line that says only Interpretation: and one or two sentences on what it means.\n4. Then a line that says only For your life: and one or two short, kind, practical sentences for the person.";
  var TEACH_RULE = "\n3. If one of the teachings above really helps, you may add one short sentence that starts 'Teaching:' and names its author and work (for example: Teaching: Augustine, Confessions, says that ...). A teaching is a person's words, never Scripture: do not quote it as a verse.";
  function clip(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "\u2026" : t; }
  function readingLine(ctx, small) {
    if (!ctx || (!ctx.ref && !ctx.text && !ctx.chapter)) return "";
    var s = "";
    if (ctx.ref || ctx.text) s += "The person is reading " + (ctx.ref || "a verse") + (ctx.version ? " (" + ctx.version + ")" : "") + (ctx.text ? ": \"" + clip(ctx.text, small ? 260 : 420) + "\"" : "") + "\n";
    if (ctx.chapter && !small) s += "Chapter on screen" + (ctx.chapterRef ? " (" + ctx.chapterRef + ")" : "") + ": " + clip(ctx.chapter, 900) + "\n";
    return s + "\n";
  }
  function userPrompt(q, picked, teach, ctx, weak, small) {
    var t = teach && teach.length ? "\n\nTeachings from historic Christian writers (their own words, not Scripture):\n" + teach.map(function (x) { return x.label + ": \"" + x.excerpt + "\""; }).join("\n") : "";
    var vs = picked && picked.length ? "\n\n" + (weak ? "King James verses that might relate (use one only if it really fits the question):\n" : "Real King James Bible verses found for this question:\n") +
      picked.map(function (v) { return v.ref + ": " + v.text; }).join("\n") : "";
    return readingLine(ctx, small) + "Question: " + q + vs + t + "\n\n" + INSTRUCTIONS + (t ? TEACH_RULE : "");
  }
  function historyTurns(hist, q, small) {
    var out = [], n = small ? 4 : 6, max = small ? 280 : 600;
    (Array.isArray(hist) ? hist : []).forEach(function (m) {
      if (!m) return; var role = m.role === "assistant" || m.role === "ai" ? "assistant" : m.role === "user" ? "user" : null;
      var c = clip(m.content != null ? m.content : m.text, max); if (!role || !c) return;
      if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += "\n" + c; else out.push({ role: role, content: c });
    });
    if (out.length && out[out.length - 1].role === "user" && norm(out[out.length - 1].content) === norm(clip(q, max))) out.pop();
    if (out.length && out[out.length - 1].role === "user") out.pop();
    out = out.slice(-n); while (out.length && out[0].role !== "user") out.shift();
    return out;
  }
  function buildMessages(q, picked, modelId, teach, ctx, weak) {
    var mi = modelInfo(modelId), msgs = mi.noSystem ? [] : [{ role: "system", content: SYSTEM }];
    historyTurns(ctx && ctx.history, q, mi.small).forEach(function (m) { msgs.push(m); });
    msgs.push({ role: "user", content: userPrompt(q, (picked || []).slice(0, mi.small ? 5 : 8), teach, ctx, weak, mi.small) });
    if (mi.noSystem) msgs[0] = { role: "user", content: SYSTEM + "\n\n" + msgs[0].content };
    return msgs;
  }

  var TEACH_RE = /\b(teach|teaches|teaching|teachings|taught|doctrines?|doctrinal|theolog\w*|church fathers?|fathers of the church|augustine|calvin|calvinis\w*|reformed|reformers?|reformation|predestin\w*|elect|election|trinity|triune|original sin|free will|freedom of (the )?will|providence|sovereignty|sacraments?|baptism|justification|justified|sanctification|atonement|incarnation|creeds?|catechism|confessions|institutes|heresy|heretics?|what do christians believe|christians? believe|church teach\w*|historic(al)? christian)\b/i;
  function wantsTeaching(q) { return TEACH_RE.test(String(q || "")); }
  function shortLabel(h) {
    var a = String(h.author || "").replace(/ of hippo$/i, "").split(" ").pop() || "Unknown author";
    var w = /confessions/i.test(h.work || "") ? "Confessions" : (/institutes/i.test(h.work || "") ? "Institutes" : String(h.work || "").split(",")[0]);
    var sec = String(h.section || "").split(".")[0].replace(/\s+/g, " ").trim().toLowerCase().replace(/^(book|chapter)\b/, function (x) { return x[0].toUpperCase() + x.slice(1); });
    return a + ", " + w + (sec && sec.length < 24 ? " (" + sec.replace(/\b([ivxlc]+)\b/g, function (x) { return x.toUpperCase(); }) + ")" : "");
  }
  function teachExcerpt(text, terms, max) {
    text = String(text || "").replace(/\s+/g, " ").trim(); if (text.length <= max) return text;
    var ss = text.match(/[^.!?;]+[.!?;]+["')\]]*\s*|[^.!?;]+$/g) || [text], t = (terms || []).map(function (x) { return String(x).toLowerCase(); });
    var sc = ss.map(function (x) { var l = x.toLowerCase(), n = 0; t.forEach(function (w) { if (l.indexOf(w) >= 0) n++; }); return n; });
    var best = 0; for (var i = 1; i < ss.length; i++) if (sc[i] > sc[best]) best = i;
    var lo = best, hi = best, out = ss[best].trim();
    while (out.length < max) {
      var nx = hi + 1 < ss.length ? ss[hi + 1] : null, pv = lo > 0 ? ss[lo - 1] : null;
      if (nx && (out + " " + nx.trim()).length <= max) { hi++; out = out + " " + nx.trim(); }
      else if (pv && (pv.trim() + " " + out).length <= max) { lo--; out = pv.trim() + " " + out; }
      else break;
    }
    var cut = out.length > max; if (cut) out = out.slice(0, max - 3).replace(/\s+\S*$/, "").replace(/[,;:]$/, "");
    return (lo > 0 ? "..." : "") + out + ((cut || hi < ss.length - 1) && !/[.!?]["')\]]*$/.test(out) ? "..." : "");
  }
  function pickTeachings(hits, question, mi) {
    if (!hits || !hits.length) return [];
    var intent = wantsTeaching(question), n = mi.small ? 1 : 2, max = mi.small ? 220 : 300;
    return hits.filter(function (h) { return h && h.text && (intent || (h.query_coverage || 0) >= 0.75); }).slice(0, n)
      .map(function (h) { return { id: h.id, label: shortLabel(h), excerpt: teachExcerpt(h.text, h.matched_terms, max), author: h.author, work: h.work, section: h.section, source_url: h.source_url }; });
  }
  function settleWithin(p, ms) { return Promise.race([Promise.resolve(p).catch(function () { return null; }), new Promise(function (r) { setTimeout(function () { r(null); }, ms); })]); }

  function norm(s) { return String(s || "").replace(/\s+([,.;:!?])/g, "$1").replace(/[\u201c\u201d"*]/g, "").replace(/\s+/g, " ").trim().toLowerCase(); }
  function words(s) { return norm(s).replace(/[^a-z0-9 ]/g, "").split(" ").filter(Boolean); }
  function sim(a, b) {
    var x = words(a), y = words(b); if (!x.length || !y.length) return 0;
    var prev = new Array(y.length + 1).fill(0);
    for (var i = 1; i <= x.length; i++) { var cur = [0]; for (var j = 1; j <= y.length; j++) cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); prev = cur; }
    return 2 * prev[y.length] / (x.length + y.length);
  }
  var LINE_RE = /^\s*(?:[-*\u2022]|\d+[.)])?\s*\**([1-3]?\s?[A-Za-z][A-Za-z ]*?\s\d{1,3}:\d{1,3})\**\s*[:\-\u2013\u2014]\s*[\"'\u201c*]+(.+?)[\"'\u201d*]+\s*$/;
  function repairQuotes(reply, picked) {
    picked = picked || []; var fixed = 0, dropped = 0;
    if (!TEXT2 && V.length) { TEXT2 = new Map(); V.forEach(function (v) { var n = norm(v.text); if (!TEXT2.has(n)) TEXT2.set(n, v); }); }
    var out = String(reply || "").split("\n").map(function (line) {
      var m = LINE_RE.exec(line); if (!m) return line;
      var claimed = m[1].trim(), quote = m[2].trim(), n = norm(quote), hit = TEXT2 && TEXT2.get(n);
      if (!hit && n.length >= 25 && V.length) { var c = NORMS && NORMS.length === V.length ? V.filter(function (v, k) { return NORMS[k].indexOf(n) >= 0; }) : V.filter(function (v) { return norm(v.text).indexOf(n) >= 0; }); if (c.length === 1) hit = c[0]; }
      if (!hit) {
        var pool = picked.slice(), cr = findByReference(claimed); if (cr[0]) pool.unshift(cr[0]);
        var best = null, bs = 0; pool.forEach(function (v) { var s = sim(quote, v.text); if (s > bs) { bs = s; best = v; } });
        if (best && bs >= 0.6) { hit = best; fixed++; return best.ref + ": \"" + best.text + "\""; }
      }
      if (!hit) { dropped++; return null; }
      if (hit.ref.toLowerCase() !== claimed.toLowerCase().replace(/^psalm /, "psalms ")) fixed++;
      return hit.ref + ": \"" + quote + "\"";
    }).filter(function (l) { return l !== null; }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
    api.lastRepair = { fixed: fixed, dropped: dropped };
    return out;
  }
  var EXAMPLE_REFS = { "Luke 6:36": 1, "Philippians 4:6": 1, "Matthew 6:34": 1 };
  function dropExampleCopies(text, picked) {
    picked = picked || []; var have = {}, dropped = 0; picked.forEach(function (v) { have[v.ref] = 1; });
    var lines = String(text || "").split("\n").filter(function (l) { var m = LINE_RE.exec(l); if (!m) return true; var v = findByReference(m[1])[0]; if (v && EXAMPLE_REFS[v.ref] && !have[v.ref]) { dropped++; return false; } return true; });
    return lines.join("\n").replace(/^\s+/, "").replace(/\n{3,}/g, "\n\n").trim();
  }
  function stripThink(t) { return String(t || "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/<\/?think>/g, "").replace(/^\s+/, ""); }

  var subs = [];
  function emit() { var s = status(); subs.forEach(function (f) { try { f(s); } catch (e) {} }); pill(); }
  function getConfig() { var c = {}; try { c = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
    var out = { mode: !NO_LOCAL && c.mode === "local" && c.localPicked ? "local" : "cloud", cloud: ["gemini", "qwen"].indexOf(c.cloud) >= 0 ? c.cloud : "groq", backend: ["webgpu", "cpu"].indexOf(c.backend) >= 0 ? c.backend : "auto", modelId: validId(c.modelId) ? c.modelId : DEFAULT_ID,
      tier: c.tier === "bcloud" || c.tier === "api" ? c.tier : "auto", bc: c.bc === "bc3" || c.bc === "bcl" ? c.bc : "bc4" };
    if (c.mode !== out.mode || c.modelId !== out.modelId || c.cloud !== out.cloud) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign({}, c, out))); } catch (e) {} }
    return out; }
  function setConfig(p) { p = Object.assign({}, p || {}); if (p.mode !== "cloud" && p.mode !== "local") delete p.mode; if (["groq", "gemini", "qwen"].indexOf(p.cloud) < 0) delete p.cloud; if (!validId(p.modelId)) delete p.modelId;
    if (["bcloud", "api", "auto"].indexOf(p.tier) < 0) delete p.tier; if (p.bc !== "bc3" && p.bc !== "bc4" && p.bc !== "bcl") delete p.bc;
    var raw = {}; try { raw = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {} var c = Object.assign({}, raw, getConfig(), p);
    if (p.mode) c.localPicked = p.mode === "local"; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} c = getConfig(); emit(); return c; }
  var API_NAMES = { groq: "Bibley Pro", gemini: "Bibley Flash", qwen: "Bibley Plus" };
  var API_ABOUT = { groq: "Thorough answers \u00b7 Bibley Flash backs it up", gemini: "Quick answers \u00b7 Bibley Pro backs it up", qwen: "Careful reasoning \u00b7 Bibley Pro and Flash back it up" };
  function cloudName(c) { c = c || getConfig().cloud; return API_NAMES[c] || API_NAMES.groq; }
  function backupName(c) { c = c || getConfig().cloud; return c === "groq" ? API_NAMES.gemini : API_NAMES.groq; }
  function bcStatus() { var C = window.BibleyCloudAI; return C && C.status ? C.status() : "signedout"; }
  function cloudTier(cfg) { cfg = cfg || getConfig(); var ok = !!(window.BibleyCloudAI && window.BibleyCloudAI.available());
    if (cfg.tier === "api") return "api"; if (cfg.tier === "bcloud") return ok ? "bcloud" : "api"; return ok ? "bcloud" : "api"; }
  function bcName(id) { return id === "bc3" ? "Bibley Cloud 3.0" : id === "bcl" ? "Bibley Xeon" : "Bibley Cloud 4.0"; }
  function isOffline() { return navigator.onLine === false; }
  var capsP = null;
  function detectCapabilities() {
    if (capsP) return capsP;
    capsP = (async function () {
      var ua = navigator.userAgent || "", ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
      var c = { webgpu: false, f16: false, wasm: typeof WebAssembly === "object", ios: ios, mobile: ios || /Android|Mobi/i.test(ua), adapter: "" };
      try { c.simd = c.wasm && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 22, 1, 20, 0, 253, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 11])); } catch (e) { c.simd = false; }
      c.isolated = typeof crossOriginIsolated !== "undefined" && crossOriginIsolated === true && typeof SharedArrayBuffer === "function";
      c.threads = c.isolated ? llamaOpts().threads : 1;
      try { if (navigator.gpu) { var a = await navigator.gpu.requestAdapter(); if (a) { c.webgpu = true; c.f16 = !!(a.features && a.features.has("shader-f16")); try { var info = a.info || (a.requestAdapterInfo && await a.requestAdapterInfo()); c.adapter = (info && (info.vendor || info.description)) || ""; } catch (e) {} } } } catch (e) {}
      c.recommended = c.simd ? "llamacpp" : (c.webgpu ? "webgpu" : "cpu");
      c.label = (c.simd ? "Detected: fast CPU engine, " + (c.threads > 1 ? c.threads + " cores" : "1 core") : (c.wasm ? "Detected: basic CPU mode" : "Detected: this browser can't run on-device AI")) + (c.webgpu ? " \u00b7 WebGPU available" + (c.f16 ? " (f16)" : "") : "");
      return c;
    })();
    return capsP;
  }
  var st = { state: "idle", backend: "", percent: 0, text: "", modelId: "", error: "" };
  function status() { return Object.assign({}, st, { config: getConfig() }); }
  function set(p) { Object.assign(st, p); emit(); }
  function gpuId(mi, c) { if (!mi.webgpu || !c.webgpu) return null; return c.f16 ? (mi.webgpu.f16 || mi.webgpu.f32) : mi.webgpu.f32; }
  var failedBe = {};
  async function backendChain(cfg, mi) { var c = await detectCapabilities(); mi = mi || modelInfo(cfg.modelId);
    var ll = mi.gguf && c.simd ? "llamacpp" : null, gpu = mi.webgpu && gpuId(mi, c) ? "webgpu" : null, cpu = mi.cpu && c.wasm ? "cpu" : null, ch;
    if (cfg.backend === "webgpu") ch = [gpu, ll, gpu || ll ? null : (mi.webgpu ? "webgpu" : cpu)];
    else if (cfg.backend === "cpu") ch = [ll, cpu];
    else ch = [ll, gpu, !ll && !gpu ? cpu : null];
    ch = ch.filter(function (b, i, a) { return b && a.indexOf(b) === i; });
    var ok = ch.filter(function (b) { return !failedBe[b]; });
    return ok.length ? ok : ch; }
  async function backendFor(cfg, mi) { return (await backendChain(cfg, mi))[0] || "cpu"; }
  async function availability(modelId) {
    if (NO_LOCAL) return { ok: false, backend: "", note: NO_LOCAL_MSG };
    var mi = modelInfo(modelId), c = await detectCapabilities(), be = await backendFor(getConfig(), mi), cfgBe = getConfig().backend;
    if (be === "webgpu" && !gpuId(mi, c)) return { ok: false, backend: be, note: !c.webgpu ? "Needs WebGPU, which this browser doesn't have" : "Needs WebGPU with shader-f16 here" + (mi.cpu ? ". Choose Auto or CPU" : "") };
    if ((be === "cpu" || be === "llamacpp") && !c.wasm) return { ok: false, backend: be, note: "This browser can't run on-device AI" };
    var fell = cfgBe !== "auto" && (cfgBe === "webgpu") !== (be === "webgpu");
    return { ok: true, backend: be, note: (be === "webgpu" ? "Runs on WebGPU here" : be === "llamacpp" ? "Runs on CPU here, " + (c.threads > 1 ? c.threads + " cores" : "1 core") : "Runs on CPU here") + (fell ? " (no " + (cfgBe === "webgpu" ? "WebGPU" : "CPU") + " build)" : "") };
  }

  var eng = null, loadP = null;
  function loadModel(onProgress, modelId) {
    if (onProgress && typeof onProgress === "object") { modelId = onProgress.modelId; onProgress = onProgress.onProgress; }
    if (NO_LOCAL) return Promise.reject(noLocalErr());
    var mi = modelInfo(modelId);
    var prog = function (p) { set({ percent: p.percent, text: p.text, state: "loading" }); if (onProgress) try { onProgress(p); } catch (e) {} };
    return (async function () {
      var cfg = getConfig(), chain = await backendChain(cfg, mi), be = chain[0] || "cpu", key = mi.id + "|" + cfg.backend;
      if (eng && eng.key === key) return eng;
      if (loadP && loadP.key === key) return loadP;
      if (loadP) { try { await loadP; } catch (e) {} }
      if (eng && eng.key === key) return eng;
      if (eng) await unload();
      var loadOne = function (b) { return loadInWorker(prog, mi, b).catch(function (e) { if (!e || !e.noWorker || b === "llamacpp") throw e; try { console.warn("[Bibley AI] worker unavailable, loading on the main thread", e.cause || e); } catch (x) {} return b === "webgpu" ? loadWebLLM(prog, mi) : loadCPU(prog, mi); }); };
      var tryFrom = function (i, lastErr) {
        if (i >= chain.length) return Promise.reject(lastErr || new Error(mi.name + " can't run on this device"));
        var b = chain[i]; if (i > 0) set({ backend: b, percent: 0, text: "Trying another way to run " + mi.name + "..." });
        return loadOne(b).then(function (e) { e.backend = e.backend || b; return e; }, function (err) {
          failedBe[b] = true; try { console.warn("[Bibley AI] " + b + " failed to load" + (i + 1 < chain.length ? ", trying " + chain[i + 1] : ""), err); } catch (x) {}
          if (WK) { try { WK.terminate(); } catch (x) {} WK = null; for (var k in wkJobs) delete wkJobs[k]; }
          return tryFrom(i + 1, err); });
      };
      var p = tryFrom(0).then(function (e) { e.key = key; e.model = mi.id; eng = e; loadP = null; set({ state: "ready", backend: e.backend, model: mi.id, modelId: e.modelId, percent: 100, text: mi.name + " is ready", error: "" }); return e; },
        function (e) { loadP = null; if (e && e.message) try { e.message = scrub(e.message, mi); } catch (x) {}
          set({ state: "error", model: mi.id, error: scrub(e && e.message || e, mi), text: "Couldn't load " + mi.name }); throw e; });
      p.key = key; loadP = p; set({ state: "loading", backend: be, model: mi.id, percent: 0, text: "Starting...", error: "" });
      return p;
    })();
  }
  var WK = null, wkSeq = 0, wkJobs = {}, curGen = null, genQ = Promise.resolve(), pending = [];
  function worker() {
    if (WK) return WK;
    if (typeof Worker !== "function") throw Object.assign(new Error("no Worker"), { noWorker: true });
    WK = new Worker("bibley-ai-worker.js", { type: "module" });
    WK.onmessage = function (ev) { var m = ev.data || {}, j = wkJobs[m.id]; if (!j) return;
      if (m.t === "prog" && j.prog) j.prog(m); else if (m.t === "delta" && j.delta) j.delta(m.text);
      else if (m.t === "ready" || m.t === "done" || m.t === "unloaded") { delete wkJobs[m.id]; j.ok(m); } else if (m.t === "err") { delete wkJobs[m.id]; j.no(new Error(m.error)); } };
    WK.onerror = function (e) { var err = Object.assign(new Error("worker failed: " + (e && e.message || "error")), { noWorker: true }); for (var k in wkJobs) { wkJobs[k].no(err); delete wkJobs[k]; } try { WK.terminate(); } catch (x) {} WK = null; };
    return WK;
  }
  function wkCall(msg, handlers) { return new Promise(function (ok, no) { var w; try { w = worker(); } catch (e) { no(e); return; } var id = ++wkSeq; wkJobs[id] = Object.assign({ ok: ok, no: no }, handlers || {}); msg.id = id; w.postMessage(msg); }); }
  async function loadInWorker(prog, mi, be) {
    var c = await detectCapabilities(), gid = null;
    if (be === "webgpu") {
      if (!c.webgpu) throw new Error(mi.cpu ? "WebGPU is not available in this browser" : mi.name + " needs WebGPU, which this browser doesn't have");
      gid = gpuId(mi, c); if (!gid) throw new Error(mi.name + " needs WebGPU with shader-f16 here. Choose Auto or CPU in Settings > AI Engine");
    } else if (be === "llamacpp") { if (!mi.gguf || !c.simd) throw new Error(mi.name + " can't use the fast CPU engine in this browser"); }
    else if (!mi.cpu) throw new Error(mi.name + " has no CPU build. It needs WebGPU");
    var lo = llamaOpts();
    var r = await wkCall({ t: "load", backend: be, gpuId: gid, cpu: mi.cpu, rev: mi.rev || null, dtype: mi.dtype, eos: mi.eos || null, webllmUrl: WEBLLM_URL, tjsUrl: TJS_URL,
        gguf: be === "llamacpp" ? (lo.gguf || mi.gguf) : null, wllamaUrl: WLLAMA_URL, wllamaWasm: WLLAMA_WASM, nCtx: lo.nCtx, nBatch: lo.nBatch, threads: lo.threads },
      { prog: function (m) { prog({ percent: m.percent, stage: m.stage, text: m.stage === "download" ? "Downloading " + mi.name + "... " + scrub(m.text, mi) : scrub(m.text, mi) || "Loading " + mi.name + "..." }); } });
    if (be === "llamacpp") api.llama = { threads: r.threads, multithread: !!r.multithread, isolated: !!r.isolated, file: String(lo.gguf || mi.gguf).split("/").pop() };
    return { backend: be, modelId: r.modelId, worker: true,
      gen: function (msgs, onDelta, o) {
        o = o || {}; var max = Math.max(16, Math.min(MAX_NEW, o.max || MAX_NEW));
        var me = { abort: function () { me.dead = true; if (curGen === me) { try { WK && WK.postMessage({ t: "abort" }); } catch (e) {} hardStop(me); } } };
        var p = genQ.then(function () { if (me.dead) return { aborted: true }; curGen = me; return wkCall({ t: "gen", msgs: msgs, max: max, thinking: !!mi.thinking }, { delta: function (d) { if (!me.dead) onDelta(d); } }); });
        genQ = p.catch(function () {}); pending.push(me); p.then(rm, rm); function rm() { pending = pending.filter(function (x) { return x !== me; }); }
        return p.then(function (r) { me.settled = true; if (curGen === me) curGen = null; if (r && r.timings) api.lastTimings = r.timings; return r; }, function (e) { me.settled = true; if (curGen === me) curGen = null; throw e; });
      },
      unload: function () { return wkCall({ t: "unload" }).catch(function () {}); } };
  }
  function hardStop(me) {
    setTimeout(function () {
      if (!me.dead || me.settled || !WK) return;
      try { WK.terminate(); } catch (e) {} WK = null;
      for (var k in wkJobs) { var j = wkJobs[k]; delete wkJobs[k]; j.ok({ t: "done", aborted: true, killed: true }); }
      if (eng && eng.worker) { eng = null; loadP = null; set({ state: "idle", model: "", modelId: "", percent: 0, text: "" }); }
    }, 400);
  }
  var stoppedAt = 0;
  function abort() { var n = pending.length; if (n || curGen) stoppedAt = Date.now(); pending.slice().forEach(function (g) { g.abort(); }); if (curGen) { curGen.abort(); curGen = null; } return n > 0; }
  async function loadWebLLM(prog, mi) {
    var c = await detectCapabilities();
    if (!c.webgpu) throw new Error(mi.cpu ? "WebGPU is not available in this browser" : mi.name + " needs WebGPU, which this browser doesn't have. Pick a model that runs on CPU in Settings > AI Engine");
    var id = gpuId(mi, c);
    if (!id) throw new Error(mi.name + " needs WebGPU with shader-f16 here. " + (mi.cpu ? "Choose Auto or CPU in Settings > AI Engine" : "Pick a model that runs on CPU in Settings > AI Engine"));
    prog({ percent: 0, stage: "engine", text: "Loading WebLLM..." });
    var W = await import(WEBLLM_URL);
    var e = await W.CreateMLCEngine(id, { initProgressCallback: function (r) { prog({ percent: Math.round((r.progress || 0) * 100), stage: /fetch|download|loading model from cache/i.test(r.text || "") ? "download" : "load", text: scrub(r.text || "", mi) }); } });
    return { backend: "webgpu", modelId: id, raw: e, gen: async function (msgs, onDelta) {
      var req = { messages: msgs, stream: true, temperature: 0.1, max_tokens: Math.min(MAX_NEW, (arguments[2] || {}).max || MAX_NEW) }; if (mi.thinking) req.extra_body = { enable_thinking: false };
      var s = await e.chat.completions.create(req);
      for await (var ch of s) { var d = ch.choices && ch.choices[0] && ch.choices[0].delta && ch.choices[0].delta.content; if (d) onDelta(d); }
    }, unload: function () { return e.unload(); } };
  }
  async function loadCPU(prog, mi) {
    if (!mi.cpu) throw new Error(mi.name + " has no CPU build. It needs WebGPU: pick Auto or WebGPU, or another model, in Settings > AI Engine");
    prog({ percent: 0, stage: "engine", text: "Loading the CPU engine..." });
    var T = await import(TJS_URL);
    T.env.allowLocalModels = false; T.env.useBrowserCache = true;
    var files = {};
    var cb = function (x) {
      if (!x || !x.file) return;
      if (x.status === "progress" || x.status === "done") { var f = files[x.file] || (files[x.file] = { l: 0, t: 0 }); if (x.total) f.t = x.total; f.l = x.status === "done" ? f.t : (x.loaded || 0); }
      var l = 0, t = 0; for (var k in files) { l += files[k].l; t += files[k].t; }
      if (t) prog({ percent: Math.min(99, Math.round(l / t * 100)), stage: "download", text: "Downloading " + mi.name + "... " + Math.round(l / 1048576) + " of " + Math.round(t / 1048576) + " MB" });
    };
    var tok = await T.AutoTokenizer.from_pretrained(mi.cpu, Object.assign({ progress_callback: cb }, mi.rev ? { revision: mi.rev } : {}));
    var model = await T.AutoModelForCausalLM.from_pretrained(mi.cpu, Object.assign({ dtype: mi.dtype, device: "wasm", progress_callback: cb }, mi.rev ? { revision: mi.rev } : {}));
    var extra = {}, names = (model.sessions && model.sessions.model && model.sessions.model.inputNames) || [];
    if (names.indexOf("num_logits_to_keep") >= 0 && typeof BigInt64Array !== "undefined") { if (model.forward_params && model.forward_params.indexOf("num_logits_to_keep") < 0) model.forward_params.push("num_logits_to_keep"); extra.num_logits_to_keep = new T.Tensor("int64", new BigInt64Array([BigInt(1)]), []); }
    if (mi.eos) extra.eos_token_id = mi.eos;
    return { backend: "cpu", modelId: mi.cpu + (mi.rev ? "@" + mi.rev.slice(0, 7) : "") + " (" + mi.dtype + ")", raw: model, tokenizer: tok, gen: async function (msgs, onDelta, gopts) {
      var o = { add_generation_prompt: true, return_dict: true }; if (mi.thinking) o.enable_thinking = false;
      var inp = tok.apply_chat_template(msgs, o);
      var streamer = new T.TextStreamer(tok, { skip_prompt: true, skip_special_tokens: true, callback_function: function (t) { if (t) onDelta(t); } });
      await model.generate(Object.assign({}, inp, extra, { max_new_tokens: Math.min(MAX_NEW, (gopts || {}).max || MAX_NEW), do_sample: false, repetition_penalty: 1.1, streamer: streamer }));
    }, unload: function () { return model.dispose && model.dispose(); } };
  }
  async function unload() { var e = eng; eng = null; if (e && e.unload) { try { await e.unload(); } catch (x) {} } set({ state: "idle", model: "", modelId: "", percent: 0, text: "" }); }
  async function opfsCache() { try { if (!navigator.storage || !navigator.storage.getDirectory) return null; return await (await navigator.storage.getDirectory()).getDirectoryHandle("cache"); } catch (e) { return null; } }
  async function opfsNames(dir) { var out = []; try { for await (var k of dir.keys()) out.push(k); } catch (e) {} return out; }
  async function clearCache(modelId) {
    var mi = modelId ? modelInfo(modelId) : null;
    if (!mi || (eng && eng.model === mi.id)) await unload(); var n = 0;
    if (WK) { try { WK.terminate(); } catch (e) {} WK = null; }
    var dir = await opfsCache();
    if (dir) for (var nm of await opfsNames(dir)) { if (!/\.gguf$/i.test(nm) || (mi && !mi.cacheRe.test(nm))) continue; try { await dir.removeEntry(nm); n++; } catch (e) {} }
    if (window.caches) for (var k of await caches.keys()) {
      if (!/^webllm|^tvmjs|^transformers-cache/.test(k)) continue;
      if (!mi) { await caches.delete(k); n++; continue; }
      var c = await caches.open(k), rs = await c.keys();
      for (var r of rs) if (mi.cacheRe.test(r.url)) { await c.delete(r); n++; }
    }
    set({ state: "idle", text: (mi ? mi.name : "Local models") + " removed from this device" });
    return n;
  }
  async function isCached(modelId) {
    var mi = modelInfo(modelId);
    try { var dir = await opfsCache(); if (dir && mi.gguf) { var ns = await opfsNames(dir); if (ns.some(function (k) { return /^__metadata__[0-9a-f]+_/i.test(k) && /\.gguf$/i.test(k) && (mi.doneRe || mi.cacheRe).test(k); })) return true; } } catch (e) {}
    try { if (!window.caches) return false; var ks = await caches.keys();
      for (var k of ks) { if (!/^webllm\/model|^transformers-cache/.test(k)) continue; var c = await caches.open(k), r = await c.keys();
        if (r.some(function (q) { return mi.cacheRe.test(q.url) && /params_shard|\.onnx/.test(q.url); })) return true; }
    } catch (e) {} return false;
  }

  function cleanCtx(c) {
    if (!c || typeof c !== "object") return null;
    var o = { ref: c.ref ? String(c.ref).slice(0, 60) : "", text: c.text ? String(c.text).slice(0, 1200) : "", version: c.version ? String(c.version).slice(0, 40) : "",
      chapter: c.chapter ? String(c.chapter).slice(0, 4000) : "", chapterRef: c.chapterRef ? String(c.chapterRef).slice(0, 60) : "", history: Array.isArray(c.history) ? c.history.slice(-12) : [] };
    return o.ref || o.text || o.chapter || o.history.length ? o : null;
  }
  async function retrieve(question, modelId, ctx) {
    await ensureKJV(); ctx = cleanCtx(ctx);
    var direct = findByReference(question).slice(0, 6), skip = {}, onScreen = [];
    if (ctx && ctx.ref) onScreen = findByReference(ctx.ref).slice(0, 3);
    var sq = question;
    if (!toks(question).length && ctx && ctx.history.length) {
      var lastU = ctx.history.filter(function (m) { return m && m.role === "user" && norm(m.content || m.text) !== norm(question); }).pop();
      if (lastU) sq = String(lastU.content || lastU.text || "") + " " + question;
    }
    direct.concat(onScreen).forEach(function (v) { skip[v.ref] = 1; });
    var ranked = toks(sq).length ? searchKJV(sq, { k: 5, skip: skip }) : Object.assign([], { topics: [], coverage: 0, best: 0, terms: 0 });
    var weak = isOffTopic(direct.concat(onScreen), ranked);
    var seen = {}, picked = direct.concat(onScreen, weak ? ranked.slice(0, 3) : ranked).filter(function (v) { if (seen[v.ref]) return false; seen[v.ref] = 1; return true; }).slice(0, 8);
    return { direct: direct, onScreen: onScreen, ranked: ranked, topics: ranked.topics, weak: weak, offTopic: false, context: ctx, picked: picked,
      messages: buildMessages(question, picked, modelId, null, ctx, weak), model: modelInfo(modelId).id };
  }
  function citedVerses(text, picked) {
    var out = [], seen = {};
    String(text || "").split("\n").forEach(function (l) { var m = LINE_RE.exec(l); if (!m) return; var v = findByReference(m[1])[0]; if (v && !seen[v.ref]) { seen[v.ref] = 1; out.push(v); } });
    if (!out.length) (picked || []).slice(0, 3).forEach(function (v) { var x = findByReference(v.ref)[0]; if (x && !seen[x.ref]) { seen[x.ref] = 1; out.push(x); } });
    return out.map(function (v) { return { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v }; });
  }
  async function prepareAsk(question, opts) {
    opts = opts || {}; var mi = modelInfo(opts.modelId);
    var R = await retrieve(question, mi.id, opts.context), intent = wantsTeaching(question);
    R.theologyP = theologyTry(question, intent ? 1 : 2);
    var wait = opts.teachWaitMs != null ? opts.teachWaitMs : (intent ? 2500 : 1200);
    R.teachings = pickTeachings(await settleWithin(R.theologyP, wait), question, mi);
    if (R.teachings.length) R.messages = buildMessages(question, R.picked, mi.id, R.teachings, R.context, R.weak);
    return R;
  }
  async function generate(question, opts) {
    var SF = window.BibleySafety, sc = SF ? SF.check(question) : null;
    if (sc && sc.level === "crisis") return { text: SF.plain(sc.kind), sources: [], refs: [], offTopic: false, engine: "safety", safety: sc.kind, note: "Bibley \u00b7 help options" };
    opts = opts || {}; var prog = opts.onProgress || function () {}, mi = modelInfo(opts.modelId);
    if (mi.v3 && window.BibleyV3) return window.BibleyV3.generate(question, opts);
    if (NO_LOCAL) throw noLocalErr();
    if (!KJV) prog({ percent: 0, stage: "bible", text: "Opening the King James Bible..." });
    var R = await prepareAsk(question, { modelId: mi.id, context: opts.context }), thP = R.theologyP;
    var e = await loadModel(prog, mi.id), raw = "";
    await e.gen(R.messages, function (d) { raw += d; if (opts.onToken) try { opts.onToken(stripThink(raw)); } catch (x) {} });
    var text = dropExampleCopies(repairQuotes(stripThink(raw).trim(), R.picked), R.picked);
    if (!text) throw new Error("empty-local-answer");
    var refs = citedVerses(text, R.weak ? [] : R.picked);
    var th = await settleWithin(thP, 4000), out = { text: text, sources: R.weak ? [] : R.picked.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }), refs: refs, offTopic: false, weak: R.weak, engine: e.backend, modelId: e.modelId, model: mi.id, modelName: mi.name };
    var used = {}; R.teachings.forEach(function (t) { used[t.id] = 1; });
    if (th) out.theology = th.map(function (h) { return used[h.id] ? Object.assign({}, h, { usedInAnswer: true }) : h; });
    if (R.teachings.length) out.teachings = R.teachings;
    return out;
  }

  function escH(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function chipsHtml(refs) {
    refs = (refs || []).filter(function (r) { return r && r.b != null; }); if (!refs.length) return "";
    return '<div class="lai-refs"><span>Referenced Verses</span>' + refs.slice(0, 8).map(function (r) { return '<button type="button" class="lai-chip" data-b="' + r.b + '" data-c="' + r.c + '" data-v="' + r.v + '" title="' + escH(r.text || "") + '">' + escH(r.ref.replace(/^Psalms /, "Psalm ")) + "</button>"; }).join("") + "</div>";
  }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest(".lai-chip"); if (!b) return; e.preventDefault();
    var FX = window.BibleyFX; if (FX && FX.jumpToVerse) FX.jumpToVerse(+b.dataset.b, +b.dataset.c, +b.dataset.v || null);
  });

  function isLite() { var V = window.BibleyV3; return !!(V && V.prefs && V.prefs().lite); }
  function curName() { return modelInfo(getConfig().modelId).name; }
  function liveCloud() { var c = getConfig(); return cloudTier(c) === "bcloud" ? bcName(c.bc) : cloudName(c.cloud); }
  function label() { if (getConfig().mode === "cloud") return isOffline() ? curName() + " \u00b7 offline" : liveCloud(); return curName() + (isLite() ? " \u00b7 Lite" : " \u00b7 Hebrew & Greek"); }
  function pill() {
    var b = document.getElementById("aiEnginePill"); if (!b) return;
    var cfg = getConfig(), local = cfg.mode === "local";
    b.textContent = (local && st.state === "loading" && st.model === cfg.modelId ? curName() + " \u00b7 " + (st.percent || 0) + "%" : label(cfg)) + " \u25be";
    b.classList.toggle("local", local); b.classList.toggle("loading", local && st.state === "loading");
    b.title = cfg.mode === "cloud" ? (isOffline() ? "You're offline: " + curName() + " answers on this device. Tap to switch" : liveCloud() + ". Tap to switch") : st.state === "loading" ? st.text : curName() + " on this device. Tap to switch Bibley Agents, Lite mode and settings";
    b.setAttribute("aria-haspopup", "menu");
    var bd = document.querySelector(".ai-head .model-badge"); if (bd) bd.textContent = cfg.mode === "cloud" ? (isOffline() ? curName() + " \u2014 offline, on this device" : liveCloud() + (cloudTier(cfg) === "bcloud" ? " \u2014 Bibley's server" : " \u2014 Bibley API")) : curName() + " \u2014 on this device";
  }
  function closeMenu() { var m = document.getElementById("laiMenu"); if (m) m.remove(); document.removeEventListener("click", outside, true); }
  function outside(e) { var m = document.getElementById("laiMenu"); if (m && !m.contains(e.target) && e.target.id !== "aiEnginePill") closeMenu(); }
  function choose(v) {
    if (v === "settings") { closeMenu(); if (window.BibleySettings) window.BibleySettings.open("aiengine"); return; }
    if (v === "move") { closeMenu(); if (window.BibleyMove && window.BibleyMove.open) window.BibleyMove.open(); return; }
    var V = window.BibleyV3, t = window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast; closeMenu();
    if (NO_LOCAL && (v === "full" || validId(v))) { if (t) t(NO_LOCAL_MSG, 4000); return; }
    if ((v === "full" || v === "lite") && V) { V.setPrefs({ lite: v === "lite" }); pill(); if (t) t(v === "lite" ? "Lite mode: look-ups only, nothing to download" : "Full model on. It downloads once (about " + sizeTxt(modelInfo()) + "), the first time a question needs it."); }
    if (v === "cloud-groq" || v === "cloud-gemini" || v === "cloud-qwen") { var cn = v.slice(6); setConfig({ mode: "cloud", tier: "api", cloud: cn }); if (t) t(cloudName(cn) + " is on \u00b7 " + backupName(cn) + " backs it up"); return; }
    if (v === "bc-bc3" || v === "bc-bc4" || v === "bc-bcl") {
      var bs = bcStatus(), id = v.slice(3);
      if (bs === "tab") { if (window.BibleyMove && window.BibleyMove.open) window.BibleyMove.open(); else if (window.BibleySettings) window.BibleySettings.open("account"); if (t) t("Move your account to Bibley's new server to use " + bcName(id), 4000); return; }
      if (bs === "signedout") { if (window.BibleySettings) window.BibleySettings.open("account"); if (t) t("Sign in or make a free account to use " + bcName(id), 4000); return; }
      setConfig({ mode: "cloud", tier: "bcloud", bc: id }); if (t) t(bcName(id) + " is on \u00b7 100 replies a day" + (bs === "paused" ? " (resting until the daily reset)" : "")); return;
    }
    if (validId(v)) pickModel(v, t);
  }
  function sizeTxt(mi) { return mi.mb >= 1000 ? (mi.mb / 1000).toFixed(1) + " GB" : mi.mb + " MB"; }
  function pickModel(id, t) {
    if (NO_LOCAL) { if (t) t(NO_LOCAL_MSG, 4000); return; }
    var mi = modelInfo(id), was = getConfig().modelId, V = window.BibleyV3;
    if (V && V.prefs().lite) V.setPrefs({ lite: false });
    setConfig({ mode: "local", modelId: id });
    if (was !== id && (eng || loadP)) { abort(); unload(); }
    if (!mi.big) { if (t) t(mi.name + " is on"); return; }
    isCached(id).then(function (have) {
      if (t) t(have ? "Bibley 4.0 is on. Loading it from this device\u2026" : "Bibley 4.0 is on. Downloading about " + sizeTxt(mi) + " once; progress shows on the button above.", 5000);
      loadModel(null, id).then(function () { if (t && getConfig().modelId === id) t("Bibley 4.0 is ready"); },
        function (e) { if (t) t("Couldn't load Bibley 4.0: " + scrub(e && e.message || e, mi).slice(0, 80) + ". Bibley 3.0 is lighter.", 6000); });
    });
  }
  function openMenu(b) {
    if (document.getElementById("laiMenu")) { closeMenu(); return; }
    var cfg = getConfig(), r = b.getBoundingClientRect(), m = document.createElement("div");
    m.id = "laiMenu"; m.className = "lai-menu"; m.setAttribute("role", "menu");
    var opt = function (v, t, s, on, chip) { return '<button type="button" role="menuitemradio" aria-checked="' + on + '" class="lai-opt' + (on ? " on" : "") + '" data-v="' + v + '"><span class="lai-t">' + escH(t) + (chip ? ' <em class="lai-fam bibley">' + escH(chip) + "</em>" : "") + "<small>" + escH(s) + '</small></span><span class="lai-ck">' + (on ? "\u2713" : "") + "</span></button>"; };
    var lite = isLite(), cur = modelInfo(cfg.modelId);
    var cloud = cfg.mode === "cloud";
    var tier = cloudTier(cfg), bs = bcStatus(), off = isOffline();
    var bcHint = bs === "tab" ? "Move your account to Bibley's new server to use it" : bs === "signedout" ? "Sign in to use it \u00b7 free account" : bs === "paused" ? "Resting until the daily reset" : "";
    var bcOpt = function (id, about) { var on = cloud && tier === "bcloud" && cfg.bc === id; return '<button type="button" role="menuitemradio" aria-checked="' + on + '" class="lai-opt' + (on ? " on" : "") + (bs === "tab" || bs === "signedout" ? " lai-need" : "") + '" data-v="bc-' + id + '"><span class="lai-t">' + escH(bcName(id)) + "<small>" + escH(bcHint || about) + '</small></span><span class="lai-ck">' + (on ? "\u2713" : "") + "</span></button>"; };
    m.innerHTML = '<div class="u-bdt-0 u-mt-0 lai-sec" role="presentation">Offline<small>On this device \u00b7 used automatically when you\u2019re offline' + (off ? " (you are now)" : "") + "</small></div>" +
      MODELS.map(function (x) { return opt(x.id, x.name, x.about, !cloud && x.id === cfg.modelId, x.tag === "Recommended" ? "Recommended" : ""); }).join("") +
      opt(lite ? "full" : "lite", lite ? "Use full model" : "Use Lite mode", lite ? "Adds conversation and open questions \u00b7 " + cur.name + " downloads once (~" + sizeTxt(cur) + ")" : "Look-ups only: verses, words, Hebrew & Greek \u00b7 lightest on your phone", false) +
      '<div class="lai-sec" role="presentation">Bibley Cloud<small>Bibley\u2019s own server \u00b7 100 replies a day' + (bs === "ok" || bs === "paused" ? ' <span class="lai-q" data-q></span>' : "") + "</small></div>" +
      bcOpt("bc4", "Fuller answers with verses") + bcOpt("bc3", "Quick, lighter answers") + bcOpt("bcl", "Bibley\u2019s own small AI \u00b7 fast") +
      (bs === "tab" ? '<button type="button" class="lai-opt lai-hint" data-v="move"><span class="lai-t">Move my account\u2026<small>Takes about a minute \u00b7 then Bibley Cloud is yours</small></span></button>' : "") +
      '<div class="lai-sec" role="presentation">Bibley API<small>Online \u00b7 every AI feature \u00b7 each backs the other up</small></div>' +
      ["groq", "gemini", "qwen"].map(function (k) { return opt("cloud-" + k, API_NAMES[k], API_ABOUT[k], cloud && tier === "api" && cfg.cloud === k, ""); }).join("") +
      '<button type="button" class="lai-opt lai-set" data-v="settings"><span class="lai-t">AI Engine settings\u2026<small>Download, test, backend</small></span></button>';
    document.body.appendChild(m);
    var qEl = m.querySelector("[data-q]"); if (qEl && window.BibleyCloudAI) window.BibleyCloudAI.quota().then(function (q) { if (qEl.isConnected) qEl.textContent = q.unlimited ? "\u00b7 unlimited" : "\u00b7 " + q.remaining + " left today"; }, function () {});
    var W = Math.min(330, innerWidth - 16); m.style.width = W + "px"; m.style.left = Math.max(8, Math.min(r.right - W, innerWidth - W - 8)) + "px"; m.style.top = (r.bottom + 6) + "px";
    m.addEventListener("click", function (e) { var o = e.target.closest(".lai-opt"); if (o) { e.stopPropagation(); choose(o.dataset.v); } });
    setTimeout(function () { document.addEventListener("click", outside, true); }, 0);
  }
  function mountPill() {
    var b = document.getElementById("aiEnginePill"); if (!b || b.dataset.wired) return pill(); b.dataset.wired = "1";
    b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); openMenu(b); });
    if (!document.getElementById("laiCss")) { var s = document.createElement("style"); s.id = "laiCss"; s.textContent =
      ".lai-menu{position:fixed;z-index:90;max-height:min(70vh,560px);overflow-y:auto;overscroll-behavior:contain;background:var(--bg-panel,#0d1326);color:var(--ink,#eee);border:1px solid var(--panel-border,#c9a86744);border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,.45);padding:6px;box-sizing:border-box}" +
      ".lai-opt{display:flex;align-items:center;gap:8px;width:100%;border:0;background:none;color:inherit;text-align:left;padding:9px 10px;border-radius:10px;cursor:pointer;font:500 14px/1.3 system-ui,-apple-system,sans-serif}.lai-opt:hover,.lai-opt.on{background:#c9a8671f}" +
      ".lai-t{flex:1;min-width:0}.lai-t small{display:block;font-weight:400;font-size:12px;opacity:.7;margin-top:2px}.lai-ck{color:var(--gold,#c9a867);font-weight:700}.lai-set{border-top:1px solid #c9a86726;border-radius:0 0 10px 10px;margin-top:4px}" +
      ".lai-need .lai-t{opacity:.62}.lai-hint .lai-t{color:var(--gold,#c9a867)}.lai-q{opacity:.9}" +
      ".lai-sec{padding:10px 10px 4px;margin-top:4px;border-top:1px solid #c9a86726;font:700 11.5px/1.3 system-ui,-apple-system,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:var(--gold,#c9a867)}.lai-sec small{display:block;text-transform:none;letter-spacing:0;font-weight:400;font-size:11.5px;color:var(--ink,#eee);opacity:.6;margin-top:2px}" +
      ".lai-fam{font-style:normal;font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:6px;margin-left:4px;vertical-align:1px}.lai-fam.qwen{background:#7fa3b833;color:#9cc3da}.lai-fam.gemma{background:#9c90b833;color:#c0b5e6}" +
      ".lai-fam.bibley,.ai-fam.bibley{background:#c9a86733;color:#e3c98d}html.theme-light .ai-fam.bibley,html.theme-sepia .ai-fam.bibley,html.theme-light .lai-fam.bibley,html.theme-sepia .lai-fam.bibley{color:#7a5a12}" +
      ".lai-fam.liquid,.ai-fam.liquid{background:#5fb39a33;color:#8fd6bf}.lai-fam.granite,.ai-fam.granite{background:#7f8fa833;color:#aebad0}.lai-fam.ernie,.ai-fam.ernie{background:#c98a6733;color:#e7b08f}.lai-fam.smollm,.ai-fam.smollm{background:#c9b86733;color:#e3d28d}" +
      "html.theme-light .ai-fam.liquid,html.theme-sepia .ai-fam.liquid{color:#2c6e5a}html.theme-light .ai-fam.granite,html.theme-sepia .ai-fam.granite{color:#44526a}html.theme-light .ai-fam.ernie,html.theme-sepia .ai-fam.ernie{color:#8a4a26}html.theme-light .ai-fam.smollm,html.theme-sepia .ai-fam.smollm{color:#6e5d14}" +
      ".lai-refs{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:10px}.lai-refs span{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;opacity:.7;margin-right:2px}" +
      ".lai-chip{border:1px solid var(--gold,#c9a867);background:#c9a86714;color:var(--gold,#c9a867);border-radius:999px;padding:5px 11px;font:600 12.5px/1 system-ui,-apple-system,sans-serif;cursor:pointer}.lai-chip:hover{background:#c9a86733}" +
      ".lai-theo{margin-top:10px}.lai-theo>span{display:block;font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;opacity:.7;margin-bottom:6px}" +
      ".lai-theo-card{display:block;border:1px solid var(--panel-border,#c9a86744);border-radius:10px;padding:8px 10px;margin:6px 0;color:inherit;text-decoration:none;font:400 13px/1.45 system-ui,-apple-system,sans-serif}.lai-theo-card:hover{background:#c9a86714}" +
      ".lai-theo-card b{color:var(--gold,#c9a867)}.lai-theo-card u{text-decoration:none;opacity:.85}.lai-theo-card i{display:block;font-style:normal;font-size:11.5px;opacity:.65;margin-top:2px}.lai-theo-card em{display:block;font-style:italic;font-size:12px;opacity:.8;margin-top:4px}" +
      ".lai-theo-card summary{cursor:pointer;list-style:none}.lai-theo-card summary::-webkit-details-marker{display:none}" +
      ".lai-theo-card .lai-theo-more{display:inline-block;margin-top:3px;font-size:11px;color:var(--gold,#c9a867);opacity:.9}" +
      ".lai-theo-card[open] .lai-theo-more{display:none}" +
      ".lai-theo-full{margin-top:8px;padding-top:8px;border-top:1px solid var(--panel-border,#c9a86744);font-size:13px;line-height:1.6;white-space:pre-wrap}" +
      ".lai-theo-src{display:inline-block;margin-top:8px;font-size:12px;color:var(--gold,#c9a867)}";
      document.head.appendChild(s); }
    pill();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountPill); else mountPill();
  window.addEventListener("storage", function (e) { if (e.key === KEY) emit(); });
  window.addEventListener("online", function () { pill(); }); window.addEventListener("offline", function () { pill(); });

  var api = { version: "9.1", models: { webgpu: [MODEL_F16, MODEL_F32], webgpu4: [MODEL4_F16, MODEL4_F32], gguf4: GGUF4_URL, cpu: CPU_REPO, webllmUrl: WEBLLM_URL, transformersUrl: TJS_URL, gguf: GGUF_URL, wllamaUrl: WLLAMA_URL, wllamaWasm: WLLAMA_WASM }, llama: null, llamaOpts: llamaOpts,
    pickModel: pickModel, currentName: curName,
    MODELS: MODELS.map(function (m) { return { id: m.id, name: m.name, mb: m.mb, group: "Bibley Agents", about: m.about, params: m.params, tag: m.tag, size: m.size, desc: m.desc, webgpu: m.webgpu ? [m.webgpu.f16, m.webgpu.f32].filter(Boolean) : [], cpu: m.cpu || null, gguf: m.gguf || null, rev: m.rev || null, dtype: m.dtype, v3: !!m.v3, backends: [m.webgpu ? "webgpu" : "", m.cpu || m.gguf ? "cpu" : ""].filter(Boolean) }; }),
    availability: availability, prepareAsk: prepareAsk, wantsTeaching: wantsTeaching, teachExcerpt: teachExcerpt,
    modelInfo: function (id) { var m = modelInfo(id); return api.MODELS.filter(function (x) { return x.id === m.id; })[0]; }, label: label,
    getConfig: getConfig, setConfig: setConfig, cloudName: cloudName, backupName: backupName, cloudTier: cloudTier, bcName: bcName, bcStatus: bcStatus, isOffline: isOffline, API_NAMES: API_NAMES, API_ABOUT: API_ABOUT, isLocal: function () { return getConfig().mode === "local"; }, detectCapabilities: detectCapabilities,
    loadModel: loadModel, busy: function () { return !!loadP || pending.length > 0; }, generate: generate, abort: abort, stoppedAt: function () { return stoppedAt; }, isLite: isLite, RETIRED: RETIRED_MODELS.map(function (m) { return m.id; }), ask: generate, retrieve: retrieve, clearCache: clearCache, isCached: isCached, status: status, unload: unload,
    on: function (f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; },
    ensureKJV: ensureKJV, kjvReady: function () { return !!KJV; }, passage: passage,
    verseAt: function (b, c, v) { return verse(b, c, v); }, chapters: function (b) { return KJV && KJV.b[b] ? KJV.b[b].length : 0; },
    chapterLen: function (b, c) { var ch = KJV && KJV.b[b] && KJV.b[b][c - 1]; return ch ? ch.length : 0; }, allVerses: function () { return V; }, findByReference: findByReference, searchKJV: searchKJV, search: searchKJV, isOffTopic: isOffTopic, offTopicReply: offTopicReply,
    buildMessages: buildMessages, buildPrompt: buildMessages, historyTurns: historyTurns, STOPWORDS: STOP, tokens: function (q) { return toks(q); }, repairQuotes: repairQuotes, dropExampleCopies: dropExampleCopies, citedVerses: citedVerses, chipsHtml: chipsHtml, stripThink: stripThink, SYSTEM: SYSTEM, INSTRUCTIONS: INSTRUCTIONS, TOPICS: Object.keys(TOPICS), lastRepair: null,
    theologyTry: theologyTry, theologyHtml: theologyHtml,
    refreshPill: function () { try { pill(); } catch (e) {} },
    localAllowed: function () { return !NO_LOCAL; }, noLocalReason: function () { return NO_LOCAL; },
    openSwitcher: function () { var b = document.getElementById("aiEnginePill"); if (b) openMenu(b); } };
  window.BibleyLocalAI = api;
})();

(function () {
  "use strict";
  var orig = window.BibleyAI || {}, LA = window.BibleyLocalAI;
  function cid() { return LA.getConfig().modelId; } function cnm() { return LA.currentName(); }
  var tidy = orig.tidy || function (t) { return String(t || "").trim(); };
  var CAP = 480;
  function e3(msg, code) { return Object.assign(new Error(msg), { code: code, kind: code, bibley3: true }); }
  var LITE_MSG = "Bibley is in Lite mode (look-ups only), so it can't write this. Tap \u201cUse full model\u201d in the AI panel or in Settings > AI Engine to turn on its language model.";
  var q = Promise.resolve();
  function llm(msgs, max, onText, opts) {
    opts = opts || {};
    var run = q.then(async function () {
      var V = window.BibleyV3;
      if (LA.localAllowed && !LA.localAllowed()) throw e3("On-device AI is off on phones and tablets, and Bibley's cloud AI couldn't answer just now. Try again in a moment.", "device");
      if (!V || V.prefs().lite) throw e3(LITE_MSG, "lite");
      if (opts.ifLoaded && LA.status().state !== "ready") throw e3(cnm() + "'s language model isn't loaded right now.", "not-loaded");
      var av = await LA.availability(cid()).catch(function () { return { ok: false, note: "" }; });
      if (!av.ok) throw e3(cnm() + "'s language model can't run on this device" + (av.note ? " (" + av.note + ")" : "") + ". Its look-ups still work in the Study Assistant.", "device");
      var e = await LA.loadModel(opts.onProgress || null, cid()), raw = "";
      var gr = await e.gen(msgs, function (d) { raw += d; if (onText) { try { onText(tidy(LA.stripThink(raw))); } catch (x) {} } }, { max: Math.min(CAP, max || 320) });
      if (gr && gr.aborted && opts.background) throw e3("Stopped so a question could be answered first.", "aborted");
      var t = LA.stripThink(raw).trim();
      if (!t) throw e3(cnm() + " didn't write anything. Try again.", "empty");
      api.last = { provider: cnm(), model: e.modelId, at: new Date().toISOString(), local: true };
      return t;
    });
    q = run.catch(function () {});
    return run;
  }
  function cloudOn() { return LA.getConfig().mode === "cloud" && typeof orig.stream === "function" && navigator.onLine !== false; }
  async function viaCloud(name, args, local) {
    try { var r = await orig[name].apply(orig, args); api.last = orig.last || { provider: "Cloud AI", at: new Date().toISOString() }; return r; }
    catch (e) { if (e && (e.name === "AbortError" || e.message === "aborted")) throw e; try { console.warn("[Bibley AI] Cloud AI failed, using " + cnm(), e); } catch (x) {} return local(); }
  }
  async function generate(system, user, maxTokens, opts) {
    if (cloudOn()) return viaCloud("generate", arguments, function () {
      if (opts && opts.noLocal) { var e = e3("cloud-unreachable", "cloud-down"); e.cloudDown = true; throw e; }
      return generateLocal(system, user, maxTokens, opts);
    });
    if (opts && opts.noLocal) { var e2 = e3("cloud-off", "cloud-down"); e2.cloudDown = true; throw e2; }
    return generateLocal(system, user, maxTokens, opts);
  }
  async function raw(system, user, opts) { if (cloudOn() && orig.raw) return viaCloud("raw", arguments, function () { return rawLocal(system, user, opts); }); return rawLocal(system, user, opts); }
  async function stream(system, user, opts) { if (cloudOn()) return viaCloud("stream", arguments, function () { return streamLocal(system, user, opts); }); return streamLocal(system, user, opts); }
  async function generateLocal(system, user, maxTokens, opts) { return tidy(await llm([{ role: "system", content: system }, { role: "user", content: user }], maxTokens || 400, null, opts)); }
  async function rawLocal(system, user, opts) { opts = opts || {}; return llm([{ role: "system", content: system }, { role: "user", content: user }], opts.maxTokens || opts.max || 400, opts.onText, opts); }
  async function streamLocal(system, user, opts) {
    opts = opts || {};
    if (opts.mode === "ask") {
      var qs = Array.isArray(user) ? ((user.filter(function (m) { return m.role === "user"; }).pop() || {}).content || "") : String(user || "");
      var ctx = Object.assign({}, opts.context || {}); if (!ctx.history && Array.isArray(user)) ctx.history = user.slice(0, -1);
      var r = await LA.generate(qs, { context: ctx, onToken: function (t) { if (opts.onText) { try { opts.onText(tidy(t)); } catch (e) {} } } });
      api.last = { provider: cnm(), model: r.modelId || r.engine, at: new Date().toISOString(), local: true };
      return tidy(r.text);
    }
    var msgs = Array.isArray(user) ? [{ role: "system", content: system }].concat(user) : [{ role: "system", content: system }, { role: "user", content: user }];
    var t = tidy(await llm(msgs, opts.maxTokens || 400, opts.onText, opts));
    if (opts.onText) { try { opts.onText(t); } catch (e) {} }
    return t;
  }
  var api = { generate: generate, stream: stream, raw: raw, tidy: tidy, check: orig.check, stripScripts: orig.stripScripts, labelsOf: orig.labelsOf,
    providers: ["Bibley API", "Bibley 3.0"], engine: function () { return cloudOn() ? "cloud" : "local"; }, last: null, version: 5, bibley3: true };
  window.BibleyAI = api;
})();

(function () {
  "use strict";
  var P = null;
  function base() { return location.hostname === "appassets.androidplatform.net" ? "https://olivercraftboycompany-design.github.io/Bibley-/" : ""; }
  function load() {
    if (P) return P;
    P = (async function () {
      var b = base();
      var cf = await fetch(b + "theology/corpus.json");
      if (!cf.ok) throw new Error("theology-corpus-" + cf.status);
      var docs = await cf.json();
      var kf = await fetch(b + "theology/bibley-source-v1.contract.json");
      if (!kf.ok) throw new Error("theology-contract-" + kf.status);
      var contract = await kf.json();
      var mod = await import(new URL(b + "theology/theology-bridge.mjs", document.baseURI).href);
      return new mod.TheologyBridge({ documents: docs, contract: contract });
    })();
    P.catch(function () { P = null; });
    return P;
  }
  var TW = null, twSeq = 0, twJobs = {};
  function wsearch(q, opts) {
    return new Promise(function (ok, no) {
      if (!TW) {
        try { if (typeof Worker !== "function") throw 0; TW = new Worker("bibley-theology-worker.js", { type: "module" }); }
        catch (e) { no(Object.assign(new Error("no worker"), { noWorker: true })); return; }
        TW.onmessage = function (ev) { var m = ev.data || {}, j = twJobs[m.id]; if (!j) return; delete twJobs[m.id]; if (m.error) j.no(new Error(m.error)); else j.ok(m.hits || []); };
        TW.onerror = function () { for (var k in twJobs) { twJobs[k].no(Object.assign(new Error("worker failed"), { noWorker: true })); delete twJobs[k]; } try { TW.terminate(); } catch (x) {} TW = null; };
      }
      var id = ++twSeq; twJobs[id] = { ok: ok, no: no };
      TW.postMessage({ id: id, q: String(q || ""), k: opts.k || 3, source: opts.source || null, base: base() });
    });
  }
  var api = {
    load: load,
    search: async function (q, opts) {
      try { return await wsearch(q, opts || {}); } catch (e) { if (!e || !e.noWorker) throw e; }
      var b = await load();
      return b.search.search(q, { k: (opts && opts.k) || 3, source: (opts && opts.source) || null });
    },
    prepare: async function (q, opts) {
      var b = await load();
      return b.prepare(q, opts || {});
    },
    inspectAnswer: async function (raw, prepared) {
      var b = await load();
      return b.inspectAnswer(raw, prepared);
    },
    scope: "Augustine Confessions (Pusey); Calvin Institutes (Allen), volume 1 of 2"
  };
  window.BibleyTheology = api;
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(function () {
  "use strict";
  var ID = "bibley-3.0", NAME = "Bibley 3.0", PREF = "bibley_v3_v1", DATA_CACHE = "b3-data-v1";
  var GH = "https://olivercraftboycompany-design.github.io/Bibley-/";
  var base = function () { return location.hostname === "appassets.androidplatform.net" ? GH : ""; };
  var IDX = {
    heb: [[0, 5, "hebrew-ot-strongs-1.json"], [6, 14, "hebrew-ot-strongs-2.json"], [15, 24, "hebrew-ot-strongs-3.json"], [25, 38, "hebrew-ot-strongs-4.json"]],
    grk: [[39, 50, "greek-nt-strongs-1.json"], [51, 65, "greek-nt-strongs-2.json"]],
    web: [["a", "webster-dictionary-1.json"], ["deceit", "webster-dictionary-2.json"], ["influence", "webster-dictionary-3.json"], ["prussian", "webster-dictionary-4.json"], ["tuck", "webster-dictionary-5.json"]]
  };
  var ALL_FILES = ["question-router.json", "bible-people.json", "strongs-transliterations.json", "hebrew-word-forms.json", "greek-word-forms.json"].concat(IDX.heb.map(function (x) { return x[2]; }), IDX.grk.map(function (x) { return x[2]; }), IDX.web.map(function (x) { return x[1]; }),
    ["study-data-index.json", "strongs-lexicon-hebrew-1.json", "strongs-lexicon-hebrew-2.json", "strongs-lexicon-greek-1.json", "strongs-concordance-hebrew-1.json", "strongs-concordance-greek-1.json", "kjv-strongs-1.json", "kjv-strongs-2.json", "kjv-strongs-3.json", "kjv-strongs-4.json", "kjv-strongs-5.json", "kjv-strongs-6.json", "kjv-strongs-7.json", "kjv-strongs-8.json", "kjv-strongs-9.json", "kjv-strongs-10.json", "kjv-strongs-11.json"]);
  var SIZE_MB = 32;
  function L() { return window.BibleyLocalAI; }
  function prefs() { var p = {}, la = L(); try { p = JSON.parse(localStorage.getItem(PREF)) || {}; } catch (e) {} return { lite: p.lite === true || (p.lite == null && autoLite()) || !!(la && la.localAllowed && !la.localAllowed()) }; }
  function setPrefs(p) { var c = Object.assign(prefs(), p || {}); try { localStorage.setItem(PREF, JSON.stringify(c)); } catch (e) {} return c; }
  function autoLite() { return typeof WebAssembly !== "object" || !navigator.gpu || (navigator.deviceMemory != null && navigator.deviceMemory <= 4); }

  var files = {};
  function getJSON(f) {
    if (files[f]) return files[f];
    files[f] = (async function () {
      var url = base() + f, c = null;
      try { if (window.caches) { c = await caches.open(DATA_CACHE); var hit = await c.match(url); if (hit) return await hit.json(); } } catch (e) { c = null; }
      var r = await fetch(url);
      if (!r.ok) throw new Error(f + " " + r.status);
      if (c) { try { await c.put(url, r.clone()); } catch (e) {} }
      return await r.json();
    })();
    files[f].catch(function () { delete files[f]; });
    return files[f];
  }
  async function cachedCount() {
    try { if (!window.caches) return 0; var c = await caches.open(DATA_CACHE), ks = await c.keys(), have = {}; ks.forEach(function (k) { have[k.url.split("/").pop()] = 1; }); return ALL_FILES.filter(function (f) { return have[f]; }).length; } catch (e) { return 0; }
  }
  async function downloadAll(onProg) {
    var c = null, failed = [], done = 0;
    try { if (window.caches) c = await caches.open(DATA_CACHE); } catch (e) { c = null; }
    if (!c) throw new Error("this browser can't keep files for offline use");
    for (var i = 0; i < ALL_FILES.length; i++) {
      var f = ALL_FILES[i], url = base() + f;
      try {
        if (!(await c.match(url))) {
          var r = await fetch(url); if (!r.ok) throw new Error("error " + r.status);
          await c.put(url, r);
          if (!(await c.match(url))) throw new Error("not kept");
        }
      } catch (e) { failed.push(f + " (" + String(e && (e.name === "QuotaExceededError" ? "storage full" : e.message) || e) + ")"); }
      done++; if (onProg) try { onProg(Math.round(done / ALL_FILES.length * 100)); } catch (e) {}
    }
    var n = await cachedCount();
    if (failed.length || n < ALL_FILES.length) { var err = new Error(n + " of " + ALL_FILES.length + " files saved" + (failed.length ? "; couldn't save " + failed[0] + (failed.length > 1 ? " and " + (failed.length - 1) + " more" : "") : "")); err.saved = n; err.total = ALL_FILES.length; err.failed = failed; throw err; }
    return n;
  }
  async function clearData() { files = {}; try { if (window.caches) await caches.delete(DATA_CACHE); } catch (e) {} }
  async function sx() { return getJSON("study-data-index.json"); }
  var LEX_SCRIPT = { H: /[\u0590-\u05FF]/, G: /[\u0370-\u03FF\u1F00-\u1FFF]/ }, LEX_MAX = { H: 8674, G: 5624 };
  function parseStrongs(id) { var m = /^\s*([HhGg])\s?0*(\d{1,4})[a-z]?\s*$/.exec(String(id || "")); if (!m) return null; var p = m[1].toUpperCase(), n = +m[2]; return n > 0 && n <= LEX_MAX[p] ? { p: p, n: n, id: p + n } : null; }
  async function lex(p, n) {
    p = String(p || "").toUpperCase(); n = +n; if (!LEX_SCRIPT[p] || !(n > 0) || n > LEX_MAX[p]) return null;
    var m = await sx(), list = (m.wl || {})[p.toLowerCase()] || [], f = null; list.forEach(function (x) { if (n >= x[0]) f = x[1]; });
    if (!f) return null; var d = await getJSON(f), e = d && d.e && d.e[String(n)] || null;
    return e && LEX_SCRIPT[p].test(String(e[0] || "")) ? e : null;
  }
  async function lexId(id) { var s = parseStrongs(id); return s ? lex(s.p, s.n) : null; }
  async function conc(p, n) {
    var m = await sx(), list = (m.wc || {})[p.toLowerCase()] || [], f = null; list.forEach(function (x) { if (n >= x[0]) f = x[1]; });
    if (!f) return null; var d = await getJSON(f); return d.e[String(n)] || null;
  }
  async function kjvTagged(b) { var m = await sx(), e = (m.wd || []).find(function (x) { return b >= x[0] && b <= x[1]; }); if (!e) return null; var d = await getJSON(e[2]); return d[String(b)] || null; }
  async function origBook(b) { var list = b < 39 ? IDX.heb : IDX.grk, e = list.find(function (x) { return b >= x[0] && b <= x[1]; }); if (!e) return null; var d = await getJSON(e[2]); return d[String(b)] || null; }
  async function webster(w) {
    w = String(w || "").toLowerCase(); var f = IDX.web[0][1]; IDX.web.forEach(function (x) { if (w >= x[0]) f = x[1]; });
    var d = await getJSON(f); return d[w] || null;
  }

  function hcons(s) { return String(s || "").normalize("NFD").replace(/[^\u05D0-\u05EA]/g, "").replace(/[\u05DA\u05DD\u05DF\u05E3\u05E5]/g, function (c) { return { "\u05DA": "\u05DB", "\u05DD": "\u05DE", "\u05DF": "\u05E0", "\u05E3": "\u05E4", "\u05E5": "\u05E6" }[c]; }); }
  function gnorm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u0342-\u0345]/g, "").replace(/\u03c2/g, "\u03c3").replace(/[^\u03b1-\u03c9]/g, ""); }
  function tnorm(s) {
    s = String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u02bc\u02bd'`\u2019\u2018\u02be\u02bf\-\s.]/g, "").replace(/[^a-z]/g, "");
    [["ch", "h"], ["kh", "h"], ["sh", "s"], ["tz", "s"], ["ts", "s"], ["ph", "f"], ["th", "t"], ["c", "s"], ["q", "k"], ["ow", "o"], ["uw", "u"], ["iy", "i"], ["ee", "i"], ["oo", "u"], ["w", "v"], ["j", "y"]].forEach(function (p) { s = s.split(p[0]).join(p[1]); });
    return s.replace(/(.)\1+/g, "$1");
  }
  var HEB_RE = /[\u05D0-\u05EA]/, GRK_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;
  var RLI = "\u2067", PDI = "\u2069";
  function heb(s) { return RLI + s + PDI; }
  function stripPunct(w) { return String(w || "").replace(/[,.;:\u00b7\u0387\u037e!?\u2019\u02bc()\[\]"]+$/g, "").replace(/^[("\[]+/, ""); }

  var RT = null;
  async function router() {
    if (RT) return RT;
    var j = await getJSON("question-router.json"), bin = atob(j.w), w = new Int8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { var c = bin.charCodeAt(i); w[i] = c > 127 ? c - 256 : c; }
    var books = {}; j.books.forEach(function (b) { books[b] = 1; });
    RT = { labels: j.labels, nb: j.nb, scale: j.scale, bias: j.bias, w: w, books: books };
    return RT;
  }
  function fnv(s) { var h = 0x811c9dc5, b = new TextEncoder().encode(s); for (var i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  function rtoks(s, books) {
    s = String(s || "").toLowerCase().replace(/\b[hg]\s?\d{1,4}\b/g, " zstrongs ").replace(/[\u0590-\u05ff]+/g, " zheb ").replace(/[\u0370-\u03ff\u1f00-\u1fff]+/g, " zgrk ");
    var t = s.match(/[a-z']+|\d+/g) || [], out = [];
    t.forEach(function (w, i) { if (/^\d+$/.test(w)) { out.push("<n>"); return; } w = w.replace(/'/g, ""); if (books[w] && i + 1 < t.length && /^\d+$/.test(t[i + 1])) { out.push("<book>"); return; } out.push(w); });
    return out;
  }
  function classify(q) {
    var t = rtoks(q, RT.books), f = ["b:" + (t[0] || ""), "len:" + Math.min(t.length, 8)];
    t.forEach(function (w) { f.push("u:" + w); }); for (var i = 0; i + 1 < t.length; i++) f.push("bi:" + t[i] + "_" + t[i + 1]);
    var seen = {}, K = RT.labels.length, s = RT.bias.slice();
    f.forEach(function (x) { var h = fnv(x) % RT.nb; if (seen[h]) return; seen[h] = 1; for (var k = 0; k < K; k++) s[k] += RT.w[h * K + k] * RT.scale; });
    var mx = Math.max.apply(null, s), e = s.map(function (x) { return Math.exp(x - mx); }), z = e.reduce(function (a, b) { return a + b; }, 0), best = 0;
    for (var k2 = 1; k2 < K; k2++) if (s[k2] > s[best]) best = k2;
    return { label: RT.labels[best], p: e[best] / z };
  }
  var STRONGS_RE = /\b(?:strong'?s\s*(?:number\s*|no\.?\s*|#\s*)?)?([HhGg])\s?0*(\d{1,4})[a-z]?\b/g;
  var BARE_STRONGS_RE = /\bstrong'?s\s*(?:number\s*|no\.?\s*|#\s*)?0*(\d{1,4})\b/i;
  var LANG_RE = /\b(hebrew|greek|aramaic|original(?:\s+language)?|interlinear|strong'?s|lexicon|underlying|originally)\b/i;
  var THIS_RE = /\b(this|that|the)\s+(verse|passage)\b|\bhere\b|\bin it\b/i;
  var GREET = [
    [/^(hi|hello|hey|hiya|yo|sup|howdy|greetings|good (morning|afternoon|evening)|morning|evening|hey bibley|hi bibley|hello bibley|shalom)\b[\s!,.]*(how are (you|u)( doing| today)?|how's it going|what's up)?[\s!?.]*$/i, "greet"],
    [/^(how are (you|u)( doing| today)?|how's it going|how is it going|what's up|whats up|how do you do)[\s!?.]*$/i, "howareyou"],
    [/^(thanks|thank you|thank u|thx|ty|cheers|much appreciated)( so much| a lot| very much| bibley)?[\s!.]*$/i, "thanks"],
    [/^(bye|goodbye|good bye|see (you|ya)( later)?|good ?night|later|farewell)[\s!.]*$/i, "bye"],
    [/^(who are you|what are you|what is your name|what's your name|are you an? (ai|robot|bot|person|human)|what can you do|what do you do|how do you work|what version are you|are you bibley)[\s?!.]*$/i, "who"],
    [/^(ok|okay|k|cool|nice|awesome|great|got it|alright|sure|yes|yeah|yep|no|nope|lol|haha|wow|amen)[\s!.]*$/i, "ack"],
    [/^(?:(?:i(?:'m| am| feel| had| have had)|feeling|today (?:was|is)|it(?:'s| was| has been| is)|kind of|so|really|very|just|a|an|been|such|pretty|super|\s)+)\s*(long day|tired|exhausted|worn out|stressed|stressed out|sad|down|anxious|worried|lonely|happy|great day|good day|bad day|hard day|rough day|upset|angry|scared|afraid|bored|sick)\b[\w\s,.!']{0,40}$/i, "feel"],
    [/^(?:my name is|i am|i'm|call me)\s+([A-Z][a-z]{1,20})[\s!.]*$/i, "name"]
  ];
  function greetKind(q) { var s = String(q || "").trim(); for (var i = 0; i < GREET.length; i++) { var m = GREET[i][0].exec(s); if (m) return { kind: GREET[i][1], m: m }; } return null; }
  function langOf(q) { return /\bgreek\b/i.test(q) ? "G" : (/\b(hebrew|aramaic)\b/i.test(q) ? "H" : ""); }
  function hasVerseNum(q) { return /\d+\s*:\s*\d+/.test(q); }
  var FILLER = /\b(read|show|open|quote|recite|look up|go to|give|me|please|kjv|the|text|of|what|does|do|is|say|says|can|you|verse|chapter|whats|what's|it|to|for|in|tell|about)\b/gi;

  async function route(q, ctx) {
    q = String(q || "").trim(); await router();
    var S = [], m; STRONGS_RE.lastIndex = 0;
    while ((m = STRONGS_RE.exec(q))) { var sid = parseStrongs(m[1] + m[2]); if (sid && S.indexOf(sid.id) < 0) S.push(sid.id); }
    if (S.length) return { intent: "define", why: "strongs", conf: 1, strongs: S.slice(0, 4) };
    var bare = BARE_STRONGS_RE.exec(q);
    if (bare) { var bl = langOf(q), bs = (bl ? [bl] : ["H", "G"]).map(function (x) { return parseStrongs(x + bare[1]); }).filter(Boolean).map(function (x) { return x.id; }); if (bs.length) return { intent: "define", why: "strongs", conf: 0.9, strongs: bs, ambiguous: !bl && bs.length > 1 }; }
    var refs = (L().findByReference(q) || []), hasHeb = HEB_RE.test(q), hasGrk = GRK_RE.test(q);
    if (hasHeb || hasGrk) {
      if (refs.length) return { intent: "original", why: "script+ref", conf: 1, ref: refs[0], lang: hasHeb ? "H" : "G" };
      return { intent: "define", why: "script", conf: 1, script: q, lang: hasHeb ? "H" : "G" };
    }
    var g = greetKind(q); if (g) return { intent: "chat", why: g.kind === "feel" ? "feeling" : "greeting", conf: 1, chat: g.kind, name: g.kind === "name" ? g.m[1] : "", m: g.m };
    var target = targetWord(q);
    if (refs.length && LANG_RE.test(q)) return { intent: "original", why: "ref+lang", conf: 1, ref: refs[0], lang: langOf(q) || (refs[0].b < 39 ? "H" : "G"), target: target, verseGiven: hasVerseNum(q) };
    if (refs.length && target) return { intent: "original", why: "word-in-verse", conf: 1, ref: refs[0], lang: langOf(q) || (refs[0].b < 39 ? "H" : "G"), target: target, verseGiven: hasVerseNum(q) };
    if (refs.length && !q.replace(/\b([123]|i{1,3}|first|second|third)?\s*[a-z]+\.?\s*\d{1,3}(\s*:\s*\d{1,3}(\s*[-\u2013\u2014]\s*\d{1,3})?)?/gi, " ").replace(FILLER, " ").replace(/[^a-z]+/gi, "").length)
      return { intent: "ref", why: "reference", conf: 1, refs: refs, chapterOnly: !hasVerseNum(q) };
    if (LANG_RE.test(q) && THIS_RE.test(q) && ctx && ctx.ref) { var cr = L().findByReference(ctx.ref); if (cr.length) return { intent: "original", why: "lang+on-screen verse", conf: 0.95, ref: cr[0], lang: langOf(q) || (cr[0].b < 39 ? "H" : "G"), target: target, verseGiven: true }; }
    var c = classify(q), r = { intent: c.label, why: "classifier", conf: Math.round(c.p * 100) / 100 };
    if (r.intent === "ref") { if (refs.length) { r.refs = refs; r.chapterOnly = !hasVerseNum(q); } else r.intent = "search"; }
    if (r.intent === "original") {
      if (refs.length) { r.ref = refs[0]; r.lang = langOf(q) || (refs[0].b < 39 ? "H" : "G"); r.target = target; r.verseGiven = hasVerseNum(q); }
      else if (ctx && ctx.ref && THIS_RE.test(q)) { var cr2 = L().findByReference(ctx.ref); if (cr2.length) { r.ref = cr2[0]; r.lang = langOf(q) || (cr2[0].b < 39 ? "H" : "G"); r.target = target; r.verseGiven = true; } }
      if (!r.ref) { if (target) { r.intent = "define"; r.term = target; r.lang = langOf(q); } else r.needRef = true; }
    }
    if (r.intent === "define") { r.term = r.term || target || defineTerm(q); r.lang = r.lang || langOf(q); if (!r.term) r.intent = "ask"; }
    if (r.intent === "define" && /^(it|that|this)$/i.test(r.term || "") && /\bmeans?\s+to\s+\w/i.test(q)) { r.intent = "ask"; delete r.term; }
    if (r.intent === "search" && refs.length && !LANG_RE.test(q)) { r.refs = refs; }
    if (r.intent === "ask" || r.intent === "chat") { r.cls = c.label; r.kind = isBibleQ(q, ctx, refs) ? "bible" : "general"; }
    return r;
  }
  var FIND_RE = /\b(find|show|give|get|list)\s+(me\s+)?(a\s+|the\s+|some\s+|any\s+)?(bible\s+)?(verses?|scriptures?|passages?)\b|\b(verses?|scriptures?|passages?)\s+(about|on|for|that\s+(says?|talks?)|where|when|to\s+help)\b|\bwhere\s+(in\s+the\s+bible|does\s+(it|the\s+bible)\s+say)\b|\bwhat\s+verse\s+(says|is\s+about|talks)\b|\bwhich\s+verse\b/i;
  var DEF_RE = /\b(mean|means|meaning|define|definition|stand for)\b/i;
  var BIBLE_WORDS = ("bible biblical scripture scriptures verse verses chapter testament gospel gospels god god's lord jesus jesus' christ christ's messiah holy spirit ghost " +
    "prophet prophets prophecy apostle apostles disciple disciples parable parables psalm psalms proverb sin sins sinner grace salvation saved faith gospel heaven hell " +
    "angel angels satan devil demon demons pharisee pharisees sadducees sabbath covenant israel israelites hebrews jew jews jewish gentile gentiles temple tabernacle " +
    "ark church baptism baptized resurrection crucifixion cross crucified resurrected repent repentance righteous righteousness redemption atonement trinity " +
    "pray prayer prayers worship tithe commandment commandments law creation eden flood exodus passover pentecost revelation apocalypse rapture antichrist " +
    "adam eve cain abel noah abraham abram sarah isaac rebekah jacob esau joseph moses aaron miriam joshua caleb gideon samson ruth naomi boaz samuel saul david " +
    "goliath jonathan solomon elijah elisha isaiah jeremiah ezekiel daniel jonah job esther mordecai nehemiah ezra hosea micah malachi mary martha lazarus " +
    "peter simon andrew james john matthew thomas judas paul saul barnabas timothy titus silas stephen philip nicodemus zacchaeus pilate herod caiaphas " +
    "jerusalem bethlehem nazareth galilee egypt babylon canaan jordan sinai zion judah judea samaria pharaoh goliath nebuchadnezzar lot jezebel ahab hezekiah " +
    "beatitudes sermon mount lord's eucharist communion apostles' kjv nativity christmas easter crucify blessed amen hallelujah").split(" ");
  var BW = {}; BIBLE_WORDS.forEach(function (w) { if (w) BW[w] = 1; });
  function isBibleQ(q, ctx, refs) {
    if (refs && refs.length) return true;
    if (ctx && ctx.ref && /\b(this|that|these|the)\s+(verse|passage|chapter)\b|\bhere\b|\bit\s+mean/i.test(q)) return true;
    var t = String(q || "").toLowerCase().match(/[a-z']+/g) || [];
    for (var i = 0; i < t.length; i++) { var w = t[i].replace(/'s$/, ""); if (BW[w] || BW[t[i]] || (RT && RT.books[w])) return true; }
    return false;
  }
  function targetWord(q) {
    var s = String(q || "").toLowerCase().replace(/[?!.]+$/, "");
    var m = /\b(?:greek|hebrew|aramaic|original)\s+(?:word|term)?\s*(?:for|behind|of|used for)\s+["\u201c']?([a-z' -]+?)["\u201d']?\s+(?:in|at|from)\s+(?:[123]\s*)?[a-z]+\.?\s*\d/.exec(s) ||
      /\bwhat\s+(?:greek|hebrew)\s+word\s+is\s+(?:used\s+)?(?:for|behind)\s+["\u201c']?([a-z' -]+?)["\u201d']?(?:\s+(?:in|at)\b|$)/.exec(s) ||
      /\bwhat\s+does\s+["\u201c']?([a-z' -]+?)["\u201d']?\s+mean\s+in\s+(?:the\s+)?(?:greek|hebrew|original)?\s*(?:of\s+|in\s+)?(?:[123]\s*)?[a-z]+\.?\s*\d/.exec(s) ||
      /\b(?:greek|hebrew)\s+(?:word\s+)?(?:for|of)\s+["\u201c']?([a-z' -]+?)["\u201d']?$/.exec(s) ||
      /\bwhat\s+is\s+(?:the\s+)?(?:greek|hebrew)\s+(?:word\s+)?for\s+["\u201c']?([a-z' -]+?)["\u201d']?$/.exec(s) ||
      /\bwhat\s+is\s+["\u201c']?([a-z' -]+?)["\u201d']?\s+in\s+(?:greek|hebrew)$/.exec(s) ||
      /\bhow\s+do\s+you\s+say\s+["\u201c']?([a-z' -]+?)["\u201d']?\s+in\s+(?:greek|hebrew)$/.exec(s) ||
      /^(?:define|meaning of)\s+(?:the\s+word\s+)?["\u201c']?([a-z' -]+?)["\u201d']?\s+(?:in|at)\s+(?:[123]\s*)?[a-z]+\.?\s*\d/.exec(s);
    if (!m) return "";
    var w = m[1].replace(/^(?:(?:the|a|an|word)\s+)+/, "").trim();
    return w && w.split(" ").length <= 3 && !/^(this|that|it|here)$/.test(w) ? w : "";
  }
  function defineTerm(q) {
    var s = String(q || "").trim().replace(/[?!.]+$/, ""), low = s.toLowerCase();
    var m = /\bwhat\s+(?:does|do|did|is)\s+(?:the\s+)?(?:word\s+|term\s+|name\s+)?["\u201c']?(.+?)["\u201d']?\s+(?:mean|means|stand for)\b/i.exec(s) ||
      /\bwhat'?s\s+["\u201c']?(.+?)["\u201d']?\s+mean\b/i.exec(s) ||
      /\bdefine\s+(?:the\s+)?(?:word\s+|term\s+)?["\u201c']?(.+?)["\u201d']?$/i.exec(s) ||
      /\b(?:meaning|definition)\s+of\s+(?:the\s+)?(?:word\s+|term\s+)?["\u201c']?(.+?)["\u201d']?$/i.exec(s) ||
      /^["\u201c']?(.+?)["\u201d']?\s+(?:meaning|definition|defined)$/i.exec(s) ||
      /\b(?:explain|look up)\s+the\s+(?:word|term)\s+["\u201c']?(.+?)["\u201d']?$/i.exec(s) ||
      /^dictionary:?\s+(.+)$/i.exec(s) || /^what(?:'s|s| is| are)\s+(?:a|an)\s+([a-z-]+)$/i.exec(s) || /^what(?:'s|s| is)\s+([a-z-]+)$/i.exec(s) || /^translate\s+(.+?)\s+(?:to|into)\s+(?:greek|hebrew)$/i.exec(s);
    var w = m ? m[1] : (low.split(/\s+/).length <= 2 ? s : "");
    w = String(w || "").replace(/\s+in\s+(the\s+)?(bible|scripture|kjv|greek|hebrew|english|the original)$/i, "").replace(/^(the|a|an)\s+/i, "").replace(/["\u201c\u201d]/g, "").trim();
    return w && w.split(/\s+/).length <= 4 ? w : "";
  }

  function refStr(b, c, v) { var B = L().findByReference; var bk = (bookName(b)); return bk + " " + c + ":" + v; }
  var BOOKNAMES = null;
  function bookName(b) {
    if (!BOOKNAMES) { BOOKNAMES = []; var t = "Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,Ezra,Nehemiah,Esther,Job,Psalms,Proverbs,Ecclesiastes,Song of Solomon,Isaiah,Jeremiah,Lamentations,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossians,1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation"; BOOKNAMES = t.split(","); }
    return BOOKNAMES[b];
  }
  function niceRef(r) { return String(r).replace(/^Psalms (\d+:)/, "Psalm $1"); }
  function verseObj(ref) { var v = L().findByReference(ref)[0]; return v ? { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v } : null; }
  function q(t) { return "\u201c" + t + "\u201d"; }
  function firstSense(def) { var s = String(def || "").replace(/^[\s;,:]+/, "").replace(/\s+/g, " ").trim(); return s; }
  function shortGloss(e) {
    var k = String(e[4] || "").split(/[,;]/).map(function (x) { return x.replace(/\[[^\]]*\]|\([^)]*\)|\bX\b|\+|-$/g, "").replace(/\s+/g, " ").trim(); }).filter(function (x) { return x && x.length < 30; });
    return k[0] || String(e[3] || "").split(/[;,]/)[0].replace(/[{}]/g, "").trim().slice(0, 40);
  }
  function cleanDef(e) { return firstSense(String(e[3] || "").replace(/[{}]/g, "")); }
  function trCount(p, n) { return TRX && TRX.cnt && TRX.cnt[p] ? (TRX.cnt[p][String(n)] || 0) : 0; }
  var TRX = null; async function trx() { if (!TRX) TRX = await getJSON("strongs-transliterations.json"); return TRX; }
  var FAMOUS = ["John 3:16", "1 John 4:8", "1 Corinthians 13:4", "1 Corinthians 13:13", "Romans 5:8", "Genesis 1:1", "John 1:1", "Psalms 23:1", "Romans 3:24", "Ephesians 2:8", "Hebrews 11:1", "Matthew 5:6", "Romans 1:17", "Galatians 5:22", "Deuteronomy 6:4", "Psalms 136:1", "Micah 6:8", "Genesis 15:6", "Isaiah 53:5", "Matthew 6:33"];
  function vid2(vid) { var b = Math.floor(vid / 1e6) - 1, c = Math.floor(vid / 1e3) % 1e3, v = vid % 1e3; return { b: b, c: c, v: v }; }
  async function exampleVerse(p, n) {
    var x = await conc(p, n); if (!x) return null;
    var prev = 0, ids = x[1].split(",").map(function (s) { return (prev += parseInt(s, 36)); }), refs = ids.map(function (id) { var r = vid2(id); return bookName(r.b) + " " + r.c + ":" + r.v; });
    var pick = refs.find(function (r) { return FAMOUS.indexOf(r) >= 0; }) || refs[0];
    return { count: x[0], verses: ids.length, verse: verseObj(pick) };
  }
  async function strongCard(id, opts) {
    opts = opts || {}; var sid = parseStrongs(id); if (!sid) return { text: "I couldn't read " + id + " as a Strong's number, so I won't guess at it.", refs: [] };
    id = sid.id; var p = sid.p, n = sid.n, e = await lex(p, n); await trx();
    if (!e) return { text: "I couldn't find " + id + " in Strong's " + (p === "H" ? "Hebrew" : "Greek") + " dictionary, so I won't guess at it.", refs: [] };
    var lang = p === "H" ? "Hebrew" : "Greek", lemma = p === "H" ? heb(e[0]) : e[0];
    var t = "**" + id + " " + lemma + "** (" + e[1] + (e[2] ? ", said " + e[2] : "") + ") is a " + lang + " word" + (cleanDef(e) ? " meaning " + cleanDef(e).replace(/\.$/, "") : "") + ".";
    if (e[4]) t += " The King James Version translates it as " + e[4].replace(/\s+/g, " ").replace(/\.$/, "") + ".";
    if (e[5]) t += " Strong's notes: " + e[5].replace(/;$/, "").replace(/^\s+/, "") + ".";
    var ex = opts.noExample ? null : await exampleVerse(p, n), refs = [];
    if (ex && ex.verse) { t += " In the KJV it stands behind " + ex.count + " word" + (ex.count === 1 ? "" : "s") + " in " + ex.verses + " verse" + (ex.verses === 1 ? "" : "s") + ", for example " + niceRef(ex.verse.ref) + ": " + q(ex.verse.text); refs.push(ex.verse); }
    return { text: t.replace(/\.\./g, "."), refs: refs, lemma: e[0] };
  }

  async function answerRef(r, k) {
    k = k || 0; var vs = r.refs.slice(0, 12).map(function (v) { return { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v }; });
    if (r.chapterOnly) {
      var b0 = vs[0].b, c0 = vs[0].c, n = chapLen(b0, c0), head = []; for (var i = 1; i <= Math.min(5, n); i++) { var x = vAt(b0, c0, i); if (x) head.push(x); }
      var nm = bookName(b0).replace(/^Psalms$/, "Psalm") + " " + c0;
      return { text: pick([nm + " has " + n + " verses. Here's how it begins:", "Here's the start of " + nm + " (" + n + " verses):"], k) + "\n\n" + head.map(function (v) { return v.v + " " + v.text; }).join("\n") + (n > 5 ? "\n\nWant me to keep reading?" : ""), refs: head.slice(0, 1), shown: head, focus: chapterRead(head), offer: n > 5 ? { q: "keep reading" } : null, suggest: ["Keep reading", "Explain it"] };
    }
    if (vs.length === 1) {
      var v1 = vs[0], R = niceRef(v1.ref), alt = r.alt || null;
      if (r.lead === "nextmatch") return { text: "How about this one? " + R + ": " + q(v1.text) + (alt && alt.length ? "\n\nIs that the one?" : ""), refs: vs, alt: alt, offer: { q: "explain " + v1.ref }, suggest: alt && alt.length ? ["Yes, explain it", "Not that one"] : ["Explain it"] };
      var lead = r.why === "next" ? "Next is " + R + ":" : r.why === "previous" ? "Just before it, " + R + " says:" : r.why === "verse-in-chapter" ? R + " says:" : pick(["Here's " + R + ":", R + " says:", "Sure! " + R + " (KJV):", "Here it is, " + R + ":"], k);
      var offer = k % 3 === 0 ? { q: "explain " + v1.ref, text: pick(["Want me to explain what it means?", "Would you like me to explain it, or keep reading?"], k) } : null;
      return { text: lead + "\n\n" + q(v1.text) + (offer ? "\n\n" + offer.text : ""), refs: vs, offer: offer, focus: { kind: "verse", ref: v1.ref }, suggest: ["Explain it", "Next verse", "Show the " + langLabel(v1.b)] };
    }
    return { text: rangeLabel(vs) + " (KJV):\n\n" + vs.map(function (v) { return v.v + " " + v.text; }).join("\n"), refs: vs.slice(0, 1), shown: vs, focus: chapterRead(vs), suggest: ["Explain it", "Keep reading"] };
  }
  var SYN = { tomorrow: "morrow", worry: "thought careful anxious", worrying: "thought careful", worried: "thought careful", anxious: "careful thought", anxiety: "careful anxious", scared: "afraid fear", afraid: "afraid fear", forgive: "forgive forgiven", kids: "children", money: "money riches", sad: "sorrow heavy comfort", lonely: "forsake alone", strength: "strength strengthen", enemies: "enemies", neighbor: "neighbour", neighbors: "neighbour", sickness: "sick heal", angry: "anger wrath", stressed: "careful rest weary", tired: "weary rest" };
  function searchQuery(qs) {
    var s = String(qs || "").toLowerCase().replace(/\b(find|search|look for|show me|give me|i need|is there|where (does|is|in)|which|what|verse|verses|scripture|scriptures|passage|bible|about|on|for|the|that|says|say|talks|talk|it|a|me)\b/g, " ");
    var extra = []; (s.match(/[a-z']+/g) || []).forEach(function (w) { if (SYN[w]) extra.push(SYN[w]); });
    searchQuery.extra = extra.join(" ");
    return (s + " " + extra.join(" ")).replace(/\s+/g, " ").trim();
  }
  async function answerSearch(qs, r, framing) {
    var SS = window.BibleySmartSearch, sm = null;
    if (SS && SS.isOn()) { try { sm = await SS.search(qs, { k: 5 }); } catch (e) { sm = null; } }
    if (sm && sm.length) return searchReply(qs, Object.assign(sm.map(function (v) { return { ref: v.ref, text: v.text, score: v.score, b: v.b, c: v.c, v: v.v }; }), { topics: [], coverage: 1, best: 1, terms: 1 }), sm.weak, framing);
    await L().ensureKJV();
    var sq = searchQuery(qs), ranked = L().searchKJV(sq || qs, { k: 15 }), weak = L().isOffTopic([], ranked);
    var terms = (String(searchQuery.extra || "").match(/[a-z]{4,}/g) || []).filter(function (w, i, a) { return a.indexOf(w) === i && !/^(what|when|where|which|with|that|this|from|have|does|about|verse|bible|thing|things|worrying|worry|worried|tomorrow|anxiety|anxious)$/.test(w); }).map(function (w) { return w.slice(0, Math.max(4, w.length - 2)); });
    if (terms.length) { var topS = ranked.length ? ranked[0].score : 1; ranked = Object.assign(ranked.map(function (v, i) { var lt = v.text.toLowerCase(), hit = terms.filter(function (t) { return lt.indexOf(t) >= 0; }).length; return { ref: v.ref, text: v.text, score: v.score + hit * topS * 0.6 }; }).sort(function (a, b) { return b.score - a.score; }), { topics: ranked.topics, coverage: ranked.coverage, best: ranked.best, terms: ranked.terms }); }
    ranked = Object.assign(ranked.slice(0, 5), { topics: ranked.topics, coverage: ranked.coverage, best: ranked.best, terms: ranked.terms });
    return searchReply(qs, ranked, weak, framing);
  }
  function searchReply(qs, ranked, weak, framing) {
    if (!ranked.length) return { text: "I searched all 31,102 verses of the King James Bible and didn't find one that matches that. Try a few key words from the verse, or a topic like " + q("peace") + " or " + q("forgiveness") + ".", refs: [], weak: true };
    var top = ranked[0], rest = ranked.slice(1, 4), vs = ranked.slice(0, 4).map(function (v) { return v.b != null ? { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v } : verseObj(v.ref); }).filter(Boolean);
    var find = framing !== "ask" && framing !== "askq" && /\b(find|which|where|the verse|that says|half|remember|forgot|goes like|how does it go|something like)\b/i.test(qs), t = framing === "ask" ? "In Lite mode I answer with verses rather than my own words. " : "", offer = null, sug = [];
    if (weak) t += (framing === "ask" ? "" : "Hmm, I couldn't find a verse that clearly matches. ") + "The closest one I found is " + niceRef(top.ref) + ": " + q(top.text);
    else if (framing === "ask" || framing === "askq") t += "Here's what I found: " + niceRef(top.ref) + " says, " + q(top.text);
    else if (find) { t += "That sounds like " + niceRef(top.ref) + ": " + q(top.text) + "\n\nIs that the one you were thinking of?"; offer = { q: "explain " + top.ref }; sug = ["Yes, explain it", "Not that one"]; }
    else t += "Here's a verse on that, " + niceRef(top.ref) + ": " + q(top.text);
    if (rest.length && !find) t += "\n\nA few more:\n" + rest.map(function (v) { return "- " + niceRef(v.ref) + ": " + q(v.text); }).join("\n");
    if (!sug.length) sug = ["Explain it", "Tell me more"];
    return { text: t, refs: vs, weak: weak, sources: ranked.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }), alt: find ? rest.map(function (v) { return v.ref; }) : null, offer: offer, suggest: sug, focus: { kind: "verse", ref: top.ref, cites: vs.map(function (v) { return v.ref; }) } };
  }
  function tagsOf(tagged) { var out = [], re = /\{([^|}]+)\|([\d/]+)\}/g, m; while ((m = re.exec(tagged || ""))) out.push({ en: m[1], nums: m[2].split("/").map(Number) }); return out; }
  function enStem(w) { w = String(w || "").toLowerCase(); return w.replace(/(eth|est|ed|ing|es|s)$/, ""); }
  async function answerOriginal(r) {
    var v = r.ref, b = v.b, c = v.c, vn = v.v, P = b < 39 ? "H" : "G", lang = P === "H" ? "Hebrew" : "Greek";
    if (r.lang && r.lang !== P && r.lang !== "") {  }
    var ob = await origBook(b), tagged = await kjvTagged(b);
    var line = ob && ob[c - 1] && ob[c - 1][vn - 1];
    var kv = verseObj(bookName(b) + " " + c + ":" + vn);
    if (!line) return { text: "I don't have the " + lang + " text for " + niceRef(bookName(b) + " " + c + ":" + vn) + " (it may be numbered differently in the " + (P === "H" ? "Hebrew Bible" : "Greek New Testament") + "), so I can't show its original words.", refs: kv ? [kv] : [] };
    var words = line.split(" ").map(function (t) { var i = t.lastIndexOf("|"); return i > 0 ? { w: t.slice(0, i), n: +t.slice(i + 1) } : { w: t, n: 0 }; });
    var tags = tagsOf(tagged && tagged[c - 1] && tagged[c - 1][vn - 1]);
    var enFor = function (n) { var e = tags.filter(function (x) { return x.nums.indexOf(n) >= 0; }).map(function (x) { return x.en; }); return e.filter(function (x, i) { return e.indexOf(x) === i; }); };
    var nums = []; words.forEach(function (x) { if (x.n && nums.indexOf(x.n) < 0) nums.push(x.n); });
    var L2 = {}; await Promise.all(nums.map(async function (n) { L2[n] = await lex(P, n); }));
    var R = niceRef(kv ? kv.ref : bookName(b) + " " + c + ":" + vn), src = P === "H" ? "the Hebrew Bible (Westminster Leningrad Codex)" : "the Greek New Testament (Byzantine text)";
    var other = r.lang && r.lang !== P ? "That verse is in the " + (P === "H" ? "Old Testament, so its original language is Hebrew, not Greek" : "New Testament, so its original language is Greek, not Hebrew") + ". " : "";
    var refs = kv ? [kv] : [];
    if (r.target) {
      var tw = String(r.target).toLowerCase(), ts = enStem(tw);
      var hit = tags.filter(function (x) { var e = x.en.toLowerCase(); return e === tw || e.split(/\s+/).some(function (y) { return y === tw || enStem(y) === ts; }); })[0];
      if (hit) {
        var parts = hit.nums.map(function (n) { var e = L2[n] || null; var w = words.filter(function (x) { return x.n === n; }).map(function (x) { return stripPunct(x.w); })[0]; return { n: n, e: e, w: w }; }).filter(function (x) { return x.e; });
        var main = parts.filter(function (x) { return x.w; })[0] || parts[0];
        if (main) {
          var shown = main.w || main.e[0], form = main.w && hcons(main.w) !== hcons(main.e[0]) && gnorm(main.w) !== gnorm(main.e[0]) ? " (a form of " + (P === "H" ? heb(main.e[0]) : main.e[0]) + ")" : "";
          var t = other + "In " + R + ", " + q(hit.en) + " translates the " + lang + " " + (P === "H" ? heb(shown) : shown) + form + " (" + main.e[1] + ", " + P + main.n + ")" + (cleanDef(main.e) ? ", which means " + cleanDef(main.e).replace(/\.$/, "") : "") + ".";
          if (main.e[4]) t += " Elsewhere the KJV renders it " + main.e[4].replace(/\.$/, "") + ".";
          if (!main.w) t += " (The " + (P === "H" ? "Hebrew" : "Greek") + " text I have doesn't show that word in this exact spot; the KJV follows a slightly different " + (P === "H" ? "reading" : "Greek text, the Textus Receptus") + ".)";
          t += "\n\nThe whole verse in " + lang + ": " + (P === "H" ? heb(words.map(function (x) { return x.w; }).join(" ")) : words.map(function (x) { return x.w; }).join(" "));
          if (kv) t += "\n\nKJV: " + q(kv.text);
          return { text: t, refs: refs };
        }
      }
      var notFound = other + "I couldn't find the word " + q(r.target) + " in the King James text of " + R + (kv ? " (" + q(kv.text) + ")" : "") + ", so here is the whole verse word by word instead.\n\n";
      return { text: notFound + wordList(words, L2, P, enFor, src, R).body, refs: refs };
    }
    var wl = wordList(words, L2, P, enFor, src, R);
    return { text: other + wl.head + "\n\n" + wl.body + (kv ? "\n\nKJV: " + q(kv.text) : ""), refs: refs };
  }
  function wordList(words, L2, P, enFor, src, R) {
    var lang = P === "H" ? "Hebrew" : "Greek", full = words.map(function (x) { return x.w; }).join(" ");
    var head = R + " in " + src + (P === "H" ? ", read right to left" : "") + ":\n" + (P === "H" ? heb(full) : full);
    var max = 18, rows = words.slice(0, max).map(function (x) {
      var e = x.n ? L2[x.n] : null, w = stripPunct(x.w);
      if (!e) return "- " + (P === "H" ? heb(w) : w) + (x.n ? " (" + P + x.n + ")" : "");
      var en = enFor(x.n), gl = en.length ? q(en.join("/")) : shortGloss(e);
      return "- " + (P === "H" ? heb(w) : w) + " \u2014 " + e[1] + ", " + P + x.n + ": " + gl;
    });
    var body = "Word by word (" + lang + " word \u2014 transliteration, Strong's number: meaning):\n" + rows.join("\n") + (words.length > max ? "\n- \u2026and " + (words.length - max) + " more words." : "");
    return { head: head, body: body };
  }
  async function answerScript(text, P) {
    var raw = String(text).match(P === "H" ? /[\u05D0-\u05EA\u0591-\u05C7\u05F0-\u05F4]+/g : /[\u0370-\u03FF\u1F00-\u1FFF]+/g) || [];
    if (!raw.length) return null;
    var idx = await getJSON(P === "H" ? "hebrew-word-forms.json" : "greek-word-forms.json"), map = P === "H" ? idx.h : idx.g;
    function lookup(w) {
      if (P === "G") return map[gnorm(w)] || null;
      var k = hcons(w); if (map[k]) return map[k];
      var pre = k; for (var i = 0; i < 3 && pre.length > 2; i++) { if ("\u05D5\u05D4\u05D1\u05DC\u05DE\u05DB\u05E9".indexOf(pre[0]) < 0) break; pre = pre.slice(1); if (map[pre]) return map[pre]; }
      return null;
    }
    if (raw.length >= 3) {
      var found = await findVerseByOriginal(raw, P);
      if (found) {
        var r = await answerOriginal({ ref: found, lang: P });
        r.text = "That's " + niceRef(found.ref) + " in " + (P === "H" ? "Hebrew" : "Greek") + ". " + r.text;
        return r;
      }
    }
    if (raw.length === 1) {
      var nums = lookup(raw[0]);
      if (!nums) return { text: "I couldn't find " + (P === "H" ? heb(raw[0]) : raw[0]) + " in Strong's " + (P === "H" ? "Hebrew" : "Greek") + " dictionary or in the forms that occur in the " + (P === "H" ? "Hebrew Old Testament" : "Greek New Testament") + ", so I won't guess at its meaning. Check the spelling, or try the dictionary form of the word.", refs: [] };
      var a = await strongCard(P + nums[0]);
      var e0 = await lex(P, nums[0]), same = e0 && (P === "H" ? hcons(e0[0]) === hcons(raw[0]) : gnorm(e0[0]) === gnorm(raw[0]));
      var lead = same ? "" : (P === "H" ? heb(raw[0]) : raw[0]) + " is a form of " + (P === "H" ? heb(e0[0]) : e0[0]) + ". ";
      var alt = nums.slice(1, 3).map(function (n) { return P + n; });
      if (alt.length) { var altE = await Promise.all(alt.map(lexId)); a.text += "\n\nThe same letters can also be " + alt.map(function (id, i) { return id + " " + (altE[i] ? (P === "H" ? heb(altE[i][0]) : altE[i][0]) + " (" + shortGloss(altE[i]) + ")" : ""); }).join(" or ") + "."; }
      a.text = lead + a.text; return a;
    }
    var rows = await Promise.all(raw.slice(0, 10).map(async function (w) { var n = lookup(w); var e = n ? await lex(P, n[0]) : null; return "- " + (P === "H" ? heb(w) : w) + (e ? " \u2014 " + e[1] + ", " + P + n[0] + ": " + shortGloss(e) : ": not found in the dictionary"); }));
    return { text: "I didn't recognise that as a verse, so here it is word by word from Strong's " + (P === "H" ? "Hebrew" : "Greek") + " dictionary:\n" + rows.join("\n") + (raw.length > 10 ? "\n- \u2026and " + (raw.length - 10) + " more words." : "") + "\n\nThis is a dictionary look-up, not a translation: word order and grammar change the meaning.", refs: [] };
  }
  async function findVerseByOriginal(raw, P) {
    var key = raw.map(function (w) { return P === "H" ? hcons(w) : gnorm(w); }).filter(Boolean);
    if (key.length < 3) return null;
    var list = P === "H" ? IDX.heb : IDX.grk, best = null;
    for (var i = 0; i < list.length && !best; i++) {
      var d = await getJSON(list[i][2]);
      Object.keys(d).some(function (bk) {
        var chs = d[bk];
        for (var c = 0; c < chs.length; c++) for (var v = 0; v < chs[c].length; v++) {
          var line = chs[c][v]; if (!line) continue;
          var ws = line.split(/[ \u05BE]/).map(function (t) { var w = t.split("|")[0]; return P === "H" ? hcons(w) : gnorm(w); }).filter(Boolean);
          for (var s = 0; s + key.length <= ws.length; s++) { var ok = true; for (var k = 0; k < key.length; k++) if (ws[s + k] !== key[k]) { ok = false; break; } if (ok) { best = { b: +bk, c: c + 1, v: v + 1 }; return true; } }
        }
        return false;
      });
    }
    if (!best) return null;
    var vo = verseObj(bookName(best.b) + " " + best.c + ":" + best.v);
    return vo || { ref: bookName(best.b) + " " + best.c + ":" + best.v, b: best.b, c: best.c, v: best.v, text: "" };
  }
  var KJV_IRREG = { begat: "beget", spake: "speak", saith: "say", hath: "have", doth: "do", art: "be", wast: "be", shew: "show", shewed: "show", knew: "know", slew: "slay", smote: "smite", bare: "bear", brake: "break", gat: "get", wist: "wit", trow: "trow", durst: "dare", clave: "cleave" };
  function lemmas(w) {
    var out = [w]; if (KJV_IRREG[w]) out.push(KJV_IRREG[w]);
    [["eth", ""], ["eth", "e"], ["est", ""], ["est", "e"], ["ies", "y"], ["es", ""], ["s", ""], ["ed", ""], ["ed", "e"], ["ing", ""], ["ing", "e"], ["edst", ""], ["ly", ""], ["ness", ""], ["iness", "y"]].forEach(function (p) { if (w.length - p[0].length >= 3 && w.slice(-p[0].length) === p[0]) out.push(w.slice(0, -p[0].length) + p[1]); });
    return out.filter(function (x, i) { return out.indexOf(x) === i; });
  }
  async function answerDefine(r) {
    if (r.strongs) {
      var cards = await Promise.all(r.strongs.map(function (id, i) { return strongCard(id, { noExample: i > 0 }); }));
      var refs = []; cards.forEach(function (c) { refs = refs.concat(c.refs); });
      var lead = r.ambiguous ? "Strong's " + r.strongs[0].slice(1) + " is two different words: " + r.strongs.map(function (id) { return id + " in " + (id[0] === "H" ? "Hebrew" : "Greek"); }).join(" and ") + ". Add H (Hebrew) or G (Greek) to pick one.\n\n" : "";
      return { text: lead + cards.map(function (c) { return c.text; }).join("\n\n"), refs: refs, focus: r.strongs.length === 1 ? { kind: "word", word: r.strongs[0], lang: r.strongs[0][0] } : { kind: "word", word: "", lang: "" } };
    }
    if (r.script) return await answerScript(r.script, r.lang);
    var term = String(r.term || "").trim(), low = term.toLowerCase();
    if (HEB_RE.test(term)) return await answerScript(term, "H");
    if (GRK_RE.test(term)) return await answerScript(term, "G");
    var T = await trx(), en = null, lem = lemmas(low), enKey = null;
    for (var i = 0; i < lem.length && !en; i++) if (T.en[lem[i]]) { en = T.en[lem[i]]; enKey = lem[i]; }
    var tk = tnorm(low), tr = T.tr[tk] || null;
    var enTotal = (en || []).reduce(function (a, x) { return a + x[1]; }, 0);
    if (tr && (!en || enTotal <= 3) && !/\s/.test(low)) {
      var main = tr[0], card = await strongCard(main);
      var e = await lexId(main);
      var t = q(term) + " is the " + (main[0] === "H" ? "Hebrew" : "Greek") + " word " + (main[0] === "H" ? heb(e[0]) : e[0]) + " written in English letters.\n\n" + card.text;
      var alts = tr.slice(1, 3).filter(function (id) { return id[0] === main[0]; });
      if (alts.length) { var ae = await Promise.all(alts.map(lexId)); t += "\n\nRelated words spelled much the same: " + alts.map(function (id, j) { return id + " " + (ae[j] ? (id[0] === "H" ? heb(ae[j][0]) : ae[j][0]) + " (" + shortGloss(ae[j]) + ")" : ""); }).join(", ") + "."; }
      return { text: t, refs: card.refs };
    }
    var wdef = null, wkey = null; for (var j = 0; j < lem.length && !wdef; j++) { wdef = await webster(lem[j]); if (wdef) wkey = lem[j]; }
    if (r.lang) {
      var ids = (en || []).map(function (x) { return x[0]; }).filter(function (id) { return id[0] === r.lang; });
      if (!ids.length && tr) ids = tr.filter(function (id) { return id[0] === r.lang; });
      if (!ids.length) return { text: "I couldn't find a " + (r.lang === "H" ? "Hebrew" : "Greek") + " word that the King James Version translates as " + q(term) + ", so I won't guess at one." + (wdef ? "\n\nIn English, Webster's 1913 dictionary defines " + q(wkey) + " as: " + firstSense(wdef).slice(0, 400) : ""), refs: [] };
      var c1 = await strongCard(ids[0]), e1 = await lexId(ids[0]), cnt = (en || []).filter(function (x) { return x[0] === ids[0]; })[0];
      var t2 = "The " + (r.lang === "H" ? "Hebrew" : "Greek") + " word the King James Version most often translates as " + q(enKey || low) + " is " + (r.lang === "H" ? heb(e1[0]) : e1[0]) + " (" + e1[1] + ", " + ids[0] + ")" + (cnt ? ", " + cnt[1] + " times" : "") + ". " + c1.text;
      if (ids[1]) { var e2 = await lexId(ids[1]); if (e2) t2 += "\n\nIt also translates " + (r.lang === "H" ? heb(e2[0]) : e2[0]) + " (" + e2[1] + ", " + ids[1] + "): " + shortGloss(e2) + "."; }
      return { text: t2, refs: c1.refs };
    }
    if (!wdef && !en) {
      if (tr) { var cc = await strongCard(tr[0]); return { text: "I couldn't find " + q(term) + " in Webster's 1913 dictionary, but it matches the " + (tr[0][0] === "H" ? "Hebrew" : "Greek") + " word " + tr[0] + ". " + cc.text, refs: cc.refs }; }
      return { text: "I couldn't find " + q(term) + " in Bibley's dictionaries (Webster's 1913 English dictionary and Strong's Hebrew and Greek), so I won't guess at a definition. Check the spelling, or ask me about a verse it appears in.", refs: [], notFound: true };
    }
    var out = "";
    if (wdef) { var senses = firstSense(wdef).split(/(?=\b\d{1,2}\. )/).slice(0, 2).join(" ").replace(/\s+/g, " ").trim(); if (senses.length > 360) senses = senses.slice(0, 360).replace(/[,;:]?\s+\S*$/, "") + "\u2026"; out += q(cap(wkey)) + " means: " + senses + " (Webster's 1913)"; }
    var refs2 = [];
    if (en && en.length) {
      var top = en.filter(function (x) { return x[1] >= 2 || en.length === 1; }).slice(0, 3);
      var lexs = await Promise.all(top.map(function (x) { return lexId(x[0]); }));
      var bits = top.map(function (x, k) { var e3 = lexs[k]; if (!e3) return ""; return (x[0][0] === "H" ? "Hebrew " + heb(e3[0]) : "Greek " + e3[0]) + " (" + e3[1] + ", " + x[0] + ", " + shortGloss(e3) + ")"; }).filter(Boolean);
      if (bits.length) {
        out += (out ? "\n\n" : "") + "In the King James Bible, " + q(enKey) + " usually translates " + joinAnd(bits) + ".";
        var ex = await exampleVerse(top[0][0][0], +top[0][0].slice(1));
        if (ex && ex.verse) { out += " For example, " + niceRef(ex.verse.ref) + ": " + q(ex.verse.text); refs2.push(ex.verse); }
      }
    } else if (wdef) out += "\n\nThat word doesn't appear in the King James Bible.";
    var langs = (en || []).slice(0, 3).map(function (x) { return x[0][0]; }), L1 = langs.indexOf("G") >= 0 && langs.indexOf("H") >= 0 ? "" : langs[0] || "", sug = [], offer = null;
    if (en && en.length) { sug.push(L1 === "H" ? "In Hebrew" : L1 === "G" ? "In Greek" : "In Greek"); if (langs.indexOf("H") >= 0 && langs.indexOf("G") >= 0) sug.push("In Hebrew"); }
    sug.push(en && en.length ? "Example verse" : "Explain it simpler");
    if (en && en.length && term.split(" ").length === 1) { offer = { q: "what is the " + (L1 === "H" ? "Hebrew" : "Greek") + " word for " + (enKey || low) }; out += "\n\n" + "Want to see the " + (L1 === "H" ? "Hebrew" : L1 === "G" ? "Greek" : "Hebrew and Greek") + " word" + (L1 ? "" : "s") + " behind it?"; }
    return { text: out, refs: refs2, offer: offer, suggest: sug.slice(0, 3), focus: { kind: "word", word: enKey || wkey || low, cites: refs2.map(function (v) { return v.ref; }) } };
  }
  function cap(s) { return String(s || "").charAt(0).toUpperCase() + String(s || "").slice(1); }
  function joinAnd(a) { return a.length <= 1 ? (a[0] || "") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }

  var CAN = "I can look up any verse (try " + q("John 3:16") + "), find a verse you half-remember, explain an English, Hebrew or Greek word (" + q("what does agape mean") + ", " + q("H430") + "), show the original words of a verse with their Strong's numbers (" + q("what is the Hebrew in Genesis 1:1") + "), or just talk about what you're reading.";
  var FEEL = [
    [/long|hard|rough|bad|tired|exhausted|worn/, "I'm sorry, that sounds like a draining day. Do you want to talk about what made it so long? If it helps, Jesus said, “Come unto me, all ye that labour and are heavy laden, and I will give you rest” (Matthew 11:28)."],
    [/stress|anxious|worried|scared|afraid/, "I'm sorry you're carrying that. What's weighing on you most right now? Philippians 4:6 says, “Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.”"],
    [/sad|down|lonely|upset/, "I'm sorry you're feeling that way. Would you like to tell me what's going on? Psalm 34:18 says, “The LORD is nigh unto them that are of a broken heart.”"],
    [/angry/, "That sounds frustrating. Do you want to talk about what happened? James 1:19 says to be “swift to hear, slow to speak, slow to wrath.”"],
    [/sick/, "I'm sorry you're not feeling well. I hope you can rest and feel better soon. Is there anything I can look up for you?"],
    [/bored/, "Let's find something interesting! Want to see a verse in its original Hebrew or Greek, or look up a word like “selah”?"],
    [/happy|great|good/, "That's wonderful to hear! What made it a good one? Psalm 118:24 fits: “This is the day which the LORD hath made; we will rejoice and be glad in it.”"]
  ];
  function feelReply(w) { w = String(w || "").toLowerCase(); for (var i = 0; i < FEEL.length; i++) if (FEEL[i][0].test(w)) return FEEL[i][1]; return "Thanks for telling me how you're doing. Do you want to talk about it?"; }
  function chatTemplate(r) {
    switch (r.chat) {
      case "greet": return /how/i.test(r.q || "") ? "Hi! I'm doing well, thank you for asking. How are you? " + CAN.replace(/^I can/, "Whenever you're ready, I can") : "Hi there! I'm Bibley 3.0. " + CAN;
      case "howareyou": return "I'm doing well, thanks for asking! How are you doing today? If something's on your mind, I'm happy to find a verse for it.";
      case "thanks": return "You're welcome! Ask me anything else whenever you like.";
      case "bye": return "Goodbye, and God bless! I'll be here when you come back.";
      case "who": return "I'm Bibley 3.0, the AI built into Bibley. I run right on this device, so I work offline once my files are downloaded. " + CAN + " I only quote real verses, and if something isn't in my dictionaries I'll tell you instead of guessing.";
      case "ack": return /^(amen)/i.test(r.q || "") ? "Amen! Is there a verse or a word you'd like to look at next?" : "Okay! What would you like to look at next?";
      case "feel": return feelReply(r.m && r.m[1]);
      case "name": return "Nice to meet you, " + r.name + "! What would you like to read or study today?";
    }
    return null;
  }

  var LAST = null;
  function hkey(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 60); }
  var PEO = null, PEO_P = null;
  async function people() {
    if (PEO) return PEO;
    if (PEO_P) return PEO_P;
    PEO_P = (async function () {
      var d = await getJSON("bible-people.json");
      if (!d || !(d.v >= 2)) {
        delete files["bible-people.json"];
        try { if (window.caches) { var c = await caches.open(DATA_CACHE); await c.delete(base() + "bible-people.json"); } } catch (e) {}
        d = await getJSON("bible-people.json");
      }
      var yieldNow = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
      await yieldNow();
      var byId = {}, names = {}, core = {};
      var add = function (k, id, isCore) { k = String(k || "").toLowerCase().trim(); if (!k) return; (names[k] = names[k] || []).indexOf(id) < 0 && names[k].push(id); if (isCore) core[k] = 1; };
      d.people.forEach(function (p) {
        p.aka = p.aka || []; p.kjv = p.kjv || []; p.rel = p.rel || {}; p.refs = p.refs || [];
        var isCore = !/_\d+$/.test(p.id);
        byId[p.id] = p; add(p.n, p.id, isCore);
        if (/ /.test(p.n) && isCore && !/ the /.test(p.n)) add(p.n.split(" ").pop(), p.id, true);
        if (p.t && p.t !== p.n && !/[()]/.test(p.t) && !/ the (son|daughter|wife|husband|father|mother) of /.test(p.t)) add(p.t, p.id, isCore);
        p.aka.concat(p.kjv).forEach(function (a) { add(a, p.id, isCore); });
      });
      await yieldNow();
      var keys = Object.keys(names).sort(function (a, b) { return b.length - a.length; });
      PEO = { byId: byId, names: names, core: core, keys: keys, amb: d.amb || {}, bp: d.bookperson || {}, list: d.people, src: d.src, sha: d.sha };
      await yieldNow();
      return PEO;
    })();
    PEO_P.catch(function () { PEO_P = null; });
    return PEO_P;
  }
  var CORE_NAMES = /\b(adam|eve|cain|abel|seth|enoch|methuselah|noah|abraham|abram|sarah|sarai|hagar|ishmael|lot|melchizedek|isaac|rebekah|rebecca|esau|jacob|israel|rachel|leah|joseph|moses|aaron|miriam|joshua|caleb|rahab|deborah|gideon|samson|delilah|ruth|naomi|boaz|obed|hannah|samuel|eli|saul|jonathan|david|goliath|bathsheba|absalom|solomon|elijah|elisha|ahab|jezebel|isaiah|jeremiah|daniel|nebuchadnezzar|esther|mordecai|job|jonah|nehemiah|ezra|jesus|christ|mary|elisabeth|elizabeth|zacharias|peter|simon|andrew|james|john|matthew|thomas|judas|magdalene|martha|lazarus|nicodemus|zacchaeus|pilate|paul|barnabas|timothy|stephen|luke|mark|herod|lydia|cornelius|gabriel|elimelech|mahlon|chilion|orpah|jesse|laban|judah|benjamin|reuben|levi|dinah|cephas)\b/i;
  var PEOPLE_HINT = /\b(who|whom|whose|wife|wives|husband|married|marry|father|mother|dad|mom|mum|sons?|daughters?|brothers?|sisters?|siblings|parents|children|kids|family|grand\w*|uncle|aunt|nephew|niece|cousin|in[- ]law|die|died|dead|death|killed|born|tribe|descendants?|ancestors?|lineage|genealogy)\b/i;
  var NOT_NAMES = /^(?:I|God|Lord|LORD|Bible|Holy|Spirit|Ghost|Christian|Christians|Jews?|Gentiles?|Old|New|Testament|Gospel|KJV|Greek|Hebrew|English|Amen|OK|Okay|Hi|Hello|Thanks|Please|Yes|No|What|Who|How|Why|When|Where|Which|Is|Was|Are|Did|Do|Does|Can|Tell|Explain|Show|Read|Give|The|A|An|And|But|So|In|On|Of|My|Me)$/;
  function peopleHint(q, st) {
    if (PEO) return true;
    if (st && (st.person || st.person2 || (st.pending && st.pending.opts))) return true;
    var s = String(q || "").replace(/\b(?:[1-3]\s?)?[A-Za-z]+\.?\s+\d{1,3}(?:\s*:\s*\d{1,3}(?:\s*[-\u2013]\s*\d{1,3})?)?\b/g, " ");
    if (PEOPLE_HINT.test(s) || CORE_NAMES.test(s)) return true;
    var caps = s.replace(/^\W*\w+/, "").match(/\b[A-Z][a-z]{2,}\b/g) || [];
    bookName(0);
    return caps.some(function (w) { return !NOT_NAMES.test(w) && !BOOKNAMES.some(function (b) { return b.split(" ").pop() === w; }); });
  }
  var RISKY = { job: 1, mark: 1, lot: 1, eve: 1, luke: 1, will: 1, israel: 1, simon: 1, christ: 1, levi: 1, john: 1, james: 1, mary: 1, joseph: 1, herod: 1, saul: 1, judas: 1, god: 1, edom: 1, jesus: 0 };
  var COMMON = { so: 1, on: 1, er: 1, ono: 1, hur: 1, ham: 1, ram: 1, dan: 1, gad: 1, asa: 1, uz: 1, pul: 1, lud: 1, iru: 1, ard: 1, ner: 1, hod: 1, rose: 1, hope: 1, amen: 1, bani: 1, put: 1, tola: 1, shua: 1, base: 1, nob: 1, rei: 1, reu: 1, ira: 1, eden: 1, pua: 1, ulla: 1, ammi: 1, mesha: 1, ezer: 1, eder: 1, beri: 1, ebed: 1, mash: 1, gog: 1, cush: 1, arab: 1, anath: 1, hen: 1, ebal: 1, sheba: 1, love: 1, joy: 1, grace: 1, faith: 1, peace: 1, mercy: 1 };
  function namesIn(q, P, loose) {
    if (!P) return []; var out = [], low = " " + String(q).toLowerCase().replace(/[^a-z' -]/g, " ").replace(/'s\b/g, "") + " ";
    (P.keys || Object.keys(P.names)).forEach(function (k) {
      var i = low.indexOf(" " + k + " "); if (i < 0) return;
      if (out.some(function (o) { return o.at <= i && i < o.at + o.key.length + 1; })) return;
      if (RISKY[k] === 1 && !/ /.test(k)) { var cap = new RegExp("\\b" + k.charAt(0).toUpperCase() + k.slice(1) + "\\b"); if (k === "job" || k === "mark" || k === "lot" || k === "eve" || k === "luke" || k === "will" || k === "israel" || k === "god" || k === "christ" || k === "edom" || k === "levi") { if (!cap.test(q)) return; } }
      if (P.core && !P.core[k]) {
        if (k.length < 3) return;
        var capRe = new RegExp("(^|[^A-Za-z])" + k.split(" ").map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join(" ") + "(?![a-z])");
        var m = capRe.exec(String(q));
        var midSentence = m && /[a-z,]\s*$/.test(String(q).slice(0, m.index + m[1].length));
        if (COMMON[k] ? !midSentence : !(m || loose)) return;
      }
      out.push({ key: k, ids: P.names[k], at: i });
    });
    return out.sort(function (a, b) { return a.at - b.at; });
  }
  function poss(n) { return /s$/.test(n) ? n + "\u2019" : n + "\u2019s"; }
  function pr(p, kind) { var f = p && p.g === "f"; return { sub: f ? "she" : "he", obj: f ? "her" : "him", pos: f ? "her" : "his" }[kind]; }
  function shortName(p) { return p.n.replace(/ the (son|brother) of .*$/, "").replace(/ the apostle$/, "").replace(/ of Bethany$/, ""); }

  function convState(ctx) {
    var h = ctx && Array.isArray(ctx.history) ? ctx.history : [], st = null;
    for (var i = h.length - 1; i >= 0 && !st; i--) if (h[i] && h[i].st && typeof h[i].st === "object") st = h[i].st;
    if (!st && LAST && h.length) { var la = h.filter(function (m) { return m && (m.role === "assistant" || m.role === "ai"); }).pop(); if (la && hkey(la.content || la.text) === LAST.head) st = LAST.st; }
    if (!st) st = stateFromText(h);
    st = Object.assign({}, st || {}); st.turns = h.length;
    return st;
  }
  function stateFromText(h) {
    var st = {};
    for (var i = h.length - 1; i >= 0 && i >= h.length - 4; i--) {
      var c = String(h[i] && (h[i].content || h[i].text) || ""), refs = [], m, re = /\b([1-3]?\s?[A-Z][a-z]+)\s(\d{1,3}):(\d{1,3})\b/g;
      while ((m = re.exec(c))) { var v = L().findByReference(m[0])[0]; if (v) refs.push(v); }
      if (refs.length && !st.ref) { st.ref = refs[refs.length - 1].ref; st.kind = st.kind || "verse"; }
      if (PEO && !st.person) { var n = namesIn(c, PEO).filter(function (x) { return x.ids.length === 1; }).pop(); if (n) { st.person = n.ids[0]; st.kind = st.kind || "person"; } }
      if (h[i] && h[i].role === "user" && !st.q) st.q = c.slice(0, 200);
    }
    return st;
  }
  function verseParts(ref) { var v = ref ? L().findByReference(ref)[0] : null; return v ? { b: v.b, c: v.c, v: v.v } : null; }
  function vAt(b, c, v) { var x = L().verseAt ? L().verseAt(b, c, v) : verseObj(bookName(b) + " " + c + ":" + v); return x ? { ref: x.ref, text: x.text, b: x.b, c: x.c, v: x.v } : null; }
  function chapLen(b, c) { if (L().chapterLen) return L().chapterLen(b, c); var n = 0; while (vAt(b, c, n + 1)) n++; return n; }
  function chapCount(b) { if (L().chapters) return L().chapters(b); var n = 0; while (vAt(b, n + 1, 1)) n++; return n; }

  function qType(q) {
    var s = String(q || "").toLowerCase().trim();
    if (/\b(difference|differ|different from|compare|comparison|versus|vs\.?)\b|\bthe same (thing )?as\b/.test(s)) return "compare";
    if (/^(list|name)\b|\b(list|name) (all|the|every)\b|^what are (all )?the\b|^who (were|are) the\b/.test(s)) return "list";
    if (/^how (many|much|long|old)\b/.test(s)) return "count";
    if (/\bhow (do|can|should|could) (i|we|you)\b|\bwhat should i\b|\bshould i\b|\bhelp me\b|\badvice\b|\bwhat do i do\b/.test(s)) return "advice";
    if (/^(i feel|i'm feeling|i am feeling|i'm so|i am so|feeling)\b/.test(s)) return "feeling";
    if (/^(is|are|was|were|do|does|did|can|could|will|would|has|have|am|shall)\b/.test(s)) return "yesno";
    var w = /^(?:but |and |so |ok |okay )?(who|what|when|where|why|how|which)\b/.exec(s); if (w) return w[1] === "which" ? "what" : w[1];
    if (/^(tell me|explain|describe|teach me)\b/.test(s)) return "explain";
    return "other";
  }
  var SHAPE = {
    yesno: "Start with a clear yes or no, then give the reason in one or two sentences from the verses. Only say \"The Bible doesn't say directly\" when the verses really don't answer it.",
    compare: "Say what each one means in one short sentence each, then the key difference in one sentence.",
    list: "Give a short list, one item per line, only with items from the notes or verses given; otherwise say briefly what you know.",
    count: "Give the number first if the notes or verses give it. If they don't, say you're not sure rather than guessing.",
    why: "Give the reason in two or three sentences, using the verses if they explain it.",
    how: "Explain how in two to four plain sentences.",
    advice: "Give two or three gentle, practical steps from Scripture in plain sentences, like a caring friend would.",
    who: "Say who it is in the first sentence, then add one helpful detail.",
    when: "Answer when in the first sentence, then add one helpful detail.",
    where: "Answer where in the first sentence, then add one helpful detail.",
    feeling: "Acknowledge how they feel first, with warmth, then offer one comforting thought from the verses.",
    explain: "Explain it in two to four plain sentences.",
    what: "Answer in the first sentence, then add one or two helpful sentences.",
    other: "Answer in two to four plain sentences."
  };

  var YES_RE = /^(?:yes|yeah|yea|yep|yup|sure|ok|okay|please|yes please|sure thing|go ahead|do it|let'?s do (?:it|that)|why not|absolutely|definitely|of course|i'?d like that|sounds good|ya|yes!)[\s!.,]*(?:please|thanks|thank you)?[\s!.]*$/i;
  var NO_RE = /^(?:no|nope|nah|no thanks?|no thank you|not really|i'?m good|that'?s all|not that one|wrong(?: one| verse)?|that'?s not it|not it|not the one|no,? (?:the )?other one|another one|next one please)[\s!.]*$/i;
  var NAV_VERSE_RE = /^(?:and |ok(?:ay)? |now |so )?(?:what about |how about |read |show me |and |what does |what's |whats )?(?:verse|vs\.?|v\.?)\s*(\d{1,3})(?:\s*(?:-|\u2013|to|through)\s*(\d{1,3}))?(?:\s+(?:too|please|say|says|next))?[\s?!.]*$/i;
  var NEXT_RE = /^(?:(?:and|ok|okay|now|so|cool)[,\s]+)?(?:the |read the |show me the |what'?s the |what is the )?(?:next (?:verse|one|few verses|part|verses)|keep (?:reading|going)|continue reading|read on|read more|go on reading)[\s?!.]*$/i;
  var PREV_RE = /^(?:(?:and|ok|now|so)[,\s]+)?(?:the |read the |show me the |what'?s the )?(?:previous (?:verse|one)|verse before(?: it| that)?|one before|the verse before (?:it|that)|before that)[\s?!.]*$/i;
  var CHAP_RE = /^(?:(?:and|ok|now|so)[,\s]+)?(?:read |show me |open )?(?:the )?(?:whole|entire|rest of the|full)\s+(?:chapter|passage|thing)[\s?!.]*$|^(?:read |show me )?(?:the |this |that )chapter[\s?!.]*$/i;
  var CHAPN_RE = /^(?:(?:and|ok|now|so)[,\s]+)?(?:what about |how about |read |show me )?chapter\s+(\d{1,3})[\s?!.]*$/i;
  var EXPLAIN_RE = /^(?:(?:ok|okay|so|and|but|hmm|um|wait|yes|yeah|sure)[,\s]+)?(?:(?:can|could|would|will) you (?:please )?|please )?(?:what (?:does|do|did) (?:it|that|this|that verse|this verse|this chapter|that chapter|that one|that passage|this passage|that part|those words|the verse) (?:mean|say|teach|mean for me|mean for us|really mean)|what(?:'s| is) (?:it|that|this|that verse|this verse|the verse) (?:about|saying|mean|talking about)|explain(?: (?:it|that|this|that verse|this verse|this chapter|that chapter|this passage|that passage|that one|the verse|that to me|it to me|this to me|please))?(?: please)?|meaning|what'?s the meaning(?: of (?:it|that|this))?|what does that mean|i don'?t (?:get|understand)(?: it| that| this)?|what is (?:jesus|god|paul|he) saying(?: here)?|help me understand(?: it| that| this)?|break (?:it|that) down)[\s?!.]*$/i;
  var SIMPLE_RE = /\b(simpler|more simply|simple(?: words| terms| english| way)|easier(?: words| way| to understand)?|plain(?:er)? (?:english|words|language)|normal words|modern (?:english|words|language)|like i'?m (?:5|five|10|ten|12|twelve|a kid|a child)|eli5|dumb it down|for (?:a )?kids?|too hard|in today'?s (?:english|words|language)|easier way)\b/i;
  var MORE_RE = /^(?:(?:ok|okay|so|and|cool|wow|interesting|nice|great)[,!\s]+)?(?:tell me more|more|say more|go on|keep going|continue|and\??|what else|anything else|more please|elaborate|expand(?: on (?:that|it|this))?|tell me more about (?:it|that|this|him|her|them)|more about (?:it|that|this|him|her|them)|go deeper|deeper|more detail|more details|can you say more|what more|tell me about (?:it|that|him|her))[\s?!.]*$/i;
  var WHY_RE = /^(?:(?:but|and|so|ok|okay|hmm|wait)[,\s]+)?(?:why|how|how come|why not|why is that|why did (?:he|she|they|it|god|jesus) (?:do|say) (?:that|it)|why would (?:he|she|they|god) do that|what for|how so|really|is that true|how do (?:you|we) know(?: that)?|when|when was that|when did (?:that|it|this) happen|who said (?:it|that|this)|who wrote (?:it|that|this)|what happened (?:next|then|after that)|what does that teach us|what can i learn from (?:it|that|this))[\s?!.]*$/i;
  var LANG_FU_RE = /^(?:(?:and|ok|okay|so|now|but|what about|how about)[,\s]+)?(?:(?:can you |could you )?(?:show|give|tell)(?: me)? )?(?:it |that |this )?(?:in |the |what(?:'s| is) the |what about the )?(greek|hebrew|original(?: language| text| words?)?|aramaic)(?: word| words| version| text| please| for (?:it|that|this|that word))?(?: please)?[\s?!.]*$|^what(?:'s| is| does) (?:that|this|the|it)(?: word)? (?:mean )?in (greek|hebrew|the original)[\s?!.]*$|^what does (?:that|this|the) word mean in (greek|hebrew)[\s?!.]*$|^show (?:me )?the (greek|hebrew)(?: words?)?[\s?!.]*$/i;
  var WHERE_RE = /^(?:(?:and|so|ok|okay)[,\s]+)?(?:where (?:is|does|do|can i find|would i find|do i find|can i read)(?: that| it| this| she| he| they| her story| his story| their story| the story| about (?:her|him|it|that))?(?: (?:found|come from|say that|said|appear|in the bible|written|happen|mentioned|told))*|which (?:book|chapter|verse)(?: is (?:that|it|this|she|he) in| (?:is|was) that| says that)?|where does it say (?:that|this)|where in the bible(?: is (?:that|this|it))?|what (?:book|chapter|verse) is (?:that|it|this)(?: in)?|where is (?:her|his|their) story)[\s?!.]*$/i;
  var AGAIN_RE = /^(?:(?:can you |could you |please )?(?:say|read|show) (?:that|it) again|again|repeat(?: that| it)?|one more time)[\s?!.]*$/i;
  var WHATABOUT_RE = /^(?:and |ok |okay |so )?(?:what about|how about|and)\s+(.{2,40}?)[\s?!.]*$/i;
  var COUNT_IT_RE = /^how (?:many times|often) (?:is|does|do|was) (?:it|that|that word|this word|the word) (?:in|appear(?: in)?|show up(?: in)?|used(?: in)?|mentioned(?: in)?)(?: the bible| the kjv| scripture)?[\s?!.]*$/i;
  var EXAMPLE_RE = /^(?:(?:can you |could you )?(?:show|give)(?: me)? )?(?:an |another |a )?(?:example|example verse|verse with (?:it|that word))s?[\s?!.]*$|^use (?:it|that|that word) in a (?:sentence|verse)[\s?!.]*$|^where is (?:it|that word) used[\s?!.]*$/i;

  function refBase(st, ctx) {
    var r = st.ref || (ctx && ctx.ref) || "", p = verseParts(r);
    if (!p && st.chap) { var m = /^(.*) (\d+)$/.exec(st.chap); if (m) { var v = L().findByReference(st.chap + ":1")[0]; if (v) p = { b: v.b, c: v.c, v: st.last || 1 }; } }
    if (!p && ctx && ctx.chapterRef) { var v2 = L().findByReference(ctx.chapterRef + ":1")[0]; if (v2) p = { b: v2.b, c: v2.c, v: 1 }; }
    return p;
  }
  function pendingPick(q, pend) {
    var s = String(q || "").toLowerCase(), opts = pend.opts || [];
    var ord = /\b(first|1st|one|1)\b/.test(s) && !/\bjohn\b/.test(s) ? 0 : /\b(second|2nd|two|2|middle)\b/.test(s) ? 1 : /\b(third|3rd|three|3|last)\b/.test(s) ? opts.length - 1 : -1;
    if (/^(the )?(first|second|third|last)( one)?[\s.!?]*$|^[123][\s.!?]*$/.test(s) && ord >= 0 && opts[ord]) return opts[ord];
    var best = null, bs = 0;
    opts.forEach(function (o) { var sc = 0; if (s.indexOf(o[0].toLowerCase()) >= 0) sc += 3; (o[2] || []).forEach(function (k) { if (new RegExp("\\b" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(s)) sc += 2; }); if (sc > bs) { bs = sc; best = o; } });
    return best;
  }
  async function followUp(msg, st, ctx) {
    var s = String(msg || "").trim(), low = s.toLowerCase(), P = PEO;
    if (st.pending && st.pending.opts) {
      var o = pendingPick(s, st.pending);
      if (o) {
        var a = o[1].split(":");
        if (a[0] === "book") return { intent: "book", b: +a[1], why: "clarified" };
        if (a[0] === "person") return { intent: "person", id: a[1], mode: st.pending.mode || (st.pending.rel ? "rel" : "who"), rel: st.pending.rel || "", count: !!st.pending.count, why: "clarified" };
      }
    }
    if (YES_RE.test(s) && st.offer && st.offer.q) return { rewrite: st.offer.q, why: "yes" };
    if (NO_RE.test(s)) {
      if (st.alt && st.alt.length) return { intent: "ref", refs: [verseObj(st.alt[0])].filter(Boolean), why: "not-that-one", alt: st.alt.slice(1), lead: "nextmatch" };
      if (st.offer) return { intent: "chat", chat: "declined", why: "declined" };
    }
    var m;
    if ((m = NAV_VERSE_RE.exec(s))) {
      var p = refBase(st, ctx); if (p) { var v1 = +m[1], v2 = m[2] ? +m[2] : v1, out = []; for (var v = v1; v <= Math.min(v2, v1 + 11); v++) { var x = vAt(p.b, p.c, v); if (x) out.push(x); }
        if (out.length) return { intent: "ref", refs: out, why: "verse-in-chapter" };
        return { intent: "chat", chat: "novs", why: "verse-in-chapter", text: bookName(p.b).replace(/^Psalms$/, "Psalm") + " " + p.c + " only has " + chapLen(p.b, p.c) + " verses, so there's no verse " + v1 + " there." }; }
    }
    if (NEXT_RE.test(s) || PREV_RE.test(s)) {
      var pb = refBase(st, ctx); if (pb) {
        var back = PREV_RE.test(s), from = back ? (st.refStart ? verseParts(st.refStart).v : pb.v) - 1 : (st.refEnd ? verseParts(st.refEnd).v : (st.last || pb.v)) + 1, n = !back && (st.kind === "chapter" || /few|verses/.test(low)) ? 5 : 1, list = [], c = pb.c;
        if (from < 1 && c > 1) { c--; from = chapLen(pb.b, c); }
        if (!back && from > chapLen(pb.b, c)) { if (vAt(pb.b, c + 1, 1)) { c++; from = 1; } else return { intent: "chat", chat: "end", why: "next", text: "That's the last verse of " + bookName(pb.b).replace(/^Psalms$/, "Psalm") + ". Want to start another book?" }; }
        for (var k = 0; k < n; k++) { var y = vAt(pb.b, c, from + k); if (y) list.push(y); }
        if (list.length) return { intent: "ref", refs: list, why: back ? "previous" : "next" };
      }
    }
    if ((m = CHAPN_RE.exec(s)) || CHAP_RE.test(s)) {
      var pc = refBase(st, ctx); if (pc) { var cn = m ? +m[1] : pc.c, f = vAt(pc.b, cn, 1); if (f) return { intent: "ref", refs: [f], chapterOnly: true, why: "chapter" }; }
    }
    if (AGAIN_RE.test(s) && st.q) return { rewrite: st.q, why: "again" };
    if ((m = LANG_FU_RE.exec(s))) {
      var lw = String(m[1] || m[2] || m[3] || m[4] || "").toLowerCase(), lang = /greek/.test(lw) ? "G" : /hebrew|aramaic/.test(lw) ? "H" : "";
      if (st.kind === "word" && st.word) return { intent: "define", term: st.word, lang: lang || st.lang || "G", why: "lang-of-word" };
      var pl = refBase(st, ctx); if (pl) { var vv = vAt(pl.b, pl.c, pl.v); if (vv) return { intent: "original", ref: vv, lang: lang || (vv.b < 39 ? "H" : "G"), verseGiven: true, why: "lang-of-verse" }; }
      return { intent: "original", needRef: true, why: "lang-no-verse" };
    }
    if (COUNT_IT_RE.test(s) && st.word) return { intent: "fact", fact: "count", word: st.word, why: "count-it" };
    if (EXAMPLE_RE.test(s) && st.word) return { intent: "more", kind: "word", why: "example" };
    if (SIMPLE_RE.test(s) && s.split(/\s+/).length <= 9 && (st.q || st.ref)) return { intent: "simple", why: "simpler" };
    if (EXPLAIN_RE.test(s)) {
      if (/\bchapter\b/i.test(s)) { var chq = (ctx && ctx.chapterRef) || st.chap || ""; if (chq) return { rewrite: "explain " + chq, why: "explain-chapter" }; }
      if (st.kind === "word" && st.word) return { intent: "simple", why: "explain-word" };
      if (st.kind === "person" && st.person) return { intent: "person", id: st.person, mode: "more", why: "explain-person" };
      if (st.kind === "topic" && st.q) return { intent: "simple", why: "explain-topic" };
      var pe = refBase(st, ctx); if (pe) { var ve = vAt(pe.b, pe.c, st.refStart ? verseParts(st.refStart).v : pe.v), vend = st.refEnd ? verseParts(st.refEnd) : null; if (ve) return { intent: "explain", ref: ve, end: vend && vend.c === ve.c ? vend.v : ve.v, why: "explain-verse" }; }
      return { intent: "clarify", text: "Happy to explain! Which verse or word do you mean? You can tap a verse in the reader, or tell me a reference like " + q("Romans 8:28") + ".", why: "explain-what" };
    }
    if (MORE_RE.test(s)) return { intent: "more", kind: st.kind || "", why: "more" };
    if (WHERE_RE.test(s) && (st.kind || st.q)) return { intent: "where", why: "where" };
    if (WHY_RE.test(s) && (st.q || st.ref || st.person)) return { intent: "ask", fu: true, why: "short-followup" };
    if ((m = WHATABOUT_RE.exec(s)) && st.q && !L().findByReference(s).length) {
      var X = m[1].replace(/^(the |a )/i, "").trim(), nm = P ? namesIn(X, P) : [];
      if ((st.intent === "define" || st.kind === "word") && X.split(/\s+/).length <= 3 && !nm.length) return { intent: "define", term: X, lang: st.intent === "define" ? st.lang || "" : "", why: "what-about-word" };
      if (nm.length && st.rel && st.person) return { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "rel", rel: st.rel, why: "what-about-person" };
      if (nm.length) return { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "who", why: "what-about-person" };
      if (st.qtype === "compare") return null;
      return { rewrite: st.intent === "search" ? "verses about " + X : "tell me about " + X, why: "what-about" };
    }
    return null;
  }
  function resolvePronouns(q, st, P) {
    if (!P || !(st.person || st.person2)) return q;
    if (namesIn(q, P).length) return q;
    var cand = [st.person, st.person2].map(function (id) { return id && P.byId[id]; }).filter(Boolean);
    var male = cand.filter(function (p) { return p.g !== "f"; })[0], fem = cand.filter(function (p) { return p.g === "f"; })[0];
    var NOUNSTOP = "(?!(?:to|for|and|or|at|in|on|with|from|by|about|so|because|when|that|the|a|an|is|was|go|do|did|say|said)\\b)";
    var s = String(q);
    if (fem) s = s.replace(new RegExp("\\bher\\b(?=\\s+" + NOUNSTOP + "[a-z])", "gi"), poss(shortName(fem))).replace(/\b(she|her|hers)\b/gi, shortName(fem));
    if (male) s = s.replace(new RegExp("\\bhis\\b(?=\\s+" + NOUNSTOP + "[a-z])", "gi"), poss(shortName(male))).replace(/\b(he|him|his)\b/gi, shortName(male));
    return s;
  }

  var RELW = { husband: "husband", hubby: "husband", wife: "wife", wives: "wife", spouse: "spouse", married: "spouse", marry: "spouse", father: "father", dad: "father", daddy: "father", mother: "mother", mom: "mother", mum: "mother", parents: "parents", parent: "parents", son: "son", sons: "son", daughter: "daughter", daughters: "daughter", children: "children", kids: "children", child: "children", brother: "brother", brothers: "brother", brethren: "brother", sister: "sister", sisters: "sister", siblings: "siblings", grandfather: "grandfather", grandmother: "grandmother", grandson: "grandson", cousin: "cousin", uncle: "uncle", nephew: "nephew", family: "family", "mother-in-law": "mother-in-law", "father-in-law": "father-in-law", "daughter-in-law": "daughter-in-law", "sister-in-law": "sister-in-law", "great-grandson": "great-grandson", "great-grandmother": "great-grandmother", "great-grandfather": "great-grandfather", granddaughter: "granddaughter", grandsons: "grandson", granddaughters: "granddaughter", grandchildren: "grandchildren", grandkids: "grandchildren", grandparents: "grandparents", aunt: "aunt", niece: "niece", nephews: "nephew", nieces: "niece", uncles: "uncle", aunts: "aunt", "son-in-law": "son-in-law", "brother-in-law": "brother-in-law", "in-laws": "in-laws", husbands: "husband" };
  var REL_ALT = "great-grandmother|great-grandfather|daughter-in-law|great-grandson|granddaughters?|brother-in-law|mother-in-law|father-in-law|sister-in-law|grandchildren|grandparents|grandfather|grandmother|son-in-law|daughters?|grandsons|grandkids|children|brothers?|brethren|siblings|grandson|husbands|husband|parents?|sisters?|nephews|in-laws|spouse|father|mother|cousin|nephew|family|nieces?|uncles|hubby|wives|daddy|child|uncle|aunts?|wife|sons?|kids|dad|mom|mum";
  function relQuestion(q) {
    var s = " " + String(q || "").toLowerCase().replace(/[?!.]+/g, " ").replace(/\b(mother|father|daughter|sister|son|brother) in law\b/g, "$1-in-law").replace(/\bgreat grand/g, "great-grand").replace(/\u2019/g, "'") + " ", m;
    if ((m = new RegExp("\\b([a-z][a-z -]*?)'s?\\s+(" + REL_ALT + ")\\b").exec(s))) return { name: m[1].replace(/^.*\b(?:was|is|were|are|who|what|did|does|named|called|of|about)\s+/, "").trim(), rel: RELW[m[2]] };
    if ((m = new RegExp("\\b(" + REL_ALT + ")\\s+of\\s+([a-z][a-z -]*?)\\s*$").exec(s))) return { name: m[2].replace(/^(the|king|queen|prophet)\s+/, "").trim(), rel: RELW[m[1]] };
    if ((m = /\bwho did ([a-z][a-z -]*?) marry\b/.exec(s)) || (m = /\bwho (?:was|is) ([a-z][a-z -]*?) married to\b/.exec(s)) || (m = /\bwho married ([a-z][a-z -]*?)\s*$/.exec(s)) || (m = /\b(?:was|is) ([a-z][a-z -]*?) (?:ever )?married\b/.exec(s))) return { name: m[1].trim(), rel: "spouse" };
    if ((m = /\bdid ([a-z][a-z -]*?) have (?:any )?(kids|children|sons|daughters|brothers|sisters|a wife|a husband)\b/.exec(s))) return { name: m[1].trim(), rel: RELW[m[2].replace(/^a /, "")] };
    return null;
  }
  var DEATH_Q = /^(?:(?:and|so|but|ok|okay|wait)[,\s]+)?(?:did|does|has|had|was|is)\s+([a-z][a-z' .-]{1,40}?)\s+(?:ever\s+|also\s+|really\s+|actually\s+)?(?:die|died|dies|dead|pass away|passed away|get killed|killed)\b|^(?:(?:and|so|but)[,\s]+)?(?:how|when|where|why)\s+(?:did|does)\s+([a-z][a-z' .-]{1,40}?)\s+die\b|^what happened to\s+([a-z][a-z' .-]{1,30}?)\s+in the end\b/i;
  var COUNT_Q = /^(?:(?:and|so|ok|okay)[,\s]+)?how many\s+(sons|daughters|children|kids|brothers|sisters|wives|husbands|grandsons|grandchildren|siblings)\s+(?:did|does|had|has|do)\s+([a-z][a-z' .-]{1,40}?)\s*(?:have|had|has|got)?(?: in the bible)?[\s?!.]*$/i;
  var WHO_RE = /^(?:(?:and|so|ok|okay)[,\s]+)?(?:who (?:was|is|were)|tell me (?:about|who)|tell me who (?:was|is)|what do you know about|what can you tell me about|who's|whos|info on|about|teach me about)\s+(?:the\s+)?([a-z][a-z' -]{1,40}?)(?:\s+in the bible)?[\s?!.]*$/i;
  var PICKED_OTHERS = 0;
  function pickPerson(P, ids, rel, ctxq, st, key) {
    PICKED_OTHERS = 0;
    if (!ids || !ids.length) return null;
    if (ids.length === 1) return P.byId[ids[0]];
    var cands = ids.map(function (id) { return P.byId[id]; }).filter(Boolean);
    if (rel) { var w = cands.filter(function (p) { return relItems(p, rel).length; }); if (w.length === 1) return w[0]; if (w.length > 1) { cands = w; var wc = w.filter(function (p) { return !/_\d+$/.test(p.id); }); if (wc.length === 1 && !(st && (st.person || st.person2) && cands.some(function (p) { return p.id === st.person || p.id === st.person2; }))) return wc[0]; } }
    if (st) {
      var cur = [st.person, st.person2].filter(Boolean);
      var hit = cands.filter(function (p) { return cur.indexOf(p.id) >= 0; }); if (hit.length === 1) return hit[0];
      var kin = cands.filter(function (p) { return cur.some(function (c) { var o = P.byId[c]; return o && Object.keys(o.rel || {}).some(function (k) { return o.rel[k].some(function (x) { return x[2] === p.id; }); }); }); });
      if (kin.length === 1) return kin[0];
    }
    if (ctxq) {
      var words = String(ctxq).toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(function (x) { return x.length > 3 && x !== key && !RELW[x] && !/^(what|when|where|which|about|tell|there|their|they|this|that|with|from|have|were|does|bible|person|people|many|much|happened|alive|dead|died|born|whose|grandparents|grandchildren)$/.test(x); });
      if (words.length) {
        var scored = cands.map(function (p) {
          var hay = [p.t || "", p.who || "", p.e || "", p.book || ""].concat(Object.keys(p.rel || {}).map(function (k) { return p.rel[k].map(function (x) { return x[0]; }).join(" "); })).join(" ").toLowerCase();
          return { p: p, s: words.filter(function (x) { return new RegExp("\\b" + x).test(hay); }).length };
        }).sort(function (a, b) { return b.s - a.s; });
        if (scored[0].s > 0 && scored[0].s > scored[1].s) return scored[0].p;
      }
    }
    if (key && P.amb[key]) return null;
    var core = cands.filter(function (p) { return !/_\d+$/.test(p.id); });
    if (core.length === 1) { PICKED_OTHERS = cands.length - 1; return core[0]; }
    var byVc = cands.slice().sort(function (a, b) { return (b.vc || 0) - (a.vc || 0); });
    if ((byVc[0].vc || 0) >= 20 && (byVc[0].vc || 0) >= 8 * Math.max(1, byVc[1].vc || 0)) { PICKED_OTHERS = cands.length - 1; return byVc[0]; }
    return null;
  }
  var DERIVED = { grandfather: [["father", "mother"], ["father"]], grandmother: [["father", "mother"], ["mother"]], grandparents: [["father", "mother"], ["father", "mother"]],
    grandson: [["son", "daughter"], ["son"]], granddaughter: [["son", "daughter"], ["daughter"]], grandchildren: [["son", "daughter"], ["son", "daughter"]],
    uncle: [["father", "mother"], ["brother"]], aunt: [["father", "mother"], ["sister"]], nephew: [["brother", "sister"], ["son"]], niece: [["brother", "sister"], ["daughter"]] };
  function relItems(p, rel) {
    var R = p.rel || {}, keys = { spouse: ["husband", "wife"], parents: ["father", "earthly father", "mother"], children: ["son", "daughter"], siblings: ["brother", "sister"], family: ["husband", "wife", "father", "earthly father", "mother", "son", "daughter", "brother", "sister"], father: ["father", "earthly father"], "in-laws": ["father-in-law", "mother-in-law", "brother-in-law", "sister-in-law", "son-in-law", "daughter-in-law"], grandparents: ["grandfather", "grandmother"], grandchildren: ["grandson", "granddaughter"] }[rel] || [rel], out = [], seen = {};
    keys.forEach(function (k) { (R[k] || []).forEach(function (x) { if (seen[x[0]]) return; seen[x[0]] = 1; out.push({ kind: k, name: x[0], ref: x[1], id: x[2] || "" }); }); });
    var dv = DERIVED[rel] || (rel === "grandparents" ? DERIVED.grandparents : null);
    if (!out.length && dv && PEO) {
      keys = dv[1];
      dv[0].forEach(function (k1) { (R[k1] || []).forEach(function (x) { var mid = x[2] && PEO.byId[x[2]]; if (!mid) return;
        dv[1].forEach(function (k2) { (mid.rel[k2] || []).forEach(function (y) { if (y[2] === p.id || seen[y[0]]) return; seen[y[0]] = 1;
          var kind = { grandparents: k2 === "father" ? "grandfather" : "grandmother", grandchildren: k2 === "son" ? "grandson" : "granddaughter" }[rel] || rel;
          out.push({ kind: kind, name: y[0], ref: y[1] || x[1], id: y[2] || "", via: mid.n }); }); }); }); });
    }
    return out;
  }
  function describe(p) { return p.who || (p.e ? p.e.replace(/\.$/, "") : "") || "a person named in " + (p.book ? "the book of " + p.book : "the Bible"); }
  function deathLine(p, quiet) {
    if (p.dn) return p.dn;
    if (p.d) return "The Bible records " + poss(shortName(p)) + " death (" + niceRef(p.d) + ").";
    if (quiet) return "";
    return "The Bible does not record " + poss(shortName(p)) + " death" + (p.l ? "; the last verse that names " + pr(p, "obj") + " is " + niceRef(p.l) : "") + ".";
  }
  var DEATHQ_RE = /\b(die|died|dies|dying|dead|death|alive|live|lived|living|kill|killed|happened|survive|survived|widow|end)\b/i;
  function personFacts(p, q) {
    var dq = DEATHQ_RE.test(q || "");
    var t = shortName(p) + (p.t && p.t !== p.n ? " (" + p.t + ")" : "") + ": " + describe(p) + ". " + (dq ? deathLine(p, true) : "") + (p.book ? " Main story: the book of " + p.book + "." : "");
    var order = ["father", "earthly father", "mother", "husband", "wife", "son", "daughter", "brother", "sister", "mother-in-law", "father-in-law", "daughter-in-law", "son-in-law"];
    Object.keys(p.rel || {}).sort(function (a, b) { var x = order.indexOf(a), y = order.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); }).slice(0, 7).forEach(function (k) {
      var xs = p.rel[k].slice(0, 6);
      t += " " + cap(k) + ": " + xs.map(function (x) { var o = x[2] && PEO && PEO.byId[x[2]]; return x[0] + " (" + niceRef(x[1]) + (dq && o && o.d ? "; died, " + niceRef(o.d) : "") + ")"; }).join(", ") + (p.rel[k].length > 6 ? " and " + (p.rel[k].length - 6) + " more" : "") + ".";
    });
    return t;
  }
  function quoteShort(v, max) { var t = v.text; if (t.length <= (max || 220)) return q(t); var cut = t.slice(0, max || 220).replace(/[,;:]?\s+\S*$/, ""); return q(cut + "\u2026"); }
  async function answerPerson(r, st) {
    var P = await people(), p = r.id ? P.byId[r.id] : pickPerson(P, r.ids || [], r.rel, r.q || r.orig, st, r.key), mode = r.mode || "who", others = r.id ? 0 : PICKED_OTHERS;
    if (!p && r.ids && r.ids.length > 1) {
      var am = P.amb[r.key] || null, top = r.ids.map(function (id) { return P.byId[id]; }).filter(Boolean).sort(function (a, b) { return (b.vc || 0) - (a.vc || 0); });
      var STOPW = /^(the|of|son|daughter|wife|husband|father|mother|and)$/;
      var opts = top.slice(0, 4).map(function (x) { var lab = x.t || x.n; return [lab, "person:" + x.id, lab.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(function (w) { return w && w !== r.key && !STOPW.test(w); }).concat(x.book ? [x.book.toLowerCase()] : [])]; });
      if (am) opts = am.opts.filter(function (o) { return /^person:/.test(o[1]); });
      var more = !am && top.length > 4 ? " (There are " + top.length + " people named " + cap(r.key) + " in the Bible; these are the best known.)" : "";
      return { text: (am && !/book/.test(am.opts.map(function (o) { return o[1]; }).join(" ")) ? am.q : "Which " + cap(r.key) + " do you mean: " + joinOr(opts.map(function (o) { return o[0]; })) + "?") + more, refs: [], pending: { opts: opts, rel: mode === "rel" ? r.rel : "", mode: mode, count: !!r.count }, suggest: opts.slice(0, 3).map(function (o) { return o[0]; }), focus: {} };
    }
    if (!p) return null;
    var N = shortName(p), refs = [], t = "", offer = null, sug = [], focus = { kind: "person", person: p.id };
    var alsoNote = others ? " (There " + (others === 1 ? "is one other person" : "are " + numWord(others) + " other people") + " named " + N + " in the Bible, if you meant someone else.)" : "";
    if (mode === "death" && r.relOf) {
      var ri = relItems(p, r.relOf), rp = ri[0] && ri[0].id && P.byId[ri[0].id];
      if (rp) { p = rp; N = shortName(p); focus = { kind: "person", person: p.id }; others = 0; alsoNote = ""; }
    }
    if (mode === "death") {
      var dv = p.d ? verseObj(p.d) : null, ask = String(r.q || "").toLowerCase(), how = /^how\b/.test(ask), when = /^when\b/.test(ask), where = /^where\b/.test(ask);
      if (p.d || (p.dn && !/^(The Bible does not|He did not|She did not|Her death is not|His death is not)/.test(p.dn))) {
        t = (how || when || where ? "" : "Yes. ") + (p.dn && !/^Her death is not|^His death is not/.test(p.dn) ? p.dn : "The Bible records " + poss(N) + " death in " + niceRef(p.d) + ".");
        if (dv) { t += " " + niceRef(dv.ref) + " says, " + quoteShort(dv, 220); refs.push(dv); }
        if (when && !/year|old|age/i.test(t)) t += "\n\nThe Bible doesn't give a calendar date for it.";
      } else {
        t = (p.dn ? (/^(He|She) did not/.test(p.dn) ? "No. " : "") + p.dn : (how || when || where ? "The Bible doesn't say " + (how ? "how" : when ? "when" : "where") + " " + N + " died; it doesn't record " + pr(p, "pos") + " death." : "The Bible doesn't record " + poss(N) + " death, so it never says " + pr(p, "sub") + " died."));
        var gone = [];
        Object.keys(p.rel || {}).forEach(function (k) { if (!/^(husband|wife|son|daughter|father|mother|brother|sister)$/.test(k)) return; p.rel[k].forEach(function (x) { var o = x[2] && P.byId[x[2]]; if (o && o.d && gone.length < 4) gone.push({ k: k, n: x[0], d: o.d }); }); });
        if (gone.length && !p.dn) {
          var byRef = {}; gone.forEach(function (g) { (byRef[g.d] = byRef[g.d] || []).push(g); });
          t += " What it does record: " + Object.keys(byRef).map(function (d) { var gs = byRef[d], k = gs[0].k; return pr(p, "pos") + " " + (gs.length > 1 ? (k === "son" ? "sons" : k === "daughter" ? "daughters" : k + "s") : k) + " " + joinAnd(gs.map(function (g) { return g.n; })) + " died (" + niceRef(d) + ")"; }).join(", and ") + ".";
          var dv2 = verseObj(gone[0].d); if (dv2) refs.push(dv2);
        }
        var lv = p.l ? verseObj(p.l) : null;
        if (lv && !p.dn) { t += " The last time the Bible mentions " + pr(p, "obj") + " is " + niceRef(lv.ref) + ": " + quoteShort(lv, 200); refs.push(lv); }
        else if (p.dn) { var m3 = /\(([1-3]?\s?[A-Z][a-z]+ \d+:\d+)/.exec(p.dn), v3 = m3 ? verseObj(m3[1]) : null; if (v3) refs.push(v3); }
      }
      focus.cites = refs.map(function (v) { return v.ref; });
      return { text: t + alsoNote, refs: refs.slice(0, 2), focus: focus, suggest: ["Who was " + pr(p, "sub") + "?", "Where is " + pr(p, "pos") + " story?"] };
    }
    if (mode === "rel") {
      var items = relItems(p, r.rel);
      if (!items.length) {
        var relWord = { spouse: "husband or wife", parents: "parents", children: "children", siblings: "brothers or sisters", family: "family" }[r.rel] || r.rel;
        t = "I don't have " + poss(N) + " " + relWord + " in my notes, and I'd rather not guess.";
        await L().ensureKJV(); var hit = L().searchKJV(N + " " + relWord, { k: 8 }).filter(function (v) { return new RegExp("\\b" + N.split(" ")[0] + "\\b").test(v.text); })[0];
        if (hit) { var hv = verseObj(hit.ref); t += " The closest verse I found is " + niceRef(hv.ref) + ": " + quoteShort(hv) + ""; refs.push(hv); }
        return { text: t, refs: refs, focus: focus, suggest: ["Who was " + pr(p, "sub") + "?"] };
      }
      var byKind = {}; items.forEach(function (x) { (byKind[x.kind] = byKind[x.kind] || []).push(x); });
      var parts = [];
      Object.keys(byKind).forEach(function (k, ki) {
        var xs = byKind[k], label = k.replace("earthly father", "earthly father");
        var inlaw = /-in-law$/.test(k);
        if (xs.length === 1 || ((k === "husband" || k === "wife") && !r.count) || inlaw) {
          var main = xs[0], mv = verseObj(main.ref), via = main.via ? " (through " + main.via + ")" : "";
          if (ki === 0) { parts.push(poss(N) + " " + label + " was " + main.name + via + (mv ? ". " + niceRef(mv.ref) + " says, " + quoteShort(mv, 180) : " (" + niceRef(main.ref) + ").")); if (mv) refs.push(mv); }
          else parts.push(cap(pr(p, "pos")) + " " + label + " was " + main.name + via + " (" + niceRef(main.ref) + ").");
          if (xs.length > 1) parts.push(inlaw ? joinAnd(xs.slice(1).map(function (x) { return x.name + " (" + niceRef(x.ref) + ")"; })) + (xs.length > 2 ? " were also " : " was also ") + pr(p, "pos") + " " + label + (xs.length > 2 ? "s" : "") + ", through another marriage."
            : cap(pr(p, "sub")) + " was also married to " + joinAnd(xs.slice(1).map(function (x) { return x.name + " (" + niceRef(x.ref) + ")"; })) + ".");
        } else {
          var rs = xs.map(function (x) { return x.ref; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
          var vias = xs.filter(function (x) { return x.via; }).map(function (x) { return x.via; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
          parts.push((ki === 0 ? N : cap(pr(p, "sub"))) + " had " + numWord(xs.length) + " " + (xs.length === 1 ? label : label === "wife" ? "wives" : /-in-law$/.test(label) ? label.replace(/^(\w+)/, "$1s") : label + "s") + (r.count ? ": " : " named in my notes: ") + joinAnd(xs.map(function (x) { return x.name; })) + (vias.length ? " (through " + joinAnd(vias) + ")" : "") + " (" + rs.slice(0, 4).map(niceRef).join("; ") + (rs.length > 4 ? " \u2026" : "") + ").");
          if (ki === 0) { var fv = verseObj(rs[0]); if (fv) refs.push(fv); }
        }
      });
      if (r.rel === "parents") {
        if (!byKind.mother) parts.push("The Bible doesn't name " + pr(p, "pos") + " mother.");
        if (!byKind.father && !byKind["earthly father"]) parts.push("The Bible doesn't name " + pr(p, "pos") + " father.");
      }
      if (/\b(die|died|dead|happened|death)\b/i.test(r.q || "")) {
        var gone2 = items.filter(function (x) { var o = x.id && P.byId[x.id]; return o && o.d; }).map(function (x) { return x.name + " died (" + niceRef(P.byId[x.id].d) + ")"; });
        var alive = items.filter(function (x) { var o = x.id && P.byId[x.id]; return o && !o.d; }).map(function (x) { return x.name; });
        if (gone2.length) parts.push("What happened to them: " + joinAnd(gone2) + "." + (alive.length ? " The Bible doesn't record the death of " + joinAnd(alive) + "." : ""));
      }
      t = parts.join(" ");
      var other = items[0] && P.names[items[0].name.toLowerCase()];
      if (other && other.length === 1 && P.byId[other[0]]) { focus.person = p.id; focus.person2 = other[0]; var o2 = P.byId[other[0]]; sug.push("Who was " + shortName(o2) + "?"); offer = { q: "who was " + shortName(o2), text: "Want to know more about " + shortName(o2) + "?" }; }
      focus.rel = r.rel; focus.cites = refs.map(function (v) { return v.ref; });
      sug.push("Where is that in the Bible?");
      return { text: t, refs: refs, focus: focus, offer: offer, suggest: sug };
    }
    if (mode === "where") {
      var bi = BOOKNAMES ? BOOKNAMES.indexOf(p.book) : -1; if (bi < 0) { bookName(0); bi = BOOKNAMES.indexOf(p.book); }
      var cc = bi >= 0 ? chapCount(bi) : 0;
      t = poss(N) + " story is in the book of " + p.book + (cc ? ", which has " + cc + " chapter" + (cc === 1 ? "" : "s") : "") + ". Good places to start: " + joinAnd(p.refs.slice(0, 3).map(niceRef)) + ".";
      p.refs.slice(0, 2).forEach(function (x) { var v = verseObj(x); if (v) refs.push(v); });
      offer = { q: p.book + " " + (verseParts(p.refs[0]) && bookName(verseParts(p.refs[0]).b) === p.book ? verseParts(p.refs[0]).c : 1), text: "Want me to read it with you?" };
      t += " " + offer.text;
      return { text: t, refs: refs, focus: focus, offer: offer, suggest: ["Read " + niceRef(p.refs[0]), "Tell me more"] };
    }
    if (mode === "more") {
      var rk = Object.keys(p.rel || {}), bits = rk.slice(0, 4).map(function (k) { return k + " " + joinAnd(p.rel[k].slice(0, 4).map(function (x) { return x[0]; })); });
      t = "Here's a bit more about " + N + ". " + (bits.length ? cap(pr(p, "pos")) + " family in my notes: " + bits.join("; ") + ". " : "");
      var more = p.refs.slice(1, 3).map(function (x) { return verseObj(x); }).filter(Boolean);
      if (more.length) { t += "Two verses worth reading:\n\n" + more.map(function (v) { return niceRef(v.ref) + ": " + quoteShort(v, 200); }).join("\n\n"); refs = more; }
      return { text: t, refs: refs, focus: focus, suggest: ["Where is " + pr(p, "pos") + " story?"] };
    }
    var kv = verseObj(p.refs[0]);
    t = N + " was " + describe(p) + "." + (p.book ? " " + cap(pr(p, "pos")) + ((p.vc || 9) < 5 ? " name appears in the book of " : " story is told in the book of ") + p.book + "." : "");
    if (p.e && p.who) t += " Easton's Bible Dictionary (1897) says: " + q(p.e);
    if (p.d && (p.vc || 0) >= 5) { var dl = verseObj(p.d); if (dl && dl.ref !== (kv && kv.ref)) t += " The Bible records " + pr(p, "pos") + " death in " + niceRef(dl.ref) + "."; }
    t += alsoNote;
    if (kv) { t += "\n\nA verse to know: " + niceRef(kv.ref) + ", " + quoteShort(kv, 240); refs.push(kv); }
    var firstRel = ["husband", "wife", "father", "mother", "son"].filter(function (k) { return p.rel && p.rel[k]; })[0];
    if (firstRel) { var rq = "who was " + poss(N) + " " + firstRel; offer = { q: rq, text: { husband: "Want to hear who " + pr(p, "sub") + " married?", wife: "Want to know who " + pr(p, "sub") + " married?", father: "Want to know who " + pr(p, "pos") + " father was?", mother: "Want to know who " + pr(p, "pos") + " mother was?", son: "Want to know about " + pr(p, "pos") + " children?" }[firstRel] }; sug.push("Who was " + pr(p, "pos") + " " + firstRel + "?"); }
    sug.push("Where is " + pr(p, "pos") + " story?"); sug.push("Tell me more");
    focus.cites = kv ? [kv.ref] : [];
    return { text: t + (offer && (st.turns || 0) % 4 < 2 ? "\n\n" + offer.text : ""), refs: refs, focus: focus, offer: offer, suggest: sug.slice(0, 3) };
  }
  var RINV = { husband: ["wife"], wife: ["husband"], father: ["son", "daughter"], mother: ["son", "daughter"], son: ["father", "mother"], daughter: ["father", "mother"], brother: ["brother", "sister"], sister: ["brother", "sister"], "mother-in-law": ["daughter-in-law", "son-in-law"], "daughter-in-law": ["mother-in-law", "father-in-law"], "father-in-law": ["son-in-law", "daughter-in-law"], "son-in-law": ["father-in-law", "mother-in-law"], "brother-in-law": ["brother-in-law", "sister-in-law"], "sister-in-law": ["sister-in-law", "brother-in-law"], grandmother: ["grandson", "granddaughter"], grandfather: ["grandson", "granddaughter"], grandson: ["grandmother", "grandfather"], granddaughter: ["grandmother", "grandfather"], "great-grandmother": ["great-grandson", "great-granddaughter"], "great-grandfather": ["great-grandson", "great-granddaughter"], "great-grandson": ["great-grandmother", "great-grandfather"], "great-granddaughter": ["great-grandmother", "great-grandfather"], cousin: ["cousin"] };
  var EDGES = null;
  function edges(P) {
    if (EDGES) return EDGES; var E = new Set(), inv = new Set(), nm = {}, kinds = {};
    var first = function (x) { return String(x || "").toLowerCase().split(" ")[0]; };
    var put = function (o, k, sj) { E.add(o + "|" + k + "|" + sj); inv.add(o); inv.add(sj); kinds[k] = 1; };
    P.list.forEach(function (p) { var subj = [p.n].concat(p.aka, p.kjv).map(first); subj.forEach(function (x) { nm[x] = 1; });
      Object.keys(p.rel || {}).forEach(function (k) { var kk = k.replace(/^earthly /, ""); p.rel[k].forEach(function (x) { var o = first(x[0]); nm[o] = 1; subj.forEach(function (sj) { put(o, kk, sj); });
        if (x[2] && (kk === "father" || kk === "mother")) { var par = P.byId[x[2]]; if (par) ["father", "mother"].forEach(function (k2) { (par.rel[k2] || []).forEach(function (y) { subj.forEach(function (sj) { put(first(y[0]), k2 === "father" ? "grandfather" : "grandmother", sj); });
          var gp = y[2] && P.byId[y[2]]; if (gp) ["father", "mother"].forEach(function (k3) { (gp.rel[k3] || []).forEach(function (z) { subj.forEach(function (sj) { put(first(z[0]), k3 === "father" ? "great-grandfather" : "great-grandmother", sj); }); }); }); }); }); }
      }); }); });
    EDGES = { E: E, inv: inv, names: nm, kinds: kinds }; return EDGES;
  }
  function supported(P, a, r, b) { var X = edges(P), E = X.E; if (E.has(a + "|" + r + "|" + b)) return true; if ((RINV[r] || []).some(function (k) { return E.has(b + "|" + k + "|" + a); })) return true; return r === "spouse" && (E.has(a + "|husband|" + b) || E.has(a + "|wife|" + b) || E.has(b + "|husband|" + a) || E.has(b + "|wife|" + a)); }
  function genderOk(P, a, r) { var ids = P.names[a] || []; if (ids.length !== 1) return true; var g = P.byId[ids[0]].g; return !(g === "f" && /^(father|husband|son|brother|grandfather|grandson)$/.test(r)) && !(g === "m" && /^(mother|wife|daughter|sister|grandmother|mother-in-law|daughter-in-law)$/.test(r)); }
  function involved(P, a) { return edges(P).inv.has(a); }
  function factGuard(text, P) {
    if (!P) return { text: text, dropped: 0 };
    var EN = edges(P).names, dropped = 0, RW = /\b(great-grandmother|great-grandfather|great-grandson|great-granddaughter|mother-in-law|daughter-in-law|son-in-law|father-in-law|sister-in-law|brother-in-law|husband|wife|father|mother|son|daughter|brother|sister|grandmother|grandfather|grandson|cousin|married|marry|marries)\b/gi;
    var sents = String(text).match(/[^.!?\n]+(?:[.!?]+["\u201d\u2019)]*|$)\s*|\n+/g) || [String(text)];
    var keep = sents.filter(function (sn) {
      var low = sn.replace(/\b(mother|daughter|father|son|sister|brother) in law\b/gi, "$1-in-law").replace(/\bgreat[ -]grand/gi, "great-grand"), rels = [], m; RW.lastIndex = 0;
      while ((m = RW.exec(low))) { var w = m[1].toLowerCase(); rels.push(/^marr/.test(w) ? "spouse" : w); }
      if (!rels.length) return true;
      var names = (low.match(/\b[A-Z][a-z]+\b/g) || []).map(function (x) { return x.toLowerCase(); }).filter(function (x, i, a) { return EN[x] && a.indexOf(x) === i; });
      if (names.length < 2) return true;
      var bad = rels.filter(function (r) { return r !== "spouse" || true; }).some(function (r) {
        var anyKnown = false, ok = false; if (r !== "spouse" && !edges(P).kinds[r] && !(RINV[r] || []).some(function (k) { return edges(P).kinds[k]; })) return false;
        names.forEach(function (a) { names.forEach(function (b) { if (a === b) return; if (involved(P, a) && involved(P, b)) anyKnown = true; if (supported(P, a, r, b) && genderOk(P, a, r)) ok = true; }); });
        return anyKnown && !ok;
      });
      if (bad) dropped++; return !bad;
    });
    return { text: keep.join("").replace(/[ \t]+\n/g, "\n").trim(), dropped: dropped };
  }

  var FACTS = [
    [/how many books (?:are )?(?:there )?in the old testament|how many old testament books/, "The Old Testament has 39 books, from Genesis to Malachi.", []],
    [/how many books (?:are )?(?:there )?in the new testament|how many new testament books/, "The New Testament has 27 books, from Matthew to Revelation.", []],
    [/how many books (?:are )?(?:there )?in the (?:whole |entire )?bible|how many books (?:does|do) the bible have|how many books are there\b/, "The Bible has 66 books: 39 in the Old Testament and 27 in the New Testament.", []],
    [/how many (?:disciples|apostles)/, "Jesus chose twelve apostles. Matthew 10:2\u20134 names them: Simon Peter, Andrew, James and John (the sons of Zebedee), Philip, Bartholomew, Thomas, Matthew, James the son of Alphaeus, Lebbaeus Thaddaeus, Simon the Canaanite and Judas Iscariot.", ["Matthew 10:2"]],
    [/how many commandments/, "There are ten. Exodus 34:28 calls them \u201cthe ten commandments,\u201d and you can read them all in Exodus 20:3\u201317.", ["Exodus 34:28"]],
    [/how many tribes/, "Israel had twelve tribes, named after the sons of Jacob (Genesis 49:28).", ["Genesis 49:28"]],
    [/how many fruits? of the spirit|how many (?:are there in the )?fruit of the spirit/, "Galatians 5:22\u201323 names nine: love, joy, peace, longsuffering, gentleness, goodness, faith, meekness and temperance.", ["Galatians 5:22"]],
    [/how many days (?:did it take|of creation|did god (?:take to )?create|to create)/, "Genesis 1 describes six days of creation, and on the seventh day God rested (Genesis 2:2).", ["Genesis 2:2"]],
    [/how many verses (?:are )?(?:there )?in the (?:whole |entire )?bible/, "The King James Bible has 31,102 verses.", []],
    [/how many chapters (?:are )?(?:there )?in the (?:whole |entire )?bible/, "The King James Bible has 1,189 chapters.", []],
    [/how (?:old|long) did methuselah live|how old was methuselah/, "Methuselah lived 969 years, the longest life in the Bible (Genesis 5:27).", ["Genesis 5:27"]],
    [/how (?:old|long) did adam live|how old was adam/, "Adam lived 930 years (Genesis 5:5).", ["Genesis 5:5"]]
  ];
  var LISTS = [
    [/\b(?:list|name|what are|who (?:are|were))\b.*\b(?:12 |twelve )?(?:disciples|apostles)\b/, "Matthew 10:2-4", "Here are the twelve apostles, as Matthew 10:2\u20134 lists them:"],
    [/\b(?:list|name|what are|tell me)\b.*\b(?:10 |ten )?commandments\b/, "Exodus 20:3-17", "Here are the Ten Commandments, from Exodus 20:3\u201317:"],
    [/\b(?:list|name|what are|tell me)\b.*\bfruits? of the spirit\b/, "Galatians 5:22-23", "Here's the fruit of the Spirit, from Galatians 5:22\u201323:"],
    [/\b(?:list|name|what are|tell me)\b.*\bbeatitudes\b/, "Matthew 5:3-12", "Here are the Beatitudes, from Matthew 5:3\u201312:"],
    [/\b(?:what is|say|tell me|teach me)\b.*\b(?:the )?lord'?s prayer\b|\bour father prayer\b/, "Matthew 6:9-13", "Here's the Lord's Prayer, from Matthew 6:9\u201313:"],
    [/\b(?:list|name|what are)\b.*\bbooks (?:of|in) the (?:bible|old testament|new testament)\b/, "", ""]
  ];
  var ADVICE = [
    [/\bpray|prayer\b/, ["Matthew 6:6", "Matthew 6:9", "Philippians 4:6", "1 Thessalonians 5:17"]],
    [/\bforgiv/, ["Ephesians 4:32", "Matthew 6:14", "Colossians 3:13"]],
    [/\b(?:worr|anxi|stress)/, ["Philippians 4:6", "1 Peter 5:7", "Matthew 6:34"]],
    [/\b(?:afraid|fear|scared)/, ["Isaiah 41:10", "Joshua 1:9", "2 Timothy 1:7"]],
    [/\b(?:saved|salvation|go to heaven|become a christian|be a christian|eternal life)\b/, ["Romans 10:9", "Ephesians 2:8", "John 3:16"]],
    [/\b(?:read the bible|study the bible|bible study)\b/, ["Psalms 119:105", "Joshua 1:8", "2 Timothy 3:16"]],
    [/\btempt/, ["1 Corinthians 10:13", "James 4:7"]],
    [/\b(?:love (?:others|my|people|enemies)|be kind|kindness)\b/, ["John 13:34", "1 Corinthians 13:4", "Matthew 5:44"]],
    [/\b(?:grie|died|death|loss|lost someone)/, ["Matthew 5:4", "Revelation 21:4", "Psalms 34:18"]],
    [/\b(?:faith|trust god|believe)\b/, ["Hebrews 11:1", "Proverbs 3:5", "Hebrews 11:6"]],
    [/\b(?:lonely|alone)\b/, ["Deuteronomy 31:6", "Psalms 34:18", "Matthew 28:20"]]
  ];
  function adviceVerses(q) { var s = String(q || "").toLowerCase(), out = []; ADVICE.forEach(function (a) { if (a[0].test(s)) a[1].forEach(function (r) { var v = verseObj(r); if (v && !out.some(function (x) { return x.ref === v.ref; })) out.push(v); }); }); return out.slice(0, 4); }
  async function scanWord(word, max) {
    var all = L().allVerses ? L().allVerses() : [], re = new RegExp("\\b" + String(word).replace(/[^a-z' -]/gi, "") + "\\b", "gi"), n = 0, verses = [];
    for (var i = 0; i < all.length; i += 6000) {
      for (var j = i; j < Math.min(all.length, i + 6000); j++) { var mm = all[j].text.match(re); if (mm) { n += mm.length; if (verses.length < (max || 400)) verses.push(all[j]); } }
      if (i + 6000 < all.length) await new Promise(function (r) { setTimeout(r, 0); });
    }
    return { count: n, verses: verses };
  }
  function bookIndexOf(name) { bookName(0); var s = String(name || "").toLowerCase().replace(/^the (?:book of |gospel of )?/, "").replace(/^psalm$/, "psalms").trim(); for (var i = 0; i < BOOKNAMES.length; i++) if (BOOKNAMES[i].toLowerCase() === s) return i; var v = L().findByReference(name + " 1:1")[0]; return v ? v.b : -1; }
  async function factAnswer(qs, r) {
    var s = String(qs || "").toLowerCase().replace(/[?!.]+$/, ""), m, word;
    if (r && r.fact === "count") word = r.word;
    else if ((m = /how (?:many times|often) (?:is|does|do|was) (?:the word |the name )?["'\u201c]?([a-z]+(?: [a-z]+)?)["'\u201d]? (?:in|appear|mentioned|used|show up|said|found|written)/.exec(s))) word = m[1];
    if (word) {
      await L().ensureKJV(); var sc = await scanWord(word, 400);
      if (!sc.count) return { text: "I couldn't find the word " + q(word) + " anywhere in the King James Bible.", refs: [], focus: { kind: "word", word: word } };
      var first = sc.verses[0], fv = verseObj(first.ref);
      return { text: q(cap(word)) + " appears " + sc.count.toLocaleString("en-US") + " time" + (sc.count === 1 ? "" : "s") + " in the King James Bible, in " + (sc.verses.length >= 400 ? "more than 400" : sc.verses.length) + " verse" + (sc.verses.length === 1 ? "" : "s") + ". The first is " + niceRef(first.ref) + ": " + quoteShort(fv, 200), refs: [fv], focus: { kind: "word", word: word }, suggest: ["Example verse", "What does it mean?"] };
    }
    if ((m = /how many chapters (?:are )?(?:there )?in (?:the )?(?:book of |gospel of )?([1-3]?\s?[a-z]+(?: of [a-z]+)?)/.exec(s))) { var b = bookIndexOf(m[1]); if (b >= 0) { var n = chapCount(b); return { text: bookName(b).replace(/^Psalms$/, "The book of Psalms") + " has " + n + " chapter" + (n === 1 ? "" : "s") + ".", refs: [], focus: { kind: "chapter", chap: bookName(b) + " 1", ref: bookName(b) + " 1:1" }, suggest: ["Read chapter 1"] }; } }
    if ((m = /how many verses (?:are )?(?:there )?in (?:the )?([1-3]?\s?[a-z]+(?: of [a-z]+)?) (\d{1,3})\b/.exec(s))) { var b2 = bookIndexOf(m[1]); if (b2 >= 0) { var n2 = chapLen(b2, +m[2]); if (n2) return { text: bookName(b2).replace(/^Psalms$/, "Psalm") + " " + m[2] + " has " + n2 + " verses.", refs: [], focus: { kind: "chapter", chap: bookName(b2) + " " + m[2], ref: bookName(b2) + " " + m[2] + ":1" } }; } }
    for (var i = 0; i < FACTS.length; i++) if (FACTS[i][0].test(s)) { var rf = FACTS[i][2].map(function (x) { return verseObj(x); }).filter(Boolean); return { text: FACTS[i][1], refs: rf, focus: rf[0] ? { kind: "verse", ref: rf[0].ref } : {} }; }
    for (var j = 0; j < LISTS.length; j++) if (LISTS[j][0].test(s)) {
      if (!LISTS[j][1]) { bookName(0); return { text: "The Bible's 66 books:\n\nOld Testament (39): " + BOOKNAMES.slice(0, 39).join(", ") + ".\n\nNew Testament (27): " + BOOKNAMES.slice(39).join(", ") + ".", refs: [], focus: {} }; }
      var vs = L().findByReference(LISTS[j][1]).map(function (v) { return { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v }; });
      if (vs.length) return { text: LISTS[j][2] + "\n\n" + vs.map(function (v) { return v.v + " " + v.text; }).join("\n"), refs: vs.slice(0, 1), focus: { kind: "verse", ref: vs[0].ref, refStart: vs[0].ref, refEnd: vs[vs.length - 1].ref }, suggest: ["Explain it", "Keep reading"] };
    }
    return null;
  }
  function compareTerms(qs) {
    var s = String(qs || "").toLowerCase().replace(/[?!.]+$/, "").trim(), m;
    m = /difference between (?:the |a |an )?(?:word |words )?(.+?) and (?:the |a |an )?(.+)$/.exec(s) || /^(?:what(?:'s| is) )?(.+?) (?:vs\.?|versus) (.+)$/.exec(s) || /compare (?:the |a )?(.+?) (?:and|with|to) (?:the |a )?(.+)$/.exec(s) || /^is (.+?) the same (?:thing )?as (.+)$/.exec(s) || /how (?:is|are|does|do) (.+?) differ(?:ent)? from (.+)$/.exec(s) || /^(?:what(?:'s| is) the difference,? )?(.+?) or (.+?)\b.*\bdifference\b/.exec(s);
    if (!m) return null; var a = m[1].replace(/^(the|a|an) /, "").trim(), b = m[2].replace(/^(the|a|an) /, "").replace(/ in the bible$/, "").trim();
    return a && b && a.split(" ").length <= 3 && b.split(" ").length <= 3 ? [a, b] : null;
  }
  async function compareFacts(a, b) {
    var out = { defs: [], verse: null };
    for (var i = 0; i < 2; i++) { var w = [a, b][i], d = null, lem = lemmas(w), k = w; for (var j = 0; j < lem.length && !d; j++) { d = await webster(lem[j]).catch(function () { return null; }); if (d) k = lem[j]; } out.defs.push({ w: w, def: d ? firstSense(d).split(/(?=\b\d{1,2}\. )/)[0].replace(/^\d+\.\s*/, "").replace(/\s+/g, " ").split(/[;:]|\.\s/)[0].slice(0, 160).replace(/[.;,]+$/, "").trim() : "" }); }
    await L().ensureKJV(); var all = L().allVerses ? L().allVerses() : [], ra = new RegExp("\\b" + a + "\\b", "i"), rb = new RegExp("\\b" + b + "\\b", "i"), best = null;
    for (var x = 0; x < all.length; x++) { if (x && x % 6000 === 0) await new Promise(function (r) { setTimeout(r, 0); }); var t = all[x].text; if (ra.test(t) && rb.test(t)) { var fam = FAMOUS.indexOf(all[x].ref) >= 0; if (!best || fam || t.length < best.text.length) best = all[x]; if (fam) break; } }
    out.verse = best ? verseObj(best.ref) : null;
    return out;
  }
  function compareTemplate(a, b, cf) {
    var t = "Good question. Here's how they differ";
    var has = cf.defs.filter(function (d) { return d.def; });
    if (has.length) t += ", going by Webster's 1913 dictionary:\n\n" + cf.defs.map(function (d) { return "- **" + cap(d.w) + "**: " + (d.def ? d.def + "." : "not in my dictionary."); }).join("\n");
    else t = "I don't have dictionary entries for " + q(a) + " and " + q(b) + ", so I can't compare them well.";
    if (cf.verse) t += "\n\nThey appear together in " + niceRef(cf.verse.ref) + ": " + quoteShort(cf.verse, 220);
    return t;
  }

  async function ambiguity(qs, st, P) {
    P = P || PEO; if (!P) return null;
    var s = String(qs || "").toLowerCase().replace(/[?!.]+$/, "").trim(), m = /^(?:who (?:was|is)|tell me about|what about|about)?\s*([a-z]+)$/.exec(s);
    if (!m) return null; var name = m[1], who = /^(who|tell me about)/.test(s);
    if (P.names[name] && P.names[name].length > 1 && st && (st.person || st.person2)) { var ctxp = pickPerson(P, P.names[name], null, "", st, ""); if (ctxp && (ctxp.id === st.person || ctxp.id === st.person2 || !PICKED_OTHERS)) return null; }
    if (P.amb[name]) { var am = P.amb[name], opts = who ? am.opts.filter(function (o) { return /^person:/.test(o[1]); }) : am.opts;
      var qq = who && opts.length !== am.opts.length ? "Which " + cap(name) + " do you mean: " + joinOr(opts.map(function (o) { return o[0]; })) + "?" : am.q;
      return { intent: "clarify", text: qq, pending: { opts: opts }, suggest: opts.map(function (o) { return cap(o[0]); }), why: "ambiguous-name" }; }
    if (P.bp[name] && !who && s === name) { var bp = P.bp[name], p = P.byId[bp[1]];
      if (p) { var o2 = [["the book of " + bookName(bp[0]), "book:" + bp[0], ["book", "read", "chapter"]], [shortName(p) + " the person", "person:" + p.id, ["person", "who", "her", "him", "woman", "man", "story", "she", "he", "people"]]];
        return { intent: "clarify", text: "Do you mean the book of " + bookName(bp[0]) + ", or " + shortName(p) + " the person?", pending: { opts: o2 }, suggest: ["The book", "The person"], why: "book-or-person" }; } }
    return null;
  }
  function joinOr(a) { return a.length <= 1 ? (a[0] || "") : a.slice(0, -1).join(", ") + " or " + a[a.length - 1]; }
  function numWord(n) { return ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"][n] || String(n); }
  async function answerBook(b) {
    var n = chapCount(b), f = vAt(b, 1, 1), nm = bookName(b).replace(/^Psalms$/, "Psalms");
    return { text: "The book of " + nm + " has " + n + " chapter" + (n === 1 ? "" : "s") + ". It begins: " + (f ? q(f.text) : "") + "\n\nWant me to read chapter 1 with you?", refs: f ? [f] : [], focus: { kind: "chapter", chap: bookName(b) + " 1", ref: f ? f.ref : "" , last: 1 }, offer: { q: bookName(b) + " 1" }, suggest: ["Read chapter 1", "What is it about?"] };
  }

  var MODERN = { thee: "you", thou: "you", thy: "your", thine: "your", ye: "you", unto: "to", hath: "has", hast: "have", doth: "does", dost: "do", saith: "says", shalt: "will", shall: "will", wilt: "will", art: "are", wast: "were", spake: "spoke", shew: "show", shewed: "showed", whosoever: "whoever", whatsoever: "whatever", wherefore: "so", verily: "truly", behold: "look", lo: "look", ere: "before", nigh: "near", yea: "yes", nay: "no", begat: "was the father of", brethren: "brothers and sisters", hither: "here", thither: "there", whither: "where", hence: "from here", wherein: "in which", thereof: "of it", howbeit: "but", peradventure: "perhaps", twain: "two", raiment: "clothes", kine: "cows", sore: "very", quickened: "made alive", quicken: "give life to", meat: "food", charity: "love", conversation: "way of life", prevent: "go before", let: "hinder", suffer: "allow", wist: "knew", trow: "think", holpen: "helped", an: "a" };
  function modernize(t) {
    var s = String(t || "").replace(/\b(thou|ye)\s+(\w+?)(est|st)\b/gi, function (m, a, v) { return "you " + v; });
    s = s.replace(/\b([A-Za-z]+?)eth\b/g, function (m, st0) {
      var low = m.toLowerCase(); if (/^(beth|seth|teeth|death|breath|heth|japheth|elisabeth|nazareth|lameth|teth|meth|keth|reth|seeth)$/.test(low) && low !== "seeth") return m;
      var b = st0;
      if (/([b-df-hj-np-tv-z])\1$/.test(b) && !/(ss|ll)$/.test(b)) b = b.slice(0, -1);
      if (/(v|c|z|g|i|o|x|sh|ch|ss|[aeiou]s|ur|[^aeiou][aeiou][kmntdpb])$/i.test(b) && !/(ll|ow|ew)$/i.test(b)) return b + "es";
      return b + "s";
    });
    s = s.replace(/\b[A-Za-z]+\b/g, function (w) { var r = MODERN[w.toLowerCase()]; if (!r) return w; return w[0] === w[0].toUpperCase() ? cap(r) : r; });
    return s.replace(/\bLORD\b/g, "the LORD").replace(/\bthe the LORD\b/gi, "the LORD").replace(/\ba ([aeiou])/gi, "an $1");
  }

  function pick(list, k) { return list[Math.abs(k | 0) % list.length]; }
  function langLabel(b) { return b < 39 ? "Hebrew" : "Greek"; }

  var EXPLAIN_REF_RE = /^(?:(?:yes|yeah|sure|ok|okay|so|and|please|hey|hi)[,\s]+)?(?:(?:can|could|would|will) you (?:please )?|please |i (?:want|would like|'d like) (?:you )?to |help me )?(?:explain|what does .{0,40}\bmean|what is the meaning of|what's the meaning of|whats the meaning of|meaning of|help me understand|understand|what is .{0,30} about|what's .{0,30} about|interpret|tell me about|talk (?:to me )?about|break down|summari[sz]e|unpack|walk me through|(?:what is|what's|whats|give me|tell me) the (?:context|background|meaning) (?:of|for|behind)|context of)\b/i;
  async function understand(question, ctx) {
    var qs = String(question || "").trim(), st = convState(ctx), r = null, why = [];
    var P = peopleHint(qs, st) ? await people().catch(function () { return null; }) : PEO;
    await router();
    var hard = /\b[HhGg]\s?\d{1,4}\b|[\u0590-\u05ff\u0370-\u03ff\u1f00-\u1fff]/.test(qs) || (L().findByReference(qs).length > 0 && !/^(?:and |what about |how about )?(?:verse|vs\.?|v\.?)\s*\d/i.test(qs));
    var fu = hard ? null : await followUp(qs, st, ctx), res = qs;
    if (fu && fu.rewrite) { res = fu.rewrite; why.push(fu.why); fu = null; }
    if (fu) { r = fu; }
    if (!r) {
      var rp = resolvePronouns(res, st, P); if (rp !== res) { why.push("pronoun"); res = rp; }
      if (!P && res !== qs && peopleHint(res, st)) P = await people().catch(function () { return null; });
      var amb = await ambiguity(res, st, P); if (amb) r = amb;
    }
    if (!r && !hard) {
      var resA = res.replace(/[\u2018\u2019]/g, "'"), rq = relQuestion(res), wm = WHO_RE.exec(res), dq = DEATH_Q.exec(resA), cq = COUNT_Q.exec(resA), nm;
      if (dq && P && (nm = namesIn(dq[1] || dq[2] || dq[3], P, true)).length) { var drq = relQuestion(dq[1] || dq[2] || dq[3]); r = { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "death", relOf: drq ? drq.rel : "", rel: drq ? drq.rel : "", why: "death" }; }
      else if (cq && P && (nm = namesIn(cq[2], P, true)).length) r = { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "rel", rel: RELW[cq[1].toLowerCase()] || "children", count: true, why: "count-relation" };
      else if (rq && P && (nm = namesIn(rq.name, P, true)).length) r = { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "rel", rel: rq.rel, why: "relation" };
      else if (wm && P && (nm = namesIn(wm[1], P, true)).length && nm[0].key.length >= wm[1].replace(/'s$/, "").trim().length - 2) r = { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "who", why: "who" };
    }
    if (!r) { var xr = L().findByReference(res); if (xr.length && !LANG_RE.test(res) && EXPLAIN_REF_RE.test(res) && !targetWord(res) && !/\bmean\s+in\s+(?:the\s+)?(?:greek|hebrew|aramaic|original)\b/i.test(res)) r = { intent: "explain", ref: xr[0], end: xr[xr.length - 1].c === xr[0].c ? xr[xr.length - 1].v : xr[0].v, why: "explain-ref" }; }
    if (!r && !hard) { var ct = compareTerms(res); if (ct) r = { intent: "compare", terms: ct, why: "compare" }; }
    if (!r && !hard && /^(?:how (?:many|old|long|often)|list|name|what are|who (?:are|were) the|what is the lord'?s prayer|say the lord'?s prayer|tell me the)\b/i.test(res)) { var fa = await factAnswer(res, null); if (fa) r = { intent: "fact", pre: fa, why: "fact" }; }
    if (!r) {
      var ctx2 = Object.assign({}, ctx || {}); if (st.kind === "verse" && st.ref && !ctx2.ref) ctx2.ref = st.ref;
      r = await route(res, ctx2);
      if (r.intent === "follow" && (res !== qs || res.split(/\s+/).length > 5 || (P && namesIn(res, P).length))) r.intent = "ask";
      if (r.intent === "follow") { var fk = st.kind || ""; r = fk === "verse" && st.ref ? { intent: "explain", ref: verseObj(st.ref), why: "classifier-follow" } : fk ? { intent: "more", kind: fk, why: "classifier-follow" } : { intent: "ask", why: "classifier-follow" }; }
      if (r.intent === "define" && /^(it|that|this|those|these|him|her|them)(?:\s+(?:verse|passage|part|one|chapter))?$/i.test(r.term || "")) r = st.kind === "word" && st.word ? { intent: "simple", why: "it-word" } : (st.ref || (ctx && ctx.ref)) ? { intent: "explain", ref: verseObj(st.ref || ctx.ref), why: "it-verse" } : { intent: "clarify", text: "What would you like me to explain? Tap a verse in the reader, or tell me the word or reference.", why: "it-unknown" };
    }
    if (P && !r.persons) { var pn = namesIn(res, P).map(function (x) { var pp = pickPerson(P, x.ids, null, res, st, x.key); return pp ? pp.id : null; }).filter(Boolean); if (pn.length) r.persons = pn.slice(0, 2); else if (st.person && r.intent === "ask" && (r.fu || why.indexOf("pronoun") >= 0)) r.persons = [st.person]; }
    r.q = res; r.orig = qs; r.qtype = qType(res); r.resolvedBy = why.concat(r.why ? [r.why] : []);
    return { r: r, st: st, qtype: r.qtype, resolved: res };
  }

  var V3_SYS = "You are Bibley, a warm friend who knows the Bible well, chatting in a Bible app. Talk naturally and kindly in plain words, two to four sentences unless asked for more. Use the conversation to understand follow-ups (he, she, it, that verse, why?). Only state facts from the notes and verses given or that you are sure of; never invent a verse, quote, name or family relationship, and say so if you are unsure. Quote verses only word for word from those given, as: Book Chapter:Verse \"exact words\". Give the verse each point rests on, and never present your own explanation as a verse; if Christians read it differently, say whose reading it is (many Protestants, Catholic teaching, a church father) or \"one common reading\".";
  function histTurns(hist, room) {
    var out = [], used = 0, h = Array.isArray(hist) ? hist : [];
    for (var i = h.length - 1; i >= 0; i--) {
      var m = h[i]; if (!m) continue; var role = m.role === "assistant" || m.role === "ai" ? "assistant" : m.role === "user" ? "user" : null; if (!role) continue;
      var c = String(m.content != null ? m.content : m.text || "").replace(/\(Lite mode[^)]*\)/g, "").replace(/\s+/g, " ").trim(); if (!c) continue;
      c = c.length > (role === "user" ? 200 : 300) ? c.slice(0, role === "user" ? 200 : 300).replace(/\s+\S*$/, "") + "\u2026" : c;
      if (used + c.length + 12 > room) break; used += c.length + 12;
      if (out.length && out[0].role === role) out[0].content = c + "\n" + out[0].content; else out.unshift({ role: role, content: c });
    }
    while (out.length && out[0].role !== "user") out.shift();
    if (out.length && out[out.length - 1].role === "user") out.pop();
    return out;
  }
  function convMessages(kind, g, ctx, max) {
    var room = kind === "chat" ? 1300 : 1900;
    var sys = (kind === "chat" ? "You are Bibley, a kind friend inside a Bible app. The person is chatting with you. Reply to exactly what they said in one to three short, warm sentences. If they share a feeling, acknowledge it gently and ask a caring question. No lists, no emoji." + (g.verse ? " If it fits, you may mention " + g.verse.ref + " (\"" + g.verse.text + "\")." : "") : V3_SYS + " " + (g.shape || SHAPE.other) + (g.simple ? " Use very simple words and short sentences, as if explaining to a twelve-year-old." : "")) + (g.offer ? " End with one short, natural follow-up question." : "");
    var u = "";
    if (kind !== "chat") {
      if (ctx && ctx.ref && ctx.text && g.useScreen) u += "On screen: " + ctx.ref + " \"" + clip(ctx.text, 300) + "\"\n";
      if (g.facts && g.facts.length) u += "Notes you can rely on:\n" + g.facts.map(function (f) { return "- " + f; }).join("\n") + "\n";
      if (g.verses && g.verses.length) u += (g.weak ? "King James verses that may relate (use one only if it really fits):\n" : "King James verses you may quote:\n") + g.verses.map(function (v) { return v.ref + ": " + v.text; }).join("\n") + "\n";
      u += "\n" + (g.orig && g.orig !== g.q ? "They said: " + g.orig + "\n(In this conversation that means: " + g.q + ")" : "Question: " + g.q);
    } else u = g.q;
    var msgs = [{ role: "system", content: sys }].concat(histTurns(ctx && ctx.history, Math.max(260, room - sys.length - u.length)), [{ role: "user", content: u }]);
    return msgs;
  }
  function clip(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "\u2026" : t; }
  function mid() { try { return L().getConfig().modelId || ID; } catch (e) { return ID; } }
  function mname() { try { return L().currentName() || NAME; } catch (e) { return NAME; } }
  async function llmAvailable() {
    if (prefs().lite) return { ok: false, why: "lite" };
    var a = await L().availability(mid()).catch(function () { return { ok: false }; });
    if (!a.ok) return { ok: false, why: "device" };
    if (navigator.onLine === false && !(await L().isCached(mid()))) return { ok: false, why: "offline" };
    return { ok: true };
  }
  function repairInline(text) {
    var RX = /([1-3]?\s?[A-Z][a-z]+(?: of [A-Z][a-z]+)?\s\d{1,3}:\d{1,3})([^\u201c"\n]{0,24})[\u201c"]([^\u201d"\n]{12,400})[\u201d"]/g;
    return String(text).replace(RX, function (all, ref, mid, quote) {
      var v = L().findByReference(ref)[0]; if (!v) return all;
      var nq = quote.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim(), nv = v.text.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
      if (nv.indexOf(nq) >= 0) return all;
      var w1 = nq.split(" "), w2 = nv.split(" "), hit = w1.filter(function (w) { return w2.indexOf(w) >= 0; }).length / Math.max(1, w1.length);
      return hit >= 0.6 ? niceRef(v.ref) + mid + "\u201c" + v.text + "\u201d" : niceRef(v.ref) + mid.replace(/[,:]\s*$/, "") + " (" + quote.replace(/\s+/g, " ").trim().slice(0, 140) + ")";
    });
  }
  var LEAK_RE = /(^|\s)(Mercy means kindness and compassion[^.]*\.|In the Bible, God shows us mercy by forgiving us[^.]*\.|I'm sorry school is stressing you out\.[^.]*\.?|What's been the hardest part this week\?)/g;
  async function llmConverse(kind, g, opts) {
    var LA = L(), prog = opts.onProgress || function () {}, four = mid() === "bibley-4.0", max = kind === "chat" ? (four ? 160 : 120) : (four ? 400 : 320);
    var t0 = Date.now(), stopped = false;
    try { if (LA.busy && LA.busy() && LA.status().state === "ready" && LA.abort) { LA.abort(); stopped = true; } } catch (x) {}
    if (stopped) await new Promise(function (r) { setTimeout(r, 450); });
    var raw = "", msgs = convMessages(kind, g, opts.context, max), e = null, gr = null;
    for (var attempt = 0; attempt < 2; attempt++) {
      e = await LA.loadModel(prog, mid()); raw = "";
      gr = await e.gen(msgs, function (d) { raw += d; if (opts.onToken) try { opts.onToken(LA.stripThink(raw)); } catch (x) {} }, { max: max });
      var userStop = LA.stoppedAt && LA.stoppedAt() > t0 + 500;
      if (!(gr && gr.aborted && !raw && !userStop)) break;
    }
    var text = LA.stripThink(raw).trim().replace(/^(Bibley|Assistant)\s*:\s*/i, "");
    text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?/gu, "").replace(/\s+([.!?])/g, "$1");
    if (!/mercy/i.test(g.q || "")) text = text.replace(LEAK_RE, "$1").trim();
    var picked = g.verses || [];
    if (kind !== "chat") { text = LA.dropExampleCopies(LA.repairQuotes(text, picked), picked); text = repairInline(text); }
    var qn = function (x) { return String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }, tail = /(?:^|\n|[.!]\s+)([^.!?\n]{4,120}\?)\s*$/.exec(text);
    if (tail && [g.q, g.orig].some(function (x) { var a = qn(x), b = qn(tail[1]); return a && b && (a === b || a.indexOf(b) === 0 || b.indexOf(a) === 0); })) text = text.slice(0, tail.index + (tail[0].length - tail[1].length - (tail[0].match(/\s*$/) || [""])[0].length)).trim();
    var guard = { dropped: 0 };
    if (g.people) { guard = factGuard(text, PEO); text = guard.text; }
    if (!text.trim()) throw new Error("empty-local-answer");
    var refs = kind !== "chat" ? LA.citedVerses(text, g.weak ? [] : picked) : [];
    return { text: text.trim(), refs: refs, sources: !g.weak ? picked.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }) : [], engine: e.backend, modelId: e.modelId, guarded: guard.dropped, teachings: g.teachings && g.teachings.length ? g.teachings : undefined };
  }
  async function grounding(r, st, ctx, extra) {
    extra = extra || {}; var LA = L(), g = { q: r.q, orig: r.orig, shape: SHAPE[r.qtype] || SHAPE.other, facts: [], verses: [], people: false };
    var sq = r.q; if (r.fu) sq = (st.q || "") + " " + r.q;
    var R = extra.noSearch ? null : await LA.prepareAsk(sq, { modelId: mid(), context: ctx, teachWaitMs: extra.fast ? 0 : undefined }).catch(function () { return null; });
    var vs = adviceVerses(r.q).concat(extra.verses || []);
    if (r.persons && r.persons.length && PEO) {
      g.people = true;
      for (var i = 0; i < r.persons.length; i++) { var p = PEO.byId[r.persons[i]]; if (!p) continue; g.facts.push(clip(personFacts(p, r.q), 480)); p.refs.slice(0, 2).forEach(function (x) { var v = verseObj(x); if (v) vs.push(v); }); Object.keys(p.rel).forEach(function (k) { p.rel[k].slice(0, 1).forEach(function (x) { var v = verseObj(x[1]); if (v && vs.length < 6) vs.push(v); }); }); }
      g.facts.push("Use only these facts about people. If the notes don't say something, say you're not sure.");
    }
    if (st.ref && (r.fu || /\b(it|that|this) verse\b|\bit\b/i.test(r.orig || "")) && st.kind === "verse") { var fv = verseObj(st.ref); if (fv) vs.unshift(fv); }
    if (R) { g.weak = R.weak && !vs.length; (R.picked || []).forEach(function (v) { vs.push(v); }); g.teachings = R.teachings; if (R.teachings && R.teachings.length) g.facts.push.apply(g.facts, R.teachings.slice(0, 1).map(function (t) { return "Teaching (" + t.label + ", a person's words, not Scripture): \"" + clip(t.excerpt, 220) + "\""; })); }
    var seen = {}; g.verses = vs.filter(function (v) { if (!v || seen[v.ref]) return false; seen[v.ref] = 1; return true; }).slice(0, g.facts.length ? 3 : 4);
    g.useScreen = !!(ctx && ctx.ref && /\b(this|that|here|it)\b/i.test(r.orig || ""));
    g.offer = !(st.offerAsked) && r.qtype !== "count" && (st.turns || 0) % 4 < 2;
    return g;
  }
  var GEN_SYS = "You are {N}, a friendly, honest AI assistant inside a Bible app, running on this device. Answer like a normal helpful AI: reply directly to exactly what the person said, accurately and in plain language (usually 2 to 5 sentences). If they are just chatting or share how they feel, reply warmly and naturally in one to three sentences. If you are not sure of a fact, say \"I'm not sure\" instead of guessing. Don't bring up the Bible or quote verses unless they ask about it. No emoji.";
  var BIB_SYS = "You are {N}, a friendly, honest Bible study assistant inside a Bible app, running on this device. Use plain, natural sentences. Quote King James verses only from the list you are given, word for word, with their reference (Book Chapter:Verse); never invent a verse. If you are not sure of a fact, say so plainly.";
  var BIB_HOW = "How to answer:\n1. Start with a short, warm reply that answers the question directly and talks to the person as \"you\" (two or three sentences).\n2. Then a line that says only Scripture: and under it the one verse from the list that best fits (skip any that don't really fit; if none fits, leave this part out): the reference, a colon, then the exact words in quote marks.\n3. Then a line that says only Interpretation: and, in plain words, who wrote or said it, roughly when, what is happening around it (use the surrounding verses) and what it means, giving the verse each point rests on; if Christians read it differently, say whose reading it is (for example many Protestants, Catholic teaching) or \"one common reading\". Never present your explanation as a verse.\n4. Then a line that says only For your life: and one or two short, kind, practical sentences for the person.\nWrite in your own voice: never mention \"the list\", \"the question\" or these steps. If you are not sure of a date or place, leave it out. Keep it under about 200 words.";
  var KEY_VERSES = { moses: "Exodus 3:10", abraham: "Genesis 12:1-2", noah: "Genesis 6:8-9", adam: "Genesis 2:7", eve: "Genesis 3:20", david: "1 Samuel 16:12-13",
    solomon: "1 Kings 3:9-12", elijah: "1 Kings 18:36-38", jonah: "Jonah 1:17", daniel: "Daniel 6:22", joseph: "Genesis 37:3", jacob: "Genesis 32:28", isaac: "Genesis 21:3",
    esther: "Esther 4:14", ruth: "Ruth 1:16", job: "Job 1:1", samuel: "1 Samuel 3:10", paul: "Acts 9:15", peter: "Matthew 16:18", "john the baptist": "Matthew 3:1-3",
    mary: "Luke 1:30-31", judas: "Matthew 26:14-15", pilate: "John 19:16", goliath: "1 Samuel 17:49-50", romans: "Romans 1:1", pentecost: "Acts 2:1-4",
    parables: "Matthew 13:10-13", parable: "Matthew 13:10-13", grace: "Ephesians 2:8-9", faith: "Hebrews 11:1", love: "1 Corinthians 13:4-7", trinity: "Matthew 28:19",
    "holy spirit": "John 14:26", "holy ghost": "John 14:26", resurrection: "1 Corinthians 15:3-4", salvation: "Romans 10:9", sin: "Romans 3:23", baptism: "Acts 2:38",
    exodus: "Exodus 14:21-22", creation: "Genesis 1:1", heaven: "Revelation 21:4", prayer: "Matthew 6:9-13", "ten commandments": "Exodus 20:1-3", covenant: "Genesis 9:13",
    sabbath: "Exodus 20:8", jesus: "John 1:14", messiah: "Isaiah 9:6", forgiveness: "Ephesians 4:32", hope: "Romans 15:13", repentance: "Acts 3:19" };
  function keyVerses(qs) {
    var low = String(qs || "").toLowerCase(), out = [];
    Object.keys(KEY_VERSES).forEach(function (k) { if (out.length < 2 && new RegExp("\\b" + k + "\\b").test(low)) (L().findByReference(KEY_VERSES[k]) || []).slice(0, 3).forEach(function (v) { out.push(v); }); });
    return out;
  }
  async function bibleVerses(qs, opts, r) {
    var LA = L(), out = [], seen = {}, add = function (v) { if (v && v.ref && !seen[v.ref]) { seen[v.ref] = 1; out.push(v.b != null ? v : (verseObj(v.ref) || v)); } };
    (r.refs || []).slice(0, 3).forEach(add);
    keyVerses(qs).forEach(add);
    var ctx = opts.context || {}; if (ctx.ref && /\b(this|that|these|the)\s+(verse|passage|chapter)\b|\bhere\b|\bit\b/i.test(qs)) (LA.findByReference(ctx.ref) || []).slice(0, 2).forEach(add);
    var SS = window.BibleySmartSearch, sm = null;
    if (SS && SS.isOn()) { try { sm = await SS.search(qs, { k: 4 }); } catch (e) { sm = null; } }
    if (sm && sm.length && !sm.weak) sm.forEach(add);
    var strong = out.length > 0;
    var R = await LA.prepareAsk(qs, { modelId: mid(), context: opts.context, teachWaitMs: 800 });
    (R.weak ? R.picked.slice(0, 2) : R.picked).forEach(add);
    return { picked: out.slice(0, 5), R: R, strong: strong };
  }
  async function llmAnswer(qs, opts, kind) {
    var LA = L(), prog = opts.onProgress || function () {}, N = mname(), four = mid() === "bibley-4.0";
    var e = await LA.loadModel(prog, mid()), raw = "", msgs, R = null, picked = [];
    var hist = (LA.historyTurns ? LA.historyTurns((opts.context || {}).history, qs, true) : []).slice(-4);
    if (kind !== "bible") {
      msgs = [{ role: "system", content: GEN_SYS.replace("{N}", N) }];
      msgs.push({ role: "user", content: "I'm feeling stressed about school." }, { role: "assistant", content: "I'm sorry school is stressing you out. That can be a lot to carry. What's been the hardest part this week?" });
      hist.forEach(function (m) { msgs.push(m); });
      msgs.push({ role: "user", content: qs });
    } else {
      var B = await bibleVerses(qs, opts, opts.__route || {}); R = B.R; picked = B.picked;
      var around = "";
      if (B.strong && picked[0] && picked[0].b != null) { try { var ps = await LA.passage(picked[0].b, picked[0].c, Math.max(1, picked[0].v - 3), picked[0].v + 2); if (ps.length > 1) around = "\n\nSurrounding verses (" + niceRef(ps[0].ref) + "-" + ps[ps.length - 1].v + "):\n" + ps.map(function (v) { return v.v + " " + v.text; }).join(" "); } catch (x) {} }
      var ctx = opts.context || {}, reading = ctx.ref ? "The person is reading " + ctx.ref + (ctx.text ? ": \"" + String(ctx.text).slice(0, 300) + "\"" : "") + "\n\n" : "";
      var teach = R && R.teachings && R.teachings.length ? "\n\nTeachings from historic Christian writers (their words, not Scripture):\n" + R.teachings.map(function (x) { return x.label + ": \"" + x.excerpt + "\""; }).join("\n") : "";
      msgs = [{ role: "system", content: BIB_SYS.replace("{N}", N) }];
      hist.forEach(function (m) { msgs.push(m); });
      msgs.push({ role: "user", content: reading + "Question: " + qs + (picked.length ? "\n\nKing James verses found for this question:\n" + picked.map(function (v) { return v.ref + ": " + v.text; }).join("\n") : "\n\n(No matching verse was found; answer without quoting.)") + around + teach + "\n\n" + BIB_HOW });
    }
    var max = kind === "chat" ? (four ? 160 : 120) : (four ? 400 : 320);
    await e.gen(msgs, function (d) { raw += d; if (opts.onToken) try { opts.onToken(LA.stripThink(raw)); } catch (x) {} }, { max: max });
    var text = LA.stripThink(raw).trim();
    if (kind !== "bible") text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?/gu, "").replace(/\s+([.!?])/g, "$1").trim();
    else text = LA.dropExampleCopies(LA.repairQuotes(text, picked), picked);
    if (!text) throw new Error("empty-local-answer");
    var refs = kind === "bible" ? LA.citedVerses(text, picked) : [];
    return { text: text, refs: refs, sources: picked.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }), engine: e.backend, modelId: e.modelId, teachings: R && R.teachings && R.teachings.length ? R.teachings : undefined };
  }

  function liteNoteSeen(ctx) { return ((ctx && ctx.history) || []).some(function (m) { return m && m.role !== "user" && /Lite mode/.test(String(m.content || m.text || "")); }); }
  function chapterRead(refs) { var v0 = refs[0]; return { kind: "chapter", chap: bookName(v0.b) + " " + v0.c, ref: v0.ref, refStart: v0.ref, refEnd: refs[refs.length - 1].ref, last: refs[refs.length - 1].v }; }
  async function generate(question, opts) {
    opts = opts || {}; var LA = L(), prog = opts.onProgress || function () {}, t0 = Date.now();
    var qs = String(question || "").trim();
    if (!LA.kjvReady()) prog({ percent: 0, stage: "bible", text: "Opening the King James Bible..." });
    await LA.ensureKJV();
    var ctx = opts.context || null, U = await understand(qs, ctx), r = U.r, st = U.st;
    var out = null, lite = false, why = "", needModel = null, k = (st.turns || 0) + qs.length;
    try {
      switch (r.intent) {
        case "ref": out = await answerRef(r, k); break;
        case "original": out = r.needRef ? { text: "Which verse would you like to see in the original language? Give me a reference like " + q("Genesis 1:1") + " or " + q("John 1:1") + ", or open the verse and ask " + q("what's the Greek here") + ".", refs: [] } : await answerOriginal(r); if (!r.needRef) out.focus = { kind: "verse", ref: r.ref.ref, lang: r.lang }; break;
        case "define": out = await answerDefine(r); out.focus = Object.assign({ kind: "word", word: r.strongs ? r.strongs[0] : (r.term || ""), lang: r.lang || "" }, out.focus || {}); break;
        case "search": out = await answerSearch(qs, r); break;
        case "chat": if (r.text) out = { text: r.text, refs: [] }; else if (r.chat === "declined") out = { text: pick(["No problem! What would you like to look at next?", "Okay! Ask me anything else whenever you like.", "Sure thing. What's on your mind?"], k), refs: [] }; else if (r.chat && !(r.chat === "feel" && LA.status().state === "ready" && !prefs().lite)) out = { text: chatTemplate(r), refs: [] }; break;
        case "clarify": out = { text: r.text, refs: [], pending: r.pending, suggest: r.suggest }; break;
        case "book": out = await answerBook(r.b); break;
        case "person": out = await answerPerson(r, st); break;
        case "fact": out = r.pre || await factAnswer(r.q, r); break;
        case "compare": needModel = "compare"; break;
        case "explain": needModel = "explain"; break;
        case "simple": needModel = "simple"; break;
        case "more": out = await answerMore(r, st, ctx); if (!out) needModel = "more"; break;
        case "where": out = await answerWhere(r, st); break;
      }
    } catch (e) { try { console.warn("[Bibley 3.0] lookup failed", e); } catch (x) {} out = null; if (/ 404|Failed to fetch|NetworkError/i.test(String(e && e.message || e))) out = { text: "I couldn't open Bibley 3.0's dictionary files" + (navigator.onLine === false ? " while offline. Connect once (or use Download for offline in Settings > AI Engine) and I'll keep them on this device." : ". Please check your connection and ask again."), refs: [] }; }
    if (!out) {
      var av = await llmAvailable(), kind = r.intent === "chat" ? "chat" : "ask";
      if (av.ok) {
        try {
          if (r.kind === "general" && r.why === "classifier" && !r.fu && !(r.persons && r.persons.length)) out = await llmAnswer(qs, Object.assign({}, opts, { __route: r }), r.cls === "chat" || /^(i|i'm|im|my)\b/i.test(qs) || qs.split(/\s+/).length <= 4 ? "chat" : "general");
          else if (kind === "chat") out = await llmConverse("chat", { q: qs, verse: r.chat === "feel" ? feelVerse(r.m && r.m[1]) : null, offer: false }, opts);
          else {
            var ex = {}, g;
            if (needModel === "explain" || needModel === "simple") { var fv = await focusVerses(r, st); ex.verses = fv; ex.noSearch = fv.length > 0 || st.kind === "word"; }
            if (needModel === "compare") ex.noSearch = true;
            if (needModel === "compare") { var cf = await compareFacts(r.terms[0], r.terms[1]); ex.verses = cf.verse ? [cf.verse] : []; }
            g = await grounding(r, st, ctx, ex);
            if (needModel === "compare") { g.facts = cf.defs.filter(function (d) { return d.def; }).map(function (d) { return cap(d.w) + " (Webster's 1913): " + d.def; }).concat(g.facts); g.shape = SHAPE.compare; g.q = "What is the difference between " + r.terms[0] + " and " + r.terms[1] + "?"; }
            if (needModel === "explain") { g.verses = ex.verses.concat(g.verses.filter(function (v) { return !ex.verses.some(function (x) { return x.ref === v.ref; }); })).slice(0, Math.max(ex.verses.length, 3)); g.q = "What does " + rangeLabel(ex.verses) + " mean?"; g.shape = "Explain what it means in two to four plain sentences: what is happening, and what it shows about God. Quote at most one short phrase from it."; g.weak = false; if (SIMPLE_RE.test(r.orig || qs)) g.simple = true; }
            if (needModel === "simple") { g.simple = true; g.verses = (ex.verses || []).concat(g.verses).slice(0, 3); g.q = st.kind === "word" && st.word ? "What does the word \"" + st.word + "\" mean, in very simple words?" : ex.verses && ex.verses.length && st.kind !== "topic" ? "What does " + rangeLabel(ex.verses) + " mean, in very simple words?" : "Please explain your last answer again in much simpler words."; if (st.kind === "word" && st.word) { var wd = await webster(st.word).catch(function () { return null; }); if (wd) g.facts.unshift(cap(st.word) + " (Webster's 1913): " + firstSense(wd).slice(0, 300)); } }
            if (needModel === "more") { g.q = "Tell me more about " + (st.topic || st.q || "that") + ". Add something new you haven't said yet; don't repeat your last answer."; g.orig = r.orig; var said = st.cites || []; var fresh = g.verses.filter(function (v) { return said.indexOf(v.ref) < 0; }); if (fresh.length) g.verses = fresh; }
            out = await llmConverse("ask", g, opts);
            if (needModel === "more" || r.fu) {
              var prevA = ((ctx && ctx.history) || []).filter(function (m) { return m && m.role !== "user"; }).pop(), wset = function (x) { return String(x || "").toLowerCase().match(/[a-z']{3,}/g) || []; };
              var A = wset(out.text), B = wset(prevA && (prevA.content || prevA.text)), same = A.length ? A.filter(function (w) { return B.indexOf(w) >= 0; }).length / A.length : 0;
              if (same > 0.6) { var said2 = st.cites || [], nv = g.verses.filter(function (v) { return said2.indexOf(v.ref) < 0 && (out.text.indexOf(v.ref) < 0); }).slice(0, 2);
                if (nv.length) out = { text: "Here's more from Scripture on that:\n\n" + nv.map(function (v) { return niceRef(v.ref) + ": " + quoteShort(v, 240); }).join("\n\n") + "\n\nWant me to explain one of them?", refs: nv, engine: out.engine, modelId: out.modelId, offer: { q: "explain " + nv[0].ref }, suggest: ["Explain " + niceRef(nv[0].ref), "Tell me more"] }; }
            }
            out.focus = needModel === "explain" || (needModel === "simple" && ex.verses && ex.verses.length && st.kind !== "topic" && st.kind !== "word") ? { kind: "verse", ref: ex.verses[0].ref, refStart: ex.verses[0].ref, refEnd: ex.verses[ex.verses.length - 1].ref } : needModel === "compare" ? { kind: "word", word: r.terms[0] } : (needModel === "simple" && st.kind === "word") ? { kind: "word", word: st.word } : r.persons && r.persons.length ? { kind: "person", person: r.persons[0], topic: r.q } : { kind: "topic", topic: r.q };
            out.focus.cites = (out.refs || []).map(function (v) { return v.ref; }).slice(0, 4);
            out.offerAsked = /\?\s*$/.test(out.text);
            if (out.guarded && r.persons && r.persons.length && PEO && (out.text.replace(/\s+/g, " ").length < 60 || !new RegExp("\\b" + shortName(PEO.byId[r.persons[0]]).split(" ")[0] + "\\b").test(out.text))) { var pa = await answerPerson({ id: r.persons[0], mode: "who" }, st); if (pa) { pa.text = "I'm not sure enough to answer that well, so here's what I know for certain. " + pa.text; pa.engine = out.engine; pa.modelId = out.modelId; pa.guarded = out.guarded; out = pa; } }
          }
        } catch (e) { try { console.warn("[Bibley 3.0] language model unavailable, answering with lookups", e); } catch (x) {} why = LA.stoppedAt && Date.now() - LA.stoppedAt() < 15000 && Date.now() - t0 > Date.now() - LA.stoppedAt() ? "stopped" : "failed"; out = null; }
      } else why = av.why;
      if (!out) {
        lite = true;
        out = await liteAnswer(r, st, ctx, needModel, qs, k);
        if (!liteNoteSeen(ctx) || why !== "lite") out.text += "\n\n(" + (why === "lite" ? "Lite mode is on, so I answer with look-ups and short replies. Tap Use full model for full conversation." : why === "stopped" ? "Stopped. Here's a quick look-up answer instead." : why === "offline" ? "The " + mname() + " language model hasn't been downloaded yet and you're offline, so I answered with look-ups." : "The " + mname() + " language model couldn't run on this device, so I answered with look-ups." + (mid() === "bibley-4.0" ? " Bibley 3.0 is lighter: pick it in Bibley Agents." : "")) + ")";
        else out.quietLite = true;
      }
    }
    if (opts.onToken) try { opts.onToken(out.text); } catch (x) {}
    var refs = (out.refs || []).filter(Boolean).map(function (v) { return { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v }; });
    var state = nextState(r, out, st, refs);
    LAST = { st: state, head: hkey(out.text) };
    var src = { define: "Strong's & Webster's dictionaries", original: r.ref && r.ref.b < 39 ? "Hebrew text (WLC) + Strong's" : "Greek text (Byzantine) + Strong's", search: "KJV verse search", ref: "KJV", chat: lite ? "Lite mode" : "conversation", ask: lite ? "KJV verse search (Lite mode)" : "KJV verse lookup", person: "people notes + KJV", fact: "KJV", compare: lite ? "Webster's 1913 + KJV" : "Webster's 1913 + KJV + conversation", explain: lite ? "KJV (Lite mode)" : "KJV + conversation", simple: lite ? "KJV (Lite mode)" : "conversation", more: "KJV", where: "KJV", clarify: "conversation", book: "KJV" }[r.intent] || "";
    return { text: out.text, sources: out.sources || refs.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }), refs: refs, offTopic: false, weak: !!out.weak,
      engine: out.engine || "lookup", modelId: out.modelId || "Bibley word brain", model: mid(), modelName: mname(), intent: r.intent, route: r, lite: lite, liteOffer: lite && why === "lite" && !out.quietLite, teachings: out.teachings,
      state: state, suggest: (out.suggest || []).slice(0, 3), resolved: r.q, guarded: out.guarded || 0,
      note: mname() + " \u00b7 on this device \u00b7 " + src, ms: Date.now() - t0 };
  }
  function rangeLabel(vs) { if (!vs || !vs.length) return "this verse"; var a = vs[0], z = vs[vs.length - 1]; return niceRef(a.ref) + (z.ref !== a.ref ? "\u2013" + z.v : ""); }
  async function focusVerses(r, st) {
    if (r.ref) { var out = [], v0 = r.ref; for (var v = v0.v; v <= (r.end || v0.v) && out.length < 6; v++) { var x = vAt(v0.b, v0.c, v); if (x) out.push(x); } return out.length ? out : [verseObj(v0.ref)].filter(Boolean); }
    if (st.ref) { var p = verseParts(st.refStart || st.ref), e = verseParts(st.refEnd || st.ref), o = []; if (p) for (var i = p.v; i <= (e && e.c === p.c ? e.v : p.v) && o.length < 6; i++) { var y = vAt(p.b, p.c, i); if (y) o.push(y); } return o; }
    return [];
  }
  function feelVerse(w) { w = String(w || "").toLowerCase(); var m = /stress|anxious|worried|scared|afraid/.test(w) ? "Philippians 4:6" : /sad|down|lonely|upset/.test(w) ? "Psalms 34:18" : /long|hard|rough|bad|tired|exhausted|worn/.test(w) ? "Matthew 11:28" : /happy|great|good/.test(w) ? "Psalms 118:24" : ""; return m ? verseObj(m) : null; }
  function nextState(r, out, prev, refs) {
    var n = {}, keep = ["kind", "ref", "refStart", "refEnd", "chap", "last", "person", "person2", "word", "lang", "topic", "rel", "q", "qtype", "intent"];
    var conversational = r.intent === "chat" || r.intent === "clarify";
    keep.forEach(function (k) { if (prev[k] != null) n[k] = prev[k]; });
    if (!conversational) { n.q = r.q; n.qtype = r.qtype; n.intent = r.intent === "simple" || r.intent === "more" || r.intent === "where" ? (prev.intent || r.intent) : r.intent; if (r.intent !== "person") delete n.rel; }
    var f = out.focus || null;
    if (!f && (r.intent === "ref" || r.intent === "search") && refs.length) f = r.chapterOnly || refs.length > 1 || (out.shown && out.shown.length > 1) ? chapterRead(out.shown || refs) : { kind: "verse", ref: refs[0].ref };
    if (!f && r.intent === "ask") f = r.persons && r.persons.length ? { kind: "person", person: r.persons[0] } : { kind: "topic", topic: r.q };
    if (f) { if (f.kind && f.kind !== n.kind || f.ref) { delete n.refStart; delete n.refEnd; delete n.last; delete n.chap; } if (f.kind === "person" && f.person && f.person !== prev.person && !f.person2 && prev.person) n.person2 = prev.person; Object.keys(f).forEach(function (k) { if (f[k] != null && f[k] !== "") n[k] = f[k]; }); if (f.kind === "topic") n.topic = f.topic || r.q; }
    n.offer = out.offer ? { q: out.offer.q } : null; n.pending = out.pending || null; n.alt = out.alt || (r.alt && r.alt.length ? r.alt : null); n.offerAsked = !!(out.offer && /\?\s*$/.test(out.text.replace(/\n\n\(.*\)$/, ""))) || !!out.offerAsked;
    if (out.cites || (out.focus && out.focus.cites)) n.cites = out.cites || out.focus.cites;
    else if (refs.length && !conversational) n.cites = refs.slice(0, 4).map(function (v) { return v.ref; });
    Object.keys(n).forEach(function (k) { if (n[k] == null || n[k] === "") delete n[k]; });
    return n;
  }
  async function answerMore(r, st, ctx) {
    var kind = r.kind || st.kind;
    if ((kind === "verse" || kind === "chapter") && (st.ref || st.chap)) {
      var p = verseParts(st.refEnd || st.ref) || refBase(st, ctx); if (!p) return null;
      var list = []; for (var v = p.v + 1; v <= p.v + (kind === "chapter" ? 5 : 3); v++) { var x = vAt(p.b, p.c, v); if (x) list.push(x); }
      if (!list.length) { var nx = vAt(p.b, p.c + 1, 1); if (nx) list.push(nx); }
      if (!list.length) return { text: "That's the end of " + bookName(p.b) + ". Want to pick another book?", refs: [] };
      return { text: "Here's what comes next, " + rangeLabel(list) + ":\n\n" + list.map(function (y) { return y.v + " " + y.text; }).join("\n") + "\n\nWant me to keep going, or explain it?", refs: list.slice(0, 1), shown: list, focus: chapterRead(list), offer: { q: "keep reading" }, suggest: ["Keep reading", "Explain it"] };
    }
    if (kind === "person" && st.person) return await answerPerson({ id: st.person, mode: "more" }, st);
    if (kind === "word" && st.word && !/^[HG]\d+$/.test(st.word)) {
      var sc = await scanWord(st.word, 400), have = st.cites || [];
      var ex = sc.verses.filter(function (v) { return have.indexOf(v.ref) < 0; }), pickv = [ex[0], ex[Math.floor(ex.length / 2)], ex[ex.length - 1]].filter(function (v, i, a) { return v && a.indexOf(v) === i; }).map(function (v) { return verseObj(v.ref); });
      if (!pickv.length) return null;
      return { text: q(cap(st.word)) + " shows up " + sc.count + " times in the King James Bible. A few examples:\n\n" + pickv.map(function (v) { return niceRef(v.ref) + ": " + quoteShort(v, 200); }).join("\n\n"), refs: pickv, focus: { kind: "word", word: st.word, cites: pickv.map(function (v) { return v.ref; }) }, suggest: ["Show the Greek", "Show the Hebrew"] };
    }
    return null;
  }
  async function answerWhere(r, st) {
    if (st.kind === "person" && st.person && !(st.cites && st.cites.length && st.rel)) return await answerPerson({ id: st.person, mode: "where" }, st);
    if (st.cites && st.cites.length) {
      var vs = st.cites.map(function (x) { return verseObj(x); }).filter(Boolean);
      return { text: (vs.length === 1 ? "That's in " + niceRef(vs[0].ref) + ", in the book of " + bookName(vs[0].b) + ": " + quoteShort(vs[0], 240) : "Those come from " + joinAnd(vs.map(function (v) { return niceRef(v.ref); })) + ". The first one, " + niceRef(vs[0].ref) + ", says: " + quoteShort(vs[0], 240)), refs: vs, focus: { kind: "verse", ref: vs[0].ref }, suggest: ["Explain it", "Read the chapter"] };
    }
    if (st.ref) { var v = verseObj(st.ref); if (v) return { text: "That's " + niceRef(v.ref) + ", in the book of " + bookName(v.b) + ", chapter " + v.c + ".", refs: [v], suggest: ["Read the chapter"] }; }
    if (st.word) return await factAnswer("", { fact: "count", word: st.word });
    if (st.q) return await answerSearch(st.q, { intent: "search" });
    return { text: "Where is what? Tell me the verse, word or story you mean and I'll find it.", refs: [] };
  }
  async function liteAnswer(r, st, ctx, needModel, qs, k) {
    if (r.intent === "chat") return { text: (r.chat === "feel" ? feelReply(r.m && r.m[1]) : "I'm happy to talk! In Lite mode I'm best at Bible look-ups. ") + (r.chat === "feel" ? "" : CAN), refs: [] };
    if (needModel === "compare") { var cf = await compareFacts(r.terms[0], r.terms[1]); return { text: compareTemplate(r.terms[0], r.terms[1], cf) + "\n\nWant to see the Hebrew or Greek words behind them?", refs: cf.verse ? [cf.verse] : [], focus: { kind: "word", word: r.terms[0] }, offer: { q: "what is the greek word for " + r.terms[0] }, suggest: ["The Greek word for " + r.terms[0], "Example verses"] }; }
    if (needModel === "explain" || (needModel === "simple" && (st.kind === "verse" || st.kind === "chapter"))) {
      var vs = await focusVerses(r, st); if (vs.length) {
        var plain = vs.map(function (v) { return (vs.length > 1 ? v.v + " " : "") + modernize(v.text); }).join("\n");
        return { text: "Here's " + rangeLabel(vs) + " in plainer words (my rough modern wording, not a translation):\n\n" + plain + "\n\nIn Lite mode I can't explain it in my own words, but I can show the " + langLabel(vs[0].b) + " behind it or read on. Which would help?", refs: vs.slice(0, 1), focus: { kind: "verse", ref: vs[0].ref, refStart: vs[0].ref, refEnd: vs[vs.length - 1].ref }, suggest: ["Show the " + langLabel(vs[0].b), "Next verse"] };
      }
    }
    if (needModel === "simple" && st.kind === "word" && st.word) {
      var d = await webster(st.word).catch(function () { return null; }), s1 = d ? firstSense(d).split(/(?=\b\d{1,2}\. )/)[0].replace(/^\d+\.\s*/, "").split(/[;:]/)[0].trim() : "";
      if (s1) return { text: "In simple words, " + q(st.word) + " means " + s1.charAt(0).toLowerCase() + s1.slice(1).replace(/\.$/, "") + ".", refs: [], focus: { kind: "word", word: st.word }, suggest: ["Example verse"] };
    }
    if (needModel === "simple" && st.kind === "person" && st.person) return await answerPerson({ id: st.person, mode: "who" }, st);
    if (r.persons && r.persons.length && PEO) { var p = PEO.byId[r.persons[0]]; if (p) { var a = await answerPerson({ id: p.id, mode: "who" }, st); a.text = "I can't reason that out in Lite mode, but here's what I know about " + shortName(p) + ". " + a.text; return a; } }
    var sq = needModel === "more" || r.fu ? (st.q || "") + " " + qs : r.q;
    var av = adviceVerses(r.q);
    if (av.length && (r.qtype === "advice" || r.qtype === "how")) return { text: "Here's what the Bible says that can help:\n\n" + av.slice(0, 3).map(function (v) { return niceRef(v.ref) + ": " + quoteShort(v, 240); }).join("\n\n"), refs: av, focus: { kind: "topic", topic: r.q, cites: av.map(function (v) { return v.ref; }) }, suggest: ["Tell me more", "Explain it simpler"] };
    var out = await answerSearch(sq, r, "ask");
    out.focus = { kind: "topic", topic: r.q, cites: (out.refs || []).map(function (v) { return v.ref; }) };
    return out;
  }

  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest(".b3-full"); if (!b) return; e.preventDefault();
    setPrefs({ lite: false }); try { L().setConfig({}); } catch (x) {}
    b.disabled = true; b.textContent = "\u2713 Full model on";
    var t = window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast; if (t) t("Full model on. It downloads once, the first time a question needs it.");
  });
  var LEX_STOP = { what: 1, which: 1, word: 1, words: 1, greek: 1, hebrew: 1, aramaic: 1, original: 1, mean: 1, means: 1, meaning: 1, used: 1, does: 1, the: 1, for: 1, and: 1, this: 1, that: 1, here: 1, verse: 1, verses: 1, language: 1, each: 1, time: 1, times: 1, same: 1, different: 1, difference: 1, between: 1, there: 1, with: 1, from: 1, how: 1, why: 1, translated: 1, translate: 1, behind: 1, john: 1 };
  async function lexiconForRefs(refs, question) {
    var verses = [];
    (refs || []).forEach(function (r) {
      if (r == null || r.bookIdx == null) return;
      for (var v = r.from || 1; v <= (r.to || r.from || 1) && verses.length < 6; v++) verses.push([r.bookIdx, r.chapter, v]);
      if (r.chapter2) for (var v2 = 1; v2 <= (r.to2 || 1) && verses.length < 6; v2++) verses.push([r.bookIdx, r.chapter2, v2]);
    });
    if (!verses.length) return "";
    var qw = (String(question || "").toLowerCase().match(/[a-z]{3,}/g) || []).filter(function (w) { return !LEX_STOP[w]; });
    var stemOk = function (en) { var e = enStem(en); return qw.some(function (w) { var s = enStem(w); return s.length >= 3 && (e.indexOf(s) === 0 || s.indexOf(e) === 0) && Math.min(e.length, s.length) >= 3; }); };
    var out = [], defs = {}, defOrder = [];
    for (var i = 0; i < verses.length; i++) {
      var b = verses[i][0], c = verses[i][1], vn = verses[i][2], P = b < 39 ? "H" : "G";
      var ob = await origBook(b), line = ob && ob[c - 1] && ob[c - 1][vn - 1];
      if (!line) continue;
      var tagged = null; try { tagged = await kjvTagged(b); } catch (e) {}
      var tags = tagsOf(tagged && tagged[c - 1] && tagged[c - 1][vn - 1]);
      var nums = String(line).replace(/\u00b6/g, "").trim().split(/\s+/).map(function (t) { var k = t.lastIndexOf("|"); return k > 0 ? +t.slice(k + 1) : 0; }).filter(Boolean);
      var inVerse = {}; nums.forEach(function (n) { inVerse[n] = 1; });
      var ents = {}; for (var j = 0; j < nums.length; j++) { var n0 = nums[j]; if (ents[n0] === undefined) ents[n0] = await lex(P, n0); }
      var nameOf = function (n) { var e = ents[n]; return (e && e[1] ? e[1].normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "?") + " (Strong's " + P + n + ")"; };
      var hitNum = function (n) { var e = ents[n]; if (!e) return false; if (!qw.length) return true;
        var en = tags.filter(function (x) { return x.nums.indexOf(n) >= 0; }).map(function (x) { return x.en; });
        return en.some(stemOk) || String(e[4] || "").toLowerCase().split(/[^a-z]+/).some(function (w) { return w && stemOk(w); }); };
      var pairs = [], seenN = {};
      tags.forEach(function (t) { t.nums.forEach(function (n) { if (!inVerse[n] || !hitNum(n)) return; seenN[n] = 1; pairs.push("\"" + t.en + "\" = " + nameOf(n)); }); });
      nums.forEach(function (n) { if (!seenN[n] && hitNum(n) && ents[n]) { seenN[n] = 1; pairs.push(nameOf(n) + " (no single KJV word)"); } });
      if (pairs.length > 12) pairs = pairs.slice(0, 12);
      if (!pairs.length) continue;
      Object.keys(seenN).forEach(function (n) { var k = P + n; if (!defs[k] && ents[n]) { defs[k] = nameOf(n) + ": " + String(ents[n][3] || "").replace(/\s+/g, " ").slice(0, 330) + (ents[n][4] ? " (KJV renders it: " + ents[n][4] + ")" : ""); defOrder.push(k); } });
      out.push(bookName(b) + " " + c + ":" + vn + " (" + (P === "H" ? "Hebrew" : "Greek") + ", KJV words in verse order): " + pairs.join("; "));
    }
    if (!out.length) return "";
    return out.join("\n") + "\nDefinitions (Strong's dictionary):\n" + defOrder.map(function (k) { return "- " + defs[k]; }).join("\n");
  }
  window.BibleyV3 = { id: ID, version: "3.0", conversation: "9.0", lexiconForRefs: lexiconForRefs, strongs: lexId, _guard: function (t) { return people().then(function (P) { return factGuard(t, P); }); }, generate: generate, route: route, understand: understand, people: people, classify: function (q) { return router().then(function () { return classify(q); }); },
    prefs: prefs, setPrefs: setPrefs, downloadAll: downloadAll, cachedCount: cachedCount, clearData: clearData, files: ALL_FILES, sizeMB: SIZE_MB,
    _t: { targetWord: targetWord, defineTerm: defineTerm, tnorm: tnorm, hcons: hcons, gnorm: gnorm, modernize: modernize, factGuard: function (t) { return factGuard(t, PEO); }, qType: qType, relQuestion: relQuestion, convMessages: convMessages, repairInline: repairInline } };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
// Bibley Offline AI (Gemma), 2026-12-29, sw bibley-v162.
// On-device Google Gemma for the Study Assistant chat: a Model Manager with condensed preset GGUF models, and a
// "Cloud AI / On-device (Gemma)" switch. Inference is llama.cpp compiled to WebAssembly through wllama 4.0.0
// (vendored in vendor/wllama/, MIT): WebGPU when the browser has a real GPU adapter, multi-threaded WASM SIMD on the
// CPU when the page is cross-origin isolated (Bibley's service worker adds COOP/COEP), else single-threaded WASM.
// Models are saved in the Origin Private File System by bibley-gemma-worker.js and never leave the device; the
// on-device chat sends no text to any server.
//
// Design credit: the Model Manager is inspired by MobiInfer-Android (github.com/fengerhu1/MobiInfer-Android, Copyright 2026
// Erhu Feng, Apache-2.0 + commercial-use terms): its ModelInfo catalog fields (hfRepo / hfBranch / file names /
// byte sizes / bundleManifestFile = "SHA256SUMS"), RamTier memory tiers, StoragePreflight (256 MiB headroom), HTTP
// Range resume with pause / resume / cancel / delete, and AdaptiveColumnLayout (single column capped at 720px, wider
// layout on tablets and unfolded foldables). This file is Bibley's own JavaScript; no MobiInfer source was copied.
// See THIRD-PARTY-NOTICES.md. Not portable to a browser and left out: Hexagon NPU, Vulkan, FastRPC, LES expert
// streaming, image generation.
(function () {
  "use strict";
  var LS = "bibley_gemma_v1", LS_MIRROR = "bibley_gemma_mirror", LS_PRIV = "bibley_gemma_private_convos";
  var CATALOG_VERSION = 1;
  var HF = "https://huggingface.co/";
  var ENGINE_JS = "vendor/wllama/wllama.js", ENGINE_WASM = "vendor/wllama/wllama.wasm", ENGINE_CACHE = "bibley-gemma-engine-v1";
  var TERMS_URL = "https://ai.google.dev/gemma/terms", PUP_URL = "https://ai.google.dev/gemma/prohibited_use_policy";
  var TERMS_NOTICE = "Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms";
  var MARGIN = 256 * 1024 * 1024; // StoragePreflight safety headroom

  // ---- Preset catalog (MobiInfer ModelInfo-style). SHA256SUMS = the git-LFS SHA-256 of each file at the pinned
  // revision, read from the Hugging Face API on 2026-12-29 and checked against real downloads. All repos ungated.
  var CATALOG = [
    { id: "gemma3-270m", tier: "Tiny", displayName: "Gemma 3 270M", upstream: "google/gemma-3-270m-it", quant: "Q4_K_S", params: "270M",
      hfRepo: "Felladrin/gguf-sharded-Q4_K_S-gemma-3-270m-it", hfBranch: "df0fbd9ea87b660378368bf88c1aab3c165c0913",
      ggufFiles: [["model.shard-00001-of-00002.gguf", 185259104], ["model.shard-00002-of-00002.gguf", 64630688]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "0abe6583f9b31f59981479a8ad51be3f34ec2ce22c0b995cfb54b19509a835c4  model.shard-00001-of-00002.gguf\n" +
        "b1fa18344ca715a8c0ac24f1e963c45a9df548433373cb13bee006a418358f72  model.shard-00002-of-00002.gguf\n",
      minRamGb: 2, recRamGb: 3, needsWebGPU: false, nCtx: 2048, maxNew: 220, clip: 700,
      speed: "Fastest", quality: "Short, simple answers", desc: "The smallest Gemma. Quick on any phone, but its answers are basic and often get facts wrong: best for quick questions about a verse in front of you." },
    { id: "gemma3-1b", tier: "Small", displayName: "Gemma 3 1B", upstream: "google/gemma-3-1b-it", quant: "Q4_K_S", params: "1B",
      hfRepo: "Felladrin/gguf-sharded-Q4_K_S-gemma-3-1b-it", hfBranch: "e48b9d7a3c543b7e33fd75271b3acf2527ce9bdb",
      ggufFiles: [["model.shard-00001-of-00003.gguf", 327382272], ["model.shard-00002-of-00003.gguf", 316867104], ["model.shard-00003-of-00003.gguf", 136744224]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "cdff44ab79d76f22b8fa21cbba368442a7b16ed247633bc6aba282608b59542a  model.shard-00001-of-00003.gguf\n" +
        "531d5601b41a050244ead38ab51f0b688f2b267f593dcb5a2ec6109281267f13  model.shard-00002-of-00003.gguf\n" +
        "49bf12730642280df25ad5d8eea424080b3e05c0fbed494f267047477e4966ef  model.shard-00003-of-00003.gguf\n",
      minRamGb: 3, recRamGb: 4, needsWebGPU: false, nCtx: 3072, maxNew: 320, clip: 1500,
      speed: "Fast", quality: "Good everyday answers", desc: "The best balance for phones and tablets: clear answers with verse references." },
    { id: "gemma2-2b", tier: "Medium", displayName: "Gemma 2 2B", upstream: "google/gemma-2-2b-it", quant: "Q4_K_S", params: "2.6B",
      hfRepo: "Felladrin/gguf-sharded-Q4_K_S-gemma-2-2b-it", hfBranch: "4b4a2cc881dc67c3dceab410a42fc91dd01a26c4",
      ggufFiles: [["model.shard-00001-of-00004.gguf", 489878752], ["model.shard-00002-of-00004.gguf", 489957472], ["model.shard-00003-of-00004.gguf", 483450944], ["model.shard-00004-of-00004.gguf", 175365024]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "4a1055dd1c9d8f4da9796762b9386c1df3fb219d68c516041eaeff9ce9615576  model.shard-00001-of-00004.gguf\n" +
        "cfaf887355d451eef8aa96f26a552e9c3c3fd011bc21f95f00200ac3636da9ea  model.shard-00002-of-00004.gguf\n" +
        "5316b6297f1dfcf3cf28fb35efcb4aa422b4302adacf3acee66ad663b0f77c0e  model.shard-00003-of-00004.gguf\n" +
        "8272640e0f7ac680058792e35048bfcff7a075d3781a2b1ecaa0321015c546c2  model.shard-00004-of-00004.gguf\n",
      minRamGb: 6, recRamGb: 8, needsWebGPU: false, nCtx: 4096, maxNew: 400, clip: 2200,
      speed: "Medium", quality: "Fuller, more careful answers", desc: "For tablets and computers. Much better answers; slow on a phone's processor." },
    { id: "gemma3-4b", tier: "Large", displayName: "Gemma 3 4B", upstream: "google/gemma-3-4b-it", quant: "Q4_K_S", params: "4B",
      hfRepo: "Felladrin/gguf-sharded-Q4_K_S-gemma-3-4b-it", hfBranch: "fe78e38a43a206ddd52a7457ae811d2928e49992",
      ggufFiles: [["model.shard-00001-of-00005.gguf", 557026144], ["model.shard-00002-of-00005.gguf", 550132544], ["model.shard-00003-of-00005.gguf", 550450112], ["model.shard-00004-of-00005.gguf", 546035520], ["model.shard-00005-of-00005.gguf", 174150208]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "a91cf24ad26c254daca1ce37ce973ea4964722e92614bb126e173f80fd2d9d6e  model.shard-00001-of-00005.gguf\n" +
        "56488a5c874e3031a0534d024b158c572a08f42e4be73d384a2ce21ca4070787  model.shard-00002-of-00005.gguf\n" +
        "af054ffa4a44c9326461c01f2b84086c9c52d970141b6f2694665c15fcfde168  model.shard-00003-of-00005.gguf\n" +
        "db8354c51a856fbc21534973d9b3557ee482a200c654f1fa61b4a7b614a4fea7  model.shard-00004-of-00005.gguf\n" +
        "677449041b01bec935b302d7aa38ba78ba174f721f3917d0874d021addcf8050  model.shard-00005-of-00005.gguf\n",
      minRamGb: 8, recRamGb: 8, needsWebGPU: true, nCtx: 4096, maxNew: 450, clip: 2500,
      speed: "Slower", quality: "Best answers", desc: "For computers with a graphics chip (WebGPU) and 8 GB of memory or more." },
    // ---- From MobiInfer-Android's own catalog (ModelInfo.kt): the two entries a browser can run. Same files and the same
    // sources MobiInfer downloads from (ModelScope first, raced against the identical Hugging Face file, first to answer
    // wins); SHA-256 from ModelScope's / Hugging Face's LFS records (MobiInfer pins no hash for these two). Its 15-35B MoE
    // Hexagon bundles (Qwen4-35B-A3B, Qwen3.5-35B-A3B, MiniCPM5-15B-A2.5B, MiniCPM-V 4.7, Sage-A1.5, Qwen3-30B-A3B) need the
    // Snapdragon NPU and expert streaming and are left out.
    { id: "qwen3-vl-4b", group: "mobiinfer", tier: "MobiInfer", displayName: "Qwen3-VL-4B", upstream: "Qwen/Qwen3-VL-4B-Instruct (text only, no image encoder)", quant: "Q4_K_M", params: "4B",
      mobiinferId: "qwen3-vl-4b-instruct",
      sources: [{ ms: "Qwen/Qwen3-VL-4B-Instruct-GGUF", rev: "1813bcf9426c995f21c6e674692d3406df7c1f4b" }, { hf: "Qwen/Qwen3-VL-4B-Instruct-GGUF", rev: "1cd86afb9a95c410a6038ab3b40d8b578c892266" }],
      ggufFiles: [["Qwen3VL-4B-Instruct-Q4_K_M.gguf", 2497281664]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a  Qwen3VL-4B-Instruct-Q4_K_M.gguf\n",
      minRamGb: 8, recRamGb: 8, needsWebGPU: false, forms: ["tablet", "computer"], nCtx: 4096, maxNew: 450, clip: 2500,
      speed: "Slow without WebGPU", quality: "Strong answers", desc: "Qwen's 4B model from MobiInfer's list, used for text only. Computer recommended: about 2.5 GB, and it needs 8 GB of memory." },
    { id: "qwen3.5-9b", group: "mobiinfer", tier: "MobiInfer", displayName: "Qwen3.5-9B", upstream: "Qwen/Qwen3.5-9B", quant: "Q4_K_M", params: "9B",
      mobiinferId: "qwen3.5-9b-q4km.gguf (text encoder of MobiInfer's MOSS-Image bundle)",
      sources: [{ ms: "fengerhu1/moss-image-hexagon", rev: "e8141eb7d0f94832c02ab803955f63e85f06141a" }, { hf: "unsloth/Qwen3.5-9B-GGUF", rev: "3885219b6810b007914f3a7950a8d1b469d598a5", remote: "Qwen3.5-9B-Q4_K_M.gguf" }],
      ggufFiles: [["qwen3.5-9b-q4km.gguf", 5680522464]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8  qwen3.5-9b-q4km.gguf\n",
      minRamGb: 8, recRamGb: 16, needsWebGPU: true, forms: ["computer"], thinking: true, nCtx: 4096, maxNew: 500, clip: 3000,
      speed: "Needs a strong computer", quality: "Best answers", desc: "MobiInfer's 9B Qwen3.5. Strong desktops only: a 5.7 GB download that needs a graphics chip (WebGPU) and about 16 GB of memory." }
  ];
  function parseSums(txt) { var o = {}; String(txt || "").split("\n").forEach(function (l) { var m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(l.trim()); if (m) o[m[2]] = m[1]; }); return o; }
  CATALOG.forEach(function (m) { var s = parseSums(m.SHA256SUMS); m.totalBytes = m.ggufFiles.reduce(function (a, f) { return a + f[1]; }, 0); m.files = m.ggufFiles.map(function (f) { return { name: f[0], bytes: f[1], sha256: s[f[0]] }; }); });
  function byId(id) { for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].id === id) return CATALOG[i]; return null; }
  // Every source for one file; the worker races them and keeps the first that answers (MobiInfer's ModelDownloadMirrors idea).
  function fileUrls(m, name) {
    var urls = [], hfPath = null;
    (m.sources || [{ hf: m.hfRepo, rev: m.hfBranch }]).forEach(function (src) {
      var remote = src.remote || name;
      if (src.ms) urls.push("https://modelscope.cn/models/" + src.ms + "/resolve/" + src.rev + "/" + remote);
      if (src.hf) { hfPath = src.hf + "/resolve/" + src.rev + "/" + remote; urls.push(HF + hfPath); }
    });
    var mir = ""; try { mir = localStorage.getItem(LS_MIRROR) || ""; } catch (e) {}
    if (mir && /^https?:\/\//.test(mir) && hfPath) return [mir.replace(/\/?$/, "/") + hfPath];   // tests / a self-hosted mirror
    return urls;
  }

  // ---- settings ----
  function cfg() { var c = {}; try { c = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) {} return { mode: c.mode === "gemma" ? "gemma" : (c.mode === "phone" && NL() ? "phone" : "cloud"), model: byId(c.model) ? c.model : "", engine: c.engine === "cpu" ? "cpu" : "auto" }; }
  function setCfg(p) { var c = Object.assign(cfg(), p || {}); try { localStorage.setItem(LS, JSON.stringify(c)); } catch (e) {} emit(); return c; }

  // ---- device profile (MobiInfer RamTier, adapted to what a browser can see) ----
  var devP = null;
  function formFactor() {
    var n = navigator, ua = n.userAgent || "", tp = n.maxTouchPoints || 0, sc = window.screen || {};
    var side = Math.min(sc.width || innerWidth, sc.height || innerHeight), wide = Math.max(sc.width || innerWidth, sc.height || innerHeight);
    var ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && tp > 1);
    var mobileUA = (n.userAgentData && n.userAgentData.mobile) || /Android.+Mobile|iPhone|iPod|Mobi/i.test(ua);
    if (ipad || (/Android/i.test(ua) && !/Mobile/i.test(ua)) || (tp > 0 && side >= 600 && side <= 1100 && !/Windows|Macintosh|CrOS|Linux x86/.test(ua))) return "tablet";
    if (mobileUA || (tp > 0 && side < 600)) return "phone";
    return wide && side < 600 && tp > 0 ? "phone" : "computer";
  }
  function foldable() { try { return !!(matchMedia("(horizontal-viewport-segments: 2)").matches || matchMedia("(vertical-viewport-segments: 2)").matches || (window.screen && screen.isExtended === false && navigator.devicePosture && navigator.devicePosture.type === "folded")); } catch (e) { return false; } }
  function ramTier(gb) { return gb <= 0 ? "unknown" : gb < 6 ? "<=6 GB" : gb < 11 ? "8 GB" : gb < 14 ? "12 GB" : gb < 20 ? "16 GB" : "24 GB+"; }
  function device(force) {
    if (devP && !force) return devP;
    devP = (async function () {
      var ff = formFactor(), dm = navigator.deviceMemory, guessed = !(dm > 0);
      var ram = dm > 0 ? dm : ff === "phone" ? 4 : ff === "tablet" ? 6 : 8;
      var gpu = { ok: false, why: "no WebGPU in this browser" };
      try {
        if (navigator.gpu) {
          var a = await Promise.race([navigator.gpu.requestAdapter(), new Promise(function (r) { setTimeout(function () { r(null); }, 3000); })]);
          if (!a) gpu.why = "no graphics adapter";
          else {
            var info = a.info || {}, fb = !!(a.isFallbackAdapter || info.isFallbackAdapter) || /swiftshader/i.test((info.architecture || "") + " " + (info.description || "") + " " + (info.vendor || ""));
            var lim = a.limits || {};
            gpu = { ok: !fb, why: fb ? "software adapter only" : "", vendor: info.vendor || "", arch: info.architecture || "", maxBuffer: lim.maxBufferSize || 0, maxStorage: lim.maxStorageBufferBindingSize || 0, f16: a.features && a.features.has ? a.features.has("shader-f16") : false };
            if (gpu.ok && gpu.maxBuffer && gpu.maxBuffer < 256 * 1048576) { gpu.ok = false; gpu.why = "graphics buffers too small"; }
          }
        }
      } catch (e) { gpu.why = "WebGPU didn't start"; }
      var coi = !!self.crossOriginIsolated && typeof SharedArrayBuffer === "function", hc = navigator.hardwareConcurrency || 4;
      var opfs = !!(navigator.storage && navigator.storage.getDirectory);
      var ua = navigator.userAgent || "", webview = /; wv\)|OliverApp\//.test(ua) || location.hostname === "appassets.androidplatform.net";
      return { form: ff, foldable: foldable(), webview: webview, appName: /OliverApp\//.test(ua) ? "the Bibley app" : webview ? "an in-app browser" : "", ramGb: ram, ramGuessed: guessed, ramTier: ramTier(ram), gpu: gpu, coi: coi, threads: coi ? Math.max(1, Math.min(4, hc - (ff === "computer" ? 2 : 1))) : 1, cores: hc, opfs: opfs };
    })();
    return devP;
  }
  function recommend(d) {
    if (!d) return "gemma3-1b";
    // The Android app's WebView is not cross-origin isolated (sw.js leaves COOP/COEP off there), so llama.cpp runs on one
    // thread: only Tiny or Small are sensible.
    // Gemma 3 1B (Small) is the default everywhere; Tiny only where memory is short.
    return d.ramGb >= (d.form === "phone" || d.webview ? 4 : 3) ? "gemma3-1b" : "gemma3-270m";
  }
  // StoragePreflight: remaining payload + 256 MiB headroom must fit in the browser's quota.
  function preflight(m, onDisk, est) {
    var remaining = Math.max(0, m.totalBytes - (onDisk || 0));
    if (!est || !(est.quota > 0)) return { ok: true, remaining: remaining, free: -1 };
    var free = Math.max(0, est.quota - (est.usage || 0));
    return { ok: remaining === 0 || free >= remaining + MARGIN, remaining: remaining, free: free, deficit: Math.max(0, remaining + MARGIN - free) };
  }
  // 2026-12-29: the two MobiInfer models download and verify, but loading them could not be checked yet (the test machine
  // ran out of memory), so they stay off until that is verified. localStorage bibley_gemma_mobiinfer = "1" shows them.
  function miOn() { try { return localStorage.getItem("bibley_gemma_mobiinfer") === "1"; } catch (e) { return false; } }
  function shown(m, d) { if (m.group === "mobiinfer" && !miOn()) return false; return !m.forms || m.forms.indexOf(d.form) >= 0; }
  function fit(m, d, pf) {
    if (!shown(m, d)) return { key: "big", text: "Computer only", why: "Made for computers" + (m.forms.indexOf("tablet") >= 0 ? " and big tablets" : "") };
    if (m.needsWebGPU && !d.gpu.ok) return { key: "big", text: "Too big", why: "Needs a graphics chip (WebGPU): " + d.gpu.why };
    if (d.ramGb < m.minRamGb) return { key: "big", text: "Too big", why: "Needs about " + m.minRamGb + " GB of memory; this device has " + (d.ramGuessed ? "about " : "") + d.ramGb + " GB" };
    if (pf && !pf.ok) return { key: "big", text: "Not enough space", why: "Free up about " + fmtBytes(pf.deficit) + " of storage" };
    if (d.webview && !d.gpu.ok && (m.tier === "Medium" || m.tier === "Large")) return { key: "tight", text: "Tight fit", why: "In " + (d.appName || "this app") + " the model runs on one processor thread, so this one is very slow. Tiny or Small work best here" };
    if (m.recRamGb > 8 && d.ramGb >= 8) return { key: "tight", text: "Tight fit", why: "Needs about " + m.recRamGb + " GB of memory; browsers report at most 8 GB, so check that this computer has " + m.recRamGb + " GB or more" };
    if (m.group === "mobiinfer" && !d.gpu.ok) return { key: "tight", text: "Tight fit", why: "Runs on the processor here, so answers are slow" };
    if (d.ramGb < m.recRamGb || (m.tier === "Medium" && !d.gpu.ok && d.form === "phone")) return { key: "tight", text: "Tight fit", why: "It runs, but slowly and may close other apps" };
    return { key: "fits", text: "Fits your device", why: "" };
  }
  function fmtBytes(b) { b = +b || 0; return b >= 1e9 ? (b / 1e9).toFixed(b >= 1e10 ? 0 : 2) + " GB" : b >= 1e6 ? Math.round(b / 1e6) + " MB" : b >= 1e3 ? Math.round(b / 1e3) + " KB" : b + " B"; }

  // ---- store: what is on the device, download state ----
  var W = null, rid = 0, waits = {}, st = {}, subs = [], scanned = null, scanP = null;
  function emit() { subs.forEach(function (f) { try { f(); } catch (e) {} }); paintPill(); }
  function on(f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; }
  function worker() {
    if (W) return W;
    W = new Worker("bibley-gemma-worker.js");
    W.onmessage = function (ev) {
      var m = ev.data || {};
      if (m.rid && waits[m.rid]) { var w = waits[m.rid]; delete waits[m.rid]; m.t === "err" ? w.no(new Error(m.error)) : w.ok(m); if (m.t !== "deleted") return; }
      var s = m.id ? (st[m.id] = st[m.id] || {}) : null;
      if (m.t === "prog") { s.state = m.phase === "verify" ? "verifying" : "downloading"; s.loaded = m.loaded; s.total = m.total; s.bps = m.bps; s.file = m.file; }
      else if (m.t === "done") { s.state = "ready"; s.loaded = s.total = m.total; s.error = ""; markScan(m.id, m.total, m.files, true); try { toastSafe(byId(m.id).displayName + " is downloaded and verified"); } catch (e) {} }
      else if (m.t === "paused") { s.state = "paused"; s.loaded = m.loaded; markScan(m.id, m.loaded, null, false); }
      else if (m.t === "cancelled" || m.t === "deleted") { st[m.id] = { state: "none" }; if (scanned) delete scanned[m.id]; }
      else if (m.t === "err") { s.state = "error"; s.error = m.error; if (m.code === "sha" && scanned) delete scanned[m.id]; }
      emit();
    };
    W.onerror = function (e) { Object.keys(st).forEach(function (k) { if (st[k].state === "downloading" || st[k].state === "verifying") { st[k].state = "error"; st[k].error = "The download helper stopped" + (e && e.message ? ": " + e.message : ""); } }); W = null; emit(); };
    return W;
  }
  function call(msg) { return new Promise(function (ok, no) { var id = ++rid; waits[id] = { ok: ok, no: no }; msg.rid = id; try { worker().postMessage(msg); } catch (e) { delete waits[id]; no(e); } }); }
  function markScan(id, bytes, files, complete) { scanned = scanned || {}; var x = scanned[id] = scanned[id] || { manifest: { files: {} } }; x.bytes = bytes; if (files) x.manifest.files = files; x.manifest.complete = complete; }
  function scan(force) {
    if (scanP && !force) return scanP;
    if (!window.Worker || !(navigator.storage && navigator.storage.getDirectory)) { scanned = {}; return Promise.resolve(scanned); }
    scanP = call({ t: "scan" }).then(function (r) { scanned = r.models || {}; Object.keys(scanned).forEach(function (id) { var s = st[id] = st[id] || {}; if (s.state === "downloading" || s.state === "verifying") return; s.state = isComplete(id) ? "ready" : scanned[id].bytes > 0 ? "paused" : "none"; s.loaded = scanned[id].bytes; s.total = (byId(id) || {}).totalBytes; }); emit(); return scanned; },
      function () { scanned = scanned || {}; return scanned; });
    return scanP;
  }
  function isComplete(id) {
    var m = byId(id), x = scanned && scanned[id]; if (!m || !x || !x.manifest) return false;
    return m.files.every(function (f) { var v = x.manifest.files && x.manifest.files[f.name]; return v && v.sha256 === f.sha256 && v.bytes === f.bytes && (!x.sizes || x.sizes[f.name] === undefined || x.sizes[f.name] === f.bytes); });
  }
  function state(id) { var s = st[id] || {}; return Object.assign({ state: isComplete(id) ? "ready" : "none", loaded: 0, total: (byId(id) || {}).totalBytes }, s); }
  function hasModel(id) { id = id || cfg().model; return !!id && isComplete(id); }
  function anyModel() { return CATALOG.filter(function (m) { return isComplete(m.id); }).map(function (m) { return m.id; }); }
  function usedBytes() { var n = 0; if (scanned) Object.keys(scanned).forEach(function (k) { n += scanned[k].bytes || 0; }); return n; }
  async function persist() { try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) return await navigator.storage.persist(); return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch (e) { return false; } }
  async function estimate() { try { return navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null; } catch (e) { return null; } }
  async function cacheEngine() {
    try { var c = await caches.open(ENGINE_CACHE); for (var u of [ENGINE_JS, ENGINE_WASM]) { var abs = new URL(u, document.baseURI).href; if (!(await c.match(abs))) { var r = await fetch(abs, { cache: "reload" }); if (r.ok) await c.put(abs, r); } } return true; } catch (e) { return false; }
  }
  async function download(id) {
    var m = byId(id); if (!m) throw new Error("unknown model");
    if (!(navigator.storage && navigator.storage.getDirectory)) throw new Error("This browser can't save AI models on the device (no private file storage). Try Chrome, Edge, Safari 17+ or Firefox.");
    if (navigator.onLine === false) throw new Error("You're offline. Connect to download " + m.displayName + ".");
    var pf = preflight(m, (scanned && scanned[id] && scanned[id].bytes) || 0, await estimate());
    if (!pf.ok) throw new Error("Not enough space: free up about " + fmtBytes(pf.deficit) + " first.");
    persist(); cacheEngine();
    st[id] = Object.assign(st[id] || {}, { state: "downloading", total: m.totalBytes, error: "" }); emit();
    worker().postMessage({ t: "dl", id: id, catalog: CATALOG_VERSION, files: m.files.map(function (f) { return { name: f.name, bytes: f.bytes, sha256: f.sha256, urls: fileUrls(m, f.name) }; }) });
    if (!cfg().model) setCfg({ model: id });
  }
  function pause(id) { worker().postMessage({ t: "pause", id: id }); }
  function cancel(id) { worker().postMessage({ t: "cancel", id: id }); }
  async function remove(id) { if (eng && eng.id === id) await unload(); await call({ t: "delete", id: id }); st[id] = { state: "none" }; if (scanned) delete scanned[id]; if (cfg().model === id) setCfg({ model: anyModel()[0] || "" }); emit(); }

  // ---- engine: llama.cpp (wllama) ----
  var eng = null, engP = null, WL = null, curAc = null;
  async function opfsBlobs(m) {
    var d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("bibley-gemma")).getDirectoryHandle(m.id);
    var out = []; for (var i = 0; i < m.files.length; i++) out.push(await (await d.getFileHandle(m.files[i].name)).getFile());
    return out;
  }
  async function engineUrl(u) {
    var abs = new URL(u, document.baseURI).href;
    try { var c = await caches.open(ENGINE_CACHE), hit = await c.match(abs); if (!hit) { var r = await fetch(abs); if (r.ok) { await c.put(abs, r.clone()); } } } catch (e) {}
    return abs;
  }
  function loadEngine(id, onProg) {
    var m = byId(id || cfg().model); if (!m) return Promise.reject(new Error("Pick a Gemma model first"));
    if (eng && eng.id === m.id) return Promise.resolve(eng);
    if (engP && engP.id === m.id) return engP.p;
    var p = (async function () {
      if (eng) await unload();
      if (!isComplete(m.id)) { await scan(true); if (!isComplete(m.id)) throw Object.assign(new Error(m.displayName + " isn't downloaded yet"), { code: "nomodel" }); }
      var prog = function (t, pc) { if (onProg) try { onProg({ text: t, percent: pc }); } catch (e) {} };
      prog("Starting the on-device engine\u2026", 5);
      var js = await engineUrl(ENGINE_JS), wasm = await engineUrl(ENGINE_WASM);
      WL = WL || await import(js);
      var d = await device(), blobs = await opfsBlobs(m), useGpu = cfg().engine !== "cpu" && d.gpu.ok, last = null;
      var tries = useGpu ? [true, false] : [false];
      for (var i = 0; i < tries.length; i++) {
        var wl = new WL.Wllama({ default: wasm }, { suppressNativeLog: true, logger: { debug: function () {}, log: function () {}, info: function () {}, warn: function () {}, error: function (x) { console.warn("[Bibley Gemma]", x); } } });
        try {
          prog("Loading " + m.displayName + (tries[i] ? " on the graphics chip\u2026" : " on the processor\u2026"), 40);
          await wl.loadModel(blobs, { n_ctx: m.nCtx, n_batch: 256, n_threads: d.threads, n_gpu_layers: tries[i] ? 999 : 0 });
          var tmpl = null; try { tmpl = wl.getChatTemplate ? wl.getChatTemplate() : null; } catch (e) {}
          eng = { id: m.id, wl: wl, gpu: tries[i], threads: (function () { try { return wl.getNumThreads(); } catch (e) { return d.threads; } })(), multi: (function () { try { return wl.isMultithread(); } catch (e) { return false; } })(), template: !!tmpl };
          prog(m.displayName + " is ready", 100); emit();
          return eng;
        } catch (e) { last = e; try { await wl.exit(); } catch (x) {} }
      }
      throw last || new Error("The engine couldn't load " + m.displayName);
    })();
    engP = { id: m.id, p: p };
    p.then(function () { engP = null; }, function () { engP = null; });
    return p;
  }
  async function unload() { var e = eng; eng = null; if (e) { try { await e.wl.exit(); } catch (x) {} } emit(); }

  // Gemma chat template. The GGUF carries Gemma's own Jinja template and llama.cpp applies it; this is the fallback
  // for a file without one. Gemma has no system role: the system text goes at the top of the first user turn.
  function gemmaPrompt(msgs) {
    var sys = "", out = "<bos>", first = true;
    msgs.forEach(function (x) {
      if (x.role === "system") { sys += (sys ? "\n\n" : "") + x.content; return; }
      var role = x.role === "assistant" ? "model" : "user", c = String(x.content || "").trim();
      if (role === "user" && first && sys) { c = sys + "\n\n" + c; first = false; } else if (role === "user") first = false;
      out += "<start_of_turn>" + role + "\n" + c + "<end_of_turn>\n";
    });
    return out + "<start_of_turn>model\n";
  }
  function stripThink(t) { return String(t || "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/<\/?think>/g, "").replace(/^\s+/, ""); }
  function clip(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "\u2026" : t; }
  function systemPrompt(m) {
    var depth = ""; try { depth = localStorage.getItem("bibley_ai_depth_v1") || ""; } catch (e) {}
    var s = "You are Bibley, a warm and careful Bible study helper. Answer in plain words" + (m.tier === "Tiny" ? ", in 2 or 3 short sentences." : ", in 3 to 6 short sentences.") +
      " Base your answer on the Bible and name references like John 3:16. Only quote verses you are sure of; never invent verses, quotes, Hebrew or Greek words. If Christians disagree, say so kindly. If you don't know, say so.";
    if (depth === "simple") s += " Use very simple words."; else if (depth === "deep" && m.tier !== "Tiny") s += " Add brief background and one or two cross-references.";
    return s;
  }
  // Gemma 3 270M often stops at once or talks about itself under a long system text; a short one plus one worked example
  // makes it answer (tested on 2026-12-29: John 3:16 / Moses / grace / why did Jesus die).
  var EXAMPLE = [{ role: "user", content: "What is prayer?" }, { role: "assistant", content: "Prayer is talking with God and listening to him. Jesus taught his followers how to pray in the Lord's Prayer (Matthew 6:9-13), and Paul says to pray about everything instead of worrying (Philippians 4:6)." }];
  function buildMessages(q, ctx, m, retry) {
    ctx = ctx || {};
    var tiny = m.tier === "Tiny";
    var msgs = retry ? [] : [{ role: "system", content: tiny ? "You are a kind Bible study helper. Answer in 2 or 3 plain sentences and name a Bible verse." : systemPrompt(m) }];
    if (tiny || retry) EXAMPLE.forEach(function (x) { msgs.push({ role: x.role, content: x.content }); });
    var hist = (ctx.history || []).slice(m.tier === "Tiny" ? -2 : -4);
    hist.forEach(function (h) { if (h && h.content) msgs.push({ role: h.role === "user" ? "user" : "assistant", content: clip(h.content, m.tier === "Tiny" ? 200 : 360) }); });
    var s0 = msgs[0] && msgs[0].role === "system" ? 1 : 0;
    while (msgs.length > s0 && msgs[s0].role !== "user") msgs.splice(s0, 1);
    for (var i = s0 + 1; i < msgs.length; i++) if (msgs[i].role === msgs[i - 1].role) { msgs[i - 1].content += "\n" + msgs[i].content; msgs.splice(i, 1); i--; }
    var p = "", vs = (ctx.verses || []).slice(0, m.tier === "Tiny" ? 2 : 4);
    var named = vs.length && ctx.chapterRef && !vs.some(function (v) { return String(v.ref).indexOf(ctx.chapterRef + ":") === 0; });
    if (vs.length) p += "Verses the question names (KJV):\n" + vs.map(function (v) { return v.ref + " " + clip(v.text, 320); }).join("\n");
    if (ctx.chapterRef && !named) {
      p += (p ? "\n" : "") + "The reader has " + ctx.chapterRef + (ctx.version ? " (" + ctx.version + ")" : "") + " open.";
      if (ctx.ref) p += " Selected verse: " + ctx.ref + (ctx.text ? ' "' + clip(ctx.text, 300) + '"' : "") + ".";
      if (ctx.chapter) p += "\nPassage: " + clip(ctx.chapter, m.clip);
    }
    var u = (p ? p + "\n\n" : "") + (tiny || retry ? "" : "Question: ") + String(q || "").trim();
    if (msgs.length > 1 && msgs[msgs.length - 1].role === "user") msgs[msgs.length - 1].content += "\n\n" + u; else msgs.push({ role: "user", content: u });
    return msgs;
  }
  // ask() streams the answer. The only network use is none: the model is read from this device's storage.
  async function ask(q, opts) {
    opts = opts || {};
    if (cfg().mode === "phone" && !opts.model) return phoneAsk(q, opts);
    var m = byId(opts.model || cfg().model) || byId(anyModel()[0]);
    if (!m || !isComplete(m.id)) { await scan(); m = byId(opts.model || cfg().model) || byId(anyModel()[0]); }
    if (!m || !isComplete(m.id)) throw Object.assign(new Error("Download a Gemma model to use on-device AI"), { code: "nomodel" });
    var e = await loadEngine(m.id, opts.onProgress);
    var ac = new AbortController(); curAc = ac;
    var ctx = Object.assign({}, opts.context || {});
    if (!ctx.verses) ctx.verses = await namedVerses(q);
    var text = "", timings = null, t0 = performance.now(), first = 0;
    var samp = { max_tokens: m.maxNew, temperature: 0.3, top_k: 40, top_p: 0.9, penalty_repeat: 1.1, abortSignal: ac.signal, stream: true };
    for (var attempt = 0; attempt < 2 && !text.trim() && !ac.signal.aborted; attempt++) try {   // an empty answer gets one retry with the worked example and no system text
      var msgs = buildMessages(q, ctx, m, attempt > 0); text = "";
      var it = e.template ? await e.wl.createChatCompletion(Object.assign({ messages: msgs }, m.thinking ? { chat_template_kwargs: { enable_thinking: false } } : {}, samp)) : await e.wl.createCompletion(Object.assign({ prompt: gemmaPrompt(msgs), stop: ["<end_of_turn>", "<start_of_turn>"] }, samp));
      for await (var ch of it) {
        if (ch.timings) timings = ch.timings;
        var c0 = ch.choices && ch.choices[0], d = c0 ? (c0.delta ? c0.delta.content : c0.text) : "";
        if (d) { if (!first) first = performance.now(); text += d; if (opts.onToken) try { opts.onToken(stripThink(text)); } catch (x) {} }
        if (ac.signal.aborted) break;
      }
    } catch (err) { if (!(ac.signal.aborted || (err && /abort/i.test(err.name + " " + err.message)))) throw err; }
    if (curAc === ac) curAc = null;
    text = stripThink(text).replace(/<\/?(?:end_of_turn|start_of_turn)>/g, "").trim();
    var n = timings ? timings.predicted_n : 0, ms = timings ? timings.predicted_ms : 0;
    var tps = n >= 5 && ms > 0 ? n / ms * 1000 : 0;
    return { text: text || (ac.signal.aborted ? "(stopped)" : ""), stopped: ac.signal.aborted, model: m.id, name: m.displayName, gpu: e.gpu, threads: e.threads, tps: tps, firstMs: first ? Math.round(first - t0) : 0, timings: timings,
      note: m.displayName + " \u00b7 on this device (" + (e.gpu ? "graphics chip" : e.threads > 1 ? e.threads + " CPU threads" : "CPU") + ")" + (tps ? " \u00b7 " + tps.toFixed(1) + " tokens/s" : "") + " \u00b7 nothing was sent to a server" };
  }
  // Verses named in the question, from the KJV saved on this device (no network): small models quote far better
  // when the verse text is in front of them.
  async function namedVerses(q) {
    var L = window.BibleyLocalAI; if (!L || !L.findByReference || !L.ensureKJV) return [];
    try { if (!(L.kjvReady && L.kjvReady())) await Promise.race([L.ensureKJV(), new Promise(function (r) { setTimeout(r, 2500); })]); return (L.kjvReady && L.kjvReady()) ? (L.findByReference(q) || []).slice(0, 4) : []; } catch (e) { return []; }
  }
  var stoppedAt = 0;
  function stop() { if (phoneCur) { var n = NL(); if (n) n.stop(); return true; } if (curAc) { stoppedAt = Date.now(); curAc.abort(); return true; } return false; }
  // wllama rejects an internal promise when a generation is aborted; that rejection is expected, not an error.
  window.addEventListener("unhandledrejection", function (e) { var r = e.reason; if (Date.now() - stoppedAt < 5000 && /abort/i.test(String(r && (r.name + " " + r.message) || r))) e.preventDefault(); });

  // ---- privacy: conversations answered on the device are never summarised by the cloud memory ----
  function privSet() { try { return JSON.parse(localStorage.getItem(LS_PRIV)) || []; } catch (e) { return []; } }
  function markPrivate(convoId) { if (!convoId) return; var a = privSet(); if (a.indexOf(convoId) < 0) { a.push(convoId); try { localStorage.setItem(LS_PRIV, JSON.stringify(a.slice(-300))); } catch (e) {} } }
  function blocksMemory(convoId) { return isOn() || (!!convoId && privSet().indexOf(convoId) >= 0); }

  // ---- mode ----
  function isOn() { var m = cfg().mode; return m === "gemma" || m === "phone"; }
  function setMode(v) { setCfg({ mode: v === "gemma" ? "gemma" : v === "phone" && NL() ? "phone" : "cloud" }); if (v === "gemma") scan(); }

  // ---- Phone AI: the Android app's native engine (window.BibleyNativeLLM, MobiInfer) for big models ----
  function NL() { try { var n = window.BibleyNativeLLM; return n && n.isAvailable && n.isAvailable() ? n : null; } catch (e) { return null; } }
  function phoneModels() { var n = NL(); try { return n ? JSON.parse(n.listModels()) : []; } catch (e) { return []; } }
  function phoneReady() { return phoneModels().filter(function (m) { return m.state === "installed" || m.state === "loaded"; }); }
  function openPhone() { var n = NL(); if (n && n.openManager) n.openManager(); }
  var phoneSeq = 0, phoneCur = null;
  function phoneAsk(q, opts) {
    var n = NL(); if (!n) return Promise.reject(new Error("Phone AI is only in the Bibley Android app"));
    var ready = phoneReady();
    if (!ready.length) { openPhone(); return Promise.reject(Object.assign(new Error("Download a Phone AI model first"), { code: "nomodel" })); }
    var pm = ready.filter(function (m) { return m.recommended; })[0] || ready[0];
    var m = { id: pm.id, displayName: pm.name, tier: "Big", clip: 2400, maxNew: 768 };
    return (async function () {
      var ctx = Object.assign({}, opts.context || {});
      if (!ctx.verses) ctx.verses = await namedVerses(q);
      var rid = "bq" + (++phoneSeq) + "-" + Date.now(), text = "", t0 = performance.now(), first = 0;
      if (opts.onProgress) try { opts.onProgress({ text: "Starting " + pm.name + " on this phone\u2026", percent: 10 }); } catch (x) {}
      return await new Promise(function (ok, no) {
        function h(e) {
          var d = e.detail || {}; if (d.requestId !== rid) return;
          if (d.type === "token") { if (!first) first = performance.now(); text += d.text || ""; if (opts.onToken) try { opts.onToken(stripThink(text)); } catch (x) {} }
          else if (d.type === "done" || d.type === "error") {
            window.removeEventListener("bibley-native-llm", h); phoneCur = null;
            if (d.type === "error" && !text) return no(new Error(d.message || "Phone AI stopped"));
            var tps = d.tokensPerSec || 0; text = stripThink(text).trim();
            ok({ text: text || "(stopped)", stopped: false, model: pm.id, name: pm.name, gpu: d.backend !== "cpu", threads: 4, tps: tps, firstMs: first ? Math.round(first - t0) : 0,
              note: pm.name + " \u00b7 on this phone (" + (d.backend === "npu" ? "NPU" : d.backend === "gpu" ? "graphics chip" : "CPU") + ")" + (tps ? " \u00b7 " + tps.toFixed(1) + " tokens/s" : "") + " \u00b7 nothing was sent to a server" });
          }
        }
        window.addEventListener("bibley-native-llm", h); phoneCur = rid;
        n.generate(rid, JSON.stringify(buildMessages(q, ctx, m, false)), JSON.stringify({ model: pm.id, maxTokens: 768, temperature: 0.3 }));
      });
    })();
  }
  function curName() { if (cfg().mode === "phone") { var r = phoneReady(); return r.length ? (r.filter(function (x) { return x.recommended; })[0] || r[0]).name.replace(/^\w+ \u2014 /, "") : "Phone AI"; } var m = byId(cfg().model) || byId(anyModel()[0]); return m ? m.displayName : "Gemma"; }

  // ---- UI helpers ----
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toastSafe(t, ms) { try { if (window.BibleyToast && window.BibleyToast.show) window.BibleyToast.show(t, { ms: ms || 3000 }); else if (window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast) window.BibleyFX.ui.toast(t, ms); } catch (e) {} }
  var SV = function (p, extra) { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || "") + ">" + p + "</svg>"; };
  var IC = {
    chip: SV('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/><path d="M10 10h4v4h-4z"/>'),
    cloud: SV('<path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.34 9.5 4.5 4.5 0 0 0 6.5 19z"/>'),
    dl: SV('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    pause: SV('<path d="M9 5v14M15 5v14"/>'),
    play: SV('<path d="M7 4l12 8-12 8z"/>'),
    x: SV('<path d="M6 6l12 12M18 6L6 18"/>'),
    trash: SV('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    check: SV('<path d="M5 12l5 5 9-11"/>'),
    shield: SV('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
    disk: SV('<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
    phone: SV('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'),
    tablet: SV('<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M11 18h2"/>'),
    computer: SV('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
    stop: SV('<rect x="7" y="7" width="10" height="10" rx="1.5"/>')
  };

  // ---- Model Manager sheet ----
  var sheet = null, lastFocus = null;
  function openManager(focusId) {
    if (sheet) { paintManager(); return; }
    lastFocus = document.activeElement;
    sheet = document.createElement("div");
    sheet.className = "gm-wrap"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", "gmTitle");
    sheet.innerHTML = '<div class="gm-scrim" data-gm="close"></div><div class="gm-sheet"><div class="gm-head"><div><h2 class="gm-title" id="gmTitle">Offline AI \u00b7 Gemma</h2><p class="gm-sub">On-device answers. Nothing you ask leaves this device.</p></div><button type="button" class="gm-x" data-gm="close" aria-label="Close">' + IC.x + '</button></div><div class="gm-body"><div class="gm-side"></div><div class="gm-list" role="list"></div><div class="gm-more"></div></div></div>';
    document.body.appendChild(sheet);
    requestAnimationFrame(function () { if (sheet) sheet.classList.add("open"); });
    sheet.addEventListener("click", onSheetClick);
    sheet.addEventListener("keydown", function (e) { if (e.key === "Escape") closeManager(); });
    unsubM = on(paintManager);
    paintManager();
    Promise.all([device(), scan(true)]).then(function () { paintManager(); if (focusId) { var c = sheet && sheet.querySelector('[data-id="' + focusId + '"]'); if (c) c.scrollIntoView({ block: "nearest" }); } });
    setTimeout(function () { var x = sheet && sheet.querySelector(".gm-x"); if (x) x.focus(); }, 60);
  }
  var unsubM = null, paintT = 0;
  function closeManager() {
    if (!sheet) return; var s = sheet; sheet = null; if (unsubM) { unsubM(); unsubM = null; }
    s.classList.remove("open"); setTimeout(function () { s.remove(); }, 240);
    try { if (lastFocus && lastFocus.focus) lastFocus.focus(); } catch (e) {}
  }
  async function paintManager() {
    if (!sheet) return;
    var d = await device(), est = await estimate(); if (!sheet) return;
    var c = cfg(), rec = recommend(d), side = sheet.querySelector(".gm-side"), list = sheet.querySelector(".gm-list");
    var gpuTxt = d.gpu.ok ? "WebGPU graphics chip" : "Processor (WASM" + (d.threads > 1 ? ", " + d.threads + " threads" : ", 1 thread") + ")";
    var used = usedBytes(), free = est && est.quota ? Math.max(0, est.quota - (est.usage || 0)) : -1;
    var sideH =
      '<div class="gm-card gm-dev"><span class="gm-ic">' + (IC[d.form] || IC.computer) + '</span><div><b>This ' + (d.form === "computer" ? "computer" : d.form) + (d.foldable ? " (foldable)" : "") + "</b><small>" + (d.ramGuessed ? "About " : "") + d.ramGb + " GB memory \u00b7 runs on: " + esc(gpuTxt) + (d.webview && !d.coi ? " \u00b7 in " + esc(d.appName) + " the engine uses one thread, so answers come more slowly" : "") + "</small></div></div>" +
      '<div class="gm-seg" role="radiogroup" aria-label="AI for the Study Assistant chat">' +
        '<button type="button" role="radio" aria-checked="' + (c.mode === "cloud") + '" class="' + (c.mode === "cloud" ? "on" : "") + '" data-gm="mode-cloud">' + IC.cloud + "<span>Cloud AI</span></button>" +
        '<button type="button" role="radio" aria-checked="' + (c.mode === "gemma") + '" class="' + (c.mode === "gemma" ? "on" : "") + '" data-gm="mode-gemma">' + IC.chip + "<span>On-device (Gemma)</span></button>" +
        (NL() ? '<button type="button" role="radio" aria-checked="' + (c.mode === "phone") + '" class="' + (c.mode === "phone" ? "on" : "") + '" data-gm="mode-phone">' + IC.phone + "<span>Phone AI (big model)</span></button>" : "") + "</div>" +
      (NL() ? '<p class="gm-note">Phone AI runs a big model (up to Qwen3.5 35B) with the Bibley app\'s native engine. <button type="button" class="gm-link" data-gm="phone-manage">Phone AI models</button></p>' : "") +
      '<p class="gm-note">' + (c.mode === "gemma" ? (hasModel(c.model) ? "The Study Assistant chat answers with " + esc(curName()) + " on this device, online or offline." : "Download a model below, then the chat answers on this device.") : "Cloud AI answers by default. Switch to On-device to keep every question on this device.") + "</p>" +
      (eng ? '<p class="gm-note">' + IC.check + " " + esc(byId(eng.id).displayName) + " is loaded (" + (eng.gpu ? "graphics chip" : eng.threads + " thread" + (eng.threads > 1 ? "s" : "")) + ').</p>' : "");
    if (side._h !== sideH) { side.innerHTML = side._h = sideH; }
    var more = sheet.querySelector(".gm-more"), moreH =
      '<div class="gm-card gm-store"><span class="gm-ic">' + IC.disk + '</span><div><b>Storage</b><small>Models use ' + fmtBytes(used) + (free >= 0 ? " \u00b7 " + fmtBytes(free) + " free for Bibley" : "") + "</small></div></div>" +
      '<div class="gm-gl">Engine</div><div class="gm-seg gm-seg-sm" role="radiogroup" aria-label="Engine">' +
        '<button type="button" role="radio" aria-checked="' + (c.engine === "auto") + '" class="' + (c.engine === "auto" ? "on" : "") + '" data-gm="eng-auto"><span>Auto</span></button>' +
        '<button type="button" role="radio" aria-checked="' + (c.engine === "cpu") + '" class="' + (c.engine === "cpu" ? "on" : "") + '" data-gm="eng-cpu"><span>Processor only</span></button></div>' +
      '<p class="gm-note">Auto uses the graphics chip (WebGPU) when this device has one, and the processor otherwise. Phones without WebGPU still work, more slowly.</p>' +
      '<div class="gm-terms">' + IC.shield + '<p>' + esc(TERMS_NOTICE) + '. By downloading you agree to the <a href="' + TERMS_URL + '" target="_blank" rel="noopener">Gemma Terms of Use</a> and <a href="' + PUP_URL + '" target="_blank" rel="noopener">Prohibited Use Policy</a>. Models are Google\u2019s Gemma, condensed (4-bit GGUF) and run by llama.cpp in your browser. Gemma can be wrong: check what it says against the Bible.</p></div>';
    if (more._h !== moreH) more.innerHTML = more._h = moreH;
    var showMI = CATALOG.some(function (m) { return m.group === "mobiinfer" && shown(m, d); });
    if (list.getAttribute("data-mi") !== String(showMI)) {
      list.setAttribute("data-mi", String(showMI));
      list.innerHTML = '<div class="gm-gl">Gemma presets</div><div class="gm-grp" data-grp="gemma"></div>' +
        (showMI ? '<div class="gm-gl gm-gl-mi">MobiInfer models</div><p class="gm-note gm-mi-note">From MobiInfer\u2019s own model list: the two that run in a browser. Computer recommended.</p><div class="gm-grp" data-grp="mobiinfer"></div>'
          : miOn() ? '<p class="gm-note gm-mi-note">Two larger models from MobiInfer\u2019s list (Qwen3-VL-4B, Qwen3.5-9B) are offered on computers.</p>' : "");
    }
    CATALOG.forEach(function (m) {
      if (!shown(m, d)) return;
      var grp = list.querySelector('.gm-grp[data-grp="' + (m.group || "gemma") + '"]') || list;
      var s = state(m.id), x = scanned && scanned[m.id], pf = preflight(m, x ? x.bytes : 0, est), f = fit(m, d, pf);
      var pc = s.total ? Math.min(100, Math.floor((s.loaded || 0) / s.total * 100)) : 0, busy = s.state === "downloading" || s.state === "verifying";
      var inUse = c.mode === "gemma" && c.model === m.id && s.state === "ready";
      var status = s.state === "ready" ? IC.check + " Downloaded \u00b7 SHA-256 verified \u00b7 works offline"
        : s.state === "downloading" ? "Downloading\u2026 " + fmtBytes(s.loaded) + " of " + fmtBytes(s.total) + " (" + pc + "%)" + (s.bps ? " \u00b7 " + fmtBytes(s.bps) + "/s" : "")
        : s.state === "verifying" ? "Checking SHA-256\u2026 " + esc(String(s.file || "").replace(/^model\./, ""))
        : s.state === "paused" ? "Paused at " + fmtBytes(s.loaded) + " of " + fmtBytes(s.total) + " (" + pc + "%)"
        : s.state === "error" ? "Stopped: " + esc(String(s.error || "").slice(0, 140))
        : "Not downloaded";
      var btns = s.state === "ready" ? (inUse ? '<span class="gm-inuse">' + IC.check + "In use</span>" : '<button type="button" class="fx-btn small primary" data-gm="use" data-id="' + m.id + '">Use</button>') + '<button type="button" class="fx-btn small gm-quiet" data-gm="del" data-id="' + m.id + '" aria-label="Delete ' + esc(m.displayName) + '">' + IC.trash + "Delete</button>"
        : busy ? '<button type="button" class="fx-btn small" data-gm="pause" data-id="' + m.id + '"' + (s.state === "verifying" ? " disabled" : "") + ">" + IC.pause + 'Pause</button><button type="button" class="fx-btn small gm-quiet" data-gm="cancel" data-id="' + m.id + '">' + IC.x + "Cancel</button>"
        : s.state === "paused" || (s.state === "error" && x && x.bytes) ? '<button type="button" class="fx-btn small primary" data-gm="dl" data-id="' + m.id + '">' + IC.play + 'Resume</button><button type="button" class="fx-btn small gm-quiet" data-gm="cancel" data-id="' + m.id + '">' + IC.x + "Cancel</button>"
        : '<button type="button" class="fx-btn small' + (f.key !== "big" && m.id === rec ? " primary" : "") + '" data-gm="dl" data-id="' + m.id + '">' + IC.dl + "Download \u00b7 " + fmtBytes(m.totalBytes) + "</button>";
      var key = [s.state, f.key, inUse, m.id === rec, s.state === "error" ? s.error : "", x && x.bytes ? 1 : 0].join("|");
      var card = grp.querySelector('.gm-model[data-id="' + m.id + '"]');
      if (card && card.getAttribute("data-k") === key) {   // same buttons: only the status line and bar move, so focus stays put
        var stE = card.querySelector(".gm-st"), bar = card.querySelector(".gm-prog");
        if (stE && stE.innerHTML !== status) stE.innerHTML = status;
        if (bar) { bar.firstChild.style.width = pc + "%"; bar.setAttribute("aria-valuenow", pc); }
        return;
      }
      var had = card && card.contains(document.activeElement) ? document.activeElement.getAttribute("data-gm") : null;
      var html = '<div class="gm-model gm-' + f.key + (inUse ? " gm-on" : "") + '" role="listitem" data-id="' + m.id + '" data-k="' + esc(key) + '">' +
        '<div class="gm-mh"><span class="gm-tier">' + esc(m.tier) + '</span><span class="gm-name">' + esc(m.displayName) + "</span>" + (m.id === rec ? '<em class="gm-rec">Recommended</em>' : m.group === "mobiinfer" ? '<em class="gm-pc">Computer recommended</em>' : "") + '<span class="gm-badge gm-b-' + f.key + '"' + (f.why ? ' title="' + esc(f.why) + '"' : "") + ">" + esc(f.text) + "</span></div>" +
        '<div class="gm-meta">' + fmtBytes(m.totalBytes) + " \u00b7 " + esc(m.speed) + " \u00b7 " + esc(m.quality) + "</div>" +
        '<p class="gm-desc">' + esc(m.desc) + (f.why ? ' <span class="gm-why">' + esc(f.why) + ".</span>" : "") + "</p>" +
        '<div class="gm-st" aria-live="polite">' + status + "</div>" +
        (busy || s.state === "paused" ? '<div class="gm-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pc + '"><i style="width:' + pc + '%"></i></div>' : "") +
        '<div class="gm-btns">' + btns + "</div>" +
        '<div class="gm-src">' + esc(m.params) + " parameters \u00b7 " + esc(m.quant) + " GGUF, " + m.files.length + (m.files.length > 1 ? " files" : " file") + " \u00b7 from " + esc(m.upstream) + (m.sources ? " \u00b7 ModelScope or Hugging Face" : "") + "</div></div>";
      if (card) card.outerHTML = html; else grp.insertAdjacentHTML("beforeend", html);
      if (had) { var nc = list.querySelector('.gm-model[data-id="' + m.id + '"]'), btn = nc && (nc.querySelector('[data-gm="' + had + '"]') || nc.querySelector("button")); if (btn) btn.focus(); }
    });
  }
  async function onSheetClick(e) {
    var b = e.target.closest && e.target.closest("[data-gm]"); if (!b || !sheet) return;
    var a = b.getAttribute("data-gm"), id = b.getAttribute("data-id");
    if (a === "close") { closeManager(); return; }
    if (a === "phone-manage") { openPhone(); return; }
    if (a === "mode-phone") { setMode("phone"); toastSafe("Phone AI is on for the chat"); if (!phoneReady().length) openPhone(); return; }
    if (a === "mode-cloud" || a === "mode-gemma") { setMode(a === "mode-gemma" ? "gemma" : "cloud"); toastSafe(a === "mode-gemma" ? "On-device Gemma is on for the chat" : "Cloud AI is on for the chat"); return; }
    if (a === "eng-auto" || a === "eng-cpu") { setCfg({ engine: a.slice(4) }); if (eng) unload(); return; }
    if (a === "dl") { var m = byId(id), d = await device(), f = fit(m, d, null);
      if (f.key === "big" && !(await confirmBox(m.displayName + " may be too big for this device. " + f.why + ". Download anyway?", "Download anyway"))) return;
      try { await download(id); } catch (err) { toastSafe(String(err && err.message || err), 5000); st[id] = Object.assign(st[id] || {}, { state: "error", error: String(err && err.message || err) }); emit(); } return; }
    if (a === "pause") { pause(id); return; }
    if (a === "cancel") { if (await confirmBox("Stop downloading " + byId(id).displayName + " and remove the part already saved?", "Cancel download")) cancel(id); return; }
    if (a === "del") { if (await confirmBox("Remove " + byId(id).displayName + " (" + fmtBytes(byId(id).totalBytes) + ") from this device? You can download it again any time.", "Delete")) { await remove(id); toastSafe(byId(id).displayName + " removed"); } return; }
    if (a === "use") { setCfg({ model: id, mode: "gemma" }); if (eng && eng.id !== id) unload(); toastSafe(byId(id).displayName + " is on for the chat"); return; }
  }
  async function confirmBox(msg, ok) {
    try { if (window.BibleyDialog && window.BibleyDialog.confirm) return await window.BibleyDialog.confirm(msg, { title: "Offline AI", okLabel: ok, danger: /delete|cancel/i.test(ok) }); } catch (e) {}
    try { if (typeof window.bConfirm === "function") return await window.bConfirm(msg, { title: "Offline AI", okLabel: ok }); } catch (e) {}
    return window.confirm(msg);
  }

  // ---- AI panel: Cloud AI / On-device (Gemma) switch above the chat box ----
  function mountPanel() {
    var form = document.getElementById("aiChatForm"); if (!form || document.getElementById("gmModeBar")) return;
    var bar = document.createElement("div");
    bar.id = "gmModeBar"; bar.className = "gm-bar";
    form.parentNode.insertBefore(bar, form);
    var sync = function () { bar.hidden = form.style.display === "none"; };
    new MutationObserver(sync).observe(form, { attributes: true, attributeFilter: ["style"] }); sync();
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("[data-gmb]"); if (!b) return; var a = b.getAttribute("data-gmb");
      if (a === "manage") { openManager(); return; }
      setMode(a); if (a === "gemma" && !hasModel()) openManager(recommendSync()); if (a === "phone" && !phoneReady().length) openPhone();
    });
    paintBar(); on(paintBar); scan();
  }
  function recommendSync() { return CATALOG[1].id; }
  function paintBar() {
    var bar = document.getElementById("gmModeBar"); if (!bar) return;
    var c = cfg(), ph = c.mode === "phone", g = c.mode === "gemma", ready = hasModel(c.model) || anyModel().length > 0;
    bar.innerHTML = '<div class="gm-seg gm-seg-bar" role="radiogroup" aria-label="Chat AI"><button type="button" role="radio" aria-checked="' + !(g || ph) + '" class="' + (g || ph ? "" : "on") + '" data-gmb="cloud">' + IC.cloud + '<span>Cloud AI</span></button><button type="button" role="radio" aria-checked="' + g + '" class="' + (g ? "on" : "") + '" data-gmb="gemma">' + IC.chip + "<span>On-device" + (g && ready ? " \u00b7 " + esc((byId(cfg().model) || byId(anyModel()[0]) || {}).params || "Gemma") : " (Gemma)") + '</span></button>' + (NL() ? '<button type="button" role="radio" aria-checked="' + ph + '" class="' + (ph ? "on" : "") + '" data-gmb="phone">' + IC.phone + "<span>Phone AI (big model)</span></button>" : "") + '</div><button type="button" class="gm-manage" data-gmb="manage" aria-label="Offline AI models" title="Offline AI models">' + IC.dl + "</button>";
  }
  var pillGuard = false;
  function paintPill() {
    if (pillGuard) return;
    var p = document.getElementById("aiEnginePill"), bd = document.querySelector(".ai-head .model-badge");
    if (!isOn()) { if (p && p.dataset.gm) { delete p.dataset.gm; if (window.BibleyLocalAI && window.BibleyLocalAI.setConfig) { try { window.BibleyLocalAI.setConfig({}); } catch (e) {} } } return; }
    pillGuard = true;
    var t = curName() + " \u00b7 on device";
    if (p && p.textContent !== t + " \u25be") { p.textContent = t + " \u25be"; p.dataset.gm = "1"; p.title = curName() + " (Gemma) answers on this device"; }
    if (p && !p.classList.contains("local")) p.classList.add("local");
    if (bd && bd.textContent !== curName() + " \u2014 on this device, private") bd.textContent = curName() + " \u2014 on this device, private";
    pillGuard = false;
  }
  function watchPill() {
    var p = document.getElementById("aiEnginePill"); if (!p) return;
    new MutationObserver(function () { if (isOn()) paintPill(); }).observe(p, { childList: true, characterData: true, subtree: true });
  }

  // ---- Settings > AI Engine: Offline AI (Gemma) group ----
  function mountSettings(el) {
    if (!el || el.querySelector(".gm-set")) return;
    var c = cfg(), ready = anyModel();
    var box = document.createElement("div"); box.className = "gm-set"; box.setAttribute("data-anchor", "gemma");
    box.innerHTML = '<div class="bs-gl">Offline AI \u00b7 Gemma</div><button type="button" class="bs-row gm-setrow" data-gms="open"><span class="bs-ic">' + IC.chip + '</span><span class="bs-t">Model Manager<small>' +
      (ready.length ? esc(ready.map(function (id) { return byId(id).displayName; }).join(", ")) + " on this device" : "Download Google Gemma to answer on this device, offline") + " \u00b7 " + (c.mode === "gemma" ? "On-device chat is on" : "Cloud AI chat is on") + '</small></span><span class="bs-chev" aria-hidden="true">\u203a</span></button>';
    el.insertBefore(box, el.firstChild);
    box.addEventListener("click", function (e) { if (e.target.closest("[data-gms]")) openManager(); });
    scan().then(function () { var s = box.querySelector("small"); var r = anyModel(); if (s && r.length) s.textContent = r.map(function (id) { return byId(id).displayName; }).join(", ") + " on this device \u00b7 " + (cfg().mode === "gemma" ? "On-device chat is on" : "Cloud AI chat is on"); });
  }

  function init() { mountPanel(); watchPill(); paintPill(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else setTimeout(init, 0);

  window.BibleyGemma = {
    CATALOG: CATALOG, TERMS_URL: TERMS_URL, TERMS_NOTICE: TERMS_NOTICE, config: cfg, setConfig: setCfg, isOn: isOn, setMode: setMode, open: openManager, close: closeManager,
    device: device, recommend: recommend, fit: fit, preflight: preflight, scan: scan, state: state, hasModel: function (id) { return cfg().mode === "phone" ? true : hasModel(id); }, phone: { available: function () { return !!NL(); }, models: phoneModels, ready: phoneReady, open: openPhone }, models: anyModel, download: download, pause: pause, cancel: cancel, remove: remove,
    load: loadEngine, unload: unload, ask: ask, stop: stop, on: on, name: curName, blocksMemory: blocksMemory, markPrivate: markPrivate, mountSettings: mountSettings, mountPanel: mountPanel,
    loaded: function () { return eng ? { id: eng.id, gpu: eng.gpu, threads: eng.threads, multi: eng.multi, template: eng.template } : null; },
    _test: { gemmaPrompt: gemmaPrompt, buildMessages: buildMessages, parseSums: parseSums, fmtBytes: fmtBytes, ramTier: ramTier, worker: function () { return worker(); }, call: call }
  };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  if (window.BibleyServer) return;
  const A = window.BibleyAPI;
  const NEW = A.BASE;
  const TAB = A.OLD_BASE;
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
    const r = await A.scopedToken({ token: a.token }, { aud: "social" });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.token) throw Object.assign(new Error((j && j.error) || "Couldn't sign in to Friends"), { status: r.status });
    scoped = { u: a.user.id, token: j.token, exp: j.exp };
    return "bsc." + j.token;
  }
  window.BibleyServer = { NEW, TAB, TAB_BASE, DEADLINE, base, onNew, daysLeft, deadlineText, key, withKey, KDF_ROUNDS, socialAuth, SCOPED_SOCIAL };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  if (window.BibleySync) return;
  const K_ACC = "bibley_account_v1", K_META = "bibley_sync_meta_v1";
  const API = window.BibleyAPI;
  const HOME = API.OLD_BASE;
  const SRV = window.BibleyServer;
  const apiBase = () => SRV ? SRV.base(acc) : (location.origin === HOME ? "" : HOME);
  const SKIP = new Set([K_ACC, K_META, "bible_search_index_v1", "bible_esv_api_key_v1", "bible_chat_history_v1", "bible_chat_summary_v1",
    "bibley_ai6_cache_v1", "bibley_ai_pause_v1", "bibley_ai_last_v1", "bibley_scroll_prefetch", "bibley_seen_version",
    "bibley_install_dismissed_v1", "bibley_apk_pill_dismissed", "bibley_push_v1", "bibley_focus_v1", "bibley_page_anim", "bibley_today_seen_v1", "bibley_recap_device_v1",
    "bibley_split_v1", "bibley_cal_fired_v1", "bibley_ten_device_v1", "bibley_move_banner_v1", "bibley_cloud_ai_pause_v1", "bibley_welcome_v1"]);
  const RELOAD_KEYS = /^(bibley_prefs_v1|bibley_settings_v2|bibley_flags_v1|bibley_nb_v1_|bibley_notebook_v1|bibley_ai_engine_v1|bibley_device_v1|bible_version_)/;
  const MAX_VALUE = 900 * 1024;
  const isSyncKey = k => typeof k === "string" && /^bibley?_/.test(k) && !SKIP.has(k) && k.indexOf("bibley_lostbooks_") !== 0 && /^[A-Za-z0-9_.:-]{1,80}$/.test(k);

  const LS = window.localStorage;
  const P = Storage.prototype, rawSet = P.setItem, rawRemove = P.removeItem, rawGet = P.getItem;
  const get = k => { try { return rawGet.call(LS, k); } catch { return null; } };
  const put = (k, v) => { try { if (v == null) rawRemove.call(LS, k); else rawSet.call(LS, k, v); return true; } catch { return false; } };
  const readJ = (k, d) => { try { const v = JSON.parse(get(k)); return v == null ? d : v; } catch { return d; } };
  const hash = s => { if (s == null) return "-"; let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + "." + s.length; };

  let acc = readJ(K_ACC, null);
  if (acc && (!acc.token || !acc.user)) acc = null;
  const meta = Object.assign({ keys: {}, lt: {}, user: null, last: 0 }, readJ(K_META, {}));
  meta.keys = meta.keys || {}; meta.lt = meta.lt || {};
  let metaT = 0;
  const saveMeta = now => { clearTimeout(metaT); const w = () => put(K_META, JSON.stringify(meta)); if (now) w(); else metaT = setTimeout(w, 400); };
  const saveAcc = () => { if (acc) put(K_ACC, JSON.stringify(acc)); else put(K_ACC, null); };

  function alive() {
    if (!acc) return false;
    if (get(K_ACC)) return true;
    acc = null; meta.user = null; meta.keys = {}; set({ state: "signedout", error: "" }); return false;
  }
  const st = { state: acc ? "idle" : "signedout", error: "", lastSync: meta.last || 0, keys: 0 };
  const subs = new Set();
  const emit = () => { const s = status(); subs.forEach(f => { try { f(s); } catch {} }); try { window.dispatchEvent(new CustomEvent("bibley-sync-status", { detail: s })); } catch {} };
  const set = patch => { Object.assign(st, patch); emit(); };
  function status() {
    return { signedIn: !!acc, server: acc ? (acc.srv === "cf" ? "new" : "tab") : null, user: acc ? acc.user : null, auto: !!(acc && acc.auto !== false), state: st.state, error: st.error,
      lastSync: st.lastSync || meta.last || 0, keys: st.keys || Object.keys(meta.keys).filter(k => meta.keys[k].h !== "-").length, online: navigator.onLine !== false };
  }

  let pushT = 0;
  const touched = k => { if (!isSyncKey(k)) return; meta.lt[k] = Date.now(); saveMeta(); if (alive() && acc.auto !== false) { clearTimeout(pushT); pushT = setTimeout(() => sync({ reason: "write" }), 2500); } };
  P.setItem = function (k, v) { const r = rawSet.apply(this, arguments); if (this === LS) touched(String(k)); return r; };
  P.removeItem = function (k) { const r = rawRemove.apply(this, arguments); if (this === LS) touched(String(k)); return r; };
  function localKeys() { const out = []; try { for (let i = 0; i < LS.length; i++) { const k = LS.key(i); if (isSyncKey(k)) out.push(k); } } catch {} return out; }
  function dirtyKeys() {
    const ks = new Set(localKeys().concat(Object.keys(meta.keys)).filter(isSyncKey)), out = [];
    ks.forEach(k => { const m = meta.keys[k], h = hash(get(k)); if (!m ? h !== "-" : m.h !== h) out.push(k); });
    return out;
  }

  async function call(go, opts) {
    opts = opts || {};
    const c = { base: opts.base != null ? opts.base : apiBase(), keepalive: !!opts.keepalive };
    if (opts.auth !== false && acc) c.token = acc.token;
    let r;
    try { r = await go(c); }
    catch (e) { const err = new Error("You're offline. Bibley will sync when you're back online."); err.offline = true; throw err; }
    let j = null; try { j = await r.json(); } catch {}
    if (!r.ok || !j || j.ok === false) { const err = new Error((j && j.error) || ("Server error " + r.status)); err.status = r.status; err.code = j && j.code; throw err; }
    return j;
  }

  const isObj = x => x && typeof x === "object" && !Array.isArray(x);
  const TS = ["updated", "updated_at", "updatedAt", "t", "ts", "time", "created", "at"];
  const stamp = o => { if (!isObj(o)) return null; for (const f of TS) { const v = o[f]; if (typeof v === "number") return v; if (typeof v === "string" && !isNaN(Date.parse(v))) return Date.parse(v); } return null; };
  const ident = o => isObj(o) ? (o.id != null ? "id:" + o.id : o.key != null ? "k:" + o.key : o.bookIdx != null ? "v:" + o.bookIdx + "/" + o.chapter + "/" + (o.verseNum || "") : null) : null;
  function mergeArr(a, b, aNewer) {
    const out = b.slice(), seen = new Map();
    out.forEach((x, i) => { const id = ident(x) || JSON.stringify(x); seen.set(id, i); });
    a.forEach(x => {
      const id = ident(x) || JSON.stringify(x);
      if (!seen.has(id)) { seen.set(id, out.length); out.push(x); return; }
      const i = seen.get(id), y = out[i]; const sx = stamp(x), sy = stamp(y);
      if (sx != null && sy != null ? sx > sy : aNewer) out[i] = x;
    });
    return out;
  }
  function mergeVal(a, b, aNewer, top) {
    if (Array.isArray(a) && Array.isArray(b)) {
      const prim = a.concat(b).every(x => x === null || typeof x !== "object");
      if (prim && !top) return aNewer ? a : b;
      return mergeArr(a, b, aNewer);
    }
    if (isObj(a) && isObj(b)) {
      const sa = stamp(a), sb = stamp(b);
      if (!top && sa != null && sb != null) return sa >= sb ? a : b;
      const out = Object.assign({}, b);
      for (const k of Object.keys(a)) out[k] = k in b ? mergeVal(a[k], b[k], aNewer, false) : a[k];
      return out;
    }
    return aNewer ? a : b;
  }
  function mergeRaw(k, local, cloud, localT, cloudT) {
    if (local == null) return cloud; if (cloud == null) return local;
    if (local === cloud) return local;
    const aNewer = (localT || 0) >= (cloudT || 0);
    let a, b; try { a = JSON.parse(local); b = JSON.parse(cloud); } catch { return aNewer ? local : cloud; }
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return aNewer ? local : cloud;
    try { return JSON.stringify(mergeVal(a, b, aNewer, true)); } catch { return aNewer ? local : cloud; }
  }

  let running = null, again = false;
  function sync(opts) {
    if (!alive()) return Promise.resolve(status());
    if (running) { again = true; return running; }
    running = doSync(opts || {}).finally(() => { running = null; if (again) { again = false; setTimeout(() => sync({ reason: "again" }), 300); } });
    return running;
  }
  async function doSync(opts) {
    const me = acc; set({ state: "syncing", error: "" });
    try {
      const first = meta.user !== me.user.id;
      if (first) { meta.keys = {}; }
      const pull = await call(c => API.syncPull(c));
      if (acc !== me) return status();
      const cloud = pull.items || {}, now = Date.now(), applied = [], push = {};
      if (meta.rebase && !first) Object.keys(meta.keys).forEach(k => { const m = meta.keys[k], c = cloud[k]; if (m && (!c ? m.h !== "-" : c.updated_at < m.u)) m.h = "re:" + m.h; });
      const ks = new Set(localKeys().concat(Object.keys(meta.keys), Object.keys(cloud)).filter(isSyncKey));
      ks.forEach(k => {
        const L = get(k), hL = hash(L), m = meta.keys[k], c = cloud[k];
        const cv = c ? (c.value == null ? null : typeof c.value === "string" ? c.value : JSON.stringify(c.value)) : undefined;
        const localChanged = m ? m.h !== hL : L != null;
        const cloudChanged = !!c && (!m || c.updated_at > m.u);
        if (!localChanged && !cloudChanged) return;
        if (!localChanged && cloudChanged) {
          if (hash(cv) !== hL) { put(k, cv); applied.push(k); }
          meta.keys[k] = { h: hash(cv), u: c.updated_at }; return;
        }
        let out = L;
        if (cloudChanged && cv !== undefined) {
          out = mergeRaw(k, L, cv, meta.lt[k] || (first ? 0 : now), c.updated_at);
          if (out !== L) { put(k, out); applied.push(k); }
          if (out === cv) { meta.keys[k] = { h: hash(cv), u: c.updated_at }; return; }
        }
        if (out != null && out.length > MAX_VALUE) return;
        push[k] = { value: out == null ? null : out, updated_at: Math.max(now, (c && c.updated_at || 0) + 1) };
      });
      if (Object.keys(push).length) {
        const keys = Object.keys(push);
        for (let i = 0; i < keys.length; i += 40) {
          const part = {}; keys.slice(i, i + 40).forEach(k => part[k] = push[k]);
          const r = await call(c => API.syncPush(c, part));
          if (acc !== me) return status();
          const items = r.items || {};
          Object.keys(part).forEach(k => { const it = items[k]; if (it) meta.keys[k] = { h: hash(part[k].value), u: it.updated_at }; });
        }
      }
      meta.user = me.user.id; meta.last = Date.now(); delete meta.rebase; saveMeta(true);
      set({ state: "ok", lastSync: meta.last, keys: Object.keys(meta.keys).filter(k => meta.keys[k].h !== "-").length });
      if (applied.length) refreshUI(applied, opts);
      return status();
    } catch (e) {
      if (e.status === 401 && acc === me) { acc = null; saveAcc(); set({ state: "signedout", error: "Signed out: " + e.message }); return status(); }
      set({ state: e.offline ? "offline" : "error", error: e.message });
      if (opts.throws) throw e;
      return status();
    }
  }
  function refreshUI(keys, opts) {
    try { const C = window.BibleyCore; if (C) { C.rerender && C.rerender(); C.refreshLists && C.refreshLists(); } } catch {}
    try { window.BibleyFX && window.BibleyFX.prefs && window.BibleyFX.prefs.apply(); } catch {}
    try { window.BibleySettings && window.BibleySettings.apply && window.BibleySettings.apply(); } catch {}
    try { window.dispatchEvent(new CustomEvent("bibley-sync-pulled", { detail: { keys } })); } catch {}
    const needReload = keys.some(k => RELOAD_KEYS.test(k));
    if (opts && opts.reload && needReload) { try { sessionStorage.setItem("bibley_sync_reloaded", "1"); } catch {} setTimeout(() => location.reload(), 900); }
  }

  async function begin(r, srv) {
    acc = { token: r.token, user: r.user, auto: true, since: Date.now(), srv }; saveAcc();
    meta.user = null; saveMeta(true);
    set({ state: "idle", error: "" });
    await sync({ reason: "signin", reload: true, throws: false });
    return status();
  }
  const NEWB = () => SRV ? SRV.NEW : "", TABB = () => SRV ? SRV.TAB_BASE : (location.origin === HOME ? "" : HOME);
  async function register(username, password, display_name) {
    username = String(username || "").trim();
    const r = SRV && SRV.withKey ? await SRV.withKey(username, password, f => call(c => API.register(c, Object.assign({ username, display_name }, f)), { auth: false, base: NEWB() }))
      : await call(c => API.register(c, { username, password, display_name }), { auth: false, base: NEWB() });
    try { const W = window.BibleyWelcome; if (W && W.signedUp) W.signedUp(r.user); } catch (x) {}
    return begin(r, SRV ? "cf" : undefined);
  }
  async function login(username, password) {
    username = String(username || "").trim();
    if (!SRV) return begin(await call(c => API.login(c, { username, password }), { auth: false }));
    let first;
    const newLogin = f => call(c => API.login(c, Object.assign({ username }, f)), { auth: false, base: NEWB() });
    try { return begin(SRV.withKey ? await SRV.withKey(username, password, newLogin) : await newLogin({ password }), "cf"); }
    catch (e) { first = e; if (e.status !== 401 && !e.offline && !(e.status >= 500)) throw e; }
    let t;
    try { t = await call(c => API.login(c, { username, password }), { auth: false, base: TABB() }); }
    catch (e) { throw (first && first.status === 401) ? first : e; }
    if (window.BibleyMove && window.BibleyMove.moveFromTab) {
      try {
        set({ state: "syncing", error: "" });
        const moved = await window.BibleyMove.moveFromTab({ username, password, tabToken: t.token, tabUser: t.user, quiet: true });
        if (moved && moved.token) { try { const W = window.BibleyWelcome; if (W && W.show) W.show({ user: moved.user, how: "signin" }); } catch (x) {} return begin(moved, "cf"); }
      } catch (e) { try { console.warn("[Bibley] couldn't move the account yet, signed in on the old server", e); } catch (x) {} }
    }
    return begin(t, "tab");
  }
  function adopt(next) {
    if (!next || !next.token || !next.user) return status();
    const same = acc && acc.user && acc.user.id === next.user.id, moved = same && (acc.srv || "tab") !== (next.srv || "cf");
    acc = { token: next.token, user: next.user, auto: acc ? acc.auto !== false : true, since: Date.now(), srv: next.srv || "cf" }; saveAcc();
    if (!same) { meta.user = null; saveMeta(true); }
    else if (moved) { meta.rebase = 1; saveMeta(true); }
    set({ state: "idle", error: "" }); sync({ reason: "moved" });
    return status();
  }
  async function logout() {
    const had = acc; if (!had) return status();
    try { await sync({ reason: "signout" }); } catch {}
    try { await call(c => API.logout(c)); } catch {}
    acc = null; saveAcc(); meta.user = null; meta.keys = {}; saveMeta(true);
    set({ state: "signedout", error: "" }); return status();
  }
  async function me() {
    const r = await call(c => API.me(c));
    if (acc) { acc.user = r.user; saveAcc(); }
    set({ keys: r.synced_keys }); return r;
  }
  const onCF = () => !!(SRV && SRV.withKey && acc && acc.srv === "cf");
  async function changePassword(current_password, new_password) {
    if (!onCF()) return call(c => API.changePassword(c, { current_password, new_password }));
    const new_key = await SRV.key(acc.user.username, new_password);
    if (!new_key) return call(c => API.changePassword(c, { current_password, new_password }));
    return SRV.withKey(acc.user.username, current_password, f => call(c => API.changePassword(c, Object.assign({ new_key }, f))), "current_key", "current_password");
  }
  async function deleteAccount(password) {
    if (onCF()) await SRV.withKey(acc.user.username, password, f => call(c => API.deleteAccount(c, f)));
    else await call(c => API.deleteAccount(c, { password }));
    acc = null; saveAcc(); meta.user = null; meta.keys = {}; saveMeta(true);
    set({ state: "signedout", error: "" }); return true;
  }
  function setAuto(on) { if (!acc) return; acc.auto = !!on; saveAcc(); emit(); if (on) sync({ reason: "auto" }); }

  const auto = () => !!acc && acc.auto !== false;
  const kick = reason => { if (auto()) sync({ reason }); };
  window.addEventListener("focus", () => kick("focus"));
  window.addEventListener("online", () => kick("online"));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") kick("visible"); else flush(); });
  window.addEventListener("pagehide", flush);
  window.addEventListener("beforeunload", flush);
  setInterval(() => { if (auto() && alive() && !running && navigator.onLine !== false && dirtyKeys().length) sync({ reason: "timer" }); }, 5000);
  function flush() {
    if (!auto() || !alive()) return;
    const d = dirtyKeys(); if (!d.length) return;
    const items = {}, now = Date.now(); let size = 0;
    d.forEach(k => { const v = get(k); if (v && v.length > MAX_VALUE) return; size += (v || "").length; if (size < 60000) items[k] = { value: v, updated_at: now }; });
    if (!Object.keys(items).length) return;
    try { API.syncPush({ base: apiBase(), token: acc.token, keepalive: true, cache: false }, items); } catch {}
  }
  if (acc && auto()) setTimeout(() => sync({ reason: "load" }), 1200);
  try { if (sessionStorage.getItem("bibley_sync_reloaded")) { sessionStorage.removeItem("bibley_sync_reloaded"); setTimeout(() => { if (typeof window.bibleyToast === "function") window.bibleyToast("Synced from your Bibley account \u2713"); }, 1500); } } catch {}

  window.BibleySync = { get api() { return apiBase(); }, server: () => (acc && acc.srv === "cf") ? "new" : acc ? "tab" : null, adopt, token: () => acc ? acc.token : null, status, on: f => { subs.add(f); return () => subs.delete(f); }, isSignedIn: () => !!acc, account: () => acc ? acc.user : null,
    register, login, logout, me, changePassword, deleteAccount, sync: o => sync(Object.assign({ reason: "manual", throws: true }, o || {})), setAuto,
    _test: { isSyncKey, localKeys, dirtyKeys, mergeRaw, hash, meta: () => meta } };
})();
} catch (e) { setTimeout(function () { throw e; }); }
