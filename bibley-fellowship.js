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
  const S = { open: false, tab: "chats", view: null, mdetail: false, info: false, session: null, friendsOpenMenu: null, pendingOpen: true, search: null, searchQ: "", flash: {}, call: null, share: null };
  let root = null, side = null, list = null, main = null, bar = null, tabsEl = null;
  let tick = 0, speakT = 0, saveT = 0, genL = 0, genM = 0;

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
  const head = (title, sub, right, opts) => '<div class="bf-dh">' + backBtn() + '<div class="bf-dh-t"><h2 class="bf-h">' + esc(title) + "</h2>" + (sub ? '<div class="bf-dh-s">' + sub + "</div>" : "") + "</div>" + (right ? '<div class="bf-dh-r">' + right + "</div>" : "") + "</div>";

  function verseBlock(v) {
    if (!v) return "";
    return '<div class="bf-verse"><div class="bf-verse-ref">' + esc(v.ref) + (v.version ? ' <small>' + esc(String(v.version).toUpperCase()) + "</small>" : "") + "</div>" +
      '<div class="bf-verse-t">' + esc(v.text) + "</div>" +
      (v.b != null ? '<button type="button" class="bf-link" data-act="goverse" data-b="' + (+v.b) + '" data-c="' + (+v.c) + '">Open passage</button>' : "") + "</div>";
  }
  function msgEntry(m) {
    const s = m.sender || {};
    const mine = S.session && S.session.user && s.username === S.session.user.username;
    return '<article class="bf-msg' + (mine ? " bf-me" : "") + '">' + av(s.name, mine) + '<div class="bf-msg-c"><div class="bf-msg-h"><span class="bf-msg-n"><b>' + esc(s.name) + '</b> <span class="bf-handle">@' + esc(s.username) + '</span></span><time>' + esc(stamp(m.at)) + "</time></div>" +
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
      '<div class="bf-tabs" role="tablist" aria-label="Fellowship sections">' + TABS.map(([k, t]) => '<button type="button" role="tab" data-tab="' + k + '">' + t + "</button>").join("") + "</div>" +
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
  async function open(tab) {
    build();
    S.session = await API.session().catch(() => ({ signedIn: false }));
    S.open = true; root.hidden = false; html.classList.add("bf-open");
    if (tab) S.tab = tab; else if (!S.session.signedIn) S.tab = "account";
    place(); syncDock(); setTab(S.tab, true);
    if (!S.view) showView(wide() ? defaultView() : null);
    else renderMain();
    nudge();
  }
  function close() {
    if (!root) return;
    S.open = false; S.mdetail = false; root.hidden = true; html.classList.remove("bf-open", "bf-mdetail"); syncDock(); nudge();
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
    return '<div class="bf-gate"><p class="bf-serif">Sign in to use Fellowship with your friends, groups and communities.</p>' + btn("tab-account", "Go to Account", "bf-btn-gold") + "</div>";
  }
  async function renderList() {
    const my = ++genL, tab = S.tab;
    if (tab !== "account" && !(S.session && S.session.signedIn)) { list.innerHTML = gate(); return; }
    let out = "";
    try {
      if (tab === "chats") out = await listChats();
      else if (tab === "communities") out = await listCommunities();
      else if (tab === "friends") out = await listFriends();
      else if (tab === "notes") out = await listNotes();
      else out = wide() ? await listAccountSide() : await accountForm();
    } catch (e) { out = '<div class="bf-status bf-status-err">' + esc(errText(e)) + "</div>"; }
    if (my !== genL || tab !== S.tab) return;
    list.innerHTML = out; markActive();
  }

  async function listChats() {
    const chats = await API.getChats();
    return '<div class="bf-actrow">' + btn("newdm", "+ New Direct Chat") + btn("newgroup", "+ New Group Chat") + "</div>" +
      (chats.length ? '<ul class="bf-rows">' + chats.map(c => '<li><button type="button" class="bf-row bf-chatrow" data-act="chat" data-id="' + esc(c.id) + '" data-key="chat:' + esc(c.id) + '">' + av(c.title) +
        '<span class="bf-row-l"><span class="bf-row-t">' + esc(c.title) + '</span><span class="bf-row-s">' + (c.kind === "group" ? c.memberCount + " members" : "@" + esc(c.username)) + "</span>" +
        '<span class="bf-row-p">' + (c.last ? esc((c.last.from.username === (S.session.user || {}).username ? "You: " : "") + c.last.text) : "No messages yet") + "</span></span>" +
        '<span class="bf-row-r"><time>' + esc(c.last ? ago(c.last.at) : "") + "</time>" + (c.unread ? '<i class="bf-unread" aria-label="' + c.unread + ' unread"></i>' : "") + "</span></button></li>").join("") + "</ul>"
        : '<div class="bf-empty-row">No conversations yet.</div>');
  }
  async function listCommunities() {
    const ks = await API.getCommunities();
    const row = k => '<li><button type="button" class="bf-row" data-act="community" data-id="' + esc(k.id) + '" data-key="community:' + esc(k.id) + '"><span class="bf-row-l"><span class="bf-row-t">' + esc(k.name) + "</span>" +
      '<span class="bf-row-p">' + esc(k.about) + '</span><span class="bf-row-s">' + k.members.toLocaleString() + " members &middot; " + k.channelCount + (k.channelCount === 1 ? " channel" : " channels") + "</span></span>" +
      '<span class="bf-row-r">' + (k.last ? "<time>" + esc(ago(k.last.at)) + "</time>" : "") + "</span></button></li>";
    const mine = ks.filter(k => k.joined), other = ks.filter(k => !k.joined);
    return flashRow("communities") + '<h3 class="bf-sec">Your Communities</h3>' + (mine.length ? '<ul class="bf-rows">' + mine.map(row).join("") + "</ul>" : '<div class="bf-empty-row">You have not joined a community yet.</div>') +
      '<h3 class="bf-sec">Discover</h3>' + (other.length ? '<ul class="bf-rows">' + other.map(row).join("") + "</ul>" : '<div class="bf-empty-row">You have joined every community.</div>');
  }
  async function listFriends() {
    const d = await API.getFriends();
    const incoming = d.requests.filter(r => r.dir === "in"), outgoing = d.requests.filter(r => r.dir === "out");
    let h = '<form class="bf-searchrow" data-form="usersearch"><input class="bf-input" type="search" name="q" placeholder="Search by @username..." aria-label="Search by username" value="' + esc(S.searchQ) + '" autocomplete="off"><button type="submit" class="bf-btn">Search</button></form>';
    if (S.search) {
      h += '<div class="bf-results" aria-live="polite">' + (S.search.length ? S.search.map(u => '<div class="bf-res"><span class="bf-row-l"><span class="bf-row-t">' + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + "</span></span>" +
        (u.relation === "none" ? btn("sendreq", "Send Friend Request", "bf-btn-sm bf-btn-gold", ' data-u="' + esc(u.username) + '"') : '<span class="bf-tag">' + ({ friend: "Friends", outgoing: "Request sent", incoming: "Wants to be friends", blocked: "Blocked" }[u.relation] || "") + "</span>") + "</div>").join("")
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
      return '<li class="bf-friend"><div class="bf-friend-r">' + av(u.name) + '<span class="bf-row-l"><span class="bf-row-t">' + dot(u) + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + '</span><span class="bf-row-p">' + esc(u.status) + "</span></span>" +
        '<span class="bf-friend-a">' + ibtn("fmsg", I.msg, "Message " + u.name, ' data-u="' + esc(u.username) + '"') + ibtn("fcall", I.call, "Call " + u.name, ' data-u="' + esc(u.username) + '"') + ibtn("fnote", I.note, "Shared note with " + u.name, ' data-u="' + esc(u.username) + '"') +
        ibtn("fmenu", I.more, "More for " + u.name, ' data-u="' + esc(u.username) + '" aria-expanded="' + menuOpen + '"', menuOpen ? "on" : "") + "</span></div>" +
        (menuOpen ? '<div class="bf-inline">' + btn("fremove", "Remove Friend", "bf-btn-sm", ' data-u="' + esc(u.username) + '"') + btn("fblock", "Block User", "bf-btn-sm bf-btn-crimsonline", ' data-u="' + esc(u.username) + '"') + btn("fmenu", "Cancel", "bf-btn-sm bf-btn-quiet", ' data-u="' + esc(u.username) + '"') + "</div>" : "") + "</li>";
    }).join("") + "</ul>" : '<div class="bf-empty-row">Search above to add your first friend.</div>';
    return h;
  }
  async function listNotes() {
    const ns = await API.getNotes();
    return '<div class="bf-actrow bf-actrow-1">' + btn("newnote", "+ New Shared Note") + "</div>" + flashRow("notes") +
      (ns.length ? '<ul class="bf-rows">' + ns.map(n => '<li><button type="button" class="bf-row" data-act="note" data-id="' + esc(n.id) + '" data-key="note:' + esc(n.id) + '"><span class="bf-row-l"><span class="bf-row-t bf-serif">' + esc(n.title) + "</span>" +
        '<span class="bf-row-s">' + (n.kind === "direct" ? "1-on-1 with " + esc((n.collaborators.find(c => c.username !== S.session.user.username) || {}).name || "") : "Group &middot; " + n.collaborators.length + " collaborators") + "</span>" +
        '<span class="bf-row-p">' + esc(n.preview || "Empty note") + '</span></span><span class="bf-row-r"><time>' + esc(ago(n.updated)) + "</time></span></button></li>").join("") + "</ul>"
        : '<div class="bf-empty-row">No shared notes yet.</div>');
  }
  async function listAccountSide() {
    if (!S.session.signedIn) return '<div class="bf-acc-side"><p class="bf-serif">You are not signed in.</p><p class="bf-muted">Log in or create an account in the panel to the right.</p></div>';
    const p = await API.getProfile();
    return '<div class="bf-acc-side"><div class="bf-row-t bf-serif bf-big">' + esc(p.name) + '</div><div class="bf-row-s">@' + esc(p.username) + '</div><div class="bf-row-p">' + esc(p.status) + "</div></div>" +
      '<ul class="bf-rows"><li><button type="button" class="bf-row" data-act="jump" data-to="bf-acc-id"><span class="bf-row-l"><span class="bf-row-t">Identity</span></span>' + I.chev + "</button></li>" +
      '<li><button type="button" class="bf-row" data-act="jump" data-to="bf-acc-priv"><span class="bf-row-l"><span class="bf-row-t">Presence &amp; Privacy</span></span>' + I.chev + "</button></li>" +
      '<li><button type="button" class="bf-row" data-act="jump" data-to="bf-acc-demo"><span class="bf-row-l"><span class="bf-row-t">Call Preview</span></span>' + I.chev + "</button></li></ul>";
  }

  async function accountForm() {
    if (!S.session.signedIn) {
      const mode = S.authMode || "login";
      return '<div class="bf-form bf-titlepage"><div class="bf-tp-kicker">Bibley</div><h2 class="bf-tp-title">Fellowship</h2><div class="bf-tp-rule"></div><p class="bf-tp-line">Read together. Pray together. Study together.</p>' +
        '<div class="bf-authtabs" role="tablist">' + '<button type="button" role="tab" data-act="authmode" data-m="login" class="' + (mode === "login" ? "on" : "") + '" aria-selected="' + (mode === "login") + '">Log In</button><button type="button" role="tab" data-act="authmode" data-m="register" class="' + (mode === "register" ? "on" : "") + '" aria-selected="' + (mode === "register") + '">Create Account</button></div>' +
        '<form data-form="' + mode + '" class="bf-fields">' +
        (mode === "register" ? field("Display Name", "name", "text", "", "name") : "") +
        field("@username", "username", "text", "", "username") +
        (mode === "register" ? field("Email", "email", "email", "", "email") : "") +
        field("Password", "password", "password", "", mode === "register" ? "new-password" : "current-password") +
        '<button type="submit" class="bf-btn bf-btn-gold bf-btn-block">' + (mode === "register" ? "Create Account" : "Log In") + "</button>" + flashRow("auth") +
        '<p class="bf-muted bf-small">Preview build: accounts are simulated on this device until the Fellowship server is connected.</p></form></div>';
    }
    const p = await API.getProfile();
    return '<form class="bf-form" data-form="profile"><section id="bf-acc-id" class="bf-fsec"><h3 class="bf-fh">Identity</h3>' +
      field("Display Name", "name", "text", p.name, "name", "bf-input-serif") + field("@username", "username", "text", p.username, "username") +
      field("Current Study Status", "status", "text", p.status, "off", "", "Reading through Isaiah") + "</section>" +
      '<section id="bf-acc-priv" class="bf-fsec"><h3 class="bf-fh">Presence &amp; Privacy</h3>' +
      check("showOnline", "Show Online Status", "Displays a small dot next to your name in friends lists.", p.showOnline) +
      check("allowCommunityDM", "Allow Direct Messages from Community Members", "Members of communities you joined can start a chat with you.", p.allowCommunityDM) +
      check("callsFriendsOnly", "Allow Voice Calls from Friends Only", "People who are not your friends cannot ring you.", p.callsFriendsOnly) + "</section>" +
      '<section class="bf-fsec bf-session"><div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Save Changes</button>' + btn("signout", "Sign Out") + "</div>" + flashRow("profile") + "</section>" +
      '<section id="bf-acc-demo" class="bf-fsec"><h3 class="bf-fh">Call Preview</h3><p class="bf-muted bf-small">Ring this device with a sample call to see how calls appear. No audio is sent.</p><div class="bf-btnrow">' +
      btn("demo-call", "Incoming 1-on-1 Call", "", ' data-kind="direct"') + btn("demo-call", "Incoming Group Call", "", ' data-kind="group"') + "</div><div class=\"bf-btnrow\">" + btn("demo-reset", "Reset Sample Data", "bf-btn-quiet") + "</div></section></form>";
  }
  function field(label, name, type, val, ac, cls, ph) {
    const id = "bf-f-" + name + "-" + Math.random().toString(36).slice(2, 6);
    return '<label class="bf-field" for="' + id + '"><span class="bf-label">' + esc(label) + '</span><input id="' + id + '" class="bf-input' + (cls ? " " + cls : "") + '" type="' + type + '" name="' + name + '" value="' + esc(val) + '" autocomplete="' + ac + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + (type !== "password" ? ' maxlength="120"' : "") + "></label>";
  }
  function check(name, label, hint, on) {
    return sw(' name="' + name + '"' + (on ? " checked" : ""), label, hint);
  }

  async function renderMain() {
    const v = S.view, my = ++genM;
    let out = "";
    try {
      if (!v) out = emptyMain();
      else if (v.type === "chat") out = await viewChat(v);
      else if (v.type === "newdm") out = await viewNewDM();
      else if (v.type === "newgroup") out = await viewNewGroup();
      else if (v.type === "community") out = await viewCommunity(v);
      else if (v.type === "note") out = await viewNote(v);
      else if (v.type === "newnote") out = await viewNewNote(v);
      else if (v.type === "call") out = viewCall();
      else if (v.type === "share") out = await viewShare(v);
      else if (v.type === "account") out = '<div class="bf-dbody bf-acc-main">' + await accountForm() + "</div>";
    } catch (e) { out = head("Fellowship", "") + '<div class="bf-dbody"><div class="bf-status bf-status-err">' + esc(errText(e)) + "</div></div>"; }
    if (my !== genM) return;
    main.innerHTML = out;
    main.dataset.view = v ? v.type : "";
    if (v && (v.type === "chat" || v.type === "community")) scrollStream();
    if (v && v.type === "chat") API.markChatRead(v.id).then(() => { if (S.tab === "chats") renderListSoft(); });
  }
  function renderListSoft() { const y = list.scrollTop; renderList().then(() => { list.scrollTop = y; }); }
  function emptyMain() {
    return '<div class="bf-blank"><div class="bf-tp-kicker">Bibley</div><h2 class="bf-tp-title">Fellowship</h2><div class="bf-tp-rule"></div><p class="bf-tp-line">' +
      esc({ chats: "Choose a conversation, or start a new one.", communities: "Choose a community to read its channels.", friends: "Message, call or share a note with a friend.", notes: "Choose a shared note to open it.", account: "" }[S.tab] || "") + "</p></div>";
  }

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
    const thread = '<div class="bf-thread">' + flashRow("chat") + stream(c.messages) + composer("chatsend", "Write a message") + "</div>";
    return head(c.title, sub, right) + '<div class="bf-split' + (info ? " bf-split-info" : "") + '">' + thread + info + "</div>";
  }
  async function viewNewDM() {
    const d = await API.getFriends();
    return head("New Direct Chat", "Choose a friend") + '<div class="bf-dbody"><ul class="bf-rows bf-rows-boxed">' + d.friends.map(u => '<li><button type="button" class="bf-row" data-act="fmsg" data-u="' + esc(u.username) + '"><span class="bf-row-l"><span class="bf-row-t">' + dot(u) + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + "</span></span>" + I.chev + "</button></li>").join("") + "</ul></div>";
  }
  async function viewNewGroup() {
    const d = await API.getFriends();
    return head("New Group Chat", "Name it and choose friends") + '<form class="bf-dbody bf-form" data-form="creategroup">' +
      field("Group Name", "name", "text", "", "off", "bf-input-serif", "Wednesday Men's Study") + field("Group Topic / Book (optional)", "topic", "text", "", "off", "", "Romans") +
      '<div class="bf-field"><span class="bf-label">Friends</span><div class="bf-checklist">' + d.friends.map(u => sw(' name="m" value="' + esc(u.username) + '"', u.name, "@" + u.username, "bf-check-row")).join("") + "</div></div>" +
      flashRow("newgroup") + '<div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Create Group</button>' + btn("back", "Cancel") + "</div></form>";
  }

  async function viewCommunity(v) {
    const k = await API.getCommunity(v.id);
    const chId = v.channel || (wide() ? k.channels[0] && k.channels[0].id : null);
    const right = k.joined ? btn("leavecom", "Leave", "", ' data-id="' + esc(k.id) + '"') : btn("joincom", "Join", "bf-btn-gold", ' data-id="' + esc(k.id) + '"');
    const chans = '<nav class="bf-chans" aria-label="Channels"><span class="bf-label">Channels</span><ul>' + k.channels.map(ch => '<li><button type="button" class="bf-chan' + (ch.id === chId ? " on" : "") + '" data-act="channel" data-id="' + esc(k.id) + '" data-ch="' + esc(ch.id) + '"' + (ch.id === chId ? ' aria-current="true"' : "") + '><span># ' + esc(ch.name) + "</span><small>" + esc(ch.topic) + "</small></button></li>").join("") + "</ul></nav>";
    let pane = "";
    if (chId) {
      const ch = await API.getChannel(k.id, chId);
      pane = '<div class="bf-thread"><div class="bf-chanh"><b># ' + esc(ch.name) + "</b><span>" + esc(ch.topic) + "</span></div>" + flashRow("channel") + stream(ch.messages, "No posts in this channel yet.") +
        (k.joined ? composer("chansend", "Post in #" + ch.name) : '<div class="bf-composer bf-joinrow"><span class="bf-muted">Join this community to post.</span>' + btn("joincom", "Join", "bf-btn-gold", ' data-id="' + esc(k.id) + '"') + "</div>") + "</div>";
    }
    const narrowCh = !wide() && v.channel;
    const sub = narrowCh ? esc(k.name) : k.members.toLocaleString() + " members" + (k.joined ? " &middot; Joined" : "");
    const body = narrowCh ? pane : wide() ? '<div class="bf-split bf-split-ch">' + chans + pane + "</div>" : '<div class="bf-dbody"><p class="bf-about">' + esc(k.about) + "</p>" + flashRow("community") + chans + "</div>";
    return head(narrowCh ? "# " + (k.channels.find(c => c.id === chId) || {}).name : k.name, sub, right) + (wide() ? '<p class="bf-about bf-about-w">' + esc(k.about) + "</p>" + flashRow("community") : "") + body;
  }

  async function viewNote(v) {
    const n = await API.getNote(v.id);
    const meId = S.session.user.username;
    const other = n.collaborators.find(c => c.username !== meId);
    const sub = n.kind === "direct" ? "1-on-1 with " + esc(other ? other.name : "") : "Group &middot; " + n.collaborators.length + " collaborators";
    const right = (n.chatId ? lbtn("chat", I.msg, "Open Chat", ' data-id="' + esc(n.chatId) + '"') : "") + lbtn("noteinfo", I.users, "Collaborators", ' aria-pressed="' + S.info + '"', S.info ? "on" : "");
    let info = "";
    if (S.info) {
      const fr = await API.getFriends(), can = fr.friends.filter(f => !n.collaborators.some(m => m.username === f.username));
      info = '<aside class="bf-sub" aria-label="Collaborators"><div class="bf-sub-h"><h3 class="bf-fh">Collaborators</h3>' + btn("noteinfo", "Close", "bf-btn-sm bf-btn-quiet") + "</div>" +
        '<div class="bf-sub-sec"><ul class="bf-mini">' + n.collaborators.map(m => '<li><span><b>' + esc(m.name) + '</b><small>@' + esc(m.username) + "</small></span>" + (m.username === meId ? "<em>You</em>" : btn("noteremove", "Remove", "bf-btn-sm bf-btn-quiet", ' data-id="' + esc(n.id) + '" data-u="' + esc(m.username) + '"')) + "</li>").join("") + "</ul></div>" +
        '<div class="bf-sub-sec"><span class="bf-label">Add Collaborator</span>' + (can.length ? '<ul class="bf-mini">' + can.map(f => '<li><span><b>' + esc(f.name) + '</b><small>@' + esc(f.username) + "</small></span>" + btn("noteadd", "Add", "bf-btn-sm", ' data-id="' + esc(n.id) + '" data-u="' + esc(f.username) + '"') + "</li>").join("") + "</ul>" : '<div class="bf-muted bf-small">Every friend is already a collaborator.</div>') + "</div>" +
        '<div class="bf-sub-sec">' + btn("notedelete", "Delete Note", "bf-btn-crimsonline bf-btn-block", ' data-id="' + esc(n.id) + '"') + "</div></aside>";
    }
    const editor = '<div class="bf-editor" data-id="' + esc(n.id) + '"><input class="bf-note-title" name="title" value="' + esc(n.title) + '" aria-label="Note title" maxlength="140">' +
      '<div class="bf-note-meta"><span>Last edited by ' + esc(n.updatedByUser.name) + " &middot; " + esc(stamp(n.updated)) + '</span><span class="bf-save" aria-live="polite">Saved</span></div>' +
      '<textarea class="bf-note-body" name="body" aria-label="Note text" placeholder="Write together. Everyone listed as a collaborator can edit.">' + esc(n.body) + "</textarea></div>";
    return head("Shared Note", sub, right) + '<div class="bf-split' + (info ? " bf-split-info" : "") + '">' + editor + info + "</div>";
  }
  async function viewNewNote(v) {
    const d = await API.getFriends(), pre = v.with || [];
    return head("New Shared Note", "One friend makes a 1-on-1 note; more makes a group note") + '<form class="bf-dbody bf-form" data-form="createnote">' +
      field("Note Title", "title", "text", v.title || "", "off", "bf-input-serif", "Romans 8 study notes") +
      '<div class="bf-field"><span class="bf-label">Share With</span><div class="bf-checklist">' + d.friends.map(u => sw(' name="m" value="' + esc(u.username) + '"' + (pre.includes(u.username) ? " checked" : ""), u.name, "@" + u.username, "bf-check-row")).join("") + "</div></div>" +
      flashRow("newnote") + '<div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Create Note</button>' + btn("back", "Cancel") + "</div></form>";
  }

  function viewCall() {
    const c = S.call;
    if (!c || c.phase !== "active") return head("Call Room", "") + '<div class="bf-dbody"><div class="bf-empty-row">There is no call right now.</div></div>';
    const tiles = c.people.map(p => '<div class="bf-tile' + (c.speaking === p.username ? " speaking" : "") + '" data-u="' + esc(p.username) + '">' + av(p.name, p.username === S.session.user.username) + '<div class="bf-tile-n">' + esc(p.name) + '</div><div class="bf-handle">@' + esc(p.username) + (p.username === S.session.user.username ? " &middot; You" : "") + '</div><div class="bf-tile-f"><span class="bf-role">' + esc(p.role) + '</span><span class="bf-tile-mic" aria-label="' + (isMuted(p) ? "Muted" : "Mic on") + '">' + (isMuted(p) ? I.micOff : I.mic) + "</span></div></div>").join("");
    let rows = "";
    if (c.addOpen) rows += '<div class="bf-callrow" aria-label="Add friend to call"><span class="bf-label">Add Friend to Call</span><div class="bf-callrow-list">' + (c.addable && c.addable.length ? c.addable.map(f => btn("calladd", esc(f.name), "bf-btn-sm", ' data-u="' + esc(f.username) + '"')).join("") : '<span class="bf-muted bf-small">Every friend is already in the call.</span>') + "</div></div>";
    if (c.syncOpen) rows += '<form class="bf-callrow bf-syncbar" data-form="syncpass"><span class="bf-label">Sync Scripture Passage</span><div class="bf-callrow-list"><input class="bf-input" name="ref" value="' + esc(currentRef()) + '" aria-label="Passage reference" placeholder="John 3:16"><button type="button" class="bf-btn bf-btn-sm" data-act="synccur">Current Passage</button><button type="submit" class="bf-btn bf-btn-sm bf-btn-gold">Send to All</button></div></form>';
    if (c.synced) rows += '<div class="bf-callrow bf-synced"><span class="bf-label">Passage shared with everyone</span><button type="button" class="bf-link bf-serif" data-act="goverse" data-b="' + c.synced.b + '" data-c="' + c.synced.c + '">' + esc(c.synced.ref) + "</button></div>";
    rows += micRow();
    rows += flashRow("call");
    return '<div class="bf-dh">' + backBtn() + '<div class="bf-dh-t"><h2 class="bf-h">' + esc(c.title) + '</h2><div class="bf-dh-s"><span class="bf-timer">' + mmss(Date.now() - c.startedAt) + "</span> &middot; " + c.people.length + " participants</div></div><div class=\"bf-dh-r\">" + lbtn("callmin", I.minimize, "Minimize to Top Bar") + "</div></div>" +
      '<div class="bf-dbody bf-room"><div class="bf-tiles">' + tiles + "</div>" + rows + "</div>" +
      '<div class="bf-ctrl">' + lbtn("callmute", c.muted ? I.micOff : I.mic, c.muted ? "Unmute Mic" : "Mute Mic", "", c.muted ? "on" : "") + lbtn("callout", I.speaker, c.output === "speaker" ? "Speaker" : "Earpiece") +
      lbtn("calladdopen", I.addUser, "Add Friend to Call", "", c.addOpen ? "on" : "") + lbtn("syncopen", I.book, "Sync Scripture Passage", "", c.syncOpen ? "on" : "") + sw(' data-clean="1"' + (c.clean ? " checked" : ""), "Clean my voice", "", "bf-cleantoggle") + lbtn("callend", I.end, "End Call", "", "bf-end") + "</div>";
  }
  function micRow() {
    const m = MIC;
    let st;
    if (m.state === "on") st = m.vc && m.vc.cleaned ? (S.call.clean ? "voiceclean " + window.BibleyVoiceClean.version + " is cleaning your voice (" + Math.round(m.vc.latency / m.vc.sampleRate * 1000) + " ms delay)." : "Cleaner bypassed. You hear the raw microphone level below.") : "Raw microphone audio. " + (m.why ? "The cleaner could not start (" + m.why + ")." : "");
    else if (m.state === "asking") st = "Waiting for microphone permission...";
    else if (m.state === "denied") st = "Microphone is not available: " + m.why;
    else st = "Allow the microphone to check your level. Calls in this preview send no audio.";
    return '<div class="bf-callrow bf-microw"><span class="bf-label">Your Microphone</span>' +
      '<div class="bf-meter"><span>Input</span><i><b data-meter="in"></b></i></div><div class="bf-meter"><span>' + (S.call.clean ? "Cleaned" : "Sent") + '</span><i><b data-meter="out" class="bf-meter-gold"></b></i></div>' +
      '<div class="bf-callrow-list"><span class="bf-muted bf-small bf-micst">' + esc(st) + "</span>" + (m.state === "on" || m.state === "asking" ? "" : btn("micstart", "Test My Microphone", "bf-btn-sm")) + "</div></div>";
  }
  const MIC = { state: "off", raw: null, vc: null, why: "", raf: 0 };
  async function micStart() {
    if (MIC.state === "on" || MIC.state === "asking") return;
    MIC.state = "asking"; if (S.view && S.view.type === "call") renderMain();
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("this browser cannot use the microphone");
      const raw = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
      if (!S.call) { raw.getTracks().forEach(t => t.stop()); MIC.state = "off"; return; }
      MIC.raw = raw;
      const VC = window.BibleyVoiceClean;
      MIC.vc = VC ? await VC.wrap(raw, { force: true }) : null;
      if (!S.call) { micStop(); return; }
      if (MIC.vc && MIC.vc.cleaned) MIC.vc.setBypass(!S.call.clean); else MIC.why = MIC.vc && MIC.vc.error || "voiceclean is not loaded";
      raw.getAudioTracks().forEach(t => { t.enabled = !S.call.muted; });
      MIC.state = "on";
      meterLoop();
    } catch (e) { MIC.state = "denied"; MIC.why = (e && (e.name === "NotAllowedError" ? "permission was not given" : e.message)) || "unknown error"; }
    if (S.view && S.view.type === "call") renderMain();
  }
  function micStop() {
    cancelAnimationFrame(MIC.raf);
    try { if (MIC.vc) MIC.vc.stop(); } catch (e) {}
    try { if (MIC.raw) MIC.raw.getTracks().forEach(t => t.stop()); } catch (e) {}
    MIC.state = "off"; MIC.raw = null; MIC.vc = null; MIC.why = "";
  }
  function meterLoop() {
    cancelAnimationFrame(MIC.raf);
    let an = null, buf = null, ac = null;
    if (!(MIC.vc && MIC.vc.cleaned) && MIC.raw) { try { const AC = window.AudioContext || window.webkitAudioContext; ac = MIC.ac = new AC(); const src = ac.createMediaStreamSource(MIC.raw); an = ac.createAnalyser(); an.fftSize = 1024; src.connect(an); buf = new Float32Array(an.fftSize); } catch (e) { an = null; } }
    const f = () => {
      if (MIC.state !== "on") { if (ac) { try { ac.close(); } catch (e) {} } return; }
      let a = 0, b = 0;
      if (MIC.vc && MIC.vc.cleaned) { a = MIC.vc.level("in"); b = MIC.vc.level("out"); }
      else if (an) { an.getFloatTimeDomainData(buf); let x = 0; for (let i = 0; i < buf.length; i++) x += buf[i] * buf[i]; a = b = Math.sqrt(x / buf.length); }
      if (S.call && S.call.muted) b = 0;
      const pct = v => Math.min(100, Math.round(Math.sqrt(v) * 160)) + "%";
      document.querySelectorAll('.bf-meter b[data-meter="in"]').forEach(e => { e.style.width = pct(a); });
      document.querySelectorAll('.bf-meter b[data-meter="out"]').forEach(e => { e.style.width = pct(b); });
      MIC.raf = requestAnimationFrame(f);
    };
    f();
  }
  const isMuted = p => S.call && p.username === S.session.user.username ? S.call.muted : !!p.muted;

  async function viewShare(v) {
    const t = await API.shareTargets(), vs = v.verse, sel = S.share && S.share.sel;
    const opt = (type, id, title, sub) => { const val = type + "|" + id; return '<label class="bf-check bf-check-row bf-radio"><input type="radio" name="target" value="' + esc(val) + '"' + (sel === val ? " checked" : "") + '><span class="bf-check-t"><span>' + esc(title) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span></label>"; };
    const grp = (title, items) => '<div class="bf-field"><span class="bf-label">' + title + '</span><div class="bf-checklist bf-checklist-flat">' + (items.length ? items.join("") : '<div class="bf-empty-row">None yet.</div>') + "</div></div>";
    const done = S.share && S.share.done;
    return head("Share to Fellowship", esc(vs.ref)) + '<form class="bf-dbody bf-form" data-form="share">' + verseBlock(Object.assign({}, vs, { b: null })) +
      '<label class="bf-field"><span class="bf-label">Add a message (optional)</span><input class="bf-input" name="text" maxlength="500" autocomplete="off" placeholder="Thought this would encourage you."></label>' +
      grp("Friend", t.friends.map(u => opt("friend", u.username, u.name, "@" + u.username))) +
      grp("Group Chat", t.groups.map(g => opt("group", g.id, g.name, g.memberCount + " members"))) +
      grp("Community Channel", t.channels.map(c => opt("channel", c.id, "# " + c.name, c.community))) +
      grp("Shared Note", t.notes.map(n => opt("note", n.id, n.title, n.kind === "direct" ? "1-on-1 note" : "Group note"))) +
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
    const c = S.call, me = S.session && S.session.user ? S.session.user.username : "";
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
      bar.innerHTML = '<div class="bf-cb-l"><span class="bf-timer">' + mmss(Date.now() - c.startedAt) + '</span><span class="bf-cb-title">' + esc(c.title) + '</span><span class="bf-speaking" aria-live="off">' + (sp ? "Speaking: @" + esc(sp.username) : "Connected") + "</span></div>" +
        '<div class="bf-cb-r">' + ibtn("callmute", c.muted ? I.micOff : I.mic, c.muted ? "Unmute" : "Mute", "", c.muted ? "on" : "") + ibtn("callout", I.speaker, c.output === "speaker" ? "Speaker on" : "Speaker", "", c.output === "speaker" ? "on" : "") +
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
      const me = S.session.user.username, pool = c.people.filter(p => p.username !== me || !c.muted);
      const r = Math.random(); c.speaking = r < 0.2 ? null : (pool[Math.floor(Math.random() * pool.length)] || {}).username || null;
      document.querySelectorAll(".bf-tile").forEach(t => t.classList.toggle("speaking", t.dataset.u === c.speaking));
      const sp = bar && bar.querySelector(".bf-speaking"); if (sp) sp.textContent = c.speaking ? "Speaking: @" + c.speaking : "Connected";
    }, 2200);
  }
  function setCall(call, phase) {
    if (!call) { micStop(); S.call = null; clearInterval(tick); clearInterval(speakT); renderBar(); if (S.view && S.view.type === "call") { S.view = null; if (wide()) renderMain(); else { S.mdetail = false; place(); } } return; }
    const prev = S.call && S.call.id === call.id ? S.call : {};
    S.call = Object.assign({ clean: !window.BibleyVoiceClean || window.BibleyVoiceClean.enabled(), muted: false, output: "earpiece", expanded: false, addOpen: false, syncOpen: false, synced: null, speaking: null }, prev, call, { phase });
    if (!S.call.startedAt) S.call.startedAt = Date.now();
    renderBar(); startTimers();
    if (phase === "active" && MIC.state === "off") micStart();
    if (S.view && S.view.type === "call") renderMain();
  }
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
    if (S.call) { flash("call", "End the current call before starting another.", "err"); return; }
    try { const c = await API.startCall(target); setCall(c, "active"); expandCall(); }
    catch (e) { flash("friends", errText(e), "err"); renderList(); }
  }

  async function onSubmit(e) {
    const f = e.target.closest("form[data-form]"); if (!f) return;
    e.preventDefault();
    const k = f.dataset.form, fd = new FormData(f), val = n => String(fd.get(n) || "").trim();
    const busy = f.querySelector('button[type="submit"]'); if (busy) busy.disabled = true;
    try {
      if (k === "login" || k === "register") {
        try {
          S.session = k === "login" ? await API.login({ username: val("username"), password: String(fd.get("password") || "") }) : await API.register({ name: val("name"), username: val("username"), email: val("email"), password: String(fd.get("password") || "") });
          flash("auth", null); flash("profile", "Signed in as @" + S.session.user.username + ".");
          S.tab = "account"; setTab("account");
        } catch (err) { flash("auth", errText(err), "err"); refreshAccount(); }
      } else if (k === "profile") {
        try {
          await API.saveProfile({ name: val("name"), username: val("username"), status: val("status"), showOnline: !!fd.get("showOnline"), allowCommunityDM: !!fd.get("allowCommunityDM"), callsFriendsOnly: !!fd.get("callsFriendsOnly") });
          S.session = await API.session(); flash("profile", "Changes saved.");
        } catch (err) { flash("profile", errText(err), "err"); }
        refreshAccount();
      } else if (k === "usersearch") {
        S.searchQ = val("q"); S.search = S.searchQ ? await API.searchUsers(S.searchQ) : null; flash("friends", null); renderList();
      } else if (k === "chatsend") {
        const text = val("text"); if (!text) return;
        await API.sendMessage(S.view.id, { text }); flash("chat", null); await renderMain(); renderListSoft();
        const inp = main.querySelector(".bf-composer input"); if (inp && wide()) inp.focus();
      } else if (k === "chansend") {
        const text = val("text"); if (!text) return;
        const v = S.view, chId = v.channel || main.querySelector(".bf-chan.on") && main.querySelector(".bf-chan.on").dataset.ch;
        try { await API.postToChannel(v.id, chId, { text }); flash("channel", null); } catch (err) { flash("channel", errText(err), "err"); }
        await renderMain();
      } else if (k === "creategroup") {
        try { const r = await API.createGroupChat({ name: val("name"), topic: val("topic"), members: fd.getAll("m") }); flash("newgroup", null); S.tab = "chats"; setTab("chats", true); showView({ type: "chat", id: r.id }); }
        catch (err) { flash("newgroup", errText(err), "err"); renderMain(); }
      } else if (k === "createnote") {
        const m = fd.getAll("m");
        if (!m.length) { flash("newnote", "Choose at least one friend to share with.", "err"); renderMain(); return; }
        const n = await API.createNote({ title: val("title"), members: m, chatId: S.view.chatId || null }); flash("newnote", null);
        S.tab = "notes"; setTab("notes", true); showView({ type: "note", id: n.id });
      } else if (k === "syncpass") {
        await syncPassage(val("ref"));
      }
    } finally { if (busy && busy.isConnected) busy.disabled = false; }
  }
  function refreshAccount() { if (S.tab === "account") renderList(); if (S.view && S.view.type === "account") renderMain(); }
  async function syncPassage(ref) {
    const p = parseRef(ref);
    if (!p) { flash("call", "Type a passage such as John 3:16.", "err"); renderMain(); return; }
    await API.syncPassage(S.call.id, p); S.call.synced = p; S.call.syncOpen = false; flash("call", null); renderMain();
  }
  function onInput(e) {
    const ed = e.target.closest(".bf-editor"); if (!ed) return;
    const st = ed.querySelector(".bf-save"); if (st) st.textContent = "Editing...";
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      const id = ed.dataset.id, title = ed.querySelector(".bf-note-title").value, body = ed.querySelector(".bf-note-body").value;
      if (st) st.textContent = "Saving...";
      try { await API.saveNote(id, { title, body }); if (st && st.isConnected) st.textContent = "Saved"; if (S.tab === "notes") renderListSoft(); }
      catch (err) { if (st && st.isConnected) st.textContent = "Not saved: " + errText(err); }
    }, 700);
  }
  function onChange(e) {
    const cl = e.target.closest("input[data-clean]");
    if (cl && S.call) { S.call.clean = cl.checked; if (MIC.vc && MIC.vc.cleaned) MIC.vc.setBypass(!cl.checked); const lab = main.querySelector('.bf-meter b[data-meter="out"]'); if (lab) lab.parentNode.previousSibling.textContent = cl.checked ? "Cleaned" : "Sent"; const st = main.querySelector(".bf-micst"); if (st && MIC.state === "on" && MIC.vc && MIC.vc.cleaned) st.textContent = cl.checked ? "voiceclean " + window.BibleyVoiceClean.version + " is cleaning your voice (" + Math.round(MIC.vc.latency / MIC.vc.sampleRate * 1000) + " ms delay)." : "Cleaner bypassed. You hear the raw microphone level below."; return; }
    const r = e.target.closest('input[name="target"]'); if (r) { S.share = Object.assign(S.share || {}, { sel: r.value, done: null }); flash("share", null); const fr = main.querySelector(".bf-ctrl-share .bf-status"); if (fr) fr.remove(); }
  }

  async function onClick(e) {
    const tab = e.target.closest("[data-tab]");
    if (tab && root && root.contains(tab)) { setTab(tab.dataset.tab); return; }
    const b = e.target.closest("[data-act]"); if (!b) return;
    const a = b.dataset.act, id = b.dataset.id, u = b.dataset.u;
    switch (a) {
      case "close": close(); break;
      case "back": goBack(); break;
      case "tab-account": setTab("account"); if (wide()) showView({ type: "account" }); break;
      case "authmode": S.authMode = b.dataset.m; flash("auth", null); refreshAccount(); break;
      case "signout": await API.logout(); S.session = { signedIn: false }; if (S.call) { await API.endCall(S.call.id); setCall(null); } flash("profile", null); S.view = null; setTab("account"); if (wide()) showView({ type: "account" }); break;
      case "jump": { const t = main.querySelector("#" + b.dataset.to); if (t) t.scrollIntoView({ block: "start", behavior: "smooth" }); break; }
      case "demo-call": { if (S.call) { flash("profile", "End the current call first.", "err"); refreshAccount(); break; } const c = await API.simulateIncomingCall(b.dataset.kind); setCall(c, "incoming"); break; }
      case "demo-reset": await API.reset(); S.session = await API.session(); S.view = null; flash("profile", "Sample data restored."); setTab("account"); if (wide()) showView({ type: "account" }); break;
      case "newdm": showView({ type: "newdm" }); break;
      case "newgroup": flash("newgroup", null); showView({ type: "newgroup" }); break;
      case "chat": S.info = false; if (S.tab !== "chats") setTab("chats", true); showView({ type: "chat", id }); break;
      case "groupinfo": S.info = !S.info; renderMain(); break;
      case "groupadd": await API.addGroupMember(id, u); flash("group", "Added to the group."); renderMain(); renderListSoft(); break;
      case "leavegroup": await API.leaveGroup(id); flash("group", null); S.view = null; setTab("chats"); break;
      case "callchat": { const c = await API.getChat(id); startCall(c.kind === "group" ? { type: "group", id } : { type: "friend", id: c.username }); break; }
      case "chatnote": { const r = await API.noteForChat(id); S.tab = "notes"; setTab("notes", true); S.info = false; showView({ type: "note", id: r.id }); break; }
      case "community": if (S.tab !== "communities") setTab("communities", true); showView({ type: "community", id }); break;
      case "channel": S.view = { type: "community", id, channel: b.dataset.ch }; if (!wide()) S.mdetail = true; place(); renderMain(); break;
      case "joincom": await API.joinCommunity(id); flash("community", "You joined this community."); renderMain(); renderListSoft(); break;
      case "leavecom": await API.leaveCommunity(id); flash("community", "You left this community. You can still read it."); renderMain(); renderListSoft(); break;
      case "note": S.info = false; if (S.tab !== "notes") setTab("notes", true); showView({ type: "note", id }); break;
      case "newnote": flash("newnote", null); showView({ type: "newnote" }); break;
      case "noteinfo": S.info = !S.info; renderMain(); break;
      case "noteadd": await API.addNoteCollaborator(id, u); renderMain(); renderListSoft(); break;
      case "noteremove": await API.removeNoteCollaborator(id, u); renderMain(); renderListSoft(); break;
      case "notedelete": await API.deleteNote(id); flash("notes", "Note deleted."); S.view = null; setTab("notes"); break;
      case "togglepending": S.pendingOpen = !S.pendingOpen; renderList(); break;
      case "sendreq": await API.sendFriendRequest(u); S.search = await API.searchUsers(S.searchQ); flash("friends", "Friend request sent to @" + u + "."); renderList(); break;
      case "acceptreq": await API.acceptFriendRequest(id); flash("friends", "Friend request accepted."); renderList(); break;
      case "declinereq": await API.declineFriendRequest(id); flash("friends", "Request declined."); renderList(); break;
      case "cancelreq": await API.cancelFriendRequest(id); flash("friends", "Request cancelled."); renderList(); break;
      case "fmenu": S.friendsOpenMenu = S.friendsOpenMenu === u ? null : u; renderListSoft(); break;
      case "fremove": await API.removeFriend(u); S.friendsOpenMenu = null; flash("friends", "@" + u + " was removed from your friends."); renderList(); break;
      case "fblock": await API.blockUser(u); S.friendsOpenMenu = null; flash("friends", "@" + u + " is blocked."); renderList(); break;
      case "fmsg": { const r = await API.openDirectChat(u); S.tab = "chats"; setTab("chats", true); S.info = false; showView({ type: "chat", id: r.id }); break; }
      case "fcall": startCall({ type: "friend", id: u }); break;
      case "fnote": { const r = await API.noteForFriend(u); S.tab = "notes"; setTab("notes", true); S.info = false; showView({ type: "note", id: r.id }); break; }
      case "goverse": goVerse(+b.dataset.b, +b.dataset.c); break;
      case "callaccept": { const c = await API.acceptCall(S.call.id); setCall(c, "active"); break; }
      case "calldecline": await API.declineCall(S.call.id); setCall(null); break;
      case "callend": await API.endCall(S.call.id); flash("call", null); setCall(null); break;
      case "micstart": micStart(); break;
      case "callmute": S.call.muted = !S.call.muted; if (MIC.raw) MIC.raw.getAudioTracks().forEach(t => { t.enabled = !S.call.muted; }); await API.setMuted(S.call.id, S.call.muted); renderBar(); if (S.view && S.view.type === "call") renderMain(); break;
      case "callout": S.call.output = S.call.output === "speaker" ? "earpiece" : "speaker"; await API.setAudioOutput(S.call.id, S.call.output); renderBar(); if (S.view && S.view.type === "call") renderMain(); break;
      case "callexpand": expandCall(); break;
      case "callmin": minimizeCall(); break;
      case "calladdopen": { S.call.addOpen = !S.call.addOpen; if (S.call.addOpen) { const fr = await API.getFriends(); S.call.addable = fr.friends.filter(f => !S.call.people.some(p => p.username === f.username)); } renderMain(); break; }
      case "calladd": { const c = await API.addToCall(S.call.id, u); S.call.people = c.people; S.call.participants = c.participants; S.call.addable = (S.call.addable || []).filter(f => f.username !== u); flash("call", "Ringing @" + u + "."); renderMain(); break; }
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
    if (wide()) showView(defaultView()); else { S.view = null; S.mdetail = false; place(); markActive(); }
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
    if (!S.session.signedIn) { setTab("account"); if (wide()) showView({ type: "account" }); flash("auth", "Sign in to share " + verse.ref + ".", "err"); refreshAccount(); return; }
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
  API.activeCall().then(c => { if (c) API.session().then(s => { S.session = s; if (s.signedIn) setCall(c, c.state === "incoming" ? "incoming" : "active"); }); }).catch(() => {});

  window.BibleyFellowship = { open, close, toggle, isOpen: () => S.open, shareVerse, icon: SHARE_IC, _state: S };
})();
