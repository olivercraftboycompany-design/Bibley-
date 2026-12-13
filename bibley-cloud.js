/* bibley-cloud.js - Bibley 10.1 (2026-12-06): Cloud AI on Bibley's own server, Request unlimited, Admin dashboard.
   window.BibleyCloudAI answers Study Assistant questions through Bibley's server on Cloudflare (bibley-server.js,
   POST /api/ai/chat: Workers AI, kept lean: ~500 tokens in, up to 220 out, answers of about 160 words, recent history
   trimmed by the server) and returns 2-3 follow-up question chips written by a second small model. Each person gets
   50 Cloud AI replies a day (10.2: 100 Bibley Cloud replies; counted on the server, resets 00:00 UTC). When they are used, or the server's free
   daily AI budget runs out, the Study Assistant answers with Bibley 3.0 on this device instead (index.html), and Cloud AI
   comes back after the reset. Any other server problem falls back to the existing Groq/Gemini proxy (bibley-ai.js).
   Only accounts on the new server use it (the count needs an account); everyone else keeps the existing Cloud AI.
   Request unlimited: a short reason, stored on the server; an admin approves or denies it. Unlimited = the shared daily
   pool until it runs out, then Bibley 3.0 on this device.
   Admin dashboard: only for usernames in the server's ADMIN_USERS setting (the server checks; /api/auth/me says is_admin).
   Stored: "bibley_cloud_ai_pause_v1" {until, code} (device-only, not synced): Cloud AI is resting until the reset.
   10.2 (2026-12-06): Bibley Cloud. The Study Assistant picks "Bibley Cloud 3.0" (lighter, faster) or "Bibley Cloud 4.0"
   (fuller answers) in the AI picker (bibley-local-ai.js). ask(.., {model:"bc3"|"bc4"|"bcl", context}) sends only the reading
   context; the server writes the Bibley persona (the same voice as on-device Bibley 3.0 / 4.0). Everyone gets 100 Bibley
   Cloud replies a day shared by both models (the server's AI_DAILY_LIMIT); the old Gemma "Cloud AI" is now only what 10.1
   apps still get, so in 10.2 Bibley Cloud is the one cloud on Bibley's own server. Request unlimited and the admin
   dashboard are unchanged (the dashboard now also shows replies per model).
   Public: window.BibleyCloudAI = { available(), ask(system, messages, {model, context}), quota(force), openUnlimited(), openAdmin(), isAdmin(), resetText(t), MODELS, modelName(id), status() } */
