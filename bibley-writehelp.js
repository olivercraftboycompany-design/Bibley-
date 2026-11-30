/* bibley-writehelp.js - Bibley 8.4 (2026-11-30): Writing helper ("Get feedback") and Proverb maker.
   Oliver asked: "add ai writer opinion helper" and "add proverb maker to the notebook it takes verses related to
   the paragraph that you made and finds verses and makes them into a unified proverb".

   Writing helper: the Study Notebook (toolbar Feedback, More > Get feedback) and the Writings editor (Feedback)
   send the note (or the selected part) to Bibley's AI and show a sheet with: Overall (strengths), What's unclear
   or weak, Suggestions and (optional) Scripture that supports or challenges the point, with tappable refs that
   were checked against the real KJV. Chips pick the kind of feedback: General, Clarity, Theology check, Tone,
   Grammar. Suggestion-only: nothing in the text changes unless the writer taps Insert on a suggestion, which adds
   it as a callout at the end (one Undo removes it).

   Proverb maker (notebook only): takes the paragraph the caret is in (or the selected text), finds 3-6 related
   verses with the 7.5 verse finder (BibleyVerseFind.find: AI picks references, every one checked against the
   real KJV; keyword search fills in), then asks the AI for ONE short saying in the style of Proverbs (2-4 lines)
   drawing them together. The sheet shows the saying, the verse refs (tap to open), Regenerate, Copy and Insert
   into note (a quote block with the refs). Always labelled "AI-written saying inspired by these verses, not
   Scripture". Verse previews use the reader's translation when it is an offline (local JSON) Bible, else KJV.

   AI path: ask() follows Settings > AI Engine. On-Device AI selected and the model already loaded or downloaded
   on this device -> that model (BibleyLocalAI.loadModel(...).gen); it never starts a fresh model download.
   Otherwise (or if the on-device model fails) -> Cloud AI, BibleyAI.raw (Groq through Oliver's proxy, then the
   free services). Offline with no on-device model -> a clear "you're offline" message.

   Settings > Study & notes: "Writing helper" and "Proverb maker" switches (on by default).
   Stored: localStorage "bibley_write_v1" {helper, proverb}. Nothing else is stored (answers stay in memory).
   Public: window.BibleyWriteHelp = { version, prefs(), setPrefs(p), on(fn), feedback(opts), proverb(opts), ask(), icons, _test } */
