/* bibley-friends.js - Bibley 8.1 (2026-11-29): Friends & reading groups.
   Friends: add friends by username, accept or decline requests, remove friends. Feed: what your friends shared (notes they
   chose to share, and "read John 3" while they have "Share my reading with friends" on), plus encouragement they sent you.
   Encourage: send a friend a short note or a verse. Reading groups: make a group with a plan (a chapter a day through the
   books you pick, or your own list of readings), invite friends, join or leave; each day shows the reading, who's done
   (tick "Done"), and a discussion for that day (delete your own comments; the group's owner can delete any).
   Server: the "bibley" Supabase Edge Function (/api/social/..., the same function as the 7.7 Writings routes), signed in with
   the Bibley account token from Accounts & Cloud Sync (bibley-sync.js, localStorage "bibley_account_v1"). Nothing is public:
   only accepted friends see your activity, and your reading is shared only while the switch is on (default off).
   Rendering is safe: every name, note, comment and reading is HTML-escaped.
   Opens from More > Friends & groups and the Friends button in the Writings header. Signed out: a prompt that opens
   Settings > Account & Cloud Sync. Switch: Settings > Maps, images & friends (bibley_explore_v1.friends / .share).
   API: window.BibleyFriends = { open(opts), close(), isOpen(), shareVerse(t), postRead(b, c), pushShare(on), badge(), icon } */
