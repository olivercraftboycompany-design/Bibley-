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
  // 10.11.6 the Fellowship chat bubble: a solid rounded blob with a small round tail over its bottom-right corner (like a "Q").
  // Filled with currentColor; bubble(s, true) cuts a plus out of the body (New Message). Body and tail are both wound clockwise so their overlap stays filled (nonzero); the plus is wound the other way, so it is a hole.
  const BUBBLE_D = "M9 3.2h3.6a7 7 0 0 1 7 7V12a7 7 0 0 1-7 7H9a7 7 0 0 1-7-7v-1.8a7 7 0 0 1 7-7z M13.7 16.9a4.1 4.1 0 1 1 8.2 0a4.1 4.1 0 1 1-8.2 0z";
  const BUBBLE_PLUS = "M9.85 10.15 7.2 10.15 7.2 12.05 9.85 12.05 9.85 14.7 11.75 14.7 11.75 12.05 14.4 12.05 14.4 10.15 11.75 10.15 11.75 7.5 9.85 7.5z";
  const bubble = (s, plus, cls) => '<svg class="' + (cls || "bf-ic") + ' bf-bubble" viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" aria-hidden="true" fill="currentColor" stroke="none"><path d="' + BUBBLE_D + (plus ? " " + BUBBLE_PLUS : "") + '"/></svg>';
  const svf = (d, s) => '<svg class="bf-ic" viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" aria-hidden="true" fill="currentColor" stroke="none">' + d + "</svg>";
  const I = {
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    rings: bubble(20),
    msg: bubble(20),
    msgL: bubble(24),
    msgPlus: bubble(20, true),
    call: sv('<path d="M5 4h4l1.5 4.5-2.3 1.4a11 11 0 0 0 5.9 5.9l1.4-2.3L20 15v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>'),
    callL: sv('<path d="M5 4h4l1.5 4.5-2.3 1.4a11 11 0 0 0 5.9 5.9l1.4-2.3L20 15v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>', 24),
    note: sv('<path d="M5 3.5h10l4 4v13H5z"/><path d="M15 3.5v4h4M8 11h8M8 14.5h8M8 18h5"/>'),
    noteL: sv('<path d="M5 3.5h10l4 4v13H5z"/><path d="M15 3.5v4h4M8 11h8M8 14.5h8M8 18h5"/>', 22),
    more: sv('<circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>'),
    info: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 10.5V17M12 7v.01"/>'),
    mic: sv('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'),
    micOff: sv('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7M4 4l16 16"/>'),
    cam: sv('<rect x="3" y="6.5" width="12.5" height="11" rx="2"/><path d="M15.5 10.5l5-3v9l-5-3z"/>'),
    camOff: sv('<rect x="3" y="6.5" width="12.5" height="11" rx="2"/><path d="M15.5 10.5l5-3v9l-5-3zM3 3l18 18"/>'),
    screen: sv('<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20M12 13.5V8.5M9.5 11L12 8.5l2.5 2.5"/>'),
    speaker: sv('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    expand: sv('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    minimize: sv('<path d="M4 8h16M8 4v4M16 4v4"/><rect x="4" y="11" width="16" height="9" rx="2"/>'),
    end: sv('<path d="M3.5 14.5c5-4.5 12-4.5 17 0l-2.5 2.5-3-1.5v-2.5a9 9 0 0 0-6 0v2.5l-3 1.5z"/>'),
    endL: sv('<path d="M3.5 14.5c5-4.5 12-4.5 17 0l-2.5 2.5-3-1.5v-2.5a9 9 0 0 0-6 0v2.5l-3 1.5z"/>', 26),
    acceptL: sv('<path d="M5 4h4l1.5 4.5-2.3 1.4a11 11 0 0 0 5.9 5.9l1.4-2.3L20 15v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>', 26),
    addUser: sv('<circle cx="9" cy="8" r="4"/><path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M18 8v6M15 11h6"/>'),
    addUserL: sv('<circle cx="9" cy="8" r="4"/><path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M18 8v6M15 11h6"/>', 21),
    book: sv('<path d="M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z"/><path d="M12 6.5v14"/>'),
    bookL: sv('<path d="M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z"/><path d="M12 6.5v14"/>', 22),
    chev: sv('<path d="M9 6l6 6-6 6"/>', 14),
    chevDown: sv('<path d="M6 9l6 6 6-6"/>', 14),
    back: sv('<path d="M15 6l-6 6 6 6"/>', 16),
    users: sv('<circle cx="7.5" cy="8" r="3.5"/><path d="M2.5 20c.4-3.2 2.6-5 5-5s4.6 1.8 5 5M15 6h6M15 10h6M15 14h5"/>'),
    friendsL: sv('<circle cx="9" cy="8.5" r="3.5"/><path d="M3 20c.5-3.3 2.8-5.2 6-5.2s5.5 1.9 6 5.2"/><path d="M15.5 5.2a3.4 3.4 0 0 1 0 6.6M17.5 14.9c1.9.6 3.2 2.3 3.5 5.1"/>', 22),
    share: sv('<path d="M12 4v11M7.5 8.5L12 4l4.5 4.5M5 13v7h14v-7"/>'),
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', 19),
    plus: sv('<path d="M12 5v14M5 12h14"/>', 20),
    plusL: sv('<path d="M12 5v14M5 12h14"/>', 24),
    compassL: sv('<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>', 23),
    gear: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>', 19),
    hash: sv('<path d="M9.5 4l-2 16M16.5 4l-2 16M4.5 9h16M3.5 15h16"/>', 18),
    link: sv('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>'),
    globe: sv('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5z"/>'),
    lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
    x: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
    shield: sv('<path d="M12 3.5l7 3v5.5c0 4.3-3 7.6-7 8.5-4-.9-7-4.2-7-8.5V6.5z"/>'),
    user: sv('<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c.6-4 3.6-6.3 7.5-6.3s6.9 2.3 7.5 6.3"/>'),
    bell: sv('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    out: sv('<path d="M14 4.5h5.5v15H14M10 8l-4 4 4 4M6 12h10"/>'),
    // 10.11.6 call bar icons (24 px)
    micC: sv('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>', 24),
    micOffC: sv('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/><path class="bf-slash" d="M4 3.5l16 17"/>', 24),
    deaf: sv('<path d="M4 15v-2.5a8 8 0 0 1 16 0V15"/><rect x="3.5" y="14" width="4" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4" height="6.5" rx="1.6"/>', 24),
    deafOff: sv('<path d="M4 15v-2.5a8 8 0 0 1 16 0V15"/><rect x="3.5" y="14" width="4" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4" height="6.5" rx="1.6"/><path class="bf-slash" d="M3.5 3.5l17 17"/>', 24),
    deafS: sv('<path d="M4 15v-2.5a8 8 0 0 1 16 0V15"/><rect x="3.5" y="14" width="4" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4" height="6.5" rx="1.6"/><path class="bf-slash" d="M3.5 3.5l17 17"/>', 16),
    camC: sv('<rect x="3" y="6.5" width="12.5" height="11" rx="2"/><path d="M15.5 10.5l5-3v9l-5-3z"/>', 24),
    camOffC: sv('<rect x="3" y="6.5" width="12.5" height="11" rx="2"/><path d="M15.5 10.5l5-3v9l-5-3z"/><path class="bf-slash" d="M3 3l18 18"/>', 24),
    screenC: sv('<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20M12 13.5V8.5M9.5 11L12 8.5l2.5 2.5"/>', 24),
    speakerC: sv('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>', 24),
    addUserC: sv('<circle cx="9" cy="8" r="4"/><path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M18 8v6M15 11h6"/>', 24),
    bookC: sv('<path d="M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z"/><path d="M12 6.5v14"/>', 24),
    clean: sv('<path d="M3 12h1.5M6.5 9v6M9.5 6.5v11M12.5 10v4"/><path d="M18 3.5l1 2.6 2.5 1-2.5 1-1 2.6-1-2.6-2.5-1 2.5-1zM17 14.5l.7 1.7 1.8.8-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.8z" fill="currentColor"/>', 24),
    hang: svf('<path d="M2.6 14.2c5.2-5.1 13.6-5.1 18.8 0 .5.5.5 1.2.1 1.7l-1.8 2a1.2 1.2 0 0 1-1.5.2l-2.6-1.4a1.2 1.2 0 0 1-.6-1.2l.3-2a11 11 0 0 0-6.6 0l.3 2a1.2 1.2 0 0 1-.6 1.2l-2.6 1.4a1.2 1.2 0 0 1-1.5-.2l-1.8-2c-.4-.5-.4-1.2.1-1.7z"/>', 26),
    phoneF: svf('<path d="M6.6 3.5c.5-.3 1.2-.2 1.6.3l2.1 2.7c.4.5.4 1.2 0 1.7L9 9.7a.9.9 0 0 0-.1 1 12.6 12.6 0 0 0 4.4 4.4.9.9 0 0 0 1-.1l1.5-1.3c.5-.4 1.2-.4 1.7 0l2.7 2.1c.5.4.6 1.1.3 1.6l-1.2 2c-.6 1-1.8 1.5-3 1.2C9.7 19.3 4.7 14.3 3.4 8.6c-.3-1.2.2-2.4 1.2-3z"/>', 26),
    sendC: svf('<path d="M3.4 3.9a.8.8 0 0 1 1-.9l16.4 8.2a.9.9 0 0 1 0 1.6L4.4 21a.8.8 0 0 1-1-.9l1.5-6.6 8.3-1.5-8.3-1.5z"/>', 22),
    searchC: sv('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', 22),
    // 10.11.7 floating call bar
    moreC: svf('<circle cx="5.5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18.5" cy="12" r="2"/>', 24),
    noteC: sv('<path d="M6 3.5h10.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6z"/><path d="M6 3.5v17M9.5 8h5.5M9.5 11.5h5.5M9.5 15h3.5"/>', 24),
    noteS: sv('<path d="M6 3.5h10.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6z"/><path d="M6 3.5v17M9.5 8h5.5M9.5 11.5h5.5M9.5 15h3.5"/>', 20)
  };
  const SHARE_IC = bubble(20, false, "ui-ic");

  const mq = window.matchMedia ? matchMedia("(min-width: 960px)") : null;
  const wide = () => mq ? mq.matches : window.innerWidth >= 960;
  // 10.11: Discord-style sections. Old tab names (chats, communities, friends, notes, account) still open the matching section.
  const SEC_OF = { chats: "home", home: "home", communities: "discover", discover: "discover", friends: "friends", notes: "notes", account: "settings", settings: "settings" };
  const K_ON = "bibley_fellowship_v1", K_CACHE = "bibley_fs_cache_v1", K_SEEN = "bibley_fs_seen_v1", K_PREF = "bibley_fs_prefs_v1";
  const S = { open: false, sec: "home", server: null, view: null, mdetail: false, info: false, session: null, friendsOpenMenu: null, friendsFilter: "all", search: null, searchQ: "",
    dmQ: "", dmSearch: false, pubQ: "", menu: null, flash: {}, call: null, share: null, note: null, badges: { chats: 0, friends: 0 }, imported: false, acct: null, offline: false, mkeys: null, lastCh: {} };
  let root = null, rail = null, side = null, sideHead = null, list = null, meBar = null, main = null, bar = null, ring = null;
  let tick = 0, speakT = 0, saveT = 0, genM = 0;

  let toastRegion;
  function toast(msg) {
    if (!toastRegion) {
      toastRegion = document.createElement("div");
      toastRegion.className = "bf-toast-region";
      toastRegion.setAttribute("aria-live", "polite");
      toastRegion.setAttribute("aria-relevant", "additions");
      document.body.appendChild(toastRegion);
    }
    const item = document.createElement("div");
    item.className = "bf-toast";
    item.textContent = String(msg);
    if (toastRegion.children.length >= 3) toastRegion.firstElementChild.remove();
    toastRegion.appendChild(item);
    setTimeout(() => {
      item.addEventListener("animationend", () => item.remove(), { once: true });
      item.classList.add("bf-toast-out");
      setTimeout(() => item.remove(), 320);
    }, 3100);
  }
  function ago(t) {
    if (!t) return ""; const s = (Date.now() - t) / 1000;
    if (s < 60) return "now"; if (s < 3600) return Math.floor(s / 60) + "m"; if (s < 86400) return Math.floor(s / 3600) + "h";
    if (s < 7 * 86400) return Math.floor(s / 86400) + "d";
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
  // 10.11.6 round icon-only call button: the label lives in aria-label and the tooltip
  const cbtn = (act, ic, label, extra, cls) => '<button type="button" class="bf-cb' + (cls ? " " + cls : "") + '" data-act="' + act + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' + (extra || "") + ">" + ic + "</button>";
  const lbtn = (act, ic, label, extra, cls) => '<button type="button" class="bf-lb' + (cls ? " " + cls : "") + '" data-act="' + act + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' + (extra || "") + ">" + ic + "<span>" + esc(label) + "</span></button>";
  const hue = s => { let h = 7; for (const ch of String(s || "")) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const initials = s => { const w = String(s || "?").trim().split(/\s+/).filter(Boolean); return ((w[0] || "?").charAt(0) + (w.length > 1 ? w[1].charAt(0) : "")).toUpperCase(); };
  // 2026-12-26 a chosen premade picture (BibleyAvatars, learned from every answer by username) replaces the initial
  const avPic = key => window.BibleyAvatars && key ? window.BibleyAvatars.img(null, key) : "";
  const av = (name, me, key) => { const pic = avPic(key); return '<span class="bfr-av bf-av' + (me ? " me" : "") + (pic ? " has-pic" : "") + '" style="--h:' + hue(key || name) + '" aria-hidden="true">' + (pic || esc(String(name || "?").trim().charAt(0).toUpperCase() || "?")) + "</span>"; };
  const avDot = (u, me) => '<span class="bf-avw">' + av(u.name, me, u.username) + (u.online ? '<i class="bf-avdot" aria-label="Online"></i>' : '<i class="bf-avdot off" aria-hidden="true"></i>') + "</span>";
  // 2026-12-25 "Currently on": the verse a friend / fellow member last read, under their name; tapping it opens the Bible there
  function readLine(u) {
    const r = u && u.reading; if (!r || !(r.b >= 0) || !r.chapter) return "";
    let bn = ""; try { bn = C().BOOKS[r.b][1]; } catch (e) {} if (!bn) return "";
    const ref = bn + " " + r.chapter + (r.verse ? ":" + r.verse : ""), when = r.at ? ago(r.at) : "";
    return '<button type="button" class="bf-reading" data-act="goread" data-ver="' + esc(r.version || "") + '" data-b="' + (+r.b) + '" data-c="' + (+r.chapter) + '" data-v="' + (+r.verse || 1) + '" title="Open ' + esc(ref) + ' in the Bible" aria-label="' + esc((u.name || "") + " is on " + ref + (when ? ", " + when + (when === "now" ? "" : " ago") : "") + ". Open in the Bible") + '">' +
      '<svg class="bf-reading-ic" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2z"/><path d="M12 6.5v13"/></svg><span class="bf-reading-ref">' + esc(ref) + "</span>" + (when ? '<small aria-hidden="true">' + esc(when === "now" ? "now" : when + " ago") + "</small>" : "") + "</button>";
  }
  const memOn = () => S.mem == null ? wide() : S.mem;
  const sw = (attrs, title, sub, cls) => '<label class="bf-check bf-sw-row' + (cls ? " " + cls : "") + '"><span class="bf-check-t"><span>' + esc(title) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + '</span><span class="dv-sw bs-sw bf-sw"><input type="checkbox"' + attrs + "><span></span></span></label>";
  const dot = u => u && u.online ? '<i class="bf-dot" aria-label="Online"></i>' : '<i class="bf-dot bf-dot-off" aria-hidden="true"></i>';
  const backBtn = () => '<button type="button" class="bf-back" data-act="back" aria-label="Back">' + I.back + "<span>Back</span></button>";
  const head = (title, sub, right, lead) => '<div class="bf-dh">' + backBtn() + (lead || "") + '<div class="bf-dh-t"><h2 class="bf-h">' + esc(title) + "</h2>" + (sub ? '<div class="bf-dh-s">' + sub + "</div>" : "") + "</div>" + (right ? '<div class="bf-dh-r">' + right + "</div>" : "") + "</div>";
  const meName = () => S.session && S.session.user ? S.session.user.username : "";
  const signedIn = () => !!(S.session && S.session.signedIn);
  const srvIcon = (k, cls) => '<span class="bf-srv' + (cls ? " " + cls : "") + '" style="--h:' + hue(k.id || k.name) + '" aria-hidden="true">' + (typeof k.icon === "string" && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(k.icon) ? '<img src="'+esc(k.icon)+'" alt="">' : esc(initials(k.name))) + "</span>";
  const appUrl = () => { try { return location.origin + location.pathname; } catch (e) { return ""; } };
  const inviteUrl = code => appUrl() + "?invite=" + encodeURIComponent(code);
  const PREF_DEF = { ring: true, popup: true, echo: true, agc: true, noise: true, muteJoin: false, mic: "", spk: "", cam: "", nbMode: "side" };
  const prefs = () => { try { return Object.assign({}, PREF_DEF, JSON.parse(localStorage.getItem(K_PREF) || "{}")); } catch (e) { return Object.assign({}, PREF_DEF); } };
  const setPref = (k, v) => { try { const p = prefs(); p[k] = v; localStorage.setItem(K_PREF, JSON.stringify(p)); } catch (e) {} };

  // ---- 10.11 local store: everything Fellowship showed last time is kept per account and drawn at once, then refreshed behind it ----
  const DS = { d: Object.create(null), at: Object.create(null), fly: Object.create(null), order: [], acct: null };
  const LIST_KEYS = ["me", "chats", "friends", "coms", "notes", "pub"];
  function dsLoad() {
    const id = API.accountId();
    if (DS.acct === id) return;
    DS.d = Object.create(null); DS.at = Object.create(null); DS.fly = Object.create(null); DS.order = []; DS.acct = id;
    if (!id) return;
    try {
      const j = JSON.parse(localStorage.getItem(K_CACHE) || "null");
      if (j && j.v === 1 && j.acct === id && j.d) { Object.keys(j.d).forEach(k => { DS.d[k] = j.d[k]; }); DS.order = Array.isArray(j.order) ? j.order : []; }
    } catch (e) {}
  }
  let dsSaveT = 0;
  function dsSave() {
    clearTimeout(dsSaveT);
    dsSaveT = setTimeout(() => {
      const id = API.accountId(); if (!id || id !== DS.acct) return;
      const d = {};
      LIST_KEYS.forEach(k => { if (DS.d[k] !== undefined) d[k] = DS.d[k]; });
      const order = DS.order.filter(k => DS.d[k] !== undefined && !(k.startsWith("ch:") && DS.d[k].restricted) && !(k.startsWith("com:") && DS.d[k].visibility === "invite")).slice(-24);
      order.forEach(k => { const v = DS.d[k]; d[k] = k.startsWith("com:") ? {...v,channels:(v.channels||[]).filter(x=>!x.private)} : v && Array.isArray(v.messages) && v.messages.length > 60 ? {...v,messages:v.messages.slice(-60)} : v; });
      try { localStorage.setItem(K_CACHE, JSON.stringify({ v: 1, acct: id, at: Date.now(), d, order })); }
      catch (e) { try { localStorage.removeItem(K_CACHE); } catch (x) {} }
    }, 500);
  }
  function dsClear() { DS.acct = null; try { localStorage.removeItem(K_CACHE); } catch (e) {} dsLoad(); }
  const dget = k => DS.d[k];
  function dset(k, v, quiet) {
    DS.at[k] = Date.now();
    if (k === "me" && v && v.profile && typeof v.profile.shareReading === "boolean") { try { localStorage.setItem("bibley_share_reading_v1", v.profile.shareReading ? "1" : "0"); } catch (e) {} }
    const old = DS.d[k];
    if (old !== undefined && JSON.stringify(old) === JSON.stringify(v)) return false;
    DS.d[k] = v;
    if (LIST_KEYS.indexOf(k) < 0) { const i = DS.order.indexOf(k); if (i >= 0) DS.order.splice(i, 1); DS.order.push(k); }
    dsSave();
    if (!quiet) changed(k);
    return true;
  }
  function fetchKey(k, fn, maxAge) {
    if (DS.fly[k]) return DS.fly[k];
    if (maxAge && DS.at[k] && Date.now() - DS.at[k] < maxAge && DS.d[k] !== undefined) return Promise.resolve(DS.d[k]);
    const acct = API.accountId();
    const p = DS.fly[k] = Promise.resolve().then(fn).then(v => { delete DS.fly[k]; if (API.accountId() === acct) { const was = S.offline; S.offline = false; dset(k, v); if (was) schedulePaint(); } return v; },
      e => { delete DS.fly[k]; DS.failAt = Date.now(); if (e && e.offline && !S.offline) { S.offline = true; schedulePaint(); } throw e; });
    return p;
  }
  function bgErr(e) { if (e && e.signedOut) signedOutNow(e); }
  // a view asks for its data: cached data comes back at once (refreshed behind it), otherwise it waits for the network
  function load(k, fn) {
    if (S.mkeys) S.mkeys.add(k);
    if (DS.d[k] !== undefined) { fetchKey(k, fn, 1500).catch(bgErr); return Promise.resolve(DS.d[k]); }
    return fetchKey(k, fn);
  }
  const FETCH = {
    me: () => API.session().then(s => { if (!s.signedIn) { const e = new Error("signed out"); e.signedOut = true; e.moving = s.moving; throw e; } return { user: s.user, profile: s.profile }; }),
    chats: () => API.getChats(),
    friends: () => API.getFriends().then(d => ({ friends: d.friends, requests: d.requests, blocked: d.blocked || [] })),
    coms: () => API.getCommunities().then(ks => ks.filter(k => k.joined)),
    notes: () => API.getNotes(),
    pub: () => API.getPublicCommunities(S.pubQ || "")
  };
  const refresh = (k, maxAge) => fetchKey(k, FETCH[k], maxAge).catch(e => { bgErr(e); return DS.d[k]; });
  let bootP = null;
  function boot(force) {
    if (bootP) return bootP;
    if (!API.hasAccount()) return Promise.resolve(null);
    if (!force && DS.at.boot && Date.now() - DS.at.boot < 5000) return Promise.resolve(null);
    const acct = API.accountId();
    bootP = API.bootstrap().then(j => {
      bootP = null;
      if (API.accountId() !== acct) return null;
      DS.at.boot = Date.now(); S.offline = false;
      S.session = { signedIn: true, user: j.user, profile: j.profile };
      dset("me", { user: j.user, profile: j.profile }); dset("chats", j.chats); dset("friends", j.friends); dset("coms", j.communities); dset("notes", j.notes);
      onSignedIn();
      return j;
    }, e => {
      bootP = null;
      DS.failAt = Date.now();
      if (e && e.signedOut) signedOutNow(e);
      else if (e && e.offline) { if (!S.offline) { S.offline = true; schedulePaint(); } }
      else if (!dget("me")) { S.session = { signedIn: false, error: errText(e) }; schedulePaint(); }
      return null;
    });
    return bootP;
  }
  function onSignedIn() {
    try { localStorage.setItem(K_ON, JSON.stringify({ on: 1 })); } catch (e) {}
    if (!S.imported && S.open) { S.imported = true; API.importFriends().then(r => { if (r && r.imported) refresh("friends"); }).catch(() => {}); }
    pollSoon(PL.t ? undefined : 300);
  }
  function sessionFromCache() {
    if (!API.hasAccount()) { S.session = { signedIn: false }; return; }
    const m = dget("me");
    if (m && m.user && (!S.session || !S.session.signedIn)) { S.session = { signedIn: true, user: m.user, profile: m.profile, cached: true }; return; }
    if (!S.session || (!S.session.signedIn && !S.session.expired && !S.session.moving && !S.session.error)) {
      // nothing saved yet: trust the Bibley account on this device until the server says otherwise, so the gate never flashes
      let u = null; try { u = (JSON.parse(localStorage.getItem("bibley_account_v1") || "null") || {}).user; } catch (e) {}
      S.session = { signedIn: true, pending: true, user: { id: u && u.id, username: (u && u.username) || "", name: (u && (u.display_name || u.name || u.username)) || "" }, profile: null };
    }
  }
  const seenMap = () => { try { return JSON.parse(localStorage.getItem(K_SEEN) || "{}") || {}; } catch (e) { return {}; } };
  function markSeen(id, at) { const m = seenMap(); if ((m[id] || 0) >= (at || 0) && m[id] != null) return; m[id] = at || 0; try { localStorage.setItem(K_SEEN, JSON.stringify(m)); } catch (e) {} }
  function srvUnread(k, seen) { const at = k.last ? k.last.at : 0; if (seen[k.id] == null) { markSeen(k.id, at); return false; } return at > seen[k.id]; }
  function badgesFromData() {
    const ch = dget("chats"), fr = dget("friends");
    if (ch) S.badges.chats = ch.reduce((a, c) => a + (c.unread || 0), 0);
    if (fr) S.badges.friends = fr.requests.filter(r => r.dir === "in").length;
  }
  let paintQ = 0, mainQ = 0;
  function changed(k) {
    if (LIST_KEYS.indexOf(k) >= 0 || k.startsWith("com:")) schedulePaint();
    if (S.open && S.mkeys && S.mkeys.has(k)) scheduleMain();
  }
  function schedulePaint() { if (paintQ || !root) return; paintQ = requestAnimationFrame(() => { paintQ = 0; paintChrome(); }); }
  function scheduleMain() { if (mainQ) return; mainQ = setTimeout(() => { mainQ = 0; if (S.open) renderMain({ keep: true }); }, 60); }

  function build() {
    if (root) return;
    root = document.createElement("section"); root.className = "bf-root"; root.setAttribute("aria-label", "Fellowship"); root.hidden = true;
    root.innerHTML = '<nav class="bf-rail" aria-label="Fellowship servers"></nav><div class="bf-side"><div class="bf-sidehead"></div><div class="bf-list"></div><div class="bf-me"></div></div><div class="bf-main"></div>';
    rail = root.querySelector(".bf-rail"); side = root.querySelector(".bf-side"); sideHead = root.querySelector(".bf-sidehead"); list = root.querySelector(".bf-list"); meBar = root.querySelector(".bf-me"); main = root.querySelector(".bf-main");
    root.addEventListener("click", onClick);
    root.addEventListener("submit", onSubmit);
    root.addEventListener("input", onInput);
    root.addEventListener("change", onChange);
    root.addEventListener("focusout", e => { if (S.pendingPaint && list.contains(e.target)) setTimeout(() => { if (!list.contains(document.activeElement)) { S.pendingPaint = false; schedulePaint(); } }, 0); });
    root.addEventListener("keydown", e => {
      if (e.key === "Escape" && S.menu) { S.menu = null; paintSide(); return; }
      const t = e.target.closest(".bf-rail-b"); if (!t || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
      const all = [...rail.querySelectorAll(".bf-rail-b")], i = all.indexOf(t), n = all[(i + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length];
      e.preventDefault(); n.focus();
    });
  }
  function place() {
    if (!root) return;
    const pane = document.querySelector('.pane[data-pane="a"]'), pager = pane && pane.querySelector(".pager");
    if (pane && root.parentNode !== pane) pane.insertBefore(root, pager || null);
    html.classList.toggle("bf-mdetail", S.open && !wide() && S.mdetail);
    if (S.call && bar) renderBar();
  }
  function syncDock() {
    const n = (S.badges.chats || 0) + (S.badges.friends || 0);
    document.querySelectorAll('.fx-dock [data-a="fellow"], .bf-hbtn').forEach(b => {
      b.classList.toggle("bf-on", S.open); b.setAttribute("aria-pressed", S.open ? "true" : "false");
      let x = b.querySelector(".bf-dockn"); if (!n) { if (x) x.remove(); return; }
      if (!x) { x = document.createElement("b"); x.className = "bf-dockn"; b.appendChild(x); }
      x.textContent = n > 99 ? "99+" : String(n);
    });
  }
  function paintChrome() {
    if (!root) return;
    badgesFromData(); syncDock();
    if (!S.open) return;
    paintRail(); paintSide(); paintMe();
  }
  const badge = n => n ? '<b class="bf-badge">' + (n > 99 ? "99+" : n) + "</b>" : "";
  function railItem(act, label, inner, on, extra, cls, n) {
    return '<div class="bf-rail-it' + (on ? " on" : "") + (cls ? " " + cls : "") + '"><i class="bf-pip" aria-hidden="true"></i><button type="button" class="bf-rail-b" data-act="' + act + '" aria-label="' + esc(label + (n ? ", " + n + " unread" : "")) + '" title="' + esc(label) + '"' + (on ? ' aria-current="page"' : "") + (extra || "") + ">" + inner + "</button>" + badge(n) + "</div>";
  }
  function paintRail() {
    if (!signedIn()) { rail.innerHTML = railItem("sec", "Direct Messages", I.msgL, false, ' data-sec="home"', "bf-rail-home") + '<div class="bf-rail-fill"></div>' + railItem("close", "Back to Bible", I.bookL, false, "", "bf-rail-tool"); return; }
    const coms = dget("coms") || [], seen = seenMap(), v = S.view || {};
    let h = railItem("sec", "Direct Messages", I.msgL, S.sec === "home", ' data-sec="home"', "bf-rail-home", S.badges.chats) +
      railItem("sec", "Friends", I.friendsL, S.sec === "friends", ' data-sec="friends"', "bf-rail-tool", S.badges.friends) +
      railItem("sec", "Shared Notes", I.noteL, S.sec === "notes", ' data-sec="notes"', "bf-rail-tool") + '<i class="bf-rail-sep" aria-hidden="true"></i>';
    h += coms.map(k => railItem("server", k.name, srvIcon(k), S.sec === "server" && S.server === k.id, ' data-id="' + esc(k.id) + '"', srvUnread(k, seen) && !(S.sec === "server" && S.server === k.id) ? "unread" : "")).join("");
    if (S.sec === "server" && S.server && !coms.some(k => k.id === S.server)) { const k = dget("com:" + S.server); if (k) h += railItem("server", k.name + " (preview)", srvIcon(k), true, ' data-id="' + esc(k.id) + '"', "preview"); }
    h += railItem("addserver", "Add a Server", I.plusL, v.type === "addserver" || v.type === "newcom" || v.type === "joininvite", "", "bf-rail-add") +
      railItem("sec", "Discover Public Servers", I.compassL, S.sec === "discover", ' data-sec="discover"', "bf-rail-add") +
      '<div class="bf-rail-fill"></div>' + railItem("close", "Back to Bible", I.bookL, false, "", "bf-rail-tool");
    const y = rail.scrollTop; rail.innerHTML = h; rail.scrollTop = y;
  }
  function paintMe() {
    if (!signedIn()) { meBar.hidden = true; return; }
    meBar.hidden = false;
    const m = dget("me") || S.session, u = (m && m.user) || {}, p = (m && m.profile) || {};
    meBar.innerHTML = '<button type="button" class="bf-me-id" data-act="settings" data-page="account" aria-label="Your profile: ' + esc(u.name || "") + '">' + avDot({ name: u.name, username: u.username, online: p.showOnline !== false }, true) +
      '<span class="bf-me-t"><b>' + esc(u.name || "") + "</b><small>" + esc(p.status || "@" + (u.username || "")) + "</small></span></button>" +
      ibtn("setsheet", I.gear, "Settings", ' aria-haspopup="dialog"', S.sec === "settings" ? "on" : "");
  }
  function sideHeader() {
    const t = (title, acts) => '<div class="bf-sh"><h2 class="bf-sh-t">' + esc(title) + '</h2><div class="bf-sh-a">' + (acts || "") + "</div></div>";
    if (!signedIn()) return t("Fellowship", "");
    const off = S.offline ? '<div class="bf-offline" role="status">Offline. Showing what was saved on this device.</div>' : "";
    if (S.sec === "home") return t("Messages", ibtn("dmsearch", I.search, "Search messages", ' aria-pressed="' + S.dmSearch + '"', S.dmSearch ? "on" : "") + ibtn("addfriend", I.addUserL, "Add Friends") + ibtn("newchat", I.msgPlus, "New Message", "", "bf-ib-gold")) +
      (S.dmSearch ? '<div class="bf-sh-search"><input class="bf-input bf-input-sm" type="search" data-filter="dm" placeholder="Find a conversation" aria-label="Find a conversation" value="' + esc(S.dmQ) + '" autocomplete="off"></div>' : "") + off;
    if (S.sec === "friends") return t("Friends", ibtn("addfriend", I.addUserL, "Add Friends")) + off;
    if (S.sec === "notes") return t("Shared Notes", ibtn("newnote", I.plus, "New Shared Note", "", "bf-ib-gold")) + off;
    if (S.sec === "discover") return t("Discover", "") + off;
    if (S.sec === "settings") return t("Settings", "") + off;
    if (S.sec === "server") {
      const k = dget("com:" + S.server) || (dget("coms") || []).find(x => x.id === S.server) || { name: "Server" };
      const owner = !!k.isOwner, open = S.menu === "srv";
      return '<div class="bf-sh bf-sh-srv"><button type="button" class="bf-srvname" data-act="srvmenu" aria-expanded="' + open + '" aria-haspopup="menu"><span>' + esc(k.name) + "</span>" + (k.visibility === "invite" ? '<span class="bf-vis" title="Invite only">' + I.lock + "</span>" : "") + (open ? I.x : I.chevDown) + "</button></div>" +
        (open ? '<div class="bf-menu" role="menu">' + (k.joined ? menuItem("invite", I.addUser, "Invite People", ' data-id="' + esc(k.id) + '"', "gold") : "") +
          (owner ? menuItem("srvsettings", I.gear, "Server Settings", ' data-id="' + esc(k.id) + '"') + menuItem("toolsroles",I.users,"Roles",' data-id="'+esc(k.id)+'"') : "") +
          (toolPower(k.id,"manageChannels")?menuItem("chanset",I.hash,"Create Channel",' data-id="'+esc(k.id)+'"'):"") + (k.joined?menuItem("toolspings",I.bell||I.users,"Custom Pings",' data-id="'+esc(k.id)+'"'):"") +
          (toolPower(k.id,"reviewReports")?menuItem("toolsreports",I.shield,"Reports",' data-id="'+esc(k.id)+'"'):"") + (toolPower(k.id,"ban")?menuItem("toolsbans",I.shield,"Banned Members",' data-id="'+esc(k.id)+'"'):"") +
          (k.joined && !owner ? menuItem("leavecom", I.out, "Leave Server", ' data-id="' + esc(k.id) + '"', "danger") : "") + (!k.joined ? menuItem("joincom", I.plus, "Join Server", ' data-id="' + esc(k.id) + '"', "gold") : "") + "</div>" : "") + off;
    }
    return "";
  }
  const menuItem = (act, ic, label, extra, cls) => '<button type="button" role="menuitem" class="bf-mi' + (cls ? " bf-mi-" + cls : "") + '" data-act="' + act + '"' + (extra || "") + "><span>" + esc(label) + "</span>" + ic + "</button>";
  function paintSide() {
    if (!root) return;
    const focusFilter = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.filter;
    sideHead.innerHTML = sideHeader();
    if (focusFilter) { const f = sideHead.querySelector('[data-filter="' + focusFilter + '"]'); if (f) { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) {} } }
    const a = document.activeElement;
    if (a && list.contains(a) && (a.tagName === "INPUT" || a.tagName === "TEXTAREA")) { S.pendingPaint = true; return; }
    const y = list.scrollTop;
    list.innerHTML = sideBody();
    list.scrollTop = y;
    markActive();
  }
  function sideBody() {
    if (!signedIn()) return wide() ? '<div class="bf-acc-side"><p class="bf-serif">Welcome to Fellowship.</p><p class="bf-muted">' + esc(gateMsg()) + "</p></div>" : accountFormHTML();
    if (S.sec === "home") return listChats();
    if (S.sec === "friends") return listFriends();
    if (S.sec === "notes") return listNotes();
    if (S.sec === "discover") return listDiscover();
    if (S.sec === "settings") return listSettings();
    if (S.sec === "server") return listServer();
    return "";
  }
  const skel = n => (S.offline || (DS.failAt && Date.now() - DS.failAt < 4000)) ? loadErr() : '<div class="bf-skel" aria-busy="true" aria-label="Loading">' + Array(n || 5).fill('<div class="bf-skel-r"><i></i><span><b></b><em></em></span></div>').join("") + "</div>";
  function loadErr() { return '<div class="bf-status bf-status-err bf-status-retry"><span>' + (S.offline ? "You're offline. Fellowship needs a connection the first time." : "Couldn't load this.") + "</span>" + btn("retry", "Try Again", "bf-btn-sm") + "</div>"; }
  function need(k) {
    if (dget(k) !== undefined) return true;
    if (!DS.fly[k] && !bootP && Date.now() - (DS.failAt || 0) > 4000) (k === "chats" || k === "friends" || k === "coms" || k === "notes" ? (DS.at.boot ? refresh(k) : boot()) : refresh(k));
    return false;
  }

  async function loadSession() {
    dsLoad(); sessionFromCache();
    if (!API.hasAccount()) { S.session = { signedIn: false }; return S.session; }
    await boot(true);
    return S.session;
  }
  function open(tab) {
    build(); dsLoad();
    const acct = API.accountId(); if (acct !== S.acct) { S.acct = acct; S.imported = false; }
    sessionFromCache();
    if (!API.hasAccount()) S.session = { signedIn: false };
    S.open = true; S.openedAt = Date.now(); root.hidden = false; html.classList.add("bf-open");
    if (tab) S.sec = SEC_OF[tab] || S.sec;
    if (!signedIn()) S.sec = "settings";
    place(); syncDock(); paintChrome(); renderBar();
    if (!S.view && wide()) showView(defaultView()); else renderMain();
    nudge();
    const p = API.hasAccount() ? boot() : Promise.resolve(null);
    p.then(() => { if (!S.open) return; if (signedIn() && S.sec === "settings" && !tab && S.view && S.view.type === "account") {} paintChrome(); prefetch(); });
    if (signedIn()) onSignedIn();
    return p;
  }
  // the newest conversations are fetched quietly so they open at once
  let prefetched = false;
  function prefetch() {
    if (prefetched || !signedIn()) return; prefetched = true;
    const go = () => (dget("chats") || []).slice(0, 4).forEach((c, i) => setTimeout(() => { if (!dget("chat:" + c.id)) fetchKey("chat:" + c.id, () => API.getChat(c.id)).catch(() => {}); }, 250 * i));
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2000 }); else setTimeout(go, 600);
  }
  function close() {
    if (!root) return;
    toolClose(); draftReply=null; S.open = false; S.mdetail = false; S.menu = null; root.hidden = true; html.classList.remove("bf-open", "bf-mdetail"); syncDock(); nudge();
    liveTAStop("note"); paintCallNb();
    PL.key = ""; pollSoon(); renderBar();
  }
  const toggle = () => S.open ? close() : open();
  function nudge() { setTimeout(() => { try { window.dispatchEvent(new Event("resize")); } catch (e) {} }, 0); }
  function defaultView() {
    if (S.sec === "settings") return signedIn() ? { type: "settings", page: "account" } : { type: "account" };
    if (S.sec === "server" && S.server) return { type: "community", id: S.server, channel: S.lastCh[S.server] || null };
    if (S.sec === "discover") return { type: "discoverhome" };
    return null;
  }
  function setSec(sec, keepView) {
    S.sec = sec; S.friendsOpenMenu = null; S.menu = null;
    if (sec === "discover") refresh("pub", 15000);
    paintChrome();
    if (!keepView) {
      if (wide()) { const keep = S.view && (S.view.type === "call" || S.view.type === "share"); if (!keep) showView(defaultView()); }
      else { S.mdetail = false; S.view = null; place(); }
    }
  }
  // kept for old callers: setTab("chats") etc.
  const setTab = (tab, keepView) => setSec(SEC_OF[tab] || tab, keepView);
  function openServer(id, channel) {
    S.sec = "server"; S.server = id; S.menu = null;
    paintChrome();
    fetchKey("com:" + id, () => API.getCommunity(id)).catch(e => { bgErr(e); if (S.sec === "server" && S.server === id) { flash("srv", errText(e), "err"); paintSide(); } });
    if (wide() || channel) showView({ type: "community", id, channel: channel || S.lastCh[id] || null });
    else { S.view = null; S.mdetail = false; place(); }
  }
  function showView(v, opts) {
    S.view = v; S.info = !!(opts && opts.info);
    if (!v || v.type !== "note") { S.note = null; liveTAStop("note"); }
    if (!wide()) S.mdetail = !!v;
    place(); renderMain();
    if (!wide() && v) { const st = main.querySelector(".bf-dbody, .bf-thread"); if (st) st.scrollTop = 0; }
    markActive(); paintRail();
  }
  function markActive() {
    if (!list) return;
    const vk = viewKey(S.view);
    list.querySelectorAll("[data-key]").forEach(r => { const on = !!S.view && r.dataset.key === vk; r.classList.toggle("on", on); if (on) r.setAttribute("aria-current", "true"); else r.removeAttribute("aria-current"); });
  }
  const viewKey = v => !v ? "" : v.type === "community" ? "channel:" + (v.channel || S.lastCh[v.id] || "") : v.type === "settings" ? "settings:" + v.page : v.type + ":" + (v.id || "");

  function gateMsg() {
    const s = S.session || {};
    return s.moving ? "Your Bibley account is still moving to the new server. Open Settings to finish, then come back." : s.expired ? "Your Bibley sign-in has ended. Sign in again to use Fellowship." : s.error ? s.error : "Choose a @username to start reading, praying and studying with friends.";
  }
  function gate() {
    const s = S.session || {};
    return '<div class="bf-gate"><p class="bf-serif">' + esc(gateMsg()) + "</p>" + (s.moving || s.expired ? btn("opensettings", "Open Account Settings", "bf-btn-gold") : btn("tab-account", "Choose a Username", "bf-btn-gold")) + "</div>";
  }
  function renderList() { paintChrome(); if (!signedIn()) return; const k = { home: "chats", friends: "friends", notes: "notes", discover: "pub" }[S.sec]; if (k) refresh(k); if (S.sec === "server" && S.server) fetchKey("com:" + S.server, () => API.getCommunity(S.server)).catch(bgErr); }
  let softT = 0;
  function renderListSoft() { clearTimeout(softT); softT = setTimeout(renderList, 120); }

  function chatRow(c) {
    const me = meName(), mine = c.last && c.last.from && c.last.from.username === me;
    const avh = c.kind === "direct" ? avDot({ name: c.title, username: c.username, online: c.online }) : '<span class="bf-avw bf-avg">' + av(c.title, false, c.id) + "</span>";
    return '<li><button type="button" class="bf-row bf-chatrow' + (c.unread ? " bf-unread-row" : "") + '" data-act="chat" data-id="' + esc(c.id) + '" data-key="chat:' + esc(c.id) + '">' + avh +
      '<span class="bf-row-l"><span class="bf-row-t">' + esc(c.title) + "</span>" +
      '<span class="bf-row-p">' + (c.last ? esc((mine ? "You: " : "") + c.last.text) : "@" + esc(c.username)) + "</span></span>" +
      '<span class="bf-row-r"><time>' + esc(c.last ? ago(c.last.at) : "") + "</time>" + (c.unread ? '<b class="bf-badge bf-badge-in" aria-label="' + c.unread + ' unread">' + c.unread + "</b>" : "") + "</span></button></li>";
  }
  function listChats() {
    if (!need("chats")) return skel(6);
    let chats = dget("chats").filter(c => c.kind !== "group"); // group chats are retired (2026-12-25); an old cache may still hold some
    const q = S.dmQ.trim().toLowerCase();
    if (q) chats = chats.filter(c => (c.title + " " + (c.username || "") + " " + (c.topic || "")).toLowerCase().includes(q));
    const fr = dget("friends"), online = fr ? fr.friends.filter(f => f.online) : [];
    const strip = !q && online.length ? '<div class="bf-online" aria-label="Friends online now">' + online.slice(0, 12).map(f => '<button type="button" class="bf-on-f" data-act="fmsg" data-u="' + esc(f.username) + '" title="Message ' + esc(f.name) + '">' + avDot(f) + "<small>" + esc(f.name.split(" ")[0]) + "</small></button>").join("") + "</div>" : "";
    return flashRow("chats") + strip + (chats.length ? '<ul class="bf-rows bf-rows-flat">' + chats.map(chatRow).join("") + "</ul>"
      : '<div class="bf-empty-row">' + (q ? "No conversation matches." : "No conversations yet. Tap the add-friend button to find friends, then message them here.") + "</div>");
  }
  function listServer() {
    const id = S.server, k = dget("com:" + id);
    if (!k) return flashRow("srv") + skel(4);
    const chOn = S.view && S.view.type === "community" && S.view.id === id ? (S.view.channel || S.lastCh[id] || (k.channels[0] || {}).id) : null;
    let h = flashRow("srv");
    if (k.about) h += '<p class="bf-srv-about">' + esc(k.about) + "</p>";
    h += '<div class="bf-srv-meta">' + (k.visibility === "invite" ? I.lock + "Invite only" : I.globe + "Public") + " &middot; " + k.members.toLocaleString() + (k.members === 1 ? " member" : " members") + "</div>";
    if (k.joined) h += '<button type="button" class="bf-invitecta" data-act="invite" data-id="' + esc(k.id) + '">' + I.addUser + "<span>Invite People</span></button>";
    else h += '<div class="bf-joincard"><span>You are previewing this server.</span>' + btn("joincom", "Join Server", "bf-btn-gold bf-btn-sm", ' data-id="' + esc(k.id) + '"') + "</div>";
    h += '<div class="bf-chsec"><span>Text Channels</span>' + (k.isOwner ? ibtn("newchan", I.plus, "Create Channel", ' data-id="' + esc(k.id) + '"', "bf-ib-sm") : "") + "</div>";
    h += '<ul class="bf-chlist">' + k.channels.map(ch => '<li><button type="button" class="bf-chan' + (ch.id === chOn ? " on" : "") + '" data-act="channel" data-id="' + esc(k.id) + '" data-ch="' + esc(ch.id) + '" data-key="channel:' + esc(ch.id) + '">' + (ch.private?I.lock:ch.announcement?(I.bell||I.hash):I.hash) + "<span>" + esc(ch.name) + "</span>"+badge((S.pings && S.pings[id] && S.pings[id][ch.id])||0)+"</button></li>").join("") + "</ul>";
    return h;
  }
  function listDiscover() {
    let h = '<a class="bf-row bf-row-card bf-discord" href="'+DISCORD_URL+'" target="_blank" rel="noopener noreferrer"><span class="bf-srv bf-srv-ic">'+I.link+'</span><span class="bf-row-l"><span class="bf-row-t">Bibley on Discord</span><span class="bf-row-p">Open our Discord invite</span></span>'+I.chev+'</a><form class="bf-searchrow" data-form="pubsearch"><input class="bf-input" type="search" name="q" placeholder="Search public servers" aria-label="Search public servers" value="' + esc(S.pubQ) + '" autocomplete="off"><button type="submit" class="bf-cb bf-cb-search" aria-label="Search" title="Search">' + I.searchC + '</button></form>' +
      '<button type="button" class="bf-row bf-row-card" data-act="joinserver">' + '<span class="bf-srv bf-srv-ic">' + I.link + '</span><span class="bf-row-l"><span class="bf-row-t">Have an invite?</span><span class="bf-row-p">Join a server with an invite link or code</span></span>' + I.chev + "</button>" + flashRow("discover");
    if (!need("pub")) return h + skel(4);
    const ks = dget("pub");
    h += '<h3 class="bf-sec">' + (S.pubQ ? "Results" : "Popular public servers") + "</h3>";
    h += ks.length ? '<ul class="bf-rows bf-rows-flat">' + ks.map(k => '<li><button type="button" class="bf-row" data-act="community" data-id="' + esc(k.id) + '" data-key="community:' + esc(k.id) + '">' + srvIcon(k, "bf-srv-row") +
      '<span class="bf-row-l"><span class="bf-row-t">' + esc(k.name) + (k.joined ? '<span class="bf-pill bf-pill-gold">Joined</span>' : "") + "</span>" + (k.about ? '<span class="bf-row-p">' + esc(k.about) + "</span>" : "") +
      '<span class="bf-row-s">' + k.members.toLocaleString() + (k.members === 1 ? " member" : " members") + " &middot; " + k.channelCount + (k.channelCount === 1 ? " channel" : " channels") + "</span></span></button></li>").join("") + "</ul>"
      : '<div class="bf-empty-row">' + (S.pubQ ? "No public server matches." : "No public servers yet. Start the first one for your church, class or reading plan.") + "</div>";
    return h;
  }
  function listFriends() {
    let h = '<form class="bf-addf" data-form="usersearch"><label class="bf-label" for="bf-addf-q">Add Friend</label><div class="bf-searchrow"><input id="bf-addf-q" class="bf-input" type="search" name="q" placeholder="Search by @username" aria-label="Search by username" value="' + esc(S.searchQ) + '" autocomplete="off" autocapitalize="none" spellcheck="false"><button type="submit" class="bf-cb bf-cb-search" aria-label="Search" title="Search">' + I.searchC + '</button></div></form>';
    if (S.search) {
      const act = u => u.relation === "none" ? btn("sendreq", "Add", "bf-btn-sm bf-btn-gold", ' data-u="' + esc(u.username) + '"')
        : u.relation === "incoming" && u.requestId ? btn("acceptreq", "Accept", "bf-btn-sm bf-btn-goldline", ' data-id="' + esc(u.requestId) + '"')
        : u.relation === "blocked" ? btn("funblock", "Unblock", "bf-btn-sm", ' data-u="' + esc(u.username) + '"')
        : '<span class="bf-tag">' + ({ friend: "Friends", outgoing: "Request sent", incoming: "Wants to be friends" }[u.relation] || "") + "</span>";
      h += '<div class="bf-results" aria-live="polite">' + (S.search.length ? S.search.map(u => '<div class="bf-res">' + av(u.name, false, u.username) + '<span class="bf-row-l"><span class="bf-row-t">' + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + "</span></span>" + act(u) + "</div>").join("")
        : '<div class="bf-empty-row">No one matches that username.</div>') + "</div>";
    }
    h += flashRow("friends");
    if (!need("friends")) return h + skel(5);
    const d = dget("friends");
    const incoming = d.requests.filter(r => r.dir === "in"), outgoing = d.requests.filter(r => r.dir === "out"), pn = incoming.length + outgoing.length;
    const F = S.friendsFilter;
    h += '<div class="bf-chips" role="tablist" aria-label="Show friends">' + [["online", "Online"], ["all", "All"], ["pending", "Pending" + (incoming.length ? " (" + incoming.length + ")" : "")], ["blocked", "Blocked"]].map(([k, t]) => '<button type="button" role="tab" class="bf-chip' + (F === k ? " on" : "") + '" aria-selected="' + (F === k) + '" data-act="ffilter" data-f="' + k + '">' + esc(t) + "</button>").join("") + "</div>";
    const friendRow = u => {
      const menuOpen = S.friendsOpenMenu === u.username;
      return '<li class="bf-friend"><div class="bf-friend-r">' + avDot(u) + '<span class="bf-row-l"><span class="bf-row-t">' + esc(u.name) + '</span><span class="bf-row-s">' + (u.status ? esc(u.status) : "@" + esc(u.username)) + "</span></span>" +
        '<span class="bf-friend-a">' + ibtn("fmsg", I.msg, "Message " + u.name, ' data-u="' + esc(u.username) + '"') + ibtn("fcall", I.call, "Call " + u.name, ' data-u="' + esc(u.username) + '"') +
        ibtn("fmenu", I.more, "More for " + u.name, ' data-u="' + esc(u.username) + '" aria-expanded="' + menuOpen + '"', menuOpen ? "on" : "") + "</span></div>" +
        (u.reading ? '<div class="bf-friend-rd">' + readLine(u) + "</div>" : "") +
        (menuOpen ? '<div class="bf-inline">' + btn("fnote", "Shared Note", "bf-btn-sm", ' data-u="' + esc(u.username) + '"') + btn("fremove", "Remove Friend", "bf-btn-sm", ' data-u="' + esc(u.username) + '"') + btn("fblock", "Block", "bf-btn-sm bf-btn-crimsonline", ' data-u="' + esc(u.username) + '"') + "</div>" : "") + "</li>";
    };
    if (F === "pending" || (F === "all" && incoming.length)) {
      const n = F === "pending" ? pn : incoming.length;
      h += '<h3 class="bf-sec">Pending &mdash; ' + n + "</h3>";
      h += n ? '<ul class="bf-rows bf-rows-flat">' + incoming.map(r => '<li class="bf-req">' + av(r.user.name, false, r.user.username) + '<span class="bf-row-l"><span class="bf-row-t">' + esc(r.user.name) + '</span><span class="bf-row-s">@' + esc(r.user.username) + " &middot; wants to be friends</span></span>" +
        '<span class="bf-req-a">' + btn("acceptreq", "Accept", "bf-btn-sm bf-btn-goldline", ' data-id="' + esc(r.id) + '"') + btn("declinereq", "Decline", "bf-btn-sm", ' data-id="' + esc(r.id) + '"') + "</span></li>").join("") +
        (F === "pending" ? outgoing.map(r => '<li class="bf-req">' + av(r.user.name, false, r.user.username) + '<span class="bf-row-l"><span class="bf-row-t">' + esc(r.user.name) + '</span><span class="bf-row-s">@' + esc(r.user.username) + " &middot; request sent</span></span>" +
        '<span class="bf-req-a">' + btn("cancelreq", "Cancel", "bf-btn-sm", ' data-id="' + esc(r.id) + '"') + "</span></li>").join("") : "") + "</ul>" : '<div class="bf-empty-row">No pending requests.</div>';
    }
    if (F === "online" || F === "all") {
      const on = d.friends.filter(f => f.online), off = d.friends.filter(f => !f.online);
      h += '<h3 class="bf-sec">Online &mdash; ' + on.length + "</h3>" + (on.length ? '<ul class="bf-rows bf-rows-flat">' + on.map(friendRow).join("") + "</ul>" : '<div class="bf-empty-row">' + (d.friends.length ? "No friends are online right now." : "No friends yet. Search by @username above to send your first friend request.") + "</div>");
      if (F === "all" && off.length) h += '<h3 class="bf-sec">Offline &mdash; ' + off.length + '</h3><ul class="bf-rows bf-rows-flat">' + off.map(friendRow).join("") + "</ul>";
    }
    if (F === "blocked") h += '<h3 class="bf-sec">Blocked &mdash; ' + (d.blocked || []).length + "</h3>" + ((d.blocked || []).length ? '<ul class="bf-rows bf-rows-flat">' + d.blocked.map(u => '<li class="bf-req">' + av(u.name, false, u.username) + '<span class="bf-row-l"><span class="bf-row-t">' + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + '</span></span><span class="bf-req-a">' + btn("funblock", "Unblock", "bf-btn-sm", ' data-u="' + esc(u.username) + '"') + "</span></li>").join("") + "</ul>" : '<div class="bf-empty-row">You have not blocked anyone.</div>');
    return h;
  }
  function listNotes() {
    if (!need("notes")) return flashRow("notes") + skel(4);
    const ns = dget("notes");
    return flashRow("notes") + (ns.length ? '<ul class="bf-rows bf-rows-flat">' + ns.map(n => '<li><button type="button" class="bf-row" data-act="note" data-id="' + esc(n.id) + '" data-key="note:' + esc(n.id) + '"><span class="bf-avw bf-avnote">' + I.note + '</span><span class="bf-row-l"><span class="bf-row-t">' + esc(n.title) + "</span>" +
      '<span class="bf-row-s">' + (n.kind === "direct" ? "With " + esc((n.collaborators.find(c => c.username !== meName()) || {}).name || "") : "Group &middot; " + n.collaborators.length + " people") + "</span>" +
      '<span class="bf-row-p">' + esc(n.preview || "Empty note") + '</span></span><span class="bf-row-r"><time>' + esc(ago(n.updated)) + "</time></span></button></li>").join("") + "</ul>"
      : '<div class="bf-empty-row">No shared notes yet. Start one with a friend to study together.</div>');
  }
  const SETTINGS = [["account", "My Account", I.user], ["privacy", "Privacy & Safety", I.shield], ["calls", "Voice & Calls", I.call], ["app", "Bibley Account & Sync", I.gear]];
  function listSettings() {
    const m = dget("me") || S.session || {}, u = m.user || {};
    return '<div class="bf-set-id">' + avDot({ name: u.name, username: u.username, online: true }, true) + '<span class="bf-row-l"><span class="bf-row-t">' + esc(u.name || "") + '</span><span class="bf-row-s">@' + esc(u.username || "") + "</span></span></div>" +
      '<h3 class="bf-sec">User Settings</h3><ul class="bf-rows bf-rows-flat">' + SETTINGS.map(([k, t, ic]) => '<li><button type="button" class="bf-row bf-setrow" data-act="settings" data-page="' + k + '" data-key="settings:' + k + '"><span class="bf-avw bf-avnote">' + ic + '</span><span class="bf-row-l"><span class="bf-row-t">' + esc(t) + "</span></span>" + I.chev + "</button></li>").join("") + "</ul>" +
      '<ul class="bf-rows bf-rows-flat bf-rows-gap"><li>'+btn("appreport","Report a Bibley app issue","bf-row bf-setrow")+'</li>'+(appInboxEnabled()?'<li>'+btn("toolsreports","App reports","bf-row bf-setrow")+'</li>':'')+'<li><button type="button" class="bf-row bf-setrow" data-act="close"><span class="bf-avw bf-avnote">' + I.book + '</span><span class="bf-row-l"><span class="bf-row-t">Back to Bible</span></span></button></li></ul>';
  }

  const DISCORD_URL = "https://discord.gg/V5vmxdbum";
  const toolText = (name, label, value = "", max = 1000) => '<label class="bf-field"><span class="bf-label">' + esc(label) + '</span><textarea class="bf-input bf-tool-text" name="'+name+'" maxlength="'+max+'" required>'+esc(value)+'</textarea></label>';
  const toolCheck = (name, label, val, on) => '<label class="bf-tool-check"><input type="checkbox" name="'+name+'" value="'+esc(val)+'"'+(on ? ' checked' : '')+'> <span>'+esc(label)+'</span></label>';
  const toolOption = (id, label) => '<option value="'+esc(id)+'">'+esc(label)+'</option>';
  const toolSelect = (name, label, opts) => '<label class="bf-field"><span class="bf-label">'+esc(label)+'</span><select class="bf-input" name="'+name+'" required><option value="">Choose one</option>'+opts+'</select></label>';
  const toolLocal = (key, label, fn, danger) => ({key,label,fn,danger});
  let toolDlg;
  const appInboxEnabled = () => !!(dget("me") && dget("me").profile && dget("me").profile.canReviewAppReports);
  function toolClose() { if (toolDlg && toolDlg.open) toolDlg.close(); }
  function toolPanel(title, content, options = {}) {
    if (!toolDlg) { toolDlg = document.createElement("dialog"); toolDlg.className = "bf-tool-dialog"; toolDlg.setAttribute("aria-labelledby","bf-tool-title"); root.append(toolDlg); }
    const buttons = (options.actions || []).map(a=>'<button type="button" class="bf-btn bf-btn-sm'+(a.danger?' bf-btn-crimsonline':'')+'" data-tool="'+esc(a.key)+'">'+esc(a.label)+'</button>').join("");
    toolDlg.innerHTML = '<header class="bf-tool-head"><h2 class="bf-h" id="bf-tool-title">'+esc(title)+'</h2><button type="button" class="bf-ib" data-tool="close" aria-label="Close">'+I.x+'</button></header><form class="bf-form bf-tool-form">'+content+(buttons?'<div class="bf-btnrow">'+buttons+'</div>':'')+'<div class="bf-status bf-status-err" role="alert" hidden></div>'+(options.save?'<div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">'+esc(options.save)+'</button></div>':'')+'</form>';
    const f = toolDlg.querySelector('form'), error = f.querySelector('[role="alert"]');
    const run = async (b, fn) => {
      if (b) b.disabled = true; error.hidden = true;
      try { await fn(new FormData(f)); }
      catch(e) { if (e && e.signedOut) { toolClose(); signedOutNow(e); return; } error.textContent=errText(e); error.hidden=false; }
      finally { if (b) b.disabled=false; }
    };
    toolDlg.onclick = e=>{
      const b=e.target.closest('button[data-tool]'); if(!b || b.disabled) return;
      if(b.dataset.tool==='close') return toolClose();
      const a=[...(options.actions||[]),...(options.handlers||[])].find(x=>x.key===b.dataset.tool);
      if(a) run(b,a.fn);
    };
    f.onsubmit=e=>{ e.preventDefault(); if(options.submit) run(f.querySelector('[type="submit"]'),options.submit); };
    if(!toolDlg.open) toolDlg.showModal();
  }
  const toolVal = (fd,k) => String(fd.get(k)||"").trim();
  const toolDone = msg => { toolClose(); if(msg) toast(msg); };
  const toolCS = (id, leaf) => "/communities/"+encodeURIComponent(id)+"/"+leaf;
  const toolMsg = (id, leaf = "") => "/messages/"+encodeURIComponent(id)+leaf;
  const toolAccess = id => dget("com:"+id) || {};
  const toolPower = (id, name) => (toolAccess(id).powers || []).includes(name);
  const toolDetails = key => dget(key.startsWith("chat:") ? key : "ch:"+key.slice(8));
  const toolEdit = (m, key) => toolPanel("Edit message", toolText("text","Message",m.text,2000), {save:"Save Changes",submit:async fd=>{
    await API.tools("PATCH",toolMsg(m.id),{text:toolVal(fd,"text")}); toolDone("Message updated"); await toolReload(key);
  }});
  async function toolReload(key) {
    if(!key || !S.open || key!==PL.key) return;
    const v=S.view;
    if(key.startsWith("chat:")) await fetchKey(key,()=>API.getChat(key.slice(5)));
    else if(v && v.type==="community") {
      const id=key.slice(8);
      try { await fetchKey("ch:"+id,()=>API.getChannel(v.id,id)); }
      catch(e) { if(e.status===403 || e.status===404) { delete DS.d["ch:"+id]; delete DS.d["com:"+v.id]; dsSave(); if(S.view===v) renderMain(); } else throw e; }
    }
  }
  async function toolMessageMenu(id) {
    const key=PL.key, d=toolDetails(key), m=d && d.messages.find(x=>x.id===id);
    if(!m || m.deleted) return;
    const v=S.view, k=v && v.type==="community" ? toolAccess(v.id) : null;
    const actions=[toolLocal("reply","Reply",()=>{
      toolClose(); draftReply={key,id:m.id,from:(m.sender||{}).name||"",text:(m.text||"Message").slice(0,120)};
      const form=main.querySelector('.bf-composer'); if(form){const prior=main.querySelector('.bf-reply-draft'); if(prior) prior.remove(); form.insertAdjacentHTML('beforebegin',replyDraft()); form.querySelector('input').focus();}
    }),toolLocal("react","Add reaction",()=>toolPanel("Add reaction",field("Emoji or short reaction","text","text","","off","","🙏 or Amen"),{save:"Add Reaction",submit:async fd=>{
      const text=toolVal(fd,"text"); if(!text || text.length>20) throw new Error("Enter an emoji or up to 20 characters.");
      await API.tools("POST",toolMsg(id,"/reaction"),{text,add:true}); toolDone(); await toolReload(key);
    }})),toolLocal("forward","Forward",()=>toolForward(m,key))];
    if(m.canEdit || (m.canEdit==null && (m.sender||{}).username===meName() && !m.att)) actions.push(toolLocal("edit","Edit",()=>toolEdit(m,key)));
    if(m.canDelete || (m.canDelete==null && (m.sender||{}).username===meName())) actions.push(toolLocal("delete","Delete",()=>toolPanel("Delete message?",'<p class="bf-muted">This message will be removed for everyone here.</p>',{save:"Delete Message",submit:async()=>{
      await API.tools("DELETE",toolMsg(id)); toolDone("Message deleted"); await toolReload(key);
    }}),true));
    if(k && k.joined) actions.push(toolLocal("report","Report",()=>toolPanel("Report a message",toolText("reason","Why are you reporting this?")+toolCheck("serious","Send only to the server owner (serious)","1",false)+'<p class="bf-muted bf-small">Otherwise, it goes to the server owner and roles allowed to handle reports.</p>',{save:"Send Report",submit:async fd=>{
      await API.tools("POST",toolMsg(id,"/report"),{reason:toolVal(fd,"reason"),serious:fd.has("serious")}); toolDone("Report sent");
    }})));
    toolPanel("Message actions",m.text?'<p class="bf-tool-excerpt">'+esc(m.text)+'</p>':'', {actions});
  }
  async function toolForward(m,key) {
    const com=key.startsWith("channel:") && S.view && S.view.type==="community" ? toolAccess(S.view.id) : null;
    const ch=com && toolDetails(key), restricted=ch && (ch.private || com.visibility==='invite');
    let opts = restricted ? toolOption('channel:'+com.id+':'+ch.id,com.name+' / #'+ch.name) : (dget('chats')||[]).map(c=>toolOption('chat:'+c.id,'Message '+c.title)).join('');
    if(!restricted) {
      const ks=(dget('coms')||[]).slice(0,15), data=await Promise.allSettled(ks.map(k=>API.getCommunity(k.id)));
      for(const res of data) if(res.status==='fulfilled') {const k=res.value; opts+=k.channels.filter(c=>!c.announcement || (k.powers||[]).includes('postAnnouncements')).map(c=>toolOption('channel:'+k.id+':'+c.id,k.name+' / #'+c.name)).join('');}
    }
    toolPanel("Forward message",'<p class="bf-tool-excerpt">'+esc(m.text||m.forwarded||'Message')+'</p>'+toolSelect("target","Send to",opts),{save:"Forward Message",submit:async fd=>{
      const [kind,a,b]=toolVal(fd,"target").split(":"); if(!a) throw new Error("Choose a destination.");
      if(kind==='chat') await API.sendMessage(a,{forwardId:m.id}); else await API.postToChannel(a,b,{forwardId:m.id});
      toolDone("Message forwarded"); await toolReload(key);
    }});
  }
  let draftReply;
  const replyDraft = () => draftReply && draftReply.key===PL.key ? '<div class="bf-reply-draft"><span>Replying to '+esc(draftReply.from)+': '+esc(draftReply.text)+'</span>'+ibtn("cancelreply",I.x,"Cancel reply")+'</div>' : '';
  function toolPoll() {
    const key=PL.key, v=S.view, ch=v && v.type==='community' && key.startsWith('channel:') ? key.slice(8):null;
    if(!v || !key) return;
    const opts=Array.from({length:4},(_,i)=>field("Option "+(i+1)+(i>1?" (optional)":""),"o"+i,"text","","off")).join("");
    toolPanel("Create poll",toolText("text","Question","",2000)+opts,{save:"Post Poll",submit:async fd=>{
      const body={text:toolVal(fd,"text"),poll:[0,1,2,3].map(i=>toolVal(fd,"o"+i)).filter(Boolean)};
      if(ch) await API.postToChannel(v.id,ch,body); else await API.sendMessage(v.id,body);
      toolDone("Poll posted"); await toolReload(key);
    }});
  }
  function toolSearch(id, q="", rows=null) {
    const actions=(rows||[]).map((r,i)=>toolLocal("s"+i,"Open #"+r.channel,()=>{ toolClose(); showView({type:"community",id,channel:r.channelId,around:r.message.id,match:+r.message.n}); }));
    toolPanel("Search server messages",field("Search messages","q","search",q,"off")+(rows?(rows.length?rows.map((r,i)=>'<div class="bf-tool-result"><b>#'+esc(r.channel)+'</b><p>'+esc((r.message.text||r.message.forwarded||"").slice(0,240))+'</p><button type="button" class="bf-btn bf-btn-sm" data-tool="'+actions[i].key+'">Open Message</button></div>').join(""):'<p class="bf-muted">No matching messages.</p>'):''),{save:"Search",actions:[],submit:async fd=>{
      const x=toolVal(fd,"q"); if(!x) throw new Error("Enter words to search for."); const j=await API.tools("GET",toolCS(id,"search"),{q:x}); toolSearch(id,x,j.results);
    }, handlers:actions});
  }
  const toolRoleList = async id => (await API.tools("GET",toolCS(id,"roles"))).roles;
  const POWER_LABELS = {deleteMessages:"Delete other people's messages",kick:"Kick members",ban:"Ban and unban members",manageChannels:"Manage channels",postAnnouncements:"Post in announcement channels",pingRoles:"Use custom role pings",pingEveryone:"Ping everyone",reviewReports:"Review normal reports"};
  async function toolRoles(id) {
    const rs=await toolRoleList(id);
    toolPanel("Server Roles", rs.length?'<ul class="bf-mini">'+rs.map(r=>'<li><span>'+roleName(r.name,r.color)+'</span><button type="button" data-tool="'+esc(r.id)+'" class="bf-btn bf-btn-sm">Edit</button></li>').join("")+'</ul>':'<p class="bf-muted">No custom roles yet.</p>',{actions:[toolLocal("create","Create Role",()=>toolRole(id))],handlers:rs.map(r=>toolLocal(r.id,"Edit",()=>toolRole(id,r)))});
  }
  function toolRole(id,r) {
    const path=toolCS(id,"roles"+(r?"/"+r.id:""));
    toolPanel(r?"Edit Role":"Create Role",field("Role name","name","text",r&&r.name||"","off")+field("Role color","color","color",r&&r.color||"#c9a867")+Object.entries(POWER_LABELS).map(([p,label])=>toolCheck("powers",label,p,r&&r.powers.includes(p))).join(""),{save:"Save Role",actions:r?[toolLocal("del","Remove Role",()=>toolPanel("Remove role?",'<p class="bf-muted">Members will lose the powers and channel access this role provides.</p>',{save:"Remove Role",submit:async()=>{await API.tools("DELETE",path); toast("Role removed"); await toolRoles(id);}}),true)]:[],submit:async fd=>{
      await API.tools(r?"PATCH":"POST",path,{name:toolVal(fd,"name"),color:toolVal(fd,"color"),powers:fd.getAll("powers")}); toast("Role saved"); await toolRoles(id);
    }});
  }
  async function toolMember(id, user) {
    const k=toolAccess(id), data=await API.getCommunityMembers(id), member=data.members.find(x=>x.username===user);
    if(!member || member.me || member.role==="Owner") return;
    const path=toolCS(id,"member/"+encodeURIComponent(user)), rs=k.isOwner?await toolRoleList(id):[];
    const options=rs.map(r=>toolCheck("roles",r.name,r.id,(member.roles||[]).some(x=>x.id===r.id))).join("");
    const mod=action=>toolPanel(action==='ban'?"Ban member?":"Kick member?",'<p class="bf-muted">'+esc('@'+user+(action==='ban'?' cannot rejoin this server until unbanned.':' will be removed from this server.'))+'</p>',{save:action==='ban'?"Ban Member":"Kick Member",submit:async()=>{
      await API.tools("POST",path,{action}); toolDone(action==='ban'?"Member banned":"Member kicked"); delete DS.d["mem:"+id]; renderMain({keep:true});
    }});
    const actions=['kick','ban'].filter(p=>toolPower(id,p)).map(p=>toolLocal(p,p==='ban'?"Ban Member":"Kick Member",()=>mod(p),true));
    toolPanel("Manage @"+user, options || '<p class="bf-muted">'+(k.isOwner?'Create a role before assigning it.':'Choose an action below.')+'</p>',{actions,save:options?"Save Roles":null,submit:async fd=>{
      await API.tools("POST",path,{action:"roles",roleIds:fd.getAll("roles")}); toolDone("Roles saved"); delete DS.d["mem:"+id]; renderMain({keep:true});
    }});
  }
  async function toolChannel(id,chId) {
    const owner=toolAccess(id).isOwner, ch=chId?await API.getChannel(id,chId):{}, roles=owner?await toolRoleList(id):[];
    toolPanel(chId?"Channel Settings":"Create Channel",field("Channel name","name","text",ch.name||"","off","","general")+field("Topic","topic","text",ch.topic||"","off")+field("Slow mode (seconds, 0 for off)","speed","number",String(ch.slowSeconds||0))+toolCheck("announcement","Announcement channel","1",ch.announcement)+(owner?toolCheck("private","Private channel","1",ch.private)+'<p class="bf-muted bf-small">For private channels, choose roles or enter the usernames allowed in.</p>'+roles.map(r=>toolCheck("roles",r.name,r.id,(ch.roleIds||[]).includes(r.id))).join("")+field("Allowed usernames, separated by commas","users","text",(ch.usernames||[]).join(", "),"off"):''),{save:chId?"Save Channel":"Create Channel",submit:async fd=>{
      const body={name:toolVal(fd,"name"),topic:toolVal(fd,"topic"),slowSeconds:Number(toolVal(fd,"speed")),announcement:fd.has("announcement")};
      if(owner){body.private=fd.has("private");body.roleIds=fd.getAll("roles");body.usernames=toolVal(fd,"users").split(",").map(s=>s.trim().replace(/^@/,"")).filter(Boolean);}
      const r=await API.tools(chId?"PATCH":"POST",toolCS(id,"channels"+(chId?"/"+chId:"")),body); toolDone(chId?"Channel saved":"Channel created"); delete DS.d["ch:"+(chId||r.id)]; await fetchKey("com:"+id,()=>API.getCommunity(id)); showView({type:"community",id,channel:chId||r.id});
    }});
  }
  async function toolPings(id) {
    const path=toolCS(id,"pings"), j=await API.tools("GET",path), owner=toolAccess(id).isOwner, rs=owner?await toolRoleList(id):[];
    const actions=j.pings.map(p=>toolLocal(p.id,"Remove",async()=>{await API.tools("DELETE",path+"/"+p.id); toast("Ping removed"); await toolPings(id);}));
    toolPanel("Custom Pings",'<p class="bf-muted">Use @username to ping one person. Allowed roles can use @everyone or a custom ping below.</p>'+j.pings.map(p=>'<div class="bf-tool-result"><b>@ping:'+esc(p.label)+'</b> '+esc(p.role)+(owner?' <button type="button" data-tool="'+esc(p.id)+'" class="bf-btn bf-btn-sm">Remove</button>':'')+'</div>').join('')+(owner&&rs.length?field("New ping label","label","text","","off","","leaders")+toolSelect("role","Notify people with this role",rs.map(r=>toolOption(r.id,r.name)).join("")):''),{save:owner&&rs.length?"Create Ping":null,handlers:actions,submit:async fd=>{
      await API.tools("POST",path,{label:toolVal(fd,"label"),roleId:toolVal(fd,"role")}); toast("Custom ping created"); await toolPings(id);
    }});
  }
  async function toolBans(id) {
    const j=await API.tools("GET",toolCS(id,"bans")), actions=j.bans.map(r=>toolLocal(r.user.username,"Unban",async()=>{await API.tools("POST",toolCS(id,"member/"+encodeURIComponent(r.user.username)),{action:"unban"}); toast("Member unbanned"); await toolBans(id);}));
    toolPanel("Banned Members",j.bans.length?j.bans.map(r=>'<div class="bf-tool-result"><b>@'+esc(r.user.username)+'</b> <button type="button" class="bf-btn bf-btn-sm" data-tool="'+esc(r.user.username)+'">Unban</button></div>').join(""):'<p class="bf-muted">No banned members.</p>',{handlers:actions});
  }
  async function toolReports(id) {
    const path=id?toolCS(id,"reports"):"/app-reports", j=await API.tools("GET",path), actions=j.reports.filter(r=>!r.resolved).map(r=>toolLocal(r.id,"Mark Reviewed",async()=>{await API.tools("PATCH",path+"/"+r.id,{}); await toolReports(id);}));
    toolPanel(id?"Server Reports":"Bibley App Reports",j.reports.length?j.reports.map(r=>'<div class="bf-tool-result"><b>'+esc(r.path==='serious'?'Serious report':r.path==='app'?'App report':'Message report')+(r.channel?' in #'+esc(r.channel):'')+'</b><small class="bf-muted"> by @'+esc(r.from.username)+'</small><p>'+esc(r.reason)+'</p>'+(r.excerpt?'<blockquote class="bf-tool-excerpt">'+esc(r.excerpt)+'</blockquote>':'')+(r.resolved?'<small>Reviewed</small>':'<button type="button" class="bf-btn bf-btn-sm" data-tool="'+esc(r.id)+'">Mark Reviewed</button>')+'</div>').join(""):'<p class="bf-muted">No reports yet.</p>',{handlers:actions});
  }
  function toolAppReport() {
    toolPanel("Report a Bibley App Issue",toolText("reason","What happened?")+'<p class="bf-muted bf-small">This goes to Bibley’s app owner, not to a server. Don’t include passwords or private messages.</p>',{save:"Send App Report",submit:async fd=>{await API.tools("POST","/app-reports",{reason:toolVal(fd,"reason")}); toolDone("App report sent");}});
  }
  const roleName = (t,color) => /^#[\da-f]{6}$/i.test(color||"") ? '<b class="bf-role-name" style="--bf-role-color:'+esc(color)+'">'+esc(t)+'</b>' : '<b>'+esc(t)+'</b>';
  async function toolReadIcon(file) {
    if(!file || !file.size) return undefined;
    if(file.size>12*1024*1024 || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Choose a PNG, JPEG or WebP under 12 MB.");
    const u=URL.createObjectURL(file), img=new Image();
    try {
      img.src=u; await img.decode();
      const dims=[96,72,48,32];
      for (const n of dims) {
        const c=document.createElement('canvas'); c.width=c.height=n;
        const d=Math.min(img.naturalWidth,img.naturalHeight), x=(img.naturalWidth-d)/2, y=(img.naturalHeight-d)/2;
        c.getContext('2d').drawImage(img,x,y,d,d,0,0,n,n);
        const out=c.toDataURL('image/png'); if(out.length<=24000) return out;
      }
      throw new Error('Could not resize this image.');
    } finally { URL.revokeObjectURL(u); }
  }

  function verseBlock(v) {
    if (!v) return "";
    return '<div class="bf-verse"><div class="bf-verse-ref">' + esc(v.ref) + (v.version ? ' <small>' + esc(String(v.version).toUpperCase()) + "</small>" : "") + "</div>" +
      (v.text ? '<div class="bf-verse-t">' + esc(v.text) + "</div>" : "") +
      (v.b != null ? '<button type="button" class="bf-link" data-act="goverse" data-b="' + (+v.b) + '" data-c="' + (+v.c || 1) + '">Open passage</button>' : "") + "</div>";
  }
  const INV_RE = /[?&#]invite=([a-z0-9]{6,16})/i;
  // 10.11.7 a shared note in a message: its title and an Open in Notebook button
  const noteCard = a => a && a.kind === "note" && a.id ? '<div class="bf-notecard">' + '<span class="bf-notecard-ic">' + I.noteS + '</span><span class="bf-notecard-t"><b>' + esc(a.title || "Shared note") + "</b><small>" + (a.call ? "Call notebook" : "Shared note") + " &middot; everyone here can edit</small></span>" +
    '<button type="button" class="bf-btn bf-btn-sm bf-btn-goldline" data-act="opennb" data-id="' + esc(a.id) + '">Open in Notebook</button></div>' : "";
  function msgEntry(m) {
    if(m.deleted) return '<article class="bf-msg bf-muted" data-n="'+(+m.n||0)+'"><em>Message deleted</em></article>';
    const s = m.sender || {}, mine = s.username === meName(), inv = m.text && m.text.match(INV_RE);
    const attrs = ' data-id="'+esc(m.id)+'"';
    const preview = m.reply ? '<blockquote class="bf-reply-preview"><b>'+esc(m.reply.from)+'</b> '+esc(m.reply.text)+'</blockquote>' : '';
    const fwd = m.forwarded ? '<blockquote class="bf-reply-preview"><b>Forwarded message</b><br>'+esc(m.forwarded)+'</blockquote>' : '';
    const reactions = (m.reactions||[]).map(r=>btn("reactchip",esc(r.text)+' '+r.count,"bf-btn-sm bf-reaction"+(r.mine?" bf-btn-goldline":""),attrs+' data-react="'+esc(r.text)+'" aria-pressed="'+r.mine+'"')).join('');
    const poll = m.poll ? '<div class="bf-poll">'+m.poll.map((o,i)=>btn("pollvote",esc(o.text)+' <small>'+o.count+'</small>',"bf-btn-sm"+(o.mine?" bf-btn-goldline":""),attrs+' data-choice="'+i+'" aria-pressed="'+o.mine+'"')).join('')+'</div>' : '';
    const enabled = !PL.key.startsWith('channel:') || (S.view && toolAccess(S.view.id).joined);
    return '<article class="bf-msg' + (mine ? " bf-me" : "") + '" data-n="' + (+m.n || 0) + '">' + av(s.name, mine, s.username) + '<div class="bf-msg-c"><div class="bf-msg-h"><span class="bf-msg-n">' + roleName(s.name||"",m.color) + ' <span class="bf-handle">@' + esc(s.username) + '</span></span><time>' + esc(stamp(m.at)) + (m.edited?' · edited':'') + '</time>' + (enabled?btn("msgtools","···","bf-btn-sm bf-msg-action",attrs+' aria-label="Message actions"'):'') + '</div>' + preview + fwd +
      (m.text ? '<p class="bf-msg-t">' + esc(m.text) + "</p>" : "") + verseBlock(m.verse) + noteCard(m.att) + poll + (reactions?'<div class="bf-reactions">'+reactions+'</div>':'') +
      (inv ? '<button type="button" class="bf-invcard" data-act="joininvite" data-code="' + esc(inv[1].toLowerCase()) + '">' + I.link + "<span>Server invite</span><b>Open</b></button>" : "") + "</div></article>";
  }
  function stream(msgs, empty) {
    return '<div class="bf-stream" tabindex="0" aria-label="Messages">' + (msgs.length ? msgs.map(msgEntry).join("") : '<div class="bf-empty-row">' + esc(empty || "No messages yet. Say hello.") + "</div>") + "</div>";
  }
  const composer = (act, ph) => replyDraft()+'<form class="bf-composer" data-form="' + act + '">'+ibtn("newpoll",I.plus,"Create poll", "", "bf-tool-plus")+'<input class="bf-input" type="text" name="text" maxlength="2000" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '" autocomplete="off"><button type="submit" class="bf-cb bf-cb-send" aria-label="Send" title="Send">' + I.sendC + "</button></form>";
  function scrollStream() { const s = main && main.querySelector(".bf-stream"); if (s) s.scrollTop = s.scrollHeight; }
  function field(label, name, type, val, ac, cls, ph) {
    const id = "bf-f-" + name + "-" + Math.random().toString(36).slice(2, 6);
    return '<label class="bf-field" for="' + id + '"><span class="bf-label">' + esc(label) + '</span><input id="' + id + '" class="bf-input' + (cls ? " " + cls : "") + '" type="' + type + '" name="' + name + '" value="' + esc(val) + '" autocomplete="' + ac + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + (type !== "password" ? ' maxlength="120"' : "") + "></label>";
  }
  // 2026-12-26 "Choose a picture": one tap on a premade picture saves it (stored as "preset:<id>"); Initials / Remove go back to the letter
  function avatarPicker(p) {
    const A = window.BibleyAvatars; if (!A) return "";
    const cur = A.norm(p.avatar != null ? p.avatar : A.get(p.username) || ""), ck = '<i class="bf-avpick-ck" aria-hidden="true">' + I.check + "</i>";
    const tile = (val, label, inner, extra) => '<button type="button" class="bf-avpick-t' + (extra || "") + (cur === val ? " on" : "") + '" role="radio" aria-checked="' + (cur === val) + '" aria-label="' + esc(label) + '" title="' + esc(label) + '" data-act="avpick" data-av="' + esc(val) + '">' + inner + ck + "</button>";
    return '<section class="bf-fsec bf-avpick"><div class="bf-avpick-h"><h3 class="bf-fh">Choose a picture</h3>' +
      '<button type="button" class="bf-btn bf-btn-sm bf-btn-quiet bf-avpick-rm" data-act="avpick" data-av=""' + (cur ? "" : " hidden") + ">Remove picture</button></div>" +
      '<p class="bf-muted bf-small">Tap one to use it. Friends see it in Fellowship, chats, servers and calls.</p>' +
      '<div class="bf-avpick-g" role="radiogroup" aria-label="Profile picture">' +
      tile("", "Initials", '<span class="bf-avpick-ini" style="--h:' + hue(p.username) + '">' + esc(String(p.name || p.username || "?").trim().charAt(0).toUpperCase() || "?") + "</span>", " bf-avpick-none") +
      A.PRESETS.map(x => tile(x.value, x.name, '<img src="' + esc(x.src) + '" alt="" draggable="false" decoding="async">')).join("") +
      '</div><div class="bf-avpick-st" role="status" aria-live="polite"></div></section>';
  }
  async function pickAvatar(b) {
    const A = window.BibleyAvatars, val = A ? A.norm(b.dataset.av || "") : "", me = meName(); if (!A || !me) return;
    const sec = b.closest(".bf-avpick") || main, st = sec.querySelector(".bf-avpick-st"), before = A.get(me) || "";
    const mark = v => { sec.querySelectorAll(".bf-avpick-t").forEach(t => { const on = (t.dataset.av || "") === v; t.classList.toggle("on", on); t.setAttribute("aria-checked", String(on)); }); const rm = sec.querySelector(".bf-avpick-rm"); if (rm) rm.hidden = !v; };
    const paintMe = () => { const card = main.querySelector(".bf-profile-id .bf-av"); if (card) card.outerHTML = av((S.session && S.session.user && S.session.user.name) || me, true, me); paintSide(); };
    mark(val); A.set(me, val); paintMe(); if (st) { st.className = "bf-avpick-st"; st.textContent = "Saving…"; }
    try {
      const p = await API.saveProfile({ avatar: val });
      applyProfile(p); A.set(me, p.avatar || ""); mark(p.avatar || ""); paintMe();
      if (st && st.isConnected) { st.className = "bf-avpick-st ok"; st.textContent = p.avatar ? "Picture saved." : "Back to your initials."; }
    } catch (err) {
      A.set(me, before); mark(before); paintMe();
      if (err && err.signedOut) return signedOutNow(err);
      if (st) { st.className = "bf-avpick-st err"; st.textContent = errText(err); }
    }
  }
  function check(name, label, hint, on) { return sw(' name="' + name + '"' + (on ? " checked" : ""), label, hint); }
  const radio = (name, val, title, sub, on, ic) => '<label class="bf-check bf-check-row bf-radio">' + (ic ? '<span class="bf-avw bf-avnote">' + ic + "</span>" : "") + '<span class="bf-check-t"><span>' + esc(title) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + '</span><input type="radio" name="' + name + '" value="' + esc(val) + '"' + (on ? " checked" : "") + "></label>";

  function accountFormHTML() {
    const s = S.session || {};
    if (s.moving || s.expired) return '<div class="bf-form bf-titlepage"><div class="bf-tp-kicker">Bibley</div><h2 class="bf-tp-title">Fellowship</h2><div class="bf-tp-rule"></div>' + gate() + "</div>";
    return '<div class="bf-form bf-titlepage"><div class="bf-tp-kicker">Bibley</div><h2 class="bf-tp-title">Fellowship</h2><div class="bf-tp-rule"></div><p class="bf-tp-line">Read together. Pray together. Study together.</p>' +
      '<form data-form="claim" class="bf-fields">' + field("Display Name", "name", "text", "", "name", "bf-input-serif", "Your name") + field("@username", "username", "text", "", "username", "", "3 to 24 letters, numbers, _ or -") +
      '<button type="submit" class="bf-btn bf-btn-gold bf-btn-block">Start Fellowship</button>' + flashRow("auth") +
      '<p class="bf-muted bf-small">This becomes your Bibley account on this device, with no password needed. Add one later in Settings to use it on another device.</p>' +
      btn("opensettings", "I already have a Bibley account", "bf-btn-quiet bf-btn-block") + "</form></div>";
  }
  async function viewSettings(v) {
    const page = v.page || "account", title = (SETTINGS.find(x => x[0] === page) || [0, "Settings"])[1];
    if (page === "app") return head(title, "") + '<div class="bf-dbody bf-form"><section class="bf-fsec"><p class="bf-muted">Your Bibley account, password, devices and Cloud Sync live in the app Settings.</p><div class="bf-btnrow">' + btn("opensettings", "Open Account Settings", "bf-btn-gold") + "</div></section></div>";
    if (page === "calls") {
      const vc = window.BibleyVoiceClean, np = "Notification" in window ? Notification.permission : "unsupported";
      return head(title, "") + '<form class="bf-dbody bf-form" data-form="prefs"><section class="bf-fsec"><h3 class="bf-fh">Incoming Calls</h3>' +
        sw(' data-pref="ring"' + (prefs().ring ? " checked" : ""), "Ringtone", "Play a soft ring when a friend calls you, on any screen in Bibley.") +
        '<div class="bf-sw-row bf-check"><span class="bf-check-t"><span>Alerts when Bibley is in the background</span><small>' + esc(np === "granted" ? "On. A call shows as a notification while Bibley is open in another tab." : np === "denied" ? "Blocked in your browser settings." : np === "unsupported" ? "This browser can't show notifications." : "Show a notification for a call while Bibley is in another tab.") + "</small></span>" +
        (np === "default" ? btn("notifyperm", "Turn On", "bf-btn-sm") : "") + "</div></section>" +
        (vc ? '<section class="bf-fsec"><h3 class="bf-fh">Your Voice</h3>' + sw(' data-pref="clean"' + (vc.enabled() ? " checked" : ""), "Clean my voice", "Removes background noise from your microphone before friends hear it (voiceclean " + esc(vc.version) + ").") + "</section>" : "") +
        flashRow("prefs") + "</form>";
    }
    const p = await load("me", FETCH.me).then(m => m.profile);
    if (page === "privacy") return head(title, "") + '<form class="bf-dbody bf-form" data-form="privacy"><section class="bf-fsec"><h3 class="bf-fh">Presence</h3>' +
      check("showOnline", "Show Online Status", "Friends see a green dot on your picture while you use Bibley.", p.showOnline) + "</section>" +
      '<section class="bf-fsec"><h3 class="bf-fh">Who Can Reach You</h3>' + check("allowCommunityDM", "Direct Messages from Server Members", "People in servers you joined can start a chat with you.", p.allowCommunityDM) +
      check("callsFriendsOnly", "Voice Calls from Friends Only", "People who are not your friends cannot ring you.", p.callsFriendsOnly) + "</section>" +
      '<section class="bf-fsec"><h3 class="bf-fh">Reading</h3>' + check("shareReading", "Share what I'm reading", "Friends and people in your servers see the verse you're on under your name, and can tap it to open it. Off clears it.", p.shareReading !== false) + "</section>" + flashRow("privacy") + "<p class=\"bf-muted bf-small\">Changes save as you switch them.</p></form>";
    return head(title, "") + '<form class="bf-dbody bf-form" data-form="profile"><section class="bf-fsec bf-profile-card"><div class="bf-banner" style="--h:' + hue(p.username) + '"></div><div class="bf-profile-id">' + avDot({ name: p.name, username: p.username, online: p.showOnline }, true) +
      '<span><b class="bf-serif">' + esc(p.name) + "</b><small>@" + esc(p.username) + "</small></span></div></section>" +
      avatarPicker(p) +
      '<section class="bf-fsec"><h3 class="bf-fh">Profile</h3>' + field("Display Name", "name", "text", p.name, "name", "bf-input-serif") +
      '<div class="bf-field"><span class="bf-label">@username</span><div class="bf-serif">@' + esc(p.username) + '</div><small class="bf-muted bf-small">Friends find you by this name.</small></div>' +
      field("Study Status", "status", "text", p.status, "off", "", "Reading through Isaiah") + "</section>" +
      '<section class="bf-fsec bf-session"><div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Save Changes</button></div>' + flashRow("profile") +
      (p.hasPassword ? "" : '<p class="bf-muted bf-small">Your account has no password yet. Set one in Bibley Account &amp; Sync to sign in on another device.</p>') + "</section></form>";
  }

  async function renderMain(o) {
    const keep = !!(o && o.keep);
    const v = S.view, my = ++genM;
    if (keep && (!v || (v.type !== "chat" && v.type !== "community"))) return;
    let snap = null;
    if (keep) {
      const inp = main.querySelector(".bf-composer input"), st = main.querySelector(".bf-stream");
      snap = { text: inp ? inp.value : "", focus: !!inp && document.activeElement === inp, sel: inp ? [inp.selectionStart, inp.selectionEnd] : null,
        bottom: st ? st.scrollHeight - st.scrollTop - st.clientHeight < 80 : true, top: st ? st.scrollTop : 0, view: viewKey(v) };
    }
    S.mkeys = new Set();
    let out = "";
    PL.key = ""; PL.m = 0;
    try {
      if (!v) out = emptyMain();
      else if (v.type === "chat") out = await viewChat(v);
      else if (v.type === "newdm" || v.type === "newchat") out = await viewNewChat();
      else if (v.type === "community") out = await viewCommunity(v);
      else if (v.type === "newcom") out = viewNewCommunity();
      else if (v.type === "addserver") out = viewAddServer();
      else if (v.type === "joininvite") out = await viewJoinInvite(v);
      else if (v.type === "invite") out = await viewInvite(v);
      else if (v.type === "srvsettings") out = await viewSrvSettings(v);
      else if (v.type === "newchan") out = viewNewChannel(v);
      else if (v.type === "discoverhome") out = emptyMain();
      else if (v.type === "note") out = await viewNote(v);
      else if (v.type === "newnote") out = await viewNewNote(v);
      else if (v.type === "call") out = viewCall();
      else if (v.type === "share") out = await viewShare(v);
      else if (v.type === "settings") out = await viewSettings(v);
      else if (v.type === "account") out = '<div class="bf-dbody bf-acc-main">' + accountFormHTML() + "</div>";
    } catch (e) { if (e && e.signedOut) { signedOutNow(e); return; } out = head("Fellowship", "") + '<div class="bf-dbody"><div class="bf-status bf-status-err">' + esc(errText(e)) + "</div></div>"; }
    if (my !== genM) return;
    main.innerHTML = out;
    main.dataset.view = v ? v.type : "";
    if (keep && snap && snap.view === viewKey(v)) {
      const inp = main.querySelector(".bf-composer input"); if (inp) { inp.value = snap.text; if (snap.focus) { inp.focus(); try { inp.setSelectionRange(snap.sel[0], snap.sel[1]); } catch (e) {} } }
      const st = main.querySelector(".bf-stream"); if (st) st.scrollTop = snap.bottom ? st.scrollHeight : snap.top;
    } else if (v && (v.type === "chat" || v.type === "community")) {
      if(v.match){const el=main.querySelector('[data-n="'+(+v.match)+'"]'); if(el){el.scrollIntoView({block:"center"}); el.classList.add("bf-match");} else scrollStream(); v.match=null;} else scrollStream();
    }
    if (v && v.type === "call") { meterPaint(); paintVideo(); }
    paintCallNb();
    if (!keep) pollSoon();
  }
  function emptyMain() {
    const line = { home: "Choose a conversation, or start a new one.", server: "Choose a channel.", discover: "Choose a public server to preview it, or join one with an invite.", friends: "Message, call or share a note with a friend.", notes: "Choose a shared note to open it.", settings: "" }[S.sec] || "";
    return '<div class="bf-blank">' + (S.sec === "home" ? '<span class="bf-blank-ic">' + bubble(44) + "</span>" : "") + '<div class="bf-tp-kicker">Bibley</div><h2 class="bf-tp-title">Fellowship</h2><div class="bf-tp-rule"></div><p class="bf-tp-line">' + esc(line) + "</p></div>";
  }
  function setStream(key, msgs) { PL.key = key; PL.m = msgs.reduce((a, m) => Math.max(a, +m.n || 0), 0); }

  async function viewChat(v) {
    const c = await load("chat:" + v.id, () => API.getChat(v.id));
    const sub = "@" + esc(c.username);
    const right = ibtn("callchat", I.call, "Start Voice Call", ' data-id="' + esc(c.id) + '"', "bf-ib-ring") + ibtn("chatnote", I.note, "Shared Note", ' data-id="' + esc(c.id) + '"', "bf-ib-ring");
    setStream("chat:" + c.id, c.messages);
    const last = PL.m;
    const row = (dget("chats") || []).find(x => x.id === c.id);
    if (last && (!row || row.unread)) {
      if (row) { const ch = dget("chats").map(x => x.id === c.id ? Object.assign({}, x, { unread: 0 }) : x); dset("chats", ch); }
      API.markChatRead(c.id, last).catch(() => {});
    }
    const lead = avDot({ name: c.title, username: c.username, online: c.online });
    const thread = '<div class="bf-thread">' + flashRow("chat") + stream(c.messages, "This is the beginning of your conversation with " + c.title + ".") + composer("chatsend", "Message @" + c.username) + "</div>";
    return head(c.title, sub, right, lead) + '<div class="bf-split">' + thread + "</div>";
  }
  async function viewNewChat() {
    const d = await load("friends", FETCH.friends);
    const rows = d.friends.length ? '<ul class="bf-rows bf-rows-boxed">' + d.friends.map(u => '<li><button type="button" class="bf-row" data-act="fmsg" data-u="' + esc(u.username) + '">' + avDot(u) + '<span class="bf-row-l"><span class="bf-row-t">' + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + "</span></span>" + I.chev + "</button></li>").join("") + "</ul>"
      : '<div class="bf-empty-row">No friends yet. Use Add Friends first.</div>';
    return head("New Message", "Message one friend. For a group, make a server.") + '<div class="bf-dbody bf-pad"><h3 class="bf-sec">Direct Message</h3>' + rows +
      '<div class="bf-btnrow bf-mt">' + btn("addserver", "Make a Server for a Group", "bf-btn-quiet") + "</div></div>";
  }
  function viewAddServer() {
    return head("Add a Server", "Your servers are where you read and pray together") + '<div class="bf-dbody bf-pad bf-addsrv">' +
      '<button type="button" class="bf-bigopt" data-act="newcom">' + '<span class="bf-srv bf-srv-ic">' + I.plus + '</span><span><b>Create My Own</b><small>For your church, small group, class or family</small></span>' + I.chev + "</button>" +
      '<h3 class="bf-sec">Have an invite already?</h3><form class="bf-form bf-form-inline" data-form="joincode"><label class="bf-field"><span class="bf-label">Invite link or code</span><input class="bf-input" name="code" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="' + esc(inviteUrl("hTKzmak2")) + '"></label>' +
      flashRow("joincode") + '<div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Join Server</button></div></form>' +
      '<button type="button" class="bf-bigopt" data-act="sec" data-sec="discover">' + '<span class="bf-srv bf-srv-ic">' + I.compassL + '</span><span><b>Explore Public Servers</b><small>Find a community in the Bibley directory</small></span>' + I.chev + "</button></div>";
  }
  function viewNewCommunity() {
    return head("Create a Server", "Give it a name and choose who can find it") + '<form class="bf-dbody bf-form" data-form="createcom">' +
      field("Server Name", "name", "text", "", "off", "bf-input-serif", "Through the Bible in a Year") +
      '<label class="bf-field"><span class="bf-label">About (optional)</span><input class="bf-input" type="text" name="about" maxlength="500" autocomplete="off" placeholder="What you read and when"></label>' +
      '<div class="bf-field"><span class="bf-label">Who can join</span><div class="bf-checklist bf-checklist-flat">' +
      radio("visibility", "invite", "Invite only", "Hidden from Discover. People join with an invite link from a member.", true, I.lock) +
      radio("visibility", "public", "Public", "Listed in Discover, so anyone on Bibley can find and join it.", false, I.globe) + "</div></div>" +
      flashRow("newcom") + '<div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Create Server</button>' + btn("back", "Cancel") + "</div></form>";
  }
  function viewNewChannel(v) {
    return head("Create Channel", "") + '<form class="bf-dbody bf-form" data-form="addchan" data-id="' + esc(v.id) + '">' +
      '<label class="bf-field"><span class="bf-label">Channel Name</span><span class="bf-hashin">' + I.hash + '<input class="bf-input" name="name" maxlength="40" placeholder="prayer-requests" autocomplete="off" autocapitalize="none"></span></label>' +
      '<label class="bf-field"><span class="bf-label">Topic (optional)</span><input class="bf-input" name="topic" maxlength="120" placeholder="What this channel is for" autocomplete="off"></label>' +
      flashRow("newchan") + '<div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Create Channel</button>' + btn("back", "Cancel") + "</div></form>";
  }
  async function viewJoinInvite(v) {
    let j = null, err = "";
    try { j = await API.getInvite(v.code); } catch (e) { if (e && e.signedOut) throw e; err = errText(e); }
    if (!j) return head("Join a Server", "") + '<div class="bf-dbody bf-pad"><div class="bf-status bf-status-err">' + esc(err) + '</div><div class="bf-btnrow">' + btn("addserver", "Try Another Invite") + "</div></div>";
    const k = j.community;
    return head("Join a Server", "") + '<div class="bf-dbody bf-pad"><div class="bf-invprev">' + srvIcon(k, "bf-srv-big") + '<div class="bf-label">You have been invited to join</div><h3 class="bf-tp-title bf-invname">' + esc(k.name) + "</h3>" +
      (k.about ? '<p class="bf-muted">' + esc(k.about) + "</p>" : "") + '<div class="bf-srv-meta">' + (k.visibility === "invite" ? I.lock + "Invite only" : I.globe + "Public") + " &middot; " + k.members.toLocaleString() + (k.members === 1 ? " member" : " members") + "</div>" +
      flashRow("joininvite") + (k.joined ? btn("server", "Open Server", "bf-btn-gold bf-btn-block", ' data-id="' + esc(k.id) + '"') : btn("acceptinvite", "Accept Invite", "bf-btn-gold bf-btn-block", ' data-code="' + esc(j.invite.code) + '"')) + "</div></div>";
  }
  async function viewInvite(v) {
    const k = await load("com:" + v.id, () => API.getCommunity(v.id));
    const inv = S.invite && S.invite.id === v.id ? S.invite : null;
    if (!inv) {
      S.invite = { id: v.id, loading: true };
      API.createInvite(v.id, {}).then(r => { if (S.invite && S.invite.id === v.id) { S.invite = { id: v.id, code: r.code, maxUses: r.maxUses, expires: r.expires }; if (S.view && S.view.type === "invite") renderMain(); } })
        .catch(e => { if (S.invite && S.invite.id === v.id) { S.invite = { id: v.id, err: errText(e) }; if (S.view && S.view.type === "invite") renderMain(); } });
    }
    const fr = await load("friends", FETCH.friends);
    const url = inv && inv.code ? inviteUrl(inv.code) : "";
    const box = inv && inv.err ? '<div class="bf-status bf-status-err">' + esc(inv.err) + "</div>" : '<div class="bf-linkbox"><input class="bf-input" readonly value="' + esc(url || "Making your link...") + '" aria-label="Invite link" data-sel="1"><button type="button" class="bf-btn bf-btn-gold" data-act="copyinvite"' + (url ? "" : " disabled") + ">Copy</button></div>";
    const life = inv && inv.code ? (inv.expires ? "Expires " + stamp(inv.expires) : "Never expires") + (inv.maxUses ? " &middot; " + inv.maxUses + (inv.maxUses === 1 ? " use" : " uses") : "") : "";
    const sent = S.invSent || {};
    return head("Invite People", esc(k.name)) + '<div class="bf-dbody bf-pad"><div class="bf-field"><span class="bf-label">Send a server invite link</span>' + box + '<small class="bf-muted bf-small">' + life + "</small></div>" +
      '<div class="bf-btnrow">' + (navigator.share ? btn("shareinvite", I.share + "<span>Share</span>", "bf-btn-sm", url ? "" : " disabled") : "") + btn("newinvite", "New Link", "bf-btn-sm", ' data-id="' + esc(k.id) + '" data-h="0"') + btn("newinvite", "24-Hour Link", "bf-btn-sm", ' data-id="' + esc(k.id) + '" data-h="24"') + btn("newinvite", "One-Use Link", "bf-btn-sm", ' data-id="' + esc(k.id) + '" data-h="0" data-max="1"') + "</div>" +
      flashRow("invite") + '<h3 class="bf-sec">Invite Friends</h3>' + (fr.friends.length ? '<ul class="bf-rows bf-rows-flat">' + fr.friends.map(u => '<li class="bf-req">' + avDot(u) + '<span class="bf-row-l"><span class="bf-row-t">' + esc(u.name) + '</span><span class="bf-row-s">@' + esc(u.username) + "</span></span>" +
        (sent[u.username] ? '<span class="bf-tag">Sent</span>' : btn("invitefriend", "Invite", "bf-btn-sm bf-btn-goldline", ' data-u="' + esc(u.username) + '"' + (url ? "" : " disabled"))) + "</li>").join("") + "</ul>" : '<div class="bf-empty-row">No friends yet. Copy the link and send it anywhere.</div>') +
      (k.isOwner ? '<div class="bf-btnrow bf-mt">' + btn("srvsettings", "Manage Invites in Server Settings", "bf-btn-quiet", ' data-id="' + esc(k.id) + '"') + "</div>" : "") + "</div>";
  }
  async function viewSrvSettings(v) {
    const k = await load("com:" + v.id, () => API.getCommunity(v.id));
    if (!k.isOwner) return head("Server Settings", esc(k.name)) + '<div class="bf-dbody bf-pad">' + flashRow("srvset") + '<div class="bf-btnrow">' + btn("leavecom", "Leave Server", "bf-btn-crimsonline", ' data-id="' + esc(k.id) + '"') + "</div></div>";
    let invs = [];
    try { invs = await API.getInvites(k.id); } catch (e) { if (e && e.signedOut) throw e; }
    return head("Server Settings", esc(k.name)) + '<form class="bf-dbody bf-form" data-form="srvsettings" data-id="' + esc(k.id) + '"><section class="bf-fsec"><h3 class="bf-fh">Overview</h3>' +
      field("Server Name", "name", "text", k.name, "off", "bf-input-serif") + '<label class="bf-field"><span class="bf-label">Server icon</span><input class="bf-input" type="file" name="icon" accept="image/png,image/jpeg,image/webp"></label>' + (k.icon?toolCheck("removeIcon","Remove current server icon","1",false):'') + '<label class="bf-field"><span class="bf-label">About</span><input class="bf-input" type="text" name="about" maxlength="500" autocomplete="off" value="' + esc(k.about || "") + '"></label></section>' +
      '<section class="bf-fsec"><h3 class="bf-fh">Who Can Join</h3><div class="bf-checklist bf-checklist-flat">' + radio("visibility", "invite", "Invite only", "Hidden from Discover. People need an invite link.", k.visibility === "invite", I.lock) +
      radio("visibility", "public", "Public", "Listed in Discover for everyone on Bibley.", k.visibility !== "invite", I.globe) + "</div></section>" +
      '<section class="bf-fsec bf-session"><div class="bf-btnrow"><button type="submit" class="bf-btn bf-btn-gold">Save Changes</button></div>' + flashRow("srvset") + "</section>" +
      '<section class="bf-fsec"><h3 class="bf-fh">Channels</h3><ul class="bf-mini">' + k.channels.map(ch => "<li><span><b># " + esc(ch.name) + "</b><small>" + esc(ch.topic || "") + "</small></span></li>").join("") + "</ul>" + btn("newchan", "Create Channel", "bf-btn-sm", ' data-id="' + esc(k.id) + '"') + "</section>" +
      '<section class="bf-fsec"><h3 class="bf-fh">Invites</h3>' + (invs.length ? '<ul class="bf-mini">' + invs.map(i => '<li><span><b class="bf-code">' + esc(i.code) + "</b><small>by @" + esc(i.by.username) + " &middot; " + i.uses + (i.maxUses ? "/" + i.maxUses : "") + " uses" + (i.expires ? " &middot; " + (i.expires < Date.now() ? "expired" : "expires " + esc(stamp(i.expires))) : "") + "</small></span>" + btn("revokeinvite", "Revoke", "bf-btn-sm bf-btn-quiet", ' data-code="' + esc(i.code) + '" data-id="' + esc(k.id) + '"') + "</li>").join("") + "</ul>" : '<div class="bf-muted bf-small">No invite links yet.</div>') + "</section>" +
      '<section class="bf-fsec bf-danger"><h3 class="bf-fh">Delete Server</h3><p class="bf-muted bf-small">Deletes every channel and post. This cannot be undone.</p><div class="bf-btnrow">' + btn("delcom", "Delete Server", "bf-btn-crimsonline", ' data-id="' + esc(k.id) + '"') + "</div></section></form>";
  }

  async function viewCommunity(v) {
    const k = await load("com:" + v.id, () => API.getCommunity(v.id));
    const chId = v.channel || S.lastCh[k.id] || (k.channels[0] && k.channels[0].id);
    const ch0 = k.channels.find(c => c.id === chId) || k.channels[0];
    if (!ch0) return head(k.name, "") + '<div class="bf-dbody"><div class="bf-empty-row">This server has no channels yet.</div></div>';
    S.lastCh[k.id] = ch0.id;
    const ch = v.around ? await API.getChannel(k.id,ch0.id,null,v.around) : ch0.private || k.visibility==="invite" ? await fetchKey("ch:"+ch0.id,()=>API.getChannel(k.id,ch0.id),1500) : await load("ch:" + ch0.id, () => API.getChannel(k.id, ch0.id));
    if(v.around) { dset("ch:"+ch0.id,ch,true); v.around=null; }
    S.mkeys.add("ch:"+ch0.id);
    setStream("channel:" + ch.id, ch.messages);
    if(S.pings && S.pings[k.id] && S.pings[k.id][ch.id]) { delete S.pings[k.id][ch.id]; API.tools("DELETE",toolCS(k.id,"mentions/"+ch.id)).catch(bgErr); }
    markSeen(k.id, k.last ? k.last.at : 0);
    const mOn = memOn();
    const right = (k.joined?ibtn("toolssearch", I.searchC, "Search server messages", ' data-id="'+esc(k.id)+'"',"bf-ib-ring"):'') + (toolPower(k.id,"manageChannels")?ibtn("chanset",I.gear,"Channel settings",' data-id="'+esc(k.id)+'" data-ch="'+esc(ch.id)+'"',"bf-ib-ring"):'') + ibtn("members", I.users, "Members", ' aria-pressed="' + mOn + '"', "bf-ib-ring" + (mOn ? " on" : "")) + (k.joined ? ibtn("invite", I.addUser, "Invite People", ' data-id="' + esc(k.id) + '"', "bf-ib-ring") : btn("joincom", "Join", "bf-btn-gold bf-btn-sm", ' data-id="' + esc(k.id) + '"'));
    const pane = '<div class="bf-thread">' + flashRow("channel") + flashRow("community") + stream(ch.messages, "Welcome to #" + ch.name + ". This is the start of the channel.") +
      (k.joined ? (ch.canPost===false?'<div class="bf-composer bf-muted">Only allowed roles can post announcements here.</div>':composer("chansend", "Message #" + ch.name)) : '<div class="bf-composer bf-joinrow"><span class="bf-muted">Join ' + esc(k.name) + " to post.</span>" + btn("joincom", "Join", "bf-btn-gold", ' data-id="' + esc(k.id) + '"') + "</div>") + "</div>";
    let info = "";
    if (mOn) {
      let ms = null;
      try { ms = await load("mem:" + k.id, () => API.getCommunityMembers(k.id)); } catch (e) { if (e && e.signedOut) throw e; }
      const meU = meName();
      info = '<aside class="bf-sub bf-members" aria-label="Members"><div class="bf-sub-h"><h3 class="bf-fh">Members' + (ms ? " &mdash; " + ms.members.length : "") + "</h3>" + btn("members", "Close", "bf-btn-sm bf-btn-quiet") + "</div>" +
        (!ms ? '<div class="bf-muted bf-small">Couldn\'t load the members.</div>' : '<ul class="bf-mini bf-memlist">' + ms.members.map(m => '<li class="bf-mem" data-u="' + esc(m.username) + '">' + avDot(m) +
          '<span class="bf-mem-l">' + roleName(m.name,(m.roles||[])[0] && m.roles[0].color) + '<b>' + (m.username === meU ? ' <small class="bf-muted">(you)</small>' : "") + '</b><small>@' + esc(m.username) + (m.role === "Owner" ? " &middot; Owner" : "") + "</small>" + readLine(m) + "</span>"+(!m.me && m.role!=="Owner" && (k.isOwner || toolPower(k.id,"kick") || toolPower(k.id,"ban")) ? ibtn("toolsmember",I.gear,"Manage @"+m.username,' data-id="'+esc(k.id)+'" data-u="'+esc(m.username)+'"') : "")+"</li>").join("") + "</ul>") + "</aside>";
    }
    return head(ch.name, esc(ch.topic || k.name), right, '<span class="bf-dh-hash">' + I.hash + "</span>") + '<div class="bf-split' + (info ? " bf-split-info" : "") + '">' + pane + info + "</div>";
  }

  async function viewNote(v) {
    const n = await API.getNote(v.id);
    const meId = meName();
    S.note = { id: n.id, version: n.version, dirty: 0, edits: 0 };
    const other = n.collaborators.find(c => c.username !== meId);
    const sub = n.kind === "direct" ? "1-on-1 with " + esc(other ? other.name : "") : "Group &middot; " + n.collaborators.length + " collaborators";
    const right = lbtn("opennb", I.noteS, "Open in Notebook", ' data-id="' + esc(n.id) + '"') + (n.chatId ? lbtn("chat", I.msg, "Open Chat", ' data-id="' + esc(n.chatId) + '"') : "") + lbtn("noteinfo", I.users, "Collaborators", ' aria-pressed="' + S.info + '"', S.info ? "on" : "");
    let info = "";
    if (S.info) {
      const fr = await load("friends", FETCH.friends), can = fr.friends.filter(f => !n.collaborators.some(m => m.username === f.username));
      info = '<aside class="bf-sub" aria-label="Collaborators"><div class="bf-sub-h"><h3 class="bf-fh">Collaborators</h3>' + btn("noteinfo", "Close", "bf-btn-sm bf-btn-quiet") + "</div>" +
        '<div class="bf-sub-sec"><ul class="bf-mini">' + n.collaborators.map(m => '<li><span><b>' + esc(m.name) + '</b><small>@' + esc(m.username) + "</small></span>" + (m.username === meId ? "<em>You</em>" : n.isOwner ? btn("noteremove", "Remove", "bf-btn-sm bf-btn-quiet", ' data-id="' + esc(n.id) + '" data-u="' + esc(m.username) + '"') : "") + "</li>").join("") + "</ul></div>" +
        '<div class="bf-sub-sec"><span class="bf-label">Add Collaborator</span>' + (can.length ? '<ul class="bf-mini">' + can.map(f => '<li><span><b>' + esc(f.name) + '</b><small>@' + esc(f.username) + "</small></span>" + btn("noteadd", "Add", "bf-btn-sm", ' data-id="' + esc(n.id) + '" data-u="' + esc(f.username) + '"') + "</li>").join("") + "</ul>" : '<div class="bf-muted bf-small">Every friend is already a collaborator.</div>') + "</div>" +
        '<div class="bf-sub-sec">' + (n.isOwner ? btn("notedelete", "Delete Note", "bf-btn-crimsonline bf-btn-block", ' data-id="' + esc(n.id) + '"') : btn("notedelete", "Leave Note", "bf-btn-crimsonline bf-btn-block", ' data-id="' + esc(n.id) + '"')) + "</div></aside>";
    }
    const editor = noteEditorHTML(n, "note");
    setTimeout(() => liveTA("note", n, () => main && main.querySelector('.bf-editor[data-lv="note"]')), 0);
    return head("Shared Note", sub, right) + '<div class="bf-split' + (info ? " bf-split-info" : "") + '">' + editor + info + "</div>";
  }
  // ---- 10.11.7 live shared-note editor (Fellowship note view and the call notebook panel): bibley-collab.js LiveDoc on a textarea,
  // presence ("Anna is typing") and each person's caret drawn over the text ----
  const noteEditorHTML = (n, key) => '<div class="bf-editor" data-id="' + esc(n.id) + '" data-lv="' + key + '"><input class="bf-note-title" name="title" value="' + esc(n.title) + '" aria-label="Note title" maxlength="140">' +
    '<div class="bf-note-meta"><span class="bf-note-by">Last edited by ' + esc((n.updatedByUser || {}).name || "") + " &middot; " + esc(stamp(n.updated)) + '</span><span class="bf-note-peers" aria-live="polite"></span><span class="bf-save" aria-live="polite">Connecting…</span></div>' +
    '<div class="bf-note-wrap"><textarea class="bf-note-body" name="body" aria-label="Note text" maxlength="50000" placeholder="Write together. Everyone here can edit, live.">' + esc(n.body) + '</textarea><div class="bf-carets" aria-hidden="true"></div></div></div>';
  const LV = new Map();
  const liveTAOn = k => { const L = LV.get(k); return !!(L && L.doc && !L.doc.stopped); };
  function liveTAStop(k) { const L = LV.get(k); if (L) { try { L.doc.stop(); } catch (e) {} LV.delete(k); } }
  function liveTA(key, n, getEl) {
    const BC = window.BibleyCollab; if (!BC) return null;
    let L = LV.get(key);
    if (L && L.id === n.id && !L.doc.stopped) {
      L.el = getEl; const e = getEl();
      if (e && L.last) { const t = e.querySelector(".bf-note-title"), b = e.querySelector(".bf-note-body"); if (b.value !== L.last.body) b.value = L.last.body; if (t.value !== L.last.title) t.value = L.last.title; }
      wireCarets(L); L.doc.now(); return L;
    }
    liveTAStop(key);
    L = { id: n.id, el: getEl, peers: [], caret: [0, 0], last: null };
    const E = () => L.el && L.el();
    L.doc = BC.live({ id: n.id, api: API,
      get: () => { const e = E(); if (e && e.isConnected) L.last = { title: e.querySelector(".bf-note-title").value, body: e.querySelector(".bf-note-body").value }; return L.last || { title: n.title, body: n.body }; },
      caret: () => { const b = E() && E().querySelector(".bf-note-body"); if (b && document.activeElement === b) L.caret = [b.selectionStart, b.selectionEnd]; return L.caret; },
      set: (v, map) => {
        L.caret = [map(L.caret[0]), map(L.caret[1])];
        const e = E(); L.last = { title: v.title, body: v.body }; if (!e || !e.isConnected) return;
        const t = e.querySelector(".bf-note-title"), b = e.querySelector(".bf-note-body");
        if (t.value !== v.title) { const f = document.activeElement === t, a = t.selectionStart; t.value = v.title; if (f) try { t.setSelectionRange(a, a); } catch (x) {} }
        if (b.value !== v.body) { const f = document.activeElement === b, s0 = map(b.selectionStart), s1 = map(b.selectionEnd), y = b.scrollTop; b.value = v.body; b.scrollTop = y; if (f) b.setSelectionRange(s0, s1); }
        paintCarets(L);
      },
      onRemote: r => { const e = E(), by = e && e.querySelector(".bf-note-by"); if (by && r.updatedByUser) by.textContent = "Last edited by " + r.updatedByUser.name + " · " + stamp(r.updated); if (S.note && S.note.id === r.id) S.note.version = r.version; },
      onPeers: p => { L.peers = p; paintCarets(L); },
      onStatus: t => { const st = E() && E().querySelector(".bf-save"); if (st) st.textContent = t; },
      onGone: () => { toast("This note is no longer shared with you."); }
    }).start({ version: n.version, title: n.title, body: n.body });
    LV.set(key, L); wireCarets(L);
    return L;
  }
  function wireCarets(L) {
    const e = L.el && L.el(); if (!e || e.dataset.lvw) return; e.dataset.lvw = "1";
    const b = e.querySelector(".bf-note-body"); b.addEventListener("scroll", () => paintCarets(L), { passive: true });
    ["keyup", "click", "select"].forEach(k => b.addEventListener(k, () => { L.caret = [b.selectionStart, b.selectionEnd]; }));
  }
  function paintCarets(L) {
    const e = L.el && L.el(); if (!e || !e.isConnected) return;
    const BC = window.BibleyCollab, b = e.querySelector(".bf-note-body"), lay = e.querySelector(".bf-carets"), pe = e.querySelector(".bf-note-peers");
    if (pe) pe.innerHTML = L.peers.map(p => '<span class="bf-peer' + (p.typing ? " typing" : "") + '" style="--h:' + BC.hue(p.username) + '"><i>' + esc(String(p.name || "?").charAt(0).toUpperCase()) + "</i>" + esc(p.name) + (p.typing ? " is typing…" : " is here") + "</span>").join("");
    if (!lay || !b) return;
    lay.style.left = b.offsetLeft + "px"; lay.style.top = b.offsetTop + "px"; lay.style.width = b.offsetWidth + "px"; lay.style.height = b.offsetHeight + "px";
    lay.innerHTML = L.peers.map(p => { const c = BC.caretXY(b, Math.min(b.value.length, (p.caret || [0])[0] || 0)); if (c.y < -4 || c.y > b.clientHeight) return ""; return '<span class="bf-rcaret" style="--h:' + BC.hue(p.username) + ";left:" + (c.x + b.clientLeft) + "px;top:" + (c.y + b.clientTop) + "px;height:" + (c.h || 20) + 'px"><b>' + esc(p.name) + "</b></span>"; }).join("");
  }
  async function viewNewNote(v) {
    const d = await load("friends", FETCH.friends), pre = v.with || [];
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
  // 10.11.5 camera and screen: every connection carries two video slots (camera, screen) next to the voice, filled with replaceTrack
  const VID = { cam: null, screen: null, els: new Map(), t: 0, busy: false };
  // a friend changed their picture: redraw the lists (the open conversation redraws on its next update)
  window.addEventListener("bibley-avatars", () => { if (S.open && !(main && main.querySelector(".bf-avpick"))) schedulePaint(); });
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
        const raw = await navigator.mediaDevices.getUserMedia({ audio: micConstraints() }).catch(e => {
          const c = micConstraints(); if (!c.deviceId || !e || (e.name !== "OverconstrainedError" && e.name !== "NotFoundError")) throw e;
          delete c.deviceId; return navigator.mediaDevices.getUserMedia({ audio: c }); // the saved microphone is gone: use the default one
        });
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
  // 10.11.2 the Calls settings (echo cancellation, auto gain, noise suppression when voiceclean is not loaded, chosen microphone)
  function micConstraints() {
    const cp = prefs(), c = { echoCancellation: cp.echo !== false, autoGainControl: cp.agc !== false, noiseSuppression: !window.BibleyVoiceClean && cp.noise !== false, channelCount: 1 };
    if (cp.mic) c.deviceId = { exact: cp.mic };
    return c;
  }
  async function micRestart() {
    if (!S.call || S.call.phase !== "active" || !MIC.raw) return;
    micStop(); await micStart();
    const tr = sendTrack(); RTC.peers.forEach(p => { if (p.sender && tr) p.sender.replaceTrack(tr).catch(() => {}); });
  }
  const canSink = () => typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype && !!(navigator.mediaDevices && navigator.mediaDevices.enumerateDevices);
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
  // mute: the mic track off, told to everyone in the call (data channel now, the Worker for the next poll)
  function setMuted(m, quiet) {
    const c = S.call; if (!c) return;
    c.muted = !!m; applyMute();
    RTC.peers.forEach(p => dcSend(p, { kind: "mute", muted: c.muted }));
    API.setMuted(c.id, c.muted).catch(() => {});
    if (!quiet) renderCallSoft();
  }
  // 10.11.6 deafen (like Discord): every remote voice silenced on this device and the mic muted too; undeafen puts the mic back as it was.
  // Unmuting while deafened undeafens and unmutes (setDeaf(false, false)).
  function setDeaf(on, micAfter) {
    const c = S.call; if (!c) return;
    on = !!on;
    if (on && !c.deafened) c.preDeafMuted = !!c.muted;
    const mic = on ? true : (micAfter === undefined ? !!c.preDeafMuted : !!micAfter);
    c.deafened = on;
    applyDeaf();
    RTC.peers.forEach(p => dcSend(p, { kind: "deaf", deaf: on }));
    if (mic !== !!c.muted) setMuted(mic, true);
    renderCallSoft();
  }
  function applyDeaf() { const d = !!(S.call && S.call.deafened); RTC.peers.forEach(p => { if (p.audio) p.audio.muted = d; }); }
  const isDeaf = p => S.call && p.username === meName() ? !!S.call.deafened : !!((RTC.peers.get(p.username) || {}).deaf);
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
    p.ls = new MediaStream(tr ? [tr] : []); // voice and video share one stream id, so a Fellowship build without video keeps playing the voice
    if (tr) p.sender = pc.addTrack(tr, p.ls);
    else p.sender = pc.addTransceiver("audio", { direction: "sendrecv", streams: [p.ls] }).sender;
    if (initiator) addVideo(p);
    pc.onicecandidate = e => { if (e.candidate) { p.out.push(e.candidate.toJSON ? e.candidate.toJSON() : e.candidate); flushIce(p); } };
    pc.ontrack = e => { if (e.track.kind === "video") return onRemoteVideo(p, e); attachRemote(p, e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track])); };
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
    dc.onopen = () => { dcSend(p, mediaState()); if (S.call && S.call.deafened) dcSend(p, { kind: "deaf", deaf: true }); };
    dc.onmessage = e => { let m = null; try { m = JSON.parse(e.data); } catch (x) {} if (m && m.kind === "sync") applySync(m, p.u); if (m && m.kind === "media") { p.media = { cam: !!m.cam, screen: !!m.screen }; paintVideoSoon(); } if (m && m.kind === "mute" && S.call) { const x = S.call.people.find(q => q.username === p.u); if (x) { x.muted = !!m.muted; paintTiles(); } } if (m && m.kind === "deaf") { p.deaf = !!m.deaf; renderCallSoft(); } };
  }
  function flushIce(p) {
    if (!p.ready || !p.out.length || !S.call) return;
    clearTimeout(p.iceT);
    p.iceT = setTimeout(() => { const c = p.out.splice(0, 40); if (c.length && S.call) API.signal(S.call.id, p.u, "ice", c).catch(() => {}); if (p.out.length) flushIce(p); }, 200);
  }
  function attachRemote(p, stream) {
    if (p.audio && p.audio.srcObject === stream) return;
    const a = p.audio || document.createElement("audio");
    a.autoplay = true; a.playsInline = true; a.className = "bf-raudio"; a.dataset.u = p.u; a.srcObject = stream; a.muted = !!(S.call && S.call.deafened);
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
    ["cam", "screen"].forEach(k => { const v = VID.els.get(u + ":" + k); if (v) { try { v.srcObject = null; v.remove(); } catch (e) {} VID.els.delete(u + ":" + k); } });
    paintVideoSoon();
  }
  function rtcStop() {
    [...RTC.peers.keys()].forEach(closePeer); RTC.early.clear(); RTC.seen.clear(); RTC.levels = {};
    vidStop();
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
      assignVideo(p);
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


  // ---- 10.11.5 camera and screen sharing over the same mesh and signaling ----
  const isMobileUA = () => { try { if (navigator.userAgentData && navigator.userAgentData.mobile) return true; } catch (e) {} return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ""); };
  const canScreen = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !isMobileUA();
  const canCam = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const mediaState = () => ({ kind: "media", cam: !!VID.cam, screen: !!VID.screen });
  function dcSend(p, m) { if (p.dc && p.dc.readyState === "open") try { p.dc.send(JSON.stringify(m)); } catch (e) {} }
  const videoSlots = p => p.pc.getTransceivers().filter(t => t.receiver && t.receiver.track && t.receiver.track.kind === "video" && t.direction !== "stopped");
  function addVideo(p) {
    if (p.camT) return;
    p.camT = p.pc.addTransceiver(VID.cam || "video", { direction: "sendrecv", streams: [p.ls] });
    p.scrT = p.pc.addTransceiver(VID.screen || "video", { direction: "sendrecv", streams: [p.ls] });
  }
  function assignVideo(p) { // answering side: the offer made the slots; send on them too
    const vs = videoSlots(p); if (!vs.length) return;
    p.camT = vs[0]; p.scrT = vs[1] || null;
    [[p.camT, VID.cam], [p.scrT, VID.screen]].forEach(([t, tr]) => {
      if (!t) return;
      if (t.direction === "recvonly" || t.direction === "inactive") t.direction = "sendrecv";
      try { if (t.sender.setStreams) t.sender.setStreams(p.ls); } catch (e) {}
      if (t.sender.track !== tr) t.sender.replaceTrack(tr || null).catch(() => {});
    });
  }
  async function renegotiate(p) {
    if (!S.call || RTC.peers.get(p.u) !== p) return;
    if (p.pc.signalingState !== "stable") { setTimeout(() => renegotiate(p), 600); return; }
    try { const o = await p.pc.createOffer(); await p.pc.setLocalDescription(o); await API.signal(S.call.id, p.u, "offer", { type: o.type, sdp: o.sdp }); }
    catch (e) { try { console.warn("[Fellowship] video renegotiation", e); } catch (x) {} }
  }
  function sendVideo(slot) {
    const tr = VID[slot];
    RTC.peers.forEach(p => {
      const t = slot === "cam" ? p.camT : p.scrT;
      if (t) t.sender.replaceTrack(tr || null).catch(() => {});
      else if (tr) { addVideo(p); renegotiate(p); } // a connection made without video slots (an older Fellowship offered it) gets them now
      dcSend(p, mediaState());
    });
  }
  function onRemoteVideo(p, e) {
    const i = videoSlots(p).indexOf(e.transceiver), slot = i === 1 ? "screen" : "cam";
    p.vt = p.vt || {}; p.vt[slot] = e.track;
    e.track.onmute = e.track.onunmute = paintVideoSoon;
    paintVideoSoon();
  }
  const remoteOn = (p, slot) => !!(p && p.vt && p.vt[slot] && p.vt[slot].readyState !== "ended" && (p.media ? p.media[slot] : !p.vt[slot].muted));
  function vidTrack(key) { const i = key.lastIndexOf(":"), u = key.slice(0, i), slot = key.slice(i + 1); if (u === meName()) return VID[slot]; const p = RTC.peers.get(u); return remoteOn(p, slot) ? p.vt[slot] : null; }
  function camOf(u) { return vidTrack(u + ":cam"); }
  function screenKey() {
    for (const p of RTC.peers.values()) if (remoteOn(p, "screen")) return p.u + ":screen";
    return VID.screen ? meName() + ":screen" : "";
  }
  function paintVideoSoon() { clearTimeout(VID.t); VID.t = setTimeout(() => { if (S.call) renderCallSoft(); }, 120); }
  function paintVideo() {
    const used = new Set();
    document.querySelectorAll(".bf-vslot[data-v]").forEach(slot => {
      const key = slot.dataset.v, tr = vidTrack(key); if (!tr) return;
      let v = VID.els.get(key);
      if (!v) { v = document.createElement("video"); v.autoplay = true; v.playsInline = true; v.muted = true; v.setAttribute("playsinline", ""); v.className = "bf-video"; VID.els.set(key, v); }
      if (!v.srcObject || v.srcObject.getVideoTracks()[0] !== tr) v.srcObject = new MediaStream([tr]);
      v.classList.toggle("bf-mirror", key === meName() + ":cam");
      if (v.parentNode !== slot) slot.appendChild(v);
      used.add(key);
      const pl = v.play(); if (pl && pl.catch) pl.catch(() => {});
    });
    VID.els.forEach((v, k) => { if (!used.has(k) && v.parentNode) v.remove(); });
  }
  const mediaErr = (what, e) => flash("call", what + " is not available: " + (e && e.name === "NotAllowedError" ? "permission was not given" : e && e.name === "NotFoundError" ? "none was found on this device" : (e && e.message) || "unknown error") + ".", "err");
  async function camOn() {
    if (!S.call || VID.cam || VID.busy || !canCam()) return;
    VID.busy = true;
    try {
      const cp = prefs(), v = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } };
      if (cp.cam) v.deviceId = { exact: cp.cam }; else v.facingMode = "user";
      let st;
      try { st = await navigator.mediaDevices.getUserMedia({ video: v }); }
      catch (e) { if (!v.deviceId || !e || (e.name !== "OverconstrainedError" && e.name !== "NotFoundError")) throw e; delete v.deviceId; v.facingMode = "user"; st = await navigator.mediaDevices.getUserMedia({ video: v }); }
      if (!S.call) { st.getTracks().forEach(t => t.stop()); return; }
      const t = st.getVideoTracks()[0]; VID.cam = t;
      t.onended = () => { if (VID.cam === t) camOff(); };
      sendVideo("cam");
    } catch (e) { mediaErr("Camera", e); }
    finally { VID.busy = false; renderCallSoft(); }
  }
  function camOff() { const t = VID.cam; VID.cam = null; if (t) { t.onended = null; try { t.stop(); } catch (e) {} } sendVideo("cam"); renderCallSoft(); }
  async function camRestart() { if (VID.cam) { camOff(); await camOn(); } }
  async function screenOn() {
    if (!S.call || VID.screen || VID.busy || !canScreen()) return;
    VID.busy = true;
    try {
      const st = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false });
      if (!S.call) { st.getTracks().forEach(t => t.stop()); return; }
      const t = st.getVideoTracks()[0];
      try { t.contentHint = "detail"; } catch (e) {}
      t.onended = () => { if (VID.screen === t) screenOff(); }; // the browser's own "Stop sharing" button
      VID.screen = t; sendVideo("screen");
    } catch (e) { if (!e || (e.name !== "NotAllowedError" && e.name !== "AbortError")) mediaErr("Screen sharing", e); }
    finally { VID.busy = false; renderCallSoft(); }
  }
  function screenOff() { const t = VID.screen; VID.screen = null; if (t) { t.onended = null; try { t.stop(); } catch (e) {} } sendVideo("screen"); renderCallSoft(); }
  function vidStop() {
    [VID.cam, VID.screen].forEach(t => { if (t) { t.onended = null; try { t.stop(); } catch (e) {} } });
    VID.cam = VID.screen = null; clearTimeout(VID.t);
    VID.els.forEach(v => { try { v.srcObject = null; v.remove(); } catch (e) {} }); VID.els.clear();
  }

  function viewCall() {
    const c = S.call;
    if (!c || c.phase !== "active") return head("Call Room", "") + '<div class="bf-dbody"><div class="bf-empty-row">There is no call right now.</div></div>';
    const me = meName();
    const st = p => { if (p.username === me) return ""; const x = RTC.peers.get(p.username), s = x ? x.pc.connectionState : "new"; return s === "connected" ? "" : s === "failed" ? " &middot; No audio" : " &middot; Connecting"; };
    const tiles = c.people.map(p => '<div class="bf-tile' + (c.speaking === p.username ? " speaking" : "") + (camOf(p.username) ? " bf-tile-vid" : "") + '" data-u="' + esc(p.username) + '">' + (camOf(p.username) ? '<div class="bf-vslot" data-v="' + esc(p.username) + ':cam"></div>' : av(p.name, p.username === me, p.username)) + '<div class="bf-tile-n">' + esc(p.name) + '</div><div class="bf-handle">@' + esc(p.username) + (p.username === me ? " &middot; You" : "") + '<span class="bf-tile-st">' + st(p) + '</span></div><div class="bf-tile-f"><span class="bf-role">' + esc(p.role) + '</span><span class="bf-tile-ics">' + (isDeaf(p) ? '<span class="bf-tile-deaf" role="img" aria-label="Deafened" title="Deafened">' + I.deafS + "</span>" : "") + '<span class="bf-tile-mic" role="img" aria-label="' + (isMuted(p) ? "Muted" : "Mic on") + '" title="' + (isMuted(p) ? "Muted" : "Mic on") + '">' + (isMuted(p) ? I.micOff : I.mic) + "</span></span></div></div>").join("") +
      (c.ringing || []).map(p => '<div class="bf-tile bf-tile-ring" data-u="' + esc(p.username) + '">' + av(p.name, false, p.username) + '<div class="bf-tile-n">' + esc(p.name) + '</div><div class="bf-handle">@' + esc(p.username) + '</div><div class="bf-tile-f"><span class="bf-role">Ringing...</span></div></div>').join("");
    const sk = screenKey(), sharer = sk && sk.slice(0, sk.lastIndexOf(":")), sp = sharer && c.people.find(p => p.username === sharer);
    const stage = sk ? '<div class="bf-vstage"><div class="bf-vslot bf-vslot-big" data-v="' + esc(sk) + '"></div><div class="bf-vcap">' + (sharer === me ? "You are sharing your screen" : esc((sp && sp.name) || "@" + sharer) + " is sharing their screen") + "</div></div>" : "";
    let rows = "";
    if (c.addOpen) rows += '<div class="bf-callrow" aria-label="Add friend to call"><span class="bf-label">Add Friend to Call</span><div class="bf-callrow-list">' + (c.addable && c.addable.length ? c.addable.map(f => btn("calladd", esc(f.name), "bf-btn-sm", ' data-u="' + esc(f.username) + '"')).join("") : '<span class="bf-muted bf-small">Every friend is already in the call.</span>') + "</div></div>";
    if (c.outOpen) rows += '<div class="bf-callrow" aria-label="Audio output"><span class="bf-label">Play Call Audio On</span><div class="bf-callrow-list">' + (RTC.outputs && RTC.outputs.length ? RTC.outputs.map(d => btn("callsink", esc(d.label || "Speaker"), "bf-btn-sm" + (d.deviceId === RTC.sink || (!RTC.sink && d.deviceId === "default") ? " bf-btn-gold" : ""), ' data-sink="' + esc(d.deviceId) + '"')).join("") : '<span class="bf-muted bf-small">No other speakers were found.</span>') + "</div></div>";
    if (c.syncOpen) rows += '<form class="bf-callrow bf-syncbar" data-form="syncpass"><span class="bf-label">Sync Scripture Passage</span><div class="bf-callrow-list"><input class="bf-input" name="ref" value="' + esc(currentRef()) + '" aria-label="Passage reference" placeholder="John 3:16"><button type="button" class="bf-btn bf-btn-sm" data-act="synccur">Current Passage</button><button type="submit" class="bf-btn bf-btn-sm bf-btn-gold">Send to All</button></div></form>';
    if (c.synced) rows += '<div class="bf-callrow bf-synced"><span class="bf-label">' + (c.synced.from && c.synced.from !== me ? "Passage from @" + esc(c.synced.from) : "Passage shared with everyone") + '</span><button type="button" class="bf-link bf-serif" data-act="goverse" data-b="' + (+c.synced.b) + '" data-c="' + (+c.synced.c || 1) + '">' + esc(c.synced.ref) + "</button></div>";
    if (MIC.state === "denied") rows += '<div class="bf-callrow bf-micdenied"><span class="bf-muted bf-small">' + esc(micStatus()) + "</span>" + btn("micstart", "Try the Microphone Again", "bf-btn-sm") + "</div>";
    rows += flashRow("call");
    const side = "";
    return '<div class="bf-dh">' + backBtn() + '<div class="bf-dh-t"><h2 class="bf-h">' + esc(c.title) + '</h2><div class="bf-dh-s"><span class="bf-timer">' + mmss(Date.now() - c.startedAt) + "</span> &middot; " + c.people.length + (c.people.length === 1 ? " participant" : " participants") + "</div></div><div class=\"bf-dh-r\">" + lbtn("callmin", I.minimize, "Minimize to Top Bar") + "</div></div>" +
      '<div class="bf-callwrap' + (side ? " bf-callwrap-nb" : "") + '"><div class="bf-callstage"><div class="bf-dbody bf-room' + (stage ? " bf-room-share" : "") + '">' + stage + '<div class="bf-tiles">' + tiles + "</div>" + rows + "</div>" + callDock(c) + "</div>" + side + "</div>";
  }
  // 10.11.7 Discord-style floating call bar: one rounded bar with a grab handle, camera / mic / deafen / share / notebook / more and a red hang-up;
  // the rest (speaker, add friend, sync scripture, clean voice) sits in the "more" sheet that opens above it
  function callDock(c) {
    const w = wide(), nb = !!c.nbSide && w;
    const b = [
      canCam() ? cbtn("callcam", VID.cam ? I.camC : I.camOffC, VID.cam ? "Turn Off Camera" : "Turn On Camera", ' aria-pressed="' + !!VID.cam + '"', VID.cam ? "on" : "") : "",
      cbtn("callmute", c.muted ? I.micOffC : I.micC, c.muted ? "Unmute" : "Mute", ' aria-pressed="' + !!c.muted + '"', c.muted ? "off" : ""),
      cbtn("calldeaf", c.deafened ? I.deafOff : I.deaf, c.deafened ? "Undeafen" : "Deafen", ' aria-pressed="' + !!c.deafened + '"', c.deafened ? "off" : ""),
      canScreen() && w ? cbtn("callscreen", I.screenC, VID.screen ? "Stop Sharing" : "Share Screen", ' aria-pressed="' + !!VID.screen + '"', VID.screen ? "on" : "") : "",
      cbtn("callnote", I.noteC, nb ? "Close Call Notebook" : "Call Notebook", ' aria-pressed="' + nb + '"', nb ? "on" : ""),
      w ? cbtn("calladdopen", I.addUserC, "Add Friend to Call", ' aria-expanded="' + !!c.addOpen + '"', c.addOpen ? "on" : "") : "",
      cbtn("callmore", I.moreC, "More Call Controls", ' aria-expanded="' + !!c.moreOpen + '" aria-haspopup="true"', c.moreOpen ? "on" : ""),
      cbtn("callend", I.hang, "End Call", "", "bf-cb-end")
    ].join("");
    return '<div class="bf-cdock">' + (c.moreOpen ? callMore(c) : "") + '<div class="bf-ctrl bf-cbar" role="toolbar" aria-label="Call controls"><span class="bf-cbar-grab" aria-hidden="true"><i></i></span><div class="bf-cbar-row">' + b + "</div></div></div>";
  }
  function callMore(c) {
    const row = (act, ic, label, extra, right, cls) => '<button type="button" class="bf-cm-row' + (cls ? " " + cls : "") + '" data-act="' + act + '"' + (extra || "") + ">" + ic + "<span>" + esc(label) + "</span>" + (right || "") + "</button>";
    const swi = on => '<span class="dv-sw bs-sw bf-sw" aria-hidden="true"><input type="checkbox" tabindex="-1"' + (on ? " checked" : "") + "><span></span></span>";
    return '<div class="bf-cmore" role="menu" aria-label="More call controls">' +
      row("callout", I.speakerC, "Speaker", ' role="menuitem" aria-expanded="' + !!c.outOpen + '"', '<small>' + esc(c.outLabel || "Speaker") + "</small>") +
      (wide() ? "" : row("calladdopen", I.addUserC, "Add Friend to Call", ' role="menuitem" aria-expanded="' + !!c.addOpen + '"')) +
      row("syncopen", I.bookC, "Sync Scripture Passage", ' role="menuitem" aria-expanded="' + !!c.syncOpen + '"') +
      row("callclean", I.clean, "Clean my voice", ' role="menuitemcheckbox" data-clean="1" aria-checked="' + !!c.clean + '"', swi(c.clean)) +
      (!wide() && canScreen() ? row("callscreen", I.screenC, VID.screen ? "Stop Sharing" : "Share Screen", ' role="menuitem"') : "") +
      row("callnotepill", I.noteC, "Open Call Notebook in Notebook", ' role="menuitem"') +
      "</div>";
  }
  // the grab handle: swipe the bar up for the "more" sheet, down to close it; Escape closes it
  (() => {
    let y0 = null;
    document.addEventListener("pointerdown", e => { y0 = e.target.closest && e.target.closest(".bf-cbar") && S.call ? e.clientY : null; }, { passive: true });
    document.addEventListener("pointerup", e => { if (y0 == null || !S.call) return; const dy = e.clientY - y0; y0 = null; if (Math.abs(dy) < 28) return; const want = dy < 0; if (!!S.call.moreOpen !== want) { S.call.moreOpen = want; renderCallSoft(); } }, { passive: true });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && S.call && S.call.moreOpen) { e.preventDefault(); e.stopPropagation(); S.call.moreOpen = false; renderCallSoft(); const b = main && main.querySelector("[data-act='callmore']"); if (b) try { b.focus({ preventScroll: true }); } catch (x) {} } }, true);
  })();
  // ---- 10.11.7 the call notebook: one shared Notebook page per call. Wide screens open it as a side panel next to the call
  // (Settings > Calls > "Call notebook opens as": Side panel / Pill at the bottom); phones, and the pill setting, open it in the
  // Notebook and fold the call into the movable pill. ----
  const CNB = { el: null, id: null, note: null, busy: false };
  const nbAsPill = () => !wide() || prefs().nbMode === "pill";
  async function callNoteGet() {
    const c = S.call; if (!c) return null;
    const d = new Date(), title = "Call notes · " + (c.title || "Call") + " · " + d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const n = await API.callNotebook(c.id, title);
    if (S.call === c) c.noteId = n.id;
    CNB.note = n; return n;
  }
  async function callNote(forcePill) {
    const c = S.call; if (!c || CNB.busy) return;
    if (!forcePill && !nbAsPill() && c.nbSide) { c.nbSide = false; renderCallSoft(); return; }
    CNB.busy = true;
    try {
      const n = await callNoteGet(); if (!n) return;
      if (forcePill || nbAsPill()) { c.nbSide = false; minimizeCall(); await openInNotebook(n.id); return; }
      c.nbSide = true; c.moreOpen = false; renderCallSoft();
      setTimeout(() => { const b = CNB.el && CNB.el.querySelector(".bf-note-body"); if (b) try { b.focus({ preventScroll: true }); } catch (e) {} }, 60);
    } finally { CNB.busy = false; }
  }
  function paintCallNb() {
    const c = S.call, want = !!(root && S.open && c && c.phase === "active" && c.nbSide && c.noteId && wide() && S.view && S.view.type === "call" && CNB.note && CNB.note.id === c.noteId);
    html.classList.toggle("bf-callnb-on", want);
    if (!want) { if (CNB.el) CNB.el.hidden = true; return; }
    if (!CNB.el || !CNB.el.isConnected) {
      CNB.el = document.createElement("aside"); CNB.el.className = "bf-callnb"; CNB.el.setAttribute("aria-label", "Call notebook");
      root.appendChild(CNB.el); CNB.id = null;
    }
    if (CNB.id !== c.noteId) {
      const n = CNB.note; CNB.id = n.id;
      CNB.el.innerHTML = '<div class="bf-callnb-h"><span class="bf-callnb-ic">' + I.noteS + '</span><div class="bf-callnb-t"><b>Call Notebook</b><small>Everyone in the call can edit &middot; saved in the chat</small></div>' +
        lbtn("opennb", I.expand, "Open in Notebook", ' data-id="' + esc(n.id) + '"', "bf-callnb-open") + ibtn("callnbclose", I.x, "Close Call Notebook") + "</div>" + noteEditorHTML(n, "call");
      liveTA("call", n, () => CNB.el && CNB.el.querySelector('.bf-editor[data-lv="call"]'));
    }
    CNB.el.hidden = false;
  }
  function micStatus() {
    const m = MIC, c = S.call;
    if (!c) return "Not in a call. Your microphone meter shows here while you're in a Fellowship call.";
    if (m.state === "on") return m.vc && m.vc.cleaned && !m.vc.failed ? (c.clean ? "voiceclean " + window.BibleyVoiceClean.version + " is cleaning the voice your friends hear (" + Math.round(m.vc.latency / m.vc.sampleRate * 1000) + " ms delay)." : "Clean my voice is off. Your friends hear your raw microphone.") : "Your friends hear your raw microphone. " + (m.why ? "The cleaner could not start (" + m.why + ")." : "");
    if (m.state === "asking") return "Waiting for microphone permission...";
    if (m.state === "denied") return "Microphone is not available: " + m.why + ". Your friends cannot hear you.";
    return "Starting your microphone...";
  }
  // 10.11.7 the microphone meters live in the Settings sheet (Calls), live while a call runs
  function micPanel() {
    const c = S.call, live = !!(c && c.phase === "active");
    return '<div class="bf-sh-mic" aria-label="Your microphone">' + (live ? '<div class="bf-meter"><span>Input</span><i><b data-meter="in"></b></i></div><div class="bf-meter"><span>' + (c.clean ? "Cleaned" : "Sent") + '</span><i><b data-meter="out" class="bf-meter-gold"></b></i></div>' : "") +
      '<div class="bf-muted bf-small bf-micst">' + esc(live ? micStatus() : "Not in a call. The Input and Cleaned meters show here while you're in a Fellowship call.") + "</div>" + (live && MIC.state === "denied" ? btn("micstart", "Try the Microphone Again", "bf-btn-sm") : "") + "</div>";
  }
  let shMicH = "";
  function paintSheetMic() { const el = SH.el && SH.page === "main" && SH.el.querySelector(".bf-sh-mic"); if (!el) return; const nx = micPanel(); if (shMicH !== nx) { shMicH = nx; el.outerHTML = nx; meterPaint(); } }
  const isMuted = p => S.call && p.username === meName() ? S.call.muted : !!p.muted;
  function renderCallSoft() { if (S.view && S.view.type === "call" && S.open) renderMain(); renderBar(); paintSheetMic(); }
  function paintTiles() {
    if (!S.call) return;
    const c = S.call;
    document.querySelectorAll(".bf-tile").forEach(t => t.classList.toggle("speaking", t.dataset.u === c.speaking));
    const sp = bar && !bar.hidden && bar.querySelector(".bf-speaking"); if (sp) { sp.textContent = pillStatus(c); bar.setAttribute("data-state", c.speaking && c.speaking !== meName() ? "speaking" : ""); }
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


  // ---- 10.11.2 Settings sheet from the profile bar's gear: the Translation picker's sheet (.vp-wrap / .vp-sheet / .vp-gh / .vp-row) with Profile and Calls ----
  const SH = { el: null, page: "main", devs: null, prev: null, busy: false };
  const SH_CK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const SH_KIND = { mic: ["audioinput", "Microphone"], spk: ["audiooutput", "Speaker"], cam: ["videoinput", "Camera"] };
  const SH_TOG = [["clean", "Noise suppression"], ["echo", "Echo cancellation"], ["agc", "Auto gain"], ["muteJoin", "Mute when I join"], ["ring", "Ringtone"], ["popup", "Incoming call pop-up"]];
  const togOn = k => k === "clean" ? (window.BibleyVoiceClean ? window.BibleyVoiceClean.enabled() : prefs().noise !== false) : !!prefs()[k];
  async function shDevs() { try { SH.devs = navigator.mediaDevices && navigator.mediaDevices.enumerateDevices ? await navigator.mediaDevices.enumerateDevices() : []; } catch (e) { SH.devs = []; } return SH.devs; }
  function devName(k) {
    const id = prefs()[k]; if (!id) return "System default";
    const d = (SH.devs || []).find(x => x.kind === SH_KIND[k][0] && x.deviceId === id);
    return d ? d.label || SH_KIND[k][1] + " " + ((SH.devs || []).filter(x => x.kind === d.kind).indexOf(d) + 1) : SH.devs ? "System default" : "Saved device";
  }
  const shRow = (sp, label, val, on, ro) => '<div class="vp-row bf-sr' + (on ? " cur" : "") + (ro ? " bf-sr-ro" : "") + '"' + (ro ? ' aria-disabled="true"' : ' role="button" tabindex="0" data-sp="' + esc(sp) + '"') + (on != null && !ro && sp.indexOf("tog:") === 0 ? ' aria-pressed="' + !!on + '"' : "") +
    '><span class="vp-c">' + esc(label) + '</span><span class="vp-n">' + esc(val) + '</span><span class="vp-ck">' + (on ? SH_CK : "") + "</span></div>";
  // 10.11.6 on/off rows: the row is the switch (role="switch", aria-checked); the track and knob are the call room's "Clean my voice" switch (.dv-sw.bs-sw.bf-sw)
  const shTog = (k, label, on) => '<div class="vp-row bf-sr bf-sr-tog" role="switch" aria-checked="' + !!on + '" tabindex="0" data-sp="tog:' + esc(k) + '"><span class="vp-c">' + esc(label) + "</span>" +
    '<span class="dv-sw bs-sw bf-sw" aria-hidden="true"><input type="checkbox" tabindex="-1"' + (on ? " checked" : "") + "><span></span></span></div>";
  function shMain() {
    const m = dget("me") || {}, p = m.profile || (S.session && S.session.profile) || {}, u = m.user || (S.session && S.session.user) || {};
    let h = '<div class="vp-gh">Profile</div>' + shRow("edit:name", "Display name", p.name || u.name || "") + shRow("", "Username", "@" + (p.username || u.username || ""), null, true) + shRow("edit:status", "Status", p.status || u.status || "Add a status");
    h += '<div class="vp-gh">Calls</div>' + micPanel() + shRow("pick:mic", "Microphone", devName("mic")) + (canSink() ? shRow("pick:spk", "Speaker", devName("spk")) : shRow("", "Speaker", "Chosen by this device", null, true)) + shRow("pick:cam", "Camera", devName("cam"));
    h += SH_TOG.map(([k, t]) => shTog(k, t, togOn(k))).join("");
    if (wide()) h += shRow("nbmode", "Call notebook opens as", prefs().nbMode === "pill" ? "Pill at the bottom" : "Side panel");
    h += '<div class="vp-gh">More</div>' + shRow("go:privacy", "Privacy & Safety", "") + shRow("go:app", "Bibley Account & Sync", "");
    return h;
  }
  function shPick(k) {
    const [kind, label] = SH_KIND[k], cur = prefs()[k], ds = (SH.devs || []).filter(d => d.kind === kind && d.deviceId !== "default" && d.deviceId !== "communications");
    let h = '<div class="vp-gh">' + esc(label) + "</div>" + shRow("set:" + k + ":", "System default", "", !cur);
    h += ds.map((d, i) => shRow("set:" + k + ":" + d.deviceId, d.label || label + " " + (i + 1), "", d.deviceId === cur)).join("");
    if (!ds.length) h += '<div class="vp-none">No ' + esc(label.toLowerCase()) + " was found on this device.</div>";
    if (ds.some(d => !d.label) || (!ds.length && navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) h += shRow("perm:" + k, "Show device names", "Allow");
    return h.replace(/vp-row bf-sr cur/g, "vp-row bf-sr bf-sr-pick cur");
  }
  function shNbMode() {
    const m = prefs().nbMode === "pill" ? "pill" : "side";
    return '<div class="vp-gh">Call notebook opens as</div>' + shRow("set:nbMode:side", "Side panel", "Next to the call", m === "side").replace("vp-row bf-sr cur", "vp-row bf-sr bf-sr-pick cur") + shRow("set:nbMode:pill", "Pill at the bottom", "Opens the Notebook; the call shrinks to the pill", m === "pill").replace("vp-row bf-sr cur", "vp-row bf-sr bf-sr-pick cur") +
      '<div class="vp-none">On phones the call notebook always opens in the Notebook with the call as a pill.</div>';
  }
  function shEdit(f) {
    const m = dget("me") || {}, p = m.profile || {}, u = m.user || (S.session && S.session.user) || {}, v = f === "name" ? p.name || u.name || "" : p.status || "";
    return '<form class="bf-sh-form" data-shform="' + f + '"><div class="vp-gh">' + (f === "name" ? "Display name" : "Status") + '</div><label class="vp-search"><input class="vp-in" name="v" type="text" maxlength="' + (f === "name" ? 60 : 120) + '" value="' + esc(v) + '" autocomplete="off" aria-label="' + (f === "name" ? "Display name" : "Status") + '"' + (f === "status" ? ' placeholder="Reading through Isaiah"' : "") + '></label>' +
      '<div class="bf-btnrow bf-sh-btns"><button type="submit" class="bf-btn bf-btn-gold">Save</button><button type="button" class="bf-btn" data-sp="main">Cancel</button></div><div class="bf-sh-msg" role="status"></div></form>';
  }
  function shPaint(page) {
    if (!SH.el) return;
    SH.page = page || SH.page;
    const pg = SH.page, sub = pg.indexOf("pick:") === 0 ? SH_KIND[pg.slice(5)][1] : pg === "edit:name" ? "Display name" : pg === "edit:status" ? "Status" : pg === "nbmode" ? "Call notebook" : "";
    SH.el.querySelector(".vp-title").textContent = sub || "Settings";
    SH.el.querySelector(".bf-sh-back").hidden = !sub;
    const list = SH.el.querySelector(".vp-list");
    shMicH = "";
    list.innerHTML = pg === "main" ? shMain() : pg === "nbmode" ? shNbMode() : pg.indexOf("pick:") === 0 ? shPick(pg.slice(5)) : shEdit(pg.slice(5));
    const inp = list.querySelector(".vp-in"); if (inp) setTimeout(() => { try { inp.focus(); inp.select(); } catch (e) {} }, 30);
    else if (!SH.el.contains(document.activeElement)) try { list.focus({ preventScroll: true }); } catch (e) {} // keep focus in the sheet so Escape still closes it
  }
  function sheetOpen(btn) {
    if (SH.el) return;
    const w = document.createElement("div");
    w.className = "vp-wrap bf-sheet-wrap";
    w.innerHTML = '<div class="vp-scrim"></div><div class="vp-sheet bf-set-sheet" role="dialog" aria-modal="true" aria-labelledby="bfShTitle"><div class="vp-head">' +
      '<button type="button" class="vp-x bf-sh-back" data-sp="main" aria-label="Back" hidden>' + I.back + '</button><h2 class="vp-title" id="bfShTitle">Settings</h2><button type="button" class="vp-x bf-sh-x" aria-label="Close">\u00d7</button></div>' +
      '<div class="vp-list" tabindex="-1"></div></div>';
    document.body.appendChild(w);
    SH.el = w; SH.prev = btn || document.activeElement; SH.page = "main";
    w.querySelector(".vp-scrim").addEventListener("click", sheetClose);
    w.querySelector(".bf-sh-x").addEventListener("click", sheetClose);
    w.addEventListener("click", e => { const r = e.target.closest("[data-sp]"); if (r && w.contains(r)) shAct(r.dataset.sp); });
    w.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (SH.page !== "main") shPaint("main"); else sheetClose(); return; }
      const r = e.target.closest && e.target.closest(".vp-row[data-sp]");
      if (r && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); shAct(r.dataset.sp); }
    });
    w.addEventListener("submit", e => { e.preventDefault(); shSave(e.target); });
    let sy = null; const hd = w.querySelector(".vp-head");
    hd.addEventListener("touchstart", e => { sy = e.touches[0].clientY; }, { passive: true });
    hd.addEventListener("touchend", e => { if (sy != null && e.changedTouches[0].clientY - sy > 60) sheetClose(); sy = null; }, { passive: true });
    html.classList.add("vp-open");
    shPaint("main");
    requestAnimationFrame(() => { if (!SH.el) return; w.classList.add("open"); try { w.querySelector(".vp-list").focus({ preventScroll: true }); } catch (e) {} });
    shDevs().then(() => { if (SH.el && SH.page === "main") shPaint(); });
    if (signedIn() && !dget("me")) load("me", FETCH.me).then(() => { if (SH.el && SH.page === "main") shPaint(); }).catch(() => {});
  }
  function sheetClose() {
    const w = SH.el; if (!w) return;
    SH.el = null; html.classList.remove("vp-open"); w.classList.remove("open");
    setTimeout(() => w.remove(), 220);
    try { if (SH.prev && document.contains(SH.prev)) SH.prev.focus({ preventScroll: true }); } catch (e) {}
  }
  async function shAct(sp) {
    if (!sp || SH.busy) return;
    const [a, k, ...rest] = sp.split(":"), id = rest.join(":");
    if (a === "main") return shPaint("main");
    if (a === "nbmode") return shPaint("nbmode");
    if (a === "set" && k === "nbMode") { setPref("nbMode", id === "pill" ? "pill" : "side"); if (S.call && id === "pill" && S.call.nbSide) { S.call.nbSide = false; renderCallSoft(); } return shPaint("main"); }
    if (a === "edit") return shPaint(sp);
    if (a === "pick") { shPaint(sp); await shDevs(); if (SH.el && SH.page === sp) shPaint(); return; }
    if (a === "perm") {
      SH.busy = true;
      try { const st = await navigator.mediaDevices.getUserMedia(k === "cam" ? { video: true } : { audio: true }); st.getTracks().forEach(t => t.stop()); } catch (e) { toast(k === "cam" ? "Camera permission was not given." : "Microphone permission was not given."); }
      SH.busy = false; await shDevs(); if (SH.el) shPaint(); return;
    }
    if (a === "set") {
      setPref(k, id);
      if (k === "mic") micRestart();
      else if (k === "spk" && S.call && canSink()) { RTC.outputs = (SH.devs || []).filter(d => d.kind === "audiooutput"); setSink(id || "default"); setPref("spk", id); }
      else if (k === "cam" && typeof camRestart === "function") camRestart();
      return shPaint("main");
    }
    if (a === "tog") {
      const on = !togOn(k);
      if (k === "clean") { if (window.BibleyVoiceClean) { window.BibleyVoiceClean.setEnabled(on); if (S.call) setClean(on, true); } else { setPref("noise", on); micRestart(); } }
      else { setPref(k, on); if (k === "echo" || k === "agc") micRestart(); if (k === "ring" && on) { ringStart(); setTimeout(ringStop, 1600); } if (k === "popup") renderRing(); }
      shPaint();
      const r = SH.el && SH.el.querySelector('.bf-sr-tog[data-sp="tog:' + k + '"]'); if (r) try { r.focus({ preventScroll: true }); } catch (e) {}
      return;
    }
    if (a === "go") { sheetClose(); if (!S.open) await open(); setSec("settings", true); showView({ type: "settings", page: k }); }
  }
  async function shSave(f) {
    const k = f.dataset.shform, v = (f.querySelector(".vp-in").value || "").trim(), msg = f.querySelector(".bf-sh-msg");
    if (k === "name" && !v) { msg.textContent = "Your display name can't be empty."; return; }
    SH.busy = true; msg.textContent = "Saving...";
    try { const body = {}; body[k] = v; const p = await API.saveProfile(body); applyProfile(p); paintMe(); if (S.view && S.view.type === "settings") renderMain(); SH.busy = false; shPaint("main"); }
    catch (err) { SH.busy = false; if (err && err.signedOut) { sheetClose(); return signedOutNow(err); } msg.textContent = errText(err); }
  }

  // ---- 10.11 calls anywhere in Bibley: a floating incoming-call card with a ringtone, and a small floating bar while a call runs ----
  const RING = { ac: null, t: 0, on: false };
  function ringStart() {
    if (RING.on) return; RING.on = true;
    const beat = () => {
      if (!RING.on) return;
      if (prefs().ring) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!RING.ac || RING.ac.state === "closed") RING.ac = new AC();
          const ac = RING.ac; if (ac.state === "suspended") ac.resume().catch(() => {});
          const t0 = ac.currentTime + 0.03;
          [[659.25, 0], [830.61, 0.18], [987.77, 0.36], [659.25, 0.9], [830.61, 1.08], [987.77, 1.26]].forEach(([f, at]) => {
            const o = ac.createOscillator(), g = ac.createGain();
            o.type = "sine"; o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.11, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.7);
            o.connect(g); g.connect(ac.destination); o.start(t0 + at); o.stop(t0 + at + 0.75);
          });
        } catch (e) {}
      }
      try { if (navigator.vibrate) navigator.vibrate([250, 120, 250]); } catch (e) {}
      RING.t = setTimeout(beat, 3200);
    };
    beat();
  }
  function ringStop() {
    if (!RING.on) return; RING.on = false; clearTimeout(RING.t);
    if (RING.ac) { try { RING.ac.close(); } catch (e) {} RING.ac = null; }
    try { if (navigator.vibrate) navigator.vibrate(0); } catch (e) {}
  }
  function ringNotify(c, show) {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted" || !navigator.serviceWorker) return;
      const tag = "bf-call-" + c.id;
      navigator.serviceWorker.getRegistration().then(r => {
        if (!r) return;
        if (show) { const u = c.callerUser || {}; return r.showNotification((u.name || "A friend") + " is calling", { body: c.kind === "group" ? "Group call: " + c.title : "Open Bibley to answer", tag, icon: "icons/icon-192.png", renotify: true, requireInteraction: true, data: { url: "./" } }); }
        return r.getNotifications({ tag }).then(ns => ns.forEach(n => n.close()));
      }).catch(() => {});
    } catch (e) {}
  }
  function renderRing() {
    const c = S.call, inc = !!c && c.phase === "incoming";
    if (inc && !prefs().popup && !S.open) { if (ring) { ring.hidden = true; ring.innerHTML = ""; } html.classList.remove("bf-ringing"); ringStart(); if (document.hidden) ringNotify(c, true); return; } // pop-up off: ring only; answer in Fellowship
    if (!inc) { if (ring) { ring.hidden = true; ring.innerHTML = ""; } html.classList.remove("bf-ringing"); ringStop(); return; }
    if (!ring) {
      ring = document.createElement("div"); ring.className = "bf-ring"; ring.hidden = true;
      ring.setAttribute("role", "alertdialog"); ring.setAttribute("aria-live", "assertive"); ring.setAttribute("aria-label", "Incoming call");
      ring.addEventListener("click", onClick);
      document.body.appendChild(ring);
    }
    const u = c.callerUser || {}, key = c.id;
    if (ring.dataset.call !== key || ring.hidden) {
      ring.dataset.call = key;
      ring.innerHTML = '<div class="bf-ring-card"><div class="bf-ring-av"><i class="bf-ring-pulse"></i>' + av(u.name, false, u.username) + '</div><div class="bf-ring-t"><b>' + esc(u.name || "A friend") + "</b><span>" + (c.kind === "group" ? "Group call &middot; " + esc(c.title) : "@" + esc(u.username || "") + " &middot; Voice call") + "</span><small>Incoming call\u2026</small></div>" +
        '<div class="bf-ring-acts"><button type="button" class="bf-ring-b bf-ring-no" data-act="calldecline" aria-label="Decline call" title="Decline">' + I.hang + '</button><button type="button" class="bf-ring-b bf-ring-yes" data-act="callaccept" aria-label="Accept call" title="Accept">' + I.phoneF + "</button></div></div>";
      ring.hidden = false; html.classList.add("bf-ringing");
      ringStart();
      if (document.hidden) ringNotify(c, true);
      setTimeout(() => { const b = ring.querySelector(".bf-ring-yes"); if (b && !ring.hidden && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) try { b.focus({ preventScroll: true }); } catch (e) {} }, 50);
    }
  }
  // 10.11.3 the floating in-call pill outside the call room: the Bibley AI call pill (.bc-bar from bibley-call.css) with the friend or group,
  // the timer, a status line, mute and hang up; tapping it returns to the call. Hidden while the call room is on screen.
  const PILL_HANG = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M3.2 13.6c4.9-4.4 12.7-4.4 17.6 0l-1.9 2.6-3.4-1.2v-2.3a10.6 10.6 0 0 0-7 0V15l-3.4 1.2z" fill="currentColor"/></svg>';
  const pillMic = m => '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (m ? '<path d="M9 9v2.5a3 3 0 0 0 5.1 2.1M15 10.5V6.5a3 3 0 0 0-5.7-1.3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 10.8 4.9M18.5 11.5a6.4 6.4 0 0 1-.6 2.7M12 18v3M4 4l16 16"/>' : '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>') + "</svg>";
  const pillDeaf = d => '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15v-2.5a8 8 0 0 1 16 0V15"/><rect x="3.5" y="14" width="4" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4" height="6.5" rx="1.6"/>' + (d ? '<path d="M3.5 3.5l17 17"/>' : "") + "</svg>";
  const callRoomShown = () => !!(S.open && S.view && S.view.type === "call" && (wide() || S.mdetail));
  function pillStatus(c) {
    const sp = c.speaking && c.people.find(p => p.username === c.speaking && p.username !== meName());
    if (sp) return sp.name + " is speaking";
    const d = c.deafened ? "Deafened \u00b7 " : "";
    if (c.people.length < 2) return d + ((c.ringing && c.ringing.length) || c.kind !== "group" ? "Ringing\u2026" : "Waiting for others\u2026");
    if (RTC.peers.size && ![...RTC.peers.values()].some(p => p.pc.connectionState === "connected")) return d + "Connecting\u2026";
    return (d || (c.muted ? "Muted \u00b7 " : "")) + (c.kind === "group" ? "Voice connected \u00b7 " + c.people.length + " people" : "Voice connected");
  }

  function renderBar() {
    renderRing();
    if (!bar) {
      bar = document.createElement("div"); bar.className = "bc-bar bf-pillbar"; bar.hidden = true;
      bar.setAttribute("role", "button"); bar.setAttribute("tabindex", "0"); bar.dataset.act = "callexpand";
      bar.addEventListener("click", e => { if (PILL.justDragged) { e.preventDefault(); e.stopPropagation(); PILL.justDragged = false; return; } onClick(e); });
      bar.addEventListener("keydown", e => { if (e.target === bar && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); expandCall(); } });
      pillDrag(bar);
      document.body.appendChild(bar);
      window.addEventListener("resize", () => { if (bar && !bar.hidden) pillPlace(); });
    }
    const c = S.call;
    const show = !!c && c.phase === "active" && !callRoomShown();
    bar.hidden = !show; html.classList.toggle("bf-has-call", show);
    if (!show) return;
    const me = meName(), other = c.kind === "group" ? null : c.people.find(p => p.username !== me) || (c.ringing || [])[0] || (c.callerUser && c.callerUser.username !== me ? c.callerUser : null);
    const name = other ? other.name || "@" + other.username : c.title || "Call";
    bar.setAttribute("aria-label", "Return to the call with " + name);
    bar.setAttribute("data-state", c.speaking && c.speaking !== me ? "speaking" : "");
    bar.innerHTML = '<span class="bc-bar-ava bf-pill-ava">' + (other ? av(other.name, false, other.username) : srvIcon({ id: c.id, name: c.title || "Group" })) + "</span>" +
      '<span class="bc-bar-txt"><span class="bc-bar-top"><b>' + esc(name) + '</b><span class="bf-timer">' + mmss(Date.now() - c.startedAt) + '</span></span><span class="bc-bar-st bf-speaking" aria-live="off">' + esc(pillStatus(c)) + "</span></span>" +
      '<button type="button" class="bc-bar-btn" data-act="callmute" aria-pressed="' + !!c.muted + '" aria-label="' + (c.muted ? "Unmute" : "Mute") + '" title="' + (c.muted ? "Unmute" : "Mute") + '">' + pillMic(c.muted) + "</button>" +
      '<button type="button" class="bc-bar-btn bf-pill-deaf" data-act="calldeaf" aria-pressed="' + !!c.deafened + '" aria-label="' + (c.deafened ? "Undeafen" : "Deafen") + '" title="' + (c.deafened ? "Undeafen" : "Deafen") + '">' + pillDeaf(c.deafened) + "</button>" +
      '<button type="button" class="bc-bar-btn bc-bar-end" data-act="callend" aria-label="Hang up" title="Hang up">' + PILL_HANG + "</button>";
    pillPlace();
  }
  // 10.11.7 the pill can be dragged anywhere (touch and mouse); on release it snaps to the nearest side or corner inside the safe area,
  // and the spot is kept on this device. A tap still opens the call and the buttons still work: only a move past 8 px counts as a drag.
  const K_PILL = "bibley_fs_pill_v1", PILL = { pos: null, justDragged: false, d: null };
  try { PILL.pos = JSON.parse(localStorage.getItem(K_PILL) || "null"); } catch (e) {}
  function safeInsets() {
    let pr = PILL.probe;
    if (!pr) { pr = PILL.probe = document.createElement("div"); pr.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)"; document.body.appendChild(pr); }
    const cs = getComputedStyle(pr); return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  }
  const PM = 10;
  function pillBox(x, y, w, h) {
    const si = safeInsets(), W = innerWidth, H = innerHeight;
    return { x: Math.min(Math.max(x, si.l + PM), Math.max(si.l + PM, W - si.r - PM - w)), y: Math.min(Math.max(y, si.t + PM), Math.max(si.t + PM, H - si.b - PM - h)) };
  }
  function pillPlace() {
    if (!bar || bar.hidden || (PILL.d && PILL.d.on)) return;
    const p = PILL.pos;
    if (!p) { bar.classList.remove("bf-pill-moved"); bar.style.left = bar.style.top = bar.style.right = bar.style.bottom = bar.style.width = ""; return; }
    bar.classList.add("bf-pill-moved");
    bar.style.width = ""; bar.style.right = "auto"; bar.style.bottom = "auto"; bar.style.left = "0px"; bar.style.top = "0px";
    const r = bar.getBoundingClientRect(), si = safeInsets(), W = innerWidth, H = innerHeight;
    const x = p.side === "l" ? 0 : p.side === "r" ? W : (W - r.width) / 2;
    const y = si.t + PM + p.fy * Math.max(0, H - si.t - si.b - 2 * PM - r.height);
    const b = pillBox(p.side === "r" ? x - r.width : x, y, r.width, r.height);
    bar.style.left = b.x + "px"; bar.style.top = b.y + "px";
  }
  function pillDrag(el) {
    el.addEventListener("pointerdown", e => {
      if (e.button != null && e.button !== 0) return;
      const r = el.getBoundingClientRect();
      PILL.d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, on: false };
    });
    window.addEventListener("pointermove", e => {
      const d = PILL.d; if (!d || d.id !== e.pointerId) return;
      if (!d.on) {
        if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8) return;
        d.on = true; try { el.setPointerCapture(e.pointerId); } catch (x) {}
        el.classList.add("bf-pill-drag", "bf-pill-moved"); el.style.right = "auto"; el.style.bottom = "auto"; el.style.width = "";
        const r2 = el.getBoundingClientRect(); d.dx = Math.min(d.dx, r2.width - 24); d.w = r2.width; d.h = r2.height;
      }
      if (e.cancelable) e.preventDefault();
      const b = pillBox(e.clientX - d.dx, e.clientY - d.dy, d.w, d.h);
      el.style.left = b.x + "px"; el.style.top = b.y + "px";
    });
    const end = e => {
      const d = PILL.d; if (!d || d.id !== e.pointerId) return; PILL.d = null;
      if (!d.on) return;
      PILL.justDragged = true; setTimeout(() => { PILL.justDragged = false; }, 350);
      el.classList.remove("bf-pill-drag");
      const r = el.getBoundingClientRect(), si = safeInsets(), W = innerWidth, H = innerHeight, cx = r.left + r.width / 2;
      const side = r.width > W * 0.92 ? "c" : cx < W * 0.42 ? "l" : cx > W * 0.58 ? "r" : "c";
      const span = Math.max(1, H - si.t - si.b - 2 * PM - r.height);
      let fy = (r.top - si.t - PM) / span; fy = fy < 0.2 ? 0 : fy > 0.8 ? 1 : Math.min(1, Math.max(0, fy)); // near the top or bottom: snap to that edge (a corner when it is also on a side)
      PILL.pos = { side, fy: Math.round(fy * 1000) / 1000 };
      try { localStorage.setItem(K_PILL, JSON.stringify(PILL.pos)); } catch (x) {}
      el.classList.add("bf-pill-snap"); pillPlace(); setTimeout(() => el.classList.remove("bf-pill-snap"), 260);
    };
    window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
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
      if (had) ringNotify(had, false);
      rtcStop(); micStop(); S.call = null; clearInterval(tick); clearInterval(speakT); renderBar(); liveTAStop("call"); CNB.id = null; paintCallNb();
      if (S.view && S.view.type === "call") { S.view = null; if (wide()) renderMain(); else { S.mdetail = false; place(); } }
      pollSoon(); return;
    }
    const prev = S.call && S.call.id === call.id ? S.call : {};
    const wasActive = prev.phase === "active";
    S.call = Object.assign({ clean: !window.BibleyVoiceClean || window.BibleyVoiceClean.enabled(), muted: false, outLabel: "Speaker", expanded: false, addOpen: false, syncOpen: false, outOpen: false, synced: null, speaking: null, since: Date.now() }, prev, call, { phase });
    if (!S.call.startedAt) S.call.startedAt = Date.now();
    if (phase === "active") ringNotify(S.call, false);
    if (phase === "active" && !wasActive) {
      S.call.joinedAt = Date.now(); window.addEventListener("pagehide", onLeavePage);
      const cp = prefs();
      if (cp.muteJoin && !S.call.muted) { S.call.muted = true; API.setMuted(S.call.id, true).catch(() => {}); }
      if (cp.spk && canSink()) { RTC.sink = cp.spk; navigator.mediaDevices.enumerateDevices().then(ds => { const d = ds.find(x => x.deviceId === cp.spk); if (!d) RTC.sink = ""; else if (S.call && d.label) { S.call.outLabel = d.label.slice(0, 24); renderCallSoft(); } }).catch(() => {}); }
      micStart();
    }
    if (phase === "active") reconcileCall(S.call);
    renderBar(); if (phase === "active" && !wasActive) startTimers();
    if (S.view && S.view.type === "call") renderMain();
    pollSoon(phase === "active" && !wasActive ? 200 : undefined);
  }
  function onLeavePage() { if (S.call && S.call.phase === "active") { try { API.endCall(S.call.id, { keepalive: true }); } catch (e) {} } }
  async function expandCall() {
    if (!S.call) return;
    try { const NB = window.BibleyStudyNB; if (NB && NB.isOpen && NB.isOpen()) NB.close(); } catch (e) {}
    S.call.expanded = true;
    if (!S.open) await open();
    showView({ type: "call" }); renderBar();
  }
  function minimizeCall() {
    if (!S.call) return;
    S.call.expanded = false; renderBar();
    if (wide()) showView(defaultView()); else { S.view = null; S.mdetail = false; place(); }
  }
  async function startCall(target) {
    if (S.call) { toast("End the current call before starting another."); return; }
    endAiCall();
    try { const c = await API.startCall(target); setCall(c, "active"); expandCall(); }
    catch (e) { if (e && e.signedOut) return signedOutNow(e); toast(errText(e)); flash(S.view && S.view.type === "chat" ? "chat" : "friends", errText(e), "err"); if (S.view && S.view.type === "chat") renderMain(); else paintSide(); }
  }
  async function acceptCall() {
    const id = S.call && S.call.id; if (!id) return;
    ringStop(); endAiCall();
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
    // 10.11.4 tell the others first ("bye" closes their connection to us at once), then leave the call on the Worker
    if (c.phase === "active") { try { await Promise.race([API.signal(c.id, "*", "bye", {}).catch(() => {}), new Promise(r => setTimeout(r, 1500))]); } catch (e) {} }
    try { if (c.phase === "incoming") await API.declineCall(c.id); else await API.endCall(c.id); } catch (e) {}
  }
  // 10.11.4 one call at a time: a Fellowship call ends the Bibley AI call, and the AI call ends a Fellowship call (bibley-call.js)
  function endAiCall() { try { const B = window.BibleyCall; if (B && B.active) B.hangUp(); } catch (e) {} }

  const PL = { t: 0, s: "", busy: false, fails: 0, stamp: null, kstamp: null, reqs: null, unread: null, key: "", m: 0 };
  function pollDelay() {
    if (PL.fails) return Math.min(60000, 2000 * Math.pow(2, PL.fails));
    const c = S.call;
    if (c && c.phase === "incoming") return 2000;
    if (c && c.phase === "active") { const settling = Date.now() - (c.joinedAt || 0) < 25000 || [...RTC.peers.values()].some(p => p.pc.connectionState !== "connected") || (c.ringing && c.ringing.length); return settling ? 1200 : 3000; }
    if (document.hidden) return 60000;
    // 10.12: an open chat / channel gets new messages pushed over its WebSocket, so the poll only carries calls, badges and the
    // chat list then (8 s like the rest of Fellowship); without a live socket it falls back to the old 2.5 s message polling
    if (S.open && S.view && S.view.type === "note") return 2500;
    if (S.open && S.view && (S.view.type === "chat" || S.view.type === "community")) return WS && WS.live && WS.room === PL.key ? 8000 : 2500;
    if (S.open) return 8000;
    return 10000; // 10.11: was 25 s; a call now rings on any screen, so it has to be noticed within a ring (45 s)
  }
  function wanted() { if (!API.hasAccount()) return false; if (S.open || S.call) return true; try { return !!(JSON.parse(localStorage.getItem(K_ON) || "{}") || {}).on; } catch (e) { return false; } }
  function pollSoon(ms) { wsSync(); clearTimeout(PL.t); PL.t = 0; if (!wanted()) return; PL.t = setTimeout(pollNow, ms == null ? pollDelay() : ms); }

  // 10.12 real-time Fellowship. The open chat / channel keeps a WebSocket to its room on the Worker (a Durable Object); the Worker
  // saves every message to D1 first and then pushes it to the room, so what arrives here is already stored. Reconnects back off
  // (1 s, 2 s, 4 s ... 30 s); every (re)connect catches up over REST (the poll's messages after PL.m), so nothing is missed while
  // it was down. While it is down the old 2.5 s message polling carries on. It closes when the chat is left, Fellowship is closed,
  // or the page has been hidden for 30 s, and opens again on return.
  var WS = { sock: null, room: "", want: "", tries: 0, t: 0, live: false, rx: 0, ka: 0, hideT: 0, closeT: 0 };
  function wsRoomFor(key) { return /^(chat|channel):[A-Za-z0-9-]{1,64}$/.test(key || "") ? key : ""; }
  function wsSync() {
    if (!WS || !API || !API.liveSocket) return;
    const room = S.open && !WS.hidden && API.hasAccount() ? wsRoomFor(PL.key) : "";
    if (!room) { // a re-render clears PL.key for a moment; only let go of the socket if it stays cleared
      WS.want = "";
      if ((WS.sock || WS.t) && !WS.closeT) WS.closeT = setTimeout(() => { WS.closeT = 0; if (!WS.want) wsClose(); }, 1500);
      return;
    }
    clearTimeout(WS.closeT); WS.closeT = 0;
    if (room === WS.want && (WS.sock || WS.t)) return;
    WS.want = room;
    if (WS.room !== room) { wsClose(); WS.want = room; WS.tries = 0; }
    if (!WS.sock && !WS.t) wsOpen();
  }
  function wsClose() {
    clearTimeout(WS.t); WS.t = 0; clearInterval(WS.ka); WS.ka = 0;
    const s = WS.sock; WS.sock = null; WS.live = false; WS.room = ""; WS.want = "";
    if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(1000, "left"); } catch (e) {} }
  }
  function wsOpen() {
    const room = WS.want; if (!room) return;
    let s = null; try { s = API.liveSocket(room); } catch (e) { s = null; }
    WS.room = room;
    if (!s) { wsRetry(); return; }
    WS.sock = s; WS.rx = Date.now();
    s.onmessage = ev => {
      WS.rx = Date.now();
      if (ev.data === "pong") return;
      let j; try { j = JSON.parse(ev.data); } catch (e) { return; }
      if (window.BibleyAvatars && j.message) window.BibleyAvatars.learn(j.message);
      if (j.t === "hello") {
        const again = WS.tries > 0 || WS.was; WS.live = true; WS.tries = 0; WS.was = true;
        pollSoon(again ? 0 : 300); // catch up on anything posted while the socket was opening or down
      } else if (j.room === WS.room && (j.t === "changed" || j.t === "new")) {
        if (j.t === "new") pollSoon(0); else toolReload(j.room).catch(bgErr);
      } else if (j.t === "msg" && j.message && j.room === WS.room) {
        if (S.open && PL.key === j.room) pollSoon(0);
        else cacheMessages(j.room, [j.message]);
        const sn = j.message.sender && j.message.sender.username;
        if (sn && sn !== meName() && j.room.startsWith("chat:")) refresh("chats");
      }
    };
    s.onclose = () => { if (WS.sock !== s) return; WS.sock = null; WS.live = false; clearInterval(WS.ka); WS.ka = 0; wsRetry(); };
    s.onerror = () => {};
    clearInterval(WS.ka);
    WS.ka = setInterval(() => { // keepalive: answered by the room without waking it; a silent socket is dropped and redialled
      if (WS.sock !== s) return clearInterval(WS.ka);
      if (Date.now() - WS.rx > 65000) { try { s.close(); } catch (e) {} if (WS.sock === s) { WS.sock = null; WS.live = false; wsRetry(); } return; }
      if (s.readyState === 1) try { s.send("ping"); } catch (e) {}
    }, 25000);
  }
  function wsRetry() {
    clearTimeout(WS.t); WS.t = 0;
    if (!WS.want || WS.want !== WS.room) return;
    const d = Math.min(30000, 1000 * Math.pow(2, WS.tries)) + Math.floor(Math.random() * 400);
    WS.tries = Math.min(WS.tries + 1, 6);
    WS.t = setTimeout(() => { WS.t = 0; if (WS.want && !WS.sock) wsOpen(); }, d);
    pollSoon(); // live is off now, so the message poll is back to 2.5 s
  }
  async function pollNow() {
    clearTimeout(PL.t);
    if (PL.busy || !wanted()) return;
    PL.busy = true;
    const started = Date.now(), v = S.view, q = { s: PL.s };
    const key = S.open ? PL.key : "";
    if (key) { const i = key.indexOf(":"); q[key.slice(0, i)] = key.slice(i + 1); q.m = PL.m; }
    if (S.open && S.note) q.note = S.note.id;
    if (S.open && S.sec === "server" && S.server && toolAccess(S.server).joined) q.com=S.server;
    if(key && PL.updatedRoom===key && PL.updated) q.u=PL.updated;
    try {
      const r = await API.poll(q);
      PL.fails = 0; PL.s = r.s;
      if(key && key===PL.key && !r.updateOverflow) { PL.updatedRoom=key; PL.updated=r.now; }
      if (S.offline) { S.offline = false; schedulePaint(); }
      handlePoll(r, started, key, v);
    } catch (e) {
      if (e && e.signedOut) { PL.busy = false; signedOutNow(e); return; }
      PL.fails = Math.min(PL.fails + 1, 5);
    }
    PL.busy = false;
    pollSoon();
  }
  function handlePoll(r, started, key, v) {
    (r.signals || []).forEach(onSignal);
    const c = r.call;
    if (c) {
      if (!S.call && c.myState === "ringing") setCall(c, "incoming");
      else if (S.call && S.call.id === c.id) {
        if (S.call.phase === "active" && c.myState === "joined") { const before = S.call.people.map(p => p.username + (p.muted ? "m" : "")).join() + "|" + (S.call.ringing || []).length; Object.assign(S.call, { people: c.people, ringing: c.ringing, title: c.title, kind: c.kind, participants: c.participants }); reconcileCall(S.call); const after = S.call.people.map(p => p.username + (p.muted ? "m" : "")).join() + "|" + (S.call.ringing || []).length; if (before !== after) renderCallSoft(); }
        else if (S.call.phase === "incoming" && c.myState !== "ringing") setCall(null);
      }
    } else if (S.call && started > S.call.since + 500) {
      const was = S.call.phase; setCall(null);
      toast(was === "incoming" ? "Missed call" : "The call has ended");
    }
    if (S.badges.chats !== r.unread || S.badges.friends !== r.requests) { S.badges.chats = r.unread; S.badges.friends = r.requests; syncDock(); if (S.open) paintRail(); }
    const chatsChanged = PL.stamp !== null && (PL.stamp !== r.stamp || PL.unread !== r.unread);
    const reqChanged = PL.reqs !== null && PL.reqs !== r.requests;
    const comsChanged = PL.kstamp !== null && r.kstamp != null && PL.kstamp !== r.kstamp;
    PL.stamp = r.stamp; PL.reqs = r.requests; PL.unread = r.unread; if (r.kstamp != null) PL.kstamp = r.kstamp;
    if (chatsChanged) refresh("chats");
    if (reqChanged) refresh("friends");
    if (comsChanged && (S.open || dget("coms"))) refresh("coms");
    if (r.com && S.server===r.com) {
      const p=Object.fromEntries((r.mentions||[]).map(x=>[x.channelId,x.count]));
      S.pings ||= {}; if(JSON.stringify(S.pings[r.com])!==JSON.stringify(p)){S.pings[r.com]=p; paintRail(); paintSide();}
    }
    if (key && key===PL.key && S.open) {
      if(r.roomDenied){const v=S.view; delete DS.d["ch:"+key.slice(8)]; if(v && v.type==="community")delete DS.d["com:"+v.id]; dsSave(); PL.key=""; toast("You no longer have access to this channel."); renderMain(); return;}
      if(r.messages && r.messages.length) appendMessages(r.messages,key);
      if(r.changes && r.changes.length) replaceMessages(r.changes,key);
      if(r.updateOverflow){PL.updated=0; toolReload(key).catch(bgErr);}
    }
    if (r.note && S.note && r.note.id === S.note.id && r.note.version > S.note.version) {
      if (liveTAOn("note")) { /* live editing keeps it in step */ }
      else if (!S.note.dirty) reloadNote();
      else { const st = main.querySelector(".bf-editor .bf-save"); if (st) st.textContent = "@" + r.note.updatedByUser.username + " saved a newer version"; }
    }
  }
  function replaceMessages(msgs,key) {
    const dk=key.startsWith("chat:")?key:"ch:"+key.slice(8), d=dget(dk), stream=main && main.querySelector('.bf-stream');
    if(!d || !stream) return;
    const map=new Map(msgs.map(m=>[m.id,m]));
    const next=d.messages.map(m=>map.get(m.id)||m);
    for(const m of msgs) { const el=stream.querySelector('[data-n="'+(+m.n)+'"]'); if(el) el.outerHTML=msgEntry(m); }
    dset(dk,{...d,messages:next},true);
  }
  function cacheMessages(key, msgs) {
    const dk = key.startsWith("chat:") ? key : "ch:" + key.slice(8), d = dget(dk);
    if (!d || !Array.isArray(d.messages)) return;
    const have = new Set(d.messages.map(m => +m.n)), add = msgs.filter(m => !have.has(+m.n));
    if (add.length) dset(dk, Object.assign({}, d, { messages: d.messages.concat(add).sort((a, b) => a.n - b.n).slice(-100) }), true);
  }
  function appendMessages(msgs, key) {
    const s = main && main.querySelector(".bf-stream"); if (!s) return;
    const seen = new Set(), fresh = msgs.filter(m => { const n = +m.n; if (!n || seen.has(n) || s.querySelector('[data-n="' + n + '"]')) return false; seen.add(n); return true; }).sort((a, b) => a.n - b.n);
    cacheMessages(key, msgs);
    if (!fresh.length) return;
    const near = s.scrollHeight - s.scrollTop - s.clientHeight < 80;
    const empty = s.querySelector(".bf-empty-row"); if (empty) empty.remove();
    const rows = s.querySelectorAll(".bf-msg[data-n]"), last = rows.length ? +rows[rows.length - 1].dataset.n : 0;
    if (+fresh[0].n > last) s.insertAdjacentHTML("beforeend", fresh.map(msgEntry).join(""));
    else fresh.forEach(m => { const after = [...s.querySelectorAll(".bf-msg[data-n]")].find(e => +e.dataset.n > +m.n); if (after) after.insertAdjacentHTML("beforebegin", msgEntry(m)); else s.insertAdjacentHTML("beforeend", msgEntry(m)); });
    PL.m = Math.max(PL.m, ...fresh.map(m => +m.n));
    if (near) s.scrollTop = s.scrollHeight;
    if (key.startsWith("chat:")) API.markChatRead(key.slice(5), PL.m).catch(() => {});
  }
  function signedOutNow(e) {
    const was = signedIn();
    S.session = { signedIn: false, moving: !!(e && e.moving), expired: !(e && e.moving) && API.hasAccount() };
    if (S.call) setCall(null);
    clearTimeout(PL.t); PL.t = 0;
    if (S.open) { S.sec = "settings"; paintChrome(); if (wide()) showView({ type: "account" }); else { S.view = null; S.mdetail = false; place(); renderMain(); } }
    else if (was) syncDock();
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
          S.acct = API.accountId(); S.claiming = false; dsLoad();
          flash("auth", null); flash("friends", "Welcome, @" + S.session.user.username + ". Search for friends by their @username.");
          await boot(true);
          if (S.pendingInvite) { const code = S.pendingInvite; S.pendingInvite = null; setSec("home", true); showView({ type: "joininvite", code }); }
          else setSec("friends");
        } catch (err) { S.claiming = false; flash("auth", errText(err), "err"); paintSide(); if (S.view && S.view.type === "account") renderMain(); }
      } else if (k === "profile") {
        try {
          const p = await API.saveProfile({ name: val("name"), status: val("status") });
          applyProfile(p); flash("profile", "Changes saved.");
        } catch (err) { if (err && err.signedOut) return signedOutNow(err); flash("profile", errText(err), "err"); }
        renderMain();
      } else if (k === "usersearch") {
        S.searchQ = val("q");
        try { S.search = S.searchQ ? await API.searchUsers(S.searchQ) : null; flash("friends", null); } catch (err) { flash("friends", errText(err), "err"); }
        const inp = list.querySelector('input[name="q"]'); if (inp) inp.blur();
        S.pendingPaint = false; paintSide();
      } else if (k === "pubsearch") {
        S.pubQ = val("q"); const inp = list.querySelector('input[name="q"]'); if (inp) inp.blur();
        DS.d.pub = undefined; S.pendingPaint = false; paintSide(); refresh("pub");
      } else if (k === "chatsend") {
        const text = val("text"); if (!text) return;
        const inp = f.querySelector("input"); if (inp) inp.value = "";
        const id = S.view.id;
        try {
          const m = await API.sendMessage(id, { text, replyId:draftReply && draftReply.key===PL.key?draftReply.id:undefined }); draftReply=null; main.querySelector(".bf-reply-draft")?.remove(); flash("chat", null);
          if (S.view && S.view.type === "chat" && S.view.id === id && m) { appendMessages([m], "chat:" + id); scrollStream(); }
          fetchKey("chat:" + id, () => API.getChat(id)).catch(() => {}); refresh("chats");
        } catch (err) { if (inp && !inp.value) inp.value = text; flash("chat", errText(err), "err"); renderMain({ keep: true }); }
        const i2 = main.querySelector(".bf-composer input"); if (i2 && wide()) i2.focus();
      } else if (k === "chansend") {
        const text = val("text"); if (!text) return;
        const inp = f.querySelector("input"); if (inp) inp.value = "";
        const v = S.view, chId = v.channel || S.lastCh[v.id];
        try {
          const m = await API.postToChannel(v.id, chId, { text, replyId:draftReply && draftReply.key===PL.key?draftReply.id:undefined }); draftReply=null; main.querySelector(".bf-reply-draft")?.remove(); flash("channel", null);
          if (S.view === v && m) { appendMessages([m], "channel:" + chId); scrollStream(); }
          fetchKey("ch:" + chId, () => API.getChannel(v.id, chId)).catch(() => {}); refresh("coms");
        } catch (err) { if (inp && !inp.value) inp.value = text; flash("channel", errText(err), "err"); renderMain({ keep: true }); }
      } else if (k === "createcom") {
        try {
          const r = await API.createCommunity({ name: val("name"), about: val("about"), visibility: val("visibility") || "invite" });
          flash("newcom", null); flash("community", "Your server is ready. Invite people to join it.");
          await refresh("coms"); openServer(r.id); if (!wide()) showView({ type: "invite", id: r.id });
        } catch (err) { flash("newcom", errText(err), "err"); renderMain(); }
      } else if (k === "addchan") {
        const id = f.dataset.id;
        try { const r = await API.addChannel(id, { name: val("name"), topic: val("topic") }); flash("newchan", null); await fetchKey("com:" + id, () => API.getCommunity(id)); openServer(id, r.id); }
        catch (err) { flash("newchan", errText(err), "err"); renderMain(); }
      } else if (k === "srvsettings") {
        const id = f.dataset.id;
        try { const icon=fd.has("removeIcon")?null:await toolReadIcon(fd.get("icon")); await API.updateCommunity(id, { name: val("name"), about: val("about"), visibility: val("visibility"), icon }); flash("srvset", "Changes saved."); await fetchKey("com:" + id, () => API.getCommunity(id)); refresh("coms"); DS.at.pub = 0; }
        catch (err) { flash("srvset", errText(err), "err"); }
        renderMain();
      } else if (k === "joincode") {
        const code = API.inviteCode(val("code"));
        if (!code) { flash("joincode", "Paste an invite link or code.", "err"); renderMain(); return; }
        flash("joincode", null); showView({ type: "joininvite", code });
      } else if (k === "createnote") {
        const m = fd.getAll("m");
        if (!m.length) { flash("newnote", "Choose at least one friend to share with.", "err"); renderMain(); return; }
        try { const n = await API.createNote({ title: val("title"), members: m, chatId: S.view.chatId || null }); flash("newnote", null); refresh("notes"); setSec("notes", true); showView({ type: "note", id: n.id }); }
        catch (err) { flash("newnote", errText(err), "err"); renderMain(); }
      } else if (k === "syncpass") {
        await syncPassage(val("ref"));
      }
    } finally { if (busy && busy.isConnected) busy.disabled = false; }
  }
  function applyProfile(p) {
    if (!p) return;
    const m = dget("me") || {}, user = Object.assign({}, m.user || (S.session && S.session.user) || {}, { name: p.name, status: p.status }, p.avatar !== undefined ? { avatar: p.avatar } : {});
    dset("me", { user, profile: p });
    if (S.session) { S.session.profile = p; S.session.user = user; }
  }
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
      refresh("notes");
    } catch (err) {
      if (err && err.status === 409 && err.data && err.data.note) {
        S.note.conflict = err.data.note;
        if (st && st.isConnected) st.innerHTML = esc("@" + err.data.note.updatedByUser.username + " saved first.") + " " + '<button type="button" class="bf-link" data-act="notetheirs">Load theirs</button> <button type="button" class="bf-link" data-act="notemine">Keep mine</button>';
      } else if (st && st.isConnected) st.textContent = "Not saved: " + errText(err);
    }
  }
  function onInput(e) {
    const flt = e.target.closest("[data-filter]");
    if (flt) { S.dmQ = flt.value; const y = list.scrollTop; list.innerHTML = listChats(); list.scrollTop = y; markActive(); return; }
    const lv = e.target.closest(".bf-editor[data-lv]"); if (lv && liveTAOn(lv.dataset.lv)) { const L = LV.get(lv.dataset.lv); const b = lv.querySelector(".bf-note-body"); if (b) L.caret = [b.selectionStart, b.selectionEnd]; L.doc.input(); return; }
    const ed = e.target.closest(".bf-editor"); if (!ed || !S.note) return;
    S.note.dirty = 1; S.note.edits++;
    const st = ed.querySelector(".bf-save"); if (st && !S.note.conflict) st.textContent = "Editing...";
    clearTimeout(saveT);
    if (S.note.conflict) return;
    saveT = setTimeout(() => saveNoteNow(ed), 700);
  }
  async function onChange(e) {
    const cl = e.target.closest("input[data-clean]");
    if (cl && S.call) { setClean(cl.checked); return; }
    const pf = e.target.closest("input[data-pref]");
    if (pf) {
      if (pf.dataset.pref === "clean" && window.BibleyVoiceClean) window.BibleyVoiceClean.setEnabled(pf.checked);
      else setPref(pf.dataset.pref, pf.checked);
      if (pf.dataset.pref === "ring" && pf.checked) { ringStart(); setTimeout(ringStop, 1600); }
      return;
    }
    const pv = e.target.closest('form[data-form="privacy"] input[type="checkbox"]');
    if (pv) {
      const body = {}; body[pv.name] = pv.checked;
      try { const p = await API.saveProfile(body); applyProfile(p); flash("privacy", "Saved."); }
      catch (err) { pv.checked = !pv.checked; flash("privacy", errText(err), "err"); }
      const fr = main.querySelector('form[data-form="privacy"]'); if (fr) { const old = fr.querySelector(".bf-status"); if (old) old.remove(); fr.insertAdjacentHTML("beforeend", flashRow("privacy")); flash("privacy", null); }
      return;
    }
    const r = e.target.closest('input[name="target"]'); if (r) { S.share = Object.assign(S.share || {}, { sel: r.value, done: null }); flash("share", null); const fr = main.querySelector(".bf-ctrl-share .bf-status"); if (fr) fr.remove(); }
  }
  async function pickOutput() {
    const c = S.call; if (!c) return;
    const can = typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype && navigator.mediaDevices && navigator.mediaDevices.enumerateDevices;
    if (!can) { toast("This device picks the speaker itself. Use its volume or audio button to switch."); return; }
    c.outOpen = !c.outOpen; c.moreOpen = false;
    if (c.outOpen) { try { RTC.outputs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audiooutput"); } catch (e) { RTC.outputs = []; } }
    if (!(S.open && S.view && S.view.type === "call")) { await expandCall(); return; }
    renderCallSoft();
  }
  async function setSink(id) {
    RTC.sink = id; setPref("spk", id === "default" ? "" : id); const d = (RTC.outputs || []).find(x => x.deviceId === id);
    S.call.outLabel = d && d.label ? d.label.slice(0, 24) : "Speaker"; S.call.outOpen = false;
    await Promise.all([...RTC.peers.values()].map(p => p.audio && p.audio.setSinkId ? p.audio.setSinkId(id).catch(() => {}) : null));
    renderCallSoft();
  }

  async function onClick(e) {
    if (S.menu && !e.target.closest(".bf-menu, .bf-srvname")) { S.menu = null; paintSide(); }
    if (S.call && S.call.moreOpen && !e.target.closest(".bf-cmore, [data-act='callmore']")) { S.call.moreOpen = false; if (!e.target.closest("[data-act]")) { renderCallSoft(); return; } }
    const sel = e.target.closest("input[data-sel]"); if (sel) { try { sel.select(); } catch (x) {} }
    const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
    try { await act(b); }
    catch (err) {
      if (err && err.signedOut) { signedOutNow(err); return; }
      toast(errText(err));
      const k = S.view && S.view.type === "call" ? "call" : S.view && S.view.type === "community" ? "community" : S.view && S.view.type === "chat" ? "chat" : { home: "chats", server: "srv" }[S.sec] || S.sec;
      flash(k, errText(err), "err");
      if (k === "call") renderCallSoft(); else if (S.view && (k === "community" || k === "chat")) renderMain({ keep: true }); else paintSide();
    }
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(() => true, () => false);
    try { const ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return Promise.resolve(ok); } catch (e) { return Promise.resolve(false); }
  }
  async function act(b) {
    const a = b.dataset.act, id = b.dataset.id, u = b.dataset.u;
    switch (a) {
      case "msgtools": await toolMessageMenu(id); break;
      case "cancelreply": draftReply=null; main.querySelector('.bf-reply-draft')?.remove(); break;
      case "reactchip": await API.tools("POST",toolMsg(id,"/reaction"),{text:b.dataset.react,add:b.getAttribute("aria-pressed")!=="true"}); await toolReload(PL.key); break;
      case "pollvote": await API.tools("POST",toolMsg(id,"/vote"),{choice:+b.dataset.choice}); await toolReload(PL.key); break;
      case "newpoll": toolPoll(); break;
      case "toolssearch": toolSearch(id); break;
      case "toolsroles": await toolRoles(id); break;
      case "toolsmember": await toolMember(id,u); break;
      case "chanset": await toolChannel(id,b.dataset.ch); break;
      case "toolspings": await toolPings(id); break;
      case "toolsbans": await toolBans(id); break;
      case "toolsreports": await toolReports(id); break;
      case "appreport": toolAppReport(); break;
      case "close": close(); break;
      case "avpick": await pickAvatar(b); break;
      case "back": goBack(); break;
      case "retry": DS.failAt = 0; S.offline = false; boot(true).then(() => paintChrome()); if (S.sec === "discover") refresh("pub"); paintSide(); break;
      case "sec": setSec(b.dataset.sec); break;
      case "server": if (S.sec === "server" && S.server === id && wide()) break; openServer(id); break;
      case "settings": if (S.sec !== "settings") setSec("settings", true); showView({ type: "settings", page: b.dataset.page || "account" }); break;
      case "tab-account": setSec("settings"); if (wide()) showView({ type: "account" }); break;
      case "setsheet": sheetOpen(b); break;
      case "opensettings": openSettings(); break;
      case "dmsearch": S.dmSearch = !S.dmSearch; if (!S.dmSearch) S.dmQ = ""; paintSide(); { const f = sideHead.querySelector("[data-filter]"); if (f) f.focus(); } break;
      case "addfriend": setSec("friends", true); if (wide()) showView(null); else { S.view = null; S.mdetail = false; place(); } setTimeout(() => { const q = list.querySelector("#bf-addf-q"); if (q) q.focus(); }, 30); break;
      case "ffilter": S.friendsFilter = b.dataset.f; paintSide(); break;
      case "newchat": case "newdm": showView({ type: "newchat" }); break;
      case "addserver": showView({ type: "addserver" }); break;
      case "joinserver": flash("joincode", null); showView({ type: "addserver" }); setTimeout(() => { const i = main.querySelector('input[name="code"]'); if (i) i.focus(); }, 30); break;
      case "newcom": flash("newcom", null); showView({ type: "newcom" }); break;
      case "newchan": S.menu=null; paintSide(); await toolChannel(id); break;
      case "srvmenu": S.menu = S.menu === "srv" ? null : "srv"; paintSide(); break;
      case "invite": S.menu = null; S.invite = null; S.invSent = {}; flash("invite", null); paintSide(); showView({ type: "invite", id }); break;
      case "newinvite": { const r = await API.createInvite(id, { fresh: true, expiresHours: +b.dataset.h || 0, maxUses: +b.dataset.max || 0 }); S.invite = { id, code: r.code, maxUses: r.maxUses, expires: r.expires }; S.invSent = {}; flash("invite", "New link ready."); renderMain(); break; }
      case "copyinvite": { const i = S.invite; if (!i || !i.code) break; const ok = await copyText(inviteUrl(i.code)); toast(ok ? "Invite link copied" : "Select the link and copy it"); b.textContent = ok ? "Copied" : "Copy"; break; }
      case "shareinvite": { const i = S.invite; if (!i || !i.code || !navigator.share) break; const k = dget("com:" + i.id) || {}; try { await navigator.share({ title: "Join " + (k.name || "my server") + " on Bibley", text: "Join " + (k.name || "my server") + " on Bibley Fellowship", url: inviteUrl(i.code) }); } catch (e) {} break; }
      case "invitefriend": { const i = S.invite; if (!i || !i.code) break; const k = dget("com:" + i.id) || {}; const c = await API.openDirectChat(u); await API.sendMessage(c.id, { text: "Join me in " + (k.name || "my server") + " on Bibley: " + inviteUrl(i.code) }); S.invSent = Object.assign(S.invSent || {}, { [u]: 1 }); refresh("chats"); renderMain(); break; }
      case "revokeinvite": await API.revokeInvite(b.dataset.code); if (S.invite && S.invite.code === b.dataset.code) S.invite = null; flash("srvset", "Invite revoked."); renderMain(); break;
      case "joininvite": showView({ type: "joininvite", code: b.dataset.code }); break;
      case "acceptinvite": { const r = await API.joinByInvite(b.dataset.code); if(S.lastCh[r.id]) delete DS.d["ch:"+S.lastCh[r.id]]; flash("community", r.already ? "You're already in this server." : "Welcome! You joined the server."); await refresh("coms"); openServer(r.id); break; }
      case "notifyperm": try { await Notification.requestPermission(); } catch (e) {} renderMain(); break;
      case "chat": S.info = false; if (S.sec !== "home") setSec("home", true); showView({ type: "chat", id }); break;
      case "callchat": { const c = dget("chat:" + id) || await API.getChat(id); startCall({ type: "friend", id: c.username }); break; }
      case "members": S.mem = !memOn(); renderMain(); break;
      case "goread": goRead(b.dataset.ver, +b.dataset.b, +b.dataset.c, +b.dataset.v); break;
      case "chatnote": { const r = await API.noteForChat(id); refresh("notes"); setSec("notes", true); S.info = false; showView({ type: "note", id: r.id }); break; }
      case "community": { const mine = (dget("coms") || []).some(k => k.id === id); if (mine) openServer(id); else { S.sec = "server"; S.server = id; paintChrome(); fetchKey("com:" + id, () => API.getCommunity(id)).catch(bgErr); showView({ type: "community", id }); } break; }
      case "channel": S.lastCh[id] = b.dataset.ch; showView({ type: "community", id, channel: b.dataset.ch }); paintSide(); break;
      case "joincom": { await API.joinCommunity(id); flash("community", "You joined this server."); S.menu = null; const ch=S.view && S.view.id===id && (S.view.channel || S.lastCh[id]); if(ch) delete DS.d["ch:"+ch]; await Promise.all([refresh("coms"), fetchKey("com:" + id, () => API.getCommunity(id)),ch && fetchKey("ch:"+ch,()=>API.getChannel(id,ch))]); DS.at.pub = 0; paintChrome(); renderMain(); break; }
      case "leavecom": { const dlg = window.BibleyDialog; const yes = dlg && dlg.confirm ? await dlg.confirm("Leave this server? You can rejoin later" + ((dget("com:" + id) || {}).visibility === "invite" ? " with a new invite." : "."), { title: "Leave server?", okLabel: "Leave", danger: true }) : window.confirm("Leave this server?"); if (!yes) break;
        await API.leaveCommunity(id); S.menu = null; delete DS.d["com:" + id]; await refresh("coms"); S.server = null; setSec("home"); toast("You left the server."); break; }
      case "delcom": { const dlg = window.BibleyDialog; const yes = dlg && dlg.confirm ? await dlg.confirm("Delete this server and every post in it? This cannot be undone.", { title: "Delete server?", okLabel: "Delete", danger: true }) : window.confirm("Delete this server and every post in it?"); if (!yes) break;
        await API.deleteCommunity(id); delete DS.d["com:" + id]; await refresh("coms"); S.server = null; S.view = null; setSec("home"); toast("Server deleted."); break; }
      case "opennb": openInNotebook(id); break;
      case "note": S.info = false; if (S.sec !== "notes") setSec("notes", true); showView({ type: "note", id }); break;
      case "newnote": flash("newnote", null); if (S.sec !== "notes") setSec("notes", true); showView({ type: "newnote" }); break;
      case "noteinfo": S.info = !S.info; renderMain(); break;
      case "noteadd": await API.addNoteCollaborator(id, u); renderMain(); refresh("notes"); break;
      case "noteremove": await API.removeNoteCollaborator(id, u); renderMain(); refresh("notes"); break;
      case "notedelete": { const r = await API.deleteNote(id); flash("notes", r && r.left ? "You left the note." : "Note deleted."); S.view = null; await refresh("notes"); setSec("notes"); break; }
      case "notetheirs": { const n = S.note && S.note.conflict; if (n) { S.note.conflict = null; noteFill(n); } break; }
      case "notemine": { const n = S.note && S.note.conflict, ed = main.querySelector(".bf-editor"); if (n && ed) { S.note.conflict = null; S.note.version = n.version; saveNoteNow(ed, n.version); } break; }
      case "sendreq": { const r = await API.sendFriendRequest(u); S.search = S.searchQ ? await API.searchUsers(S.searchQ) : null; flash("friends", r.status === "accepted" ? "You and @" + u + " are now friends." : "Friend request sent to @" + u + "."); await refresh("friends"); paintSide(); break; }
      case "acceptreq": await API.acceptFriendRequest(id); if (S.searchQ) S.search = await API.searchUsers(S.searchQ); flash("friends", "Friend request accepted."); await refresh("friends"); paintSide(); break;
      case "declinereq": await API.declineFriendRequest(id); flash("friends", "Request declined."); await refresh("friends"); paintSide(); break;
      case "cancelreq": await API.cancelFriendRequest(id); flash("friends", "Request cancelled."); await refresh("friends"); paintSide(); break;
      case "fmenu": S.friendsOpenMenu = S.friendsOpenMenu === u ? null : u; paintSide(); break;
      case "fremove": await API.removeFriend(u); S.friendsOpenMenu = null; flash("friends", "@" + u + " was removed from your friends."); await refresh("friends"); paintSide(); break;
      case "fblock": await API.blockUser(u); S.friendsOpenMenu = null; flash("friends", "@" + u + " is blocked."); await refresh("friends"); refresh("chats"); paintSide(); break;
      case "funblock": await API.unblockUser(u); if (S.searchQ) S.search = await API.searchUsers(S.searchQ); flash("friends", "@" + u + " is unblocked."); await refresh("friends"); paintSide(); break;
      case "fmsg": { const known = (dget("chats") || []).find(c => c.kind === "direct" && c.username === u); const cid = known ? known.id : (await API.openDirectChat(u)).id; setSec("home", true); S.info = false; showView({ type: "chat", id: cid }); if (!known) refresh("chats"); break; }
      case "fcall": startCall({ type: "friend", id: u }); break;
      case "fnote": { const r = await API.noteForFriend(u); refresh("notes"); setSec("notes", true); S.info = false; showView({ type: "note", id: r.id }); break; }
      case "goverse": goVerse(+b.dataset.b, +b.dataset.c); break;
      case "callaccept": try { await acceptCall(); } catch (err) { setCall(null); throw err; } break;
      case "calldecline": await endCall(); break;
      case "callend": flash("call", null); await endCall(); break;
      case "micstart": MIC.p = null; MIC.state = "off"; await micStart(); RTC.peers.forEach(p => { const tr = sendTrack(); if (p.sender && tr) p.sender.replaceTrack(tr).catch(() => {}); }); break;
      case "callmute": if (S.call.deafened) setDeaf(false, false); else setMuted(!S.call.muted); break;
      case "calldeaf": setDeaf(!S.call.deafened); break;
      case "callclean": setClean(!S.call.clean); if (S.call.moreOpen) setTimeout(() => { const r = main && main.querySelector('.bf-cmore [data-act="callclean"]'); if (r) try { r.focus({ preventScroll: true }); } catch (e) {} }, 0); break;
      case "callout": await pickOutput(); break;
      case "callcam": if (VID.cam) camOff(); else await camOn(); break;
      case "callscreen": if (VID.screen) screenOff(); else await screenOn(); break;
      case "callsink": await setSink(b.dataset.sink); break;
      case "callexpand": expandCall(); break;
      case "callmin": minimizeCall(); break;
      case "calladdopen": { S.call.addOpen = !S.call.addOpen; S.call.moreOpen = false; if (S.call.addOpen) { const fr = await load("friends", FETCH.friends); S.call.addable = fr.friends.filter(f => !S.call.people.some(p => p.username === f.username) && !(S.call.ringing || []).some(p => p.username === f.username)); } renderMain(); break; }
      case "calladd": { const c = await API.addToCall(S.call.id, u); Object.assign(S.call, { people: c.people, ringing: c.ringing, kind: c.kind, title: c.title }); S.call.addable = (S.call.addable || []).filter(f => f.username !== u); flash("call", "Ringing @" + u + "."); renderMain(); renderBar(); break; }
      case "syncopen": S.call.syncOpen = !S.call.syncOpen; S.call.moreOpen = false; renderMain(); break;
      case "callnote": await callNote(); break;
      case "callnotepill": S.call.moreOpen = false; await callNote(true); break;
      case "callnbclose": if (S.call) { S.call.nbSide = false; renderCallSoft(); } break;
      case "callmore": S.call.moreOpen = !S.call.moreOpen; renderMain(); if (S.call.moreOpen) setTimeout(() => { const r = main && main.querySelector(".bf-cmore .bf-cm-row"); if (r) try { r.focus({ preventScroll: true }); } catch (e) {} }, 20); break;
      case "synccur": { const inp = main.querySelector('.bf-syncbar input[name="ref"]'); if (inp) inp.value = currentRef(); break; }
      case "sharesend": await sendShare(); break;
      case "shareopen": openShared(); break;
    }
  }
  // opens a Fellowship shared note in the Notebook (live editing there); without the Notebook it opens in Fellowship
  async function openInNotebook(id, o) {
    const NB = window.BibleyStudyNB;
    liveTAStop("note");
    if (NB && NB.openShared) { const ok = await NB.openShared(id, o || {}); if (ok !== false) { if (!(o && o.keepFellowship) && S.open) close(); return true; } }
    if (!S.open) await open();
    S.info = false; if (S.sec !== "notes") setSec("notes", true); showView({ type: "note", id });
    return false;
  }
  function goBack() {
    const v = S.view;
    if (v && (v.type === "chat" || v.type === "note") && S.info && !wide()) { S.info = false; renderMain(); return; }
    if (v && v.type === "community" && memOn() && !wide()) { S.mem = false; renderMain(); return; }
    if (v && v.type === "call") { minimizeCall(); return; }
    if (v && v.type === "share") S.share = null;
    if (v && (v.type === "newcom") ) { showView({ type: "addserver" }); return; }
    if (v && (v.type === "invite" || v.type === "srvsettings" || v.type === "newchan") && wide()) { showView({ type: "community", id: v.id }); return; }
    S.info = false;
    if (wide()) showView(defaultView()); else { S.view = null; S.note = null; S.mdetail = false; place(); markActive(); PL.key = ""; paintChrome(); }
  }
  // "Currently on": close Fellowship so the Bible is the main screen, open that chapter (in the reader's own version when it has
  // the book), scroll to the verse and pulse it (a passing highlight, nothing saved)
  function goRead(ver, b, c, v) {
    const RP = window.BibleyReadPos, core = C(); if (!core || !(b >= 0)) return;
    close();
    try { core.closeDrawer(); core.closeAi(); } catch (e) {}
    if (RP && RP.openAt) RP.openAt({ version: ver, bookIdx: b, chapter: c || 1, verse: v || 1 });
    else core.goTo(b, c || 1);
  }
  function goVerse(b, c) {
    const core = C(); if (!core || !core.goTo || !(b >= 0)) return;
    close();
    core.goTo(b, c || 1);
  }
  async function sendShare() {
    const sel = S.share && S.share.sel;
    if (!sel) { flash("share", "Choose a friend, channel or note.", "err"); renderShareFooter(); return; }
    const i = sel.indexOf("|"), type = sel.slice(0, i), tid = sel.slice(i + 1);
    const inp = main.querySelector('form[data-form="share"] input[name="text"]'), text = inp ? inp.value.trim() : "";
    try {
      const r = await API.shareVerse({ type, id: tid }, S.view.verse, text);
      const lab = main.querySelector('input[name="target"]:checked + .bf-check-t span') || main.querySelector('input[name="target"]:checked') && main.querySelector('input[name="target"]:checked').closest("label").querySelector(".bf-check-t span");
      S.share.done = Object.assign(r, { label: r.kind === "note" ? "Note" : r.kind === "channel" ? "Channel" : "Chat" });
      flash("share", "Shared " + S.view.verse.ref + " with " + (lab ? lab.textContent : "Fellowship") + ".");
      refresh("chats");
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
    if (d.kind === "chat") { setSec("home", true); showView({ type: "chat", id: d.id }); }
    else if (d.kind === "channel") { S.lastCh[d.id] = d.channel; openServer(d.id, d.channel); }
    else { setSec("notes", true); showView({ type: "note", id: d.id }); }
  }
  async function shareVerse(verse) {
    if (!verse || !verse.ref) return;
    open();
    if (!signedIn()) { setSec("settings"); if (wide()) showView({ type: "account" }); flash("auth", "Choose a username to share " + verse.ref + ".", "err"); paintSide(); return; }
    S.share = { sel: null, done: null }; flash("share", null);
    showView({ type: "share", verse });
  }
  // ?invite=CODE (or #invite=CODE) opens the join card; the code is taken out of the address so a reload doesn't repeat it
  function takeInvite() {
    let code = "";
    try {
      const u = new URL(location.href), q = u.searchParams.get("invite"), h = (u.hash.match(/invite=([a-z0-9]{6,16})/i) || [])[1];
      code = (q || h || "").toLowerCase();
      if (!/^[a-z0-9]{6,16}$/.test(code)) return;
      u.searchParams.delete("invite"); if (h) u.hash = "";
      history.replaceState(history.state, "", u.pathname + (u.search || "") + (u.hash || ""));
    } catch (e) { return; }
    const go = () => {
      open();
      if (!signedIn()) { S.pendingInvite = code; flash("auth", "Choose a username to join the server you were invited to.", "err"); paintSide(); return; }
      showView({ type: "joininvite", code });
    };
    if (document.readyState === "complete") setTimeout(go, 300); else window.addEventListener("load", () => setTimeout(go, 300), { once: true });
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
    warmOn(b);
  }
  // pressing (not yet releasing) the Fellowship button already starts the network request
  function warmOn(el) { if (!el || el.dataset.bfWarm) return; el.dataset.bfWarm = "1"; const w = () => { if (!S.open && API.hasAccount()) { dsLoad(); boot(); } }; el.addEventListener("pointerdown", w, { passive: true }); el.addEventListener("mouseenter", w, { passive: true }); }

  new MutationObserver(ms => { ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains("fx-selbar")) addSelbar(n); })); }).observe(document.body, { childList: true });
  const sb0 = document.querySelector(".fx-selbar"); if (sb0) addSelbar(sb0);
  // removed top header Fellowship pill button
  setTimeout(() => warmOn(document.querySelector('.fx-dock [data-a="fellow"]')), 900);
  document.addEventListener("click", e => {
    const d = e.target.closest && e.target.closest(".fx-dock button");
    if (d && S.open && d.dataset.a !== "fellow" && d.dataset.a !== "dkmore") close();
    if (d && d.dataset.a === "fellow") syncDock();
  }, true);
  // the reader's own first chapter render at startup must not shut a Fellowship the person just opened
  document.addEventListener("bibley:chapter", () => { if (S.open && !(S.view && S.view.type === "call") && Date.now() - (S.openedAt || 0) > 2500) close(); });
  document.addEventListener("click", e => { if (S.open && wide() && e.target.closest && e.target.closest("#openNavBtn")) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);
  document.addEventListener("keydown", e => {
    if (!S.call || S.call.phase !== "incoming" || !ring || ring.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); act({ dataset: { act: "calldecline" } }).catch(() => {}); }
  });
  if (mq) { const re = () => { if (!S.open) return; place(); paintChrome(); if (wide() && !S.view) showView(defaultView()); else renderMain(); }; if (mq.addEventListener) mq.addEventListener("change", re); else if (mq.addListener) mq.addListener(re); }
  setInterval(() => { syncDock(); warmOn(document.querySelector('.fx-dock [data-a="fellow"]')); }, 1500);
  // "Currently on" stays fresh while it is on screen: the friends list and an open member list re-read every 30 s
  setInterval(() => {
    if (!S.open || document.hidden || !signedIn()) return;
    if (S.sec === "friends") refresh("friends", 25000);
    const v = S.view; if (v && v.type === "community" && memOn()) fetchKey("mem:" + v.id, () => API.getCommunityMembers(v.id), 25000).catch(bgErr);
  }, 30000);
  document.addEventListener("visibilitychange", () => {
    clearTimeout(WS.hideT); WS.hideT = 0;
    if (document.hidden) { WS.hideT = setTimeout(() => { WS.hidden = true; wsSync(); }, 30000); return; }
    WS.hidden = false; pollSoon(400);
  });
  window.addEventListener("online", () => { PL.fails = 0; S.offline = false; pollSoon(400); if (S.open) boot(true); });
  if (window.BibleySync && window.BibleySync.on) window.BibleySync.on(() => {
    const id = API.accountId(); if (id === S.acct) return;
    if (!id) { try { localStorage.removeItem(K_CACHE); localStorage.removeItem(K_SEEN); } catch (e) {} } // signed out: nothing personal stays on the device
    if (S.claiming) { S.acct = id; return; }
    S.acct = id; S.imported = false; S.view = null; S.note = null; S.server = null; PL.s = ""; PL.stamp = null; PL.kstamp = null; prefetched = false;
    dsLoad(); S.session = null; sessionFromCache();
    if (S.call) setCall(null);
    if (S.open) open(); else if (wanted()) boot(true);
  });
  S.acct = API.accountId();
  // 10.11: startup does no Fellowship network work in the critical path; the saved state is read now and refreshed once the app is idle
  if (wanted()) {
    dsLoad(); sessionFromCache(); badgesFromData();
    const idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 4000 }) : f => setTimeout(f, 1500);
    idle(() => { boot().then(() => syncDock()); });
    setTimeout(syncDock, 1000);
  }
  takeInvite();

  window.BibleyFellowship = { open, close, toggle, isOpen: () => S.open, shareVerse, icon: SHARE_IC, joinInvite: code => { open(); showView({ type: "joininvite", code: API.inviteCode(code) }); }, inCall: () => !!(S.call && S.call.phase === "active"), hangUp: () => endCall(), _state: S, _rtc: RTC, _vid: VID, _mic: MIC, _poll: pollNow, _store: DS, _sheet: () => sheetOpen() };
})();
