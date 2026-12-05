/* bibley-lexicon.js - Bibley 10.0 (2026-12-05): Hebrew & Greek (window.BibleyLexicon).
   More > Hebrew & Greek has two tabs:
   - Words: search every Hebrew and Greek word in Strong's dictionaries by English meaning ("love", "shepherd"), by the
     word itself (in Hebrew or Greek letters, with or without vowel marks), by its transliteration ("agape") or by its
     number (H430, G25). A word opens the same card as Word study: meaning, how the KJV renders it, where it comes from
     and every KJV verse that uses it. Reading the KJV, tapping a word in Study > Word study still works as before.
   - Alphabet: the 22 Hebrew and 24 Greek letters with their names, sounds and number values, and a quiz that brings
     each letter back just before you would forget it (the same spaced repetition as Memory verses).
   Data: Strong's Hebrew and Greek dictionaries (public domain; openscriptures JSON, CC BY-SA) already in Bibley
   (wl-h-1/2.json, wl-g-1.json), searched in bibley-ten-worker.js. Stored: "bibley_alpha_v1" {<letter id>: card} (synced,
   newest card wins). ASCII only in this file: the letters are written as \u escapes. */
(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  const esc = T.esc;
  // [letter, name, sound, value, final form]
  const HEB = [["\u05d0", "Alef", "silent (carries a vowel)", 1], ["\u05d1", "Bet", "b / v", 2], ["\u05d2", "Gimel", "g", 3], ["\u05d3", "Dalet", "d", 4], ["\u05d4", "He", "h", 5], ["\u05d5", "Vav", "v / w", 6],
    ["\u05d6", "Zayin", "z", 7], ["\u05d7", "Chet", "ch (as in Bach)", 8], ["\u05d8", "Tet", "t", 9], ["\u05d9", "Yod", "y", 10], ["\u05db", "Kaf", "k / kh", 20, "\u05da"], ["\u05dc", "Lamed", "l", 30],
    ["\u05de", "Mem", "m", 40, "\u05dd"], ["\u05e0", "Nun", "n", 50, "\u05df"], ["\u05e1", "Samekh", "s", 60], ["\u05e2", "Ayin", "silent (throat stop)", 70], ["\u05e4", "Pe", "p / f", 80, "\u05e3"],
    ["\u05e6", "Tsadi", "ts", 90, "\u05e5"], ["\u05e7", "Qof", "q (k)", 100], ["\u05e8", "Resh", "r", 200], ["\u05e9", "Shin / Sin", "sh / s", 300], ["\u05ea", "Tav", "t", 400]];
  const GRK = [["\u0391\u03b1", "Alpha", "a", 1], ["\u0392\u03b2", "Beta", "b", 2], ["\u0393\u03b3", "Gamma", "g", 3], ["\u0394\u03b4", "Delta", "d", 4], ["\u0395\u03b5", "Epsilon", "e (short)", 5], ["\u0396\u03b6", "Zeta", "z (dz)", 7],
    ["\u0397\u03b7", "Eta", "e (long, as in obey)", 8], ["\u0398\u03b8", "Theta", "th", 9], ["\u0399\u03b9", "Iota", "i", 10], ["\u039a\u03ba", "Kappa", "k", 20], ["\u039b\u03bb", "Lambda", "l", 30], ["\u039c\u03bc", "Mu", "m", 40],
    ["\u039d\u03bd", "Nu", "n", 50], ["\u039e\u03be", "Xi", "x (ks)", 60], ["\u039f\u03bf", "Omicron", "o (short)", 70], ["\u03a0\u03c0", "Pi", "p", 80], ["\u03a1\u03c1", "Rho", "r", 100], ["\u03a3\u03c3\u03c2", "Sigma", "s", 200],
    ["\u03a4\u03c4", "Tau", "t", 300], ["\u03a5\u03c5", "Upsilon", "u / y", 400], ["\u03a6\u03c6", "Phi", "ph (f)", 500], ["\u03a7\u03c7", "Chi", "ch (as in Bach)", 600], ["\u03a8\u03c8", "Psi", "ps", 700], ["\u03a9\u03c9", "Omega", "o (long)", 800]];
  const LETTERS = HEB.map((x, i) => ({ id: "he" + i, lang: "he", ch: x[0], name: x[1], sound: x[2], val: x[3], fin: x[4] || "" }))
    .concat(GRK.map((x, i) => ({ id: "gr" + i, lang: "gr", ch: x[0], name: x[1], sound: x[2], val: x[3] })));
  const cards = T.store("bibley_alpha_v1");
  const SCHED = () => window.BibleyMemSched;
  const NEW_PER_DAY = 6;
  let tab = "words", q = "", lang = "all", alang = "he", tk = 0;

  function open(o) {
    if (o && o.tab) tab = o.tab;
    T.screen({ id: "lexicon", title: "Hebrew & Greek", render: view });
  }
  function view(body, scr) {
    body.innerHTML = '<div class="bt-wrap">' + T.seg("tab", tab, [["words", "Words"], ["alpha", "Alphabet"]]) + '<div class="bt-lexbody"></div></div>';
    T.wireSeg(body, (k, v) => { tab = v; draw(body.querySelector(".bt-lexbody")); });
    draw(body.querySelector(".bt-lexbody"));
  }
  function draw(box) { if (tab === "words") words(box); else alpha(box); }

  /* ---------- Words ---------- */
  function words(box) {
    box.innerHTML = '<div class="bt-search">' + T.IC.search + '<input type="search" placeholder="love, shepherd, agape, H430" aria-label="Search Hebrew and Greek words" value="' + esc(q) + '" enterkeyhint="search"></div>' +
      T.seg("lang", lang, [["all", "Both"], ["H", "Hebrew (OT)"], ["G", "Greek (NT)"]]) + '<div class="bt-lres" aria-live="polite"></div><p class="bt-credit">Strong\'s Hebrew and Greek dictionaries (public domain), from the Open Scriptures Strong\'s data (CC BY-SA).</p>';
    const inp = box.querySelector("input"), res = box.querySelector(".bt-lres");
    const run = async () => {
      const my = ++tk, v = q.trim();
      if (!v) { res.innerHTML = T.empty(T.IC.lang, "Find the words behind your Bible", "Search by English meaning, by the Hebrew or Greek word, or by a Strong's number like H7462 or G4166."); return; }
      res.innerHTML = '<p class="bt-muted">Searching\u2026</p>';
      try {
        const r = await T.work("lex.search", { q: v, lang, limit: 60 }); if (my !== tk) return;
        res.innerHTML = r.hits.length ? '<div class="bt-list">' + r.hits.map((x, i) => '<button type="button" class="bt-item" data-i="' + i + '"><div class="bt-it-b"><b><span class="bt-lemma" lang="' + (x.pre === "H" ? "he" : "grc") + '"' + (x.pre === "H" ? ' dir="rtl"' : "") + ">" + esc(x.w) + "</span> \u00b7 " + esc(x.xl) + "</b><small>" + esc(x.def || x.kjv) + '</small></div><div class="bt-it-r">' + esc(x.id) + "<br>" + (x.pre === "H" ? "Hebrew" : "Greek") + "</div></button>").join("") + "</div>"
          : T.empty(T.IC.search, "No words found", "Try a simpler English word.");
        res.querySelectorAll("[data-i]").forEach(b => b.onclick = () => openWord(r.hits[+b.dataset.i]));
      } catch (e) { if (my === tk) res.innerHTML = '<p class="bt-muted">The dictionaries couldn\'t open (' + esc(e.message) + ").</p>"; }
    };
    let t; inp.oninput = () => { q = inp.value; clearTimeout(t); t = setTimeout(run, 200); };
    T.wireSeg(box, (k, v) => { if (k === "lang") { lang = v; run(); } });
    run();
  }
  function openWord(x) {
    T.screen({ id: "lex-word", title: x.id + " \u00b7 " + x.xl, render(body) {
      body.innerHTML = '<div class="bt-wrap bt-lexword"></div>';
      const el = body.querySelector(".bt-lexword"), ST = window.BibleyStudyTools;
      if (ST && ST.wordCard) { ST.wordCard(el, x.pre, x.n, ""); el.addEventListener("click", e => { const b = e.target.closest(".st8-ref"); if (b) setTimeout(() => T.closeAll(), 0); }, true); }
      else el.innerHTML = '<div class="fx-card"><p class="bt-big">' + esc(x.w) + "</p><p>" + esc(x.def) + "</p><p class=\"bt-muted\">KJV: " + esc(x.kjv) + "</p></div>";
    } });
  }

  /* ---------- Alphabet ---------- */
  const now = () => Date.now();
  function due(langId) {
    const S = SCHED(), t = now(), mine = LETTERS.filter(l => l.lang === langId);
    const have = mine.map(l => ({ l, c: cards.get(l.id) })), dueList = have.filter(x => x.c && S && S.isDueToday(x.c, t));
    const learnedToday = cards.list().filter(c => c.id.slice(0, 2) === langId && c.firstDay === T.dates.dayStr()).length;
    const fresh = have.filter(x => !x.c).slice(0, Math.max(0, NEW_PER_DAY - learnedToday));
    return { dueList, fresh, seen: have.filter(x => x.c).length, total: mine.length, mastered: have.filter(x => x.c && S && S.kind(x.c) === "mastered").length };
  }
  function alpha(box) {
    const d = due(alang), n = d.dueList.length + d.fresh.length, list = LETTERS.filter(l => l.lang === alang);
    box.innerHTML = T.seg("alang", alang, [["he", "Hebrew"], ["gr", "Greek"]]) +
      '<div class="fx-card"><div class="bt-card-h"><div class="fx-eyebrow">' + T.IC.sparkle + 'Practice</div><span class="bt-pill">' + d.seen + " of " + d.total + " learned</span></div>" +
      '<p class="bt-big">' + (n ? n + " letter" + (n === 1 ? "" : "s") + " to practice" : "All caught up for today") + "</p>" +
      '<p class="bt-muted" style="margin:0 0 10px">' + (alang === "he" ? "Hebrew reads right to left." : "Greek shows capital and small letters.") + " New letters come " + NEW_PER_DAY + " a day; each comes back just before you'd forget it.</p>" +
      '<button type="button" class="fx-btn small primary" data-a="quiz"' + (n ? "" : " disabled") + ">Start the quiz</button></div>" +
      '<div class="bt-alpha' + (alang === "he" ? " he" : "") + '">' + list.map(l => { const c = cards.get(l.id), k = c && SCHED() ? SCHED().kind(c) : "";
        return '<button type="button" class="bt-letter ' + k + '" data-id="' + l.id + '" aria-label="' + esc(l.name) + '"><span class="ch" lang="' + (alang === "he" ? "he" : "el") + '">' + l.ch + (l.fin ? ' <small>' + l.fin + "</small>" : "") + "</span><b>" + esc(l.name) + "</b><i>" + esc(l.sound) + "</i></button>"; }).join("") + "</div>" +
      '<p class="bt-credit">Number values are the traditional ones used for counting in Hebrew and Greek.</p>';
    T.wireSeg(box, (k, v) => { if (k === "alang") { alang = v; alpha(box); } });
    box.querySelector('[data-a="quiz"]').onclick = () => quiz(alang, () => alpha(box));
    box.querySelectorAll("[data-id]").forEach(b => b.onclick = () => letterSheet(LETTERS.find(l => l.id === b.dataset.id)));
  }
  function say(text) { try { const u = new SpeechSynthesisUtterance(text); u.rate = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} }
  function letterSheet(l) {
    FX.ui.openSheet("alpha-letter", l.name, body => {
      body.innerHTML = '<div class="bt-letterbig" lang="' + (l.lang === "he" ? "he" : "el") + '">' + l.ch + (l.fin ? ' <small title="Final form">' + l.fin + "</small>" : "") + '</div><div class="bt-tiles" style="grid-template-columns:repeat(3,1fr)"><div class="bt-tile"><b style="font-size:18px">' + esc(l.name) + '</b><span>Name</span></div><div class="bt-tile"><b style="font-size:18px">' + esc(l.sound) + '</b><span>Sound</span></div><div class="bt-tile"><b style="font-size:18px">' + l.val + "</b><span>Number</span></div></div>" +
        (l.fin ? '<p class="bt-muted">At the end of a word ' + esc(l.name) + " is written " + l.fin + ".</p>" : "") + '<div class="bt-row" style="margin-top:10px"><button type="button" class="fx-btn small" data-a="say">Hear the name</button></div>';
      body.querySelector('[data-a="say"]').onclick = () => say(l.name);
    });
  }
  function quiz(langId, done) {
    const d = due(langId);
    const queue = d.dueList.map(x => x.l).concat(d.fresh.map(x => x.l));
    if (!queue.length) return;
    const pool = LETTERS.filter(l => l.lang === langId);
    let i = 0, right = 0;
    T.screen({ id: "alpha-quiz", title: (langId === "he" ? "Hebrew" : "Greek") + " quiz", onClose: () => done && done(), render(body) {
      const next = () => {
        if (i >= queue.length) { body.innerHTML = '<div class="bt-wrap">' + T.empty(T.IC.check, "Well done", right + " of " + queue.length + " right. Your letters will come back when they're due.") + '<div class="bt-row"><button type="button" class="fx-btn primary" data-a="end">Done</button></div></div>'; body.querySelector('[data-a="end"]').onclick = () => T.back(); return; }
        const l = queue[i], rev = Math.random() < 0.35;   // letter -> name, or name -> letter
        const opts = [l].concat(pool.filter(x => x !== l).sort(() => Math.random() - 0.5).slice(0, 3)).sort(() => Math.random() - 0.5);
        body.innerHTML = '<div class="bt-wrap bt-quiz"><div class="bt-muted">' + (i + 1) + " of " + queue.length + '</div><div class="bt-bar" style="margin:6px 0 18px"><i style="width:' + Math.round(i / queue.length * 100) + '%"></i></div>' +
          (rev ? '<p class="bt-muted">Which letter is</p><div class="bt-letterbig" style="font-size:34px">' + esc(l.name) + "</div>" : '<p class="bt-muted">What is this letter called?</p><div class="bt-letterbig" lang="' + (langId === "he" ? "he" : "el") + '">' + l.ch + "</div>") +
          '<div class="bt-qopts">' + opts.map((o, k) => '<button type="button" class="fx-btn" data-k="' + k + '"' + (rev ? ' lang="' + (langId === "he" ? "he" : "el") + '" style="font-size:28px"' : "") + ">" + (rev ? o.ch : esc(o.name)) + "</button>").join("") + '</div><div class="bt-qfb" aria-live="polite"></div></div>';
        body.querySelectorAll("[data-k]").forEach(b => b.onclick = () => {
          const ok = opts[+b.dataset.k] === l; if (ok) right++;
          body.querySelectorAll("[data-k]").forEach(x => { x.disabled = true; if (opts[+x.dataset.k] === l) x.classList.add("primary"); });
          if (!ok) b.style.borderColor = "#d0573f";
          const S = SCHED(), t = now(), prev = cards.get(l.id), c0 = prev || Object.assign(S ? S.fresh(t, l.id) : { id: l.id }, { firstDay: T.dates.dayStr() });
          const g = S ? S.grade(c0, ok ? 3 : 1, t) : c0; cards.put(Object.assign(g, { id: l.id, firstDay: c0.firstDay }));
          const fb = body.querySelector(".bt-qfb"); fb.innerHTML = '<p class="bt-big" style="font-size:17px">' + (ok ? "Right! " : "It's ") + esc(l.name) + " \u00b7 " + esc(l.sound) + '</p><button type="button" class="fx-btn primary block" data-a="next">Next</button>';
          fb.querySelector('[data-a="next"]').onclick = () => { i++; if (!ok && queue.length < 60) queue.push(l); next(); };
        });
      };
      next();
    } });
  }

  T.addMenu({ k: "lexicon", ic: T.IC.lang, label: "Hebrew & Greek", go: () => open() });
  window.BibleyLexicon = { open, openWord, LETTERS, due, quiz };
})();
