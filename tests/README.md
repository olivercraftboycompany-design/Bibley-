# Bibley tests

Run from the repo root. Browser tests need the app served on port 8765 and Playwright for Python (Chromium):

    (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)

| Test | What it checks | Command |
|---|---|---|
| `tools/route-test.js` | Study Assistant question router (87 cases) | `node tools/route-test.js` |
| `safety-detector.test.js` | 10.10.1 crisis detector: crisis phrasings, non-crisis controls, topic questions (`safety-cases.json`); the Worker's copy is byte-identical | `node tests/safety-detector.test.js` |
| `worker-safety.test.mjs` | 10.10.1 Worker `/api/ai/chat` answers a crisis with the fixed safety text and never calls a model (fake D1 + Workers AI, no network) | `node tests/worker-safety.test.mjs` |
| `crisis-ui.py` | 10.10.1 crisis response through the real UI in every AI mode (Bibley Pro, Bibley Cloud 3.0/4.0, Bibley 3.0/4.0 on device) plus Call Bibley, Verse Finder, Scroll Ask, Prophecy Finder, Plan maker; all AI hosts stubbed | `python3 tests/crisis-ui.py` (or `--only=pro,cloud-bc4,cloud-bc3,local-3.0,local-4.0,entry`, `--quick`) |
| `xss-regression.py` | 10.10.2 stored XSS: the audit payload (and 6 variants) typed, reopened, chat switch, saved/imported AI turns and verse sources, Settings chat history + chat view, Call transcripts, legacy chat import, Bibley Cloud answers + follow-up chips (tapped), Scroll Ask | `python3 tests/xss-regression.py` (`BIBLEY_URL=` to point at another server) |
| `grounding-test.py` | 10.10.3 AI Scripture verification offline: 10 real Bibley Cloud answers from the audit + 15 written cases (`fixtures/ai-answers.json`): check only for exact quoted words, neutral reference chips, John 22:1 / Hezekiah 3:16 / 2 Hezekiah flagged, "it says"/"which says"/single quotes, wrong verse corrected, Unchecked AI answer label | `python3 tests/grounding-test.py` |
| `cited-test.py` | Scripture / Interpretation / For your life split and reference chips (from 10.8), with the 10.10.3 checks | `python3 tests/cited-test.py [sepia]` |

Results and screenshots go to `tests/out/` (not committed). After editing `bibley-safety.js`, run `node tools/sync-safety-core.js` to copy the detector into `cloudflare/worker.js`.
