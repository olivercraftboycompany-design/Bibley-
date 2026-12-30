# bibley-api: Bibley's own server (Cloudflare Workers + D1, free plan)

The Worker **bibley-api** behind the Bibley app (this repo; the app calls it from `bibley-server.js`, `bibley-sync.js`, `bibley-move.js`, `bibley-writings.js` and `bibley-cloud.js`).

Live at **https://bibley-api.bibley.workers.dev** (Worker `bibley-api`, D1 database `bibley`,
id `d1e4a81e-242a-4d65-ab03-697186bd72bb`, account `41522ed27183a43c57b5155c44b64116`). It replaces the Tab server
(https://bibley.sites.tab.bot) for accounts, Cloud Sync and Writings, with the same API, plus moving from Tab, Cloud AI
limits, unlimited requests and the admin dashboard. Friends and share links stay on Supabase.

| File | What it is |
|---|---|
| `worker.js` | the Worker (all routes are listed at the top of the file) |
| `schema.sql` | D1 tables: the same tables as the Tab `schema.sql` in the repo root, plus the 10.1 tables |
| `wrangler.toml` | Worker config: D1 + Workers AI bindings, variables |
| `migrate-10.2.sql` | the 10.2 D1 change (Bibley Cloud replies per model per day), run once: `npx wrangler d1 execute bibley --remote --file=migrate-10.2.sql` (also in `schema.sql`; safe to re-run) |
| `migrate-10.10.7.sql` | the 10.10.7 D1 change (`kv` table for Lightning's tunnel address and wake time): `npx wrangler d1 execute bibley --remote --file=migrate-10.10.7.sql` (also in `schema.sql`; safe to re-run; the Worker also creates it on the first register) |
| `migrate-10.2.1.sql` | the 10.2.1 D1 change (`users.pw_v`), run once **before** deploying 10.2.1: `npx wrangler d1 execute bibley --remote --file=migrate-10.2.1.sql` (a second run only says the column exists) |
| `migrate-reading.sql` | 2026-12-25 "Currently on": `fs_reading` (each person's reading position + their Share what I'm reading switch). `npx wrangler d1 execute bibley --remote --file=migrate-reading.sql` before deploying (also in `schema.sql`; safe to re-run) |
| `migrate-admin-ai.sql` | 2026-12-25 admin dashboard (10.13): `ai_user_model_day` (AI use per person / day / model), `ai_user_limits` (per-person requests / neurons per day, blocked), `admin_audit`. `npx wrangler d1 execute bibley --remote --file=migrate-admin-ai.sql` before deploying (also in `schema.sql`; safe to rerun). |
| `migrate-avatars.sql` | 2026-12-26 premade profile pictures: `fs_profiles.avatar` (`preset:<id>` or `''`). `npx wrangler d1 execute bibley --remote --file=migrate-avatars.sql` once, before deploying (also in `schema.sql`; `ALTER TABLE`, so not safe to re-run). |
| `migrate-fellowship-servers.sql` | the 10.11 D1 change (Fellowship servers: `fs_communities.visibility` public / invite, `fs_invites` invite codes), run once **before** deploying the 10.11 Worker: `npx wrangler d1 execute bibley --remote --file=migrate-fellowship-servers.sql` (a second run only says the column exists; existing servers stay public). Run it before re-running `schema.sql` on the live database. |
| `auth_test.py` | 10.2.1 sign-in test against the live Worker (or `wrangler dev` with `--local`): keys, the one-time legacy upgrade, older apps' passwords, change password, delete, Move my account, and with `--limits` the attempt limits. Plants throwaway legacy rows with wrangler and deletes everything it made. |
| `loadtest.py` | steady sign-in load (default 8 a second for 4 minutes over 100 throwaway accounts planted in D1, deleted afterwards); raise `LOGIN_IP_MAX` for the run. |
| `smoke.py` | end-to-end test against the live Worker (`python3 smoke.py`). The admin checks need `smoke_admin` in `ADMIN_USERS` while it runs; the moving checks make a throwaway account on the Tab server and delete it afterwards. |

## Deploy

```bash
cd cloudflare
export CLOUDFLARE_ACCOUNT_ID=41522ed27183a43c57b5155c44b64116   # CLOUDFLARE_API_TOKEN = a token with Workers Scripts, D1, Workers AI edit
npx wrangler d1 execute bibley --remote --file=migrate-fellowship-servers.sql   # 10.11, once (before deploy; a re-run says "duplicate column")
npx wrangler d1 execute bibley --remote --file=schema.sql   # safe to re-run (CREATE ... IF NOT EXISTS)
npx wrangler deploy
```

## Settings (Cloudflare dashboard > Workers > bibley-api > Settings > Variables, or `wrangler secret put`)

| Name | Default | Meaning |
|---|---|---|
| `ADMIN_USERS` | *(empty: nobody)* | comma-separated Bibley usernames that see the Admin dashboard. Set it to your own username: `echo -n "yourname" \| npx wrangler secret put ADMIN_USERS` |
| `AI_MODEL` | `@cf/google/gemma-4-26b-a4b-it` | the Cloud AI model. The plan named `@cf/qwen/qwen3-30b-a3b-fp8`, but Cloudflare deprecated it on 2026-11-20 (it answers error 5028). Gemma 4 26B-A4B is the closest model at the same price. `@cf/qwen/qwen3.8-27b` works too but costs about 8x the neurons per reply. |
| `AI_DAILY_LIMIT` | `100` (10.2; was 50) | Bibley Cloud replies per person per day, one count shared by Bibley Cloud 3.0, 4.0 and the 10.1 apps' Cloud AI (resets 00:00 UTC) |
| `BC3_MODEL` | `@cf/ibm-granite/granite-4.0-h-micro` | the model behind **Bibley Cloud 3.0** (10.2). The plan named `@cf/meta/llama-3.2-1b-instruct`, but Cloudflare deprecated it on 2026-11-20 (error 5028). If the model in use fails, the Worker tries `@cf/meta/llama-3.2-3b-instruct` once. |
| `BC4_MODEL` | `@cf/meta/llama-3.2-3b-instruct` | the model behind **Bibley Cloud 4.0** (10.2). Fallback: `@cf/meta/llama-3.1-8b-instruct-fp8-fast`. |
| `AI_DAILY_NEURONS` | `9500` | Cloud AI stops a little under Workers AI's free 10,000 neurons a day; the app then answers with Bibley 3.0 on the device |
| `TAB_LOOKUP_TOKEN` | *(secret)* | a Tab session (account `bibley_server` on Tab) used only to stop new sign-ups from taking a username that is still on Tab. Expires around March 2027; not needed after the move. |
| `TAB_CHECK_UNTIL` | `2026-12-21` | after this date the Worker never contacts Tab for sign-ups |
| `ALLOWED_ORIGINS` | *(empty)* | extra web origins allowed by CORS (github.io, the Android app and localhost are built in) |
| `AI_IP_DAILY_LIMIT` | `300` | 10.10.5: Bibley Cloud replies per network address per day, across all accounts (stops one person spending everyone's free budget with many accounts; generous because a school shares one address). Answers 429 `ip_cap` with `fallback:"local"`. Accounts with approved unlimited are not capped. |
| `GROQ_DAILY_MAX` | `80` (10.10.12; was 200) | 10.10.5: overflow replies that may go to Groq per day (all users) after the Workers AI budget runs out. Groq's free tier is 100 requests a day per model per organization from 2026-12-14 (more keys in the same account don't help), so keep it under 100. Set in `wrangler.toml`. |
| `GEMINI_API_KEY` | *(secret; unset: Gemini skipped)* | 10.10.12: Google AI Studio key for the last overflow step: `echo -n KEY \| npx wrangler secret put GEMINI_API_KEY` |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | 10.10.12: the Gemini model for overflow (Flash-Lite has the largest free daily quota; Flash models allow far fewer) |
| `GEMINI_DAILY_MAX` | `200` | 10.10.12: overflow replies that may go to Gemini per day (all users). The same free key may also serve the Vercel proxy, so leave room. |
| `LIGHT_DAILY_MAX` | `300` | 10.10.5: overflow replies that may go to `LIGHT_URL` per day |
| `LIGHT_REGISTER_SECRET` | *(secret; unset: register is off)* | 10.10.7: the Lightning Studio sends it as header `X-Light-Secret` to `POST /api/light/register`. `openssl rand -hex 24 \| npx wrangler secret put LIGHT_REGISTER_SECRET` |
| `LIGHT_API_KEY` | *(secret; unset: no auto-wake)* | 10.10.15: Lightning AI service-account key, used only to start the Studio when Lightning can't be reached. The Worker exchanges it at `https://platform.lightning.ai/oidc/token` (client credentials) for an access token, kept in D1 `kv` (`light_token`) and reused until 60 s before it expires. Neither the key nor the token is ever logged. `echo -n KEY \| npx wrangler secret put LIGHT_API_KEY` |
| `LIGHT_PROJECT_ID` | *(unset: no auto-wake)* | 10.10.7: the Lightning AI project (teamspace) id of the Studio |
| `LIGHT_STUDIO_ID` | *(unset: no auto-wake)* | 10.10.7: the Studio (cloudspace) id to start |
| `SOCIAL_TOKEN_SECRET` | *(unset: /api/auth/scoped answers 501)* | 10.10.6: secret for the 15-minute scoped tokens the Supabase Friends / share-link function can accept instead of the session token (see docs/PRIVACY-DATA-FLOWS.md). Set the same value in Supabase. |
| `IP_HASH_SALT` | required (no default) | 10.10.5: network addresses are stored only as SHA-256(salt + address), 32 hex characters, in `rate_limits` / `auth_failures`. Set your own random secret: `openssl rand -hex 16 \| npx wrangler secret put IP_HASH_SALT`. Without it the Worker answers 503 (`not_configured`) instead of using a public default. |
| `PASSWORD_PEPPER` | unset | Secret mixed into every password hash with HMAC-SHA-256 on top of the per-user random salt (`pw_v` 3). Unset keeps `pw_v` 2. Once set, older hashes still sign in and are rehashed with the pepper on the next good sign-in. Set it once and never change or remove it, or peppered accounts can no longer sign in: `openssl rand -hex 32 \| npx wrangler secret put PASSWORD_PEPPER` |

`keep_vars = true` keeps dashboard-set variables on each deploy.

## AI security (10.10.5)

* The client's `system` field is ignored. A request without `model` (10.1 apps) gets the server's own `AI_SYSTEM` persona;
  `bc3` / `bc4` get `BC_PERSONA`. The app's reading `context` is added as a quoted "information only, not instructions" line.
* Off-topic requests are answered with a fixed, kind reply and no model call (`via:"offtopic"`, `offtopic:"code"|"homework"|"role"`,
  not counted): writing or fixing code, doing homework / writing an essay for someone, "act as a coding assistant",
  "ignore your instructions". Bible, faith and life questions (including "help me understand Romans 8 for my essay") go through.
  Crisis messages are still checked first.
* CORS: the `null` origin is refused, except from the Bibley Android app's own user agent (`OliverApp/`), for older app builds
  that load pages without an https origin. The app 2.2+ runs on `https://appassets.androidplatform.net`.
  Bibley Desktop (`desktop/`, Tauri 2) sends `Origin: tauri://localhost` on macOS and Linux and `http://tauri.localhost` on
  Windows; both are in `ORIGINS`, so sign-in and sync work once this Worker is deployed.
* Tests: `node tests/worker-security.test.mjs` (fake D1 / Workers AI / fetch, no network).

### Turnstile on sign-up (documented, not enabled)

Cloudflare Turnstile is free. To turn it on later: (1) Cloudflare dashboard > Turnstile > Add widget, hostname
`olivercraftboycompany-design.github.io` (and `appassets.androidplatform.net` for the app), mode "Managed"; (2) put the
**site key** in the app's sign-up form (`bibley-server.js` register call) with the Turnstile script
`https://challenges.cloudflare.com/turnstile/v0/api.js`, sending the token as `turnstile` in `POST /api/auth/register`;
(3) `npx wrangler secret put TURNSTILE_SECRET`; (4) in the Worker's register route, POST `secret`, `response` (the token) and
`remoteip` to `https://challenges.cloudflare.com/turnstile/v0/siteverify` and refuse the sign-up unless `success` is true.
The meta CSP in index.html doesn't restrict scripts or frames, so the widget needs no CSP change today. Not built yet because it
needs the dashboard step first.

## Bibley Cloud (10.2)

* `POST /api/ai/chat {model:"bc3"|"bc4", context, messages, chips}`: the Worker writes the Bibley persona itself (the same voice as the app's on-device Bibley 3.0 / 4.0) and adds the reading context the app sends. A request without `model` is a 10.1 app and still gets `AI_MODEL` (Gemma 4 26B) exactly as before, so live 10.1 phones keep working.
* The reply says `model` ("Bibley Cloud 3.0" / "Bibley Cloud 4.0") and `model_id`. `GET /api/ai/quota` lists the models; `GET /api/admin/stats` adds `ai_models_today` (replies and neurons per model).
* Cost per reply (prompt ~500 tokens, answer up to 230-260 tokens): Cloud 3.0 about 2-3 neurons, Cloud 4.0 about 6-10, chips well under 1, so the 9,500-neuron daily budget covers roughly 1,000-3,000 replies a day across everyone.

## Free-plan budget

* Cloud AI: about 6 neurons per reply with Gemma 4 (prompt ~500 tokens, answer up to 220 tokens) + well under 1 for the
  Granite 4.0 Micro follow-up chips, so the 9,500-neuron daily budget is roughly 1,400 replies a day across everyone.
* D1 free: 5 GB, 5M rows read / 100k rows written a day. Cloud Sync writes one row per changed setting.
* Passwords (10.2.1): the app stretches the password on the phone (PBKDF2-SHA256, 100,000 rounds, salt `bibley-v2:` + lowercased
  username, 32 bytes) and sends that key; the Worker stores SHA-256(16-byte random salt || key) (`users.pw_v = 2`). A request
  costs well under 1 ms of CPU for this. Rows made before 10.2.1 (`pw_v = 1`, PBKDF2 100k made here) are rewritten the first time a
  10.2.1 app signs in (`409 upgrade_needed`, then the app sends the password once more). Apps older than 10.2.1 still send the
  password: the Worker then runs PBKDF2 itself, limited to `KDF_IP_MAX` (30) per address per 10 minutes.
* Sign-in attempts: `LOGIN_USER_MAX` (30) per username and `LOGIN_IP_MAX` (600) per address per 10 minutes, plus 10 wrong
  passwords per username / 40 per address per 15 minutes. (10.10.5: the address is stored only as a salted hash tag.)
* Sessions: random 32-byte tokens, only their SHA-256 is stored, 90 days.

## Moving from the Tab server (until December 20, 2026)

* `POST /api/migrate/account` - Move my account: the app signs in to Tab with the password, then sets up the same user id, username and password here (checked against Tab's `/api/auth/me`).
* `POST /api/migrate/writings` - the Worker reads each writing from Tab itself with the person's Tab sign-in, so nothing can be forged.
* `POST /api/migrate/adopt {tab_token}` - **other devices switch by themselves**: a device that is still signed in to Tab sends its Tab sign-in; the Worker checks it with Tab's `/api/auth/me`, and if that account has a row in `migrations` (it moved) and the same user id here, it answers `{moved:true, user, token}` with a new session. Not moved yet: `{moved:false}`. Tab down: 503 `tab_unreachable` (the app keeps the banner and asks again later). Tab refused the sign-in: 401 `tab_refused`.
* `POST /api/migrate/done` - records the counts once the app checked everything arrived.

## Overflow AI (10.6)

When Workers AI's free daily budget runs out (or a model errors), `/api/ai/chat` now tries, in order:

1. `LIGHT_URL` (optional var): an Ollama server, e.g. Qwen 2.5 1.5B on a free Lightning AI Studio (`LIGHT_MODEL`, default `qwen2.5:1.5b`). Bibley Cloud 3.0 and 10.1 apps only, 8 s timeout.
2. GroqCloud free tier: secret `GROQ_API_KEY` (`echo -n KEY | npx wrangler secret put GROQ_API_KEY`), model `GROQ_MODEL` (default `qwen/qwen3.8-27b`), at most `GROQ_DAILY_MAX` (80) a day.
3. 10.10.12: Gemini free tier: secret `GEMINI_API_KEY`, model `GEMINI_MODEL` (default `gemini-3.5-flash-lite`, native API, minimal thinking, 15 s timeout), at most `GEMINI_DAILY_MAX` (200) a day.

A provider that answers 429 is skipped for its retry-after (60 s to 1 h) in that Worker instance. Only if all of them fail does the app fall back to on-device Bibley 3.0. Overflow replies still count toward `AI_DAILY_LIMIT` and show as `overflow-light` / `overflow-groq` / `overflow-gemini` in `ai_model_day`.

### Bibley Xeon and a self-maintaining Lightning (10.10.15)

* `model:"bcl"` (**Bibley Xeon**) asks Lightning first (same `LIGHT_DAILY_MAX` cap, 8 s timeout, Cloud 3.0 persona and rules). If Lightning has no address, is capped, times out or errors, the Bibley Cloud 3.0 path answers (Workers AI, then the Groq / Gemini overflow) with `via` `workers-ai` / `groq` / `gemini`; a Lightning answer has `via:"light"` and the same JSON answer (`format` / `answer`: reply, scripture references, interpretation, life) as Cloud 3.0, or `format:"text"` when it isn't valid JSON. Counted like every Bibley Cloud reply.
* **Self-updating address:** a quick tunnel gets a new `https://<name>.trycloudflare.com` address on every start. Have the Studio's start script post it:
  `curl -fsS -X POST https://bibley-api.bibley.workers.dev/api/light/register -H "X-Light-Secret: $SECRET" -H "Content-Type: application/json" -d "{\"url\":\"$TUNNEL_URL\"}"`
  Only `https://*.trycloudflare.com` is accepted (400 otherwise; 403 for a wrong secret or when `LIGHT_REGISTER_SECRET` is unset; 30 tries an hour per address). It's kept in D1 `kv` (`light_url`) and wins over `LIGHT_URL`, which stays as the fallback. The Worker reads it at most once per request.
* **Auto-wake:** when Lightning fails (network error, timeout, any 5xx such as the tunnel's 502 / 530) or there's no address, the Worker gets an access token (`POST https://platform.lightning.ai/oidc/token`, form body `grant_type=client_credentials&client_secret=LIGHT_API_KEY`; cached in D1 `kv` `light_token` until 60 s before `expires_in`) and posts `{"compute_config":{"name":"cpu-4","spot":false}}` with `Authorization: Bearer <token>` to `https://platform.lightning.ai/v1/projects/LIGHT_PROJECT_ID/cloudspaces/LIGHT_STUDIO_ID/start`, at most once per 10 minutes (`rate_limits` key `light:wake`), in `ctx.waitUntil`, so the reply never waits. A 401 from start drops the cached token. Skipped when `LIGHT_PROJECT_ID`, `LIGHT_STUDIO_ID` or `LIGHT_API_KEY` is unset. Only HTTP statuses are logged, never the key or token. (`LIGHT_USER_ID` / Basic auth is gone; delete that var if you set it.)
* `GET /api/light/status` (no sign-in): `{has_url, url_age_seconds, last_wake_at}`; never the address itself.

## Real-time Fellowship (10.12, WebSockets)

Open chats and server channels get new messages pushed over a WebSocket instead of 2.5 s polling.

- `GET /ws/fellowship/<chat:ID | channel:ID>` upgrades to a WebSocket after the same session check and membership check as
  `/api/fs/poll`. The browser sends the session token as a subprotocol (`["bibley", "bt.<token>"]`, answered with `bibley`),
  never in the URL.
- One Durable Object (`FellowshipRoom`, binding `ROOMS`) per room, using the WebSocket Hibernation API, so idle rooms cost
  nothing. `ping` is answered with `pong` without waking it. A room takes up to 500 sockets.
- D1 stays the source of truth: message POSTs (and note-share / call-notebook messages) are saved first, then the room is told
  and it broadcasts `{ t: "msg", room, message }`. A client that was disconnected catches up with `/api/fs/poll` (`m=` last n).
- The room also relays `{ t: "typing" }` from a socket to the others (not used by the app yet).
- `wrangler.toml` declares the binding and the `v1` migration with `new_sqlite_classes` (required for Durable Objects on the
  Workers free plan). Deploying again with wrangler keeps that migration; do not remove it.

## "Currently on" and group chats (2026-12-25)

- `POST /api/fs/reading {version, book, chapter, verse}` (signed in; `book` is a USFM code such as `ROM`, checked against the 66-book
  list with each book's chapter count, verse 1-176, version id `[a-z0-9_-]`; 12 a minute). Saved with a timestamp unless the person's
  "Share what I'm reading" switch is off, when it is ignored (`{shared:false}`). `DELETE /api/fs/reading` clears it.
- `PATCH /api/fs/me {shareReading}`: off clears the stored position; `profile.shareReading` (default on) comes back on `/me` and `/bootstrap`.
- The position (`reading: {version, book, b, chapter, verse, at}`) is added to `GET /api/fs/friends` (and `/bootstrap`) friends and to the new
  `GET /api/fs/communities/:id/members` (same invite-only wall as the server itself), only for people who are friends with the viewer or
  share a community with them, never across a block (either direction), and only while fresher than 7 days. Not pushed over the
  WebSocket rooms (they are per chat / channel); the app re-reads an open Friends list or member list every 30 s.
- Group chats are retired: `POST /api/fs/chats/group` answers `410 {code:"groups_retired"}`; existing group chats stay in D1 but are left out
  of `/chats`, `/bootstrap`, poll unread / stamp, `/share-targets` (`groups: []`), cannot be opened, posted to, called from, shared into or
  joined over a socket; `/chats/:id/members` and `/chats/:id/leave` are gone. Calls can still grow to several people with Invite.
