/* bibley-share.js - Bibley 8.4.1 (2026-11-30): share links for Writings.
   Writings live on Bibley's Tab server (bibley.sites.tab.bot, SQLite). A share link is a read-only SNAPSHOT kept by the
   Supabase function "bibley" (table bw_shares), taken with the sharer's own Bibley token:
     POST   /api/shares {writing_id}       (author or an editor)   -> {share:{share_id,...}}; returns the active one if there is one
     PUT    /api/shares/:id/refresh        re-reads the writing from Tab (called after every save of a shared writing)
     GET    /api/shares?writing_id=...     the active share for a writing you can edit, or {share:null}
     DELETE /api/shares/:id                the author turns the link off
     GET    /api/public/:share_id          no sign-in: {title, body, author, date}; 404 = not shared anymore
   Link: https://olivercraftboycompany-design.github.io/Bibley-/?w=<share_id> (the GitHub Pages copy is the live app: the
   Android app loads its data from there and the bibley.sites.tab.bot copy is an older build).
   Opening a ?w= link shows a clean read-only page (no sign-in): title, author, date and the body drawn by the Study
   Notebook's renderer (everything escaped first), with an Open Bibley button.
   Stored: "bibley_writing_shares_v1" {writingId: {s: shareId, u: username, at}} (which writings have a link, on this device).
   9.7 (2026-12-04): readers can share too. For a writing they can't edit, the sheet first asks the server (GET, then the
   same Create link step as authors, POST); if a public link exists or can be made it shows exactly like the author's,
   minus Turn off link. If the server refuses (401/403/404) or can't be reached, it offers the in-app link
   PAGES?wr=<writing_id> instead ("Anyone with Bibley can open this"), which bibley-writings.js opens straight to the
   writing (signed-out visitors sign in first, then land on it). Refusals are remembered for the session.
   Public: window.BibleyShare = { sheet(w), afterSave(writingId), dropWriting(writingId), link(shareId), appLink(writingId), shareFor(writingId), showPublic(id) } */
