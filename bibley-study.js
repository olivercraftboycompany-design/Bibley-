/* bibley-study.js - Bibley 5.4 study upgrades (2026-10-16).
   1. Grounded verse citations (10.10.3: every quote, paired with its reference; check only for exact words; Unchecked AI answer label):
      whenever the AI cites a verse next to a quote, the quote is checked
      against the real text (the version you're reading, plus BSB/KJV wording). A wrong label is
      corrected on the chip (e.g. "AI said John 6:47, corrected to John 6:50-51"); a quote that isn't
      in the Bible at that spot is flagged. Every AI answer gets a "Real verse text" list with the
      actual words of each verse it cited, in your version, tap to open the chapter.
   2. Explore tab: Explain, Cross-references, Background and Quiz me for the chapter or the verse you
      tapped, with Simple / Normal / Deep depth and follow-up questions that remember the passage.
   3. Reliable loading: a seconds counter while the AI thinks, and Try again on every failure.
   AI stays in the normal Bible: Lost Books never feeds this tab.
   Stored on the device only: localStorage "bibley_ai_depth_v1". No notifications. ASCII only. */
(() => {
  "use strict";
  const C = window.BibleyCore;
  if (!C || !C.ai) { console.warn("Bibley study: core bridge missing"); return; }
  const BOOKS = C.BOOKS, esc = C.escapeHtml;
  const K_DEPTH = "bibley_ai_depth_v1";
  const DASH = "\u2014", ARROW = "\u2192", CHECK = "\u2713";

  const css = `
  .vref.fixed{border-color:#e0a84a !important;color:#e0a84a !important}
  .vref.mismatch{border-color:#ff8a7a !important;color:#ff8a7a !important}
  .vref-fixnote{font-size:11px;color:#e0a84a;margin:0 4px}
  .vref-fixnote.bad{color:#ff8a7a}
  .vref.quote-ok::after{content:" \\2713";color:#8fd19e;font-size:11px}
  .vref.quote-para::after{content:" \\2248";color:#e0a84a;font-size:11px}
  .vref.quote-para{border-style:dashed !important}
  .ai-quote.q-bad{text-decoration:line-through;text-decoration-color:#ff8a7a99}
  .ai-quote.q-para,.ai-quote.q-unchecked{text-decoration:underline dotted;text-decoration-color:#e0a84a}
  .ai-quote-tag{display:inline-block;font-size:11px;line-height:1.3;border-radius:999px;padding:0 6px;margin:0 3px;border:1px solid #e0a84a88;color:#e0a84a;font-style:normal;vertical-align:1px}
  .ai-quote-tag.bad{border-color:#ff8a7a99;color:#ff8a7a}
  .ai-unchecked{border:1px solid #e0a84a88;border-left:4px solid #e0a84a;border-radius:10px;padding:8px 10px;margin:0 0 10px;font-size:13px;line-height:1.45;color:var(--ink)}
  .ai-unchecked b{color:#e0a84a;margin-right:4px}
  details.bst-cited{margin-top:10px;border-top:1px solid var(--border);padding-top:8px;font-size:13px}
  details.bst-cited summary{cursor:pointer;color:var(--gold);font-size:12px;list-style:revert}
  .bst-cv{margin:8px 0;line-height:1.5}
  .bst-cv b{color:var(--gold);font-weight:600}
  .bst-cv a{font-size:12px;color:var(--ink-dim);margin-left:6px}
  .bst-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:8px 0;font-size:13px;color:var(--ink-dim)}
  .bst-chip{background:transparent;border:1px solid var(--border);color:var(--ink-dim);border-radius:999px;padding:5px 11px;font-size:12px;font-family:inherit;cursor:pointer}
  .bst-chip.on{border-color:var(--gold);color:var(--gold)}
  .bst-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
  .bst-grid button{margin:0 !important;width:100%}
  .bst-body{line-height:1.6;font-size:14px}
  .bst-sub{margin-top:12px;padding-top:10px;border-top:1px dashed var(--border)}
  .bst-q{font-size:13px;color:var(--gold);margin-bottom:4px}
  .bst-follow{display:flex;gap:6px;margin-top:12px}
  .bst-follow input{flex:1;min-width:0;background:transparent;border:1px solid var(--border);border-radius:8px;color:inherit;padding:8px 10px;font-family:inherit;font-size:14px}
  .bst-follow button{border:1px solid var(--gold);background:transparent;color:var(--gold);border-radius:8px;padding:0 12px;font-family:inherit}
  .bst-wait{font-size:12px;color:var(--ink-faint);margin-top:6px}
  .bst-quiz{margin:10px 0 14px}
  .bst-quiz .qq{font-size:14px;margin-bottom:6px;line-height:1.45}
  .bst-quiz button.opt{display:block;width:100%;text-align:left;margin:5px 0;background:transparent;border:1px solid var(--border);color:inherit;border-radius:8px;padding:8px 10px;font-family:inherit;font-size:13px}
  .bst-quiz button.opt.right{border-color:#7fc98f;color:#7fc98f}
  .bst-quiz button.opt.wrong{border-color:#ff8a7a;color:#ff8a7a}
  .bst-quiz .why{font-size:12.5px;color:var(--ink-dim);margin-top:6px;line-height:1.5}
  .bst-note{font-size:12px;color:var(--ink-faint);line-height:1.5;margin-top:10px}
  `;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  // ---------- 1. Grounding ----------
  // 10.10.3: every quoted span in an AI answer is checked against the Bible text bundled with Bibley before anything is shown as
  // verified. A quote is paired with the reference it belongs to (right after it, "(John 3:16)", or the nearest reference in the same
  // paragraph: "John 3:16 says", "In 2 Kings 20:6, it says, ...", "... is 2 Kings 20:12, which says, ..."), then compared with that
  // verse in the reading version, the KJV, the BSB and the WEB (normalised words, in order). Results:
  //   quote-ok    the quoted words are the verse's words (green check on the chip)
  //   quote-para  close to the verse but not its exact words (amber "not the exact words" note, no check)
  //   mismatch    the quote isn't in that verse (red note); if the exact words are found in a nearby verse the chip is corrected
  //   ref-ok      a reference with no quote: it exists, nothing more (neutral chip, set in index.html verifyRefs)
  // An answer with a made-up reference or book, a quote that doesn't match, a quote that couldn't be checked or a Scripture part
  // without any reference gets an "Unchecked AI answer" label at the top.
  const STOP = new Set("the and that for his him her she you your with not but are was were this they them their thee thou thy shall will unto from have has had all who which what when then there into upon also our out one may did said says say let its it's is be to of in a an i he we me my by as at or so do no on if up".split(" "));
  function words(t) { return String(t || "").toLowerCase().replace(/[\u2018\u2019']/g, "").replace(/[^a-z\s]/g, " ").split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)); }
  function toks(t) { return String(t || "").toLowerCase().replace(/[\u2018\u2019'\u02bc]/g, "").replace(/[\u00b6]/g, " ").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean); }
  function recall(qw, text) { if (!qw.length) return 0; const tw = new Set(words(text)); let hit = 0; qw.forEach(w => { if (tw.has(w) || tw.has(w.replace(/(eth|est|s)$/, "")) || tw.has(w + "s")) hit++; }); return hit / qw.length; }
  // share of the quote's words found in the verse in the same order (longest common subsequence of words)
  function seqScore(qt, text) {
    const vt = toks(text); if (!qt.length || !vt.length) return 0;
    let prev = new Array(vt.length + 1).fill(0);
    for (let i = 1; i <= qt.length; i++) { const cur = [0]; for (let j = 1; j <= vt.length; j++) cur[j] = qt[i - 1] === vt[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); prev = cur; }
    return prev[vt.length] / qt.length;
  }
  const OK_SEQ = 0.8, OK_REC = 0.75, PARA_REC = 0.5;
  function grade(quote, text) {
    if (!text) return { kind: "none", seq: 0, rec: 0 };
    const qt = toks(quote), qw = words(quote), seq = seqScore(qt, text), rec = qw.length ? recall(qw, text) : seq;
    return { kind: seq >= OK_SEQ && rec >= OK_REC ? "ok" : rec >= PARA_REC ? "para" : "bad", seq, rec };
  }
  const RANK = { none: 0, bad: 1, para: 2, ok: 3 };
  const chapP = {};
  function chapterFor(version, bookIdx, chapter) {
    const k = version + "/" + bookIdx + "/" + chapter;
    if (!chapP[k]) chapP[k] = C.getChapter(version, bookIdx, chapter).catch(() => version === "kjv" ? localKjv(bookIdx, chapter) : null);
    return chapP[k];
  }
  // 10.8: offline, quotes are still checked against the King James text Bibley 3.0 keeps on this device
  async function localKjv(bookIdx, chapter) {
    const L = window.BibleyLocalAI; if (!L || !L.ensureKJV) return null;
    try { await L.ensureKJV(); const n = L.chapterLen(bookIdx, chapter), out = []; for (let v = 1; v <= n; v++) { const x = L.verseAt(bookIdx, chapter, v); if (x) out.push({ verse: v, text: x.text }); } return out.length ? out : null; } catch (e) { return null; }
  }
  function refStr(bookIdx, ch, a, b) { return BOOKS[bookIdx][1] + " " + ch + ":" + a + (b && b !== a ? "-" + b : ""); }
  function rangeText(verses, a, b) { return (verses || []).filter(v => v.verse >= a && v.verse <= b).map(v => v.text).join(" "); }
  function checkVersions() { const ver = C.panes.a.version, out = [ver]; ["kjv", "bsb", "web"].forEach(v => { if (out.indexOf(v) < 0) out.push(v); }); return out; }
  // 10.10.7: the words of the verse text that a checked quote matched (first to last matching word, the Bible's own spelling and
  // punctuation), so the answer shows the real verse words instead of what the AI typed
  function exactSpan(quote, text) {
    const qt = toks(quote), re = /[A-Za-z0-9\u2018\u2019'\u02bc]+/g, vt = []; let m;
    while ((m = re.exec(String(text || "")))) { const w = m[0].toLowerCase().replace(/[\u2018\u2019'\u02bc]/g, ""); if (w) vt.push({ w, s: m.index, e: m.index + m[0].length }); }
    if (!qt.length || !vt.length) return "";
    const L = []; for (let i = 0; i <= qt.length; i++) L.push(new Array(vt.length + 1).fill(0));
    for (let i = 1; i <= qt.length; i++) for (let j = 1; j <= vt.length; j++) L[i][j] = qt[i - 1] === vt[j - 1].w ? L[i - 1][j - 1] + 1 : Math.max(L[i - 1][j], L[i][j - 1]);
    let i = qt.length, j = vt.length, lo = -1, hi = -1;
    while (i > 0 && j > 0) { if (qt[i - 1] === vt[j - 1].w) { if (hi < 0) hi = j - 1; lo = j - 1; i--; j--; } else if (L[i - 1][j] >= L[i][j - 1]) i--; else j--; }
    if (lo < 0) return "";
    return String(text).slice(vt[lo].s, vt[hi].e).replace(/\u00b6\s*/g, "").replace(/\s+/g, " ").trim();
  }
  function useVerseWords(q, g, ref) {
    const span = g && g.text ? exactSpan(q.text, g.text) : "";
    if (!span) return;
    q.el.textContent = "\u201c" + span + "\u201d"; q.el.dataset.src = g.ver || ""; q.text = span;
    q.el.title = "The words of " + ref + (g.ver ? " (" + C.versionName(g.ver) + ")" : "") + " from Bibley's Bible text " + CHECK;
  }
  // best grade of a quote against one reference, in any of the bundled versions
  async function gradeAt(quote, r) {
    let best = { kind: "none", seq: 0, rec: 0 }, checked = 0;
    for (const v of checkVersions()) {
      const vs = await chapterFor(v, r.bookIdx, r.chapter); if (!vs || !vs.length) continue; checked++;
      let g = grade(quote, rangeText(vs, r.from, r.to)); g.text = rangeText(vs, r.from, r.to); g.ver = v;
      if (g.kind !== "ok" && g.seq >= 0.5) {   // a quote that runs one verse past the cited range ("John 3:16" quoting 3:16-17)
        const wide = rangeText(vs, Math.max(1, r.from - 1), r.to + 1), g2 = grade(quote, wide); g2.text = wide; g2.ver = v; if (RANK[g2.kind] > RANK[g.kind]) g = g2;
      }
      if (RANK[g.kind] > RANK[best.kind] || (g.kind === best.kind && g.seq > best.seq)) best = g;
      if (best.kind === "ok") break;
    }
    return checked ? best : { kind: "unchecked" };
  }
  // the verse these exact words really come from (same chapter and the chapters either side), or null
  async function findExact(quote, r) {
    const qt = toks(quote); if (qt.length < 4) return null;
    for (const v of checkVersions()) {
      for (const ch of [r.chapter, r.chapter - 1, r.chapter + 1]) {
        if (ch < 1 || ch > BOOKS[r.bookIdx][2]) continue;
        const vs = await chapterFor(v, r.bookIdx, ch); if (!vs) continue;
        for (let w = 1; w <= 3; w++) for (let i = 0; i + w <= vs.length; i++) {   // the smallest run of verses that holds the words
          const sl = vs.slice(i, i + w), g = grade(quote, sl.map(x => x.text).join(" "));
          if (g.kind === "ok" && g.seq >= 0.85) return { bookIdx: r.bookIdx, chapter: ch, from: sl[0].verse, to: sl[sl.length - 1].verse, text: sl.map(x => x.text).join(" "), ver: v };
        }
      }
    }
    return null;
  }
  // the text runs of one answer block in order, with paragraph breaks, quotes and reference chips
  function blockItems(block) {
    const items = []; let pos = 0, para = 0, brs = 0, sen = 0, recent = "", gap = "";
    const walk = node => {
      for (const n of Array.from(node.childNodes)) {
        if (n.nodeType === 3) { const t = n.textContent || ""; if (t.trim()) brs = 0; pos += t.length; sen += (t.match(/[.!?](?=\s|$)/g) || []).length; recent = (recent + t).slice(-90); gap += t; continue; }
        if (n.nodeType !== 1) continue;
        if (n.tagName === "BR") { brs++; if (brs >= 2) { para++; sen++; } pos += 1; recent = ""; gap += " "; continue; }
        if (n.classList.contains("vref")) { items.push({ t: "ref", el: n, s: pos, e: pos + n.textContent.length, para, sen, gap }); pos += n.textContent.length; brs = 0; recent = (recent + n.textContent).slice(-90); gap = ""; continue; }
        if (n.classList.contains("ai-quote")) { items.push({ t: "quote", el: n, s: pos, e: pos + n.textContent.length, para, sen, before: recent, gap, text: n.textContent.replace(/^[\u201c"]|[\u201d"]$/g, "") }); pos += n.textContent.length; brs = 0; recent = ""; gap = ""; continue; }
        if (n.matches && n.matches(".vref-text,.vref-fixnote,.ai-part-h,.ai-quote-tag,.ai-unchecked,.ai-bible-text,.ai-scr-rej,.ai-json-bad,details,.sources,.b3-sugg,.lai-refs,.lai-theo,.ai-engine-note,button:not(.vref)")) continue;
        if (/^(DIV|P|LI|UL|OL)$/.test(n.tagName)) { para++; sen++; walk(n); para++; sen++; continue; }
        walk(n);
      }
    };
    walk(block);
    return items;
  }
  const NOT_SCRIPTURE = /\b(?:never said|never says|didn't say|did not say|doesn't say|does not say|no verse (?:that )?(?:says|reads)|not (?:in|from) the bible|isn't (?:in|from) the bible|is not (?:in|from) the bible|isn't scripture|not scripture|no such verse|the (?:saying|phrase|proverb|idea|myth)|people (?:often )?say|popular saying|some people think)\b[^.!?]*$/i;
  const ATTRIBUTED = /(?:\b(?:says|said|say|saying|reads|read|writes|wrote|written|declares|declared|promises|promised|tells|told|commands|commanded|asks|asked|replied|answered|prayed|cried|taught|teaches|warns|warned)\b|\b(?:jesus|god|lord|christ|paul|peter|david|moses|isaiah|bible|scripture|verse|psalm|proverb)\b[^.!?]{0,30})[,:]?\s*$/i;
  // which reference each quote belongs to
  function pairQuotes(items) {
    const pairs = [];
    items.forEach((q, qi) => {
      if (q.t !== "quote") return;
      // words the answer itself says are NOT Scripture ("Jesus never said ...", "there's no verse that says ...") are left alone
      if (NOT_SCRIPTURE.test(q.before || "")) { pairs.push({ q, ref: null, denied: true }); return; }
      const refs = items.filter(x => x.t === "ref" && x.para === q.para);
      let pick = null;
      // 1) right after the quote ("..." (John 3:16)), with no other quote in between
      const after = items.slice(qi + 1).find(x => x.para === q.para && (x.t === "ref" || x.t === "quote"));
      if (after && after.t === "ref" && /^[\s,;:.(\[\u2013\u2014-]*(?:see\s*)?$/i.test(after.gap || "")) pick = after;   // only punctuation between: "..." (John 3:16)
      // 2) the nearest reference before it, in the same sentence or the one before ("John 3:16 says", "In 2 Kings 20:6, it says, ...")
      if (!pick) { const before = refs.filter(x => x.e <= q.s && q.sen - x.sen <= 1); if (before.length) pick = before[before.length - 1]; }
      // 3) the nearest one after it in the same sentence
      if (!pick) { const later = refs.filter(x => x.s >= q.e && x.sen === q.sen); if (later.length) pick = later[0]; }
      pairs.push({ q, ref: pick });
    });
    return pairs;
  }
  function tagQuote(q, kind, title, label) {
    q.el.classList.add("q-" + kind); q.el.title = title;
    if (label) { const t = document.createElement("span"); t.className = "ai-quote-tag " + kind; t.textContent = label; q.el.insertAdjacentElement("afterend", t); }
  }
  function noteAfter(btn, text, bad) { const n = document.createElement("span"); n.className = "vref-fixnote" + (bad ? " bad" : ""); n.textContent = text; btn.insertAdjacentElement("afterend", n); }
  async function groundBlock(block, root) {
    const items = blockItems(block), pairs = pairQuotes(items), byRef = new Map(), issues = [];
    const inScripture = !!block.closest(".ai-scr");
    for (const { q, ref, denied } of pairs) {
      if (denied) continue;
      if (!ref) {
        if (inScripture) { tagQuote(q, "unchecked", "No verse is given for these words, so they can't be checked.", "no verse given"); issues.push("a quote has no verse"); }
        // 10.10.7: words outside Scripture that the answer attributes to the Bible or a speaker, with no verse: never shown as checked Scripture
        else if (ATTRIBUTED.test(q.before || "") && toks(q.text).length >= 4) tagQuote(q, "unchecked", "No verse is given for these words, so they aren't checked Scripture.", "not checked");
        continue;
      }
      const btn = ref.el; if (!byRef.has(btn)) byRef.set(btn, []);
      if (btn.dataset.known !== "1") { tagQuote(q, "bad", "This reference isn't in the Bible, so these words can't be from it.", "not found in the Bible"); byRef.get(btn).push("bad"); issues.push("a verse that doesn\u2019t exist"); continue; }
      const r = C.parseRef(btn.dataset.ref); if (!r) continue;
      if (btn._exists) { try { if (await btn._exists === "bad") { tagQuote(q, "bad", "This verse doesn't exist, so these words can't be from it.", "not found in the Bible"); byRef.get(btn).push("bad"); issues.push("a verse that doesn\u2019t exist"); continue; } } catch (e) {} }
      let g = await gradeAt(q.text, r);
      if (g.kind === "ok") { tagQuote(q, "ok", "These are the words of " + btn.dataset.ref + " " + CHECK); useVerseWords(q, g, btn.dataset.ref); byRef.get(btn).push("ok"); continue; }
      if (g.kind === "unchecked") { tagQuote(q, "unchecked", "Couldn't check these words against the Bible text right now (offline?).", "not checked"); byRef.get(btn).push("unchecked"); issues.push("a quote couldn\u2019t be checked"); continue; }
      const fx = await findExact(q.text, r);
      if (fx) {   // the AI gave the wrong verse for real words: correct the chip
        const fixed = refStr(fx.bookIdx, fx.chapter, fx.from, fx.to), old = btn.dataset.ref;
        if (fixed !== old && !btn.dataset.aiRef) {
          btn.dataset.ref = fixed; btn.dataset.aiRef = old; btn.textContent = fixed; btn.classList.remove("bad", "mismatch"); btn.classList.add("fixed");
          btn.title = "The AI labeled these words " + old + ". They are really from " + fixed + ".";
          noteAfter(btn, "(AI said " + old + "; corrected)");
        }
        tagQuote(q, "ok", "These are the words of " + fixed + " " + CHECK); useVerseWords(q, fx, fixed); byRef.get(btn).push("ok"); continue;
      }
      if (g.kind === "para") { tagQuote(q, "para", "Close to " + btn.dataset.ref + ", but not its exact words.", "not the exact words"); byRef.get(btn).push("para"); continue; }
      tagQuote(q, "bad", "These words aren't in " + btn.dataset.ref + " (checked in " + checkVersions().map(v => C.versionName(v)).join(", ") + ").", "not found in " + btn.dataset.ref);
      byRef.get(btn).push("bad"); issues.push("a quote doesn\u2019t match its verse");
    }
    byRef.forEach((ks, btn) => {
      btn.classList.remove("quote-ok", "quote-para", "quote-unchecked");
      if (ks.indexOf("bad") >= 0) { if (btn.dataset.known === "1") { btn.classList.add("mismatch"); btn.title = "The words quoted with this reference aren't in " + btn.dataset.ref + ". Tap to read what it really says."; } }
      else if (ks.indexOf("unchecked") >= 0) { btn.classList.add("quote-unchecked"); btn.title = "Couldn't check the quote right now. Treat it as unverified."; }
      else if (ks.indexOf("para") >= 0) { btn.classList.add("quote-para"); btn.title = "The words with this reference are close to " + btn.dataset.ref + " but not exact. Tap to read the verse."; }
      else if (ks.indexOf("ok") >= 0) { btn.classList.add("quote-ok"); btn.title = "Quote checked against the Bible text " + CHECK + " tap to read it"; }
    });
    return issues;
  }
  async function groundRoot(root) {
    const blocks = root.querySelectorAll(".ai-reply, .ai-part");
    const list = blocks.length ? Array.from(blocks) : [root.querySelector(".bst-body") || root];
    let issues = [];
    for (const b of list) issues = issues.concat(await groundBlock(b, root));
    const chips = Array.from(root.querySelectorAll(".vref"));
    for (const btn of chips) { let st = btn.dataset.known === "1" ? null : "bad"; if (!st && btn._exists) { try { st = await btn._exists; } catch (e) {} } if (st === "bad" && !deniedNear(btn)) issues.push("a verse that doesn\u2019t exist"); }
    const scr = root.querySelector(".ai-scr"); if (scr && !scr.querySelector(".vref")) issues.push("Scripture with no verse given");
    // 10.10.7: an answer that should have come as checked JSON but didn't (index.html renderAiAnswer) is always labelled
    Array.from(root.querySelectorAll(".ai-json-bad")).forEach(m => issues.push(m.dataset.why || "the answer couldn\u2019t be checked"));
    if (/(?:\b\d{1,3}\s?-\s?\d{1,3},\s*){8,}/.test(root.textContent || "")) issues.push("a garbled list of verse numbers");   // a model stuck repeating ranges
    Array.from(root.querySelectorAll(".vref.bad-book")).forEach(b => { if (!deniedNear(b)) issues.push("a book that isn\u2019t in the Bible"); });
    markUnchecked(root, issues);
  }
  // "there is no book called 2 Hezekiah", "John 22 doesn't exist": the answer already rejects it
  function deniedNear(btn) {
    let before = "", after = "", n = btn.previousSibling;
    const own = x => x.nodeType === 1 && x.classList && x.classList.contains("ai-scr-rej");   // 10.10.7: Bibley's own "not in the Bible" note
    while (n && before.length < 120) { if (!own(n)) before = (n.textContent || "") + before; n = n.previousSibling; }
    n = btn.nextSibling; while (n && after.length < 120) { if (!own(n)) after += (n.textContent || ""); n = n.nextSibling; }
    before = before.split(/[.!?](?=\s)/).pop(); after = after.split(/[.!?](?=\s|$)/)[0];
    return /\b(?:no|not|isn't|doesn't|does not|don't|never|no such|there's no|there is no|nonexistent|made[- ]up|isn't a (?:real )?book)\b/i.test(before + " " + after) && /\b(?:exist|in the bible|a book|book called|book named|no book|chapter|isn't|no such|not a)\b/i.test(before + " " + after);
  }
  function markUnchecked(root, issues) {
    const old = root.querySelector(":scope > .ai-unchecked, :scope > .bst-body > .ai-unchecked"); if (old) old.remove();
    if (!issues.length) { root.classList.remove("ai-is-unchecked"); return; }
    const uniq = issues.filter((x, i) => issues.indexOf(x) === i);
    const d = document.createElement("div"); d.className = "ai-unchecked"; d.setAttribute("role", "note");
    d.innerHTML = "<b>Unchecked AI answer</b> " + esc("Some of the Scripture in this answer isn\u2019t in the Bible or couldn\u2019t be checked (" + uniq.join(", ") + "). Read the verses yourself before relying on it.");
    const host = root.classList.contains("bst-unit") ? (root.querySelector(".bst-body") || root) : root;
    host.insertBefore(d, host.firstChild); root.classList.add("ai-is-unchecked");
  }
  async function citedBlock(root) {
    if (!root) return;
    const prevDet = root.querySelector("details.bst-cited"); const wasOpen = prevDet && prevDet.open; if (prevDet) prevDet.remove();
    const seen = [], btns = Array.from(root.querySelectorAll(".vref[data-known='1']"));
    btns.forEach(b => { if (!b.classList.contains("bad") && seen.indexOf(b.dataset.ref) < 0) seen.push(b.dataset.ref); });
    if (!seen.length) return;
    const refs = seen.slice(0, 8), ver = C.panes.a.version;
    const det = document.createElement("details"); det.className = "bst-cited";
    if (root.dataset.bstOpen === "1" || wasOpen) det.open = true;
    det.innerHTML = "<summary>Real verse text (" + refs.length + " cited, " + esc(C.versionName(ver)) + ")</summary><div class='bst-cvs'>Loading...</div>";
    const src = root.querySelector(":scope > .sources");
    if (src) root.insertBefore(det, src); else root.appendChild(det);
    const rows = await Promise.all(refs.map(async ref => {
      let t = "", v = ver;
      try { t = await C.fetchVerseText(ref, ver); } catch (e) { try { v = "web"; t = await C.fetchVerseText(ref, "web"); } catch (e2) { t = ""; } }
      if (!t) return "<div class='bst-cv'><b>" + esc(ref) + "</b> " + DASH + " couldn't find this verse; the AI may have it wrong.</div>";
      return "<div class='bst-cv'><b>" + esc(ref) + "</b>" + (v !== ver ? " (" + esc(C.versionName(v)) + ")" : "") + " " + esc(t) + " <a href='#' class='vref-open' data-ref='" + esc(ref) + "'>Open " + ARROW + "</a></div>";
    }));
    const box = det.querySelector(".bst-cvs"); if (box) box.innerHTML = rows.join("");
  }
  function ground(container) {
    if (!container) return;
    const roots = new Set();
    container.querySelectorAll(".vref:not([data-grounded]), .ai-quote:not([data-grounded]), .ai-scr:not([data-grounded]), .ai-json-bad:not([data-grounded])").forEach(el => {
      el.dataset.grounded = "1";
      roots.add(el.closest(".msg.ai, .bst-unit") || container);
    });
    roots.forEach(root => {
      root.dataset.grounding = "1";
      groundRoot(root).catch(e => console.warn("quote check", e)).then(() => { root.dataset.grounding = "done"; setTimeout(() => citedBlock(root), 400); });
    });
  }

  // ---------- 2. Explore tab ----------
  const state = { scope: "chapter", busy: false, out: {} };
  function depth() { try { return localStorage.getItem(K_DEPTH) || ""; } catch (e) { return ""; } }
  function setDepth(d) { try { if (d) localStorage.setItem(K_DEPTH, d); else localStorage.removeItem(K_DEPTH); } catch (e) {} }
  function passage() {
    const p = C.panes.a, book = BOOKS[p.bookIdx], sv = C.selectedVerse();
    const verseOk = sv && sv.bookIdx === p.bookIdx && String(sv.chapter) === String(p.chapter) && /^\d+$/.test(String(sv.verseNum));
    const scope = (state.scope === "verse" && verseOk) ? "verse" : "chapter";
    return { p, book, sv: verseOk ? sv : null, scope, label: scope === "verse" ? book[1] + " " + p.chapter + ":" + sv.verseNum : book[1] + " " + p.chapter,
      key: p.version + "/" + p.bookIdx + "/" + p.chapter + "/" + (scope === "verse" ? sv.verseNum : "all") };
  }
  // 10.10.4: the ESV API terms forbid AI processing of ESV text, so with the ESV open the AI studies the World English Bible
  const aiVer = v => (C.aiMaySeeText && !C.aiMaySeeText(v)) ? "web" : v;
  async function passageText(ps) {
    const ver = aiVer(ps.p.version);
    const vs = await C.getChapter(ver, ps.p.bookIdx, ps.p.chapter);
    const lines = vs.map(v => ps.book[1] + " " + ps.p.chapter + ":" + v.verse + " " + v.text);
    if (ps.scope === "verse") {
      const n = parseInt(ps.sv.verseNum, 10);
      const focus = vs.filter(v => v.verse === n).map(v => v.text).join(" ");
      const ctx = vs.filter(v => v.verse >= n - 3 && v.verse <= n + 3).map(v => ps.book[1] + " " + ps.p.chapter + ":" + v.verse + " " + v.text).join("\n");
      return { vs, ver, text: "FOCUS VERSE " + ps.label + ": " + focus + "\n\nSurrounding verses:\n" + ctx };
    }
    return { vs, ver, text: lines.join("\n").slice(0, 6500) };
  }
  const ACTIONS = {
    explain: { title: "Explain", ask: l => "Explain " + l + " using the text below. Cover: what it says, what it means (in its context), and how it applies to a Christian today. Cite verses as Book chapter:verse. If you quote a verse, quote the text given here exactly." },
    xref: { title: "Cross-references", open: true, ask: l => "Give 5 cross-references for " + l + ". One per line in this exact format: Book chapter:verse - one sentence on how it connects. Use only real verses you are completely sure of. No quotes needed." },
    background: { title: "Background", ask: l => "Give the historical and cultural background for " + l + ": who wrote it, when and to whom (as most scholars and church tradition say), the setting, and one or two customs or ideas of that time that help a reader understand it. Say less rather than guess." }
  };
  function waitHtml(label) { return C.ai.skeleton([92, 85, 70]) + "<div class='bst-wait' data-t0='" + Date.now() + "'>Asking the AI about " + esc(label) + "...</div>"; }
  setInterval(() => { document.querySelectorAll(".bst-wait[data-t0]").forEach(el => { const s = Math.round((Date.now() - (+el.dataset.t0)) / 1000); if (s >= 4) el.textContent = "Thinking... " + s + "s" + (s > 40 ? " (free AI is slow right now, still trying)" : ""); }); }, 1000);

  function render(el) {
    const ps = passage();
    const d = depth();
    const verseBtn = ps.sv ? "<button class='bst-chip" + (ps.scope === "verse" ? " on" : "") + "' data-scope='verse'>Verse " + esc(String(ps.sv.verseNum)) + "</button>" : "<span style='font-size:12px;color:var(--ink-faint)'>(tap a verse in the reader to study just that verse)</span>";
    el.innerHTML = "<div class='ai-card'><h3>Explore " + esc(ps.label) + "</h3>" +
      "<div class='bst-row'>Study: <button class='bst-chip" + (ps.scope === "chapter" ? " on" : "") + "' data-scope='chapter'>Whole chapter</button>" + verseBtn + "</div>" +
      "<div class='bst-row'>Depth: <button class='bst-chip" + (d === "simple" ? " on" : "") + "' data-depth='simple'>Simple</button><button class='bst-chip" + (!d ? " on" : "") + "' data-depth=''>Normal</button><button class='bst-chip" + (d === "deep" ? " on" : "") + "' data-depth='deep'>Deep</button></div>" +
      "<div class='bst-grid'><button class='ai-action-btn' data-act='explain'>Explain</button><button class='ai-action-btn' data-act='xref'>Cross-references</button><button class='ai-action-btn' data-act='background'>Background</button><button class='ai-action-btn' data-act='quiz'>Quiz me</button></div>" +
      "</div><div id='bstOut'></div>";
    el.querySelectorAll("[data-scope]").forEach(b => b.addEventListener("click", () => { state.scope = b.dataset.scope; render(el); }));
    el.querySelectorAll("[data-depth]").forEach(b => b.addEventListener("click", () => { setDepth(b.dataset.depth); render(el); }));
    el.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", () => run(b.dataset.act)));
    const prev = state.out[ps.key + "|" + d];
    if (prev) { const out = el.querySelector("#bstOut"); out.appendChild(prev); }
  }
  function outEl() { return document.getElementById("bstOut"); }
  async function run(act) {
    const ps = passage(), d = depth(), out = outEl(); if (!out) return;
    if (act === "quiz") return runQuiz(ps, d);
    const A = ACTIONS[act];
    const unit = document.createElement("div"); unit.className = "ai-card bst-unit"; if (A.open) unit.dataset.bstOpen = "1";
    unit.innerHTML = "<h3>" + esc(A.title) + ": " + esc(ps.label) + "</h3><div class='bst-body'>" + waitHtml(ps.label) + "</div>";
    out.innerHTML = ""; out.appendChild(unit); state.out[ps.key + "|" + d] = unit;
    unit.scrollIntoView({ block: "nearest" });
    const thread = [];
    try {
      const pt = await passageText(ps);
      const ask = A.ask(ps.label);
      const raw = await C.ai.generate(C.ai.systemPrompt(), "Passage (" + C.versionName(pt.ver || ps.p.version) + "):\n" + pt.text + "\n\nTask: " + ask, d === "deep" ? 800 : 600);
      const ans = C.ai.guard(raw).trim();
      thread.push({ q: ask, a: ans });
      const body = unit.querySelector(".bst-body"); body.innerHTML = (C.ai.formatQuoted || C.ai.format)(ans); C.ai.verify(body.closest(".bst-unit"));   // 10.10.7: quotes checked (real verse words) or tagged
      addFollow(unit, ps, pt, thread);
    } catch (err) {
      console.warn(err);
      unit.querySelector(".bst-body").innerHTML = "<p style='color:var(--ink-faint);font-size:13px'>" + C.ai.errorMessage(err) + "</p><button class='ai-action-btn bst-retry' style='margin-top:8px'>Try again</button>";
      unit.querySelector(".bst-retry").addEventListener("click", () => run(act));
    }
  }
  function addFollow(unit, ps, pt, thread) {
    const f = document.createElement("form"); f.className = "bst-follow";
    f.innerHTML = "<input placeholder='Ask a follow-up about " + esc(ps.label) + "...' autocomplete='off'/><button type='submit'>Ask</button>";
    unit.appendChild(f);
    f.addEventListener("submit", async e => {
      e.preventDefault(); const inp = f.querySelector("input"); const q = inp.value.trim(); if (!q) return;
      inp.value = "";
      // 10.10.1: crisis first (bibley-safety.js): help options instead of an AI answer
      { const SF = window.BibleySafety, sc = SF ? SF.check(q) : null;
        if (sc && sc.level === "crisis") { const sb = document.createElement("div"); sb.className = "bst-sub"; sb.innerHTML = "<div class='bst-q'>" + esc(q) + "</div><div class='bst-body'>" + SF.html(sc.kind) + "</div>"; unit.insertBefore(sb, f); return; } }
      inp.disabled = true;
      const sub = document.createElement("div"); sub.className = "bst-sub";
      sub.innerHTML = "<div class='bst-q'>" + esc(q) + "</div><div class='bst-body'>" + waitHtml(ps.label) + "</div>";
      unit.insertBefore(sub, f);
      const ask = async () => {
        try {
          const hist = thread.slice(-6).map(t => "Q: " + t.q + "\nA: " + t.a).join("\n\n");
          const raw = await C.ai.generate(C.ai.systemPrompt(), "Passage we are studying (" + C.versionName(pt.ver || ps.p.version) + "):\n" + pt.text + "\n\nOur conversation so far:\n" + hist + "\n\nFollow-up question: " + q + "\n(Answer about this passage; cite verses as Book chapter:verse.)", 550);
          const ans = C.ai.guard(raw).trim(); thread.push({ q, a: ans });
          sub.querySelector(".bst-body").innerHTML = (C.ai.formatQuoted || C.ai.format)(ans); C.ai.verify(unit);
        } catch (err) {
          sub.querySelector(".bst-body").innerHTML = "<p style='color:var(--ink-faint);font-size:13px'>" + C.ai.errorMessage(err) + "</p><button type='button' class='ai-action-btn bst-retry' style='margin-top:6px'>Try again</button>";
          sub.querySelector(".bst-retry").addEventListener("click", () => { sub.querySelector(".bst-body").innerHTML = waitHtml(ps.label); ask(); });
        }
        inp.disabled = false;
      };
      ask();
    });
  }
  function parseQuiz(raw, vs) {
    const m = String(raw || "").match(/\{[\s\S]*\}/); if (!m) return null;
    let j; try { j = JSON.parse(m[0]); } catch (e) { try { j = JSON.parse(m[0].replace(/,\s*([\]}])/g, "$1")); } catch (e2) { return null; } }
    const nums = new Set(vs.map(v => v.verse));
    const qs = (j.questions || []).filter(q => q && typeof q.q === "string" && Array.isArray(q.choices) && q.choices.length >= 3 && q.choices.length <= 4 && Number.isInteger(+q.answer) && +q.answer >= 0 && +q.answer < q.choices.length)
      .map(q => ({ q: q.q, choices: q.choices.map(String), answer: +q.answer, verse: nums.has(+q.verse) ? +q.verse : null, why: typeof q.why === "string" ? q.why : "" }));
    return qs.length >= 3 ? qs.slice(0, 5) : null;
  }
  async function runQuiz(ps, d) {
    const out = outEl();
    const unit = document.createElement("div"); unit.className = "ai-card bst-unit";
    unit.innerHTML = "<h3>Quiz: " + esc(ps.book[1] + " " + ps.p.chapter) + "</h3><div class='bst-body'>" + waitHtml(ps.book[1] + " " + ps.p.chapter) + "</div>";
    out.innerHTML = ""; out.appendChild(unit); state.out[ps.key + "|" + d] = unit;
    try {
      const vs = await C.getChapter(aiVer(ps.p.version), ps.p.bookIdx, ps.p.chapter);   // 10.10.4: never ESV text to the AI
      const text = vs.map(v => v.verse + ". " + v.text).join("\n").slice(0, 6500);
      const level = d === "simple" ? "easy" : d === "deep" ? "challenging" : "medium";
      const sys = "You write Bible reading quizzes. Reply with JSON only, no other text.";
      const user = ps.book[1] + " chapter " + ps.p.chapter + ":\n" + text + "\n\nWrite 5 " + level + " multiple-choice questions that test understanding of THIS chapter only, answerable from the text above. JSON format exactly: {\"questions\":[{\"q\":\"question\",\"choices\":[\"A\",\"B\",\"C\",\"D\"],\"answer\":0,\"verse\":3,\"why\":\"one short sentence\"}]} where answer is the index of the correct choice and verse is the verse number in this chapter that shows the answer.";
      let qs = null;
      for (let i = 0; i < 2 && !qs; i++) qs = parseQuiz(await C.ai.generate(sys, user + (i ? "\nIMPORTANT: valid JSON only." : ""), 1100), vs);
      if (!qs) throw new Error("bad-quiz");
      let done = 0, right = 0;
      const body = unit.querySelector(".bst-body"); body.innerHTML = "";
      qs.forEach((q, qi) => {
        const box = document.createElement("div"); box.className = "bst-quiz";
        box.innerHTML = "<div class='qq'><b>" + (qi + 1) + ".</b> " + esc(q.q) + "</div>" + q.choices.map((c, ci) => "<button type='button' class='opt' data-i='" + ci + "'>" + esc(c) + "</button>").join("") + "<div class='why' hidden></div>";
        box.querySelectorAll(".opt").forEach(b => b.addEventListener("click", () => {
          if (box.dataset.done) return; box.dataset.done = "1"; done++;
          const pick = +b.dataset.i; if (pick === q.answer) right++;
          box.querySelectorAll(".opt").forEach(o => { const i = +o.dataset.i; if (i === q.answer) o.classList.add("right"); else if (i === pick) o.classList.add("wrong"); });
          const why = box.querySelector(".why"); why.hidden = false;
          const vt = q.verse ? (vs.find(v => v.verse === q.verse) || {}).text : "";
          why.innerHTML = (pick === q.answer ? "Correct. " : "Not quite. ") + esc(q.why || "") + (vt ? "<br><b>" + esc(ps.book[1] + " " + ps.p.chapter + ":" + q.verse) + "</b> " + esc(vt) : "");
          if (done === qs.length) { const sc = document.createElement("div"); sc.className = "bst-note"; sc.innerHTML = "<b>Score: " + right + " / " + qs.length + "</b>"; body.appendChild(sc); }
        }));
        body.appendChild(box);
      });
      const again = document.createElement("button"); again.className = "ai-action-btn"; again.textContent = "New quiz"; again.addEventListener("click", () => runQuiz(passage(), depth()));
      unit.appendChild(again);
    } catch (err) {
      console.warn(err);
      const msg = err && err.message === "bad-quiz" ? "The AI didn't make a usable quiz this time." : C.ai.errorMessage(err);
      unit.querySelector(".bst-body").innerHTML = "<p style='color:var(--ink-faint);font-size:13px'>" + msg + "</p><button class='ai-action-btn bst-retry' style='margin-top:8px'>Try again</button>";
      unit.querySelector(".bst-retry").addEventListener("click", () => runQuiz(passage(), depth()));
    }
  }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("#exploreVerseBtn");
    if (b) { e.preventDefault(); state.scope = "verse"; C.switchTab("explore"); }
  });
  window.BibleyStudy = { ground, render, _words: words, _recall: recall, _grade: grade, _pairQuotes: pairQuotes, _blockItems: blockItems };
  if (C.currentTab && C.currentTab() === "explore") { const el = document.getElementById("aiContent"); if (el) render(el); }
})();