(function () {
  "use strict";
  if (window.BibleyWriteHelp) return;
  var K = "bibley_write_v1", DEF = { helper: true, proverb: true };
  var MAX_FB = 6000, MAX_PARA = 1200;

  function FX() { return window.BibleyFX; }
  function C() { return window.BibleyCore; }
  function LAI() { return window.BibleyLocalAI; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(m, ms) { var f = FX(); try { if (f && f.ui && f.ui.toast) return f.ui.toast(m, ms); } catch (e) {} }
  function err(msg) { return new Error(msg); }
  var sv = function (d, s) { return '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>"; };
  var IC = {
    feedback: sv('<path d="M5 5.5h14v10H10l-4 3.5v-3.5H5z"/><path d="M9 9.5h6M9 12.5h4"/>'),
    proverb: sv('<path d="M5 4.5h9.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z"/><path d="M17.5 19.5a2 2 0 0 0 2-2V6"/><path d="M9 9h5M9 12h4"/>'),
    x: sv('<path d="M6 6l12 12M18 6L6 18"/>'), copy: sv('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h3.5"/>', 16),
    redo: sv('<path d="M19 8.5A7.5 7.5 0 1 0 19.5 15"/><path d="M19.5 4v4.5H15"/>', 16), ins: sv('<path d="M12 5v14M5 12h14"/>', 16)
  };

  /* ---------- switches ---------- */
  var subs = [];
  function prefs() { var p = {}; try { p = JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) {} var o = {}; Object.keys(DEF).forEach(function (k) { o[k] = typeof p[k] === "boolean" ? p[k] : DEF[k]; }); return o; }
  function setPrefs(patch) { var p = Object.assign(prefs(), patch || {}); try { localStorage.setItem(K, JSON.stringify(p)); } catch (e) {} subs.forEach(function (f) { try { f(p); } catch (e) {} }); return p; }

  /* ---------- AI: the engine picked in Settings > AI Engine ---------- */
  function stripThink(t) { return String(t || "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/<\/?think>/g, "").trim(); }
  async function localEngine() {
    var L = LAI(); if (!L || !L.isLocal || !L.isLocal() || !L.loadModel) return null;
    var cfg = L.getConfig ? L.getConfig() : {}, s = L.status ? L.status() : {};
    var ready = s.state === "ready" || (L.isCached ? await L.isCached(cfg.modelId).catch(function () { return false; }) : false);
    if (!ready) return null;
    return { L: L, cfg: cfg };
  }
  // ask(system, user, { maxTokens, accept, onStage }) -> { text, by, local }
  async function ask(system, user, opts) {
    opts = opts || {};
    var le = null; try { le = await localEngine(); } catch (e) { le = null; }
    if (le) {
      try {
        if (opts.onStage) opts.onStage("local");
        var e = await le.L.loadModel(null, le.cfg.modelId), raw = "";
        await e.gen([{ role: "user", content: system + "\n\n" + user }], function (d) { raw += d; });
        var t = stripThink(raw);
        if (t && (!opts.accept || opts.accept(t))) return { text: t, by: le.L.label ? le.L.label() : "On-Device AI", local: true };
      } catch (x) { try { console.warn("[Bibley Write] on-device AI failed, using Cloud AI", x); } catch (y) {} }
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw err("offline");
    var A = window.BibleyAI; if (!A || !A.raw) throw err("no-ai");
    if (opts.onStage) opts.onStage("cloud");
    var out = await A.raw(system, user, { maxTokens: opts.maxTokens || 700, accept: opts.accept });
    return { text: stripThink(out), by: "Cloud AI", local: false };
  }
  function errText(e, what) {
    var m = String(e && e.message || e || "");
    if (/offline/i.test(m)) return "You're offline. " + what + " needs the internet, or an on-device AI model that's already downloaded (Settings > AI Engine).";
    if (/no-ai/.test(m)) return "The AI isn't available here yet. Try again in a moment.";
    if (/429|busy|quota/i.test(m)) return "The AI is busy right now. Try again in a minute.";
    return "Couldn't reach the AI (" + m.slice(0, 80) + "). Try again.";
  }

  /* ---------- Markdown -> plain text for the prompt ---------- */
  function plain(md) {
    return String(md || "").replace(/^\s*```.*$/gm, "").replace(/\*\*([^*\n]+?)\*\*/g, "$1").replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\w)/g, "$1$2")
      .replace(/^#{1,3}\s+/gm, "").replace(/^\s*>\s?\[!(\w+)\]\s*/gm, "").replace(/^\s*>\s?/gm, "").replace(/^\s*(-{3,}|\*{3,}|_{3,})\s*$/gm, "")
      .replace(/^\s*[-*]\s\[[ xX]\]\s?/gm, "- ").replace(/\n{3,}/g, "\n\n").trim();
  }

  /* ---------- references: parse "John 3:16-17" and check it against the real KJV ---------- */
  function bookIndex(name) {
    var VF = window.BibleyVerseFind; if (VF && VF._test && VF._test.bookIndex) return VF._test.bookIndex(name);
    var B = C() && C().BOOKS || [], n = String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    for (var i = 0; i < B.length; i++) { var b = String(B[i][1] || "").toLowerCase().replace(/[^a-z0-9]/g, ""); if (b === n) return i; }
    return -1;
  }
  function bookName(b) { var B = C() && C().BOOKS; return B && B[b] ? B[b][1] : ""; }
  var REF_RE = /((?:[1-3]\s?)?[A-Za-z][A-Za-z .]{1,24}?)\s+(\d{1,3}):(\d{1,3})(?:\s*[-\u2013]\s*(\d{1,3}))?/;
  function parseRef(s) {
    var m = String(s || "").match(REF_RE); if (!m) return null;
    var b = bookIndex(m[1].trim()); if (b < 0) return null;
    var v1 = +m[3], v2 = m[4] ? Math.max(v1, Math.min(+m[4], v1 + 5)) : v1;
    return { b: b, c: +m[2], v1: v1, v2: v2 };
  }
  function refLabel(r) { return bookName(r.b) + " " + r.c + ":" + r.v1 + (r.v2 > r.v1 ? "-" + r.v2 : ""); }
  async function kjvCheck(r) {
    var L = LAI(); if (!L || !L.passage) return null;
    try { var vs = await L.passage(r.b, r.c, r.v1, r.v2); if (!vs.length || vs[0].v !== r.v1) return null; r.text = vs.map(function (x) { return x.text; }).join(" "); r.ref = refLabel(r); return r; } catch (e) { return null; }
  }
  // the reader's translation when it is a local JSON Bible, else KJV (same rule as the 8.0 study tools)
  function readerVersion() { var c = C(), p = c && c.panes && c.panes.a, v = p && p.version ? String(p.version) : "kjv"; return c && c.jsonBibles && c.jsonBibles[v] ? v : "kjv"; }
  async function textIn(ver, r) {
    if (ver === "kjv") return r.text;
    try { var out = []; for (var v = r.v1; v <= r.v2; v++) { var ch = await C().getChapter(ver, r.b, r.c), x = ch && ch.find(function (y) { return String(y.verse) === String(v); }); if (x) out.push(String(x.text).replace(/\u00b6\s*/g, "")); } return out.join(" ") || r.text; } catch (e) { return r.text; }
  }

  /* ---------- the sheet ---------- */
  var host = null, runId = 0, onKey = null;
  function closeSheet() {
    runId++;
    if (!host) return;
    host.classList.remove("open"); var h = host; host = null;
    if (onKey) { document.removeEventListener("keydown", onKey, true); onKey = null; }
    setTimeout(function () { h.remove(); }, 200);
  }
  function openSheet(title, icon) {
    closeSheet();
    host = document.createElement("div"); host.className = "bwh"; host.setAttribute("role", "dialog"); host.setAttribute("aria-modal", "true"); host.setAttribute("aria-label", title);
    host.innerHTML = '<div class="bwh-box"><div class="bwh-h"><span class="bwh-hi">' + icon + '</span><b>' + esc(title) + '</b><button type="button" class="bwh-x" aria-label="Close">' + IC.x + '</button></div><div class="bwh-b"></div></div>';
    document.body.appendChild(host);
    var h = host; requestAnimationFrame(function () { h.classList.add("open"); });
    h.querySelector(".bwh-x").onclick = closeSheet;
    h.addEventListener("click", function (e) { if (e.target === h) closeSheet(); });
    onKey = function (e) { if (e.key === "Escape" && host) { e.stopPropagation(); e.preventDefault(); closeSheet(); } };
    document.addEventListener("keydown", onKey, true);
    return h.querySelector(".bwh-b");
  }
  function loadingHtml(t) { return '<div class="bwh-load"><span class="bwh-spin"></span><span class="bwh-lt">' + esc(t) + "</span></div>"; }
  function jumpRef(r) {
    closeSheet();
    try { var NB = window.BibleyStudyNB; if (NB && NB.isOpen && NB.isOpen()) NB.close(); } catch (e) {}
    try { var W = window.BibleyWritings; if (W && W.isOpen && W.isOpen()) W.close(); } catch (e) {}
    setTimeout(function () { var f = FX(), vs = r.v2 > r.v1 ? Array.from({ length: r.v2 - r.v1 + 1 }, function (_, i) { return r.v1 + i; }) : null; try { if (f && f.jumpToVerse) f.jumpToVerse(r.b, r.c, r.v1, vs); else C().goTo(r.b, r.c); } catch (e) {} }, 160);
  }
  async function copy(t) {
    var ok = false; try { var f = FX(); if (f && f.ui && f.ui.copyText) ok = await f.ui.copyText(t); else { await navigator.clipboard.writeText(t); ok = true; } } catch (e) {}
    if (ok !== false) toast("Copied");
  }

  /* ================= Writing helper ================= */
  var KINDS = [["general", "General"], ["clarity", "Clarity"], ["theology", "Theology check"], ["tone", "Tone"], ["grammar", "Grammar"]];
  var FOCUS = {
    general: "Give balanced, overall feedback on the ideas, structure and clarity.",
    clarity: "Focus on clarity: places a reader could get lost, vague claims, jumps in logic, long or tangled sentences.",
    theology: "Focus on theology: check each claim against the plain teaching of the Bible, gently flag anything doubtful or overstated, and name the verses that support or challenge it. Respect that Christians differ on secondary matters; say so where relevant.",
    tone: "Focus on tone: warmth, humility, how it would land with a reader, anything that sounds preachy, harsh or unclear in intent.",
    grammar: "Focus on spelling, grammar and punctuation. Quote each problem briefly and give the fix."
  };
  var FB_SYS = "You are a kind, honest writing coach helping a Christian write a personal Bible-study note or article. You give your opinion as suggestions only; you never rewrite the whole text.\n" +
    "Answer in exactly these four sections, each label on its own line, in this order:\n" +
    "OVERALL:\n(2-3 sentences: your overall take and what is strong about it)\n" +
    "UNCLEAR:\n- (up to 3 bullets: what is unclear, weak or unsupported; quote a few words so the writer can find it)\n" +
    "SUGGESTIONS:\n- (up to 4 bullets: concrete, specific suggestions, each one sentence or two)\n" +
    "SCRIPTURE:\n- <Book> <chapter>:<verse> | supports OR challenges | (one short sentence why)\n" +
    "(up to 3 verses; use the 66-book canon, standard English book names and King James verse numbering; only references you are sure exist; write NONE if no verse fits)\n" +
    "Rules: plain text, no Markdown, no headings other than the four labels, no preamble, no closing remarks. Do not quote Bible verse text, give only references. " +
    "Do not invent Hebrew or Greek words. If the text is very short, keep the feedback short.";
  function fbUser(text, kind, title) {
    return "Kind of feedback wanted: " + (KINDS.filter(function (k) { return k[0] === kind; })[0] || KINDS[0])[1] + ". " + FOCUS[kind] + "\n\n" +
      (title ? "Title: " + title + "\n" : "") + "Text:\n<text>\n" + text + "\n</text>";
  }
  var LABELS = ["OVERALL", "UNCLEAR", "SUGGESTIONS", "SCRIPTURE"];
  function parseFeedback(raw) {
    var t = stripThink(raw).replace(/\r/g, "").replace(/\*\*/g, "").replace(/^#+\s*/gm, "");
    var re = /^\s*(OVERALL|UNCLEAR|SUGGESTIONS|SCRIPTURE)(?:\s*\([^)]*\))?\s*:\s*/gim, idx = [], m;
    while ((m = re.exec(t))) idx.push({ k: m[1].toUpperCase(), at: m.index, body: m.index + m[0].length });
    var out = { overall: "", unclear: [], suggestions: [], scripture: [], ok: false };
    idx.forEach(function (x, i) {
      var s = t.slice(x.body, i + 1 < idx.length ? idx[i + 1].at : t.length).trim();
      var items = s.split("\n").map(function (l) { return l.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s*/, "").trim(); }).filter(function (l) { return l && !/^\(?none\)?\.?$/i.test(l); });
      if (x.k === "OVERALL") out.overall = items.join(" ");
      if (x.k === "UNCLEAR") out.unclear = items.slice(0, 5);
      if (x.k === "SUGGESTIONS") out.suggestions = items.slice(0, 6);
      if (x.k === "SCRIPTURE") out.scripture = items.slice(0, 4).map(function (l) {
        var p = l.split("|").map(function (y) { return y.trim(); }), r = parseRef(p[0]);
        var how = /challeng/i.test(p[1] || l) ? "challenges" : "supports";
        return r ? { r: r, how: how, why: (p.length > 2 ? p.slice(2).join(" ") : (p[1] && !/^(supports|challenges)$/i.test(p[1]) ? p[1] : "")).replace(/^(supports|challenges)\s*[:,-]?\s*/i, "") } : null;
      }).filter(Boolean);
    });
    out.ok = !!(out.overall && (out.unclear.length || out.suggestions.length));
    return out;
  }
  // opts: { getText() -> {text, title, sel}, onInsert(md) (optional), where: "notebook" | "writings" }
  function feedback(opts) {
    opts = opts || {};
    if (!prefs().helper) { toast("Writing helper is off (Settings > Study & notes)"); return; }
    var src = opts.getText ? opts.getText() : { text: "" };
    var text = plain(src.text || "");
    if (text.replace(/\s/g, "").length < 20) { toast("Write a few sentences first, then Get feedback"); return; }
    var cut = text.length > MAX_FB; if (cut) text = text.slice(0, MAX_FB);
    var body = openSheet("Writing helper", IC.feedback), st = { kind: "general", cache: {} };
    body.innerHTML = '<div class="bwh-chips" role="tablist" aria-label="Kind of feedback">' + KINDS.map(function (k, i) { return '<button type="button" role="tab" class="bwh-chip' + (i ? "" : " on") + '" data-k="' + k[0] + '" aria-selected="' + (i ? "false" : "true") + '">' + k[1] + "</button>"; }).join("") + "</div>" +
      '<p class="bwh-sub">' + (src.sel ? "Feedback on your selection" : "Feedback on the whole " + (opts.where === "writings" ? "writing" : "note")) + (cut ? " (first " + MAX_FB.toLocaleString() + " characters)" : "") + ". Suggestions only: your text isn\u2019t changed.</p><div class=\"bwh-out\"></div>";
    var outEl = body.querySelector(".bwh-out");
    body.querySelectorAll(".bwh-chip").forEach(function (b) { b.onclick = function () { if (st.kind === b.dataset.k && st.cache[st.kind]) return; st.kind = b.dataset.k; body.querySelectorAll(".bwh-chip").forEach(function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b ? "true" : "false"); }); run(false); }; });
    function run(fresh) {
      var my = ++runId, kind = st.kind;
      if (!fresh && st.cache[kind]) { paint(st.cache[kind]); return; }
      outEl.innerHTML = loadingHtml("Reading your " + (opts.where === "writings" ? "writing" : "note") + "\u2026");
      ask(FB_SYS, fbUser(text, kind, src.title), { maxTokens: 700, accept: function (t) { return parseFeedback(t).ok; }, onStage: function (s) { if (my === runId) { var l = outEl.querySelector(".bwh-lt"); if (l) l.textContent = s === "local" ? "Thinking on this device\u2026" : "Reading your " + (opts.where === "writings" ? "writing" : "note") + "\u2026"; } } })
        .then(async function (r) {
          var fb = parseFeedback(r.text); if (!fb.ok) throw err("The AI's answer didn't look right");
          var checked = [];
          for (var i = 0; i < fb.scripture.length; i++) { var c = await kjvCheck(fb.scripture[i].r); if (c) checked.push(Object.assign({}, fb.scripture[i], { r: c })); }
          fb.scripture = checked; fb.by = r.by;
          if (my !== runId) return; st.cache[kind] = fb; paint(fb);
        })
        .catch(function (e) { if (my !== runId) return; outEl.innerHTML = '<div class="bwh-err"><p>' + esc(errText(e, "The writing helper")) + '</p><button type="button" class="fx-btn small" data-a="re">Try again</button></div>'; outEl.querySelector('[data-a="re"]').onclick = function () { run(true); }; });
    }
    function paint(fb) {
      var li = function (a) { return a.map(function (x, i) { return '<li><span class="bwh-li">' + esc(x) + "</span>" + (a === fb.suggestions ? '<span class="bwh-acts"><button type="button" class="bwh-mini" data-cp="' + i + '" aria-label="Copy suggestion">' + IC.copy + "</button>" + (opts.onInsert ? '<button type="button" class="bwh-mini" data-in="' + i + '">' + IC.ins + "Insert</button>" : "") + "</span>" : "") + "</li>"; }).join(""); };
      outEl.innerHTML =
        '<section class="bwh-sec bwh-good"><h4>Overall</h4><p>' + esc(fb.overall) + "</p></section>" +
        (fb.unclear.length ? '<section class="bwh-sec bwh-weak"><h4>What\u2019s unclear or weak</h4><ul>' + li(fb.unclear) + "</ul></section>" : "") +
        (fb.suggestions.length ? '<section class="bwh-sec bwh-sug"><h4>Suggestions</h4><ul>' + li(fb.suggestions) + "</ul></section>" : "") +
        (fb.scripture.length ? '<section class="bwh-sec bwh-scr"><h4>Scripture alignment</h4>' + fb.scripture.map(function (s, i) { return '<button type="button" class="bwh-vref" data-r="' + i + '"><span class="bwh-tag ' + s.how + '">' + (s.how === "challenges" ? "Challenges" : "Supports") + '</span><b>' + esc(s.r.ref) + "</b>" + (s.why ? "<em>" + esc(s.why) + "</em>" : "") + '<i>\u201c' + esc(s.r.text.length > 170 ? s.r.text.slice(0, 168) + "\u2026" : s.r.text) + "\u201d KJV</i></button>"; }).join("") + "</section>" : "") +
        '<div class="bwh-foot"><span>' + esc(fb.by || "") + ' \u00b7 AI opinion, not a final word</span><button type="button" class="bwh-mini" data-a="again">' + IC.redo + "Ask again</button></div>";
      outEl.querySelectorAll("[data-cp]").forEach(function (b) { b.onclick = function () { copy(fb.suggestions[+b.dataset.cp]); }; });
      outEl.querySelectorAll("[data-in]").forEach(function (b) { b.onclick = function () { var s = fb.suggestions[+b.dataset.in]; closeSheet(); opts.onInsert("> [!NOTE] Suggestion: " + s.replace(/\n+/g, " ")); toast("Suggestion added at the end of your text", 3200); }; });
      outEl.querySelectorAll("[data-r]").forEach(function (b) { b.onclick = function () { jumpRef(fb.scripture[+b.dataset.r].r); }; });
      outEl.querySelector('[data-a="again"]').onclick = function () { delete st.cache[st.kind]; run(true); };
    }
    run(false);
  }

  /* ================= Proverb maker ================= */
  var PV_SYS = "You write short sayings in the style of the book of Proverbs (King Solomon's wisdom sayings): 2 to 4 short lines, using Hebrew parallelism " +
    "(the second line echoes, contrasts or completes the first), concrete images, plain dignified English. " +
    "Write ONE new saying that draws the given Bible verses together into a single unified thought and fits the theme of the writer's paragraph. " +
    "Do not copy any verse word for word, do not add references, a title, quotation marks, commentary or explanation. " +
    "Reply with only the saying, wrapped exactly like this:\n<proverb>\nline one\nline two\n</proverb>";
  function parseProverb(raw) {
    var t = stripThink(raw), m = t.match(/<proverb>\s*([\s\S]*?)\s*(?:<\/proverb>|$)/i);
    t = m ? m[1] : t.replace(/^\s*(here(?:'s| is)[^\n]*|sure[^\n]*|proverb:?)\s*\n/i, "");
    var lines = t.replace(/\*\*/g, "").split("\n").map(function (l) { return l.replace(/^\s*(?:[-*>\u2022]|\d+[.)])\s*/, "").replace(/^["\u201c\u201d]+|["\u201c\u201d]+$/g, "").trim(); })
      .filter(function (l) { return l && !/^(\(|note:|inspired by|references?:|[1-3]?\s?[A-Z][a-z]+ \d+:\d+)/i.test(l); });
    if (lines.length > 4) lines = lines.slice(0, 4);
    return lines.length >= 2 && lines.every(function (l) { return l.length <= 160; }) ? lines : null;
  }
  // 3-6 related verses: the 7.5 verse finder (AI refs checked against the KJV), keyword search to fill in
  async function findVerses(text) {
    var q = plain(text).replace(/\s+/g, " ").trim().slice(0, 400), out = [], seen = {};
    var add = function (r) { if (!r || out.length >= 6) return; var k = r.b + "." + r.c + "." + r.v1; if (seen[k]) return; seen[k] = 1; out.push({ b: r.b, c: r.c, v1: r.v1, v2: r.v2 || r.v1, text: r.text, ref: r.ref || refLabel(r) }); };
    var VF = window.BibleyVerseFind, res = null;
    if (VF && VF.find) { try { res = await VF.find(q); } catch (e) { res = null; } }
    if (res) { (res.results || []).forEach(add); (res.keyword || []).forEach(add); }
    if (out.length < 3) {
      var L = LAI();
      try { if (L && L.ensureKJV) { await L.ensureKJV(); (L.searchKJV(q, { k: 8 }) || []).forEach(function (h) { var v = L.findByReference(h.ref)[0]; if (v) add({ b: v.b, c: v.c, v1: v.v, v2: v.v, text: v.text }); }); } } catch (e) {}
    }
    return { verses: out, source: res && res.results && res.results.length ? "ai" : "keyword" };
  }
  function pvUser(para, verses) {
    return "The writer's paragraph:\n<paragraph>\n" + para + "\n</paragraph>\n\nThe Bible verses to draw together (KJV):\n" +
      verses.map(function (v) { return "- " + v.ref + ": " + v.text; }).join("\n");
  }
  function proverbMd(lines, verses) {
    return lines.map(function (l) { return "> *" + l.replace(/\*/g, "") + "*"; }).join("\n") + "\n>\n> \u2014 AI-written saying inspired by " + verses.map(function (v) { return v.ref; }).join("; ") + " (not Scripture)";
  }
  // opts: { getText() -> {text, sel}, onInsert(md) }
  function proverb(opts) {
    opts = opts || {};
    if (!prefs().proverb) { toast("Proverb maker is off (Settings > Study & notes)"); return; }
    var src = opts.getText ? opts.getText() : { text: "" };
    var para = plain(src.text || "");
    if (para.replace(/\s/g, "").length < 12) { toast("Write a paragraph first (or select some text), then tap Proverb"); return; }
    if (para.length > MAX_PARA) para = para.slice(0, MAX_PARA);
    var body = openSheet("Proverb maker", IC.proverb), st = { verses: null, lines: null, by: "", ver: readerVersion() };
    body.innerHTML = '<p class="bwh-sub">From ' + (src.sel ? "your selection" : "the paragraph you're in") + ': <q>' + esc(para.length > 110 ? para.slice(0, 108) + "\u2026" : para) + '</q></p><div class="bwh-out"></div>';
    var outEl = body.querySelector(".bwh-out");
    async function run(stage) {
      var my = ++runId;
      try {
        if (!st.verses) {
          outEl.innerHTML = loadingHtml("Finding related verses\u2026");
          var f = await findVerses(para); if (my !== runId) return;
          if (!f.verses.length) throw err("noverses");
          st.verses = f.verses;
          if (st.ver !== "kjv") for (var i = 0; i < st.verses.length; i++) st.verses[i].shown = await textIn(st.ver, st.verses[i]);
        }
        outEl.innerHTML = loadingHtml(stage === "again" ? "Writing another saying\u2026" : "Writing a proverb from " + st.verses.length + " verse" + (st.verses.length === 1 ? "" : "s") + "\u2026");
        var r = await ask(PV_SYS, pvUser(para, st.verses), { maxTokens: 220, accept: function (t) { return !!parseProverb(t); } });
        if (my !== runId) return;
        var lines = parseProverb(r.text); if (!lines) throw err("The AI's answer didn't look right");
        st.lines = lines; st.by = r.by; paint();
      } catch (e) {
        if (my !== runId) return;
        var nv = /noverses/.test(String(e && e.message));
        outEl.innerHTML = '<div class="bwh-err"><p>' + esc(nv ? "Couldn't find verses related to this paragraph. Try a paragraph with a clearer theme, or select a few sentences." : errText(e, "Proverb maker")) + '</p>' + (nv ? "" : '<button type="button" class="fx-btn small" data-a="re">Try again</button>') + "</div>";
        var re = outEl.querySelector('[data-a="re"]'); if (re) re.onclick = function () { run(); };
      }
    }
    function paint() {
      var vl = st.ver === "kjv" ? "KJV" : st.ver.toUpperCase();
      outEl.innerHTML = '<div class="bwh-pv"><div class="bwh-pvl">' + st.lines.map(function (l) { return "<p>" + esc(l) + "</p>"; }).join("") + "</div>" +
        '<div class="bwh-label">AI-written saying inspired by these verses \u00b7 not Scripture</div></div>' +
        '<div class="bwh-refs">' + st.verses.map(function (v, i) { return '<button type="button" class="bwh-vref" data-r="' + i + '"><b>' + esc(v.ref) + '</b><i>\u201c' + esc((v.shown || v.text).length > 150 ? (v.shown || v.text).slice(0, 148) + "\u2026" : (v.shown || v.text)) + "\u201d " + vl + "</i></button>"; }).join("") + "</div>" +
        '<div class="bwh-btns"><button type="button" class="fx-btn small" data-a="again">' + IC.redo + 'Regenerate</button><button type="button" class="fx-btn small" data-a="copy">' + IC.copy + "Copy</button>" +
        (opts.onInsert ? '<button type="button" class="fx-btn small primary" data-a="ins">' + IC.ins + "Insert into note</button>" : "") + "</div>" +
        '<div class="bwh-foot"><span>' + esc(st.by) + "</span></div>";
      outEl.querySelectorAll("[data-r]").forEach(function (b) { b.onclick = function () { jumpRef(st.verses[+b.dataset.r]); }; });
      outEl.querySelector('[data-a="again"]').onclick = function () { run("again"); };
      outEl.querySelector('[data-a="copy"]').onclick = function () { copy(st.lines.join("\n") + "\n\u2014 AI-written saying inspired by " + st.verses.map(function (v) { return v.ref; }).join("; ") + " (not Scripture)"); };
      var ins = outEl.querySelector('[data-a="ins"]'); if (ins) ins.onclick = function () { var md = proverbMd(st.lines, st.verses); closeSheet(); opts.onInsert(md); toast("Proverb added to your note"); };
    }
    run();
  }

  // the paragraph the caret is in (Markdown + offsets), or the selection; used by the notebook
  function paragraphAt(md, s, e) {
    md = String(md || "");
    if (e > s && md.slice(s, e).trim()) return { text: md.slice(s, e), sel: true, end: e };
    var a = md.lastIndexOf("\n\n", Math.max(0, s - 1)), b = md.indexOf("\n\n", s);
    var from = a < 0 ? 0 : a + 2, to = b < 0 ? md.length : b, t = md.slice(from, to);
    if (!t.trim()) { // caret on a blank line: use the paragraph just above
      var before = md.slice(0, s).replace(/\s+$/, ""), p = before.lastIndexOf("\n\n");
      t = before.slice(p < 0 ? 0 : p + 2); to = before.length;
    }
    return { text: t, sel: false, end: to };
  }

  window.BibleyWriteHelp = { version: "8.4", prefs: prefs, setPrefs: setPrefs, on: function (f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; },
    feedback: feedback, proverb: proverb, ask: ask, close: closeSheet, isOpen: function () { return !!host; }, icons: IC, paragraphAt: paragraphAt,
    _test: { parseFeedback: parseFeedback, parseProverb: parseProverb, findVerses: findVerses, proverbMd: proverbMd, parseRef: parseRef, plain: plain, FB_SYS: FB_SYS, PV_SYS: PV_SYS } };
})();