(() => {
  "use strict";
  if (window.BibleyCloudAI) return;
  const S = window.BibleyServer;
  if (!S) return;
  const K_ACC = "bibley_account_v1", K_PAUSE = "bibley_cloud_ai_pause_v1";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, ms) => { try { const FX = window.BibleyFX; if (FX && FX.ui && FX.ui.toast) return FX.ui.toast(m, ms); } catch {} try { if (window.bibleyToast) window.bibleyToast(m); } catch {} };
  const acc = () => { try { const a = JSON.parse(localStorage.getItem(K_ACC)); return a && a.token && a.user ? a : null; } catch { return null; } };
  const sv = (d, s) => '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const I = { back: sv('<path d="M14.5 6l-6 6 6 6"/>'), spark: sv('<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 16.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>', 24),
    refresh: sv('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>', 18), ok: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16), no: sv('<path d="M6 6l12 12M18 6L6 18"/>', 16) };

  async function api(path, opts) {
    opts = opts || {};
    const a = acc(); if (!a || !S.onNew(a)) { const e = new Error("Sign in to an account on Bibley's new server"); e.kind = "signedout"; throw e; }
    let r;
    try { r = await fetch(S.NEW + path, { method: opts.method || "GET", headers: { "Content-Type": "application/json", Authorization: "Bearer " + a.token }, body: opts.body ? JSON.stringify(opts.body) : undefined, cache: "no-store", signal: opts.signal }); }
    catch (e) { const err = new Error("offline"); err.offline = true; throw err; }
    let j = null; try { j = await r.json(); } catch {}
    if (!r.ok || !j || j.ok === false) { const err = new Error((j && j.error) || ("Server error " + r.status)); err.status = r.status; err.code = j && j.code; err.fallback = j && j.fallback; err.data = j; throw err; }
    return j;
  }

  /* ---------- Cloud AI ---------- */
  const pause = () => { try { const p = JSON.parse(localStorage.getItem(K_PAUSE)); return p && p.until > Date.now() ? p : null; } catch { return null; } };
  function available() { const a = acc(); return !!(a && S.onNew(a)) && navigator.onLine !== false && !pause(); }
  let q = null, qAt = 0;
  async function quota(force) { if (!force && q && Date.now() - qAt < 60000) return q; q = await api("/api/ai/quota"); qAt = Date.now(); return q; }
  function resetText(t) { try { return new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); } catch { return "midnight UTC"; } }
  // messages: [{role, content}], newest last (the question). Resolves {text, suggest, remaining, limit, unlimited}.
  const MODELS = [{ id: "bc4", name: "Bibley Cloud 4.0", about: "Fuller answers \u00b7 Bibley's own server" }, { id: "bc3", name: "Bibley Cloud 3.0", about: "Quick, lighter answers \u00b7 Bibley's own server" }, { id: "bcl", name: "Bibley Xeon", about: "Bibley's own small AI \u00b7 fast" }];   // 10.10.7: Bibley Xeon
  const modelName = id => (MODELS.find(m => m.id === id) || MODELS[0]).name;
  // where Bibley Cloud stands for this person: "ok" | "signedout" | "tab" (not moved yet) | "offline" | "paused"
  function status() { const a = acc(); if (!a) return "signedout"; if (!S.onNew(a)) return "tab"; if (navigator.onLine === false) return "offline"; if (pause()) return "paused"; return "ok"; }
  async function ask(system, messages, opts) {
    opts = opts || {};
    const body = opts.model ? { model: opts.model, context: opts.context || "", messages: messages.slice(-9), chips: true } : { system, messages: messages.slice(-9), chips: true };
    try {
      const r = await api("/api/ai/chat", { method: "POST", body, signal: opts.signal });
      q = Object.assign({}, q || {}, { used: r.used, limit: r.limit, remaining: r.remaining, unlimited: r.unlimited, reset_at: r.reset_at }); qAt = Date.now();
      return r;
    } catch (e) {
      if (e.fallback === "local") { try { localStorage.setItem(K_PAUSE, JSON.stringify({ until: (e.data && e.data.reset_at) || Date.now() + 3600e3, code: e.code })); } catch {} pillSoon(); }
      throw e;
    }
  }
  function note(r) { const n = r.model && r.model !== "Bibley Cloud" ? r.model : "Bibley Cloud"; return r.unlimited ? n + " \u00b7 unlimited" : n + " \u00b7 " + r.remaining + " of " + r.limit + " left today"; }
  function capNote(e) {
    const t = resetText(e && e.data && e.data.reset_at || (pause() || {}).until);
    if (e && e.code === "ip_cap") return "A lot of Bibley Cloud questions came from your network today, so Bibley 3.0 on this device answered. Bibley Cloud is back at " + t + ".";   // 10.10.5
    if (e && e.code === "budget") return "Bibley Cloud has used today's free budget, so Bibley 3.0 on this device answered. Bibley Cloud is back at " + t + ".";
    return "You've used today's " + ((e && e.data && e.data.limit) || 100) + " Bibley Cloud replies, so Bibley 3.0 on this device answered. Bibley Cloud is back at " + t + ".";
  }

  /* ---------- a full-screen sheet (same look as Move my account, bibley-move.css) ---------- */
  function sheet(title, cls) {
    const el = document.createElement("section"); el.className = "bmv " + (cls || ""); el.setAttribute("role", "dialog"); el.setAttribute("aria-label", title);
    el.innerHTML = '<header class="bmv-h"><button type="button" class="bmv-hb" data-x aria-label="Back">' + I.back + '</button><div class="bmv-ht">' + esc(title) + '</div><span class="bmv-hr"></span></header><div class="bmv-scroll"><div class="bmv-body"></div></div>';
    document.body.appendChild(el);
    const close = fromPop => { el.classList.remove("open"); document.documentElement.classList.remove("bmv-on"); setTimeout(() => el.remove(), 250); window.removeEventListener("popstate", onPop); if (!fromPop) { try { if (history.state && history.state.bcl) history.back(); } catch {} } };
    const onPop = () => close(true);
    el.querySelector("[data-x]").onclick = () => close();
    requestAnimationFrame(() => { el.classList.add("open"); document.documentElement.classList.add("bmv-on"); });
    try { history.pushState({ bcl: 1 }, ""); } catch {}
    window.addEventListener("popstate", onPop);
    return { el, body: el.querySelector(".bmv-body"), right: el.querySelector(".bmv-hr"), close };
  }

  /* ---------- Request unlimited ---------- */
  async function openUnlimited() {
    const a = acc();
    if (!a || !S.onNew(a)) { await bAlert(a ? "Move your account to Bibley's new server first (Settings > Account & Cloud Sync > Move my account). Then you can ask for unlimited Bibley Cloud." : "Sign in first in Settings > Account & Cloud Sync.", { title: "Request unlimited" }); return; }
    const sh = sheet("Request unlimited", "bcl-unl");
    const paint = (qq, err) => {
      const prevTa = sh.body.querySelector("textarea"), typed = prevTa ? prevTa.value : null;   // a repaint never loses what they typed
      const r = qq && qq.request, st = r && r.status;
      const used = qq ? (qq.unlimited ? "Unlimited" : qq.used + " of " + qq.limit + " used today") : "Checking\u2026";
      const pct = qq && !qq.unlimited ? Math.min(100, Math.round(qq.used / qq.limit * 100)) : qq && qq.unlimited ? 100 : 0;
      let h = '<div class="bmv-hero"><span class="bmv-hic">' + I.spark + '</span><h2>Bibley Cloud</h2><p>Every account gets <b>' + (qq ? qq.limit : 100) + " Bibley Cloud replies a day</b> (Bibley Cloud 3.0, 4.0 and Bibley Xeon together). After that, Bibley 3.0 answers on your device until the count resets" + (qq ? " at " + esc(resetText(qq.reset_at)) : "") + ".</p></div>" +
        '<div class="bmv-card bcl-q"><div class="bcl-qh"><b>Today</b><span>' + esc(used) + '</span></div><div class="bcl-bar"><i style="width:' + pct + '%"></i></div></div>';
      if (st === "approved") h += '<div class="bmv-card bmv-done"><span class="bmv-big">' + I.ok + "</span><b>You have unlimited Bibley Cloud</b><p>You share Bibley's daily pool with everyone. If the pool runs out for the day, Bibley 3.0 on your device answers until it resets.</p></div>";
      else if (st === "pending") h += '<div class="bmv-card bcl-pend"><b>Request sent</b><p>\u201c' + esc(r.reason) + "\u201d</p><p class=\"bmv-fine\"><span>You'll see the answer here. You can change your reason and send it again.</span></p></div>";
      else if (st === "denied") h += '<div class="bmv-card bmv-err"><b>Not this time</b><p>Your last request wasn\'t approved. You can still use ' + (qq ? qq.limit : 100) + " replies a day, and send a new request below.</p></div>";
      if (st !== "approved") h += '<form class="bmv-form bcl-form"><label class="bmv-l">Why would unlimited help you?<textarea class="fx-input bcl-ta" name="reason" maxlength="500" rows="4" placeholder="e.g. I lead a weekly youth Bible study and prepare with Bibley">' + esc(st === "pending" ? r.reason : "") + '</textarea></label><div class="bcl-count"><span>0</span>/500</div>' +
        (err ? '<p class="bmv-ferr" role="alert">' + esc(err) + "</p>" : "") + '<button type="submit" class="fx-btn primary block">' + (st === "pending" ? "Update my request" : "Request unlimited") + "</button></form>" +
        '<p class="bmv-fine"><span>Unlimited means your replies come from Bibley\'s shared daily pool instead of your own ' + (qq ? qq.limit : 100) + '. When the pool is used up for the day, Bibley 3.0 on your device answers.</span></p>';
      sh.body.innerHTML = h;
      const f = sh.body.querySelector(".bcl-form");
      if (f) {
        const ta = f.reason, cnt = f.querySelector(".bcl-count span"), upd = () => { cnt.textContent = ta.value.length; }; if (typed) ta.value = typed; ta.oninput = upd; upd();
        f.onsubmit = async e => {
          e.preventDefault(); const reason = ta.value.trim();
          if (reason.length < 5) { paint(qq, "Write a short reason first."); return; }
          const b = f.querySelector("button"); b.disabled = true; b.textContent = "Sending\u2026";
          try { await api("/api/ai/unlimited", { method: "POST", body: { reason } }); toast("Request sent \u2713"); paint(await quota(true)); }
          catch (x) { paint(qq, x.offline ? "You're offline. Try again when you're connected." : String(x.message || x)); }
        };
      }
    };
    paint(null);
    try { paint(await quota(true)); } catch (e) { paint(null, e.offline ? "You're offline." : String(e.message || e)); }
  }

  /* ---------- Admin dashboard ---------- */
  let admin = null, adminAt = 0;
  async function isAdmin(force) {
    const a = acc(); if (!a || !S.onNew(a)) return false;
    if (!force && admin != null && Date.now() - adminAt < 300000 && admin.user === a.user.id) return admin.v;
    try { const j = await api("/api/auth/me"); admin = { user: a.user.id, v: !!j.is_admin }; adminAt = Date.now(); return admin.v; } catch { return false; }
  }
  function bars(rows, days) {
    const map = {}; (rows || []).forEach(r => map[r.day] = r.n);
    const list = []; for (let i = days - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); list.push([d, map[d] || 0]); }
    const max = Math.max(1, ...list.map(x => x[1]));
    return '<div class="bcl-chart">' + list.map(([d, n]) => '<span class="bcl-col" title="' + d + ": " + n + '"><i style="height:' + Math.max(n ? 6 : 2, Math.round(n / max * 100)) + '%"></i><em>' + (n || "") + "</em></span>").join("") + '</div><div class="bcl-axis"><span>' + list[0][0].slice(5) + "</span><span>today</span></div>";
  }
  async function openAdmin() {
    if (!(await isAdmin(true))) { await bAlert("The admin dashboard is only for Bibley's admins.", { title: "Admins only" }); return; }
    const sh = sheet("Admin dashboard", "bcl-adm");
    sh.right.innerHTML = '<button type="button" class="bmv-hb" aria-label="Refresh">' + I.refresh + "</button>";
    const load = async () => {
      sh.body.innerHTML = '<p class="bmv-fine"><span>Loading\u2026</span></p>';
      try {
        const [s, rq] = await Promise.all([api("/api/admin/stats"), api("/api/admin/requests")]);
        const ai = s.ai_today, pct = Math.min(100, Math.round(ai.neurons / ai.budget * 100));
        const tile = (n, t, sub) => '<div class="bcl-tile"><b>' + esc(n) + "</b><span>" + esc(t) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</div>";
        let h = '<div class="bcl-tiles">' + tile(s.total_users, "Total users", s.moved_from_tab + " moved from the old server") + tile(s.active_today, "Active today") +
          tile(s.writings, "Writings", s.comments + (s.comments === 1 ? " comment" : " comments")) + tile(ai.replies, "AI replies today", ai.people + " people") + "</div>";
        if (s.ai_models_today && s.ai_models_today.length) h += '<div class="bmv-gl">Replies by model today</div><div class="bmv-card bcl-models">' + s.ai_models_today.map(m => '<div class="bcl-qh"><b>' + esc(m.name) + "</b><span>" + m.replies + (m.replies === 1 ? " reply" : " replies") + " \u00b7 " + m.neurons + " neurons</span></div>").join("") + "</div>";
        h += '<div class="bmv-gl">Bibley Cloud budget today</div><div class="bmv-card bcl-q"><div class="bcl-qh"><b>' + ai.neurons + " of " + ai.budget + " neurons</b><span>" + (ai.exhausted ? "Used up" : pct + "%") + '</span></div><div class="bcl-bar' + (pct > 85 ? " hot" : "") + '"><i style="width:' + pct + '%"></i></div><p class="bmv-fine"><span>' + ai.limit_per_person + " replies per person per day \u00b7 resets 00:00 UTC (" + esc(resetText(Date.parse(s.day + "T00:00:00Z") + 864e5)) + " here)</span></p></div>";
        h += '<div class="bmv-gl">Sign-ups per day</div><div class="bmv-card">' + bars(s.signups_per_day, 14) + "</div>";
        h += '<div class="bmv-gl">Daily actives</div><div class="bmv-card">' + bars(s.daily_actives, 14) + "</div>";
        h += '<div class="bmv-gl">Unlimited requests \u00b7 ' + rq.items.length + " waiting</div>";
        h += rq.items.length ? '<div class="bcl-reqs">' + rq.items.map(r => '<div class="bmv-card bcl-req" data-u="' + esc(r.user_id) + '"><div class="bcl-rh"><b>' + esc(r.display_name || r.username) + "</b><small>@" + esc(r.username) + " \u00b7 " + esc(new Date(r.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })) + "</small></div><p>\u201c" + esc(r.reason) + '\u201d</p><div class="bmv-row"><button type="button" class="fx-btn" data-d="deny">' + I.no + 'Deny</button><button type="button" class="fx-btn primary" data-d="approve">' + I.ok + "Approve</button></div></div>").join("") + "</div>"
          : '<div class="bmv-card"><p class="bmv-fine"><span>No requests waiting.</span></p></div>';
        sh.body.innerHTML = h;
        sh.body.querySelectorAll(".bcl-req [data-d]").forEach(b => b.onclick = async () => {
          const card = b.closest(".bcl-req"), d = b.dataset.d, name = card.querySelector("small").textContent.split(" ")[0];
          if (d === "deny" && !(await bConfirm("Deny unlimited Bibley Cloud for " + name + "? They keep their " + (s.ai_today.limit_per_person || 100) + " replies a day.", { title: "Deny request?", okLabel: "Deny" }))) return;
          card.querySelectorAll("button").forEach(x => x.disabled = true);
          try { await api("/api/admin/requests/" + encodeURIComponent(card.dataset.u), { method: "POST", body: { decision: d } }); toast(d === "approve" ? "Approved \u2713 " + name + " has unlimited Bibley Cloud" : "Denied"); load(); }
          catch (e) { toast("Couldn't save: " + String(e.message || e).slice(0, 80)); card.querySelectorAll("button").forEach(x => x.disabled = false); }
        });
      } catch (e) { sh.body.innerHTML = '<div class="bmv-card bmv-err"><b>Couldn\'t load the dashboard</b><p>' + esc(e.offline ? "You're offline." : e.message) + "</p></div>"; }
    };
    sh.right.querySelector("button").onclick = load;
    load();
  }

  // the AI panel's engine pill says "Bibley Cloud" while it answers (bibley-local-ai.js)
  const pillSoon = () => setTimeout(() => { try { window.BibleyLocalAI && window.BibleyLocalAI.refreshPill && window.BibleyLocalAI.refreshPill(); } catch {} }, 0);
  window.addEventListener("bibley-sync-status", pillSoon); pillSoon();
  window.BibleyCloudAI = { available, ask, quota, note, capNote, openUnlimited, openAdmin, isAdmin, resetText, paused: pause, MODELS, modelName, status };
})();
