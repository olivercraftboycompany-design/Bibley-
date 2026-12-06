/* bibley-family.js - Bibley 10.0 (2026-12-05): family tree from Adam to Jesus (window.BibleyFamily).
   More > Family tree. An interactive tree drawn as SVG: drag to move, pinch / mouse wheel / + and - to zoom, Fit to see
   it all, Find to jump to a person. Tap a person for the verses that name them (each opens the verse), their parents
   and children, and their Bible dictionary entry.
   The line follows the Bible's own genealogies: Genesis 5 and 11 (Adam to Abraham), Genesis 21-38 and Ruth 4 / 1
   Chronicles 2 (Abraham to David), Matthew 1 (David through Solomon to Joseph, the husband of Mary) and Luke 3 (David
   through Nathan to Heli; Luke 3:23 "as was supposed, the son of Joseph"). Luke 3:36 adds Cainan between Arphaxad and
   Shelah, and Luke 3:33 names Admin and Arni where Ruth and Matthew have Ram; both are noted on the person.
   Names follow the Berean Standard Bible spelling. Written for Bibley from the Bible text; nothing is downloaded.
   ASCII only in this file. */
(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  const esc = T.esc;
  // [id, name, parent id, verses ("; " between references), note, kind] kind: m = main line, b = branch, w = Matthew's women
  const P = [
    ["adam", "Adam", "", "Gen 2:7; Gen 5:1-5; Luke 3:38", "The first man, made by God from the dust of the ground."],
    ["cain", "Cain", "adam", "Gen 4:1-17", "Adam and Eve's firstborn.", "b"], ["abel", "Abel", "adam", "Gen 4:2-8; Heb 11:4", "Offered a pleasing sacrifice; killed by Cain.", "b"],
    ["seth", "Seth", "adam", "Gen 4:25; Gen 5:3-8", "Born after Abel's death: \"God has appointed me another son.\""],
    ["enosh", "Enosh", "seth", "Gen 4:26; Gen 5:6-11", "In his days people began to call on the name of the LORD."],
    ["kenan", "Kenan", "enosh", "Gen 5:9-14", "Luke 3:37 spells it Cainan."], ["mahalalel", "Mahalalel", "kenan", "Gen 5:12-17"], ["jared", "Jared", "mahalalel", "Gen 5:15-20"],
    ["enoch", "Enoch", "jared", "Gen 5:18-24; Heb 11:5; Jude 1:14", "Walked with God, and God took him."], ["methuselah", "Methuselah", "enoch", "Gen 5:21-27", "Lived 969 years, the longest life recorded in the Bible."],
    ["lamech", "Lamech", "methuselah", "Gen 5:25-31", "Named Noah, saying he would bring comfort."],
    ["noah", "Noah", "lamech", "Gen 5:28-32; Gen 6:9-9:29; Heb 11:7", "Built the ark; God's covenant with every living creature."],
    ["ham", "Ham", "noah", "Gen 5:32; Gen 10:6-20", "", "b"], ["japheth", "Japheth", "noah", "Gen 5:32; Gen 10:2-5", "", "b"],
    ["shem", "Shem", "noah", "Gen 5:32; Gen 11:10-11", "Ancestor of the Semitic peoples."], ["arphaxad", "Arphaxad", "shem", "Gen 11:10-13"],
    ["cainan2", "Cainan", "arphaxad", "Luke 3:36", "Named in Luke 3:36 (and the Greek Old Testament); Genesis 11 goes from Arphaxad straight to Shelah."],
    ["shelah", "Shelah", "cainan2", "Gen 11:12-15"], ["eber", "Eber", "shelah", "Gen 11:14-17", "Ancestor of the Hebrews."], ["peleg", "Peleg", "eber", "Gen 10:25; Gen 11:16-19", "In his days the earth was divided."],
    ["reu", "Reu", "peleg", "Gen 11:18-21"], ["serug", "Serug", "reu", "Gen 11:20-23"], ["nahor", "Nahor", "serug", "Gen 11:22-25"], ["terah", "Terah", "nahor", "Gen 11:24-32", "Left Ur of the Chaldeans for Haran."],
    ["nahor2", "Nahor", "terah", "Gen 11:26-29; Gen 22:20-23", "Abraham's brother, grandfather of Rebekah.", "b"], ["haran", "Haran", "terah", "Gen 11:26-28", "Father of Lot.", "b"],
    ["abraham", "Abraham", "terah", "Gen 11:26; Gen 12:1-3; Gen 17:5; Rom 4:16; Heb 11:8-12", "Called by God; the father of many nations. Married to Sarah."],
    ["ishmael", "Ishmael", "abraham", "Gen 16:15; Gen 21:13-21", "Son of Abraham and Hagar.", "b"],
    ["isaac", "Isaac", "abraham", "Gen 21:1-7; Gen 22:1-19; Matt 1:2", "The son of the promise, born to Sarah. Married to Rebekah."],
    ["esau", "Esau", "isaac", "Gen 25:25-34; Gen 33:1-4", "Jacob's twin; father of Edom.", "b"],
    ["jacob", "Jacob", "isaac", "Gen 25:26; Gen 28:10-22; Gen 32:28; Matt 1:2", "Renamed Israel; father of the twelve tribes."],
    ["reuben", "Reuben", "jacob", "Gen 29:32; Gen 35:23", "", "b"], ["simeon", "Simeon", "jacob", "Gen 29:33; Gen 35:23", "", "b"], ["levi", "Levi", "jacob", "Gen 29:34; Gen 35:23", "Ancestor of the priests.", "b"],
    ["judah", "Judah", "jacob", "Gen 29:35; Gen 49:8-10; Matt 1:2-3", "\"The scepter will not depart from Judah.\" Father of Perez and Zerah by Tamar."],
    ["dan", "Dan", "jacob", "Gen 30:6; Gen 35:25", "", "b"], ["naphtali", "Naphtali", "jacob", "Gen 30:8; Gen 35:25", "", "b"], ["gad", "Gad", "jacob", "Gen 30:11; Gen 35:26", "", "b"], ["asher", "Asher", "jacob", "Gen 30:13; Gen 35:26", "", "b"],
    ["issachar", "Issachar", "jacob", "Gen 30:18; Gen 35:23", "", "b"], ["zebulun", "Zebulun", "jacob", "Gen 30:20; Gen 35:23", "", "b"], ["joseph0", "Joseph", "jacob", "Gen 30:24; Gen 37:1-36; Gen 45:1-15", "Sold into Egypt; saved his family in the famine.", "b"], ["benjamin", "Benjamin", "jacob", "Gen 35:18; Gen 35:24", "", "b"],
    ["zerah", "Zerah", "judah", "Gen 38:30; Matt 1:3", "Perez's twin.", "b"],
    ["perez", "Perez", "judah", "Gen 38:29; Ruth 4:18; Matt 1:3", "Son of Judah and Tamar (Matthew 1:3)."], ["hezron", "Hezron", "perez", "Ruth 4:18-19; 1 Chr 2:5; Matt 1:3"],
    ["ram", "Ram", "hezron", "Ruth 4:19; 1 Chr 2:9-10; Matt 1:3-4", "Luke 3:33 has Admin and Arni at this point in the line."], ["amminadab", "Amminadab", "ram", "Ruth 4:19-20; Num 1:7; Matt 1:4"],
    ["nahshon", "Nahshon", "amminadab", "Num 2:3; Ruth 4:20; Matt 1:4", "Leader of the tribe of Judah in the wilderness."], ["salmon", "Salmon", "nahshon", "Ruth 4:20-21; Matt 1:4-5", "Father of Boaz by Rahab (Matthew 1:5). Luke 3:32 spells it Sala."],
    ["boaz", "Boaz", "salmon", "Ruth 2:1; Ruth 4:13; Matt 1:5", "The kinsman-redeemer who married Ruth the Moabitess."], ["obed", "Obed", "boaz", "Ruth 4:13-17; Matt 1:5", "Son of Boaz and Ruth."],
    ["jesse", "Jesse", "obed", "Ruth 4:22; 1 Sam 16:1-13; Isa 11:1; Matt 1:5-6", "\"A shoot will spring up from the stump of Jesse.\""],
    ["david", "David", "jesse", "1 Sam 16:13; 2 Sam 7:12-16; Ps 23:1; Matt 1:6; Luke 3:31", "The shepherd king; God promised him a forever throne."],
    // Matthew 1: the royal line through Solomon
    ["solomon", "Solomon", "david", "2 Sam 12:24; 1 Kgs 3:5-14; Matt 1:6-7", "Son of David and Bathsheba (\"Uriah's wife\", Matthew 1:6); built the temple."], ["rehoboam", "Rehoboam", "solomon", "1 Kgs 12:1-24; Matt 1:7"],
    ["abijah", "Abijah", "rehoboam", "2 Chr 13:1-22; Matt 1:7"], ["asa", "Asa", "abijah", "1 Kgs 15:9-24; Matt 1:7-8"], ["jehoshaphat", "Jehoshaphat", "asa", "1 Kgs 22:41-50; Matt 1:8"],
    ["joram", "Joram", "jehoshaphat", "2 Kgs 8:16-24; Matt 1:8", "Matthew moves from Joram to Uzziah, leaving out three kings (2 Kings 8-14)."], ["uzziah", "Uzziah", "joram", "2 Chr 26:1-23; Isa 6:1; Matt 1:8-9"],
    ["jotham", "Jotham", "uzziah", "2 Kgs 15:32-38; Matt 1:9"], ["ahaz", "Ahaz", "jotham", "2 Kgs 16:1-20; Isa 7:10-14; Matt 1:9"], ["hezekiah", "Hezekiah", "ahaz", "2 Kgs 18:1-8; Isa 38:1-8; Matt 1:9-10"],
    ["manasseh", "Manasseh", "hezekiah", "2 Kgs 21:1-18; 2 Chr 33:10-13; Matt 1:10"], ["amon", "Amon", "manasseh", "2 Kgs 21:19-26; Matt 1:10"], ["josiah", "Josiah", "amon", "2 Kgs 22:1-23:30; Matt 1:10-11"],
    ["jeconiah", "Jeconiah", "josiah", "2 Kgs 24:8-17; Jer 22:24-30; Matt 1:11-12", "King when Judah went into exile in Babylon."], ["shealtiel", "Shealtiel", "jeconiah", "1 Chr 3:17; Ezra 3:2; Matt 1:12"],
    ["zerubbabel", "Zerubbabel", "shealtiel", "Ezra 3:2-8; Hag 2:23; Matt 1:12-13", "Led the return from exile and rebuilt the temple."], ["abiud", "Abiud", "zerubbabel", "Matt 1:13"],
    ["eliakim", "Eliakim", "abiud", "Matt 1:13"], ["azor", "Azor", "eliakim", "Matt 1:13-14"], ["zadok", "Zadok", "azor", "Matt 1:14"], ["achim", "Achim", "zadok", "Matt 1:14"], ["eliud", "Eliud", "achim", "Matt 1:14-15"],
    ["eleazar", "Eleazar", "eliud", "Matt 1:15"], ["matthan", "Matthan", "eleazar", "Matt 1:15"], ["jacobm", "Jacob", "matthan", "Matt 1:15-16", "Father of Joseph (Matthew 1:16)."],
    ["joseph", "Joseph", "jacobm", "Matt 1:16-25; Matt 2:13-23; Luke 2:4", "The husband of Mary; a righteous man who obeyed God's dream."],
    ["jesus", "Jesus", "joseph", "Matt 1:16; Matt 1:21-23; Luke 1:31-35; Luke 3:23; John 1:14", "Born of the virgin Mary; called Christ. \"He will save His people from their sins.\"", "j"],
    // Luke 3: through Nathan
    ["nathan", "Nathan", "david", "2 Sam 5:14; 1 Chr 3:5; Luke 3:31", "Son of David and Bathsheba; Luke traces the line through him.", "l"]
  ];
  const LUKE = ["Mattatha", "Menna", "Melea", "Eliakim", "Jonam", "Joseph", "Judah", "Simeon", "Levi", "Matthat", "Jorim", "Eliezer", "Joshua", "Er", "Elmadam", "Cosam", "Addi", "Melchi", "Neri", "Shealtiel", "Zerubbabel", "Rhesa",
    "Joanan", "Joda", "Josech", "Semein", "Mattathias", "Maath", "Naggai", "Esli", "Nahum", "Amos", "Mattathias", "Joseph", "Jannai", "Melchi", "Levi", "Matthat", "Heli"];
  const LUKE_V = [31, 31, 31, 30, 30, 30, 30, 30, 29, 29, 29, 29, 29, 28, 28, 28, 28, 28, 27, 27, 27, 27, 27, 26, 26, 26, 26, 26, 25, 25, 25, 25, 25, 24, 24, 24, 24, 24, 23];
  let parent = "nathan";
  LUKE.forEach((n, i) => { const id = "lk" + i; P.push([id, n, parent, "Luke 3:" + LUKE_V[i], i === 19 ? "Luke's Shealtiel and Zerubbabel may be the same men as in Matthew 1:12, or others with the same names." : i === LUKE.length - 1 ? "Luke 3:23: Jesus \"was regarded as the son of Joseph, the son of Heli.\" Many read Luke as Mary's line (Heli as her father), others as Joseph's legal line." : "", "l"]); parent = id; });
  P.push(["lkjoseph", "Joseph", parent, "Luke 3:23", "Luke 3:23 \"as was supposed\": the same Joseph, the husband of Mary.", "l"]);
  P.push(["mary", "Mary", "", "Luke 1:26-38; Matt 1:16-18; Luke 2:5-7", "The virgin who bore Jesus; betrothed to Joseph.", "w"]);

  const byId = {}; P.forEach(p => byId[p[0]] = { id: p[0], name: p[1], parent: p[2], refs: p[3] ? p[3].split("; ") : [], note: p[4] || "", kind: p[5] || "m", kids: [] });
  Object.values(byId).forEach(n => { if (n.parent && byId[n.parent]) byId[n.parent].kids.push(n); });
  // main line children first (the line to Jesus in the middle), branches to the sides
  Object.values(byId).forEach(n => n.kids.sort((a, b) => (a.kind === "b") - (b.kind === "b")));

  /* ---------- layout: a tidy top-down tree ---------- */
  const NW = 112, NH = 40, GX = 14, GY = 34;
  let laidOut = null;
  function layout() {
    if (laidOut) return laidOut;
    let nextX = 0; const pos = {};
    const place = (n, d) => {
      if (!n.kids.length) { pos[n.id] = { x: nextX, y: d }; nextX += NW + GX; return; }
      n.kids.forEach(k => place(k, d + 1));
      pos[n.id] = { x: pos[n.kids[0].id].x, y: d };   // straight down the line: a parent sits over its first (main-line) child
    };
    place(byId.adam, 0);
    // Mary beside Joseph; Luke's Joseph links to Jesus with a dashed line
    // Jesus at the bottom, below both lines (Luke's is longer); Mary beside Joseph on the left
    pos.jesus.y = Math.max(pos.joseph.y, pos.lkjoseph.y) + 1;
    Object.keys(pos).forEach(k => pos[k].x += NW + GX);
    pos.mary = { x: pos.joseph.x - NW - GX, y: pos.joseph.y };
    let W = 0, H = 0; Object.keys(pos).forEach(k => { pos[k].px = pos[k].x + 20; pos[k].py = pos[k].y * (NH + GY) + 20; W = Math.max(W, pos[k].px + NW + 20); H = Math.max(H, pos[k].py + NH + 20); });
    return (laidOut = { pos, W, H });
  }
  function svg() {
    const { pos, W, H } = layout(); let edges = "", nodes = "";
    Object.values(byId).forEach(n => { const p = pos[n.id]; if (!p) return;
      if (n.parent && pos[n.parent]) { const a = pos[n.parent], x1 = a.px + NW / 2, y1 = a.py + NH, x2 = p.px + NW / 2, y2 = p.py, my = (y1 + y2) / 2;
        edges += '<path class="e' + (n.kind === "b" ? " b" : "") + '" d="M' + x1 + " " + y1 + "V" + my + "H" + x2 + "V" + y2 + '"/>'; }
      nodes += '<g class="n k-' + n.kind + '" data-id="' + n.id + '" transform="translate(' + p.px + " " + p.py + ')" tabindex="0" role="button" aria-label="' + esc(n.name) + '"><rect width="' + NW + '" height="' + NH + '" rx="11"/><text x="' + NW / 2 + '" y="' + (NH / 2 + 5) + '" text-anchor="middle">' + esc(n.name) + "</text></g>"; });
    const j = pos.lkjoseph, js = pos.jesus, jo = pos.joseph, m = pos.mary;
    edges += '<path class="e d" d="M' + (j.px + NW / 2) + " " + (j.py + NH) + "V" + (js.py + NH / 2) + "H" + (js.px + NW) + '"/>';
    edges += '<path class="e w" d="M' + (m.px + NW) + " " + (m.py + NH / 2) + "H" + jo.px + '"/><path class="e w" d="M' + (m.px + NW / 2) + " " + (m.py + NH) + "V" + (js.py + NH / 2) + "H" + js.px + '"/>';
    return '<svg class="bt-ftree" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" xmlns="http://www.w3.org/2000/svg">' + edges + nodes + "</svg>";
  }

  /* ---------- the screen: pan + zoom ---------- */
  function open(focusId) {
    T.screen({ id: "family", title: "Family tree", cls: "bt-fam", actions: [{ ic: T.IC.search, label: "Find a person", act: () => find() }], render(body, scr) {
      body.innerHTML = '<div class="bt-fview"><div class="bt-fcanvas">' + svg() + '</div><div class="bt-fctl"><button type="button" class="bt-hb" data-z="in" aria-label="Zoom in">' + T.IC.plus + '</button><button type="button" class="bt-hb" data-z="out" aria-label="Zoom out"><svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 12h14"/></svg></button><button type="button" class="bt-hb" data-z="fit" aria-label="Fit the whole tree">Fit</button></div>' +
        '<div class="bt-flegend"><span><i class="m"></i>Line to Jesus</span><span><i class="l"></i>Luke 3 (through Nathan)</span><span><i class="b"></i>Brothers</span></div></div>';
      const view = body.querySelector(".bt-fview"), cv = body.querySelector(".bt-fcanvas"), { W, H, pos } = layout();
      let s = 1, tx = 0, ty = 0;
      const apply = () => { cv.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + s + ")"; };
      const clamp = () => { const vw = view.clientWidth, vh = view.clientHeight; tx = Math.min(vw * 0.5, Math.max(vw * 0.5 - W * s, tx)); ty = Math.min(vh * 0.5, Math.max(vh * 0.5 - H * s, ty)); };
      const zoomAt = (f, cx, cy) => { const ns = Math.max(0.12, Math.min(2.5, s * f)); tx = cx - (cx - tx) * (ns / s); ty = cy - (cy - ty) * (ns / s); s = ns; clamp(); apply(); };
      const center = id => { const p = pos[id]; if (!p) return; s = Math.max(s, 0.9); tx = view.clientWidth / 2 - (p.px + NW / 2) * s; ty = view.clientHeight / 3 - (p.py + NH / 2) * s; clamp(); apply(); flash(id); };
      const fit = () => { s = Math.min(view.clientWidth / W, view.clientHeight / H); tx = (view.clientWidth - W * s) / 2; ty = 10; apply(); };
      scr.center = center;
      // pointers: one finger drags, two pinch
      const pts = new Map(); let last = null, moved = 0, pinch = null, downG = null;
      view.addEventListener("pointerdown", e => { downG = e.target.closest ? e.target.closest("g.n") : null; if (e.target.closest && e.target.closest("button")) return; view.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; last = { x: e.clientX, y: e.clientY };
        if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s }; } });
      view.addEventListener("pointermove", e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = view.getBoundingClientRect(); zoomAt((pinch.s * d / pinch.d) / s, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); moved = 99; return; }
        if (pts.size === 1 && last) { const dx = e.clientX - last.x, dy = e.clientY - last.y; moved += Math.abs(dx) + Math.abs(dy); tx += dx; ty += dy; last = { x: e.clientX, y: e.clientY }; clamp(); apply(); } });
      const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { if (downG && moved < 8) person(downG.dataset.id); downG = null; last = null; } };
      view.addEventListener("pointerup", up); view.addEventListener("pointercancel", e => { pts.delete(e.pointerId); pinch = null; });
      view.addEventListener("wheel", e => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
      view.addEventListener("keydown", e => { const g = e.target.closest && e.target.closest("g.n"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); person(g.dataset.id); } });
      body.querySelectorAll("[data-z]").forEach(b => b.onclick = () => { const vw = view.clientWidth / 2, vh = view.clientHeight / 2; if (b.dataset.z === "in") zoomAt(1.3, vw, vh); else if (b.dataset.z === "out") zoomAt(1 / 1.3, vw, vh); else fit(); });
      requestAnimationFrame(() => { if (focusId && pos[focusId]) center(focusId); else { s = 0.85; center("adam"); } });
    } });
  }
  function flash(id) { const g = document.querySelector('.bt-ftree g[data-id="' + id + '"]'); if (!g) return; g.classList.remove("hit"); void g.getBoundingClientRect(); g.classList.add("hit"); setTimeout(() => g.classList.remove("hit"), 1800); }
  async function find() {
    const name = await bPrompt("Type a name, for example Boaz, Josiah or Enoch.", "", { title: "Find a person", okLabel: "Find" }); if (!name) return;
    const n = findPerson(name); const scr = T.top();
    if (!n) { T.toast("\u201c" + name + "\u201d isn't in this tree"); return; }
    if (scr && scr.center) scr.center(n.id);
  }
  function findPerson(name) { const q = String(name).trim().toLowerCase(); const all = Object.values(byId); return all.find(n => n.name.toLowerCase() === q && n.kind !== "l") || all.find(n => n.name.toLowerCase() === q) || all.find(n => n.name.toLowerCase().startsWith(q)) || null; }
  function person(id) {
    const n = byId[id]; if (!n) return;
    const par = n.parent && byId[n.parent], kids = n.kids;
    FX.ui.openSheet("family-person", n.name, body => {
      body.innerHTML = (n.note ? '<p style="margin:0 2px 12px;line-height:1.55">' + esc(n.note) + "</p>" : "") +
        (par ? '<div class="bt-gl">Father</div><div class="bt-chips" style="flex-wrap:wrap"><button type="button" class="bt-chip" data-p="' + par.id + '">' + esc(par.name) + "</button></div>" : "") +
        (kids.length ? '<div class="bt-gl">Children in this tree</div><div class="bt-chips" style="flex-wrap:wrap">' + kids.map(k => '<button type="button" class="bt-chip" data-p="' + k.id + '">' + esc(k.name) + "</button>").join("") + "</div>" : "") +
        '<div class="bt-gl">Verses</div><div class="bt-chips" style="flex-wrap:wrap">' + n.refs.map((r, i) => '<button type="button" class="bt-chip" data-r="' + i + '">' + esc(r) + "</button>").join("") + "</div>" +
        (window.BibleyDict ? '<div class="bt-row" style="margin-top:12px"><button type="button" class="fx-btn small" data-a="dict">' + T.IC.dict + "Bible dictionary: " + esc(n.name) + "</button></div>" : "");
      body.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { FX.ui.closeSheet(); const s = T.top(); setTimeout(() => { if (s && s.center) s.center(b.dataset.p); person(b.dataset.p); }, 350); });
      body.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { const r = T.parseRef(n.refs[+b.dataset.r].replace(/-\d+:\d+$/, "")); if (r) T.go(r.b, r.c, r.v, r.v2); else T.toast("Couldn't open " + n.refs[+b.dataset.r]); });
      const d = body.querySelector('[data-a="dict"]'); if (d) d.onclick = () => { FX.ui.closeSheet(); setTimeout(() => window.BibleyDict.openEntry(n.name), 350); };
    });
  }

  T.addMenu({ k: "family", ic: T.IC.tree, label: "Family tree", go: () => open() });
  window.BibleyFamily = { open, find: name => findPerson(name), people: () => Object.values(byId).map(n => ({ id: n.id, name: n.name, parent: n.parent, refs: n.refs.slice() })) };
})();