(() => {
  "use strict";
  if (window.BibleyShare) return;
  const SHARE_API = "https://uofemjzghwmyaewsonbl.supabase.co/functions/v1/bibley";
  const PAGES = "https://olivercraftboycompany-design.github.io/Bibley-/";
  const K_ACC = "bibley_account_v1", K_MAP = "bibley_writing_shares_v1";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, ms) => { try { const FX = window.BibleyFX; if (FX && FX.ui && FX.ui.toast) return FX.ui.toast(m, ms); } catch {} };
  const sv = (d, s) => '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const I = {
    link: sv('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>', 18),
    copy: sv('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h3.5"/>', 18),
    share: sv('<path d="M12 3.5v11M7.5 8L12 3.5 16.5 8"/><path d="M5 12.5v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', 18),
    off: sv('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/><path d="M4 4l16 16"/>', 18),
    x: sv('<path d="M6 6l12 12M18 6L6 18"/>', 18), book: sv('<path d="M4.5 5.5c2.6-1 5.1-1 7.5.6 2.4-1.6 4.9-1.6 7.5-.6v13c-2.6-1-5.1-1-7.5.6-2.4-1.6-4.9-1.6-7.5-.6z"/><path d="M12 6.1v13"/>', 18),
    globe: sv('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/>', 18)
  };
  const link = id => PAGES + "?w=" + encodeURIComponent(id);
  const appLink = wid => PAGES + "?wr=" + encodeURIComponent(wid);     // 9.7: opens the writing inside Bibley

  /* ---------- account + API ---------- */
  function acc() { try { const a = JSON.parse(localStorage.getItem(K_ACC)); return a && a.token && a.user ? a : null; } catch { return null; } }
  function mkErr(kind, status, msg) { const e = new Error(msg); e.kind = kind; e.status = status; return e; }
  async function call(path, opts) {
    opts = opts || {}; const a = opts.anon ? null : acc();
    if (!opts.anon && !a) throw mkErr("signedout", 401, "Sign in to share writings");
    const h = { "Content-Type": "application/json" };
    if (a) { let cred = a.token; try { if (window.BibleyServer && window.BibleyServer.socialAuth) cred = await window.BibleyServer.socialAuth(a); } catch { throw mkErr("signedout", 401, "Sign in to share writings"); } h.Authorization = "Bearer " + cred; }   // 10.10.6: see bibley-server.js socialAuth
    let r; try { r = await fetch(SHARE_API + path, { method: opts.method || "GET", headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined, cache: "no-store" }); }
    catch { throw mkErr("offline", 0, "You're offline. Sharing needs a connection."); }
    let j = null; try { j = await r.json(); } catch {}
    if (r.ok && j && j.ok !== false) return j;
    const msg = (j && j.error) || ("Server error " + r.status);
    throw mkErr(r.status === 401 ? "signedout" : r.status === 403 ? "forbidden" : r.status === 404 ? "notfound" : r.status === 429 ? "limit" : "server", r.status, msg);
  }
  const errText = e => e.kind === "offline" ? "You're offline. Sharing needs a connection." : e.kind === "signedout" ? "Your sign-in has ended. Sign in again to share." : (e.message || "Something went wrong");

  /* ---------- writing -> share map ---------- */
  const mapGet = () => { try { const m = JSON.parse(localStorage.getItem(K_MAP)); return m && typeof m === "object" && !Array.isArray(m) ? m : {}; } catch { return {}; } };
  const mapSet = m => { try { localStorage.setItem(K_MAP, JSON.stringify(m)); } catch {} };
  const uname = () => { const a = acc(); return a ? a.user.username : ""; };
  function shareFor(wid) { const r = mapGet()[wid]; return r && r.s && r.u === uname() ? r.s : null; }
  function mapPut(wid, sid) { const m = mapGet(); m[wid] = { s: sid, u: uname(), at: Date.now() }; mapSet(m); }
  function mapDrop(wid) { const m = mapGet(); if (m[wid]) { delete m[wid]; mapSet(m); } }
  const checked = new Map();              // writingId -> share id or "" (looked up on the server this session)
  async function lookup(wid) {
    const local = shareFor(wid); if (local) return local;
    if (checked.has(wid)) return checked.get(wid) || null;
    const j = await call("/api/shares?writing_id=" + encodeURIComponent(wid));
    const sid = j.share && j.share.share_id ? j.share.share_id : "";
    checked.set(wid, sid); if (sid) mapPut(wid, sid);
    return sid || null;
  }
  // after every successful save of a writing: if it has a link, re-snapshot it so the shared copy stays current
  async function afterSave(wid) {
    if (!wid || !acc()) return false;
    let sid = null; try { sid = await lookup(wid); } catch { return false; }
    if (!sid) return false;
    try { await call("/api/shares/" + encodeURIComponent(sid) + "/refresh", { method: "PUT" }); return true; }
    catch (e) { if (e.kind === "notfound") { mapDrop(wid); checked.set(wid, ""); } return false; }
  }
  // the writing was deleted: turn its link off too (the server also does this on the next refresh)
  async function dropWriting(wid) {
    const sid = shareFor(wid) || checked.get(wid); mapDrop(wid); checked.set(wid, "");
    if (sid) try { await call("/api/shares/" + encodeURIComponent(sid), { method: "DELETE" }); } catch {}
  }

  /* ---------- share sheet (works over Writings and the Study Notebook) ---------- */
  let sh = null;
  function host() {
    if (sh && sh.isConnected) return sh;
    sh = document.createElement("div"); sh.className = "bsh-modal"; sh.hidden = true;
    sh.addEventListener("click", e => { if (e.target === sh) closeSheet(); });
    document.body.appendChild(sh); return sh;
  }
  function onKey(e) { if (e.key === "Escape" && sh && !sh.hidden) { e.stopPropagation(); e.preventDefault(); closeSheet(); } }
  function closeSheet() { if (!sh) return; sh.hidden = true; sh.innerHTML = ""; document.removeEventListener("keydown", onKey, true); }
  function paint(title, html, wire) {
    const m = host();
    m.innerHTML = '<div class="bsh-box" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="bsh-h"><b>' + esc(title) + '</b><button type="button" class="bsh-x" data-a="x" aria-label="Close">' + I.x + '</button></div><div class="bsh-b">' + html + "</div></div>";
    m.hidden = false; m.querySelector('[data-a="x"]').onclick = closeSheet; if (wire) wire(m.querySelector(".bsh-b"));
  }
  const isAuthor = w => !!(w && (w.is_author || (w.author && w.author.username === uname())));
  const isEditor = w => !!(w && (w.can_edit || isAuthor(w)));
  const refused = new Set();              // 9.7: writings whose public link the server refused this reader (this session)
  const refusal = e => e && (e.kind === "signedout" || e.kind === "forbidden" || e.kind === "notfound" || e.status === 405);
  async function sheet(w) {
    if (!w || !w.id) return;
    document.addEventListener("keydown", onKey, true);
    const title = w.title || "Untitled";
    if (!acc()) { paint("Share link", '<p class="bsh-p">Sign in to your Bibley account to share a link to this writing.</p>'); return; }
    if (!isEditor(w)) return readerSheet(w);
    paint("Share link", '<div class="bsh-sk"><i></i><i></i></div>');
    let sid = null;
    try { sid = await lookup(w.id); }
    catch (e) { return paint("Share link", '<p class="bsh-p">' + esc(errText(e)) + '</p><div class="bsh-col"><button type="button" class="fx-btn" data-a="re">Try again</button></div>', b => { b.querySelector('[data-a="re"]').onclick = () => sheet(w); }); }
    if (sid) return showLink(w, sid);
    paint("Share link", '<div class="bsh-pv"><b>' + esc(title) + "</b></div>" +
      '<p class="bsh-pub">' + I.globe + "<span>Anyone with the link can read this writing, even without Bibley. They can't edit it or see its comments. You can turn the link off any time.</span></p>" +
      '<p class="bsh-err" role="alert" hidden></p><div class="bsh-col"><button type="button" class="fx-btn primary" data-a="make">' + I.link + "<span>Create link</span></button>" +
      '<button type="button" class="fx-btn" data-a="no">Cancel</button></div>', b => {
      b.querySelector('[data-a="no"]').onclick = closeSheet;
      const go = b.querySelector('[data-a="make"]'), err = b.querySelector(".bsh-err");
      go.onclick = async () => {
        go.disabled = true; go.lastChild.textContent = "Creating\u2026"; err.hidden = true;
        try { const j = await call("/api/shares", { method: "POST", body: { writing_id: w.id } }); const s = j.share.share_id; mapPut(w.id, s); checked.set(w.id, s); showLink(w, s, true); }
        catch (e) { go.disabled = false; go.lastChild.textContent = "Create link"; err.textContent = e.kind === "forbidden" ? "Only the author and their editors can share this writing." : errText(e); err.hidden = false; }
      };
    });
  }
  /* ---------- 9.7: a reader (can't edit) shares ---------- */
  async function readerSheet(w) {
    const title = w.title || "Untitled";
    if (refused.has(w.id)) return appSheet(w);
    paint("Share", '<div class="bsh-sk"><i></i><i></i></div>');
    let sid = null;
    try { sid = await lookup(w.id); }
    catch (e) { if (refusal(e)) refused.add(w.id); return appSheet(w); }      // refused or unreachable: the in-app link still works
    if (!sh || sh.hidden) return;
    if (sid) return showLink(w, sid);
    paint("Share", '<div class="bsh-pv"><b>' + esc(title) + "</b></div>" +
      '<p class="bsh-pub">' + I.globe + "<span>Make a public link: anyone with the link can read this writing, even without Bibley. They can't edit it or see its comments. Only the author can turn the link off.</span></p>" +
      '<p class="bsh-err" role="alert" hidden></p><div class="bsh-col"><button type="button" class="fx-btn primary" data-a="make">' + I.link + "<span>Create public link</span></button>" +
      '<button type="button" class="fx-btn" data-a="app">' + I.book + "<span>Share a Bibley link instead</span></button>" +
      '<button type="button" class="fx-btn" data-a="no">Cancel</button></div>', b => {
      b.querySelector('[data-a="no"]').onclick = closeSheet;
      b.querySelector('[data-a="app"]').onclick = () => appSheet(w);
      const go = b.querySelector('[data-a="make"]'), err = b.querySelector(".bsh-err");
      go.onclick = async () => {
        go.disabled = true; go.lastChild.textContent = "Creating\u2026"; err.hidden = true;
        try { const j = await call("/api/shares", { method: "POST", body: { writing_id: w.id } }); const s = j && j.share && j.share.share_id; if (!s) throw mkErr("server", 0, "No link came back"); mapPut(w.id, s); checked.set(w.id, s); showLink(w, s, true); }
        catch (e) {
          if (refusal(e)) { refused.add(w.id); return appSheet(w, true); }
          go.disabled = false; go.lastChild.textContent = "Create public link"; err.textContent = errText(e) + " You can share a Bibley link instead."; err.hidden = false;
        }
      };
    });
  }
  // the in-app link: opens Bibley straight to this writing in the Writings tab
  function appSheet(w, noPublic) {
    const url = appLink(w.id), title = w.title || "Untitled";
    paint("Share", '<div class="bsh-pv"><b>' + esc(title) + "</b>" + (w.author ? "<span>by " + esc(w.author.display_name || w.author.username || "") + "</span>" : "") + "</div>" +
      '<label class="bsh-url"><input readonly value="' + esc(url) + '" aria-label="Bibley link"></label>' +
      '<div class="bsh-row"><button type="button" class="fx-btn primary" data-a="copy">' + I.copy + "<span>Copy link</span></button>" + '<button type="button" class="fx-btn" data-a="share">' + I.share + "<span>Share\u2026</span></button></div>" +
      '<p class="bsh-pub bsh-app">' + I.book + "<span><b>Anyone with Bibley can open this.</b> The link opens this writing in Bibley's Writings tab. People who aren't signed in are asked to sign in first, then it opens.</span></p>" +
      '<p class="bsh-note">' + (noPublic ? "Only the author and their editors can make a public link that works without Bibley." : "A public link that works without Bibley can only be made by the author or their editors.") + "</p>", b => {
      const inp = b.querySelector("input"); inp.onfocus = () => inp.select();
      b.querySelector('[data-a="copy"]').onclick = () => copy(url);
      b.querySelector('[data-a="share"]').onclick = () => shareOut(title, url);
    });
  }
  async function shareOut(title, url) {
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title: title || "A writing on Bibley", text: (title || "A writing") + " \u2014 on Bibley", url }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    copy((title ? title + " \u2014 on Bibley\n" : "") + url, "Title and link copied");
  }
  function showLink(w, sid, fresh) {
    const url = link(sid), canShare = typeof navigator.share === "function", author = isAuthor(w), editor = isEditor(w);
    paint("Share link", (fresh ? '<p class="bsh-ok">Link created \u2713</p>' : "") +
      '<div class="bsh-pv"><b>' + esc(w.title || "Untitled") + "</b></div>" +
      '<label class="bsh-url"><input readonly value="' + esc(url) + '" aria-label="Share link"></label>' +
      '<div class="bsh-row"><button type="button" class="fx-btn primary" data-a="copy">' + I.copy + "<span>Copy link</span></button>" + (canShare ? '<button type="button" class="fx-btn" data-a="share">' + I.share + "<span>Share\u2026</span></button>" : "") + "</div>" +
      '<p class="bsh-note">Anyone with the link can read it without signing in. ' + (editor ? "It shows your latest version each time you save." : "It shows the author\u2019s latest saved version.") + "</p>" +
      (author ? '<button type="button" class="fx-btn small bsh-off" data-a="off">' + I.off + "<span>Turn off link</span></button>" : '<p class="bsh-note">Only the author can turn this link off.</p>'), b => {
      const inp = b.querySelector("input"); inp.onfocus = () => inp.select();
      b.querySelector('[data-a="copy"]').onclick = () => copy(url);
      const s = b.querySelector('[data-a="share"]'); if (s) s.onclick = async () => { try { await navigator.share({ title: w.title || "A writing on Bibley", text: (w.title || "A writing") + " \u2014 on Bibley", url }); } catch (e) { if (!e || e.name !== "AbortError") copy(url); } };
      const off = b.querySelector('[data-a="off"]'); if (off) off.onclick = () => confirmOff(w, sid);
    });
  }
  function confirmOff(w, sid) {
    paint("Turn off this link?", '<p class="bsh-p">People who open the link will see \u201cThis writing isn\u2019t shared anymore.\u201d The writing stays in Writings. You can make a new link later.</p>' +
      '<p class="bsh-err" role="alert" hidden></p><div class="bsh-row"><button type="button" class="fx-btn" data-a="no">Keep it</button><button type="button" class="fx-btn primary bsh-danger" data-a="yes">Turn off</button></div>', b => {
      b.querySelector('[data-a="no"]').onclick = () => showLink(w, sid);
      const y = b.querySelector('[data-a="yes"]'), err = b.querySelector(".bsh-err");
      y.onclick = async () => {
        y.disabled = true; y.textContent = "Turning off\u2026";
        try { await call("/api/shares/" + encodeURIComponent(sid), { method: "DELETE" }); }
        catch (e) { if (e.kind !== "notfound") { y.disabled = false; y.textContent = "Turn off"; err.textContent = e.kind === "forbidden" ? "Only the author can turn this link off." : errText(e); err.hidden = false; return; } }
        mapDrop(w.id); checked.set(w.id, ""); closeSheet(); toast("Link turned off");
      };
    });
  }
  async function copy(t, okMsg) {
    let ok = false;
    try { const FX = window.BibleyFX; if (FX && FX.ui && FX.ui.copyText) ok = await FX.ui.copyText(t); else { await navigator.clipboard.writeText(t); ok = true; } } catch {}
    if (!ok) try { const ta = document.createElement("textarea"); ta.value = t; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove(); } catch {}
    toast(ok ? (okMsg || "Link copied") : "Couldn't copy. Press and hold the link to copy it.");
  }

  /* ---------- public read-only view (?w=<share_id>) ---------- */
  let pv = null;
  function fullDate(t) { try { return t ? new Date(+t).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }) : ""; } catch { return ""; } }
  function render(md) {
    const NB = window.BibleyStudyNB;
    if (NB && NB._test && typeof NB._test.render === "function") { try { return NB._test.render(String(md || "")); } catch {} }
    return String(md || "").split(/\n{2,}/).map(p => "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>").join("");
  }
  const waitNB = () => new Promise(res => { let n = 0; const t = setInterval(() => { if ((window.BibleyStudyNB && window.BibleyStudyNB._test) || ++n > 40) { clearInterval(t); res(); } }, 100); if (window.BibleyStudyNB) { clearInterval(t); res(); } });
  function closePublic() {
    if (pv) { pv.remove(); pv = null; }
    document.documentElement.classList.remove("bsh-pub-on");
    try { const u = new URL(location.href); u.searchParams.delete("w"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); } catch {}
  }
  async function showPublic(sid) {
    document.documentElement.classList.add("bsh-pub-on");
    if (!pv) {
      pv = document.createElement("section"); pv.className = "bsh-pv-root"; pv.setAttribute("aria-label", "Shared writing");
      document.body.appendChild(pv);
      pv.addEventListener("click", e => {
        if (e.target.closest('[data-a="open"]')) { e.preventDefault(); closePublic(); return; }
        const r = e.target.closest(".snb-ref[data-ref]");
        if (r) { e.preventDefault(); const [b, c, v, ve] = r.dataset.ref.split(",").map(Number); const vs = v && ve ? Array.from({ length: Math.min(ve - v + 1, 60) }, (_, i) => v + i) : null; closePublic(); setTimeout(() => { try { window.BibleyFX.jumpToVerse(b, c, v || null, vs); } catch {} }, 120); return; }
        if (e.target.closest(".snb-cb")) e.preventDefault();
      });
    }
    const frame = (inner) => '<header class="bsh-top"><span class="bsh-brand">' + I.book + "<b>Bibley</b></span>" + '<button type="button" class="fx-btn small primary" data-a="open">Open Bibley</button></header><div class="bsh-scroll">' + inner + "</div>";
    pv.innerHTML = frame('<article class="bsh-art"><div class="bsh-sk bsh-skb"><i></i><i></i><i></i><i></i></div></article>');
    let j = null, err = null;
    try { j = await call("/api/public/" + encodeURIComponent(sid), { anon: true }); } catch (e) { err = e; }
    if (!pv) return;
    if (err) {
      const gone = err.kind === "notfound";
      pv.innerHTML = frame('<div class="bsh-state">' + I.off + "<b>" + (gone ? "This writing isn't shared anymore." : err.kind === "limit" ? "Lots of people are reading right now" : "Couldn't load this writing") + "</b><span>" +
        (gone ? "Its author turned the link off, or it was deleted." : err.kind === "limit" ? "Wait a minute, then try again." : err.kind === "offline" ? "You're offline. Connect and try again." : "Try again in a moment.") + "</span>" +
        (gone ? "" : '<button type="button" class="fx-btn small" data-a="re">Try again</button>') + '<button type="button" class="fx-btn primary" data-a="open">Open Bibley</button></div>');
      const re = pv.querySelector('[data-a="re"]'); if (re) re.onclick = () => showPublic(sid);
      return;
    }
    await waitNB(); if (!pv) return;
    try { document.title = (j.title || "A writing") + " \u2014 Bibley"; } catch {}
    pv.innerHTML = frame('<article class="bsh-art"><h1 class="bsh-title">' + esc(j.title || "Untitled") + "</h1>" +
      '<div class="bsh-by">by <b>' + esc(j.author || "Someone") + "</b>" + (j.date ? " \u00b7 " + esc(fullDate(j.date)) : "") + "</div>" +
      '<div class="snb-body bsh-body">' + (render(j.body) || '<p class="bsh-faint">Nothing written yet</p>') + "</div>" +
      '<footer class="bsh-foot"><span>Shared from Bibley, a Bible reader and study notebook.</span><button type="button" class="fx-btn primary" data-a="open">Open Bibley</button></footer></article>');
    pv.querySelectorAll(".bsh-body .snb-cb").forEach(b => { b.disabled = true; b.tabIndex = -1; });
  }
  function boot() {
    let sid = ""; try { sid = new URLSearchParams(location.search).get("w") || ""; } catch {}
    if (sid && /^[A-Za-z0-9_-]{8,64}$/.test(sid)) showPublic(sid); else if (sid) { showPublic("x"); }
    else document.documentElement.classList.remove("bsh-pub-on");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

  window.BibleyShare = { version: "9.7", sheet, afterSave, dropWriting, link, appLink, shareFor, showPublic, closePublic, KEY: K_MAP, API: SHARE_API, PAGES, _test: { call, lookup, mapGet, refused } };
})();
