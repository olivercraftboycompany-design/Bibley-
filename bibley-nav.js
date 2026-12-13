/* bibley-nav.js - Bibley 5.9 (app 1.9): refined top bar and Books drawer.
   7.5 (2026-11-27): book search offers "Find verses about ... with AI" (bibley-versefind.js) when the text isn't a book name or is 3+ words; Enter opens it when no book matches.
   9.5 (2026-12-04): book search also offers "Find prophecies about ..." (bibley-prophecy.js) when the text mentions prophecy, the Messiah or the end times.
   Top bar: Books (top-left) | chapter title | Study | version | Search (top-right) | More.
   Compare, fullscreen, bookmark and read aloud live in the More menu (the original buttons stay
   in the page, hidden, and the menu presses them, so their behaviour is unchanged).
   Books drawer: one book search, Old / New Testament tabs plus Lost Books (and, since 8.1.1, Fathers), bookmarks as a chip row,
   tidy book rows with chapter counts, and a chapter view with a back arrow.
   8.1.1 (2026-11-29): a 4th tab, Fathers (Church Fathers & Summa, bibley-fathers.js draws its list via BibleyFathers.drawer()),
   replaces the separate Fathers & Summa row; short labels Old / New / Lost / Fathers so all four fit at 360px. The tab follows
   "bibley_fathers_v1" {fathers, summa} (hidden when both are off) and the "bibley:fathers-prefs" event; like the other tabs it is
   remembered while the app is open (Fathers stays selected when the drawer is reopened).
   Verse search moved to its own Search screen (the original search box and results are moved
   there with their handlers). No storage keys are added or changed here.
   8.5 (2026-12-02): Reading progress (bibley-progress.js): a row at the top of the Old / New lists, read and part-read chapters
   marked in the chapter grid with a "Mark read" link, More > Reading progress and More > Mark what I've read. All follow its Settings switch.
   10.10.13 (2026-12-12): Books search shows one results card (Go to / books / search verse text / AI / prophecies); the tabs and the
   bookmark chips hide while the box has text; Enter takes the top row.
   8.9 (2026-12-02): More > Memory verses (bibley-memverse.js; "(N due)" when verses are due), shown while its Settings switch is on. */
