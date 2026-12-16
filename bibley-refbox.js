(function () {
  "use strict";
  var C = window.BibleyCore, FX = window.BibleyFX;
  var BOOKS = (C && C.BOOKS) || [];
  var AB = ("gen,ge,gn,gene,genes;ex,exo,exod,exd;lev,le,lv,levit;num,nu,nm,numb;deut,de,dt,deu,dut;josh,jos,jsh;judg,jdg,jg,jdgs,judges;ru,rth,rut;" +
    "1sam,1sa,1sm,1s,1samuel;2sam,2sa,2sm,2s,2samuel;1kgs,1ki,1kin,1kg,1king;2kgs,2ki,2kin,2kg,2king;1chr,1ch,1chron,1chro;2chr,2ch,2chron,2chro;ezr;neh,ne;esth,est,es;" +
    "jb;ps,psa,psalm,pss,psm,pslm,psal,psalms,pslams,salm,salms;prov,pro,prv,pr,proverb;eccl,ecc,ec,eccles,qoh,qoheleth;song,sos,songofsongs,songs,canticles,cant,ss,sg,songofsol;isa,is,isiah,isaih;jer,je,jr;lam,la;" +
    "ezek,eze,ezk;dan,da,dn;hos,ho;jl,joe;am;obad,ob,oba;jon,jnh;mic,mc;nah,na;hab,hb;zeph,zep,zp;hag,hg;zech,zec,zc;mal,ml;" +
    "matt,mt,mat,mathew;mk,mar,mrk,mr;lk,luk;jn,jhn,joh,jo;ac,act;rom,ro,rm,roman;1cor,1co,1corinth;2cor,2co,2corinth;gal,ga,galat;eph,ephes,ep;phil,php,pp,philip,phi,phillipians;" +
    "col,colos,coloss;1thess,1th,1thes,1ths;2thess,2th,2thes,2ths;1tim,1ti,1tm;2tim,2ti,2tm;tit,ti;philem,phm,phlm,phile;heb,hebr;jas,jm,jam,jms;" +
    "1pet,1pe,1pt,1p;2pet,2pe,2pt,2p;1jn,1jo,1jhn,1joh;2jn,2jo,2jhn,2joh;3jn,3jo,3jhn,3joh;jud,jd;rev,re,revelations,rv,revel,apocalypse,apoc").split(";");
  var LOOK = {}, NAMES = [];
  function norm(s) { return String(s || "").toLowerCase().replace(/[.,']/g, "").replace(/\s+/g, ""); }
  BOOKS.forEach(function (b, i) {
    var full = norm(b[0]), short = norm(b[1]);
    NAMES.push(full);
    LOOK[full] = i; LOOK[short] = i;
    (AB[i] || "").split(",").forEach(function (a) { if (a && !(a in LOOK)) LOOK[a] = i; });
  });
  LOOK.songofsolomon = 21; LOOK.psalm = 18;
  var ORD = { i: "1", ii: "2", iii: "3", first: "1", second: "2", third: "3", "1st": "1", "2nd": "2", "3rd": "3" };
  function dist(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) { d[i] = [i]; }
    for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) {
      var cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  function findBook(key) {
    if (!key) return -1;
    if (key in LOOK) return LOOK[key];
    var hits = [];
    NAMES.forEach(function (n, i) { if (n.indexOf(key) === 0) hits.push(i); });
    if (hits.length === 1) return hits[0];
    if (hits.length > 1 && key.length >= 3) return hits[0];
    if (key.replace(/^\d/, "").length >= 4) {
      var best = -1, bd = 9, lim = key.length >= 7 ? 2 : 1;
      NAMES.forEach(function (n, i) {
        var dd = dist(key, n); if (dd < bd) { bd = dd; best = i; }
        var p = n.slice(0, key.length); if (n.length > key.length) { var dp = dist(key, p); if (dp < bd && dp <= 1 && key.length >= 5) { bd = dp; best = i; } }
      });
      if (bd <= lim) return best;
    }
    return -1;
  }
  var RE = /^\s*(?:([123]|1st|2nd|3rd)\s*|(iii|ii|i|first|second|third)\s+)?([a-z][a-z.' ]*?)\s*(?:(\d{1,3})(?:\s*(?::|\.|\s|v|vs|verse)\s*(\d{1,3}))?(?:\s*[-\u2013\u2014]\s*(\d{1,3}))?)?\s*$/i;
  function parse(text) {
    var t = String(text || "").replace(/[\u2019]/g, "'").replace(/\bch(apter)?\b\.?/gi, " ").replace(/\s+/g, " ").trim();
    if (!t || t.length > 40) return null;
    var m = RE.exec(t); if (!m) return null;
    if (!m[4]) return null;
    var pw = m[1] || m[2], pfx = pw ? (ORD[pw.toLowerCase()] || pw) : "";
    var name = norm(m[3]);
    if (!name) return null;
    var b = findBook(pfx + name);
    if (b < 0 && !pfx) {
      b = findBook(name);
    }
    if (b < 0) return null;
    var book = BOOKS[b], c = +m[4], v = m[5] ? +m[5] : null, v2 = m[6] ? +m[6] : null;
    if (book[2] === 1 && !m[5] && c > 1) { v = c; c = 1; }
    if (c < 1 || c > book[2]) return null;
    if (v != null && (v < 1 || v > 176)) return null;
    if (v2 != null && (v == null || v2 < v)) v2 = null;
    var r = { b: b, c: c, v: v, v2: v2 };
    r.label = label(r);
    return r;
  }
  function label(r) { var n = BOOKS[r.b][1]; if (n === "Psalm" && r.v == null) n = "Psalm"; return n + " " + r.c + (r.v ? ":" + r.v + (r.v2 ? "-" + r.v2 : "") : ""); }
  function go(r) {
    if (!r) return false;
    FX = window.BibleyFX;
    var verses = null; if (r.v && r.v2) { verses = []; for (var i = r.v; i <= r.v2; i++) verses.push(i); }
    if (r.v && FX && FX.jumpToVerse) FX.jumpToVerse(r.b, r.c, r.v, verses);
    else if (C && C.goTo) C.goTo(r.b, r.c);
    return true;
  }
  var ICON = '<svg class="ui-ic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
  function rowHtml(r) { return '<button type="button" class="brf-go" data-brf="1">' + ICON + '<span>Go to <b>' + label(r).replace(/[<>&]/g, "") + "</b></span></button>"; }

  function wire(input, opts) {
    if (!input || input.dataset.brf) return; input.dataset.brf = "1";
    var row = document.createElement("div"); row.className = "brf-row"; row.hidden = true;
    opts.place(row);
    var cur = null;
    function upd() {
      cur = parse(input.value);
      row.hidden = !cur; row.innerHTML = cur ? rowHtml(cur) : ""; if (opts.host) opts.host.classList.toggle("brf-has", !!cur);
      if (cur) row.querySelector("button").onclick = function () { var r = cur; opts.before && opts.before(); go(r); };
    }
    input.addEventListener("input", upd);
    input.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      var r = parse(input.value); if (!r) return;
      e.preventDefault(); e.stopImmediatePropagation(); opts.before && opts.before(); go(r);
    }, true);
    if (input.placeholder && opts.ph) input.placeholder = opts.ph;
    upd();
  }
  function init() {
    var ss = document.getElementById("scriptureSearch"), sp = document.querySelector(".bn-search");
    if (ss && sp) wire(ss, {
      ph: "Verse (rom 8:28) or words", host: sp,
      place: function (row) { var body = sp.querySelector(".bn-sbody"); body.insertBefore(row, body.firstChild); },
      before: function () { ss.value = ""; ss.dispatchEvent(new Event("input", { bubbles: true })); if (sp.classList.contains("open")) { sp.classList.remove("open"); try { if (history.state && history.state.bnSearch) history.back(); } catch (e) {} } }
    });
    var bs = document.getElementById("bookSearch"), nav = document.querySelector(".bn-books");
    if (bs && nav) wire(bs, {
      ph: "Book or verse (jn 3:16)",
      place: function (row) { nav.insertBefore(row, nav.firstChild); },
      before: function () { bs.value = ""; bs.dispatchEvent(new Event("input", { bubbles: true })); try { C.closeDrawer(); } catch (e) {} }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.BibleyRefBox = { parse: parse, go: go, label: label, findBook: findBook };
})();
