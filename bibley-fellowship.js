(() => {
  "use strict";
  if (window.BibleyFellowship) return;
  const API = window.BibleyAPI && window.BibleyAPI.fellowship;
  if (!API) return;
  const $ = id => document.getElementById(id);
  const html = document.documentElement;
  const C = () => window.BibleyCore;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sv = (d, s) => '<svg class="bf-ic" viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const I = {
    rings: sv('<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/>', 20),
    msg: sv('<path d="M4 5h16v11H10l-4 3.5V16H4z"/>'),
    call: sv('<path d="M5 4h4l1.5 4.5-2.3 1.4a11 11 0 0 0 5.9 5.9l1.4-2.3L20 15v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>'),
    note: sv('<path d="M5 3.5h10l4 4v13H5z"/><path d="M15 3.5v4h4M8 11h8M8 14.5h8M8 18h5"/>'),
    more: sv('<circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>'),
    info: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 10.5V17M12 7v.01"/>'),
    mic: sv('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'),
    micOff: sv('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7M4 4l16 16"/>'),
    speaker: sv('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    expand: sv('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    minimize: sv('<path d="M4 8h16M8 4v4M16 4v4"/><rect x="4" y="11" width="16" height="9" rx="2"/>'),
    end: sv('<path d="M3.5 14.5c5-4.5 12-4.5 17 0l-2.5 2.5-3-1.5v-2.5a9 9 0 0 0-6 0v2.5l-3 1.5z"/>'),
    addUser: sv('<circle cx="9" cy="8" r="4"/><path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M18 8v6M15 11h6"/>'),
    book: sv('<path d="M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z"/><path d="M12 6.5v14"/>'),
    chev: sv('<path d="M9 6l6 6-6 6"/>', 14),
    chevDown: sv('<path d="M6 9l6 6 6-6"/>', 14),
    back: sv('<path d="M15 6l-6 6 6 6"/>', 16),
    users: sv('<circle cx="7.5" cy="8" r="3.5"/><path d="M2.5 20c.4-3.2 2.6-5 5-5s4.6 1.8 5 5M15 6h6M15 10h6M15 14h5"/>'),
    share: sv('<path d="M12 4v11M7.5 8.5L12 4l4.5 4.5M5 13v7h14v-7"/>')
  };
  const SHARE_IC = '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/></svg>';

  const mq = window.matchMedia ? matchMedia("(min-width: 960px)") : null;
  const wide = () => mq ? mq.matches : window.innerWidth >= 960;
  const TABS = [["chats", "Chats"], ["communities", "Communities"], ["friends", "Friends"], ["notes", "Notes"], ["account", "Account"]];
  const K_ON = "bibley_fellowship_v1";
  const S = { open: false, tab: "chats", view: null, mdetail: false, info: false, session: null, friendsOpenMenu: null, pendingOpen: true, search: null, searchQ: "", flash: {}, call: null, share: null, note: null, badges: { chats: 0, friends: 0 }, imported: false, acct: null };
  let root = null, side = null, list = null, main = null, bar = null, tabsEl = null;
  let tick = 0, speakT = 0, saveT = 0, genL = 0, genM = 0;

  function toast(msg) {
    try { const FX = window.BibleyFX; if (FX && FX.ui && FX.ui.toast) return FX.ui.toast(msg); } catch (e) {}
    try { if (typeof window.bibleyToast === "function") return window.bibleyToast(msg); } catch (e) {}
  }
  function ago(t) {
    if (!t) return ""; const s = (Date.now() - t) / 1000;
    if (s < 60) return "now"; if (s < 3600) return Math.floor(s / 60) + "m"; if (s < 86400) return Math.floor(s / 3600) + "h";
    if (s < 2 * 86400) return "Yesterday"; if (s < 7 * 86400) return new Date(t).toLocaleDateString(undefined, { weekday: "short" });
    return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  function stamp(t) {
    const d = new Date(t), now = new Date(), tm = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    if (d.toDateString() === now.toDateString()) return "Today " + tm;
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Yesterday " + tm;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " " + tm;
  }
  const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : String(m).padStart(2, "0")) + ":" + String(x).padStart(2, "0"); };
  const errText = e => (e && e.message) || "Something went wrong.";
  const flash = (k, msg, kind) => { S.flash[k] = msg ? { msg, kind: kind || "ok" } : null; };
  const flashRow = k => { const f = S.flash[k]; return f ? '<div class="bf-status bf-status-' + f.kind + '" role="status">' + esc(f.msg) + "</div>" : ""; };
  const btn = (act, label, cls, extra) => '<button type="button" class="bf-btn' + (cls ? " " + cls : "") + '" data-act="' + act + '"' + (extra || "") + ">" + label + "</button>";
  const ibtn = (act, ic, label, extra, cls) => '<button type="button" class="bf-ib' + (cls ? " " + cls : "") + '" data-act="' + act + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' + (extra || "") + ">" + ic + "</button>";
  const lbtn = (act, ic, label, extra, cls) => '<button type="button" class="bf-lb' + (cls ? " " + cls : "") + '" data-act="' + act + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' + (extra || "") + ">" + ic + "<span>" + esc(label) + "</span></button>";
  const av = (name, me) => '<span class="bfr-av bf-av' + (me ? " me" : "") + '" aria-hidden="true">' + esc(String(name || "?").trim().charAt(0).toUpperCase() || "?") + "</span>";
  const sw = (attrs, title, sub, cls) => '<label class="bf-check bf-sw-row' + (cls ? " " + cls : "") + '"><span class="bf-check-t"><span>' + esc(title) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + '</span><span class="dv-sw bs-sw bf-sw"><input type="checkbox"' + attrs + "><span></span></span></label>";
  const dot = u => u && u.online ? '<i class="bf-dot" aria-label="Online"></i>' : '<i class="bf-dot bf-dot-off" aria-hidden="true"></i>';
  const backBtn = () => '<button type="button" class="bf-back" data-act="back" aria-label="Back">' + I.back + "<span>Back</span></button>";
  const head = (title, sub, right) => '<div class="bf-dh">' + backBtn() + '<div class="bf-dh-t"><h2 class="bf-h">' + esc(title) + "</h2>" + (sub ? '<div class="bf-dh-s">' + sub + "</div>" : "") + "</div>" + (right ? '<div class="bf-dh-r">' + right + "</div>" : "") + "</div>";
  const meName = () => S.session && S.session.user ? S.session.user.username : "";
  const signedIn = () => !!(S.session && S.session.signedIn);

  function verseBlock(v) {
    if (!v) return "";
    return '<div class="bf-verse"><div class="bf-verse-ref">' + esc(v.ref) + (v.version ? ' <small>' + esc(String(v.version).toUpperCase()) + "</small>" : "") + "</div>" +
      (v.text ? '<div class="bf-verse-t">' + esc(v.text) + "</div>" : "") +
      (v.b != null ? '<button type="button" class="bf-link" data-act="goverse" data-b="' + (+v.b) + '" data-c="' + (+v.c || 1) + '">Open passage</button>' : "") + "</div>";
  }
  function msgEntry(m) {
    const s = m.sender || {};
    const mine = s.username === meName();
    return '<article class="bf-msg' + (mine ? " bf-me" : "") + '" data-n="' + (+m.n || 0) + '">' + av(s.name, mine) + '<div class="bf-msg-c"><div class="bf-msg-h"><span class="bf-msg-n"><b>' + esc(s.name) + '</b> <span class="bf-handle">@' + esc(s.username) + '</span></span><time>' + esc(stamp(m.at)) + "</time></div>" +
      (m.text ? '<p class="bf-msg-t">' + esc(m.text) + "</p>" : "") + verseBlock(m.verse) + "</div></article>";
  }
  function stream(msgs, empty) {
    return '<div class="bf-stream" tabindex="0" aria-label="Messages">' + (msgs.length ? msgs.map(msgEntry).join("") : '<div class="bf-empty-row">' + esc(empty || "No messages yet. Say hello.") + "</div>") + "</div>";
  }
  const composer = (act, ph) => '<form class="bf-composer" data-form="' + act + '"><input class="bf-input" type="text" name="text" maxlength="2000" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '" autocomplete="off"><button type="submit" class="bf-btn bf-btn-gold">Send</button></form>';
  function scrollStream() { const s = main && main.querySelector(".bf-stream"); if (s) s.scrollTop = s.scrollHeight; }

  function build() {
    if (root) return;
    root = document.createElement("section"); root.className = "bf-root"; root.setAttribute("aria-label", "Fellowship"); root.hidden = true;
    root.innerHTML = '<div class="bf-side"><div class="bf-top"><span class="bf-brand">' + I.rings + '<span>Fellowship</span></span><button type="button" class="bf-btn bf-btn-sm bf-close" data-act="close" aria-label="Close Fellowship and return to the Bible">' + I.back + '<span>Back to Bible</span></button></div>' +
      '<div class="bf-tabs" role="tablist" aria-label="Fellowship sections">' + TABS.map(([k, t]) => '<button type="button" role="tab" data-tab="' + k + '">' + t + '<i class="bf-tabn" hidden></i></button>').join("") + "</div>" +
      '<div class="bf-list" role="tabpanel"></div></div><div class="bf-main"></div>';
    side = root.querySelector(".bf-side"); list = root.querySelector(".bf-list"); main = root.querySelector(".bf-main"); tabsEl = root.querySelector(".bf-tabs");
    root.addEventListener("click", onClick);
    root.addEventListener("submit", onSubmit);
    root.addEventListener("input", onInput);
    root.addEventListener("change", onChange);
    root.addEventListener("keydown", e => {
      const t = e.target.closest('[role="tab"]'); if (!t || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
      const all = [...tabsEl.children], i = all.indexOf(t), n = all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
      e.preventDefault(); n.focus(); setTab(n.dataset.tab);
    });
    paintBadges();
  }
  function paintBadges() {
    if (!tabsEl) return;
    [["chats", S.badges.chats], ["friends", S.badges.friends]].forEach(([k, n]) => {
      const el = tabsEl.querySelector('[data-tab="' + k + '"] .bf-tabn'); if (!el) return;
      el.hidden = !n; el.textContent = n > 99 ? "99+" : String(n || ""); el.setAttribute("aria-label", n + (k === "chats" ? " unread messages" : " friend requests"));
    });
  }
  function place() {
    if (!root) return;
    const pane = document.querySelector('.pane[data-pane="a"]'), pager = pane && pane.querySelector(".pager");
    if (pane && root.parentNode !== pane) pane.insertBefore(root, pager || null);
    html.classList.toggle("bf-mdetail", S.open && !wide() && S.mdetail);
  }
  function syncDock() {
    document.querySelectorAll('.fx-dock [data-a="fellow"], .bf-hbtn').forEach(b => { b.classList.toggle("bf-on", S.open); b.setAttribute("aria-pressed", S.open ? "true" : "false"); });
  }
  async function loadSession() {
    try { S.session = await API.session(); }
    catch (e) { S.session = { signedIn: false, error: errText(e) }; }
    S.acct = API.accountId();
    if (signedIn()) {
      try { localStorage.setItem(K_ON, JSON.stringify({ on: 1 })); } catch (e) {}
      if (!S.imported) { S.imported = true; API.importFriends().then(r => { if (r && r.imported && S.open) renderListSoft(); }).catch(() => {}); }
      pollSoon(300);
    }
    return S.session;
  }
  async function open(tab) {
    build();
    await loadSession();
    S.open = true; root.hidden = false; html.classList.add("bf-open");
    if (tab) S.tab = tab; else if (!signedIn()) S.tab = "account";
    place(); syncDock(); setTab(S.tab, true);
    if (!S.view) showView(wide() ? defaultView() : null);
    else renderMain();
    nudge();
  }
  function close() {
    if (!root) return;
    S.open = false; S.mdetail = false; root.hidden = true; html.classList.remove("bf-open", "bf-mdetail"); syncDock(); nudge();
    PL.key = ""; pollSoon();
  }
  const toggle = () => S.open ? close() : open();
  function nudge() { setTimeout(() => { try { window.dispatchEvent(new Event("resize")); } catch (e) {} }, 0); }
  function defaultView() { return S.tab === "account" ? { type: "account" } : null; }

  function setTab(tab, keepView) {
    S.tab = tab; S.friendsOpenMenu = null;
    [...tabsEl.children].forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; });
    renderList();
    if (!keepView) {
      if (wide()) { const keep = S.view && (S.view.type === "call" || S.view.type === "share"); if (!keep) showView(defaultView()); }
      else { S.mdetail = false; S.view = null; place(); }
    }
  }
  function showView(v, opts) {
    S.view = v; S.info = !!(opts && opts.info);
    if (!v || v.type !== "note") S.note = null;
    if (!wide()) S.mdetail = !!v;
    place(); renderMain();
    if (!wide() && v) { const st = main.querySelector(".bf-dbody, .bf-thread"); if (st) st.scrollTop = 0; }
    markActive();
  }
  function markActive() {
    if (!list) return;
    list.querySelectorAll("[data-key]").forEach(r => r.classList.toggle("on", !!S.view && r.dataset.key === viewKey(S.view)));
  }
  const viewKey = v => v ? v.type + ":" + (v.id || "") : "";

  function gate() {
    const s = S.session || {};
    const msg = s.moving ? "Your Bibley account is still moving to the new server. Open Settings to finish, then come back." : s.expired ? "Your Bibley sign-in has ended. Sign in again to use Fellowship." : s.error ? s.error : "Choose a @username to start reading, praying and studying with friends.";
    return '<div class="bf-gate"><p class="bf-serif">' + esc(msg) + "</p>" + (s.moving || s.expired ? btn("opensettings", "Open Account Settings", "bf-btn-gold") : btn("tab-account", "Choose a Username", "bf-btn-gold")) + "</div>";
  }
  async function renderList() {
    const my = ++genL, tab = S.tab;
    if (tab !== "account" && !signedIn()) { list.innerHTML = gate(); return; }
    let out = "";
    try {
      if (tab === "chats") out = await listChats();
      else if (tab === "communities") out = await listCommunities();
      else if (tab === "friends") out = await listFriends();
      else if (tab === "notes") out = await listNotes();
      else out = wide() ? await listAccountSide() : await accountForm();
    } catch (e) { if (e && e.signedOut) return signedOutNow(); out = '<div class="bf-status bf-status-err">' + esc(errText(e)) + "</div>"; }
    if (my !== genL || tab !== S.tab) return;
    list.innerHTML = out; markActive();
  }

  async function listChats() {
    const chats = await API.getChats();
    S.badges.chats = chats.reduce((a, c) => a + (c.unread || 0), 0); paintBadges();
    return '<div class="bf-actrow">' + btn("newdm", "+ New Direct Chat") + btn("newgroup", "+ New Group Chat") + "</div>" + flashRow("chats") +
      (chats.length ? '<ul class="bf-rows">' + chats.map(c => '<li><button type="button" class="bf-row bf-chatrow" data-act="chat" data-id="' + esc(c.id) + '" data-key="chat:' + esc(c.id) + '">' + av(c.title) +
        '<span class="bf-row-l"><span class="bf-row-t">' + (c.kind === "direct" ? dot(c) : "") + esc(c.title) + '</span><span class="bf-row-s">' + (c.kind === "group" ? c.memberCount + " members" : "@" + esc(c.username)) + "</span>" +
        '<span class="bf-row-p">' + (c.last ? esc((c.last.from.username === meName() ? "You: " : "") + c.last.text) : "No messages yet") + "</span></span>" +
        '<span class="bf-row-r"><time>' + esc(c.last ? ago(c.last.at) : "") + "</time>" + (c.unread ? '<i class="bf-unread" aria-label="' + c.unread + ' unread"></i>' : "") + "</span></button></li>").join("") + "</ul>"
        : '<div class="bf-empty-row">No conversations yet. Add a friend in the Friends tab, then message them here.</div>');
  }
  async function listCommunities() {
    const ks = await API.getCommunities();
    const row = k => '<li><button type="button" class="bf-row" data-act="community" data-id="' + esc(k.id) + '" data-key="community:' + esc(k.id) + '"><span class="bf-row-l"><span class="bf-row-t">' + esc(k.name) + "</span>" +
      (k.about ? '<span class="bf-row-p">' + esc(k.about) + "</span>" : "") + '<span class="bf-row-s">' + k.members.toLocaleString() + (k.members === 1 ? " member" : " members") + " &middot; " + k.channelCount + (k.channelCount === 1 ? " channel" : " channels") + "</span></span>" +
      '<span class="bf-row-r">' + (k.last ? "<time>" + esc(ago(k.last.at)) + "</time>" : "") + "</span></button></li>";
    const mine = ks.filter(k => k.joined), other = ks.filter(k => !k.joined);
    return '<div class="bf-actrow bf-actrow-1">' + btn("newcom", "+ New Community") + "</div>" + flashRow("communities") +
      '<h3 class="bf-sec">Your Communities</h3>' + (mine.length ? '<ul class="bf-rows">' + mine.map(row).join("") + "</ul>" : '<div class="bf-empty-row">You have not joined a community yet.</div>') +
      '<h3 class="bf-sec">Discover</h3>' + (other.length ? '<ul class="bf-rows">' + other.map(row).join("") + "</ul>" : '<div class="bf-empty-row">' + (ks.length ? "You have joined every community." : "No communities yet. Start the first one for your church, class or reading plan.") + "</div>");
  }
  async function listFriends() {
    const d = await API.getFriends();
    const incoming = d.requests.filter(r => r.dir === "in"), outgoing = d.requests.filter(r => r.dir === "out");
    S.badges.friends = incoming.length; paintBadges();
    let h = '<form class="bf-searchrow" data-form="usersearch"><input class="bf-input" type="search" name="q" placeholder="Search by @username..." aria-label="Search by username" value="' + esc(S.searchQ) + '" autocomplete="off" autocapitalize="none" spellcheck="false"><button type="submit" class="bf-btn">Search</button></form>';
    if (S.search) {
      const act = u => u.relation === "none" ? btn("sendreq", "Send Friend Request", "bf-btn-sm bf-btn-gold", ' data-u="' + esc(u.username) + '"')
        : u.relation === "incoming" && u.requestId ? btn("acceptreq", "Accept Request", "bf-btn-sm bf-btn-goldline", ' data-id="' + esc(u.requestId) + '"')
        : u.relation === "blocked" ? btn("funblock", "Unblock", "bf-btn-sm", ' data-u="' + esc(u.username) + '"')
        : '<span class="bf-tag">' + ({ friend: "Friends", outgoing: "Request sent", incoming: "Wants to be friends" }[u.relation] || "") + "</span>";
      h += '<div class="bf-results" aria-live="polite">' + (S.search.length ? S.search.map(u => '<div class="bf-res"><span class="bf-row-l"><span class="bf-row-t">' + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + "</span></span>" + act(u) + "</div>").join("")
        : '<div class="bf-empty-row">No one matches that username.</div>') + "</div>";
    }
    h += flashRow("friends");
    const pn = incoming.length + outgoing.length;
    h += '<button type="button" class="bf-sec bf-sec-btn" data-act="togglepending" aria-expanded="' + S.pendingOpen + '"><span>Pending (' + pn + ")</span>" + (S.pendingOpen ? I.chevDown : I.chev) + "</button>";
    if (S.pendingOpen) {
      h += pn ? '<ul class="bf-rows">' + incoming.map(r => '<li class="bf-req"><span class="bf-row-l"><span class="bf-row-t">' + esc(r.user.name) + '</span><span class="bf-row-s">@' + esc(r.user.username) + " &middot; wants to be friends</span></span>" +
        '<span class="bf-req-a">' + btn("acceptreq", "Accept", "bf-btn-sm bf-btn-goldline", ' data-id="' + esc(r.id) + '"') + btn("declinereq", "Decline", "bf-btn-sm", ' data-id="' + esc(r.id) + '"') + "</span></li>").join("") +
        outgoing.map(r => '<li class="bf-req"><span class="bf-row-l"><span class="bf-row-t">' + esc(r.user.name) + '</span><span class="bf-row-s">@' + esc(r.user.username) + " &middot; request sent</span></span>" +
        '<span class="bf-req-a">' + btn("cancelreq", "Cancel", "bf-btn-sm", ' data-id="' + esc(r.id) + '"') + "</span></li>").join("") + "</ul>" : '<div class="bf-empty-row">No pending requests.</div>';
    }
    h += '<h3 class="bf-sec">All Friends (' + d.friends.length + ")</h3>";
    h += d.friends.length ? '<ul class="bf-rows">' + d.friends.map(u => {
      const menuOpen = S.friendsOpenMenu === u.username;
      return '<li class="bf-friend"><div class="bf-friend-r">' + av(u.name) + '<span class="bf-row-l"><span class="bf-row-t">' + dot(u) + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + "</span>" + (u.status ? '<span class="bf-row-p">' + esc(u.status) + "</span>" : "") + "</span>" +
        '<span class="bf-friend-a">' + ibtn("fmsg", I.msg, "Message " + u.name, ' data-u="' + esc(u.username) + '"') + ibtn("fcall", I.call, "Call " + u.name, ' data-u="' + esc(u.username) + '"') + ibtn("fnote", I.note, "Shared note with " + u.name, ' data-u="' + esc(u.username) + '"') +
        ibtn("fmenu", I.more, "More for " + u.name, ' data-u="' + esc(u.username) + '" aria-expanded="' + menuOpen + '"', menuOpen ? "on" : "") + "</span></div>" +
        (menuOpen ? '<div class="bf-inline">' + btn("fremove", "Remove Friend", "bf-btn-sm", ' data-u="' + esc(u.username) + '"') + btn("fblock", "Block User", "bf-btn-sm bf-btn-crimsonline", ' data-u="' + esc(u.username) + '"') + btn("fmenu", "Cancel", "bf-btn-sm bf-btn-quiet", ' data-u="' + esc(u.username) + '"') + "</div>" : "") + "</li>";
    }).join("") + "</ul>" : '<div class="bf-empty-row">No friends yet. Search by @username above to send your first friend request.</div>';
    if (d.blocked && d.blocked.length) h += '<h3 class="bf-sec">Blocked (' + d.blocked.length + ')</h3><ul class="bf-rows">' + d.blocked.map(u => '<li class="bf-req"><span class="bf-row-l"><span class="bf-row-t">' + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + '</span></span><span class="bf-req-a">' + btn("funblock", "Unblock", "bf-btn-sm", ' data-u="' + esc(u.username) + '"') + "</span></li>").join("") + "</ul>";
    return h;
  }
  async function listNotes() {
    const ns = await API.getNotes();
    return '<div class="bf-actrow bf-actrow-1">' + btn("newnote", "+ New Shared Note") + "</div>" + flashRow("notes") +
      (ns.length ? '<ul class="bf-rows">' + ns.map(n => '<li><button type="button" class="bf-row" data-act="note" data-id="' + esc(n.id) + '" data-key="note:' + esc(n.id) + '"><span class="bf-row-l"><span class="bf-row-t bf-serif">' + esc(n.title) + "</span>" +
        '<span class="bf-row-s">' + (n.kind === "direct" ? "1-on-1 with " + esc((n.collaborators.find(c => c.username !== meName()) || {}).name || "") : "Group &middot; " + n.collaborators.length + " collaborators") + "</span>" +
        '<span class="bf-row-p">' + esc(n.preview || "Empty note") + '</span></span><span class="bf-row-r"><time>' + esc(ago(n.updated)) + "</time></span></button></li>").join("") + "</ul>"
        : '<div class="bf-empty-row">No shared notes yet. Start one with a friend to study together.</div>');
  }
  async function listAccountSide() {
    if (!signedIn()) return '<div class="bf-acc-side"><p class="bf-serif">Welcome to Fellowship.</p><p class="bf-muted">Choose your @username in the panel to the right.</p></div>';
    const p = S.session.profile || await API.getProfile();
    return '<div class="bf-acc-side"><div class="bf-row-t bf-serif bf-big">' + esc(p.name) + '</div><div class="bf-row-s">@' + esc(p.username) + "</div>" + (p.status ? '<div class="bf-row-p">' + esc(p.status) + "</div>" : "") + "</div>" +
      '<ul class="bf-rows"><li><button type="button" class="bf-row" data-act="jump" data-to="bf-acc-id"><span class="bf-row-l"><span class="bf-row-t">Identity</span></span>' + I.chev + "</button></li>" +
      '<li><button type="button" class="bf-row" data-act="jump" data-to="bf-acc-priv"><span class="bf-row-l"><span class="bf-row-t">Presence &amp; Privacy</span></span>' + I.chev + "</button></li></ul>";
  }

  async function accountForm() {
    if (!signedIn()) {
      const s = S.session || {};
      if (s.moving || s.expired) return '<div class="bf-form bf-titlepage"><div class="bf-tp-kicker">Bibley</div><h2 class="bf-tp-title">Fellowship</h2><div class="bf-tp-rule"></div>' + gate() + "</div>";
      return '<div class="bf-form bf-titlepage"><div class="bf-tp-kicker">Bibley</div><h2 class="bf-tp-title">Fellowship</h2><div class="bf-tp-rule"></div><p class="bf-tp-line">Read together. Pray together. Study together.</p>' +
        '<form data-form="claim" class="bf-fields">' + field("Display Name", "name", "text", "", "name", "bf-input-serif", "Your name") + field("@username", "username", "text", "", "username", "", "3 to 24 letters, numbers, _ or -") +
        '<button type="submit" class="bf-btn bf-btn-gold bf-btn-block">Start Fellowship</button>' + flashRow("auth") +
        '<p class="bf-muted bf-small">This becomes your Bibley account on this device, with no password needed. Add one later in Settings to use it on another device.</p>' +
        btn("opensettings", "I already have a Bibley account", "bf-btn-quiet bf-btn-block") + "</form></div>";
    }
    const p = await API.getProfile();
    S.session.profile = p;
    return '<form class="bf-form" data-form="profile"><section id="bf-acc-id" class="bf-fsec"><h3 class="bf-fh">Identity</h3>' +
      field("Display Name", "name", "text", p.name, "name", "bf-input-serif") +
      '<div class="bf-field"><span class="bf-label">@username</span><div class="bf-serif">@' + esc(p.username) + '</div><small class="bf-muted bf-small">Friends find you by this name.</small></div>' +
      field("Current Study Status", "status", "text", p.status, "off", "", "Reading through Isaiah") + "</section>" +
      '<section id="bf-acc-priv" class="bf-fsec"><h3 class="bf-fh">Presence &amp; Privacy</h3>' +
      check("showOnline", "Show Online Status", "Displays a small dot next to your name in friends lists.", p.showOnline) +
      check("allowCommunityDM", "Allow Direct Messages from Community Members", "Members of communities you joined can start a chat with you.", p.allowCommunityDM) +
      check("callsFriendsOnly", "Allow Voice Calls from Friends Only", "People who are not your friends cannot ring you.", p.callsFriendsOnly) + "</section>" +
      '<section class="bf-fsec bf-session"><div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Save Changes</button>' + btn("opensettings", "Account Settings") + "</div>" + flashRow("profile") +
      (p.hasPassword ? "" : '<p class="bf-muted bf-small">Your account has no password yet. Set one in Account Settings to sign in on another device.</p>') + "</section></form>";
  }
  function field(label, name, type, val, ac, cls, ph) {
    const id = "bf-f-" + name + "-" + Math.random().toString(36).slice(2, 6);
    return '<label class="bf-field" for="' + id + '"><span class="bf-label">' + esc(label) + '</span><input id="' + id + '" class="bf-input' + (cls ? " " + cls : "") + '" type="' + type + '" name="' + name + '" value="' + esc(val) + '" autocomplete="' + ac + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + (type !== "password" ? ' maxlength="120"' : "") + "></label>";
  }
  function check(name, label, hint, on) { return sw(' name="' + name + '"' + (on ? " checked" : ""), label, hint); }

  async function renderMain() {
    const v = S.view, my = ++genM;
    let out = "";
    PL.key = ""; PL.m = 0;
    try {
      if (!v) out = emptyMain();
      else if (v.type === "chat") out = await viewChat(v);
      else if (v.type === "newdm") out = await viewNewDM();
      else if (v.type === "newgroup") out = await viewNewGroup();
      else if (v.type === "community") out = await viewCommunity(v);
      else if (v.type === "newcom") out = viewNewCommunity();
      else if (v.type === "note") out = await viewNote(v);
      else if (v.type === "newnote") out = await viewNewNote(v);
      else if (v.type === "call") out = viewCall();
      else if (v.type === "share") out = await viewShare(v);
      else if (v.type === "account") out = '<div class="bf-dbody bf-acc-main">' + await accountForm() + "</div>";
    } catch (e) { if (e && e.signedOut) { signedOutNow(); return; } out = head("Fellowship", "") + '<div class="bf-dbody"><div class="bf-status bf-status-err">' + esc(errText(e)) + "</div></div>"; }
    if (my !== genM) return;
    main.innerHTML = out;
    main.dataset.view = v ? v.type : "";
    if (v && (v.type === "chat" || v.type === "community")) scrollStream();
    if (v && v.type === "call") meterPaint();
    pollSoon();
  }
  function renderListSoft() { const y = list.scrollTop; renderList().then(() => { list.scrollTop = y; }); }
  function emptyMain() {
    return '<div class="bf-blank"><div class="bf-tp-kicker">Bibley</div><h2 class="bf-tp-title">Fellowship</h2><div class="bf-tp-rule"></div><p class="bf-tp-line">' +
      esc({ chats: "Choose a conversation, or start a new one.", communities: "Choose a community to read its channels.", friends: "Message, call or share a note with a friend.", notes: "Choose a shared note to open it.", account: "" }[S.tab] || "") + "</p></div>";
  }
  function setStream(key, msgs) { PL.key = key; PL.m = msgs.reduce((a, m) => Math.max(a, +m.n || 0), 0); }

  async function viewChat(v) {
    const c = await API.getChat(v.id);
    const sub = c.kind === "group" ? c.memberCount + " Members" + (c.topic ? " &middot; " + esc(c.topic) : "") : "@" + esc(c.username);
    const right = lbtn("callchat", I.call, "Voice Call", ' data-id="' + esc(c.id) + '"') + lbtn("chatnote", I.note, "Shared Note", ' data-id="' + esc(c.id) + '"') +
      (c.kind === "group" ? lbtn("groupinfo", I.info, "Group Info", ' aria-pressed="' + S.info + '"', S.info ? "on" : "") : "");
    let info = "";
    if (c.kind === "group" && S.info) {
      const fr = await API.getFriends(), can = fr.friends.filter(f => !c.members.some(m => m.username === f.username));
      info = '<aside class="bf-sub" aria-label="Group Info"><div class="bf-sub-h"><h3 class="bf-fh">Group Info</h3>' + btn("groupinfo", "Close", "bf-btn-sm bf-btn-quiet") + "</div>" +
        (c.topic ? '<div class="bf-sub-sec"><span class="bf-label">Topic</span><div class="bf-serif">' + esc(c.topic) + "</div></div>" : "") +
        '<div class="bf-sub-sec"><span class="bf-label">Members (' + c.members.length + ')</span><ul class="bf-mini">' + c.members.map(m => '<li><span><b>' + esc(m.name) + '</b><small>@' + esc(m.username) + '</small></span><em>' + esc(m.role) + "</em></li>").join("") + "</ul></div>" +
        '<div class="bf-sub-sec"><span class="bf-label">Add Friend</span>' + (can.length ? '<ul class="bf-mini">' + can.map(f => '<li><span><b>' + esc(f.name) + '</b><small>@' + esc(f.username) + "</small></span>" + btn("groupadd", "Add", "bf-btn-sm", ' data-id="' + esc(c.id) + '" data-u="' + esc(f.username) + '"') + "</li>").join("") + "</ul>" : '<div class="bf-muted bf-small">Every friend is already here.</div>') + "</div>" +
        flashRow("group") + '<div class="bf-sub-sec">' + btn("leavegroup", "Leave Group", "bf-btn-crimsonline bf-btn-block", ' data-id="' + esc(c.id) + '"') + "</div></aside>";
    }
    setStream("chat:" + c.id, c.messages);
    const last = PL.m; if (last) API.markChatRead(c.id, last).then(() => { if (S.tab === "chats" && S.open) renderListSoft(); }).catch(() => {});
    const thread = '<div class="bf-thread">' + flashRow("chat") + stream(c.messages) + composer("chatsend", "Write a message") + "</div>";
    return head(c.title, sub, right) + '<div class="bf-split' + (info ? " bf-split-info" : "") + '">' + thread + info + "</div>";
  }
  async function viewNewDM() {
    const d = await API.getFriends();
    return head("New Direct Chat", "Choose a friend") + '<div class="bf-dbody">' + (d.friends.length ? '<ul class="bf-rows bf-rows-boxed">' + d.friends.map(u => '<li><button type="button" class="bf-row" data-act="fmsg" data-u="' + esc(u.username) + '"><span class="bf-row-l"><span class="bf-row-t">' + dot(u) + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + "</span></span>" + I.chev + "</button></li>").join("") + "</ul>"
      : '<div class="bf-empty-row">No friends yet. Search by @username in the Friends tab first.</div>') + "</div>";
  }
  async function viewNewGroup() {
    const d = await API.getFriends();
    return head("New Group Chat", "Name it and choose friends") + '<form class="bf-dbody bf-form" data-form="creategroup">' +
      field("Group Name", "name", "text", "", "off", "bf-input-serif", "Wednesday Men's Study") + field("Group Topic / Book (optional)", "topic", "text", "", "off", "", "Romans") +
      '<div class="bf-field"><span class="bf-label">Friends</span><div class="bf-checklist">' + (d.friends.length ? d.friends.map(u => sw(' name="m" value="' + esc(u.username) + '"', u.name, "@" + u.username, "bf-check-row")).join("") : '<div class="bf-empty-row">No friends yet. Add friends first.</div>') + "</div></div>" +
      flashRow("newgroup") + '<div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Create Group</button>' + btn("back", "Cancel") + "</div></form>";
  }
  function viewNewCommunity() {
    return head("New Community", "Anyone on Bibley can find and join it") + '<form class="bf-dbody bf-form" data-form="createcom">' +
      field("Community Name", "name", "text", "", "off", "bf-input-serif", "Through the Bible in a Year") +
      '<label class="bf-field"><span class="bf-label">About (optional)</span><input class="bf-input" type="text" name="about" maxlength="500" autocomplete="off" placeholder="What you read and when"></label>' +
      flashRow("newcom") + '<div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Create Community</button>' + btn("back", "Cancel") + "</div></form>";
  }

  async function viewCommunity(v) {
    const k = await API.getCommunity(v.id);
    const chId = v.channel || (wide() ? k.channels[0] && k.channels[0].id : null);
    const right = (k.joined ? btn("leavecom", "Leave", "", ' data-id="' + esc(k.id) + '"') : btn("joincom", "Join", "bf-btn-gold", ' data-id="' + esc(k.id) + '"'));
    const owner = k.isOwner ? '<form class="bf-callrow" data-form="addchan" data-id="' + esc(k.id) + '"><span class="bf-label">Add Channel</span><div class="bf-callrow-list"><input class="bf-input" name="name" maxlength="40" placeholder="prayer-requests" aria-label="Channel name" autocomplete="off"><input class="bf-input" name="topic" maxlength="120" placeholder="Topic (optional)" aria-label="Channel topic" autocomplete="off"><button type="submit" class="bf-btn bf-btn-sm bf-btn-gold">Add</button></div></form>' +
      '<div class="bf-btnrow">' + btn("delcom", "Delete Community", "bf-btn-sm bf-btn-crimsonline", ' data-id="' + esc(k.id) + '"') + "</div>" : "";
    const chans = '<nav class="bf-chans" aria-label="Channels"><span class="bf-label">Channels</span><ul>' + k.channels.map(ch => '<li><button type="button" class="bf-chan' + (ch.id === chId ? " on" : "") + '" data-act="channel" data-id="' + esc(k.id) + '" data-ch="' + esc(ch.id) + '"' + (ch.id === chId ? ' aria-current="true"' : "") + '><span># ' + esc(ch.name) + "</span><small>" + esc(ch.topic) + "</small></button></li>").join("") + "</ul>" + owner + "</nav>";
    let pane = "";
    if (chId) {
      const ch = await API.getChannel(k.id, chId);
      setStream("channel:" + ch.id, ch.messages);
      pane = '<div class="bf-thread"><div class="bf-chanh"><b># ' + esc(ch.name) + "</b><span>" + esc(ch.topic) + "</span></div>" + flashRow("channel") + stream(ch.messages, "No posts in this channel yet. Start the conversation.") +
        (k.joined ? composer("chansend", "Post in #" + ch.name) : '<div class="bf-composer bf-joinrow"><span class="bf-muted">Join this community to post.</span>' + btn("joincom", "Join", "bf-btn-gold", ' data-id="' + esc(k.id) + '"') + "</div>") + "</div>";
    }
    const narrowCh = !wide() && v.channel;
    const sub = narrowCh ? esc(k.name) : k.members.toLocaleString() + (k.members === 1 ? " member" : " members") + (k.joined ? " &middot; Joined" : "");
    const body = narrowCh ? pane : wide() ? '<div class="bf-split bf-split-ch">' + chans + pane + "</div>" : '<div class="bf-dbody">' + (k.about ? '<p class="bf-about">' + esc(k.about) + "</p>" : "") + flashRow("community") + chans + "</div>";
    return head(narrowCh ? "# " + (k.channels.find(c => c.id === chId) || {}).name : k.name, sub, right) + (wide() ? (k.about ? '<p class="bf-about bf-about-w">' + esc(k.about) + "</p>" : "") + flashRow("community") : "") + body;
  }

  async function viewNote(v) {
    const n = await API.getNote(v.id);
    const meId = meName();
    S.note = { id: n.id, version: n.version, dirty: 0, edits: 0 };
    const other = n.collaborators.find(c => c.username !== meId);
    const sub = n.kind === "direct" ? "1-on-1 with " + esc(other ? other.name : "") : "Group &middot; " + n.collaborators.length + " collaborators";
    const right = (n.chatId ? lbtn("chat", I.msg, "Open Chat", ' data-id="' + esc(n.chatId) + '"') : "") + lbtn("noteinfo", I.users, "Collaborators", ' aria-pressed="' + S.info + '"', S.info ? "on" : "");
    let info = "";
    if (S.info) {
      const fr = await API.getFriends(), can = fr.friends.filter(f => !n.collaborators.some(m => m.username === f.username));
      info = '<aside class="bf-sub" aria-label="Collaborators"><div class="bf-sub-h"><h3 class="bf-fh">Collaborators</h3>' + btn("noteinfo", "Close", "bf-btn-sm bf-btn-quiet") + "</div>" +
        '<div class="bf-sub-sec"><ul class="bf-mini">' + n.collaborators.map(m => '<li><span><b>' + esc(m.name) + '</b><small>@' + esc(m.username) + "</small></span>" + (m.username === meId ? "<em>You</em>" : n.isOwner ? btn("noteremove", "Remove", "bf-btn-sm bf-btn-quiet", ' data-id="' + esc(n.id) + '" data-u="' + esc(m.username) + '"') : "") + "</li>").join("") + "</ul></div>" +
        '<div class="bf-sub-sec"><span class="bf-label">Add Collaborator</span>' + (can.length ? '<ul class="bf-mini">' + can.map(f => '<li><span><b>' + esc(f.name) + '</b><small>@' + esc(f.username) + "</small></span>" + btn("noteadd", "Add", "bf-btn-sm", ' data-id="' + esc(n.id) + '" data-u="' + esc(f.username) + '"') + "</li>").join("") + "</ul>" : '<div class="bf-muted bf-small">Every friend is already a collaborator.</div>') + "</div>" +
        '<div class="bf-sub-sec">' + (n.isOwner ? btn("notedelete", "Delete Note", "bf-btn-crimsonline bf-btn-block", ' data-id="' + esc(n.id) + '"') : btn("notedelete", "Leave Note", "bf-btn-crimsonline bf-btn-block", ' data-id="' + esc(n.id) + '"')) + "</div></aside>";
    }
    const editor = '<div class="bf-editor" data-id="' + esc(n.id) + '"><input class="bf-note-title" name="title" value="' + esc(n.title) + '" aria-label="Note title" maxlength="140">' +
      '<div class="bf-note-meta"><span class="bf-note-by">Last edited by ' + esc(n.updatedByUser.name) + " &middot; " + esc(stamp(n.updated)) + '</span><span class="bf-save" aria-live="polite">Saved</span></div>' +
      '<textarea class="bf-note-body" name="body" aria-label="Note text" maxlength="50000" placeholder="Write together. Everyone listed as a collaborator can edit.">' + esc(n.body) + "</textarea></div>";
    return head("Shared Note", sub, right) + '<div class="bf-split' + (info ? " bf-split-info" : "") + '">' + editor + info + "</div>";
  }
  async function viewNewNote(v) {
    const d = await API.getFriends(), pre = v.with || [];
    return head("New Shared Note", "One friend makes a 1-on-1 note; more makes a group note") + '<form class="bf-dbody bf-form" data-form="createnote">' +
      field("Note Title", "title", "text", v.title || "", "off", "bf-input-serif", "Romans 8 study notes") +
      '<div class="bf-field"><span class="bf-label">Share With</span><div class="bf-checklist">' + (d.friends.length ? d.friends.map(u => sw(' name="m" value="' + esc(u.username) + '"' + (pre.includes(u.username) ? " checked" : ""), u.name, "@" + u.username, "bf-check-row")).join("") : '<div class="bf-empty-row">No friends yet. Add friends first.</div>') + "</div></div>" +
      flashRow("newnote") + '<div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Create Note</button>' + btn("back", "Cancel") + "</div></form>";
  }
  function noteFill(n) {
    const ed = main && main.querySelector('.bf-editor[data-id="' + n.id + '"]'); if (!ed) return;
    const t = ed.querySelector(".bf-note-title"), b = ed.querySelector(".bf-note-body"), by = ed.querySelector(".bf-note-by"), st = ed.querySelector(".bf-save");
    const ss = b.selectionStart, se = b.selectionEnd;
    t.value = n.title; b.value = n.body;
    try { if (document.activeElement === b) b.setSelectionRange(Math.min(ss, b.value.length), Math.min(se, b.value.length)); } catch (e) {}
    if (by) by.textContent = "Last edited by " + n.updatedByUser.name + " \u00b7 " + stamp(n.updated);
    if (st) st.textContent = "Saved";
    S.note = { id: n.id, version: n.version, dirty: 0, edits: 0 };
  }
  async function reloadNote() {
    if (!S.note) return;
    try { const n = await API.getNote(S.note.id); if (S.note && S.note.id === n.id && !S.note.dirty) noteFill(n); } catch (e) {}
  }

  const MIC = { state: "off", raw: null, vc: null, why: "", ac: null, an: null, buf: null, p: null };
  const RTC = { peers: new Map(), early: new Map(), chain: Promise.resolve(), seen: new Set(), sink: "", outputs: null, ac: null, levels: {} };
  window.addEventListener("bibley:voiceclean", e => { if (S.call && e.detail && S.call.clean !== !!e.detail.on) setClean(!!e.detail.on, true); });
  function audioCtx() { if (!RTC.ac || RTC.ac.state === "closed") { const AC = window.AudioContext || window.webkitAudioContext; RTC.ac = new AC(); } if (RTC.ac.state === "suspended") RTC.ac.resume().catch(() => {}); return RTC.ac; }
  function sendTrack() {
    if (!MIC.raw) return null;
    const vc = MIC.vc, use = S.call && S.call.clean && vc && vc.cleaned && !vc.failed;
    return use ? vc.stream.getAudioTracks()[0] : MIC.raw.getAudioTracks()[0];
  }
  function micStart() {
    if (MIC.p) return MIC.p;
    MIC.state = "asking"; renderCallSoft();
    MIC.p = (async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("this browser cannot use the microphone");
        const raw = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
        if (!S.call) { raw.getTracks().forEach(t => t.stop()); MIC.state = "off"; MIC.p = null; return; }
        MIC.raw = raw;
        const VC = window.BibleyVoiceClean;
        MIC.vc = VC ? await VC.wrap(raw, { force: true }) : null;
        if (!S.call) { micStop(); return; }
        if (MIC.vc && MIC.vc.cleaned) MIC.vc.setBypass(false); else MIC.why = MIC.vc && MIC.vc.error || "voiceclean is not loaded";
        try { const ac = audioCtx(), src = ac.createMediaStreamSource(raw); MIC.an = ac.createAnalyser(); MIC.an.fftSize = 512; src.connect(MIC.an); MIC.buf = new Float32Array(MIC.an.fftSize); } catch (e) { MIC.an = null; }
        applyMute();
        MIC.state = "on";
      } catch (e) { MIC.state = "denied"; MIC.why = (e && (e.name === "NotAllowedError" ? "permission was not given" : e.message)) || "unknown error"; }
      renderCallSoft();
    })();
    return MIC.p;
  }
  function micStop() {
    try { if (MIC.vc) MIC.vc.stop(); } catch (e) {}
    try { if (MIC.raw) MIC.raw.getTracks().forEach(t => t.stop()); } catch (e) {}
    MIC.state = "off"; MIC.raw = null; MIC.vc = null; MIC.why = ""; MIC.an = null; MIC.p = null;
  }
  function applyMute() {
    const on = !(S.call && S.call.muted);
    if (MIC.raw) MIC.raw.getAudioTracks().forEach(t => { t.enabled = on; });
    try { if (MIC.vc && MIC.vc.sync) MIC.vc.sync(); } catch (e) {}
  }
  function setClean(on, quiet) {
    if (!S.call) return;
    S.call.clean = !!on;
    if (!quiet && window.BibleyVoiceClean) window.BibleyVoiceClean.setEnabled(!!on);
    const tr = sendTrack();
    RTC.peers.forEach(p => { if (p.sender && tr && p.sender.track !== tr) p.sender.replaceTrack(tr).catch(() => {}); });
    renderCallSoft();
  }
  function rms(an, buf) { if (!an) return 0; an.getFloatTimeDomainData(buf); let x = 0; for (let i = 0; i < buf.length; i++) x += buf[i] * buf[i]; return Math.sqrt(x / buf.length); }
  function myLevels() {
    let a = 0, b = 0;
    if (MIC.vc && MIC.vc.cleaned) { a = MIC.vc.level("in"); b = S.call && S.call.clean ? MIC.vc.level("out") : a; }
    else { a = b = rms(MIC.an, MIC.buf); }
    if (S.call && S.call.muted) b = 0;
    return [a, b];
  }
  function meterPaint() {
    if (!S.call) return;
    const [a, b] = myLevels(), pct = v => Math.min(100, Math.round(Math.sqrt(v) * 160)) + "%";
    document.querySelectorAll('.bf-meter b[data-meter="in"]').forEach(e => { e.style.width = pct(a); });
    document.querySelectorAll('.bf-meter b[data-meter="out"]').forEach(e => { e.style.width = pct(b); });
  }

  function peer(u, initiator) {
    let p = RTC.peers.get(u);
    if (p && (p.pc.connectionState === "failed" || p.pc.connectionState === "closed")) { closePeer(u); p = null; }
    if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: API.iceServers });
    p = { u, pc, sender: null, audio: null, an: null, buf: null, dc: null, q: [], out: [], ready: false, level: 0 };
    RTC.peers.set(u, p);
    const tr = sendTrack();
    if (tr) p.sender = pc.addTrack(tr, new MediaStream([tr]));
    else p.sender = pc.addTransceiver("audio", { direction: "sendrecv" }).sender;
    pc.onicecandidate = e => { if (e.candidate) { p.out.push(e.candidate.toJSON ? e.candidate.toJSON() : e.candidate); flushIce(p); } };
    pc.ontrack = e => attachRemote(p, e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track]));
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === "failed" && S.call) { flash("call", "Could not connect audio with @" + u + ". A strict network or firewall may be blocking the call.", "err"); renderCallSoft(); }
      paintTiles();
    };
    pc.ondatachannel = e => wireDc(p, e.channel);
    if (initiator) wireDc(p, pc.createDataChannel("bibley"));
    const early = RTC.early.get(u); if (early) { p.q.push(...early); RTC.early.delete(u); }
    return p;
  }
  function wireDc(p, dc) {
    p.dc = dc;
    dc.onmessage = e => { let m = null; try { m = JSON.parse(e.data); } catch (x) {} if (m && m.kind === "sync") applySync(m, p.u); if (m && m.kind === "mute" && S.call) { const x = S.call.people.find(q => q.username === p.u); if (x) { x.muted = !!m.muted; paintTiles(); } } };
  }
  function flushIce(p) {
    if (!p.ready || !p.out.length || !S.call) return;
    clearTimeout(p.iceT);
    p.iceT = setTimeout(() => { const c = p.out.splice(0, 40); if (c.length && S.call) API.signal(S.call.id, p.u, "ice", c).catch(() => {}); if (p.out.length) flushIce(p); }, 200);
  }
  function attachRemote(p, stream) {
    if (p.audio && p.audio.srcObject === stream) return;
    const a = p.audio || document.createElement("audio");
    a.autoplay = true; a.playsInline = true; a.className = "bf-raudio"; a.dataset.u = p.u; a.srcObject = stream;
    if (!a.isConnected) document.body.appendChild(a);
    if (RTC.sink && a.setSinkId) a.setSinkId(RTC.sink).catch(() => {});
    const pl = a.play(); if (pl && pl.catch) pl.catch(() => {});
    p.audio = a;
    try { const ac = audioCtx(), src = ac.createMediaStreamSource(stream), an = ac.createAnalyser(); an.fftSize = 512; src.connect(an); p.an = an; p.buf = new Float32Array(an.fftSize); } catch (e) { p.an = null; }
  }
  function closePeer(u) {
    const p = RTC.peers.get(u); if (!p) return;
    RTC.peers.delete(u);
    clearTimeout(p.iceT);
    try { p.pc.close(); } catch (e) {}
    if (p.audio) { try { p.audio.srcObject = null; p.audio.remove(); } catch (e) {} }
  }
  function rtcStop() {
    [...RTC.peers.keys()].forEach(closePeer); RTC.early.clear(); RTC.seen.clear(); RTC.levels = {};
    if (RTC.ac) { try { RTC.ac.close(); } catch (e) {} RTC.ac = null; }
  }
  async function offerTo(u) {
    if (!S.call) return;
    await micStart();
    const p = peer(u, true);
    const o = await p.pc.createOffer();
    await p.pc.setLocalDescription(o);
    await API.signal(S.call.id, u, "offer", { type: o.type, sdp: o.sdp });
    p.ready = true; flushIce(p);
  }
  function onSignal(sg) { RTC.chain = RTC.chain.then(() => handleSignal(sg)).catch(e => { try { console.warn("[Fellowship] call signal", e); } catch (x) {} }); }
  async function handleSignal(sg) {
    if (!S.call || sg.call !== S.call.id || S.call.phase !== "active") return;
    const u = sg.from;
    if (sg.kind === "offer") {
      await micStart();
      let p = RTC.peers.get(u);
      if (p && p.pc.signalingState === "have-local-offer") { if (meName() < u) await p.pc.setLocalDescription({ type: "rollback" }); else return; }
      p = peer(u, false);
      await p.pc.setRemoteDescription(sg.payload);
      await addQueued(p);
      const ans = await p.pc.createAnswer();
      await p.pc.setLocalDescription(ans);
      await API.signal(S.call.id, u, "answer", { type: ans.type, sdp: ans.sdp });
      p.ready = true; flushIce(p);
    } else if (sg.kind === "answer") {
      const p = RTC.peers.get(u);
      if (p && p.pc.signalingState === "have-local-offer") { await p.pc.setRemoteDescription(sg.payload); await addQueued(p); }
    } else if (sg.kind === "ice") {
      const list = Array.isArray(sg.payload) ? sg.payload : [], p = RTC.peers.get(u);
      if (!p) { RTC.early.set(u, (RTC.early.get(u) || []).concat(list)); return; }
      if (!p.pc.remoteDescription) { p.q.push(...list); return; }
      for (const c of list) { try { await p.pc.addIceCandidate(c); } catch (e) {} }
    } else if (sg.kind === "sync") applySync(sg.payload, u);
    else if (sg.kind === "bye") closePeer(u);
  }
  async function addQueued(p) { const q = p.q.splice(0); for (const c of q) { try { await p.pc.addIceCandidate(c); } catch (e) {} } }
  function applySync(m, from) {
    if (!m || !m.verse || !S.call) return;
    if (m.id) { if (RTC.seen.has(m.id)) return; RTC.seen.add(m.id); }
    const v = m.verse;
    S.call.synced = { ref: v.ref, b: v.b, c: v.c, v: v.v, from };
    flash("call", "@" + from + " shared " + v.ref + " with the call.");
    renderCallSoft();
  }
  function reconcileCall(c) {
    if (!S.call || S.call.phase !== "active") return;
    const me = meName(), here = new Set(c.people.map(p => p.username));
    [...RTC.peers.keys()].forEach(u => { if (!here.has(u)) closePeer(u); });
  }

  function viewCall() {
    const c = S.call;
    if (!c || c.phase !== "active") return head("Call Room", "") + '<div class="bf-dbody"><div class="bf-empty-row">There is no call right now.</div></div>';
    const me = meName();
    const st = p => { if (p.username === me) return ""; const x = RTC.peers.get(p.username), s = x ? x.pc.connectionState : "new"; return s === "connected" ? "" : s === "failed" ? " &middot; No audio" : " &middot; Connecting"; };
    const tiles = c.people.map(p => '<div class="bf-tile' + (c.speaking === p.username ? " speaking" : "") + '" data-u="' + esc(p.username) + '">' + av(p.name, p.username === me) + '<div class="bf-tile-n">' + esc(p.name) + '</div><div class="bf-handle">@' + esc(p.username) + (p.username === me ? " &middot; You" : "") + '<span class="bf-tile-st">' + st(p) + '</span></div><div class="bf-tile-f"><span class="bf-role">' + esc(p.role) + '</span><span class="bf-tile-mic" aria-label="' + (isMuted(p) ? "Muted" : "Mic on") + '">' + (isMuted(p) ? I.micOff : I.mic) + "</span></div></div>").join("") +
      (c.ringing || []).map(p => '<div class="bf-tile bf-tile-ring" data-u="' + esc(p.username) + '">' + av(p.name) + '<div class="bf-tile-n">' + esc(p.name) + '</div><div class="bf-handle">@' + esc(p.username) + '</div><div class="bf-tile-f"><span class="bf-role">Ringing...</span></div></div>').join("");
    let rows = "";
    if (c.addOpen) rows += '<div class="bf-callrow" aria-label="Add friend to call"><span class="bf-label">Add Friend to Call</span><div class="bf-callrow-list">' + (c.addable && c.addable.length ? c.addable.map(f => btn("calladd", esc(f.name), "bf-btn-sm", ' data-u="' + esc(f.username) + '"')).join("") : '<span class="bf-muted bf-small">Every friend is already in the call.</span>') + "</div></div>";
    if (c.outOpen) rows += '<div class="bf-callrow" aria-label="Audio output"><span class="bf-label">Play Call Audio On</span><div class="bf-callrow-list">' + (RTC.outputs && RTC.outputs.length ? RTC.outputs.map(d => btn("callsink", esc(d.label || "Speaker"), "bf-btn-sm" + (d.deviceId === RTC.sink || (!RTC.sink && d.deviceId === "default") ? " bf-btn-gold" : ""), ' data-sink="' + esc(d.deviceId) + '"')).join("") : '<span class="bf-muted bf-small">No other speakers were found.</span>') + "</div></div>";
    if (c.syncOpen) rows += '<form class="bf-callrow bf-syncbar" data-form="syncpass"><span class="bf-label">Sync Scripture Passage</span><div class="bf-callrow-list"><input class="bf-input" name="ref" value="' + esc(currentRef()) + '" aria-label="Passage reference" placeholder="John 3:16"><button type="button" class="bf-btn bf-btn-sm" data-act="synccur">Current Passage</button><button type="submit" class="bf-btn bf-btn-sm bf-btn-gold">Send to All</button></div></form>';
    if (c.synced) rows += '<div class="bf-callrow bf-synced"><span class="bf-label">' + (c.synced.from && c.synced.from !== me ? "Passage from @" + esc(c.synced.from) : "Passage shared with everyone") + '</span><button type="button" class="bf-link bf-serif" data-act="goverse" data-b="' + (+c.synced.b) + '" data-c="' + (+c.synced.c || 1) + '">' + esc(c.synced.ref) + "</button></div>";
    rows += micRow();
    rows += flashRow("call");
    return '<div class="bf-dh">' + backBtn() + '<div class="bf-dh-t"><h2 class="bf-h">' + esc(c.title) + '</h2><div class="bf-dh-s"><span class="bf-timer">' + mmss(Date.now() - c.startedAt) + "</span> &middot; " + c.people.length + (c.people.length === 1 ? " participant" : " participants") + "</div></div><div class=\"bf-dh-r\">" + lbtn("callmin", I.minimize, "Minimize to Top Bar") + "</div></div>" +
      '<div class="bf-dbody bf-room"><div class="bf-tiles">' + tiles + "</div>" + rows + "</div>" +
      '<div class="bf-ctrl">' + lbtn("callmute", c.muted ? I.micOff : I.mic, c.muted ? "Unmute Mic" : "Mute Mic", "", c.muted ? "on" : "") + lbtn("callout", I.speaker, c.outLabel || "Speaker", "", c.outOpen ? "on" : "") +
      lbtn("calladdopen", I.addUser, "Add Friend to Call", "", c.addOpen ? "on" : "") + lbtn("syncopen", I.book, "Sync Scripture Passage", "", c.syncOpen ? "on" : "") + sw(' data-clean="1"' + (c.clean ? " checked" : ""), "Clean my voice", "", "bf-cleantoggle") + lbtn("callend", I.end, "End Call", "", "bf-end") + "</div>";
  }
  function micRow() {
    const m = MIC, c = S.call;
    let st;
    if (m.state === "on") st = m.vc && m.vc.cleaned && !m.vc.failed ? (c.clean ? "voiceclean " + window.BibleyVoiceClean.version + " is cleaning the voice your friends hear (" + Math.round(m.vc.latency / m.vc.sampleRate * 1000) + " ms delay)." : "Clean my voice is off. Your friends hear your raw microphone.") : "Your friends hear your raw microphone. " + (m.why ? "The cleaner could not start (" + m.why + ")." : "");
    else if (m.state === "asking") st = "Waiting for microphone permission...";
    else if (m.state === "denied") st = "Microphone is not available: " + m.why + ". Your friends cannot hear you.";
    else st = "Starting your microphone...";
    return '<div class="bf-callrow bf-microw"><span class="bf-label">Your Microphone</span>' +
      '<div class="bf-meter"><span>Input</span><i><b data-meter="in"></b></i></div><div class="bf-meter"><span>' + (c.clean ? "Cleaned" : "Sent") + '</span><i><b data-meter="out" class="bf-meter-gold"></b></i></div>' +
      '<div class="bf-callrow-list"><span class="bf-muted bf-small bf-micst">' + esc(st) + "</span>" + (m.state === "denied" ? btn("micstart", "Try the Microphone Again", "bf-btn-sm") : "") + "</div></div>";
  }
  const isMuted = p => S.call && p.username === meName() ? S.call.muted : !!p.muted;
  function renderCallSoft() { if (S.view && S.view.type === "call" && S.open) renderMain(); renderBar(); }
  function paintTiles() {
    if (!S.call) return;
    const c = S.call;
    document.querySelectorAll(".bf-tile").forEach(t => t.classList.toggle("speaking", t.dataset.u === c.speaking));
    const sp = bar && bar.querySelector(".bf-speaking"); if (sp) sp.textContent = c.speaking ? "Speaking: @" + c.speaking : RTC.peers.size && ![...RTC.peers.values()].some(p => p.pc.connectionState === "connected") ? "Connecting..." : "Connected";
    document.querySelectorAll(".bf-tile[data-u]").forEach(t => {
      const p = RTC.peers.get(t.dataset.u), el = t.querySelector(".bf-tile-st"); if (!el || !p) return;
      const s = p.pc.connectionState; el.textContent = s === "connected" ? "" : s === "failed" ? " \u00b7 No audio" : " \u00b7 Connecting";
    });
  }

  async function viewShare(v) {
    const t = await API.shareTargets(), vs = v.verse, sel = S.share && S.share.sel;
    const opt = (type, id, title, sub) => { const val = type + "|" + id; return '<label class="bf-check bf-check-row bf-radio"><input type="radio" name="target" value="' + esc(val) + '"' + (sel === val ? " checked" : "") + '><span class="bf-check-t"><span>' + esc(title) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span></label>"; };
    const grp = (title, items, empty) => '<div class="bf-field"><span class="bf-label">' + title + '</span><div class="bf-checklist bf-checklist-flat">' + (items.length ? items.join("") : '<div class="bf-empty-row">' + esc(empty) + "</div>") + "</div></div>";
    const done = S.share && S.share.done;
    return head("Share to Fellowship", esc(vs.ref)) + '<form class="bf-dbody bf-form" data-form="share">' + verseBlock(Object.assign({}, vs, { b: null })) +
      '<label class="bf-field"><span class="bf-label">Add a message (optional)</span><input class="bf-input" name="text" maxlength="500" autocomplete="off" placeholder="Thought this would encourage you."></label>' +
      grp("Friend", t.friends.map(u => opt("friend", u.username, u.name, "@" + u.username)), "No friends yet.") +
      grp("Group Chat", t.groups.map(g => opt("group", g.id, g.name, g.memberCount + " members")), "No group chats yet.") +
      grp("Community Channel", t.channels.map(c => opt("channel", c.id, "# " + c.name, c.community)), "Join a community to share there.") +
      grp("Shared Note", t.notes.map(n => opt("note", n.id, n.title, n.kind === "direct" ? "1-on-1 note" : "Group note")), "No shared notes yet.") +
      "</form>" + '<div class="bf-ctrl bf-ctrl-share">' + flashRow("share") + (done ? btn("shareopen", "Open " + esc(done.label), "") : "") + btn("back", "Cancel") + '<button type="button" class="bf-btn bf-btn-gold" data-act="sharesend">Send</button></div>';
  }

  function currentRef() {
    try { const c = C(), p = c.panes.a, B = c.BOOKS[p.bookIdx]; return B[1] + " " + p.chapter; } catch (e) { return ""; }
  }
  function parseRef(s) {
    const c = C(); if (!c || !c.BOOKS) return null;
    const m = String(s || "").trim().match(/^(.+?)\s+(\d+)(?::(\d+))?/); if (!m) return null;
    const name = m[1].toLowerCase().replace(/\s+/g, " ");
    const i = c.BOOKS.findIndex(b => b[1].toLowerCase() === name || (b[1] === "Psalm" && name === "psalms"));
    const j = i >= 0 ? i : c.BOOKS.findIndex(b => b[1].toLowerCase().startsWith(name));
    if (j < 0) return null;
    const ch = Math.min(+m[2], c.BOOKS[j][2]);
    return { b: j, c: ch, v: m[3] ? +m[3] : null, ref: c.BOOKS[j][1] + " " + ch + (m[3] ? ":" + m[3] : "") };
  }

  function renderBar() {
    if (!bar) {
      bar = document.createElement("div"); bar.className = "bf-callbar"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Call"); bar.hidden = true;
      bar.addEventListener("click", onClick);
      const app = $("app"), header = document.querySelector("#app > header");
      if (app && header) app.insertBefore(bar, header); else document.body.insertBefore(bar, document.body.firstChild);
    }
    const c = S.call;
    const show = !!c && !(c.phase === "active" && c.expanded && S.open);
    const was = !bar.hidden;
    bar.hidden = !show; html.classList.toggle("bf-has-call", show);
    if (!c) { if (was) nudge(); return; }
    if (c.phase === "incoming") {
      const u = c.callerUser || {};
      bar.className = "bf-callbar bf-cb-in";
      bar.innerHTML = '<div class="bf-cb-l"><b class="bf-cb-name">' + esc(u.name) + '</b><span class="bf-handle">@' + esc(u.username) + '</span><span class="bf-cb-lab">' + (c.kind === "group" ? "Incoming Group Call: " + esc(c.title) : "Incoming 1-on-1 Call") + "</span></div>" +
        '<div class="bf-cb-r">' + btn("callaccept", "Accept", "bf-btn-gold") + btn("calldecline", "Decline") + "</div>";
    } else {
      const sp = c.people.find(p => p.username === c.speaking);
      bar.className = "bf-callbar bf-cb-on";
      bar.innerHTML = '<div class="bf-cb-l"><span class="bf-timer">' + mmss(Date.now() - c.startedAt) + '</span><span class="bf-cb-title">' + esc(c.title) + '</span><span class="bf-speaking" aria-live="off">' + (sp ? "Speaking: @" + esc(sp.username) : c.people.length < 2 ? "Ringing..." : "Connected") + "</span></div>" +
        '<div class="bf-cb-r">' + ibtn("callmute", c.muted ? I.micOff : I.mic, c.muted ? "Unmute" : "Mute", "", c.muted ? "on" : "") + ibtn("callout", I.speaker, c.outLabel || "Speaker", "", c.outOpen ? "on" : "") +
        ibtn("callexpand", I.expand, "Expand Call Room") + ibtn("callend", I.end, "End Call", "", "bf-end") + "</div>";
    }
    if (show !== was) nudge();
  }
  function startTimers() {
    clearInterval(tick); clearInterval(speakT);
    if (!S.call || S.call.phase !== "active") return;
    tick = setInterval(() => { if (!S.call) return clearInterval(tick); const t = mmss(Date.now() - S.call.startedAt); document.querySelectorAll(".bf-timer").forEach(e => { e.textContent = t; }); }, 1000);
    speakT = setInterval(() => {
      const c = S.call; if (!c) return clearInterval(speakT);
      const lv = {}, me = meName();
      lv[me] = myLevels()[1];
      RTC.peers.forEach(p => { lv[p.u] = rms(p.an, p.buf); });
      Object.keys(lv).forEach(u => { RTC.levels[u] = (RTC.levels[u] || 0) * 0.5 + lv[u] * 0.5; });
      let best = null, top = 0.012;
      Object.keys(RTC.levels).forEach(u => { if (RTC.levels[u] > top && (u !== me || !c.muted)) { top = RTC.levels[u]; best = u; } });
      if (best !== c.speaking) { c.speaking = best; paintTiles(); }
      meterPaint();
    }, 150);
  }
  function setCall(call, phase) {
    if (!call) {
      const had = S.call;
      if (had && had.phase === "active") { try { window.removeEventListener("pagehide", onLeavePage); } catch (e) {} }
      rtcStop(); micStop(); S.call = null; clearInterval(tick); clearInterval(speakT); renderBar();
      if (S.view && S.view.type === "call") { S.view = null; if (wide()) renderMain(); else { S.mdetail = false; place(); } }
      pollSoon(); return;
    }
    const prev = S.call && S.call.id === call.id ? S.call : {};
    const wasActive = prev.phase === "active";
    S.call = Object.assign({ clean: !window.BibleyVoiceClean || window.BibleyVoiceClean.enabled(), muted: false, outLabel: "Speaker", expanded: false, addOpen: false, syncOpen: false, outOpen: false, synced: null, speaking: null, since: Date.now() }, prev, call, { phase });
    if (!S.call.startedAt) S.call.startedAt = Date.now();
    if (phase === "active" && !wasActive) { S.call.joinedAt = Date.now(); window.addEventListener("pagehide", onLeavePage); micStart(); }
    if (phase === "active") reconcileCall(S.call);
    renderBar(); if (phase === "active" && !wasActive) startTimers();
    if (S.view && S.view.type === "call") renderMain();
    pollSoon(phase === "active" && !wasActive ? 200 : undefined);
  }
  function onLeavePage() { if (S.call && S.call.phase === "active") { try { API.endCall(S.call.id, { keepalive: true }); } catch (e) {} } }
  async function expandCall() {
    if (!S.call) return;
    S.call.expanded = true;
    if (!S.open) await open();
    showView({ type: "call" }); renderBar();
  }
  function minimizeCall() {
    if (!S.call) return;
    S.call.expanded = false; renderBar();
    if (wide()) showView(null); else { S.view = null; S.mdetail = false; place(); }
  }
  async function startCall(target) {
    if (S.call) { toast("End the current call before starting another."); return; }
    try { const c = await API.startCall(target); setCall(c, "active"); expandCall(); }
    catch (e) { flash("friends", errText(e), "err"); toast(errText(e)); renderList(); }
  }
  async function acceptCall() {
    const id = S.call && S.call.id; if (!id) return;
    const c = await API.acceptCall(id);
    setCall(c, "active");
    await micStart();
    const me = meName();
    for (const p of c.people) if (p.username !== me) offerTo(p.username).catch(e => { flash("call", "Could not reach @" + p.username + ": " + errText(e), "err"); renderCallSoft(); });
    expandCall();
  }
  async function endCall() {
    const c = S.call; if (!c) return;
    setCall(null);
    try { if (c.phase === "incoming") await API.declineCall(c.id); else await API.endCall(c.id); } catch (e) {}
  }

  const PL = { t: 0, s: "", busy: false, fails: 0, stamp: null, reqs: null, unread: null, key: "", m: 0 };
  function pollDelay() {
    if (PL.fails) return Math.min(60000, 2000 * Math.pow(2, PL.fails));
    const c = S.call;
    if (c && c.phase === "incoming") return 2000;
    if (c && c.phase === "active") { const settling = Date.now() - (c.joinedAt || 0) < 25000 || [...RTC.peers.values()].some(p => p.pc.connectionState !== "connected") || (c.ringing && c.ringing.length); return settling ? 1200 : 3000; }
    if (document.hidden) return 60000;
    if (S.open && S.view && (S.view.type === "chat" || S.view.type === "community" || S.view.type === "note")) return 2500;
    if (S.open) return 8000;
    return 25000;
  }
  function wanted() { if (!API.hasAccount()) return false; if (S.open || S.call) return true; try { return !!(JSON.parse(localStorage.getItem(K_ON) || "{}") || {}).on; } catch (e) { return false; } }
  function pollSoon(ms) { clearTimeout(PL.t); if (!wanted()) return; PL.t = setTimeout(pollNow, ms == null ? pollDelay() : ms); }
  async function pollNow() {
    clearTimeout(PL.t);
    if (PL.busy || !wanted()) return;
    PL.busy = true;
    const started = Date.now(), v = S.view, q = { s: PL.s };
    const key = S.open ? PL.key : "";
    if (key) { const i = key.indexOf(":"); q[key.slice(0, i)] = key.slice(i + 1); q.m = PL.m; }
    if (S.open && S.note) q.note = S.note.id;
    try {
      const r = await API.poll(q);
      PL.fails = 0; PL.s = r.s;
      handlePoll(r, started, key, v);
    } catch (e) {
      if (e && e.signedOut) { PL.busy = false; signedOutNow(); return; }
      PL.fails = Math.min(PL.fails + 1, 5);
    }
    PL.busy = false;
    pollSoon();
  }
  function handlePoll(r, started, key, v) {
    (r.signals || []).forEach(onSignal);
    const c = r.call;
    if (c) {
      if (!S.call && c.myState === "ringing") { setCall(c, "incoming"); try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {} }
      else if (S.call && S.call.id === c.id) {
        if (S.call.phase === "active" && c.myState === "joined") { const before = S.call.people.map(p => p.username + (p.muted ? "m" : "")).join() + "|" + (S.call.ringing || []).length; Object.assign(S.call, { people: c.people, ringing: c.ringing, title: c.title, kind: c.kind, participants: c.participants }); reconcileCall(S.call); const after = S.call.people.map(p => p.username + (p.muted ? "m" : "")).join() + "|" + (S.call.ringing || []).length; if (before !== after) renderCallSoft(); }
        else if (S.call.phase === "incoming" && c.myState !== "ringing") setCall(null);
      }
    } else if (S.call && started > S.call.since + 500) {
      const was = S.call.phase; setCall(null);
      toast(was === "incoming" ? "Missed call" : "The call has ended");
    }
    if (S.badges.chats !== r.unread || S.badges.friends !== r.requests) { S.badges.chats = r.unread; S.badges.friends = r.requests; paintBadges(); }
    const listChanged = PL.stamp !== null && (PL.stamp !== r.stamp || PL.reqs !== r.requests || PL.unread !== r.unread);
    PL.stamp = r.stamp; PL.reqs = r.requests; PL.unread = r.unread;
    if (listChanged && S.open && (S.tab === "chats" || S.tab === "friends") && !list.querySelector("input:focus")) renderListSoft();
    if (r.messages && r.messages.length && key && key === PL.key && S.open) appendMessages(r.messages, key);
    if (r.note && S.note && r.note.id === S.note.id && r.note.version > S.note.version) {
      if (!S.note.dirty) reloadNote();
      else { const st = main.querySelector(".bf-editor .bf-save"); if (st) st.textContent = "@" + r.note.updatedByUser.username + " saved a newer version"; }
    }
  }
  function appendMessages(msgs, key) {
    const s = main && main.querySelector(".bf-stream"); if (!s) return;
    const fresh = msgs.filter(m => +m.n > PL.m && !s.querySelector('[data-n="' + (+m.n) + '"]'));
    if (!fresh.length) return;
    const near = s.scrollHeight - s.scrollTop - s.clientHeight < 80;
    const empty = s.querySelector(".bf-empty-row"); if (empty) empty.remove();
    s.insertAdjacentHTML("beforeend", fresh.map(msgEntry).join(""));
    PL.m = Math.max(PL.m, ...fresh.map(m => +m.n));
    if (near) s.scrollTop = s.scrollHeight;
    if (key.startsWith("chat:")) API.markChatRead(key.slice(5), PL.m).then(() => { if (S.tab === "chats") renderListSoft(); }).catch(() => {});
  }
  function signedOutNow() {
    S.session = { signedIn: false, expired: API.hasAccount() };
    if (S.call) setCall(null);
    clearTimeout(PL.t);
    if (S.open) { setTab("account", true); if (wide()) showView({ type: "account" }); else renderMain(); }
  }
  function openSettings() {
    close();
    setTimeout(() => { const St = window.BibleySettings; if (St && St.open) St.open("account"); else toast("Open Settings, Account and Cloud Sync to sign in"); }, 120);
  }

  async function onSubmit(e) {
    const f = e.target.closest("form[data-form]"); if (!f) return;
    e.preventDefault();
    const k = f.dataset.form, fd = new FormData(f), val = n => String(fd.get(n) || "").trim();
    const busy = f.querySelector('button[type="submit"]'); if (busy) busy.disabled = true;
    try {
      if (k === "claim") {
        S.claiming = true;
        try {
          S.session = await API.createAccount({ name: val("name"), username: val("username") });
          S.acct = API.accountId(); S.claiming = false;
          flash("auth", null); flash("profile", "Welcome, @" + S.session.user.username + ". Search for friends by their @username.");
          await loadSession();
          S.tab = "friends"; setTab("friends"); if (wide()) showView(null);
        } catch (err) { S.claiming = false; flash("auth", errText(err), "err"); refreshAccount(); }
      } else if (k === "profile") {
        try {
          const p = await API.saveProfile({ name: val("name"), status: val("status"), showOnline: !!fd.get("showOnline"), allowCommunityDM: !!fd.get("allowCommunityDM"), callsFriendsOnly: !!fd.get("callsFriendsOnly") });
          S.session.profile = p; S.session.user.name = p.name; flash("profile", "Changes saved.");
        } catch (err) { flash("profile", errText(err), "err"); }
        refreshAccount();
      } else if (k === "usersearch") {
        S.searchQ = val("q");
        try { S.search = S.searchQ ? await API.searchUsers(S.searchQ) : null; flash("friends", null); } catch (err) { flash("friends", errText(err), "err"); }
        renderList();
      } else if (k === "chatsend") {
        const text = val("text"); if (!text) return;
        try { await API.sendMessage(S.view.id, { text }); flash("chat", null); f.reset(); } catch (err) { flash("chat", errText(err), "err"); }
        await renderMain(); renderListSoft();
        const inp = main.querySelector(".bf-composer input"); if (inp && wide()) inp.focus();
      } else if (k === "chansend") {
        const text = val("text"); if (!text) return;
        const v = S.view, on = main.querySelector(".bf-chan.on"), chId = v.channel || (on && on.dataset.ch);
        try { await API.postToChannel(v.id, chId, { text }); flash("channel", null); } catch (err) { flash("channel", errText(err), "err"); }
        await renderMain();
      } else if (k === "creategroup") {
        try { const r = await API.createGroupChat({ name: val("name"), topic: val("topic"), members: fd.getAll("m") }); flash("newgroup", null); S.tab = "chats"; setTab("chats", true); showView({ type: "chat", id: r.id }); }
        catch (err) { flash("newgroup", errText(err), "err"); renderMain(); }
      } else if (k === "createcom") {
        try { const r = await API.createCommunity({ name: val("name"), about: val("about") }); flash("newcom", null); flash("community", "Your community is ready. Invite friends to join it."); S.tab = "communities"; setTab("communities", true); showView({ type: "community", id: r.id }); }
        catch (err) { flash("newcom", errText(err), "err"); renderMain(); }
      } else if (k === "addchan") {
        try { await API.addChannel(f.dataset.id, { name: val("name"), topic: val("topic") }); flash("community", "Channel added."); } catch (err) { flash("community", errText(err), "err"); }
        renderMain();
      } else if (k === "createnote") {
        const m = fd.getAll("m");
        if (!m.length) { flash("newnote", "Choose at least one friend to share with.", "err"); renderMain(); return; }
        try { const n = await API.createNote({ title: val("title"), members: m, chatId: S.view.chatId || null }); flash("newnote", null); S.tab = "notes"; setTab("notes", true); showView({ type: "note", id: n.id }); }
        catch (err) { flash("newnote", errText(err), "err"); renderMain(); }
      } else if (k === "syncpass") {
        await syncPassage(val("ref"));
      }
    } finally { if (busy && busy.isConnected) busy.disabled = false; }
  }
  function refreshAccount() { if (S.tab === "account") renderList(); if (S.view && S.view.type === "account") renderMain(); }
  async function syncPassage(ref) {
    const p = parseRef(ref);
    if (!p) { flash("call", "Type a passage such as John 3:16.", "err"); renderMain(); return; }
    const id = Math.random().toString(36).slice(2, 12);
    RTC.seen.add(id);
    let viaDc = 0;
    RTC.peers.forEach(x => { if (x.dc && x.dc.readyState === "open") { try { x.dc.send(JSON.stringify({ kind: "sync", id, verse: p })); viaDc++; } catch (e) {} } });
    if (viaDc < RTC.peers.size || !RTC.peers.size) await API.signal(S.call.id, "*", "sync", { id, verse: p });
    S.call.synced = Object.assign({}, p, { from: meName() }); S.call.syncOpen = false; flash("call", null); renderMain();
  }
  async function saveNoteNow(ed, force) {
    if (!S.note || !ed.isConnected) return;
    const st = ed.querySelector(".bf-save"), id = ed.dataset.id, title = ed.querySelector(".bf-note-title").value, body = ed.querySelector(".bf-note-body").value;
    const mark = S.note.edits;
    if (st) st.textContent = "Saving...";
    try {
      const n = await API.saveNote(id, { title, body, version: force != null ? force : S.note.version });
      if (!S.note || S.note.id !== id) return;
      S.note.version = n.version;
      if (S.note.edits === mark) { S.note.dirty = 0; if (st && st.isConnected) st.textContent = "Saved"; const by = ed.querySelector(".bf-note-by"); if (by) by.textContent = "Last edited by " + n.updatedByUser.name + " \u00b7 " + stamp(n.updated); }
      if (S.tab === "notes") renderListSoft();
    } catch (err) {
      if (err && err.status === 409 && err.data && err.data.note) {
        S.note.conflict = err.data.note;
        if (st && st.isConnected) st.innerHTML = esc("@" + err.data.note.updatedByUser.username + " saved first.") + " " + '<button type="button" class="bf-link" data-act="notetheirs">Load theirs</button> <button type="button" class="bf-link" data-act="notemine">Keep mine</button>';
      } else if (st && st.isConnected) st.textContent = "Not saved: " + errText(err);
    }
  }
  function onInput(e) {
    const ed = e.target.closest(".bf-editor"); if (!ed || !S.note) return;
    S.note.dirty = 1; S.note.edits++;
    const st = ed.querySelector(".bf-save"); if (st && !S.note.conflict) st.textContent = "Editing...";
    clearTimeout(saveT);
    if (S.note.conflict) return;
    saveT = setTimeout(() => saveNoteNow(ed), 700);
  }
  function onChange(e) {
    const cl = e.target.closest("input[data-clean]");
    if (cl && S.call) { setClean(cl.checked); return; }
    const r = e.target.closest('input[name="target"]'); if (r) { S.share = Object.assign(S.share || {}, { sel: r.value, done: null }); flash("share", null); const fr = main.querySelector(".bf-ctrl-share .bf-status"); if (fr) fr.remove(); }
  }
  async function pickOutput() {
    const c = S.call; if (!c) return;
    const can = typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype && navigator.mediaDevices && navigator.mediaDevices.enumerateDevices;
    if (!can) { toast("This device picks the speaker itself. Use its volume or audio button to switch."); return; }
    c.outOpen = !c.outOpen;
    if (c.outOpen) { try { RTC.outputs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audiooutput"); } catch (e) { RTC.outputs = []; } }
    if (!(S.open && S.view && S.view.type === "call")) { await expandCall(); return; }
    renderCallSoft();
  }
  async function setSink(id) {
    RTC.sink = id; const d = (RTC.outputs || []).find(x => x.deviceId === id);
    S.call.outLabel = d && d.label ? d.label.slice(0, 24) : "Speaker"; S.call.outOpen = false;
    await Promise.all([...RTC.peers.values()].map(p => p.audio && p.audio.setSinkId ? p.audio.setSinkId(id).catch(() => {}) : null));
    renderCallSoft();
  }

  async function onClick(e) {
    const tab = e.target.closest("[data-tab]");
    if (tab && root && root.contains(tab)) { setTab(tab.dataset.tab); return; }
    const b = e.target.closest("[data-act]"); if (!b) return;
    try { await act(b); }
    catch (err) {
      if (err && err.signedOut) { signedOutNow(); return; }
      toast(errText(err));
      const k = S.view && S.view.type === "call" ? "call" : S.tab;
      flash(k, errText(err), "err");
      if (k === "call") renderCallSoft(); else renderList();
    }
  }
  async function act(b) {
    const a = b.dataset.act, id = b.dataset.id, u = b.dataset.u;
    switch (a) {
      case "close": close(); break;
      case "back": goBack(); break;
      case "tab-account": setTab("account"); if (wide()) showView({ type: "account" }); break;
      case "opensettings": openSettings(); break;
      case "jump": { const t = main.querySelector("#" + b.dataset.to); if (t) t.scrollIntoView({ block: "start", behavior: "smooth" }); break; }
      case "newdm": showView({ type: "newdm" }); break;
      case "newgroup": flash("newgroup", null); showView({ type: "newgroup" }); break;
      case "newcom": flash("newcom", null); showView({ type: "newcom" }); break;
      case "chat": S.info = false; if (S.tab !== "chats") setTab("chats", true); showView({ type: "chat", id }); break;
      case "groupinfo": S.info = !S.info; renderMain(); break;
      case "groupadd": await API.addGroupMember(id, u); flash("group", "Added to the group."); renderMain(); renderListSoft(); break;
      case "leavegroup": await API.leaveGroup(id); flash("group", null); S.view = null; setTab("chats"); break;
      case "callchat": { const c = await API.getChat(id); startCall(c.kind === "group" ? { type: "group", id } : { type: "friend", id: c.username }); break; }
      case "chatnote": { const r = await API.noteForChat(id); S.tab = "notes"; setTab("notes", true); S.info = false; showView({ type: "note", id: r.id }); break; }
      case "community": if (S.tab !== "communities") setTab("communities", true); showView({ type: "community", id }); break;
      case "channel": S.view = { type: "community", id, channel: b.dataset.ch }; if (!wide()) S.mdetail = true; place(); renderMain(); break;
      case "joincom": await API.joinCommunity(id); flash("community", "You joined this community."); renderMain(); renderListSoft(); break;
      case "leavecom": await API.leaveCommunity(id); flash("community", "You left this community. You can still read it."); flash("communities", null); renderMain(); renderListSoft(); break;
      case "delcom": { const dlg = window.BibleyDialog; const yes = dlg && dlg.confirm ? await dlg.confirm("Delete this community and every post in it? This cannot be undone.", { title: "Delete community?", okLabel: "Delete", danger: true }) : window.confirm("Delete this community and every post in it?"); if (!yes) break; await API.deleteCommunity(id); flash("communities", "Community deleted."); S.view = null; setTab("communities"); break; }
      case "note": S.info = false; if (S.tab !== "notes") setTab("notes", true); showView({ type: "note", id }); break;
      case "newnote": flash("newnote", null); showView({ type: "newnote" }); break;
      case "noteinfo": S.info = !S.info; renderMain(); break;
      case "noteadd": await API.addNoteCollaborator(id, u); renderMain(); renderListSoft(); break;
      case "noteremove": await API.removeNoteCollaborator(id, u); renderMain(); renderListSoft(); break;
      case "notedelete": { const r = await API.deleteNote(id); flash("notes", r && r.left ? "You left the note." : "Note deleted."); S.view = null; setTab("notes"); break; }
      case "notetheirs": { const n = S.note && S.note.conflict; if (n) { S.note.conflict = null; noteFill(n); } break; }
      case "notemine": { const n = S.note && S.note.conflict, ed = main.querySelector(".bf-editor"); if (n && ed) { S.note.conflict = null; S.note.version = n.version; saveNoteNow(ed, n.version); } break; }
      case "togglepending": S.pendingOpen = !S.pendingOpen; renderList(); break;
      case "sendreq": { const r = await API.sendFriendRequest(u); S.search = S.searchQ ? await API.searchUsers(S.searchQ) : null; flash("friends", r.status === "accepted" ? "You and @" + u + " are now friends." : "Friend request sent to @" + u + "."); renderList(); break; }
      case "acceptreq": await API.acceptFriendRequest(id); if (S.searchQ) S.search = await API.searchUsers(S.searchQ); flash("friends", "Friend request accepted."); renderList(); break;
      case "declinereq": await API.declineFriendRequest(id); flash("friends", "Request declined."); renderList(); break;
      case "cancelreq": await API.cancelFriendRequest(id); flash("friends", "Request cancelled."); renderList(); break;
      case "fmenu": S.friendsOpenMenu = S.friendsOpenMenu === u ? null : u; renderListSoft(); break;
      case "fremove": await API.removeFriend(u); S.friendsOpenMenu = null; flash("friends", "@" + u + " was removed from your friends."); renderList(); break;
      case "fblock": await API.blockUser(u); S.friendsOpenMenu = null; flash("friends", "@" + u + " is blocked."); renderList(); break;
      case "funblock": await API.unblockUser(u); if (S.searchQ) S.search = await API.searchUsers(S.searchQ); flash("friends", "@" + u + " is unblocked."); renderList(); break;
      case "fmsg": { const r = await API.openDirectChat(u); S.tab = "chats"; setTab("chats", true); S.info = false; showView({ type: "chat", id: r.id }); break; }
      case "fcall": startCall({ type: "friend", id: u }); break;
      case "fnote": { const r = await API.noteForFriend(u); S.tab = "notes"; setTab("notes", true); S.info = false; showView({ type: "note", id: r.id }); break; }
      case "goverse": goVerse(+b.dataset.b, +b.dataset.c); break;
      case "callaccept": try { await acceptCall(); } catch (err) { setCall(null); throw err; } break;
      case "calldecline": await endCall(); break;
      case "callend": flash("call", null); await endCall(); break;
      case "micstart": MIC.p = null; MIC.state = "off"; await micStart(); RTC.peers.forEach(p => { const tr = sendTrack(); if (p.sender && tr) p.sender.replaceTrack(tr).catch(() => {}); }); break;
      case "callmute": S.call.muted = !S.call.muted; applyMute(); RTC.peers.forEach(p => { if (p.dc && p.dc.readyState === "open") try { p.dc.send(JSON.stringify({ kind: "mute", muted: S.call.muted })); } catch (x) {} }); renderBar(); if (S.view && S.view.type === "call") renderMain(); API.setMuted(S.call.id, S.call.muted).catch(() => {}); break;
      case "callout": await pickOutput(); break;
      case "callsink": await setSink(b.dataset.sink); break;
      case "callexpand": expandCall(); break;
      case "callmin": minimizeCall(); break;
      case "calladdopen": { S.call.addOpen = !S.call.addOpen; if (S.call.addOpen) { const fr = await API.getFriends(); S.call.addable = fr.friends.filter(f => !S.call.people.some(p => p.username === f.username) && !(S.call.ringing || []).some(p => p.username === f.username)); } renderMain(); break; }
      case "calladd": { const c = await API.addToCall(S.call.id, u); Object.assign(S.call, { people: c.people, ringing: c.ringing, kind: c.kind, title: c.title }); S.call.addable = (S.call.addable || []).filter(f => f.username !== u); flash("call", "Ringing @" + u + "."); renderMain(); renderBar(); break; }
      case "syncopen": S.call.syncOpen = !S.call.syncOpen; renderMain(); break;
      case "synccur": { const inp = main.querySelector('.bf-syncbar input[name="ref"]'); if (inp) inp.value = currentRef(); break; }
      case "sharesend": await sendShare(); break;
      case "shareopen": openShared(); break;
    }
  }
  function goBack() {
    const v = S.view;
    if (v && v.type === "community" && v.channel && !wide()) { S.view = { type: "community", id: v.id }; renderMain(); return; }
    if (v && (v.type === "chat" || v.type === "note") && S.info && !wide()) { S.info = false; renderMain(); return; }
    if (v && v.type === "call") { minimizeCall(); return; }
    if (v && v.type === "share") S.share = null;
    S.info = false;
    if (wide()) showView(defaultView()); else { S.view = null; S.note = null; S.mdetail = false; place(); markActive(); PL.key = ""; }
  }
  function goVerse(b, c) {
    const core = C(); if (!core || !core.goTo || !(b >= 0)) return;
    close();
    core.goTo(b, c || 1);
  }
  async function sendShare() {
    const sel = S.share && S.share.sel;
    if (!sel) { flash("share", "Choose a friend, group, channel or note.", "err"); renderShareFooter(); return; }
    const i = sel.indexOf("|"), type = sel.slice(0, i), tid = sel.slice(i + 1);
    const inp = main.querySelector('form[data-form="share"] input[name="text"]'), text = inp ? inp.value.trim() : "";
    try {
      const r = await API.shareVerse({ type, id: tid }, S.view.verse, text);
      const lab = main.querySelector('input[name="target"]:checked + .bf-check-t span');
      S.share.done = Object.assign(r, { label: r.kind === "note" ? "Note" : r.kind === "channel" ? "Channel" : "Chat" });
      flash("share", "Shared " + S.view.verse.ref + " with " + (lab ? lab.textContent : "Fellowship") + ".");
    } catch (e) { flash("share", errText(e), "err"); }
    renderShareFooter();
  }
  function renderShareFooter() {
    const f = main.querySelector(".bf-ctrl-share"); if (!f) return;
    const done = S.share && S.share.done;
    f.innerHTML = flashRow("share") + (done ? btn("shareopen", "Open " + esc(done.label)) : "") + btn("back", "Cancel") + '<button type="button" class="bf-btn bf-btn-gold" data-act="sharesend">Send</button>';
  }
  function openShared() {
    const d = S.share && S.share.done; if (!d) return;
    S.share = null; flash("share", null);
    if (d.kind === "chat") { setTab("chats", true); showView({ type: "chat", id: d.id }); }
    else if (d.kind === "channel") { setTab("communities", true); showView({ type: "community", id: d.id, channel: d.channel }); }
    else { setTab("notes", true); showView({ type: "note", id: d.id }); }
  }
  async function shareVerse(verse) {
    if (!verse || !verse.ref) return;
    await open();
    if (!signedIn()) { setTab("account"); if (wide()) showView({ type: "account" }); flash("auth", "Choose a username to share " + verse.ref + ".", "err"); refreshAccount(); return; }
    S.share = { sel: null, done: null }; flash("share", null);
    showView({ type: "share", verse });
  }

  function selection() {
    const bar = document.querySelector(".fx-selbar"); if (!bar) return null;
    const headT = (bar.querySelector(".t span") || {}).textContent || "", ref0 = headT.split(" \u00b7 ")[0].trim();
    const spans = [...document.querySelectorAll(".verses-text span.fx-sel")]; if (!spans.length) return null;
    const pane = spans[0].closest(".pane"), pk = pane ? pane.getAttribute("data-pane") : "a";
    const core = C(), P = core && core.panes ? core.panes[pk] || core.panes.a : null;
    const text = spans.map(s => { const c = s.cloneNode(true); c.querySelectorAll("sup").forEach(x => x.remove()); return c.textContent.trim(); }).join(" ");
    const nums = spans.map(s => +s.dataset.verse).filter(Boolean);
    let ref = ref0;
    if (!ref && P && core.BOOKS[P.bookIdx]) ref = core.BOOKS[P.bookIdx][1] + " " + P.chapter + ":" + (nums.length > 1 ? nums[0] + "-" + nums[nums.length - 1] : nums[0]);
    return { ref, text, b: P ? P.bookIdx : null, c: P ? P.chapter : null, v: nums[0] || null, version: P ? P.version : "" };
  }
  function addSelbar(selbar) {
    const acts = selbar.querySelector(".fx-selbar-acts"); if (!acts || acts.querySelector('[data-a="bffs"]')) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "fx-act"; b.dataset.a = "bffs"; b.title = "Share to Fellowship"; b.setAttribute("aria-label", "Share to Fellowship");
    b.innerHTML = '<span class="e">' + SHARE_IC + "</span><i>Fellowship</i>";
    acts.appendChild(b);
    b.onclick = () => {
      const t = selection(); if (!t) return;
      const x = selbar.querySelector(".fx-selbar-x"); if (x) x.click();
      shareVerse(t);
    };
  }
  function addHeaderBtn() {
    const hr = document.querySelector("header .header-right"); if (!hr || hr.querySelector(".bf-hbtn")) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "bf-hbtn"; b.setAttribute("aria-label", "Fellowship"); b.title = "Fellowship"; b.setAttribute("aria-pressed", "false");
    b.innerHTML = I.rings + "<span>Fellowship</span>";
    const sb = $("bnSearchBtn"); hr.insertBefore(b, sb || null);
    b.addEventListener("click", toggle);
  }

  new MutationObserver(ms => { ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains("fx-selbar")) addSelbar(n); })); }).observe(document.body, { childList: true });
  const sb0 = document.querySelector(".fx-selbar"); if (sb0) addSelbar(sb0);
  addHeaderBtn(); setTimeout(addHeaderBtn, 800);
  document.addEventListener("click", e => {
    const d = e.target.closest && e.target.closest(".fx-dock button");
    if (d && S.open && d.dataset.a !== "fellow" && d.dataset.a !== "dkmore") close();
    if (d && d.dataset.a === "fellow") syncDock();
  }, true);
  document.addEventListener("bibley:chapter", () => { if (S.open && !(S.view && S.view.type === "call")) close(); });
  document.addEventListener("click", e => { if (S.open && wide() && e.target.closest && e.target.closest("#openNavBtn")) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);
  if (mq) { const re = () => { if (!S.open) return; place(); if (wide() && !S.view) showView(defaultView()); else renderMain(); renderList(); }; if (mq.addEventListener) mq.addEventListener("change", re); else if (mq.addListener) mq.addListener(re); }
  setInterval(syncDock, 1500);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pollSoon(400); });
  window.addEventListener("online", () => { PL.fails = 0; pollSoon(400); });
  if (window.BibleySync && window.BibleySync.on) window.BibleySync.on(() => {
    const id = API.accountId(); if (id === S.acct) return;
    if (S.claiming) { S.acct = id; return; }
    S.acct = id; S.imported = false; S.view = null; S.note = null; PL.s = ""; PL.stamp = null;
    if (S.call) setCall(null);
    if (S.open) open(); else loadSession().catch(() => {});
  });
  S.acct = API.accountId();
  if (wanted()) loadSession().catch(() => {});

  window.BibleyFellowship = { open, close, toggle, isOpen: () => S.open, shareVerse, icon: SHARE_IC, _state: S, _rtc: RTC, _mic: MIC, _poll: pollNow };
})();