(() => {
  "use strict";
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !C) return;
  const $ = id => document.getElementById(id);
  const drawer = $("drawer"), header = document.querySelector("header");
  if (!drawer || !header) return;
  const { BOOKS } = C;
  const esc = FX.ui.esc;
  const sv = d => '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const IC = {
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'), more: sv('<circle cx="12" cy="5.5" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="12" cy="18.5" r="1.1"/>'),
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'), close: sv('<path d="M6 6l12 12M18 6L6 18"/>'), chev: sv('<path d="M9.5 6l6 6-6 6"/>'),
    bookmark: sv('<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>'), compare: sv('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 4.5v15"/>'),
    full: sv('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'), audio: sv('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    sun: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>'),
    gear: sv('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2"/><circle cx="12" cy="12" r="6.3"/>'),
    library: sv('<path d="M4 20.5h16M5.5 20.5V10M9.8 20.5V10M14.2 20.5V10M18.5 20.5V10M3.5 10h17L12 4z"/>'),
    scroll: sv('<path d="M7 4h11a2 2 0 0 1 2 2v1h-4"/><path d="M16 7v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1h10"/><path d="M7 4a2 2 0 0 0-2 2v11"/>'),
    heart: sv('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>'),
    lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
    print: sv('<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="2"/><path d="M7 14.5h10v6H7z"/>')
  };
  const bname = b => b[1] === "Psalm" ? "Psalms" : b[1];
  const GROUP_NAMES = { law: "Law", history: "History", "history-nt": "History", poetry: "Poetry & Wisdom", wisdom: "Poetry & Wisdom", prophets: "Prophets", "major-prophets": "Major prophets", "minor-prophets": "Minor prophets", gospels: "Gospels", letters: "Letters", "pauline": "Paul's letters", "general": "General letters", prophecy: "Prophecy" };

  /* ================= top bar ================= */
  const hr = header.querySelector(".header-right");
  const vs = $("versionSelect");
  const mk = (id, label, ic) => { const b = document.createElement("button"); b.type = "button"; b.id = id; b.className = "bn-hb"; b.setAttribute("aria-label", label); b.title = label; b.innerHTML = ic; return b; };
  const searchBtn = mk("bnSearchBtn", "Search verses", IC.search), moreBtn = mk("bnMoreBtn", "More", IC.more);
  if (hr) { hr.appendChild(searchBtn); hr.appendChild(moreBtn); }
  document.documentElement.classList.add("bn-on");
  const openNav = $("openNavBtn"); if (openNav) { openNav.setAttribute("aria-label", "Books"); openNav.title = "Books"; }

  // More menu
  // 10.9.1: The Potter's Wheel (Settings page with every customization), in the App group
  const POTTER_IC = '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="19" rx="8.5" ry="2"/><path d="M9 16.8c-1.6-1.4-2.5-3.3-2.5-5.3 0-1.7.9-3 2.2-3.8.5-.3.8-.8.8-1.4V4.5h5v1.8c0 .6.3 1.1.8 1.4 1.3.8 2.2 2.1 2.2 3.8 0 2-.9 3.9-2.5 5.3"/><path d="M9.5 4.5h5"/></svg>';
  let menu = null;
  function menuItems() {
    const bm = $("bookmarkBtn"), cmp = $("compareBtn"), fs = $("fullscreenBtn");
    const marked = bm && bm.classList.contains("active"), comparing = cmp && cmp.classList.contains("active"), full = fs && fs.classList.contains("active");
    return [["scroll", IC.scroll, "Scroll verses"], ["liked", IC.heart, "Liked verses"], ["bm", IC.bookmark, marked ? "Remove chapter bookmark" : "Bookmark this chapter", marked], ["tts", IC.audio, window.BibleyDrama && window.BibleyDrama.prefs().on ? "Listen (dramatized)" : "Read this chapter aloud"], ["cmp", IC.compare, comparing ? "Stop comparing" : "Compare translations", comparing]].concat(window.BibleyReading ? [["print", IC.print, comparing ? "Print both translations" : "Print chapter"]] : []).concat([
      ["fs", IC.full, full ? "Exit fullscreen" : "Fullscreen", full]]).concat(window.BibleyFocusUI ? [["focus", window.BibleyFocusUI.icon, "Focus mode", window.BibleyFocusUI.get().on]] : []).concat([["today", IC.sun, "Today"]]).concat(window.BibleyRecap ? [["recap", window.BibleyRecap.icon, "Recap"]] : []).concat(window.BibleyMemVerse && window.BibleyMemVerse.enabled() ? [["memv", window.BibleyMemVerse.icon, window.BibleyMemVerse.menuLabel()]] : []).concat(window.BibleyProgress && window.BibleyProgress.visible() ? [["pg", window.BibleyProgress.icon, "Reading progress"], ["pgmark", window.BibleyProgress.markIcon, window.BibleyProgress.MARK_T]] : []).concat(window.BibleyStudyTools && window.BibleyStudyTools.prefs().comm ? [["comm", window.BibleyStudyTools.icons.comm, "Commentary"]] : []).concat(window.BibleyFathers && window.BibleyFathers.visible() ? [["cfa", window.BibleyFathers.icon, window.BibleyFathers.label()]] : []).concat(window.BibleyTen ? window.BibleyTen.menu() : []).concat(window.BibleySettings ? [["potter", POTTER_IC, "The Potter\u2019s Wheel"]] : []).concat([["set", IC.gear, "Settings"]]);   // 10.0: Journal, Calendar, Fasting, dictionary, Hebrew & Greek, family tree, wallpaper (bibley-ten.js registry)
  }
  // 10.9: the More menu in labelled groups instead of one long list. Every row keeps its own button and handler; rows this file
  // does not know (added by other files later) go under "More". The order of groups and rows is this one constant.
  const MENU_GROUPS = [
    ["Read", ["scroll", "liked", "bm", "cmp", "print", "fs", "focus", "split"]],
    ["Listen", ["tts"]],
    ["Study", ["comm", "cfa", "bpf", "dict", "lexicon", "family", "hllegend", "bxplaces", "bxmaps", "bxtime"]],
    ["Grow", ["today", "recap", "memv", "pg", "pgmark", "journal", "calendar", "fasting", "bxfriends"]],
    ["More", []],
    ["App", ["potter", "wallpaper", "set"]]
  ];
  function groupMenu() {
    if (!menu) return;
    const btns = [...menu.querySelectorAll("button[data-k]")], used = new Set();
    const frag = document.createDocumentFragment();
    MENU_GROUPS.forEach(([name, keys], gi) => {
      let list = keys.map(k => btns.find(b => b.dataset.k === k)).filter(Boolean);
      if (name === "More") list = btns.filter(b => !MENU_GROUPS.some(g => g[1].includes(b.dataset.k)));
      list = list.filter(b => !used.has(b)); list.forEach(b => used.add(b));
      if (!list.length) return;
      const g = document.createElement("div"); g.className = "bn-mg"; g.setAttribute("role", "group");
      const h = document.createElement("div"); h.className = "bn-mh"; h.id = "bnMh" + gi; h.textContent = name; g.setAttribute("aria-labelledby", h.id);
      g.appendChild(h); list.forEach(b => g.appendChild(b)); frag.appendChild(g);
    });
    menu.innerHTML = ""; menu.appendChild(frag);
    menu.style.visibility = ""; fitMenu();
  }
  function closeMenu() { if (menu) { menu.remove(); menu = null; document.removeEventListener("pointerdown", outside, true); window.removeEventListener("resize", fitMenu); } }
  // 8.6 (Oliver: "Make it to where you can scroll on the side panel"): the menu stops above the bottom bar and scrolls inside itself.
  function bottomLimit() {
    let lim = window.innerHeight;
    document.querySelectorAll(".fx-dock, .pager, .bs-dock, .bottom-bar, .tab-bar").forEach(el => {
      const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") return;
      const r = el.getBoundingClientRect(); if (r.height > 0 && r.top > window.innerHeight * 0.55 && r.top < lim) lim = r.top;
    });
    return lim;
  }
  function fitMenu() {
    if (!menu) return;
    const top = menu.getBoundingClientRect().top;
    menu.style.maxHeight = Math.max(160, Math.floor(bottomLimit() - top - 8)) + "px";
  }
  function outside(e) { if (menu && !menu.contains(e.target) && e.target !== moreBtn && !moreBtn.contains(e.target)) closeMenu(); }
  function openMenu() {
    if (menu) { closeMenu(); return; }
    menu = document.createElement("div"); menu.className = "bn-menu"; menu.setAttribute("role", "menu");
    menu.innerHTML = menuItems().map(([k, ic, t, on]) => '<button type="button" role="menuitem" data-k="' + k + '" class="' + (on ? "on" : "") + '">' + ic + "<span>" + esc(t) + "</span></button>").join("");
    menu.style.visibility = "hidden";   // 10.9: shown once grouped (other files add their rows when the menu appears)
    document.body.appendChild(menu);
    fitMenu(); window.addEventListener("resize", fitMenu);
    setTimeout(groupMenu, 0);
    menu.querySelectorAll("button").forEach(b => b.onclick = () => {
      const k = b.dataset.k; closeMenu();
      if (window.BibleyTen && window.BibleyTen.menuGo(k)) return;   // 10.0
      if (k === "bm") { const x = $("bookmarkBtn"); if (x) x.click(); }
      if (k === "cmp") { const x = $("compareBtn"); if (x) x.click(); }
      if (k === "fs") { const x = $("fullscreenBtn"); if (x) x.click(); }
      if (k === "focus" && window.BibleyFocusUI) window.BibleyFocusUI.set(!window.BibleyFocusUI.get().on);
      if (k === "print" && window.BibleyReading) window.BibleyReading.print();
      if (k === "tts") { const x = document.querySelector('.tts-btn[data-pane="a"]'); if (x) x.click(); }
      if (k === "today") FX.open.today();
      if (k === "recap" && window.BibleyRecap) window.BibleyRecap.open();
      if (k === "memv" && window.BibleyMemVerse) window.BibleyMemVerse.open();   // 8.9 Memory verses
      if (k === "pg" && window.BibleyProgress) window.BibleyProgress.open();
      if (k === "pgmark" && window.BibleyProgress) window.BibleyProgress.openMark();
      if (k === "cfa" && window.BibleyFathers) window.BibleyFathers.open();
      if (k === "comm" && window.BibleyStudyTools) window.BibleyStudyTools.openChapterCommentary();
      if (k === "set") FX.open.settings();
      if (k === "potter" && window.BibleySettings) window.BibleySettings.open("potter");   // 10.9.1 every customization in one place
      if (k === "scroll" && window.BibleyScroll) window.BibleyScroll.open();
      if (k === "liked" && window.BibleyScroll) window.BibleyScroll.likedSheet();
    });
    setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
  }
  moreBtn.onclick = openMenu;

  /* ================= Search screen (verse text) ================= */
  const ss = $("scriptureSearch"), ssRow = $("ssScopeRow"), ssRes = $("scriptureSearchResults");
  let sp = null;
  function buildSearch() {
    sp = document.createElement("section"); sp.className = "bn-search"; sp.setAttribute("role", "dialog"); sp.setAttribute("aria-label", "Search verses");
    sp.innerHTML = '<div class="bn-sh"><button type="button" class="bn-hb bn-sback" aria-label="Back">' + IC.back + '</button><div class="bn-sbox">' + IC.search + '</div></div><div class="bn-sbody"><div class="bn-shint">Type a word or phrase, like <i>shepherd</i> or <i>love your neighbour</i>. Tap a result to open it.</div></div>';
    document.body.appendChild(sp);
    const box = sp.querySelector(".bn-sbox"), body = sp.querySelector(".bn-sbody");
    if (ss) { ss.placeholder = "Search verse text"; box.appendChild(ss); }
    if (ssRow) body.appendChild(ssRow);
    if (ssRes) body.appendChild(ssRes);
    // tidy: the drawer's emptied verse-search wrapper
    drawer.querySelectorAll(".search-wrap").forEach(w => { if (!w.children.length) w.classList.add("bn-gone"); });
    sp.querySelector(".bn-sback").onclick = () => history.back();
    if (ssRes) ssRes.addEventListener("click", e => { if (e.target.closest(".ss-item, [data-key], button:not(#ssWholeBibleBtn)")) setTimeout(() => { if (sp.classList.contains("open")) history.back(); }, 60); });
    window.addEventListener("popstate", () => { if (sp.classList.contains("open") && !(history.state && history.state.bnSearch)) sp.classList.remove("open"); });
  }
  function openSearch() {
    if (!sp) buildSearch();
    try { C.closeDrawer(); } catch {}
    sp.classList.add("open"); try { history.pushState({ bnSearch: 1 }, ""); } catch {}
    setTimeout(() => { try { ss && ss.focus(); } catch {} }, 120);
  }
  searchBtn.onclick = openSearch;
  // move the verse search out of the drawer now (one search field left in the drawer)
  buildSearch();

  /* ================= Books drawer ================= */
  const head = drawer.querySelector(".drawer-head");
  if (head) { const t = head.querySelector(".title"); if (t) t.innerHTML = 'Books<small class="bn-cur"></small>'; }
  const closeBtn = $("closeNavBtn"); if (closeBtn) { closeBtn.innerHTML = IC.close; closeBtn.setAttribute("aria-label", "Close"); }
  const bs = $("bookSearch"); if (bs) bs.placeholder = "Search books";
  const bml = $("bookmarkList");
  const nav = document.createElement("div"); nav.className = "bn-books";
  nav.innerHTML = '<div class="bn-tabs" role="tablist"><button type="button" data-t="ot" role="tab" aria-label="Old Testament">Old</button><button type="button" data-t="nt" role="tab" aria-label="New Testament">New</button><button type="button" data-t="lost" role="tab" class="bn-lost" aria-label="Lost Books">' + IC.scroll + 'Lost</button><button type="button" data-t="cf" role="tab" class="bn-lost bn-cf" aria-label="Church Fathers & Summa" hidden>' + IC.library + 'Fathers</button></div><div class="bn-list"></div>';
  const chap = document.createElement("div"); chap.className = "bn-chap"; chap.hidden = true;
  const bookListEl = $("bookList");
  if (bookListEl) { bookListEl.parentNode.insertBefore(nav, bookListEl); bookListEl.classList.add("bn-gone"); }
  else drawer.appendChild(nav);
  drawer.appendChild(chap);
  if (bml && nav.parentNode) nav.parentNode.insertBefore(bml, nav);
  let tab = "ot";
  const marks = () => { try { return C.getBookmarks() || []; } catch { return []; } };
  // 8.1.1: the Fathers tab shows only while bibley-fathers.js is loaded and at least one of its switches is on
  const cfOn = () => { const F = window.BibleyFathers; return !!(F && F.drawer && F.visible()); };
  function syncCf() {
    const b = nav.querySelector('.bn-tabs [data-t="cf"]'), on = cfOn(), F = window.BibleyFathers;
    if (b) { b.hidden = !on; if (F) b.setAttribute("aria-label", F.label()); }
    if (!on && tab === "cf") tab = C.panes.a.bookIdx < 39 ? "ot" : "nt";
  }
  function drawList() {
    syncCf();
    const list = nav.querySelector(".bn-list"); const q = (bs && bs.value || "").trim().toLowerCase();
    nav.querySelectorAll(".bn-tabs button").forEach(b => { const on = !q && b.dataset.t === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    nav.classList.toggle("searching", !!q); drawer.classList.toggle("bn-q", !!q);
    if (!q && tab === "cf") { window.BibleyFathers.drawer(list); return; }
    const cur = C.panes.a.bookIdx, bmSet = new Set(marks().map(m => m.bookIdx));
    const PGr = !q && window.BibleyProgress ? window.BibleyProgress.drawerRow() : "";   // 8.5 Reading progress row
    let html = "", last = "";
    // 10.10.13: while the search box has text the tabs and bookmarks hide (CSS: .bn-books.searching, #drawer.bn-q) and everything
    // the text could mean is one results card: Go to (a reference) first, then matching books, then search verse text / AI / prophecies.
    // The first row is what Enter does. The refbox's own "Go to" row above the tabs is hidden in the drawer (bibley-nav.css).
    if (q) { drawResults(list, q); return; }
    BOOKS.forEach((b, i) => {
      if ((tab === "ot") !== (i < 39)) return;
      if (b[3] !== last) { last = b[3]; html += '<div class="bn-sec">' + esc(GROUP_NAMES[b[3]] || b[3]) + "</div>"; }
      html += bookRow(b, i, cur, bmSet);
    });
    list.innerHTML = PGr + html;
    const pgb = list.querySelector('[data-a="bpg"]'); if (pgb) pgb.onclick = () => { try { C.closeDrawer(); } catch {} setTimeout(() => window.BibleyProgress.open(), 120); };
    list.querySelectorAll("[data-b]").forEach(b => b.onclick = () => showChapters(+b.dataset.b));
  }
  const bookRow = (b, i, cur, bmSet, cls) => '<button type="button" class="bn-book' + (cls || "") + (i === cur ? " on" : "") + '" data-b="' + i + '"><span>' + esc(bname(b)) + (bmSet.has(i) ? '<i class="bn-dot" title="Bookmarked"></i>' : "") + "</span><small>" + b[2] + "</small></button>";
  const rrow = (a, icon, text, sub) => '<button type="button" class="bn-rr" data-a="' + a + '">' + icon + '<span class="bn-rt">' + text + (sub ? "<small>" + sub + "</small>" : "") + "</span>" + IC.chev + "</button>";
  const IC_GO = sv('<path d="M5 12h13M13 6l6 6-6 6"/>');
  function drawResults(list, q) {
    const cur = C.panes.a.bookIdx, bmSet = new Set(marks().map(m => m.bookIdx));
    const qt = (bs.value || "").replace(/\s+/g, " ").trim(), words = qt.split(" ").length;
    const RB = window.BibleyRefBox; let ref = null; try { ref = RB && RB.parse(qt); } catch {}
    // matching books: name contains the text; for a reference ("John 3") the book it names
    let hits = []; BOOKS.forEach((b, i) => { if (b[1].toLowerCase().includes(q) || b[0].toLowerCase().includes(q)) hits.push(i); });
    if (!hits.length && ref) hits = [ref.b];
    const VF = window.BibleyVerseFind, PF = window.BibleyProphecy;
    // AI only when the text reads like a topic, not a reference or a book name (7.5 rule: no book match, or 3+ words)
    const aiOn = VF && qt.length >= 3 && !ref && (!hits.length || words >= 3);
    const pfOn = PF && qt.length >= 3 && !ref && (PF.wants(qt) || /\b(messiah|fulfil)/i.test(qt));
    const vsOn = qt.length >= 2;
    const groups = [];
    if (ref) groups.push(rrow("go", IC_GO, "Go to <b>" + esc(RB.label(ref)) + "</b>"));
    if (hits.length) groups.push((ref ? "" : '<div class="bn-rh">Books</div>') + hits.map(i => bookRow(BOOKS[i], i, cur, bmSet, " bn-rbook")).join(""));
    let more = "";
    if (vsOn) more += rrow("vs", IC.search, "Search verse text for \u201c" + esc(qt) + "\u201d");
    if (aiOn) more += rrow("aifind", VF.icon || "", "Find verses about \u201c" + esc(qt) + "\u201d with AI");
    if (pfOn) more += rrow("pfind", PF.icon || "", "Find prophecies about \u201c" + esc(qt) + "\u201d");
    if (more) groups.push(more);
    if (!groups.length) { list.innerHTML = '<div class="bn-empty">Nothing matches \u201c' + esc(qt) + "\u201d. Try a book name or a verse like <i>jn 3:16</i>.</div>"; return; }
    list.innerHTML = '<div class="bn-res" role="list">' + groups.map(g => '<div class="bn-rg">' + g + "</div>").join("") + "</div>";
    const top = list.querySelector(".bn-res button"); if (top) top.classList.add("bn-top");
    const gob = list.querySelector('[data-a="go"]'); if (gob) gob.onclick = () => { const r = ref; bs.value = ""; bs.dispatchEvent(new Event("input", { bubbles: true })); try { C.closeDrawer(); } catch {} RB.go(r); };
    const afb = list.querySelector('[data-a="aifind"]'); if (afb) afb.onclick = () => VF.open(qt, { from: "books" });
    const pfb = list.querySelector('[data-a="pfind"]'); if (pfb) pfb.onclick = () => PF.open(qt);
    list.querySelectorAll("[data-b]").forEach(b => b.onclick = () => showChapters(+b.dataset.b));
    const vsb = list.querySelector('[data-a="vs"]'); if (vsb) vsb.onclick = () => { const t = bs.value; openSearch(); if (ss) { ss.value = t; ss.dispatchEvent(new Event("input", { bubbles: true })); } };
    list.scrollTop = 0;
  }
  function showChapters(b) {
    const book = BOOKS[b]; const cur = C.panes.a; const bm = new Set(marks().filter(m => m.bookIdx === b).map(m => m.chapter));
    const P = window.BibleyProgress, pm = P ? P.bookMarks(b) : null;   // 8.5: read / part-read chapters
    let g = ""; for (let c = 1; c <= book[2]; c++) g += '<button type="button" class="bn-ch' + (cur.bookIdx === b && cur.chapter === c ? " on" : "") + (bm.has(c) ? " bm" : "") + (pm && pm[c - 1] === 2 ? " bpg-rd" : pm && pm[c - 1] === 1 ? " bpg-pt" : "") + '" data-c="' + c + '">' + c + "</button>";
    const nRead = pm ? pm.filter(x => x === 2).length : 0;
    if (pm) g += '</div><div class="bn-ch-prog"><span>' + (nRead ? nRead + " of " + book[2] + " read" : "None marked read yet") + '</span><button type="button" class="fx-btn small" data-a="bpg">Mark read</button>';
    chap.innerHTML = '<div class="bn-ch-h"><button type="button" class="bn-hb bn-cback" aria-label="Back to books">' + IC.back + '</button><div><b>' + esc(bname(book)) + "</b><small>" + book[2] + (book[2] === 1 ? " chapter" : " chapters") + (book[4] ? " \u00b7 " + esc(book[4]) : "") + '</small></div></div><div class="bn-grid">' + g + "</div>";
    chap.hidden = false; drawer.classList.add("bn-in-chap");
    chap.querySelector(".bn-cback").onclick = backToBooks;
    const pgb = chap.querySelector('[data-a="bpg"]'); if (pgb) pgb.onclick = () => { try { C.closeDrawer(); } catch {} setTimeout(() => window.BibleyProgress.open({ book: b }), 120); };
    chap.querySelectorAll("[data-c]").forEach(x => x.onclick = () => { const c = +x.dataset.c; C.goTo(b, c); setTimeout(backToBooks, 300); });
    if (book[2] === 1) { /* one chapter: still let them confirm, it's one tap */ }
  }
  function backToBooks() { chap.hidden = true; drawer.classList.remove("bn-in-chap"); }
  nav.querySelectorAll(".bn-tabs button").forEach(b => b.onclick = () => {
    if (b.dataset.t === "lost") { const lb = $("lbDrawerBtn"); if (lb) lb.click(); else FX.ui.toast("Lost Books is still loading"); return; }
    tab = b.dataset.t; if (bs && bs.value) { bs.value = ""; bs.dispatchEvent(new Event("input", { bubbles: true })); } drawList();
  });
  if (bs) bs.addEventListener("input", drawList);
  window.addEventListener("bibley:fathers-prefs", () => drawList());
  if (bs) bs.addEventListener("keydown", e => { if (e.key !== "Enter" || e.isComposing) return; const t = nav.querySelector(".bn-list .bn-top"); if (t) { e.preventDefault(); t.click(); } });   // 10.10.13: Enter = the top row of the results card
  function onOpen() {
    try { FX.clearSelection(); } catch {}
    document.querySelectorAll(".verses-text span.selected").forEach(s => s.classList.remove("selected"));
    backToBooks(); closeMenu();
    if (!(tab === "cf" && cfOn())) tab = C.panes.a.bookIdx < 39 ? "ot" : "nt";
    drawList();
    const cur = drawer.querySelector(".bn-cur"); if (cur) cur.textContent = "Reading " + BOOKS[C.panes.a.bookIdx][1] + " " + C.panes.a.chapter;
    setTimeout(() => { const on = tab !== "cf" && nav.querySelector(".bn-book.on"); if (on) on.scrollIntoView({ block: "center" }); else if (tab === "cf") nav.querySelector(".bn-list").scrollTop = 0; }, 40);
  }
  let wasOpen = false;
  new MutationObserver(() => { const o = drawer.classList.contains("open"); document.documentElement.classList.toggle("bn-drawer-open", o); if (o && !wasOpen) onOpen(); wasOpen = o; }).observe(drawer, { attributes: true, attributeFilter: ["class"] });
  // swipe the drawer left to close
  let sx = null;
  drawer.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, { passive: true });
  drawer.addEventListener("touchend", e => { if (sx != null && sx - e.changedTouches[0].clientX > 70) { try { C.closeDrawer(); } catch {} } sx = null; }, { passive: true });
  drawList();

  window.BibleyNav = { openSearch, openMenu, closeMenu, showChapters, backToBooks, drawList };
  // 10.9: one reference box ("rom 8 28", "ps23") in the Search screen and the Books search (bibley-refbox.js needs the boxes above)
  if (!document.querySelector("script[data-bibley-refbox]")) { const s = document.createElement("script"); s.src = "bibley-refbox.js"; s.dataset.bibleyRefbox = "1"; document.body.appendChild(s); }
})();
