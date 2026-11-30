/* Bibley 7.9: Church Fathers & Summa Theologica - a reading library, each half switchable in Settings.
   Church Fathers: 18 fathers (Justin Martyr to John of Damascus), 67 complete works, organized by father with a portrait.
   8.2: all of Augustine's works in the Nicene and Post-Nicene Fathers (NPNF I, vols 1-8 via New Advent; 49 works), listed on his
   page in fold-out category groups (cf-index.json: father.cats, work.c). Big works are split into numbered files of about 1.1 MB
   (cf-aug-psalms-1..4.json etc.); each still loads only when opened.
   Summa Theologica: St. Thomas Aquinas, all of it (I, I-II, II-II, III, Supplement + appendices), Part > Question > Article.
   Every text is a public-domain English translation, credited on its page: ANF/NPNF (1885-1900) via New Advent (Gregory of Nyssa
   via CCEL) and the 1920 English Dominican translation of the Summa via New Advent. Portraits: public-domain artworks from
   Wikimedia Commons, credited under "Sources & image credits".
   Open from the Books drawer (8.1.1: the Fathers tab beside Old/New/Lost; was a row under the tabs) or More > Church Fathers & Summa. No lock (unlike Lost Books).
   Data, loaded only when needed: cf-index.json (fathers, works, chapter titles) + one cf-<work>.json per work (City of God in 2; 8.2 Augustine's Psalms in 4, Letters/Tractates/Sermons in 2);
   st-index.json (parts, questions, article titles) + st-<part>-N.json (about 1 MB each). Portraits: fp-<id>.jpg.
   Settings > Reading > Libraries: localStorage "bibley_fathers_v1" {fathers, summa} (both default on, synced like every bibley_
   setting); every change fires window event "bibley:fathers-prefs". Also stored: "bibley_fathers_last" (last thing read),
   "bibley_fathers_size" (text size).
   8.3: St. Thomas Aquinas's Catena Aurea on the four Gospels (1841-45 Oxford/Newman translation) sits beside the Summa as four
   works under Aquinas (ca-index.json + cf-catena-<g>-N.json, same section/paragraph format as the fathers' works; excerpt
   paragraphs are [father, citation, text]). It follows the Summa switch. API: window.BibleyFathers.open(), .openFather(id), .openSummaHome(), .openWork(id, sec), .openSumma(part, q, a), .drawer(listEl). */
