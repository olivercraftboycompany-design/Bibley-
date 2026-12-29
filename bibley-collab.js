// 10.11.7 Bibley live co-editing: a 3-way text merge (diff3 on word tokens) and a LiveDoc that keeps one shared note in step
// with everyone editing it (the Worker's /api/fs/notes/:id/live: compare-and-set on versions, presence on the same request).
// Rules: newer remote text is never overwritten by stale local text; two edits in different places both survive; two different
// edits of the same words keep both (the remote words first, then ours), so nothing anyone typed is lost.
(function (root) {
  "use strict";
  // 2026-12-25: a [[note link]], a markdown link target and the inline format tags are single tokens, so a merge never splits them
  const TOK = /\[\[[^\[\]\n]{1,330}\]\]|\]\([^\s)]{1,2048}\)|<\/?(?:u|color|size|hl|font)(?::[a-z]+)?>|==|~~|\s+|[A-Za-z0-9\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff\u0590-\u05ff'\u2019]+|[\ud800-\udbff][\udc00-\udfff]|[\s\S]/g;
  const toks = s => String(s || "").match(TOK) || [];
  // diff of two token lists as hunks against a: { s, e, ins:[tokens] } (a[s..e) replaced by ins)
  function hunks(a, b) {
    let p = 0; const n = a.length, m = b.length;
    while (p < n && p < m && a[p] === b[p]) p++;
    let q = 0; while (q < n - p && q < m - p && a[n - 1 - q] === b[m - 1 - q]) q++;
    const A = a.slice(p, n - q), B = b.slice(p, m - q), out = [];
    if (!A.length && !B.length) return out;
    if (!A.length || !B.length || A.length * B.length > 4e6) { out.push({ s: p, e: n - q, ins: B }); return out; }
    // LCS table on the changed middle
    const N = A.length, M = B.length, W = M + 1, L = new Uint32Array((N + 1) * W);
    for (let i = N - 1; i >= 0; i--) for (let j = M - 1; j >= 0; j--) L[i * W + j] = A[i] === B[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
    let i = 0, j = 0, cur = null;
    const flush = () => { if (cur) { out.push(cur); cur = null; } };
    while (i < N || j < M) {
      if (i < N && j < M && A[i] === B[j]) { flush(); i++; j++; }
      else if (j < M && (i >= N || L[i * W + j + 1] >= L[(i + 1) * W + j])) { if (!cur) cur = { s: p + i, e: p + i, ins: [] }; cur.ins.push(B[j]); j++; }
      else { if (!cur) cur = { s: p + i, e: p + i, ins: [] }; cur.e = p + i + 1; i++; }
    }
    flush();
    return out;
  }
  // 3-way merge of text (base -> ours, base -> theirs)
  function merge3(base, ours, theirs) {
    base = String(base || ""); ours = String(ours == null ? "" : ours); theirs = String(theirs == null ? "" : theirs);
    if (ours === theirs) return ours;
    if (ours === base) return theirs;
    if (theirs === base) return ours;
    const o = toks(base), ha = hunks(o, toks(ours)).map(h => Object.assign(h, { w: "a" })), hb = hunks(o, toks(theirs)).map(h => Object.assign(h, { w: "b" }));
    const all = ha.concat(hb).sort((x, y) => x.s - y.s || x.e - y.e || (x.w === "b" ? -1 : 1));
    const out = []; let pos = 0, k = 0;
    const apply = (list, s, e) => { const r = []; let p = s; for (const h of list) { r.push(...o.slice(p, h.s), ...h.ins); p = h.e; } r.push(...o.slice(p, e)); return r.join(""); };
    while (k < all.length) {
      let s = all[k].s, e = all[k].e; const grp = [all[k++]];
      // a group: hunks that overlap, or two insertions at one place
      while (k < all.length && (all[k].s < e || (s === e && all[k].s === e && all[k].e === e))) { e = Math.max(e, all[k].e); grp.push(all[k++]); }
      out.push(o.slice(pos, s).join(""));
      const A = grp.filter(h => h.w === "a"), B = grp.filter(h => h.w === "b"), orig = o.slice(s, e).join("");
      const ta = A.length ? apply(A, s, e) : orig, tb = B.length ? apply(B, s, e) : orig;
      if (ta === orig) out.push(tb); else if (tb === orig || ta === tb) out.push(ta);
      else {
        // both changed the same words: keep both, remote first; when both only inserted, join them
        const pa = A.every(h => h.s === h.e), pb = B.every(h => h.s === h.e);
        if (pa && pb) out.push(apply(B, s, s) + apply(A, s, s));
        else out.push(tb + (/\s$/.test(tb) || /^\s/.test(ta) || !tb || !ta ? "" : " ") + ta);
      }
      pos = e;
    }
    out.push(o.slice(pos).join(""));
    return out.join("");
  }
  // where a caret at char `pos` in text a lands in text b
  function mapPos(a, b, pos) {
    a = String(a || ""); b = String(b || "");
    if (a === b) return Math.min(pos, b.length);
    const ta = toks(a), hs = hunks(ta, toks(b));
    let ca = 0, cb = 0, ti = 0;
    for (const h of hs) {
      while (ti < h.s) { const l = ta[ti].length; if (pos < ca + l) return cb + (pos - ca); ca += l; cb += l; ti++; }
      const dl = ta.slice(h.s, h.e).join("").length, il = h.ins.join("").length;
      if (pos < ca + dl) return cb + Math.min(il, pos - ca);
      if (pos === ca && dl === 0) return cb; // an insertion right at the caret goes after it
      ca += dl; cb += il; ti = h.e;
    }
    return Math.min(b.length, cb + (pos - ca));
  }

  // LiveDoc: o = { id, api (BibleyAPI.fellowship), get(): {title, body}, set({title, body}, map(pos)), caret(): [s, e], onPeers(list), onStatus(text, kind), onGone() }
  function live(o) {
    const api = o.api, me = { stopped: false, inflight: false, t: 0, typingAt: 0, base: null, fails: 0, status: "" };
    const st = (t, k) => { if (me.status !== t) { me.status = t; try { o.onStatus && o.onStatus(t, k || ""); } catch (e) {} } };
    const later = ms => { clearTimeout(me.t); if (!me.stopped) me.t = setTimeout(tick, ms); };
    const vis = () => typeof document === "undefined" || document.visibilityState !== "hidden";
    async function tick() {
      if (me.stopped) return;
      if (me.inflight) { me.again = true; return; }
      const now = o.get(), b = me.base;
      const changed = !!b && (now.body !== b.body || now.title !== b.title);
      const req = { v: b ? b.version : 0, caret: (o.caret && o.caret()) || [0, 0], typing: Date.now() - me.typingAt < 2500 };
      if (changed) { req.base = b.version; req.body = now.body; req.title = now.title; }
      me.inflight = true; if (changed) st("Saving for everyone\u2026", "saving");
      let r = null;
      try { r = await api.liveNote(o.id, req); me.fails = 0; }
      catch (e) {
        me.inflight = false; me.fails++;
        if (e && (e.status === 404 || e.status === 403)) { st("This note is no longer shared with you.", "gone"); me.stopped = true; try { o.onGone && o.onGone(); } catch (x) {} return; }
        st(e && e.status === 429 ? "Slowing down\u2026" : "Offline \u00b7 your edits are kept and sent when you're back", "err");
        return later(Math.min(20000, 1500 * Math.pow(2, me.fails)));
      }
      me.inflight = false;
      if (me.stopped) return;
      if (r.saved && changed) { me.base = { version: r.version, title: now.title, body: now.body }; try { o.onBase && o.onBase(me.base); } catch (e) {} }
      if (r.note) {
        const cur = o.get(), theirs = r.note, base = me.base || theirs;
        const body = merge3(base.body, cur.body, theirs.body);
        const title = cur.title !== base.title && cur.title !== theirs.title ? cur.title : theirs.title;
        me.base = { version: theirs.version, title: theirs.title, body: theirs.body };
        try { o.onBase && o.onBase(me.base); } catch (e) {}
        if (body !== cur.body || title !== cur.title) { try { o.set({ title, body }, pos => mapPos(cur.body, body, pos), theirs); } catch (e) {} }
        if (body !== theirs.body || title !== theirs.title) me.again = true;
        try { o.onRemote && o.onRemote(theirs); } catch (e) {}
      }
      try { o.onPeers && o.onPeers(r.peers || []); } catch (e) {}
      const dirty = (() => { const c = o.get(), b2 = me.base; return !b2 || c.body !== b2.body || c.title !== b2.title; })();
      st(dirty ? "Editing\u2026" : "Saved for everyone", dirty ? "editing" : "ok");
      if (me.again || (dirty && Date.now() - me.typingAt > 300)) { me.again = false; return later(dirty ? 120 : 60); }
      later(dirty ? 350 : vis() ? (o.every || 1200) : 5000);
    }
    const api2 = {
      // first: the last version this device synced ({version, title, body}); without it the device's text is taken as the base,
      // so whatever the Worker holds wins (stale local text never overwrites newer remote text)
      start(first) { const c = o.get(); me.base = first ? { version: first.version || 0, title: first.title, body: first.body } : { version: 0, title: c.title, body: c.body }; tick(); return api2; },
      input() { me.typingAt = Date.now(); if (me.stopped) return; clearTimeout(me.t); me.t = setTimeout(tick, 350); },
      now() { clearTimeout(me.t); tick(); },
      stop() { if (me.stopped) return; me.stopped = true; clearTimeout(me.t); const n = o.get && o.get(), b = me.base; if (n && b && (n.body !== b.body || n.title !== b.title)) api.liveNote(o.id, { v: b.version, base: b.version, body: n.body, title: n.title, leave: true }).catch(() => {}); else api.liveNote(o.id, { v: b ? b.version : 0, leave: true }).catch(() => {}); },
      get base() { return me.base; }, get stopped() { return me.stopped; }, id: o.id
    };
    return api2;
  }
  // where a caret sits inside a textarea, in px (a mirror div with the same text up to the caret)
  function caretXY(ta, pos) {
    const cs = getComputedStyle(ta), d = document.createElement("div");
    ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderLeftWidth", "boxSizing", "tabSize", "wordSpacing", "textIndent"].forEach(k => { d.style[k] = cs[k]; });
    d.style.cssText += ";position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;word-wrap:break-word;top:0;left:-9999px;width:" + ta.clientWidth + "px";
    d.textContent = ta.value.slice(0, pos); const sp = document.createElement("span"); sp.textContent = "\u200b"; d.appendChild(sp);
    document.body.appendChild(d); const x = sp.offsetLeft, y = sp.offsetTop, h = sp.offsetHeight; d.remove();
    return { x: x - ta.scrollLeft, y: y - ta.scrollTop, h };
  }
  const hue = s => { let h = 7; for (const ch of String(s || "")) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const api = { merge3, mapPos, live, caretXY, hue, _hunks: (a, b) => hunks(toks(a), toks(b)) };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.BibleyCollab = api;
})(typeof window !== "undefined" ? window : null);
