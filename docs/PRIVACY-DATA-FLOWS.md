# What leaves the device: Bibley data-flow map (10.10.6)

The user-facing version is Settings > Privacy (`bibley-settings.js`, `PAGES.privacy`). `tests/privacy.test.mjs` checks that
every outbound host found in the code is named there. Update both when a flow changes.

## Always / reading

| Destination | When | What is sent | Code |
|---|---|---|---|
| olivercraftboycompany-design.github.io (GitHub Pages) | every load; data files in the Android app | app files; IP, user agent | `index.html`, `sw.js`, `*base()` helpers |
| fonts.googleapis.com, fonts.gstatic.com (Google) | every load | IP, user agent | `index.html` |
| bible-api.com, bible.helloao.org | live translations | chapter requested, IP | `index.html` `legacyChapter` |
| labs.bible.org | NET Bible | passage requested, IP (JSONP fallback loads a script) | `index.html` `netRequest` |
| bolls.life | NKJV, NLT, NASB and the other copyrighted live translations (10.10.10; the ESV-key option and api.esv.org were removed) | chapter requested, IP | `index.html` `fetchBollsChapter` |
| github.com (release assets) | recorded BSB / WEB narration | chapter being played, IP | `bibley-narration.js` |
| huggingface.co, cdn.jsdelivr.net, GitHub | on-device AI / Bibley Voice / Bibley Search downloads | IP only | `bibley-local-ai.js`, `bibley-voice.js`, `bibley-verse-search.js` |

## AI, by mode

| Mode | Destination | What is sent |
|---|---|---|
| Bibley 3.0 / 4.0 on device | nothing (after the model download) | - |
| Bibley API (signed-out default) | bibley-ai-proxy.vercel.app -> Groq or Google Gemini | question, open chapter text (<= 4 kB, never ESV text), last 10 turns, rolling chat summary, memory block (only if memory is on) |
| Public backups (proxy failed) | gen.pollinations.ai, text.pollinations.ai, api.llm7.io | **only** the current question and the chapter reference / passage (`publicUser`, `scrubPersonal`); never memory, history or summaries; skipped for `private:true` (memory updates, chat summaries) |
| Bibley Cloud 3.0 / 4.0 (signed in) | bibley-api.bibley.workers.dev (Cloudflare Workers AI; Granite for follow-up chips) | question, last 6 turns, chapter ref + selected verse (not ESV); no memory |
| Cloud overflow | api.groq.com; `LIGHT_URL` (Ollama on a Lightning AI Studio via a Cloudflare tunnel) | the same lean prompt, after the daily Workers AI budget runs out (own daily caps, 10.10.5) |
| Call Bibley | bibley-ai-proxy.vercel.app, backup bibley-ai.sites.tab.bot | voice clip (`/transcribe`, Whisper on Groq), then the answer flow above with the memory block (if on), then the answer text for the natural voice (`/speak`) |
| Dramatized reading | bibley-ai-proxy.vercel.app | chapter text (who speaks), Studio voice lines (`/tts`) |
| Memory update | bibley-ai-proxy.vercel.app (or on device) | the finished chat / call transcript + current memory list; `private:true`, never public services; only when memory is on |
| Crisis messages | none | never sent to any AI (10.10.1) |

## Account, sync, social

| Destination | What |
|---|---|
| bibley-api.bibley.workers.dev (Cloudflare D1) | username, display name, SHA-256 of the on-device PBKDF2 key, sessions (hashed), synced items (highlights, notes, plans, settings, journal and prayer entries, plaintext), Writings + comments; Fellowship messages (a deleted message is a soft delete: its text stays in D1 for moderation and is never sent to anyone again), who was @mentioned and per-person read pointers, reactions, server roles and bans; reports (reason, optional note, a copy of the reported message's text up to 500 characters) seen only by Bibley's admins (Worker secret ADMIN_USERS); moderation actions in admin_audit; rate limits keyed by a salted hash of the IP (10.10.5) |
| bibley.sites.tab.bot | accounts not yet moved, and the move itself (until 2026-12-20) |
| uofemjzghwmyaewsonbl.supabase.co (Supabase function "bibley", v8.4.1) | Friends, groups, shared notes, reading activity (opt-in), group discussion, share-link snapshots; **the Bibley session token as the credential** (see below) |
| bibley-push.sites.tab.bot | push subscription (daily verse, opt-in) |
| Links only (opened on tap) | www.esv.org, netbible.org, netbible.com, www.openbible.info, www.naturalearthdata.com, github.com (Android app download) (APK download), discord.gg (the official Bibley Discord, new tab) |

## Changes in 10.10.6

- **Public keyless AI services** (`bibley-ai.js`): providers marked `pub`. `publicMsgs()` gives them only the scrubbed system
  prompt and the newest question; `opts.private` skips them; `opts.publicUser` sets exactly what they get. Applied to
  `generate`, `raw` and `stream`. `index.html`: `generateWithAI(system, user, max, opts)`; the Bibley API chat passes
  `publicUser` (question + chapter reference); chat-summary folding is `private`; the old inline fallback chain refuses
  `private` or personal prompts. `bibley-memory.js` updates are `private`.
- **Memory switch** (`bibley-memory.js`, Settings > What Bibley remembers): `bibley_memory_prefs_v1 {on}`; with no choice,
  off when signed out, on when signed in. Off: `block()` is empty and no update is sent. Saved lines are kept until cleared.
- **Audience**: `BIBLICAL_GUARDRAILS` no longer says "used by a Christian teenager"; Simple mode no longer says "a 13-year-old".
  Neutral wording, still age-appropriate.
- **Credentials**:
  - Unchanged and correct (10.10.10: the ESV key is no longer read or sent anywhere): the Bibley session token goes only to Bibley's own servers
    and (below) Supabase; AI proxies and public services get no credential; Bibley Cloud uses the session token with its own server only.
  - New, ready but **off**: `POST /api/auth/scoped {aud:"social"}` on the Worker returns a 15-minute HMAC token
    (`SOCIAL_TOKEN_SECRET`) with `{sub, u, dn, aud, iat, exp}`; `BibleyServer.socialAuth()` sends `Bearer bsc.<token>` to
    Supabase instead of the session token when `SCOPED_SOCIAL = true` (`bibley-server.js`). It stays off because the Supabase
    function (not in this repo) must first accept these tokens; turning it on before that would sign everyone out of Friends.
  - Not verified: whether the Supabase function (health says v8.4.1, older than the Cloudflare move) can check Cloudflare-server
    session tokens at all. If it checks them against the old Tab server, Friends may already fail for moved accounts, and the
    token is passed on to Tab. Oliver to confirm.

### Supabase: accepting scoped tokens (for Oliver, Deno / Edge Function)

```ts
const SECRET = Deno.env.get("SOCIAL_TOKEN_SECRET")!;            // same value as the Worker secret
const b64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function scopedUser(auth: string | null) {
  const m = /^Bearer bsc\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(auth || ""); if (!m) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  if (!await crypto.subtle.verify("HMAC", key, b64u(m[2]), new TextEncoder().encode(m[1]))) return null;
  const c = JSON.parse(new TextDecoder().decode(b64u(m[1])));
  return c.aud === "social" && c.exp > Date.now() ? { id: c.sub, username: c.u, display_name: c.dn } : null;
}
```

Then: `openssl rand -hex 32` -> `npx wrangler secret put SOCIAL_TOKEN_SECRET` and `supabase secrets set SOCIAL_TOKEN_SECRET=...`,
deploy both, set `SCOPED_SOCIAL = true` in `bibley-server.js`, bump the cache.
