/* bibley-server.js - Bibley 10.1 (2026-12-06): which server an account lives on (window.BibleyServer).
   Accounts, Cloud Sync and Writings moved from the Tab server (https://bibley.sites.tab.bot, retiring after
   Sunday, December 20, 2026) to Bibley's own server on Cloudflare (https://bibley-api.bibley.workers.dev, Worker + D1).
   The account record "bibley_account_v1" {token, user, auto} gets srv: "cf" once it lives on the new server; an
   account saved before 10.1 (no srv) is still on Tab until its owner taps Move my account (bibley-move.js).
   Friends and share links stay on Supabase (bibley-friends.js, bibley-share.js). Load before bibley-sync.js. */
(() => {
  "use strict";
  if (window.BibleyServer) return;
  const NEW = "https://bibley-api.bibley.workers.dev";
  const TAB = "https://bibley.sites.tab.bot";
  const TAB_BASE = location.origin === TAB ? "" : TAB;          // the old Tab copy of the app talks to its own origin
  const DEADLINE = new Date(2026, 11, 20, 23, 59, 59).getTime();  // end of Sunday, December 20, 2026 (this device's time)
  const onNew = a => !!(a && a.srv === "cf");
  const base = a => onNew(a) ? NEW : TAB_BASE;
  function daysLeft(t) { const d = Math.ceil((DEADLINE - (t || Date.now())) / 864e5); return d < 0 ? 0 : d; }
  function deadlineText() { return "Sunday, December 20"; }
  window.BibleyServer = { NEW, TAB, TAB_BASE, DEADLINE, base, onNew, daysLeft, deadlineText };
})();