(() => {
  "use strict";
  if (window.BibleyFriends) return;
  const FX = window.BibleyFX;
  const API = "https://uofemjzghwmyaewsonbl.supabase.co/functions/v1/bibley";
  const K_ACC = "bibley_account_v1", K_X = "bibley_explore_v1";
  const LIM = { NOTE: 2000, ENC: 500, COMMENT: 2000, GNAME: 60, CUSTOM: 365 };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, ms) => { try { if (FX && FX.ui && FX.ui.toast) return FX.ui.toast(m, ms); } catch {} };
  const sv = (d, s) => '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const I = {
    users: sv('<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6"/><circle cx="16.5" cy="8" r="2.6"/><path d="M16 13c2.4 0 4 1.3 4.5 3.8"/>'),
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'), x: sv('<path d="M6 6l12 12M18 6L6 18"/>', 18), plus: sv('<path d="M12 5v14M5 12h14"/>', 18),
    heart: sv('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>', 18),
    book: sv('<path d="M5 4.5h9.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h9.5"/>', 16),
    note: sv('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>', 18), trash: sv('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>', 16),
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18), lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>', 18),
    group: sv('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M8 13.5h3M8 16h6"/>', 18),
    chev: sv('<path d="M9.5 6l6 6-6 6"/>', 16), left: sv('<path d="M14.5 6l-6 6 6 6"/>', 18), right: sv('<path d="M9.5 6l6 6-6 6"/>', 18),
    send: sv('<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>', 18), eye: sv('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>', 18),
    chat: sv('<path d="M5 5.5h14v10H10l-4 3.5v-3.5H5z"/>', 16), more: sv('<circle cx="12" cy="5.5" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="12" cy="18.5" r="1.1"/>')
  };
  const xp = () => { try { const p = JSON.parse(localStorage.getItem(K_X) || "{}") || {}; return { friends: p.friends !== false, share: p.share === true }; } catch { return { friends: true, share: false }; } };
  const C = () => window.BibleyCore;
  const bookName = b => { try { const B = C().BOOKS[b]; return B[1]; } catch { return ""; } };
  const BOOKS = () => (C() && C().BOOKS) || [];

  /* ---------- account + API (same Bearer token as bibley-sync.js) ---------- */
  function acc() { try { const a = JSON.parse(localStorage.getItem(K_ACC)); return a && a.token && a.user ? a : null; } catch { return null; } }
  const me = () => { const a = acc(); return a ? a.user : null; };
  const signedIn = () => !!acc() && (!window.BibleySync || window.BibleySync.isSignedIn());
  function mkErr(kind, status, msg) { const e = new Error(msg); e.kind = kind; e.status = status; return e; }
  async function api(path, opts) {
    opts = opts || {};
    const a = acc(); if (!a) throw mkErr("signedout", 401, "Sign in to use Friends");
    let r;
    let cred = a.token; try { if (window.BibleyServer && window.BibleyServer.socialAuth) cred = await window.BibleyServer.socialAuth(a); } catch { throw mkErr("signedout", 401, "Your sign-in has ended. Sign in again to use Friends."); }   // 10.10.6
    try { r = await fetch(API + path, { method: opts.method || "GET", headers: { "Content-Type": "application/json", Authorization: "Bearer " + cred }, body: opts.body ? JSON.stringify(opts.body) : undefined, cache: "no-store" }); }
    catch { throw mkErr("offline", 0, "You're offline. Friends needs a connection."); }
    let j = null; try { j = await r.json(); } catch {}
    if (r.ok && j && j.ok !== false) return j;
    const msg = (j && j.error) || ("Server error " + r.status);
    if (r.status === 401) throw mkErr("signedout", 401, "Your sign-in has ended. Sign in again to use Friends.");
    throw mkErr(r.status === 429 ? "limit" : r.status === 403 ? "forbidden" : r.status === 404 ? "notfound" : r.status === 409 ? "conflict" : r.status === 400 ? "bad" : "server", r.status, msg);
  }
  const errText = e => (e && e.message) || "Something went wrong";

  /* ---------- formatting ---------- */
  function ago(t) {
    if (!t) return ""; const s = (Date.now() - t) / 1000;
    if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + "m ago"; if (s < 86400) return Math.floor(s / 3600) + "h ago"; if (s < 7 * 86400) return Math.floor(s / 86400) + "d ago";
    const d = new Date(+t); return d.toLocaleDateString(undefined, d.getFullYear() === new Date().getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
  }
  const nameOf = u => u ? (u.display_name || u.username || "Someone") : "Someone";
  const avatar = (u, cls) => '<span class="bfr-av' + (cls ? " " + cls : "") + '" aria-hidden="true">' + esc((nameOf(u).trim()[0] || "?").toUpperCase()) + "</span>";
  const who = u => '<b class="bfr-name">' + esc(nameOf(u)) + "</b>";
  const todayStr = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const dayDate = (start, day) => { const [y, m, d] = start.split("-").map(Number); return new Date(y, m - 1, d + day - 1); };
  function dayToday(g) { const [y, m, d] = g.start_date.split("-").map(Number); const s = new Date(y, m - 1, d), t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((t - s) / 86400000) + 1; }
  const fmtDay = dt => dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

  /* ================= screen ================= */
  let root = null, stack = [], baseState = "null", sheetOnly = false;
  const S = { tab: "feed", me: null, counts: null, settings: null, friends: null, feed: null, enc: null, groups: null, loading: {}, err: {} };
  let badgeN = 0;
  function build() {
    if (root && root.isConnected) return;
    if (!document.querySelector("link[data-bfr]")) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "bibley-friends.css"; l.dataset.bfr = "1"; document.head.appendChild(l); }
    root = document.createElement("section"); root.className = "bfr"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Friends and reading groups");
    root.innerHTML = '<div class="bfr-v" data-v="home"></div><div class="bfr-v" data-v="group" hidden></div><div class="bfr-modal" hidden></div>';
    document.body.appendChild(root);
    window.addEventListener("popstate", onPop);
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape" || !isOpen() || document.querySelector(".bs-root.open")) return;
      e.stopPropagation(); if (!$(".bfr-modal").hidden) closeModal(); else history.back();
    }, true);
    if (window.BibleySync) window.BibleySync.on(() => { if (isOpen()) { resetData(); paintHome(); refresh(); } });
  }
  const $ = s => root.querySelector(s);
  const isOpen = () => !!(root && root.classList.contains("open"));
  const top = () => stack[stack.length - 1];
  function push(v) { stack.push(v); try { history.pushState({ bfr: stack.length }, ""); } catch {} show(); }
  function show() { const t = top(); root.querySelectorAll(".bfr-v").forEach(el => { el.hidden = el.dataset.v !== t.v; }); }
  function onPop(e) {
    if (!isOpen()) return;
    const s = e.state || {};
    // back past our first screen (to whatever was under Friends, e.g. Writings or the reader): close
    if (!s.bfr && JSON.stringify(e.state == null ? null : e.state) === baseState) { hide(); return; }
    if (!s.bfr && (s.bibleySettings || s.bibleyFx || s.bnSearch || s.bsc || s.bibleyMap)) return;      // a screen above ours moved
    const d = s.bfr || 0;
    if (d >= stack.length) return;
    if (!d) { hide(); return; }
    stack = stack.slice(0, d); closeModal(); show();
    if (top().v === "home") paintHome();
  }
  function open(opts) {
    opts = opts || {};
    if (!xp().friends) { toast("Friends & groups are turned off in Settings"); return; }
    build();
    if (!isOpen()) {
      try { if (FX && FX.ui) FX.ui.closeSheet(); } catch {}
      baseState = JSON.stringify(history.state == null ? null : history.state);
      root.classList.add("open"); document.documentElement.classList.add("bfr-on"); stack = [];
      push({ v: "home" });
    }
    if (sheetOnly) { sheetOnly = false; root.classList.remove("bfr-sheetonly"); }
    if (opts.tab) S.tab = opts.tab;
    paintHome(); refresh();
    if (opts.group) openGroup(opts.group);
  }
  function hide() { if (!root) return; sheetOnly = false; root.classList.remove("open", "bfr-sheetonly"); document.documentElement.classList.remove("bfr-on"); closeModal(); stack = []; }
  function close() { if (!isOpen()) return; const n = stack.length; hide(); if (n) try { history.go(-n); } catch {} }
  function jump(b, c, v) { close(); setTimeout(() => { try { FX.jumpToVerse(b, c, v || null); } catch { try { C().goTo(b, c); } catch {} } }, 140); }
  function signIn() { const St = window.BibleySettings; if (St && St.open) St.open("account"); else toast("Open Settings \u203a Account & Cloud Sync to sign in"); }
  function resetData() { Object.assign(S, { me: null, counts: null, settings: null, friends: null, feed: null, enc: null, groups: null, err: {} }); }

  /* ---------- data ---------- */
  async function refresh() {
    if (!signedIn()) { paintHome(); return; }
    if (S.tab === "feed") { try { await api("/api/social/encourage/read", { method: "POST" }); } catch {} }
    const jobs = [loadMe(), loadFriends(), loadFeed(true), loadEnc(), loadGroups()];
    await Promise.allSettled(jobs);
  }
  async function loadMe() {
    try {
      const j = await api("/api/social/me"); S.me = j.me; S.counts = j.counts; S.settings = j.settings; setBadge(j.counts);
      // the switch in Settings is the source of truth; bring the server in line if they differ
      const want = xp().share; if (j.settings.share_reading !== want) { await pushShare(want); S.settings.share_reading = want; }
    } catch (e) { S.err.me = e; if (e.kind === "signedout") { paintHome(); return; } }
    if (top() && top().v === "home") paintHeader();
  }
  async function loadFriends() { S.loading.friends = true; try { S.friends = await api("/api/social/friends"); S.err.friends = null; } catch (e) { S.err.friends = e; } S.loading.friends = false; paintTab("friends"); paintTab("feed"); }
  async function loadFeed(reset) {
    if (S.loading.feed) return; S.loading.feed = true;
    try { const before = !reset && S.feed && S.feed.next ? "&before=" + S.feed.next : ""; const j = await api("/api/social/feed?limit=30" + before); S.feed = { items: (reset || !S.feed ? [] : S.feed.items).concat(j.items), next: j.next_before, friends: j.friends }; S.err.feed = null; }
    catch (e) { S.err.feed = e; }
    S.loading.feed = false; paintTab("feed");
  }
  async function loadEnc() { try { const j = await api("/api/social/encourage"); S.enc = j.items; S.err.enc = null; } catch (e) { S.err.enc = e; } paintTab("feed"); }
  async function loadGroups() { S.loading.groups = true; try { S.groups = await api("/api/social/groups"); S.err.groups = null; } catch (e) { S.err.groups = e; } S.loading.groups = false; paintTab("groups"); }
  function setBadge(c) { badgeN = c ? (c.requests || 0) + (c.invites || 0) + (c.encouragements || 0) : 0; }

  /* ---------- home ---------- */
  function paintHome() {
    const el = $('[data-v="home"]'); if (!el) return;
    const counts = S.counts || {};
    el.innerHTML = '<div class="bfr-h"><button type="button" class="bfr-hb" data-a="close" aria-label="Back">' + I.back + '</button><div class="bfr-ht">Friends<small class="bfr-who"></small></div>' +
      (signedIn() ? '<button type="button" class="bfr-hbtn" data-a="newgroup">' + I.plus + "<span>Group</span></button>" : "") + "</div>" +
      (signedIn() ? '<div class="bfr-tools"><div class="bfr-seg" role="tablist">' + [["feed", "Feed", counts.encouragements], ["friends", "Friends", counts.requests], ["groups", "Groups", counts.invites]].map(([k, l, n]) => '<button type="button" role="tab" data-tab="' + k + '" class="' + (S.tab === k ? "on" : "") + '" aria-selected="' + (S.tab === k) + '">' + l + (n ? '<i class="bfr-badge">' + n + "</i>" : "") + "</button>").join("") + "</div></div>" : "") +
      '<div class="bfr-scroll"><div class="bfr-pane"></div></div>';
    el.querySelector('[data-a="close"]').onclick = () => history.back();
    const ng = el.querySelector('[data-a="newgroup"]'); if (ng) ng.onclick = () => newGroup();
    el.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { S.tab = b.dataset.tab; paintHome(); if (S.tab === "feed" && S.counts && S.counts.encouragements) markEncRead(); });
    paintHeader();
    if (!signedIn()) { el.querySelector(".bfr-pane").innerHTML = signedOutHtml(); el.querySelector('[data-a="signin"]').onclick = signIn; return; }
    paintTab(S.tab);
  }
  function paintHeader() { const w = root && root.querySelector(".bfr-who"); if (!w) return; const m = me(); w.textContent = m ? "@" + m.username : "Not signed in"; }
  function signedOutHtml() {
    return '<div class="bfr-state">' + I.users + "<b>Sign in to use Friends</b><span>Add friends, see what they're reading, send encouragement and read together in groups. Nothing is shared unless you choose to share it.</span>" +
      '<button type="button" class="fx-btn primary" data-a="signin">Sign in</button><small>Settings \u203a Account & Cloud Sync</small></div>';
  }
  function errHtml(e, retry) { return '<div class="bfr-state small"><span>' + esc(errText(e)) + "</span>" + (e && e.kind === "signedout" ? '<button type="button" class="fx-btn small primary" data-a="signin">Sign in</button>' : '<button type="button" class="fx-btn small" data-retry="' + retry + '">Try again</button>') + "</div>"; }
  function paintTab(tab) {
    if (!root || !isOpen() || S.tab !== tab || !signedIn()) return;
    const pane = $('[data-v="home"] .bfr-pane'); if (!pane) return;
    if (tab === "feed") pane.innerHTML = feedHtml(); else if (tab === "friends") pane.innerHTML = friendsHtml(); else pane.innerHTML = groupsHtml();
    wirePane(pane);
  }
  function wirePane(pane) {
    pane.querySelectorAll('[data-a="signin"]').forEach(b => b.onclick = signIn);
    pane.querySelectorAll("[data-retry]").forEach(b => b.onclick = () => { const r = b.dataset.retry; if (r === "feed") { loadFeed(true); loadEnc(); } if (r === "friends") loadFriends(); if (r === "groups") loadGroups(); });
    pane.querySelectorAll("[data-jump]").forEach(b => b.onclick = () => { const [bb, c, v] = b.dataset.jump.split(",").map(Number); if (bb >= 0 && c) jump(bb, c, v || null); });
    const act = (sel, fn) => pane.querySelectorAll(sel).forEach(b => b.onclick = e => { e.stopPropagation(); fn(b); });
    act('[data-a="sharenote"]', () => shareNoteSheet({}));
    act('[data-a="shareset"]', () => { const on = !xp().share; if (window.BibleyExplore) window.BibleyExplore.setPrefs({ share: on }); else pushShare(on); toast(on ? "Your reading is shared with friends" : "Your reading is no longer shared"); paintTab("feed"); });
    act('[data-a="more"]', () => loadFeed(false));
    act("[data-delev]", async b => { if (!(await bConfirm("Remove this from your friends' feed?", { title: "Remove from feed?", okLabel: "Remove", danger: true }))) return; try { await api("/api/social/events/" + encodeURIComponent(b.dataset.delev), { method: "DELETE" }); S.feed.items = S.feed.items.filter(x => x.id !== b.dataset.delev); paintTab("feed"); toast("Removed"); } catch (e) { toast(errText(e)); } });
    act("[data-delenc]", async b => { try { await api("/api/social/encourage/" + encodeURIComponent(b.dataset.delenc), { method: "DELETE" }); S.enc = S.enc.filter(x => x.id !== b.dataset.delenc); paintTab("feed"); } catch (e) { toast(errText(e)); } });
    act("[data-enc]", b => encourageSheet({ to: b.dataset.enc }));
    act('[data-a="encourage"]', () => encourageSheet({}));
    // friends
    const form = pane.querySelector(".bfr-add");
    if (form) form.onsubmit = async e => {
      e.preventDefault(); const inp = form.querySelector("input"), btn = form.querySelector("button"), u = inp.value.trim().replace(/^@/, "");
      if (!u) { inp.focus(); return; }
      btn.disabled = true;
      try { const j = await api("/api/social/friends/requests", { method: "POST", body: { username: u } }); toast(j.status === "accepted" ? "You and @" + j.user.username + " are now friends" : "Friend request sent to @" + j.user.username); inp.value = ""; await loadFriends(); loadFeed(true); }
      catch (er) { toast(errText(er), 4200); }
      btn.disabled = false;
    };
    act("[data-accept]", async b => { b.disabled = true; try { const j = await api("/api/social/friends/requests/" + b.dataset.accept + "/accept", { method: "POST" }); toast("You and " + nameOf(j.user) + " are now friends"); bump("requests", -1); await loadFriends(); loadFeed(true); } catch (e) { toast(errText(e)); b.disabled = false; } });
    act("[data-decline]", async b => { b.disabled = true; try { await api("/api/social/friends/requests/" + b.dataset.decline + "/decline", { method: "POST" }); bump("requests", -1); await loadFriends(); } catch (e) { toast(errText(e)); b.disabled = false; } });
    act("[data-cancel]", async b => { b.disabled = true; try { await api("/api/social/friends/requests/" + b.dataset.cancel, { method: "DELETE" }); await loadFriends(); } catch (e) { toast(errText(e)); b.disabled = false; } });
    act("[data-remove]", async b => { const u = b.dataset.remove; if (!(await bConfirm("Remove @" + u + " from your friends? You'll stop seeing each other's activity.", { title: "Remove friend?", okLabel: "Remove", danger: true }))) return; try { await api("/api/social/friends/" + encodeURIComponent(u), { method: "DELETE" }); toast("Removed @" + u); await loadFriends(); loadFeed(true); } catch (e) { toast(errText(e)); } });
    // groups
    act('[data-a="newgroup"]', () => newGroup());
    act("[data-group]", b => openGroup(b.dataset.group));
    act("[data-join]", async b => { b.disabled = true; try { await api("/api/social/groups/" + b.dataset.join + "/join", { method: "POST" }); bump("invites", -1); toast("You joined the group"); await loadGroups(); openGroup(b.dataset.join); } catch (e) { toast(errText(e)); b.disabled = false; } });
    act("[data-gdecline]", async b => { b.disabled = true; try { await api("/api/social/groups/" + b.dataset.gdecline + "/decline", { method: "POST" }); bump("invites", -1); await loadGroups(); } catch (e) { toast(errText(e)); b.disabled = false; } });
  }
  function bump(k, d) { if (!S.counts) return; S.counts[k] = Math.max(0, (S.counts[k] || 0) + d); setBadge(S.counts); const seg = root.querySelector('[data-tab="' + (k === "requests" ? "friends" : k === "invites" ? "groups" : "feed") + '"] .bfr-badge'); if (seg) { if (S.counts[k]) seg.textContent = S.counts[k]; else seg.remove(); } }
  async function markEncRead() { try { await api("/api/social/encourage/read", { method: "POST" }); } catch {} if (S.counts) { S.counts.encouragements = 0; setBadge(S.counts); const b = root.querySelector('[data-tab="feed"] .bfr-badge'); if (b) b.remove(); } }

  function feedHtml() {
    const share = xp().share;
    let h = '<div class="bfr-card bfr-compose"><div class="bfr-row2"><button type="button" class="bfr-cbtn" data-a="sharenote">' + I.note + "<span>Share a note</span></button>" +
      '<button type="button" class="bfr-cbtn" data-a="encourage">' + I.heart + "<span>Encourage a friend</span></button></div>" +
      '<button type="button" class="bfr-shareline" data-a="shareset">' + I.eye + "<span>Share my reading with friends: <b>" + (share ? "On" : "Off") + "</b></span><em>" + (share ? "Turn off" : "Turn on") + "</em></button></div>";
    if (S.enc && S.enc.length) {
      h += '<div class="bfr-sec">Encouragement for you</div>' + S.enc.map(m => '<div class="bfr-card bfr-enc' + (m.read ? "" : " unread") + '">' + '<div class="bfr-meta">' + avatar(m.from) + "<span>" + who(m.from) + " encouraged you<small>" + esc(ago(m.created_at)) + '</small></span><button type="button" class="bfr-x" data-delenc="' + esc(m.id) + '" aria-label="Remove">' + I.x + "</button></div>" +
        (m.body ? '<p class="bfr-body">' + esc(m.body) + "</p>" : "") + (m.ref ? '<blockquote class="bfr-verse">' + (m.verse_text ? esc(m.verse_text) : "") + "<cite>" + esc(m.ref) + "</cite></blockquote>" : "") +
        '<div class="bfr-acts"><button type="button" class="fx-btn small" data-enc="' + esc(m.from.username) + '">' + I.heart + "Encourage back</button></div></div>").join("");
    }
    h += '<div class="bfr-sec">Friends\u2019 activity</div>';
    if (S.err.feed && !S.feed) return h + errHtml(S.err.feed, "feed");
    if (!S.feed) return h + '<div class="bfr-load">Loading\u2026</div>';
    if (!S.feed.items.length) return h + '<div class="bfr-empty">' + (S.feed.friends ? "Nothing yet. When your friends share a note, or read with sharing on, it shows here." : "Add a friend to see what they\u2019re reading. Open the Friends tab and add them by username.") + "</div>";
    h += S.feed.items.map(e => {
      const jumpTo = e.b != null && e.c ? ' data-jump="' + e.b + "," + e.c + "," + (e.v || "") + '"' : "";
      return '<div class="bfr-card bfr-ev">' + '<div class="bfr-meta">' + avatar(e.user, e.is_me ? "me" : "") + "<span>" + (e.is_me ? "<b class=\"bfr-name\">You</b>" : who(e.user)) + (e.kind === "read" ? " read " : " shared a note on ") +
        '<button type="button" class="bfr-ref"' + jumpTo + ">" + esc(e.ref) + "</button><small>" + esc(ago(e.created_at)) + "</small></span>" + (e.is_me ? '<button type="button" class="bfr-x" data-delev="' + esc(e.id) + '" aria-label="Remove">' + I.trash + "</button>" : "") + "</div>" +
        (e.kind === "note" && e.body ? '<p class="bfr-body">' + esc(e.body) + "</p>" : "") + "</div>";
    }).join("");
    if (S.feed.next) h += '<button type="button" class="fx-btn block bfr-moreb" data-a="more">' + (S.loading.feed ? "Loading\u2026" : "Show more") + "</button>";
    return h;
  }
  function friendsHtml() {
    let h = '<form class="bfr-card bfr-add" autocomplete="off"><label class="bfr-lab">Add a friend by username</label><div class="bfr-addrow"><input type="text" class="fx-input" placeholder="username" aria-label="Friend\u2019s username" autocapitalize="none" spellcheck="false" maxlength="40" enterkeyhint="send"><button type="submit" class="fx-btn primary">' + I.send + "Send</button></div>" +
      '<small class="bfr-hint">They\u2019ll see your request in their Friends tab. You\u2019ll only see each other\u2019s activity once they accept.</small></form>';
    if (S.err.friends && !S.friends) return h + errHtml(S.err.friends, "friends");
    if (!S.friends) return h + '<div class="bfr-load">Loading\u2026</div>';
    const F = S.friends;
    if (F.incoming.length) h += '<div class="bfr-sec">Friend requests</div>' + F.incoming.map(r => '<div class="bfr-card bfr-person">' + avatar(r.user) + '<span class="bfr-pt">' + who(r.user) + "<small>@" + esc(r.user.username) + " \u00b7 " + esc(ago(r.created_at)) + '</small></span><button type="button" class="fx-btn small primary" data-accept="' + esc(r.id) + '">Accept</button><button type="button" class="fx-btn small" data-decline="' + esc(r.id) + '">Decline</button></div>').join("");
    if (F.outgoing.length) h += '<div class="bfr-sec">Waiting for them</div>' + F.outgoing.map(r => '<div class="bfr-card bfr-person">' + avatar(r.user) + '<span class="bfr-pt">' + who(r.user) + "<small>@" + esc(r.user.username) + " \u00b7 asked " + esc(ago(r.created_at)) + '</small></span><button type="button" class="fx-btn small" data-cancel="' + esc(r.id) + '">Cancel</button></div>').join("");
    h += '<div class="bfr-sec">Your friends' + (F.friends.length ? " \u00b7 " + F.friends.length : "") + "</div>";
    h += F.friends.length ? F.friends.map(f => '<div class="bfr-card bfr-person">' + avatar(f) + '<span class="bfr-pt">' + who(f) + "<small>@" + esc(f.username) + '</small></span><button type="button" class="fx-btn small" data-enc="' + esc(f.username) + '" aria-label="Encourage ' + esc(nameOf(f)) + '">' + I.heart + 'Encourage</button><button type="button" class="bfr-x" data-remove="' + esc(f.username) + '" aria-label="Remove ' + esc(nameOf(f)) + '">' + I.x + "</button></div>").join("")
      : '<div class="bfr-empty">No friends yet. Ask a friend for their Bibley username (it\u2019s in their Settings \u203a Account & Cloud Sync) and add them above.</div>';
    return h;
  }
  function groupsHtml() {
    let h = "";
    if (S.err.groups && !S.groups) return errHtml(S.err.groups, "groups");
    if (!S.groups) return '<div class="bfr-load">Loading\u2026</div>';
    const G = S.groups;
    if (G.invites.length) h += '<div class="bfr-sec">Invitations</div>' + G.invites.map(g => '<div class="bfr-card bfr-ginv"><div class="bfr-gt">' + I.group + "<span><b>" + esc(g.name) + "</b><small>From " + esc(nameOf(g.owner)) + " \u00b7 " + g.days + " days \u00b7 " + g.member_count + (g.member_count === 1 ? " member" : " members") + '</small></span></div><div class="bfr-acts"><button type="button" class="fx-btn small primary" data-join="' + esc(g.id) + '">Join</button><button type="button" class="fx-btn small" data-gdecline="' + esc(g.id) + '">Decline</button></div></div>').join("");
    h += '<div class="bfr-sec">Your reading groups</div>';
    h += G.groups.length ? G.groups.map(g => {
      const d = dayToday(g), st = d < 1 ? "Starts " + fmtDay(dayDate(g.start_date, 1)) : d > g.days ? "Finished" : "Day " + d + " of " + g.days;
      return '<button type="button" class="bfr-card bfr-gcard" data-group="' + esc(g.id) + '"><div class="bfr-gt">' + I.group + "<span><b>" + esc(g.name) + "</b><small>" + esc(st) + " \u00b7 " + g.member_count + (g.member_count === 1 ? " member" : " members") + (g.is_owner ? " \u00b7 you lead it" : "") + "</small></span>" + I.chev + "</div></button>";
    }).join("") : '<div class="bfr-empty">No groups yet. Start one, pick what to read, and invite your friends to read along.</div>';
    h += '<button type="button" class="fx-btn primary block bfr-newg" data-a="newgroup">' + I.plus + "New reading group</button>";
    return h;
  }

  /* ---------- modal sheet ---------- */
  function modal(title, html) {
    const m = $(".bfr-modal"); m.hidden = false;
    m.innerHTML = '<div class="bfr-mc" role="dialog" aria-label="' + esc(title) + '"><div class="bfr-mh"><b>' + esc(title) + '</b><button type="button" class="bfr-hb" data-a="mx" aria-label="Close">' + I.x + '</button></div><div class="bfr-mb">' + html + "</div></div>";
    m.onclick = e => { if (e.target === m) closeModal(); };
    m.querySelector('[data-a="mx"]').onclick = closeModal;
    return m.querySelector(".bfr-mb");
  }
  function closeModal() { const m = root && $(".bfr-modal"); if (m) { m.hidden = true; m.innerHTML = ""; } if (sheetOnly) { sheetOnly = false; close(); } }
  const counter = (ta, out, max) => { const f = () => { out.textContent = ta.value.length + " / " + max; out.classList.toggle("over", ta.value.length > max); }; ta.addEventListener("input", f); f(); };
  function friendOptions(sel) { const fs = (S.friends && S.friends.friends) || []; return fs.map(f => '<option value="' + esc(f.username) + '"' + (f.username === sel ? " selected" : "") + ">" + esc(nameOf(f)) + " (@" + esc(f.username) + ")</option>").join(""); }
  async function ensureFriends() { if (!S.friends) try { S.friends = await api("/api/social/friends"); } catch {} return (S.friends && S.friends.friends) || []; }

  // share a note to friends' feed; t = {ref, text, b, c, v} (optional verse)
  function shareNoteSheet(t) {
    if (!signedIn()) { signIn(); return; }
    const cur = C() && C().panes ? C().panes.a : null;
    const ref = t.ref || (cur ? bookName(cur.bookIdx) + " " + cur.chapter : "");
    const body = modal("Share with friends", (t.text ? '<blockquote class="bfr-verse">' + esc(t.text) + "<cite>" + esc(t.ref) + "</cite></blockquote>" : '<label class="bfr-lab">Passage</label><input type="text" class="fx-input" data-f="ref" maxlength="80" value="' + esc(ref) + '">') +
      '<label class="bfr-lab">Your note</label><textarea class="fx-textarea" data-f="body" rows="4" maxlength="' + LIM.NOTE + '" placeholder="' + (t.text ? "What stands out to you? (optional)" : "What stands out to you?") + '"></textarea><div class="bfr-count"></div>' +
      '<p class="bfr-hint">Only your friends see this, in their Friends feed. You can remove it any time.</p><button type="button" class="fx-btn primary block" data-a="go">' + I.send + "Share</button>");
    const ta = body.querySelector("textarea"); counter(ta, body.querySelector(".bfr-count"), LIM.NOTE); setTimeout(() => { try { ta.focus(); } catch {} }, 200);
    body.querySelector('[data-a="go"]').onclick = async ev => {
      const note = ta.value.trim(), refEl = body.querySelector('[data-f="ref"]'), r = (refEl ? refEl.value.trim() : t.ref) || ref;
      let text = note; if (t.text) { const q = "\u201c" + t.text + "\u201d"; text = note ? note + "\n\n" + q : q; }
      if (!text) { toast("Write something to share"); return; }
      if (text.length > LIM.NOTE) text = text.slice(0, LIM.NOTE - 1) + "\u2026";
      if (!r) { toast("Add the passage it's about"); return; }
      ev.target.disabled = true;
      const loc = t.b != null ? { b: t.b, c: t.c, v: t.v } : refEl && cur && r === ref ? { b: cur.bookIdx, c: cur.chapter } : parseRef(r);
      try { await api("/api/social/events", { method: "POST", body: Object.assign({ kind: "note", ref: r.slice(0, 80), body: text }, loc || {}) }); closeModal(); toast("Shared with your friends"); if (isOpen()) loadFeed(true); }
      catch (e) { toast(errText(e), 4000); ev.target.disabled = false; }
    };
  }
  function parseRef(r) {
    const m = /^((?:[123]\s*)?[A-Za-z][A-Za-z .]*?)\s+(\d+)(?::(\d+))?/.exec(String(r || "").trim()); if (!m) return null;
    const n = m[1].toLowerCase().replace(/\s+/g, " ").trim(); const B = BOOKS();
    let b = B.findIndex(x => x[0].toLowerCase() === n || x[1].toLowerCase() === n); if (b < 0) b = B.findIndex(x => x[0].toLowerCase().startsWith(n) || x[1].toLowerCase().startsWith(n));
    if (b < 0 || +m[2] < 1 || +m[2] > B[b][2]) return null; return { b, c: +m[2], v: m[3] ? +m[3] : null };
  }
  async function encourageSheet(o) {
    if (!signedIn()) { signIn(); return; }
    const fs = await ensureFriends();
    if (!fs.length) { toast("Add a friend first, then you can encourage them"); open({ tab: "friends" }); return; }
    const body = modal("Encourage a friend", '<label class="bfr-lab">To</label><select class="fx-input" data-f="to">' + friendOptions(o.to) + "</select>" +
      (o.ref ? '<blockquote class="bfr-verse">' + esc(o.text || "") + "<cite>" + esc(o.ref) + "</cite></blockquote>" : '<label class="bfr-lab">Verse <i>(optional)</i></label><input type="text" class="fx-input" data-f="ref" maxlength="80" placeholder="e.g. Philippians 4:13">') +
      '<label class="bfr-lab">Note</label><textarea class="fx-textarea" data-f="body" rows="3" maxlength="' + LIM.ENC + '" placeholder="Praying for you today\u2026"></textarea><div class="bfr-count"></div>' +
      '<button type="button" class="fx-btn primary block" data-a="go">' + I.heart + "Send encouragement</button>");
    const ta = body.querySelector("textarea"); counter(ta, body.querySelector(".bfr-count"), LIM.ENC);
    body.querySelector('[data-a="go"]').onclick = async ev => {
      const to = body.querySelector('[data-f="to"]').value, note = ta.value.trim(), refEl = body.querySelector('[data-f="ref"]');
      const ref = o.ref || (refEl ? refEl.value.trim() : "");
      if (!note && !ref) { toast("Write a note or add a verse"); return; }
      if (note.length > LIM.ENC) { toast("Keep it to " + LIM.ENC + " characters"); return; }
      ev.target.disabled = true;
      let vt = o.text || "";
      if (!vt && ref) { const p = parseRef(ref); if (p && p.v) vt = await verseText(p).catch(() => ""); }
      try { await api("/api/social/encourage", { method: "POST", body: { username: to, body: note, ref: ref.slice(0, 80), verse_text: String(vt || "").slice(0, 1200) } }); closeModal(); toast("Encouragement sent"); }
      catch (e) { toast(errText(e), 4000); ev.target.disabled = false; }
    };
  }
  // the verse text for an encouragement typed by reference: read it from the chapter on screen when it matches
  async function verseText(p) {
    const cur = C() && C().panes ? C().panes.a : null;
    if (cur && cur.bookIdx === p.b && cur.chapter === p.c) { const s = document.querySelector('.pane[data-pane="a"] .verses-text span[data-verse="' + p.v + '"]'); if (s) { const c = s.cloneNode(true); c.querySelectorAll("sup, .bx-inl").forEach(x => x.remove()); return c.textContent.trim(); } }
    return "";
  }
  // from the verse selection bar
  function shareVerse(t) {
    if (!xp().friends) return;
    if (!signedIn()) { toast("Sign in to share with friends"); signIn(); return; }
    build();
    if (!isOpen()) { baseState = JSON.stringify(history.state == null ? null : history.state); sheetOnly = true; root.classList.add("open", "bfr-sheetonly"); document.documentElement.classList.add("bfr-on"); stack = []; push({ v: "home" }); paintHome(); refresh(); }
    const body = modal("Share " + (t.ref || "this verse"), '<blockquote class="bfr-verse">' + esc(t.text) + "<cite>" + esc(t.ref) + "</cite></blockquote>" +
      '<button type="button" class="bfr-choice" data-a="feed">' + I.note + "<span><b>Share to your friends\u2019 feed</b><small>Add a thought; all your friends can see it</small></span>" + I.chev + "</button>" +
      '<button type="button" class="bfr-choice" data-a="enc">' + I.heart + "<span><b>Send to a friend</b><small>A verse and a short note, just for them</small></span>" + I.chev + "</button>");
    body.querySelector('[data-a="feed"]').onclick = () => shareNoteSheet(t);
    body.querySelector('[data-a="enc"]').onclick = () => encourageSheet({ ref: t.ref, text: t.text });
  }

  /* ---------- reading groups ---------- */
  async function newGroup() {
    if (!signedIn()) { signIn(); return; }
    const fs = await ensureFriends(), B = BOOKS();
    const bookBtn = (b, i) => '<button type="button" class="bfr-bk" data-bk="' + i + '" aria-pressed="false">' + esc(b[1] === "Psalm" ? "Psalms" : b[1]) + "</button>";
    const body = modal("New reading group",
      '<label class="bfr-lab">Group name</label><input type="text" class="fx-input" data-f="name" maxlength="' + LIM.GNAME + '" placeholder="e.g. Gospel of John together">' +
      '<label class="bfr-lab">Plan</label><div class="bfr-seg2"><button type="button" class="on" data-pt="books">A chapter a day</button><button type="button" data-pt="custom">My own list</button></div>' +
      '<div data-pp="books"><div class="bfr-bkh"><span>Pick books</span><span class="bfr-bksum">None picked</span></div><div class="bfr-bks">' +
      '<div class="bfr-bkg">Old Testament</div>' + B.slice(0, 39).map((b, i) => bookBtn(b, i)).join("") + '<div class="bfr-bkg">New Testament</div>' + B.slice(39).map((b, i) => bookBtn(b, i + 39)).join("") + "</div>" +
      '<label class="bfr-lab">Chapters each day</label><div class="bfr-seg2 small">' + [1, 2, 3, 4].map(n => '<button type="button" data-pd="' + n + '" class="' + (n === 1 ? "on" : "") + '">' + n + "</button>").join("") + "</div></div>" +
      '<div data-pp="custom" hidden><textarea class="fx-textarea" data-f="items" rows="6" placeholder="One reading per line, one line per day:\nPsalm 23\nJohn 3\nRomans 8"></textarea><small class="bfr-hint">Up to ' + LIM.CUSTOM + " days.</small></div>" +
      '<label class="bfr-lab">Start date</label><input type="date" class="fx-input" data-f="start" value="' + todayStr() + '">' +
      (fs.length ? '<label class="bfr-lab">Invite friends</label><div class="bfr-inv">' + fs.map(f => '<label class="bfr-chk"><input type="checkbox" value="' + esc(f.username) + '"><span>' + esc(nameOf(f)) + " <small>@" + esc(f.username) + "</small></span></label>").join("") + "</div>" : '<p class="bfr-hint">Add friends first to invite them; you can invite people later too.</p>') +
      '<button type="button" class="fx-btn primary block" data-a="go">' + I.group + "Create group</button>");
    let pt = "books", pd = 1; const picked = new Set();
    const sum = () => { const n = [...picked].reduce((a, i) => a + B[i][2], 0); body.querySelector(".bfr-bksum").textContent = picked.size ? picked.size + (picked.size === 1 ? " book \u00b7 " : " books \u00b7 ") + Math.ceil(n / pd) + " days" : "None picked"; };
    body.querySelectorAll("[data-pt]").forEach(b => b.onclick = () => { pt = b.dataset.pt; body.querySelectorAll("[data-pt]").forEach(x => x.classList.toggle("on", x === b)); body.querySelectorAll("[data-pp]").forEach(x => { x.hidden = x.dataset.pp !== pt; }); });
    body.querySelectorAll("[data-pd]").forEach(b => b.onclick = () => { pd = +b.dataset.pd; body.querySelectorAll("[data-pd]").forEach(x => x.classList.toggle("on", x === b)); sum(); });
    body.querySelectorAll("[data-bk]").forEach(b => b.onclick = () => { const i = +b.dataset.bk; if (picked.has(i)) picked.delete(i); else picked.add(i); b.classList.toggle("on", picked.has(i)); b.setAttribute("aria-pressed", picked.has(i)); sum(); });
    body.querySelector('[data-a="go"]').onclick = async ev => {
      const name = body.querySelector('[data-f="name"]').value.trim(), start = body.querySelector('[data-f="start"]').value || todayStr();
      if (!name) { toast("Give the group a name"); body.querySelector('[data-f="name"]').focus(); return; }
      let plan;
      if (pt === "books") { if (!picked.size) { toast("Pick at least one book"); return; } plan = { type: "books", books: [...picked].sort((a, b) => a - b), per_day: pd }; }
      else { const items = body.querySelector('[data-f="items"]').value.split("\n").map(s => s.trim()).filter(Boolean); if (!items.length) { toast("Add at least one reading"); return; } if (items.length > LIM.CUSTOM) { toast("Up to " + LIM.CUSTOM + " days"); return; } plan = { type: "custom", items }; }
      const invite = [...body.querySelectorAll(".bfr-inv input:checked")].map(i => i.value);
      ev.target.disabled = true;
      try { const j = await api("/api/social/groups", { method: "POST", body: { name, plan, start_date: start, invite } }); closeModal(); toast("Group created" + (j.invited && j.invited.length ? " \u00b7 invited " + j.invited.length : "")); S.tab = "groups"; await loadGroups(); paintHome(); openGroup(j.group.id); }
      catch (e) { toast(errText(e), 4000); ev.target.disabled = false; }
    };
  }
  const G = { id: null, data: null, day: 1, dayData: null, loading: false };
  function openGroup(id) { G.id = id; G.data = null; G.dayData = null; G.day = null; if (top().v !== "group") push({ v: "group", id }); paintGroup(); loadGroup(); }
  async function loadGroup(day) {
    const id = G.id;
    try {
      const want = day || G.day || 0;
      const j = await api("/api/social/groups/" + id + (want ? "?day=" + want : ""));
      if (G.id !== id) return;
      G.data = j.group;
      if (j.group.my_status !== "joined") { G.dayData = null; paintGroup(); return; }
      if (!want) { const t = Math.min(Math.max(dayToday(j.group), 1), j.group.days); if (t !== (j.day && j.day.day)) { G.day = t; return loadDay(t); } }
      G.day = j.day.day; G.dayData = j.day; paintGroup();
    } catch (e) { if (G.id !== id) return; G.err = e; paintGroup(); }
  }
  async function loadDay(d) {
    const id = G.id; G.day = d; G.dayData = null; paintGroup();
    try { const j = await api("/api/social/groups/" + id + "/days/" + d); if (G.id !== id || G.day !== d) return; G.dayData = j.day; paintGroup(); }
    catch (e) { G.err = e; paintGroup(); }
  }
  function paintGroup() {
    const el = $('[data-v="group"]'); const g = G.data;
    el.innerHTML = '<div class="bfr-h"><button type="button" class="bfr-hb" data-a="back" aria-label="Back">' + I.back + '</button><div class="bfr-ht">' + esc(g ? g.name : "Reading group") + "<small>" + (g ? esc(g.days + " days \u00b7 " + g.member_count + (g.member_count === 1 ? " member" : " members") + " \u00b7 led by " + (g.is_owner ? "you" : nameOf(g.owner))) : "") + "</small></div>" +
      (g && g.my_status === "joined" ? '<button type="button" class="bfr-hb" data-a="gmenu" aria-label="Group options">' + I.more + "</button>" : "") + '</div><div class="bfr-scroll"><div class="bfr-pane"></div></div>';
    el.querySelector('[data-a="back"]').onclick = () => history.back();
    const pane = el.querySelector(".bfr-pane");
    if (!g) { pane.innerHTML = G.err ? errHtml(G.err, "group") : '<div class="bfr-load">Loading\u2026</div>'; const r = pane.querySelector("[data-retry]"); if (r) r.onclick = () => { G.err = null; loadGroup(); }; return; }
    el.querySelector('[data-a="gmenu"]') && (el.querySelector('[data-a="gmenu"]').onclick = groupMenu);
    // 8.5: days you marked done count toward Reading progress (bibley-progress.js keeps them on this device)
    if (g.my_status === "joined" && window.BibleyProgress && Array.isArray(g.plan)) { try { const dn = new Set(g.my_done || []); const DD = G.dayData; if (DD && DD.day) { if (DD.i_done) dn.add(DD.day); else dn.delete(DD.day); } g.my_done = [...dn].sort((a, b) => a - b); window.BibleyProgress.syncGroup(g.id, g.plan, g.my_done); } catch {} }
    if (g.my_status !== "joined") {
      pane.innerHTML = '<div class="bfr-state">' + I.group + "<b>You\u2019re invited to " + esc(g.name) + "</b><span>" + esc(nameOf(g.owner)) + " started this group: " + g.days + " days of reading.</span>" +
        '<div class="bfr-acts"><button type="button" class="fx-btn primary" data-join="' + esc(g.id) + '">Join</button><button type="button" class="fx-btn" data-gdecline="' + esc(g.id) + '">Decline</button></div></div>';
      pane.querySelector("[data-join]").onclick = async () => { try { await api("/api/social/groups/" + g.id + "/join", { method: "POST" }); bump("invites", -1); loadGroups(); G.data = null; loadGroup(); } catch (e) { toast(errText(e)); } };
      pane.querySelector("[data-gdecline]").onclick = async () => { try { await api("/api/social/groups/" + g.id + "/decline", { method: "POST" }); bump("invites", -1); await loadGroups(); history.back(); } catch (e) { toast(errText(e)); } };
      return;
    }
    const d = G.day || 1, today = dayToday(g), dt = dayDate(g.start_date, d), D = G.dayData, rd = g.plan[d - 1];
    const doneN = D ? D.done.length : 0, mem = D ? D.members.filter(m => m.status === "joined") : [];
    let h = '<div class="bfr-daynav"><button type="button" class="bfr-hb" data-day="' + (d - 1) + '"' + (d <= 1 ? " disabled" : "") + ' aria-label="Previous day">' + I.left + '</button><div><b>Day ' + d + " of " + g.days + "</b><small>" + esc(fmtDay(dt)) + (d === today ? " \u00b7 today" : today < 1 && d === 1 ? " \u00b7 starts then" : "") + '</small></div><button type="button" class="bfr-hb" data-day="' + (d + 1) + '"' + (d >= g.days ? " disabled" : "") + ' aria-label="Next day">' + I.right + "</button></div>";
    h += '<div class="bfr-card bfr-today"><div class="bfr-eyebrow">' + (d === today ? "Today\u2019s reading" : "Reading") + '</div><div class="bfr-reading">' + esc(rd ? rd.label : "") + "</div>" +
      '<div class="bfr-acts">' + (rd && rd.b != null ? '<button type="button" class="fx-btn small" data-jump="' + rd.b + "," + rd.c + ',">' + I.book + "Read it</button>" : (parseRef(rd && rd.label) ? '<button type="button" class="fx-btn small" data-jumpref="' + esc(rd.label) + '">' + I.book + "Read it</button>" : "")) +
      '<button type="button" class="fx-btn small ' + (D && D.i_done ? "primary" : "") + '" data-a="done"' + (D ? "" : " disabled") + ">" + I.check + (D && D.i_done ? "Done" : "Mark done") + "</button></div>" +
      '<div class="bfr-donebar"><i style="width:' + (mem.length ? Math.round(doneN / mem.length * 100) : 0) + '%"></i></div><small class="bfr-hint">' + (D ? doneN + " of " + mem.length + " finished" : "Loading\u2026") + "</small></div>";
    if (D) {
      h += '<div class="bfr-sec">Members</div><div class="bfr-card bfr-mems">' + D.members.map(m => '<div class="bfr-mem">' + avatar(m, m.is_me ? "me" : "") + '<span class="bfr-pt">' + who(m) + (m.is_me ? " <small>(you)</small>" : "") + "<small>" + (m.status === "invited" ? "invited" : m.is_owner ? "leads the group" : "@" + esc(m.username)) + "</small></span>" +
        (m.status === "joined" ? '<span class="bfr-tick' + (m.done ? " on" : "") + '" aria-label="' + (m.done ? "done" : "not yet") + '">' + (m.done ? I.check : "") + "</span>" : "") +
        (g.is_owner && !m.is_me ? '<button type="button" class="bfr-x" data-kick="' + esc(m.username) + '" aria-label="Remove ' + esc(nameOf(m)) + '">' + I.x + "</button>" : "") + "</div>").join("") +
        '<button type="button" class="fx-btn small" data-a="invite">' + I.plus + "Invite a friend</button></div>";
      h += '<div class="bfr-sec">Discussion \u00b7 day ' + d + "</div>" + (D.comments.length ? D.comments.map(c => '<div class="bfr-card bfr-cm"><div class="bfr-meta">' + avatar(c.author, c.is_me ? "me" : "") + "<span>" + who(c.author) + "<small>" + esc(ago(c.created_at)) + "</small></span>" + (c.can_delete ? '<button type="button" class="bfr-x" data-delc="' + esc(c.id) + '" aria-label="Delete comment">' + I.trash + "</button>" : "") + '</div><p class="bfr-body">' + esc(c.body) + "</p></div>").join("") : '<div class="bfr-empty">No comments yet. What stood out to you?</div>') +
        '<form class="bfr-card bfr-cform"><textarea class="fx-textarea" rows="2" maxlength="' + LIM.COMMENT + '" placeholder="Add to the discussion\u2026" aria-label="Comment"></textarea><button type="submit" class="fx-btn primary small">' + I.send + "Post</button></form>";
    } else h += '<div class="bfr-load">Loading\u2026</div>';
    pane.innerHTML = h;
    pane.querySelectorAll("[data-day]").forEach(b => b.onclick = () => { const n = +b.dataset.day; if (n >= 1 && n <= g.days) loadDay(n); });
    pane.querySelectorAll("[data-jump]").forEach(b => b.onclick = () => { const [bb, c] = b.dataset.jump.split(",").map(Number); jump(bb, c); });
    pane.querySelectorAll("[data-jumpref]").forEach(b => b.onclick = () => { const p = parseRef(b.dataset.jumpref); if (p) jump(p.b, p.c, p.v); });
    const done = pane.querySelector('[data-a="done"]');
    if (done) done.onclick = async () => { done.disabled = true; try { const j = await api("/api/social/groups/" + g.id + "/days/" + d + "/done", { method: "PUT", body: { done: !(D && D.i_done) } }); G.dayData = j.day; if (j.day.i_done) toast("Day " + d + " done \u2713"); paintGroup(); } catch (e) { toast(errText(e)); done.disabled = false; } };
    const inv = pane.querySelector('[data-a="invite"]'); if (inv) inv.onclick = () => inviteSheet(g);
    pane.querySelectorAll("[data-kick]").forEach(b => b.onclick = async () => { if (!(await bConfirm("Remove @" + b.dataset.kick + " from " + g.name + "?", { title: "Remove member?", okLabel: "Remove", danger: true }))) return; try { await api("/api/social/groups/" + g.id + "/members/" + encodeURIComponent(b.dataset.kick), { method: "DELETE" }); loadDay(d); } catch (e) { toast(errText(e)); } });
    pane.querySelectorAll("[data-delc]").forEach(b => b.onclick = async () => { if (!(await bConfirm("Delete this comment?", { title: "Delete comment?", okLabel: "Delete", danger: true }))) return; try { await api("/api/social/groups/" + g.id + "/comments/" + b.dataset.delc, { method: "DELETE" }); G.dayData.comments = G.dayData.comments.filter(c => c.id !== b.dataset.delc); paintGroup(); } catch (e) { toast(errText(e)); } });
    const cf = pane.querySelector(".bfr-cform");
    if (cf) cf.onsubmit = async e => {
      e.preventDefault(); const ta = cf.querySelector("textarea"), t = ta.value.trim(); if (!t) return;
      if (t.length > LIM.COMMENT) { toast("Comment is too long"); return; }
      cf.querySelector("button").disabled = true;
      try { const j = await api("/api/social/groups/" + g.id + "/days/" + d + "/comments", { method: "POST", body: { body: t } }); G.dayData.comments.push(j.comment); paintGroup(); const sc = el.querySelector(".bfr-scroll"); if (sc) sc.scrollTop = sc.scrollHeight; }
      catch (er) { toast(errText(er), 4000); cf.querySelector("button").disabled = false; }
    };
  }
  async function inviteSheet(g) {
    const fs = await ensureFriends(), inG = new Set(((G.dayData && G.dayData.members) || []).map(m => m.username));
    const avail = fs.filter(f => !inG.has(f.username));
    if (!avail.length) { toast(fs.length ? "All your friends are already in this group" : "Add friends first, then invite them"); return; }
    const body = modal("Invite to " + g.name, '<div class="bfr-inv">' + avail.map(f => '<label class="bfr-chk"><input type="checkbox" value="' + esc(f.username) + '"><span>' + esc(nameOf(f)) + " <small>@" + esc(f.username) + "</small></span></label>").join("") + '</div><button type="button" class="fx-btn primary block" data-a="go">' + I.send + "Send invites</button>");
    body.querySelector('[data-a="go"]').onclick = async ev => {
      const us = [...body.querySelectorAll("input:checked")].map(i => i.value); if (!us.length) { toast("Pick someone to invite"); return; }
      ev.target.disabled = true; let n = 0;
      for (const u of us) { try { await api("/api/social/groups/" + g.id + "/invite", { method: "POST", body: { username: u } }); n++; } catch (e) { toast(errText(e), 3500); } }
      closeModal(); if (n) toast("Invited " + n); loadDay(G.day);
    };
  }
  function groupMenu() {
    const g = G.data;
    const body = modal(g.name, (g.is_owner ? '<button type="button" class="bfr-choice" data-a="rename">' + I.note + "<span><b>Rename group</b></span></button>" : "") +
      '<button type="button" class="bfr-choice" data-a="invite">' + I.plus + "<span><b>Invite a friend</b></span></button>" +
      '<button type="button" class="bfr-choice" data-a="plan">' + I.book + "<span><b>See the whole plan</b><small>" + g.days + " days from " + esc(fmtDay(dayDate(g.start_date, 1))) + "</small></span></button>" +
      '<button type="button" class="bfr-choice danger" data-a="leave">' + I.back + "<span><b>Leave group</b>" + (g.is_owner ? "<small>Another member will lead it; if you're the only one, it's deleted</small>" : "") + "</span></button>" +
      (g.is_owner ? '<button type="button" class="bfr-choice danger" data-a="del">' + I.trash + "<span><b>Delete group</b><small>Removes it for everyone, with its discussion</small></span></button>" : ""));
    const on = (a, fn) => { const b = body.querySelector('[data-a="' + a + '"]'); if (b) b.onclick = fn; };
    on("invite", () => { closeModal(); inviteSheet(g); });
    on("rename", async () => { const n = await bPrompt("Group name", g.name, { title: "Rename group", okLabel: "Save" }); if (n == null || !n.trim()) return; try { const j = await api("/api/social/groups/" + g.id, { method: "PATCH", body: { name: n.trim().slice(0, LIM.GNAME) } }); G.data.name = j.group.name; closeModal(); paintGroup(); loadGroups(); } catch (e) { toast(errText(e)); } });
    on("plan", () => {
      const mine = new Set(g.my_done || []);
      const b2 = modal("The plan", '<ol class="bfr-plan">' + g.plan.map(p => '<li><button type="button" data-pday="' + p.day + '"' + (p.day === G.day ? ' class="on"' : "") + '><span>Day ' + p.day + "</span><b>" + esc(p.label) + "</b>" + (mine.has(p.day) ? I.check : "") + "</button></li>").join("") + "</ol>");
      b2.querySelectorAll("[data-pday]").forEach(x => x.onclick = () => { closeModal(); loadDay(+x.dataset.pday); });
      const cur = b2.querySelector(".on"); if (cur) setTimeout(() => cur.scrollIntoView({ block: "center" }), 30);
    });
    on("leave", async () => { if (!(await bConfirm("Leave " + g.name + "?", { title: "Leave group?", okLabel: "Leave", danger: true }))) return; try { await api("/api/social/groups/" + g.id + "/leave", { method: "POST" }); closeModal(); toast("You left " + g.name); await loadGroups(); history.back(); } catch (e) { toast(errText(e)); } });
    on("del", async () => { if (!(await bConfirm("Delete " + g.name + " for everyone? Its discussion is deleted too.", { title: "Delete group?", okLabel: "Delete", danger: true }))) return; try { await api("/api/social/groups/" + g.id, { method: "DELETE" }); closeModal(); toast("Group deleted"); await loadGroups(); history.back(); } catch (e) { toast(errText(e)); } });
  }

  /* ---------- share my reading ---------- */
  let pendingShare = null;
  async function pushShare(on) {
    if (!signedIn()) { pendingShare = on; return false; }
    try { await api("/api/social/settings", { method: "PUT", body: { share_reading: !!on } }); pendingShare = null; if (S.settings) S.settings.share_reading = !!on; return true; } catch { pendingShare = on; return false; }
  }
  const sentRead = new Set();
  async function postRead(b, c) {
    const p = xp(); if (!p.share || !p.friends || !signedIn()) return;
    const k = b + ":" + c + ":" + todayStr(); if (sentRead.has(k)) return; sentRead.add(k);
    const body = { kind: "read", ref: bookName(b) + " " + c, b, c };
    try { await api("/api/social/events", { method: "POST", body }); }
    catch (e) { if (e.status === 403 && await pushShare(true)) { try { await api("/api/social/events", { method: "POST", body }); } catch {} } }
  }

  /* ---------- entry: Friends button in the Writings header ---------- */
  function writingsButton(bwr) {
    const h = bwr.querySelector(".bwr-list .bwr-h"); if (!h || h.querySelector(".bfr-wbtn")) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "bwr-hbtn bfr-wbtn"; b.setAttribute("aria-label", "Friends & groups"); b.innerHTML = I.users + "<span>Friends</span>";
    b.onclick = () => open();
    const nw = h.querySelector(".bwr-new"); h.insertBefore(b, nw || null);
    const sync = () => { b.hidden = !xp().friends; }; sync(); window.addEventListener("bibley:explore-prefs", sync);
  }
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains("bwr")) setTimeout(() => writingsButton(n), 0); }))).observe(document.body, { childList: true });
  const bw = document.querySelector(".bwr"); if (bw) writingsButton(bw);
  window.addEventListener("bibley:explore-prefs", e => { const p = e.detail || xp(); if (!p.friends && isOpen()) close(); });
  // learn the badge count quietly once after start (requests + invites + unread encouragement), and send a pending share choice
  setTimeout(async () => { if (!xp().friends || !signedIn()) return; try { const j = await api("/api/social/me"); setBadge(j.counts); const want = xp().share; if (j.settings.share_reading !== want) pushShare(want); } catch {} }, 7000);

  window.BibleyFriends = { open, close, isOpen, shareVerse, postRead, pushShare, badge: () => badgeN, icon: I.users, _api: api };
})();
