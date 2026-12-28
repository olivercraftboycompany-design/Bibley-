(() => {
  "use strict";
  if (window.BibleyCloudAI) return;
  const S = window.BibleyServer;
  if (!S) return;
  const API = window.BibleyAPI;
  const K_ACC = "bibley_account_v1", K_PAUSE = "bibley_cloud_ai_pause_v1";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, ms) => { try { const FX = window.BibleyFX; if (FX && FX.ui && FX.ui.toast) return FX.ui.toast(m, ms); } catch {} try { if (window.bibleyToast) window.bibleyToast(m); } catch {} };
  const acc = () => { try { const a = JSON.parse(localStorage.getItem(K_ACC)); return a && a.token && a.user ? a : null; } catch { return null; } };
  const sv = (d, s) => '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const I = { back: sv('<path d="M14.5 6l-6 6 6 6"/>'), spark: sv('<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 16.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>', 24),
    refresh: sv('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>', 18), ok: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16), no: sv('<path d="M6 6l12 12M18 6L6 18"/>', 16) };

  async function api(go, opts) {
    opts = opts || {};
    const a = acc(); if (!a || !S.onNew(a)) { const e = new Error("Sign in to an account on Bibley's new server"); e.kind = "signedout"; throw e; }
    let r;
    try { r = await go({ base: S.NEW, token: a.token, signal: opts.signal }); }
    catch (e) { const err = new Error("offline"); err.offline = true; throw err; }
    let j = null; try { j = await r.json(); } catch {}
    if (!r.ok || !j || j.ok === false) { const err = new Error((j && j.error) || ("Server error " + r.status)); err.status = r.status; err.code = j && j.code; err.fallback = j && j.fallback; err.data = j; throw err; }
    return j;
  }

  const pause = () => { try { const p = JSON.parse(localStorage.getItem(K_PAUSE)); return p && p.until > Date.now() ? p : null; } catch { return null; } };
  function available() { const a = acc(); return !!(a && S.onNew(a)) && navigator.onLine !== false && !pause(); }
  let q = null, qAt = 0;
  async function quota(force) { if (!force && q && Date.now() - qAt < 60000) return q; q = await api(c => API.aiQuota(c)); qAt = Date.now(); return q; }
  function resetText(t) { try { return new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); } catch { return "midnight UTC"; } }
  const MODELS = [{ id: "bc4", name: "Bibley Cloud 4.0", about: "Fuller answers \u00b7 Bibley's own server" }, { id: "bc3", name: "Bibley Cloud 3.0", about: "Quick, lighter answers \u00b7 Bibley's own server" }, { id: "bcl", name: "Bibley Xeon", about: "Bibley's own AI \u00b7 Gemma 4, takes up to a minute" }];
  const modelName = id => (MODELS.find(m => m.id === id) || MODELS[0]).name;
  function status() { const a = acc(); if (!a) return "signedout"; if (!S.onNew(a)) return "tab"; if (navigator.onLine === false) return "offline"; if (pause()) return "paused"; return "ok"; }
  async function ask(system, messages, opts) {
    opts = opts || {};
    const body = opts.model ? { model: opts.model, context: opts.context || "", messages: messages.slice(-9), chips: true } : { system, messages: messages.slice(-9), chips: true };
    try {
      const r = await api(c => API.aiChat(c, body), { signal: opts.signal });
      q = Object.assign({}, q || {}, { used: r.used, limit: r.limit, remaining: r.remaining, unlimited: r.unlimited, reset_at: r.reset_at }); qAt = Date.now();
      return r;
    } catch (e) {
      if (e.fallback === "local") { try { localStorage.setItem(K_PAUSE, JSON.stringify({ until: (e.data && (e.data.retry_at || e.data.reset_at)) || Date.now() + 3600e3, code: e.code })); } catch {} pillSoon(); }
      throw e;
    }
  }
  function note(r) { const n = r.model && r.model !== "Bibley Cloud" ? r.model : "Bibley Cloud"; return r.unlimited ? n + " \u00b7 unlimited" : n + " \u00b7 " + r.remaining + " of " + r.limit + " left today"; }
  function capNote(e) {
    const t = resetText(e && e.data && e.data.reset_at || (pause() || {}).until);
    if (e && e.code === "ip_cap") return "A lot of Bibley Cloud questions came from your network today, so Bibley 3.0 on this device answered. Bibley Cloud is back at " + t + ".";
    if (e && e.code === "blocked") return "Bibley Cloud is turned off for your account, so Bibley 3.0 on this device answered.";
    if (e && e.code === "user_neurons") return "You've used today's Bibley Cloud allowance, so Bibley 3.0 on this device answered. Bibley Cloud is back at " + t + ".";
    if (e && e.code === "budget") return "Bibley Cloud has used today's free budget, so Bibley 3.0 on this device answered. Bibley Cloud is back at " + t + ".";
    return "You've used today's " + ((e && e.data && e.data.limit) || 100) + " Bibley Cloud replies, so Bibley 3.0 on this device answered. Bibley Cloud is back at " + t + ".";
  }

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

  async function openUnlimited() {
    const a = acc();
    if (!a || !S.onNew(a)) { await bAlert(a ? "Move your account to Bibley's new server first (Settings > Account & Cloud Sync > Move my account). Then you can ask for unlimited Bibley Cloud." : "Sign in first in Settings > Account & Cloud Sync.", { title: "Request unlimited" }); return; }
    const sh = sheet("Request unlimited", "bcl-unl");
    const paint = (qq, err) => {
      const prevTa = sh.body.querySelector("textarea"), typed = prevTa ? prevTa.value : null;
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
          try { await api(c => API.aiAskUnlimited(c, { reason })); toast("Request sent \u2713"); paint(await quota(true)); }
          catch (x) { paint(qq, x.offline ? "You're offline. Try again when you're connected." : String(x.message || x)); }
        };
      }
    };
    paint(null);
    try { paint(await quota(true)); } catch (e) { paint(null, e.offline ? "You're offline." : String(e.message || e)); }
  }

  let admin = null, adminAt = 0;
  async function isAdmin(force) {
    const a = acc(); if (!a || !S.onNew(a)) return false;
    if (!force && admin != null && Date.now() - adminAt < 300000 && admin.user === a.user.id) return admin.v;
    try { const j = await api(c => API.me(c)); admin = { user: a.user.id, v: !!j.is_admin }; adminAt = Date.now(); return admin.v; } catch { return false; }
  }
  function bars(rows, days) {
    const map = {}; (rows || []).forEach(r => map[r.day] = r.n);
    const list = []; for (let i = days - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); list.push([d, map[d] || 0]); }
    const max = Math.max(1, ...list.map(x => x[1]));
    return '<div class="bcl-chart">' + list.map(([d, n]) => '<span class="bcl-col" title="' + d + ": " + n + '"><i style="height:' + Math.max(n ? 6 : 2, Math.round(n / max * 100)) + '%"></i><em>' + (n || "") + "</em></span>").join("") + '</div><div class="bcl-axis"><span>' + list[0][0].slice(5) + "</span><span>today</span></div>";
  }
  const ago = t => { if (!t) return "never"; const s = Math.max(0, (Date.now() - t) / 1000); if (s < 60) return "just now"; if (s < 3600) return Math.round(s / 60) + " min ago"; if (s < 86400) return Math.round(s / 3600) + " h ago"; const d = Math.round(s / 86400); return d < 31 ? d + (d === 1 ? " day ago" : " days ago") : new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); };
  const dshort = t => { try { return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }); } catch { return ""; } };
  const nf = n => (Math.round((Number(n) || 0) * 10) / 10).toLocaleString();
  const PROV = { "workers-ai": "Workers AI", groq: "Groq", gemini: "Gemini", light: "Lightning (Xeon box)" };
  function limBadge(l, def) {
    if (l.blocked) return '<span class="bad-b blk">AI blocked</span>';
    if (l.unlimited) return '<span class="bad-b unl">Unlimited</span>';
    if (l.daily_requests != null || l.daily_neurons != null) return '<span class="bad-b cus">' + esc([l.daily_requests != null ? l.daily_requests + "/day" : "", l.daily_neurons != null ? nf(l.daily_neurons) + " neurons" : ""].filter(Boolean).join(" \u00b7 ")) + "</span>";
    return '<span class="bad-b">Default ' + esc(def) + "/day</span>";
  }
  // 2026-12-26 the person's premade picture (or their initial) beside their name
  function adminAv(u) { const pic = window.BibleyAvatars ? window.BibleyAvatars.img(u.avatar, u.username) : ""; return '<span class="bad-av' + (pic ? " has-pic" : "") + '" aria-hidden="true">' + (pic || esc(String(u.display_name || u.username || "?").trim().charAt(0).toUpperCase() || "?")) + "</span>"; }
  function userCard(u, A) {
    const l = u.limits, ai = u.ai, def = A.ai.default_daily_requests, bud = A.ai.neuron_budget;
    const seen = u.online ? '<span class="bad-on">Online</span>' : "<span>" + esc(u.last_seen_at ? ago(u.last_seen_at) : u.last_active_day ? "active " + dshort(u.last_active_day + "T12:00:00Z") : "never") + "</span>";
    const mods = ai.models.length ? '<table class="bad-tbl"><thead><tr><th>Model</th><th>Today</th><th>7 days</th><th>30 days</th></tr></thead><tbody>' + ai.models.map(m =>
      "<tr><td><b>" + esc(m.product_name) + "</b><small>" + esc(PROV[m.provider] || m.provider) + " \u00b7 " + esc(m.model) + "</small></td>" +
      ["today", "d7", "d30"].map(k => "<td>" + m[k].requests + (m[k].neurons ? "<small>" + nf(m[k].neurons) + " n</small>" : "") + "</td>").join("") + "</tr>").join("") + "</tbody></table>"
      : '<p class="bmv-fine"><span>No AI use broken down by model yet.</span></p>';
    const gap = ai.untracked_30 ? '<p class="bmv-fine"><span>' + ai.untracked_30 + " earlier request" + (ai.untracked_30 === 1 ? "" : "s") + " in the last 30 days happened before Bibley kept track of models.</span></p>" : "";
    return '<div class="bmv-card bad-u' + (u.online ? " on" : "") + '" data-id="' + esc(u.id) + '" data-q="' + esc((u.username + " " + (u.display_name || "")).toLowerCase()) + '">' +
      '<button type="button" class="bad-uh" aria-expanded="false"><i class="bad-dot" aria-hidden="true"></i>' + adminAv(u) + '<span class="bad-un"><b>' + esc(u.display_name || u.username) + "</b><small>@" + esc(u.username) + "</small></span>" + '<span class="bad-seen">' + seen + "</span></button>" +
      '<div class="bad-meta"><span class="' + (u.active_today ? "yes" : "") + '">' + (u.active_today ? "Active today" : "Not today") + "</span><span>" + u.days_active_7 + "/7 days</span><span>" + u.days_active_30 + "/30 days</span><span>Joined " + esc(dshort(u.joined_at)) + "</span></div>" +
      '<div class="bad-meta ai"><span>AI today: <b>' + ai.today.requests + "</b> req \u00b7 " + nf(ai.today.neurons) + " neurons" + (ai.today.neurons ? " (" + Math.round(ai.today.neurons / bud * 1000) / 10 + "% of budget)" : "") + "</span>" + limBadge(l, def) + "</div>" +
      '<div class="bad-x" hidden><div class="bmv-gl">AI used</div><div class="bad-tot"><span>Today <b>' + ai.today.requests + "</b> \u00b7 " + nf(ai.today.neurons) + " n</span><span>7 days <b>" + ai.d7.requests + "</b> \u00b7 " + nf(ai.d7.neurons) + " n</span><span>30 days <b>" + ai.d30.requests + "</b> \u00b7 " + nf(ai.d30.neurons) + " n</span></div>" + mods + gap +
      '<div class="bmv-gl">AI limits for @' + esc(u.username) + '</div><form class="bad-lim" novalidate>' +
      '<label class="bmv-l">Requests per day<input class="fx-input" name="daily_requests" type="number" inputmode="numeric" min="0" max="100000" step="1" placeholder="Default (' + esc(def) + ')" value="' + (l.daily_requests != null ? esc(l.daily_requests) : "") + '"></label>' +
      '<label class="bmv-l">Neurons per day<input class="fx-input" name="daily_neurons" type="number" inputmode="decimal" min="0" max="10000000" step="0.1" placeholder="No limit (pool is ' + esc(bud) + ')" value="' + (l.daily_neurons != null ? esc(l.daily_neurons) : "") + '"></label>' +
      '<label class="bad-chk"><input type="checkbox" name="unlimited"' + (l.unlimited ? " checked" : "") + '><span><b>Unlimited</b><small>Skips the per-day limits above; still shares the daily pool.</small></span></label>' +
      '<label class="bad-chk"><input type="checkbox" name="blocked"' + (l.blocked ? " checked" : "") + '><span><b>Block Cloud AI</b><small>No cloud AI from any model; Bibley on their device still answers.</small></span></label>' +
      '<p class="bmv-ferr" role="alert" hidden></p><div class="bmv-row"><button type="button" class="fx-btn" data-reset>Reset to default</button><button type="submit" class="fx-btn primary">Save limits</button></div>' +
      (l.updated_by ? '<p class="bmv-fine"><span>Last changed by @' + esc(l.updated_by) + " " + esc(ago(l.updated_at)) + "</span></p>" : "") + "</form></div></div>";
  }
  function peopleHtml(A) {
    const S = A.summary, tile = (n, t, sub) => '<div class="bcl-tile"><b>' + esc(n) + "</b><span>" + esc(t) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</div>";
    let h = '<div class="bmv-gl">People</div><div class="bcl-tiles bad-sum">' + tile(S.online_now, "Online now", "last " + A.online_window_minutes + " min") + tile(S.dau, "Active today", "DAU") + tile(S.wau, "This week", "WAU \u00b7 7 days") + tile(S.mau, "This month", "MAU \u00b7 30 days") + tile(S.total_users, "Total users") + "</div>";
    const aiUsers = A.users.filter(u => u.ai.d30.requests).sort((a, b) => b.ai.today.neurons - a.ai.today.neurons || b.ai.today.requests - a.ai.today.requests || b.ai.d30.requests - a.ai.d30.requests);
    const pct = Math.min(100, Math.round(A.ai.neurons_today / A.ai.neuron_budget * 100)), cap = A.ai.provider_caps_today;
    h += '<div class="bmv-gl">AI by person</div><div class="bmv-card bad-ai"><div class="bcl-qh"><b>' + nf(A.ai.neurons_today) + " of " + nf(A.ai.neuron_budget) + " neurons today</b><span>" + (A.ai.exhausted ? "Used up" : pct + "%") + '</span></div><div class="bcl-bar' + (pct > 85 ? " hot" : "") + '"><i style="width:' + pct + '%"></i></div>' +
      '<p class="bmv-fine"><span>Overflow today: Groq ' + cap.groq.used + "/" + cap.groq.max + " \u00b7 Gemini " + cap.gemini.used + "/" + cap.gemini.max + " \u00b7 Xeon box " + cap.light.used + "/" + cap.light.max + ". Neurons are Workers AI only; Groq, Gemini and the Xeon box cost none.</span></p>" +
      (aiUsers.length ? '<table class="bad-tbl"><thead><tr><th>Person</th><th>Today</th><th>7 days</th><th>30 days</th></tr></thead><tbody>' + aiUsers.map(u => '<tr data-open="' + esc(u.id) + '"><td><b>' + esc(u.display_name || u.username) + "</b><small>" + esc(u.ai.models.map(m => m.product_name + (m.provider !== "workers-ai" ? " (" + (PROV[m.provider] || m.provider) + ")" : "")).filter((x, i, a) => a.indexOf(x) === i).join(", ") || "models not tracked yet") + "</small></td>" +
        ["today", "d7", "d30"].map(k => "<td>" + u.ai[k].requests + "<small>" + nf(u.ai[k].neurons) + " n</small></td>").join("") + "</tr>").join("") + "</tbody></table>" : '<p class="bmv-fine"><span>No one has used Cloud AI in the last 30 days.</span></p>') +
      '<p class="bmv-fine"><span>' + esc(A.ai.note) + " Tap a person to set their limits.</span></p></div>";
    h += '<div class="bmv-gl">Everyone \u00b7 by last seen</div>' + (A.users.length > 6 ? '<input class="fx-input bad-find" type="search" placeholder="Find a person" aria-label="Find a person">' : "") + '<div class="bad-list">' + A.users.map(u => userCard(u, A)).join("") + "</div>";
    return h;
  }
  function wirePeople(root, A, reload) {
    const open = (card, on) => { const x = card.querySelector(".bad-x"), b = card.querySelector(".bad-uh"); x.hidden = !on; b.setAttribute("aria-expanded", on ? "true" : "false"); card.classList.toggle("open", on); };
    root.querySelectorAll(".bad-u").forEach(card => {
      card.querySelector(".bad-uh").onclick = () => open(card, card.querySelector(".bad-x").hidden);
      const f = card.querySelector(".bad-lim"), err = f.querySelector(".bmv-ferr"), u = A.users.find(x => x.id === card.dataset.id);
      const save = async body => {
        err.hidden = true; f.querySelectorAll("button").forEach(b => b.disabled = true);
        try { await api(c => API.adminSetLimits(c, u.id, body)); toast("Saved \u2713 limits for @" + u.username); reload(u.id); }
        catch (e) { err.textContent = e.offline ? "You're offline." : String(e.message || e); err.hidden = false; f.querySelectorAll("button").forEach(b => b.disabled = false); }
      };
      const num = (v, int, max, label) => { v = String(v).trim(); if (!v) return null; const n = Number(v); if (!isFinite(n) || n < 0 || n > max || (int && !Number.isInteger(n))) throw new Error(label + " must be " + (int ? "a whole number" : "a number") + " from 0 to " + max.toLocaleString() + ", or blank for the default."); return n; };
      f.onsubmit = e => {
        e.preventDefault();
        let body; try { body = { daily_requests: num(f.daily_requests.value, true, 100000, "Requests per day"), daily_neurons: num(f.daily_neurons.value, false, 10000000, "Neurons per day"), unlimited: f.unlimited.checked, blocked: f.blocked.checked }; }
        catch (x) { err.textContent = x.message; err.hidden = false; return; }
        save(body);
      };
      f.querySelector("[data-reset]").onclick = () => save({ daily_requests: null, daily_neurons: null, unlimited: false, blocked: false });
    });
    root.querySelectorAll("[data-open]").forEach(tr => tr.onclick = () => { const card = root.querySelector('.bad-u[data-id="' + tr.dataset.open + '"]'); if (card) { open(card, true); card.scrollIntoView({ block: "start", behavior: "smooth" }); } });
    const find = root.querySelector(".bad-find");
    if (find) find.oninput = () => { const q = find.value.trim().toLowerCase(); root.querySelectorAll(".bad-u").forEach(c => c.hidden = !!q && !c.dataset.q.includes(q)); };
  }
  // 2026-12-28 Fellowship reports (a message or a person) with Resolve / Dismiss, and the moderation log
  const FS_ACTIONS = { fs_kick: "kicked", fs_ban: "banned", fs_unban: "unbanned", fs_delete_message: "deleted a message by", fs_role_set: "changed the role of", fs_role_give: "gave a role to",
    fs_role_remove: "took a role from", fs_role_create: "made a role", fs_role_edit: "edited a role", fs_role_delete: "deleted a role", fs_member_perms: "changed member permissions", fs_channel_delete: "deleted a channel",
    fs_report_resolve: "resolved a report on", fs_report_dismiss: "dismissed a report on", fs_report_reopen: "reopened a report on" };
  function reportsHtml(R) {
    const open = R.reports.filter(r => r.status === "open");
    let h = '<div class="bmv-gl">Fellowship reports \u00b7 ' + open.length + " open</div>";
    if (!open.length) return h + '<div class="bmv-card"><p class="bmv-fine"><span>No open reports.' + (R.counts && (R.counts.resolved || R.counts.dismissed) ? " " + (R.counts.resolved || 0) + " resolved, " + (R.counts.dismissed || 0) + " dismissed so far." : "") + "</span></p></div>";
    return h + '<div class="bcl-reqs">' + open.map(r => '<div class="bmv-card bcl-req bad-rep" data-r="' + esc(r.id) + '"><div class="bcl-rh"><b>' + esc(r.reasonLabel) + "</b><small>" + esc(r.kind === "message" ? "Message" : "Person") + (r.where ? " \u00b7 " + esc(r.where) : "") + " \u00b7 " + esc(ago(r.at)) + "</small></div>" +
      "<p><b>@" + esc(r.target ? r.target.username : "?") + "</b>" + (r.excerpt ? " \u201c" + esc(r.excerpt) + "\u201d" + (r.messageGone ? " <small>(deleted)</small>" : "") : "") + "</p>" +
      (r.note ? '<p class="bmv-fine"><span>Note from @' + esc(r.reporter.username) + ": " + esc(r.note) + "</span></p>" : '<p class="bmv-fine"><span>Reported by @' + esc(r.reporter.username) + "</span></p>") +
      '<div class="bmv-row"><button type="button" class="fx-btn" data-ra="dismiss">' + I.no + "Dismiss</button>" + (r.kind === "message" && !r.messageGone ? '<button type="button" class="fx-btn" data-ra="delete">Delete message</button>' : "") + '<button type="button" class="fx-btn primary" data-ra="resolve">' + I.ok + "Resolve</button></div></div>").join("") + "</div>";
  }
  function modLogHtml(A) {
    const rows = (A && A.audit || []).filter(a => FS_ACTIONS[a.action]);
    if (!rows.length) return "";
    return '<div class="bmv-gl">Moderation log</div><div class="bmv-card">' + rows.map(a => { let d = {}; try { d = JSON.parse(a.detail || "{}"); } catch (e) {} return '<p class="bmv-fine"><span><b>@' + esc(a.admin) + "</b> " + esc(FS_ACTIONS[a.action]) + (a.username ? " @" + esc(a.username) : d.role ? " \u201c" + esc(d.role) + "\u201d" : "") + (d.server ? " in " + esc(d.server) : "") + (d.reason ? " (" + esc(d.reason) + ")" : "") + " \u00b7 " + esc(ago(a.at)) + "</span></p>"; }).join("") + "</div>";
  }
  async function openAdmin() {
    if (!(await isAdmin(true))) { await bAlert("The admin dashboard is only for Bibley's admins.", { title: "Admins only" }); return; }
    const sh = sheet("Admin dashboard", "bcl-adm");
    sh.right.innerHTML = '<button type="button" class="bmv-hb" aria-label="Refresh">' + I.refresh + "</button>";
    const load = async keepOpen => {
      const scroller = sh.el.querySelector(".bmv-scroll"), top = keepOpen ? scroller.scrollTop : 0;
      if (!keepOpen) sh.body.innerHTML = '<p class="bmv-fine"><span>Loading\u2026</span></p>';
      try {
        const [s, rq, A, RP] = await Promise.all([api(c => API.adminStats(c)), api(c => API.adminRequests(c)), API.adminUsers ? api(c => API.adminUsers(c)).catch(() => null) : null, API.adminReports ? api(c => API.adminReports(c, "open")).catch(() => null) : null]);
        const ai = s.ai_today, pct = Math.min(100, Math.round(ai.neurons / ai.budget * 100));
        const tile = (n, t, sub) => '<div class="bcl-tile"><b>' + esc(n) + "</b><span>" + esc(t) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</div>";
        let h = (RP ? reportsHtml(RP) : "") + (A ? peopleHtml(A) + modLogHtml(A) + '<div class="bmv-gl">Overview</div>' : "");
        h += '<div class="bcl-tiles">' + tile(s.total_users, "Total users", s.moved_from_tab + " moved from the old server") + tile(s.active_today, "Active today") +
          tile(s.writings, "Writings", s.comments + (s.comments === 1 ? " comment" : " comments")) + tile(ai.replies, "AI replies today", ai.people + " people") + "</div>";
        if (s.ai_models_today && s.ai_models_today.length) h += '<div class="bmv-gl">Replies by model today</div><div class="bmv-card bcl-models">' + s.ai_models_today.map(m => '<div class="bcl-qh"><b>' + esc(m.name) + "</b><span>" + m.replies + (m.replies === 1 ? " reply" : " replies") + " \u00b7 " + m.neurons + " neurons</span></div>").join("") + "</div>";
        h += '<div class="bmv-gl">Bibley Cloud budget today</div><div class="bmv-card bcl-q"><div class="bcl-qh"><b>' + ai.neurons + " of " + ai.budget + " neurons</b><span>" + (ai.exhausted ? "Used up" : pct + "%") + '</span></div><div class="bcl-bar' + (pct > 85 ? " hot" : "") + '"><i style="width:' + pct + '%"></i></div><p class="bmv-fine"><span>' + ai.limit_per_person + " replies per person per day \u00b7 resets 00:00 UTC (" + esc(resetText(Date.parse(s.day + "T00:00:00Z") + 864e5)) + " here)</span></p></div>";
        h += '<div class="bmv-gl">Sign-ups per day</div><div class="bmv-card">' + bars(s.signups_per_day, 14) + "</div>";
        h += '<div class="bmv-gl">Daily actives</div><div class="bmv-card">' + bars(s.daily_actives, 14) + "</div>";
        h += '<div class="bmv-gl">Unlimited requests \u00b7 ' + rq.items.length + " waiting</div>";
        h += rq.items.length ? '<div class="bcl-reqs">' + rq.items.map(r => '<div class="bmv-card bcl-req" data-u="' + esc(r.user_id) + '"><div class="bcl-rh"><b>' + esc(r.display_name || r.username) + "</b><small>@" + esc(r.username) + " \u00b7 " + esc(new Date(r.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })) + "</small></div><p>\u201c" + esc(r.reason) + '\u201d</p><div class="bmv-row"><button type="button" class="fx-btn" data-d="deny">' + I.no + 'Deny</button><button type="button" class="fx-btn primary" data-d="approve">' + I.ok + "Approve</button></div></div>").join("") + "</div>"
          : '<div class="bmv-card"><p class="bmv-fine"><span>No requests waiting.</span></p></div>';
        sh.body.innerHTML = h;
        if (A) {
          wirePeople(sh.body, A, id => load(id));
          if (typeof keepOpen === "string") { const card = sh.body.querySelector('.bad-u[data-id="' + keepOpen + '"]'); if (card) card.querySelector(".bad-uh").click(); scroller.scrollTop = top; }
        }
        sh.body.querySelectorAll(".bad-rep [data-ra]").forEach(b => b.onclick = async () => {
          const card = b.closest(".bad-rep"), ra = b.dataset.ra;
          if (ra === "delete" && !(await bConfirm("Delete the reported message for everyone and mark the report resolved?", { title: "Delete message?", okLabel: "Delete", danger: true }))) return;
          card.querySelectorAll("button").forEach(x => x.disabled = true);
          try { await api(c => API.adminReportAct(c, card.dataset.r, ra === "delete" ? { action: "resolve", deleteMessage: true } : { action: ra })); toast(ra === "dismiss" ? "Report dismissed" : ra === "delete" ? "Message deleted \u00b7 report resolved" : "Report resolved"); load(true); }
          catch (e) { toast("Couldn't save: " + String(e.message || e).slice(0, 80)); card.querySelectorAll("button").forEach(x => x.disabled = false); }
        });
        sh.body.querySelectorAll(".bcl-req [data-d]").forEach(b => b.onclick = async () => {
          const card = b.closest(".bcl-req"), d = b.dataset.d, name = card.querySelector("small").textContent.split(" ")[0];
          if (d === "deny" && !(await bConfirm("Deny unlimited Bibley Cloud for " + name + "? They keep their " + (s.ai_today.limit_per_person || 100) + " replies a day.", { title: "Deny request?", okLabel: "Deny" }))) return;
          card.querySelectorAll("button").forEach(x => x.disabled = true);
          try { await api(c => API.adminDecide(c, card.dataset.u, { decision: d })); toast(d === "approve" ? "Approved \u2713 " + name + " has unlimited Bibley Cloud" : "Denied"); load(); }
          catch (e) { toast("Couldn't save: " + String(e.message || e).slice(0, 80)); card.querySelectorAll("button").forEach(x => x.disabled = false); }
        });
      } catch (e) { sh.body.innerHTML = '<div class="bmv-card bmv-err"><b>Couldn\'t load the dashboard</b><p>' + esc(e.offline ? "You're offline." : e.message) + "</p></div>"; }
    };
    sh.right.querySelector("button").onclick = () => load();
    load();
  }

  const pillSoon = () => setTimeout(() => { try { window.BibleyLocalAI && window.BibleyLocalAI.refreshPill && window.BibleyLocalAI.refreshPill(); } catch {} }, 0);
  window.addEventListener("bibley-sync-status", pillSoon); pillSoon();
  window.BibleyCloudAI = { available, ask, quota, note, capNote, openUnlimited, openAdmin, isAdmin, resetText, paused: pause, MODELS, modelName, status };
})();