(function () {
  "use strict";
  if (window.BibleyFathers) return;
  var K = "bibley_fathers_v1", K_LAST = "bibley_fathers_last", K_SIZE = "bibley_fathers_size", DEF = { fathers: true, summa: true };
  var ICON = '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20.5h16M5.5 20.5V10M9.8 20.5V10M14.2 20.5V10M18.5 20.5V10M3.5 10h17L12 4z"/></svg>';
  var BACK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var XIC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fold = function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
  function base() { return location.hostname === "appassets.androidplatform.net" ? "https://olivercraftboycompany-design.github.io/Bibley-/" : ""; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function prefs() { var p = {}; try { p = JSON.parse(ls(K) || "{}") || {}; } catch (e) {} return { fathers: typeof p.fathers === "boolean" ? p.fathers : DEF.fathers, summa: typeof p.summa === "boolean" ? p.summa : DEF.summa }; }
  function setPrefs(patch) { var p = Object.assign(prefs(), patch || {}); ls(K, JSON.stringify(p)); fire(); return p; }
  function fire() { try { window.dispatchEvent(new CustomEvent("bibley:fathers-prefs", { detail: prefs() })); } catch (e) {} }
  function visible() { var p = prefs(); return p.fathers || p.summa; }
  function label() { var p = prefs(); return p.fathers && p.summa ? "Church Fathers & Summa" : p.fathers ? "Church Fathers" : "Summa Theologica"; }
  function toast(t) { try { if (window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast) window.BibleyFX.ui.toast(t); else if (window.bibleyToast) window.bibleyToast(t); } catch (e) {} }

  /* ---------- data (lazy) ---------- */
  var files = {};
  function getJSON(f) {
    if (!files[f]) { files[f] = fetch(base() + f).then(function (r) { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); }); files[f].catch(function () { delete files[f]; }); }
    return files[f];
  }
  var CF = null, ST = null, CA = null;
  var AQ = { id: "aquinas", n: "Thomas Aquinas", d: "1225\u20131274", img: "fp-aquinas.jpg" };
  function loadIdx() {
    var p = prefs(), a = [];
    a.push(p.fathers ? getJSON("cf-index.json").then(function (d) { CF = d; }) : Promise.resolve());
    a.push(p.summa ? getJSON("st-index.json").then(function (d) { ST = d; }) : Promise.resolve());
    a.push(p.summa ? getJSON("ca-index.json").then(function (d) { CA = d; }) : Promise.resolve());
    return Promise.all(a);
  }
  // 8.3: Catena Aurea works belong to Aquinas and follow the Summa switch
  function isCat(id) { return /^catena-/.test(String(id || "")); }
  function workOk(id) { var p = prefs(); return isCat(id) ? p.summa : p.fathers; }
  function fnav(f) { return f.id === "aquinas" ? { v: "home", to: "cfaSumma" } : { v: "father", f: f.id }; }
  function father(id) { return CF && CF.fathers.filter(function (f) { return f.id === id; })[0]; }
  function work(id) { var r = null; if (CF) CF.fathers.forEach(function (f) { f.w.forEach(function (w) { if (w.id === id) r = { w: w, f: f }; }); }); if (!r && CA) CA.w.forEach(function (w) { if (w.id === id) r = { w: w, f: AQ }; }); return r; }
  function part(id) { return ST && ST.parts.filter(function (p) { return p.id === id; })[0]; }
  function qIdx(p, q) { for (var i = 0; i < p.q.length; i++) if (String(p.q[i][0]) === String(q)) return i; return -1; }
  function workFile(w, s) { var f = w.f[0]; w.f.forEach(function (x) { if (s >= x[1]) f = x; }); return f; }
  function img(f) { return base() + f; }
  function size() { var n = +(ls(K_SIZE) || 0) || 0; return Math.max(-2, Math.min(4, n)); }

  /* ---------- shell + history ---------- */
  var root = null, stack = [], q = "";
  function build() {
    if (root) return;
    root = document.createElement("section"); root.className = "cfa-root"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Church Fathers and Summa");
    root.innerHTML = '<div class="cfa-top"><button type="button" class="cfa-hb cfa-back" aria-label="Back">' + BACK + '</button><div class="cfa-title"></div><button type="button" class="cfa-hb cfa-x" aria-label="Close">' + XIC + '</button></div><div class="cfa-body"></div>';
    document.body.appendChild(root);
    root.querySelector(".cfa-back").onclick = function () { history.back(); };
    root.querySelector(".cfa-x").onclick = close;
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) history.back(); });
    window.addEventListener("popstate", function (e) {
      if (!isOpen()) return;
      var n = e.state && e.state.bibleyCF;
      if (!n) { hide(); return; }
      if (n < stack.length) { stack = stack.slice(0, n); render(); }
    });
  }
  function isOpen() { return !!(root && root.classList.contains("open")); }
  function go(v) { stack.push(v); try { history.pushState({ bibleyCF: stack.length }, ""); } catch (e) {} render(); }
  function replace(v) { stack[stack.length - 1] = v; render(); }
  function show() {
    if (!visible()) { toast("Church Fathers and Summa are turned off in Settings"); return false; }
    build();
    if (!isOpen()) { stack = []; root.classList.add("open"); document.documentElement.classList.add("cfa-noscroll"); go({ v: "home" }); }
    return true;
  }
  function open() { show(); }
  // 8.1.1: open straight at one father's page, or at the Summa shelf on the library home (used by the Books drawer's Fathers tab)
  function openFather(id) { if (!prefs().fathers || !show()) return; loadIdx().then(function () { if (father(id)) go({ v: "father", f: id }); }); }
  function openSummaHome(to) { if (!prefs().summa) return; build(); if (!isOpen()) { stack = []; root.classList.add("open"); document.documentElement.classList.add("cfa-noscroll"); } go({ v: "home", to: to || "cfaSumma" }); }
  // v8.0: an optional paragraph index (pp) scrolls to that paragraph and marks it (used by "Fathers on this verse")
  function openWork(id, s, pp) { if (!workOk(id) || !show()) return; loadIdx().then(function () { var x = work(id); if (x) go(s != null ? { v: "read", w: id, s: +s, pp: pp == null ? null : +pp } : { v: "work", w: id }); }); }
  function openSumma(p, qq, a, pp) { if (!prefs().summa || !show()) return; loadIdx().then(function () { var P = part(p); if (!P) return; if (qq == null) go({ v: "part", p: p }); else if (a == null) go({ v: "q", p: p, q: String(qq) }); else go({ v: "art", p: p, q: String(qq), a: +a - 1, pp: pp == null ? null : +pp }); }); }
  function markPara(b, top) {
    if (top.pp == null) return; var el = b.querySelectorAll(".cfa-text > *")[top.pp]; top.pp = null; if (!el) return;
    el.classList.add("cfa-here"); requestAnimationFrame(function () { b.scrollTop = Math.max(0, b.scrollTop + el.getBoundingClientRect().top - b.getBoundingClientRect().top - 70); });
    setTimeout(function () { el.classList.remove("cfa-here"); }, 3200);
  }
  function hide() { if (!root) return; root.classList.remove("open"); document.documentElement.classList.remove("cfa-noscroll"); stack = []; root.querySelector(".cfa-body").innerHTML = ""; }
  function close() { if (!isOpen()) return; var n = stack.length; hide(); if (n) try { history.go(-n); } catch (e) {} }
  function title(t) { root.querySelector(".cfa-title").textContent = t; }
  function body() { var b = root.querySelector(".cfa-body"); return b; }
  function allowed(v) { var p = prefs(); if (/^(work|read)$/.test(v.v)) return workOk(v.w); if (v.v === "father") return p.fathers; if (/^(part|q|art)$/.test(v.v)) return p.summa; return visible(); }
  function render() {
    var top = stack[stack.length - 1]; if (!top) return;
    root.querySelector(".cfa-back").style.visibility = stack.length > 1 ? "visible" : "hidden";
    var b = body(); b.scrollTop = 0;
    if (!allowed(top)) { close(); return; }
    if (!((prefs().fathers ? CF : 1) && (prefs().summa ? ST && CA : 1))) b.innerHTML = '<div class="cfa-load">Opening the library\u2026</div>';
    loadIdx().then(function () {
      if (top !== stack[stack.length - 1]) return;
      ({ home: vHome, father: vFather, work: vWork, read: vRead, part: vPart, q: vQuestion, art: vArticle, credits: vCredits })[top.v](b, top);
    }).catch(function () { failed(b); });
  }
  function failed(b) { b.innerHTML = '<div class="cfa-card cfa-c"><p>Could not open the library. Check your connection and try again.</p><button type="button" class="cfa-btn" data-retry>Try again</button></div>'; b.querySelector("[data-retry]").onclick = render; }
  function wireNav(b) {
    b.querySelectorAll("[data-nav]").forEach(function (x) { x.onclick = function () { var v; try { v = JSON.parse(x.dataset.nav); } catch (e) { return; } go(v); }; });
  }
  var nav = function (o) { return " data-nav='" + esc(JSON.stringify(o)) + "'"; };
  function portrait(src, alt, cls) { return '<img class="cfa-pt ' + (cls || "") + '" src="' + esc(img(src)) + '" alt="' + esc(alt) + '" loading="lazy" width="256" height="256">'; }

  /* ---------- home ---------- */
  function lastRead() { try { return JSON.parse(ls(K_LAST) || "null"); } catch (e) { return null; } }
  function contHtml() {
    var l = lastRead(), p = prefs(); if (!l) return "";
    if (l.k === "w" && workOk(l.w)) { var x = work(l.w); if (!x || !x.w.s[l.s]) return ""; return '<button type="button" class="cfa-cont"' + nav({ v: "read", w: l.w, s: l.s }) + '>' + portrait(x.f.img, x.f.n, "sm") + '<span><small>Continue reading</small><b>' + esc(x.w.t) + "</b><em>" + esc(x.w.s[l.s][0]) + "</em></span></button>"; }
    if (l.k === "st" && p.summa) { var P = part(l.p), i = P ? qIdx(P, l.q) : -1; if (i < 0) return ""; var Q = P.q[i]; return '<button type="button" class="cfa-cont"' + nav({ v: "art", p: l.p, q: l.q, a: l.a }) + '>' + portrait("fp-aquinas.jpg", "Thomas Aquinas", "sm") + '<span><small>Continue reading</small><b>Summa ' + esc(P.id) + ", Q. " + esc(Q[0]) + ", Art. " + (l.a + 1) + "</b><em>" + esc(Q[2][l.a] || "") + "</em></span></button>"; }
    return "";
  }
  function vHome(b, top) {
    var p = prefs(); title(label());
    var html = '<div class="cfa-intro"><div class="cfa-eyebrow">Historic writings</div><h2>' + esc(label()) + '</h2><p class="cfa-dim">' +
      (p.fathers ? "The great teachers of the early church, in their own words" : "") + (p.fathers && p.summa ? ", and " : "") + (p.summa ? (p.fathers ? "" : "") + "St. Thomas Aquinas's Summa Theologica, complete" : "") + ". Public-domain translations; not Scripture.</p></div>" +
      contHtml() +
      '<div class="cfa-search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" placeholder="' + (p.fathers && p.summa ? "Search, or try I q2 a3" : p.fathers ? "Search fathers, works, chapters" : "Search, or try I q2 a3") + '" aria-label="Search the library" autocomplete="off" enterkeyhint="search" value="' + esc(q) + '"></div><div class="cfa-res"></div><div class="cfa-shelves"></div>';
    b.innerHTML = html;
    var res = b.querySelector(".cfa-res"), sh = b.querySelector(".cfa-shelves");
    var shelves = "";
    if (p.fathers && CF) {
      shelves += '<section class="cfa-shelf" id="cfaFathers"><h3>Church Fathers <small>' + CF.fathers.length + " fathers \u00b7 " + totalWorks() + " works" + '</small></h3><p class="cfa-gnote">Bishops, teachers and martyrs of the first eight centuries, from Justin Martyr to John of Damascus.</p><div class="cfa-list">' +
        CF.fathers.map(function (f) { var n = f.w.length; return '<button type="button" class="cfa-row"' + nav({ v: "father", f: f.id }) + ">" + portrait(f.img, f.n) + '<span class="cfa-rt"><b>' + esc(f.n) + "</b><small>" + esc(f.d) + " \u00b7 " + n + (n === 1 ? " work" : " works") + "</small></span></button>"; }).join("") + "</div></section>";
    }
    if (p.summa && ST) {
      shelves += '<section class="cfa-shelf" id="cfaSumma"><h3>Summa Theologica</h3><div class="cfa-card cfa-aq">' + portrait("fp-aquinas.jpg", "Thomas Aquinas", "md") + '<div><b>St. Thomas Aquinas</b><small>1225\u20131274 \u00b7 Naples, Paris and Rome</small><p>A Dominican friar and teacher at Paris. His Summa Theologica (1265\u20131274) works through Christian teaching in questions: each article states the objections, a text "on the contrary", Thomas\'s answer, and replies to each objection. He died before finishing it; the Supplement was completed by his students from his earlier writings.</p></div></div><div class="cfa-list">' +
        ST.parts.map(function (P) { var na = 0; P.q.forEach(function (x) { na += x[2].length; }); return '<button type="button" class="cfa-row cfa-prow"' + nav({ v: "part", p: P.id }) + '><span class="cfa-pid">' + esc(P.id) + '</span><span class="cfa-rt"><b>' + esc(P.n) + "</b><small>" + esc(P.la) + " \u00b7 " + P.q.length + " questions \u00b7 " + na + " articles</small></span></button>"; }).join("") + "</div>" + catShelf() + "</section>";
    }
    shelves += '<button type="button" class="cfa-link"' + nav({ v: "credits" }) + ">Sources & image credits</button>";
    sh.innerHTML = shelves;
    if (top && top.to) { var tgt = sh.querySelector("#" + top.to); top.to = null; if (tgt) requestAnimationFrame(function () { b.scrollTop = Math.max(0, b.scrollTop + tgt.getBoundingClientRect().top - b.getBoundingClientRect().top - 8); }); }
    var inp = b.querySelector("input");
    function draw() {
      var r = search(q); res.innerHTML = r; sh.hidden = !!q.trim(); wireNav(res);
    }
    inp.oninput = function () { q = inp.value; draw(); };
    wireNav(b); draw();
  }
  function catShelf() {
    if (!CA) return "";
    return '<div class="cfa-chhead cfa-cathead" id="cfaCatena">Catena Aurea \u00b7 the Golden Chain</div><p class="cfa-gnote">' + esc(CA.i) + '</p><div class="cfa-list">' +
      CA.w.map(function (w) { return '<button type="button" class="cfa-row cfa-prow"' + nav({ v: "work", w: w.id }) + '><span class="cfa-pid cfa-gid">' + esc({ Matthew: "Mt", Mark: "Mk", Luke: "Lk", John: "Jn" }[w.g] || w.g.slice(0, 2)) + '</span><span class="cfa-rt"><b>' + esc(w.t) + "</b><small>" + w.s.length + " chapters \u00b7 verse by verse</small></span></button>"; }).join("") + "</div>";
  }
  function search(raw) {
    var t = fold(raw).trim(); if (!t) return "";
    var p = prefs(), out = [], words = t.split(/\s+/), LIM = 60;
    var has = function (s) { s = fold(s); return words.every(function (w) { return s.indexOf(w) >= 0; }); };
    // Summa reference: "I q2 a3", "i-ii 90 1", "q 2 a 3", "summa 2 3"
    if (p.summa && ST) {
      var m = /^(?:summa\s*|st\s*)?(suppl\.?|supplement|i-ii|ii-ii|1-2|2-2|iii|ii|i|1a|3a)?[\s,.]*q(?:uestion)?\.?\s*(\d+)(?:[\s,.]*a(?:rt(?:icle)?)?\.?\s*(\d+))?$/.exec(t) || /^(suppl\.?|supplement|i-ii|ii-ii|1-2|2-2|iii|i|1a|3a)\s+(\d+)(?:\s+(\d+))?$/.exec(t);
      if (m) {
        var map = { "i": "I", "1a": "I", "i-ii": "I-II", "1-2": "I-II", "ii-ii": "II-II", "2-2": "II-II", "ii": "II-II", "iii": "III", "3a": "III", "suppl": "Suppl.", "suppl.": "Suppl.", "supplement": "Suppl." };
        (m[1] ? [map[m[1]]] : ["I", "I-II", "II-II", "III", "Suppl."]).forEach(function (pid) {
          var P = part(pid), i = P ? qIdx(P, m[2]) : -1; if (i < 0) return; var Q = P.q[i];
          if (m[3] && Q[2][+m[3] - 1]) out.push(hit({ v: "art", p: pid, q: Q[0], a: +m[3] - 1 }, "Summa " + pid + ", Q. " + Q[0] + ", Art. " + m[3], Q[2][+m[3] - 1], "fp-aquinas.jpg"));
          else out.push(hit({ v: "q", p: pid, q: Q[0] }, "Summa " + pid + ", Question " + Q[0], Q[1], "fp-aquinas.jpg"));
        });
      }
    }
    if (p.fathers && CF) {
      // 8.2: fathers and whole works first (so a group name like "pelagian" lists the works), then chapters
      CF.fathers.forEach(function (f) {
        if (has(f.n + " " + f.pl + " " + f.d)) out.push(hit({ v: "father", f: f.id }, f.n, f.d + " \u00b7 " + f.pl, f.img));
        f.w.forEach(function (w) {
          if (has(w.t) || has(w.t + " " + f.n) || (w.c && has(w.c + " " + f.n))) out.push(hit({ v: "work", w: w.id }, w.t, f.n + (w.c ? " \u00b7 " + w.c : ""), f.img));
        });
      });
      CF.fathers.forEach(function (f) {
        f.w.forEach(function (w) {
          if (out.length > LIM) return;
          w.s.forEach(function (s, si) { if (out.length <= LIM && has(s[0] + " " + (s.length > 1 ? w.g[s[1]] : ""))) out.push(hit({ v: "read", w: w.id, s: si }, (s.length > 1 ? w.g[s[1]] + " \u00b7 " : "") + s[0], w.t + " \u00b7 " + f.n, f.img)); });
        });
      });
    }
    if (p.summa && CA) CA.w.forEach(function (w) {
      if (has(w.t + " aquinas golden chain catena aurea")) out.push(hit({ v: "work", w: w.id }, w.t, "Thomas Aquinas \u00b7 Catena Aurea", "fp-aquinas.jpg"));
      else w.s.forEach(function (s, si) { if (out.length <= LIM && has("catena " + w.g + " " + s[0])) out.push(hit({ v: "read", w: w.id, s: si }, w.g + ", " + s[0], w.t, "fp-aquinas.jpg")); });
    });
    if (p.summa && ST && out.length <= LIM) {
      ST.parts.forEach(function (P) {
        P.q.forEach(function (Q) {
          if (out.length > LIM) return;
          if (has(Q[1])) out.push(hit({ v: "q", p: P.id, q: Q[0] }, "Summa " + P.id + ", Question " + Q[0], Q[1], "fp-aquinas.jpg"));
          Q[2].forEach(function (at, ai) { if (out.length <= LIM && has(at)) out.push(hit({ v: "art", p: P.id, q: Q[0], a: ai }, "Summa " + P.id + ", Q. " + Q[0] + ", Art. " + (ai + 1), at, "fp-aquinas.jpg")); });
        });
      });
    }
    if (!out.length) return '<div class="cfa-empty">Nothing matches \u201c' + esc(raw.trim()) + "\u201d.</div>";
    return '<div class="cfa-list">' + out.slice(0, LIM).join("") + "</div>" + (out.length > LIM ? '<p class="cfa-dim cfa-more">Showing the first ' + LIM + " matches. Add a word to narrow it down.</p>" : "");
  }
  function hit(v, t, s, im) { return '<button type="button" class="cfa-row cfa-hit"' + nav(v) + ">" + portrait(im, "", "xs") + '<span class="cfa-rt"><b>' + esc(t) + "</b><small>" + esc(s) + "</small></span></button>"; }

  /* ---------- a father ---------- */
  function vFather(b, top) {
    var f = father(top.f); if (!f) { b.innerHTML = '<div class="cfa-empty">Not in the library.</div>'; return; }
    title(f.n);
    b.innerHTML = '<div class="cfa-fhead">' + portrait(f.img, "Portrait of " + f.n, "lg") + '<div class="cfa-eyebrow">Church Fathers</div><h2>' + esc(f.n) + '</h2><p class="cfa-by">' + esc(f.d) + " \u00b7 " + esc(f.pl) + '</p></div><div class="cfa-card"><p>' + esc(f.i) + "</p></div>" +
      worksHtml(f) + credHtml(f);
    wireNav(b);
    b.querySelectorAll(".cfa-cat").forEach(function (d) { d.addEventListener("toggle", function () { if (d.open) catOpen[f.id + "|" + d.dataset.cat] = 1; else delete catOpen[f.id + "|" + d.dataset.cat]; }); });
  }
  /* 8.2: a father with many works (Augustine, 49) lists them by category (w.c, order in f.cats), each a fold-out group;
     the first group starts open, and groups opened stay open while the app runs. Fathers without categories list flat as before. */
  var catOpen = {};
  function wrow(w) { return '<button type="button" class="cfa-row cfa-wrow"' + nav({ v: "work", w: w.id }) + '><span class="cfa-rt"><b>' + esc(w.t) + "</b><small>" + w.s.length + (w.s.length === 1 ? " part" : " parts") + "</small></span></button>"; }
  function worksHtml(f) {
    var n = f.w.length;
    if (!f.cats || !f.cats.length) return '<div class="cfa-chhead">' + (n === 1 ? "Work" : "Works") + '</div><div class="cfa-list">' + f.w.map(wrow).join("") + "</div>";
    var html = '<div class="cfa-chhead">' + n + " works \u00b7 " + f.cats.length + " groups</div>", first = true;
    f.cats.forEach(function (c) {
      var ws = f.w.filter(function (w) { return w.c === c; }); if (!ws.length) return;
      var open = first ? !Object.keys(catOpen).some(function (k) { return k.indexOf(f.id + "|") === 0; }) || catOpen[f.id + "|" + c] : catOpen[f.id + "|" + c];
      if (first && open) catOpen[f.id + "|" + c] = 1;
      first = false;
      html += '<details class="cfa-cat" data-cat="' + esc(c) + '"' + (open ? " open" : "") + '><summary><span>' + esc(c) + '</span><small>' + ws.length + (ws.length === 1 ? " work" : " works") + '</small></summary><div class="cfa-list">' + ws.map(wrow).join("") + "</div></details>";
    });
    return html;
  }
  function credHtml(f) {
    var list = f.w.map(function (w) { return '<p class="cfa-credit"><b>' + esc(w.t) + ":</b> " + esc(w.cr) + "</p>"; }).join("");
    if (f.w.length <= 6) return list;
    return '<details class="cfa-cat cfa-credcat"><summary><span>Translations &amp; sources</span><small>' + f.w.length + "</small></summary>" + list + "</details>";
  }
  function totalWorks() { var n = 0; if (CF) CF.fathers.forEach(function (f) { n += f.w.length; }); return n; }

  /* ---------- a work: table of contents ---------- */
  function vWork(b, top) {
    var x = work(top.w); if (!x) { b.innerHTML = '<div class="cfa-empty">Not in the library.</div>'; return; }
    var w = x.w, f = x.f; title(w.t);
    var toc = "", lastG = -2;
    w.s.forEach(function (s, i) {
      var g = s.length > 1 ? s[1] : -1;
      if (g !== lastG) { if (g >= 0) toc += '<div class="cfa-tg">' + esc(w.g[g]) + "</div>"; lastG = g; }
      toc += '<button type="button" class="cfa-toc"' + nav({ v: "read", w: w.id, s: i }) + ">" + esc(s[0]) + "</button>";
    });
    b.innerHTML = '<div class="cfa-card cfa-whead"><button type="button" class="cfa-wby"' + nav(fnav(f)) + ">" + portrait(f.img, f.n, "sm") + "<span>" + esc(f.n) + "<small>" + esc(f.d) + '</small></span></button><h2>' + esc(w.t) + '</h2><p class="cfa-credit">' + esc(w.cr) + ' <a href="' + esc(w.u) + '" target="_blank" rel="noopener">Source</a></p>' +
      '<button type="button" class="cfa-btn primary"' + nav({ v: "read", w: w.id, s: 0 }) + ">Start reading</button></div>" +
      (w.s.length > 1 ? '<div class="cfa-chhead">Contents \u00b7 ' + w.s.length + ' parts</div><div class="cfa-card cfa-pad0">' + toc + "</div>" : "");
    wireNav(b);
    getJSON(workFile(w, 0)[0]).catch(function () {});
  }
  function para(p) {
    if (Array.isArray(p) && p.length === 3) return '<p class="cfa-cx"><b class="cfa-lab">' + esc(p[0]) + "</b>" + (p[1] ? ' <small class="cfa-cite">' + esc(p[1]) + "</small>" : "") + " " + esc(p[2]) + "</p>";
    if (Array.isArray(p)) return '<h4 class="cfa-sh">' + esc(p[0]) + "</h4>";
    var m = /^(Objection \d+\.|On the contrary,|I answer that,|Reply to Objection \d+\.|Reply Obj\. \d+:)\s*/.exec(p);
    return "<p>" + (m ? '<b class="cfa-lab">' + esc(m[1]) + "</b> " + esc(p.slice(m[0].length)) : esc(p)) + "</p>";
  }
  function tools() { return '<span class="cfa-sz"><button type="button" data-sz="-1" aria-label="Smaller text">A-</button><button type="button" data-sz="1" aria-label="Bigger text">A+</button></span>'; }
  function wireSize(b) { b.querySelectorAll("[data-sz]").forEach(function (x) { x.onclick = function () { ls(K_SIZE, String(Math.max(-2, Math.min(4, size() + (+x.dataset.sz))))); var t = b.querySelector(".cfa-text"); if (t) t.style.fontSize = (18 + size() * 2) + "px"; }; }); }
  /* ---------- reader: one chapter / section of a work ---------- */
  function vRead(b, top) {
    var x = work(top.w); if (!x) { b.innerHTML = '<div class="cfa-empty">Not in the library.</div>'; return; }
    var w = x.w, f = x.f, s = Math.max(0, Math.min(w.s.length - 1, top.s | 0)), ent = w.s[s];
    title(w.t);
    b.innerHTML = '<div class="cfa-load">Opening\u2026</div>';
    var wf = workFile(w, s);
    getJSON(wf[0]).then(function (d) {
      if (top !== stack[stack.length - 1]) return;
      var sec = d.s[s - wf[1]]; if (!sec) throw new Error("missing");
      ls(K_LAST, JSON.stringify({ k: "w", w: w.id, s: s }));
      var grp = ent.length > 1 ? w.g[ent[1]] : "";
      b.innerHTML = '<div class="cfa-rtools"><button type="button" class="cfa-wby cfa-wby-s"' + nav(fnav(f)) + ">" + portrait(f.img, f.n, "xs") + "<span>" + esc(f.n) + "</span></button>" + tools() + "</div>" +
        '<article class="cfa-read"><button type="button" class="cfa-rw"' + nav({ v: "work", w: w.id }) + ">" + esc(w.t + (grp ? " \u00b7 " + grp : "")) + "</button><h2>" + esc(sec.t) + "</h2>" + (sec.h ? '<p class="cfa-sum">' + esc(sec.h) + "</p>" : "") +
        '<div class="cfa-text" style="font-size:' + (18 + size() * 2) + 'px">' + sec.p.map(para).join("") + "</div></article>" +
        pager(s > 0, s < w.s.length - 1, (s + 1) + " / " + w.s.length) + '<p class="cfa-credit cfa-foot">' + esc(w.cr) + ' <a href="' + esc(w.u) + '" target="_blank" rel="noopener">Source</a></p>';
      wireNav(b); wireSize(b); markPara(b, top);
      b.querySelectorAll("[data-to]").forEach(function (el) { el.onclick = function () { var t = s + (+el.dataset.to); if (t >= 0 && t < w.s.length) replace({ v: "read", w: w.id, s: t }); }; });
    }).catch(function () { failed(b); });
  }
  function pager(prev, next, mid) { return '<div class="cfa-pager"><button type="button" class="cfa-btn" data-to="-1"' + (prev ? "" : " disabled") + '>\u2039 Previous</button><span>' + esc(mid) + '</span><button type="button" class="cfa-btn" data-to="1"' + (next ? "" : " disabled") + ">Next \u203a</button></div>"; }

  /* ---------- Summa: part > question > article ---------- */
  function vPart(b, top) {
    var P = part(top.p); if (!P) { b.innerHTML = '<div class="cfa-empty">Not in the library.</div>'; return; }
    title("Summa " + P.id);
    b.innerHTML = '<div class="cfa-card cfa-whead"><button type="button" class="cfa-wby">' + portrait("fp-aquinas.jpg", "Thomas Aquinas", "sm") + '<span>St. Thomas Aquinas<small>Summa Theologica</small></span></button><h2>' + esc(P.n) + '</h2><p class="cfa-by">' + esc(P.la) + " \u00b7 " + P.q.length + ' questions</p><p class="cfa-credit">' + esc(ST.cr) + "</p></div>" +
      '<div class="cfa-card cfa-pad0">' + P.q.map(function (Q) { return '<button type="button" class="cfa-toc cfa-qrow"' + nav({ v: "q", p: P.id, q: Q[0] }) + '><span class="cfa-qn">' + esc(/^\d+$/.test(Q[0]) ? "Q. " + Q[0] : Q[0]) + "</span><span>" + esc(Q[1]) + "<small>" + Q[2].length + (Q[2].length === 1 ? " article" : " articles") + "</small></span></button>"; }).join("") + "</div>";
    wireNav(b);
  }
  function qName(Q) { return /^\d+$/.test(Q[0]) ? "Question " + Q[0] : Q[0]; }
  function vQuestion(b, top) {
    var P = part(top.p), i = P ? qIdx(P, top.q) : -1; if (i < 0) { b.innerHTML = '<div class="cfa-empty">Not in the library.</div>'; return; }
    var Q = P.q[i]; title("Summa " + P.id + ", " + (/^\d+$/.test(Q[0]) ? "Q. " + Q[0] : Q[0]));
    b.innerHTML = '<div class="cfa-card cfa-whead"><button type="button" class="cfa-rw"' + nav({ v: "part", p: P.id }) + ">Summa Theologica \u00b7 " + esc(P.n) + "</button><h2>" + esc(qName(Q)) + "</h2><h3>" + esc(Q[1]) + '</h3><div class="cfa-qi"></div></div>' +
      '<div class="cfa-chhead">' + Q[2].length + (Q[2].length === 1 ? " article" : " articles") + '</div><div class="cfa-card cfa-pad0">' +
      Q[2].map(function (t, ai) { return '<button type="button" class="cfa-toc cfa-qrow"' + nav({ v: "art", p: P.id, q: Q[0], a: ai }) + '><span class="cfa-qn">Art. ' + (ai + 1) + "</span><span>" + esc(t) + "</span></button>"; }).join("") + "</div>" +
      pager(i > 0, i < P.q.length - 1, (i + 1) + " / " + P.q.length);
    wireNav(b);
    b.querySelectorAll("[data-to]").forEach(function (el) { el.onclick = function () { var t = i + (+el.dataset.to); if (t >= 0 && t < P.q.length) replace({ v: "q", p: P.id, q: P.q[t][0] }); }; });
    getJSON(P.f[Q[3]]).then(function (d) { var qi = b.querySelector(".cfa-qi"), x = d.q[Q[0]]; if (qi && x && x.i) qi.innerHTML = x.i.map(function (t) { return '<p class="cfa-sum">' + esc(t) + "</p>"; }).join(""); }).catch(function () {});
  }
  function vArticle(b, top) {
    var P = part(top.p), i = P ? qIdx(P, top.q) : -1; if (i < 0) { b.innerHTML = '<div class="cfa-empty">Not in the library.</div>'; return; }
    var Q = P.q[i], a = Math.max(0, Math.min(Q[2].length - 1, top.a | 0));
    title("Summa " + P.id + ", " + (/^\d+$/.test(Q[0]) ? "Q. " + Q[0] : Q[0]) + ", Art. " + (a + 1));
    b.innerHTML = '<div class="cfa-load">Opening\u2026</div>';
    getJSON(P.f[Q[3]]).then(function (d) {
      if (top !== stack[stack.length - 1]) return;
      var x = d.q[Q[0]], ps = x && x.a[a]; if (!ps) throw new Error("missing");
      ls(K_LAST, JSON.stringify({ k: "st", p: P.id, q: Q[0], a: a }));
      var prevQ = i > 0 ? P.q[i - 1] : null, nextQ = i < P.q.length - 1 ? P.q[i + 1] : null;
      b.innerHTML = '<div class="cfa-rtools"><span class="cfa-wby cfa-wby-s">' + portrait("fp-aquinas.jpg", "Thomas Aquinas", "xs") + "<span>St. Thomas Aquinas</span></span>" + tools() + "</div>" +
        '<article class="cfa-read cfa-summa"><button type="button" class="cfa-rw"' + nav({ v: "q", p: P.id, q: Q[0] }) + ">Summa " + esc(P.id) + " \u00b7 " + esc(qName(Q)) + ": " + esc(Q[1]) + "</button><h2>Article " + (a + 1) + ". " + esc(Q[2][a]) + "</h2>" +
        '<div class="cfa-text" style="font-size:' + (18 + size() * 2) + 'px">' + ps.map(para).join("") + "</div></article>" +
        pager(a > 0 || !!prevQ, a < Q[2].length - 1 || !!nextQ, "Art. " + (a + 1) + " of " + Q[2].length) + '<p class="cfa-credit cfa-foot">' + esc(ST.cr) + ' <a href="' + esc(Q[4]) + '" target="_blank" rel="noopener">Source</a></p>';
      wireNav(b); wireSize(b); markPara(b, top);
      b.querySelectorAll("[data-to]").forEach(function (el) {
        el.onclick = function () {
          var t = a + (+el.dataset.to);
          if (t >= 0 && t < Q[2].length) replace({ v: "art", p: P.id, q: Q[0], a: t });
          else if (t < 0 && prevQ) replace({ v: "art", p: P.id, q: prevQ[0], a: prevQ[2].length - 1 });
          else if (t >= Q[2].length && nextQ) replace({ v: "art", p: P.id, q: nextQ[0], a: 0 });
        };
      });
    }).catch(function () { failed(b); });
  }
  /* ---------- sources & image credits ---------- */
  function vCredits(b) {
    title("Sources & image credits");
    var cr = (CF && CF.credits) || [], p = prefs(), names = {};
    if (CF) CF.fathers.forEach(function (f) { names[f.id] = f.n; }); names.aquinas = "Thomas Aquinas";
    if (!CF) { getJSON("cf-index.json").then(function (d) { CF = CF || null; var c = d.credits; draw(c, d); }).catch(function () { draw([], null); }); }
    else draw(cr, CF);
    function draw(list, cf) {
      if (cf) cf.fathers.forEach(function (f) { names[f.id] = f.n; });
      b.innerHTML = '<div class="cfa-card"><h3>The texts</h3>' +
        (p.fathers ? "<p>Church Fathers: the Ante-Nicene Fathers and the Nicene and Post-Nicene Fathers (edited by A. Roberts, J. Donaldson, P. Schaff and H. Wace, 1885\u20131900), public domain; text via New Advent, and Gregory of Nyssa's Great Catechism via the Christian Classics Ethereal Library. Augustine's 49 works are everything of his in the Nicene and Post-Nicene Fathers, First Series, vols. 1\u20138 (1886\u20131888), translated by J.G. Pilkington, Marcus Dods, J.F. and James Shaw, A.W. Haddan, S.D.F. Salmond, C.L. Cornish, H. Browne, J.G. Cunningham, R. Stothert, A.H. Newman, J.R. King and C.D. Hartranft, P. Holmes and R.E. Wallis (revised by B.B. Warfield), W. Findlay, R.G. MacMullen, J. Gibb, C.C. Starbuck and an anonymous scholar (the Psalms), via New Advent. Footnotes and page navigation are removed; Scripture references from the notes are kept in brackets. Every work's translator is named on its page.</p>" : "") +
        (p.summa && ST ? "<p>" + esc(ST.cr) + "</p>" : "") + (p.summa && CA ? "<p>" + esc(CA.cr) + " Father and writer abbreviations are expanded to full names; page numbers are removed.</p>" : "") + "<p>These are historic writings for study, not Scripture. Test everything against the Bible.</p></div>" +
        '<div class="cfa-card"><h3>Image credits</h3><p class="cfa-dim">Every portrait is a public-domain artwork (or a photo released into the public domain) from Wikimedia Commons.</p><ul class="cfa-cred">' +
        list.filter(function (c) { return c.id === "aquinas" ? p.summa : p.fathers; }).map(function (c) { return "<li>" + portrait("fp-" + c.id + ".jpg", "", "xs") + "<span><b>" + esc(names[c.id] || c.id) + "</b>" + esc(c.a) + (c.d ? ", " + esc(c.d) : "") + (c.desc ? ". " + esc(c.desc) : "") + ' \u00b7 ' + esc(c.lic) + ' \u00b7 <a href="' + esc(c.u) + '" target="_blank" rel="noopener">Wikimedia Commons</a></span></li>'; }).join("") + "</ul></div>";
    }
  }

  /* ---------- entry point (8.1.1): the Fathers tab in the Books drawer (bibley-nav.js owns the tab bar and calls drawer(list)).
     Replaces the 7.9 "Fathers & Summa" row under the tabs. Rows follow the switches: no fathers when Church Fathers is off,
     no Summa row when Summa is off; the tab itself is hidden when both are off. ---------- */
  function closeDrawer() { try { if (window.BibleyCore && window.BibleyCore.closeDrawer) window.BibleyCore.closeDrawer(); else { var cb = document.getElementById("closeNavBtn"); if (cb) cb.click(); } } catch (er) {} }
  function drawer(list) {
    if (!list) return;
    var p = prefs();
    if (!visible()) { list.innerHTML = ""; return; }
    var row = function (attrs, pic, t, sub) { return '<button type="button" class="bn-book bn-cfrow"' + attrs + ">" + pic + '<span class="bn-cft"><b>' + esc(t) + "</b><small>" + esc(sub) + "</small></span></button>"; };
    var pt = function (f, alt) { return '<img class="bn-cfpt" src="' + esc(img(f)) + '" alt="' + esc(alt) + '" loading="lazy" width="34" height="34">'; };
    var html = row(' data-cf="home"', '<span class="bn-cfic">' + ICON + "</span>", "Open the library", p.fathers && p.summa ? "Church Fathers & Summa Theologica" : label());
    var done = function () {
      list.innerHTML = html;
      list.querySelectorAll("[data-cf]").forEach(function (x) {
        x.onclick = function () {
          var k = x.dataset.cf; closeDrawer();
          setTimeout(function () { if (k === "home") open(); else if (k === "summa") openSummaHome(); else if (k === "catena") openSummaHome("cfaCatena"); else openFather(k); }, 60);
        };
      });
    };
    if (p.fathers) {
      if (!CF) { list.innerHTML = html + '<div class="bn-empty">Loading the Church Fathers\u2026</div>'; getJSON("cf-index.json").then(function (d) { CF = CF || d; if (window.BibleyNav && window.BibleyNav.drawList) window.BibleyNav.drawList(); }).catch(function () { if (list.querySelector(".bn-empty")) list.querySelector(".bn-empty").textContent = "Could not load the Church Fathers. Check your connection."; }); return; }
      html += '<div class="bn-sec">Church Fathers \u00b7 ' + totalWorks() + " works</div>" + CF.fathers.map(function (f) { var n = f.w.length; return row(' data-cf="' + esc(f.id) + '"', pt(f.img, f.n), f.n, f.d + " \u00b7 " + n + (n === 1 ? " work" : " works")); }).join("");
    }
    if (p.summa) html += '<div class="bn-sec">St. Thomas Aquinas</div>' + row(' data-cf="summa"', pt("fp-aquinas.jpg", "Thomas Aquinas"), "Summa Theologica", "St. Thomas Aquinas \u00b7 complete") + row(' data-cf="catena"', pt("fp-aquinas.jpg", "Thomas Aquinas"), "Catena Aurea", "The four Gospels, verse by verse, from the Fathers");
    done();
  }
  window.addEventListener("bibley:fathers-prefs", function () {
    if (!isOpen()) return;
    var top = stack[stack.length - 1];
    if (!visible() || (top && !allowed(top))) close(); else if (top && (top.v === "home" || top.v === "credits")) render();
  });
  window.addEventListener("storage", function (e) { if (e.key === K) fire(); });
  function boot() {
    if (!document.querySelector("link[data-cfa]")) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "bibley-fathers.css"; l.dataset.cfa = "1"; document.head.appendChild(l); }
    var old = document.getElementById("bnFathersRow"); if (old) old.remove();
    if (window.BibleyNav && window.BibleyNav.drawList) try { window.BibleyNav.drawList(); } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.BibleyFathers = { open: open, openFather: openFather, openSummaHome: openSummaHome, drawer: drawer, openWork: openWork, openSumma: openSumma, close: close, isOpen: isOpen, prefs: prefs, setPrefs: setPrefs, visible: visible, label: label, icon: ICON };
})();
