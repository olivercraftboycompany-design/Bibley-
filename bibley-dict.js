/* bibley-dict.js - Bibley 10.0 (2026-12-05): Bible dictionary (window.BibleyDict).
   About 4,000 entries on the people, places, customs and words of the Bible, from Easton's Bible Dictionary (1897,
   public domain), with its verse links (entries as linked by the Theographic Bible Metadata project, CC BY-SA 4.0).
   Open it from More > Bible dictionary, or type a word in Search: matching entries show above the verse results.
   Every verse reference in an entry opens the verse. People in the family tree link to it.
   Data: ed-index.json (titles, ~66 KB) and ed-1..5.json (the entries), loaded only when used and searched in
   bibley-ten-worker.js so the app never stalls. Nothing is stored. ASCII only in this file. */
(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  const esc = T.esc;
  const OSIS = ["Gen", "Exod", "Lev", "Num", "Deut", "Josh", "Judg", "Ruth", "1Sam", "2Sam", "1Kgs", "2Kgs", "1Chr", "2Chr", "Ezra", "Neh", "Esth", "Job", "Ps", "Prov", "Eccl", "Song", "Isa", "Jer", "Lam", "Ezek", "Dan", "Hos", "Joel", "Amos", "Obad", "Jonah", "Mic", "Nah", "Hab", "Zeph", "Hag", "Zech", "Mal",
    "Matt", "Mark", "Luke", "John", "Acts", "Rom", "1Cor", "2Cor", "Gal", "Eph", "Phil", "Col", "1Thess", "2Thess", "1Tim", "2Tim", "Titus", "Phlm", "Heb", "Jas", "1Pet", "2Pet", "1John", "2John", "3John", "Jude", "Rev"];
  const osisIdx = {}; OSIS.forEach((o, i) => osisIdx[o] = i);
  let q = "", full = false, letter = "", tk = 0;

  // entry text -> HTML: [[label|Book.c.v]] become verse links, paragraphs kept
  function bodyHtml(t) {
    return String(t).split("\n").filter(Boolean).map(par => {
      let out = "", i = 0; const rx = /\[\[([^\]|]+)\|([A-Za-z0-9]+)\.(\d+)\.(\d+)\]\]/g; let m;
      while ((m = rx.exec(par))) { out += esc(par.slice(i, m.index)); const b = osisIdx[m[2]];
        out += b != null ? '<a href="#" class="bt-ref" data-ref="' + b + "," + m[3] + "," + m[4] + "," + m[4] + '">' + esc(m[1]) + "</a>" : esc(m[1]); i = m.index + m[0].length; }
      return "<p>" + out + esc(par.slice(i)) + "</p>";
    }).join("");
  }

  function open(term) {
    if (term) { openEntry(term); return; }
    T.screen({ id: "dict", title: "Bible dictionary", render: listView });
  }
  function listView(body, scr) {
    body.innerHTML = '<div class="bt-wrap"><div class="bt-search">' + T.IC.search + '<input type="search" placeholder="Search: Abraham, ark, Pharisees, Bethlehem" aria-label="Search the Bible dictionary" value="' + esc(q) + '" enterkeyhint="search"></div>' +
      '<div class="bt-chips bt-letters">' + "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map(L => '<button type="button" class="bt-chip' + (letter === L ? " on" : "") + '" data-l="' + L + '">' + L + "</button>").join("") + "</div>" +
      '<label class="bt-muted" style="display:flex;gap:8px;align-items:center;margin:0 2px 10px"><input type="checkbox" data-a="full"' + (full ? " checked" : "") + "> Also search inside the entries</label>" +
      '<div class="bt-dres" aria-live="polite"></div><p class="bt-credit">Easton\'s Bible Dictionary (1897, public domain). Verse links from Theographic Bible Metadata (CC BY-SA 4.0).</p></div>';
    const inp = body.querySelector("input[type=search]"), res = body.querySelector(".bt-dres");
    const run = async () => {
      const my = ++tk, text = letter && !q.trim() ? letter : q.trim();
      if (!text) { res.innerHTML = T.empty(T.IC.dict, "Look up a word", "People, places, customs and words of the Bible, with the verses that mention them."); return; }
      res.innerHTML = '<p class="bt-muted">Searching\u2026</p>';
      try {
        let r = await T.work("dict.search", { q: text, full: full && !(letter && !q.trim()) });
        if (my !== tk) return;
        let hits = r.hits; if (letter && !q.trim()) hits = hits.filter(x => x.t.toUpperCase().startsWith(letter));
        res.innerHTML = hits.length ? '<div class="bt-list">' + hits.map((x, i) => '<button type="button" class="bt-item" data-i="' + i + '"><div class="bt-it-b"><b>' + esc(x.t) + "</b>" + (x.inText ? "<small>Mentioned in this entry</small>" : "") + '</div><div class="bt-it-r">' + (x.k & 1 ? "Person" : x.k & 2 ? "Place" : "") + "</div></button>").join("") + "</div>"
          : T.empty(T.IC.search, "No entries found", full ? "Try a shorter word." : "Try \u201cAlso search inside the entries\u201d.");
        res.querySelectorAll("[data-i]").forEach(b => b.onclick = () => openEntry(hits[+b.dataset.i].t));
      } catch (e) { if (my === tk) res.innerHTML = '<p class="bt-muted">The dictionary couldn\'t open (' + esc(e.message) + "). It needs to download once while you're online.</p>"; }
    };
    let t; inp.oninput = () => { q = inp.value; letter = ""; body.querySelectorAll("[data-l]").forEach(b => b.classList.remove("on")); clearTimeout(t); t = setTimeout(run, 180); };
    body.querySelectorAll("[data-l]").forEach(b => b.onclick = () => { letter = letter === b.dataset.l ? "" : b.dataset.l; q = ""; inp.value = ""; body.querySelectorAll("[data-l]").forEach(x => x.classList.toggle("on", x.dataset.l === letter)); run(); });
    body.querySelector('[data-a="full"]').onchange = e => { full = e.target.checked; run(); };
    run();
  }
  function openEntry(term) {
    T.screen({ id: "dict-entry", title: term, render(body, scr) {
      body.innerHTML = '<div class="bt-wrap"><p class="bt-muted">Opening\u2026</p></div>';
      T.work("dict.entry", { t: term }).then(e => {
        if (!e) { body.innerHTML = '<div class="bt-wrap">' + T.empty(T.IC.dict, "Not in the dictionary", term) + "</div>"; return; }
        scr.title(e.t);
        const inTree = window.BibleyFamily && window.BibleyFamily.find(e.t);
        body.innerHTML = '<div class="bt-wrap bt-dentry"><h2 class="bt-big" style="font-size:26px;margin-top:0">' + esc(e.t) + "</h2>" +
          (e.k ? '<div class="bt-row" style="margin-bottom:8px">' + (e.k & 1 ? '<span class="bt-pill">Person</span>' : "") + (e.k & 2 ? '<span class="bt-pill">Place</span>' : "") + "</div>" : "") +
          '<div class="bt-dtext">' + bodyHtml(e.body) + "</div>" +
          (inTree ? '<button type="button" class="fx-btn small" data-a="tree">' + T.IC.tree + "See " + esc(e.t) + " in the family tree</button>" : "") +
          '<p class="bt-credit">Easton\'s Bible Dictionary (1897).</p></div>';
        T.wireRefs(body);
        const tb = body.querySelector('[data-a="tree"]'); if (tb) tb.onclick = () => window.BibleyFamily.open(inTree.id);
      }).catch(err => { body.innerHTML = '<div class="bt-wrap"><p class="bt-muted">Couldn\'t open this entry (' + esc(err.message) + ").</p></div>"; });
    } });
  }

  // Search screen: dictionary entries for the word you typed
  function hookSearch() {
    const ss = document.getElementById("scriptureSearch"), bodyEl = document.querySelector(".bn-search .bn-sbody");
    if (!ss || !bodyEl || ss.dataset.btDict) return; ss.dataset.btDict = "1";
    const box = document.createElement("div"); box.className = "bt-dhint"; bodyEl.insertBefore(box, bodyEl.firstChild);
    let t, my = 0;
    ss.addEventListener("input", () => { clearTimeout(t); t = setTimeout(async () => {
      const v = ss.value.trim(), me = ++my; if (v.length < 3 || /\d/.test(v)) { box.innerHTML = ""; return; }
      try { const r = await T.work("dict.search", { q: v }); if (me !== my) return; const hits = r.hits.filter(x => x.s <= 1).slice(0, 3);
        box.innerHTML = hits.length ? '<div class="bt-gl" style="margin-top:4px">Bible dictionary</div><div class="bt-chips" style="flex-wrap:wrap">' + hits.map((x, i) => '<button type="button" class="bt-chip" data-i="' + i + '">' + T.IC.dict.replace(/width="20" height="20"/, 'width="14" height="14"') + esc(x.t) + "</button>").join("") + "</div>" : "";
        box.querySelectorAll("[data-i]").forEach(b => b.onclick = () => openEntry(hits[+b.dataset.i].t));
      } catch (e) { box.innerHTML = ""; }
    }, 260); });
  }
  setTimeout(hookSearch, 1200);

  T.addMenu({ k: "dict", ic: T.IC.dict, label: "Bible dictionary", go: () => open() });
  window.BibleyDict = { open, openEntry, bodyHtml, OSIS };
})();
