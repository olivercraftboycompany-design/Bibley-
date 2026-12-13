#!/usr/bin/env python3
"""Smoke test for bibley-api (Bibley 10.1, 10.2 Bibley Cloud, 10.2.1 sign-in keys).
Usage: python3 smoke.py [base] [--no-ai]   (the admin checks need ADMIN_USERS to include smoke_admin; --no-ai skips Cloud AI calls)
10.2.1: accounts are made and signed in with the key a 10.2.1 app makes on the phone (key() below, the same as
bibley-server.js); one check still uses the password the way 10.1/10.2 apps do. Every account it makes is deleted at the end.
The legacy-row upgrade, change password, delete and the limits are tested in auth_test.py."""
import base64, hashlib, json, sys, time, random, urllib.request, urllib.error
ARGV = [a for a in sys.argv[1:] if not a.startswith("--")]
A = ARGV[0] if ARGV else "https://bibley-api.bibley.workers.dev"
NOAI = "--no-ai" in sys.argv
def key(u, pw): return base64.b64encode(hashlib.pbkdf2_hmac("sha256", pw.encode(), ("bibley-v2:" + u.lower()).encode(), 100000, 32)).decode()
def K(u, pw, **kw): d = {"username": u, "key": key(u, pw), "kv": 2}; d.update(kw); return d
TAB = "https://bibley.sites.tab.bot"
ORIGIN = "https://olivercraftboycompany-design.github.io"
RES = []
def call(base, path, method="GET", body=None, tok=None, origin=ORIGIN):
    h = {"Content-Type": "application/json", "Origin": origin, "User-Agent": "Mozilla/5.0 (bibley-smoke)"}
    if tok: h["Authorization"] = "Bearer " + tok
    req = urllib.request.Request(base + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r: return r.status, json.loads(r.read() or b"null"), dict(r.headers)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: j = json.loads(raw)
        except Exception: j = {"raw": raw[:200].decode("utf8", "replace")}
        return e.code, j, dict(e.headers)
def check(name, ok, info=""):
    RES.append((name, bool(ok))); print(("PASS " if ok else "FAIL ") + name + (("  -> " + str(info)[:300]) if not ok or info else ""))
sfx = str(random.randint(1000, 9999))
UA, UB, ADM = "smoke_u" + sfx, "smoke_v" + sfx, "smoke_admin"

s, j, h = call(A, "/api/health"); check("health (10.2.1, sign-in keys, Bibley Cloud listed)", s == 200 and j["db"] == "ok" and j.get("version") == "10.2.1" and j.get("auth") == 2 and {m["id"] for m in j.get("ai", [])} == {"bc3", "bc4", "bcl"}, j)
s, j, h = call(A, "/api/auth/register", "POST", K(UA, "Smoke-pass-1", display_name="Smoke U"))
check("signup (key made on the phone)", s == 200 and j.get("token") and j["user"]["username"] == UA, j); TA = j.get("token")
check("CORS allows the github.io app", h.get("Access-Control-Allow-Origin") == ORIGIN, h.get("Access-Control-Allow-Origin"))
s, j, h = call(A, "/api/health", origin="https://evil.example"); check("CORS refuses other sites", "Access-Control-Allow-Origin" not in h)
s, j, _ = call(A, "/api/auth/register", "POST", K(UA, "Smoke-pass-1")); check("duplicate signup refused (409)", s == 409, j)
s, j, _ = call(A, "/api/auth/register", "POST", K("x", "Smoke-pass-1")); check("bad username refused (400)", s == 400, j)
s, j, _ = call(A, "/api/auth/register", "POST", {"username": "smoke_pw" + sfx, "password": "abc"}); check("older app: short password refused (400)", s == 400, j)
s, j, _ = call(A, "/api/auth/register", "POST", K("bibley_server", "Smoke-pass-1")); check("username still on Tab is protected (409 on_tab)", s == 409 and j.get("code") == "on_tab", j)
s, j, _ = call(A, "/api/auth/login", "POST", K(UA.upper(), "Smoke-pass-1")); check("login with the key (case-insensitive)", s == 200 and j.get("token"), j); TA2 = j.get("token")
s, j, _ = call(A, "/api/auth/login", "POST", {"username": UA, "password": "Smoke-pass-1"}); check("older app (password) still signs in", s == 200 and j.get("token"), j)
s, j, _ = call(A, "/api/auth/login", "POST", K(UA, "nope-nope")); check("wrong password -> 401", s == 401 and j["error"] == "Wrong username or password", j)
s, j, _ = call(A, "/api/auth/me", tok=TA); check("me", s == 200 and j["user"]["username"] == UA and j["is_admin"] is False, j)
s, j, _ = call(A, "/api/sync"); check("sync without token -> 401", s == 401, j)
items = {"bibley_prefs_v1": {"value": json.dumps({"theme": "sepia"}), "updated_at": 1700000000000}, "bible_highlights_v1": {"value": json.dumps({"1/1/1": {"color": "y"}}), "updated_at": 1700000000001}}
s, j, _ = call(A, "/api/sync", "POST", {"items": items}, TA); check("sync push", s == 200 and set(j["accepted"]) == set(items) and j["items"]["bibley_prefs_v1"]["updated_at"] == 1700000000000, j)
s, j, _ = call(A, "/api/sync", tok=TA2); check("sync pull from a 2nd session", s == 200 and j["items"]["bibley_prefs_v1"]["value"] == items["bibley_prefs_v1"]["value"], j)
s, j, _ = call(A, "/api/sync", "POST", {"items": {"bibley_prefs_v1": {"value": "old", "updated_at": 5}}}, TA); check("older push gets a newer server time", s == 200 and j["items"]["bibley_prefs_v1"]["updated_at"] > 1700000000000, j)
s, j, _ = call(A, "/api/sync", "POST", {"items": {"bad key!": {"value": "1", "updated_at": 1}}}, TA); check("bad key refused", s == 400 and j["error"].startswith("Bad key"), j)
# writings
s, j, _ = call(A, "/api/writings", "POST", {"title": "Smoke post", "body": "Hello **world** John 3:16"}, TA); W = (j or {}).get("writing") or {}
check("writing create", s == 200 and W.get("id") and W["is_author"] and W["version"] == 1, j)
s, j, _ = call(A, "/api/writings?scope=mine&limit=5", tok=TA); check("writings list mine", s == 200 and any(x["id"] == W.get("id") for x in j["items"]), j)
s, j, _ = call(A, "/api/writings?scope=all&limit=1", tok=TA); check("writings list all + paging cursor", s == 200 and "next_before" in j, j)
s, j, _ = call(A, "/api/writings?scope=all&q=Smoke%20post", tok=TA); check("writings search", s == 200 and any(x["id"] == W.get("id") for x in j["items"]), j)
s, j, _ = call(A, "/api/writings/" + W["id"], "PATCH", {"title": "Smoke post 2", "body": "b2", "version": 1}, TA); check("writing edit", s == 200 and j["writing"]["version"] == 2, j)
s, j, _ = call(A, "/api/writings/" + W["id"], "PATCH", {"title": "x", "body": "x", "version": 1}, TA); check("stale edit -> 409 with theirs", s == 409 and j["writing"]["version"] == 2, j)
s, j, _ = call(A, "/api/auth/register", "POST", K(UB, "Smoke-pass-2")); TB = j.get("token")
s, j, _ = call(A, "/api/writings/" + W["id"] + "/comments", "POST", {"body": "Amen"}, TB); C = (j or {}).get("comment") or {}; check("comment by another user", s == 200 and C.get("id"), j)
s, j, _ = call(A, "/api/writings/" + W["id"], "PATCH", {"title": "hack", "body": "x", "version": 2}, TB); check("non-editor edit -> 403", s == 403, j)
s, j, _ = call(A, "/api/users/lookup?username=" + UB, tok=TA); check("user lookup", s == 200 and j["user"]["username"] == UB, j)
s, j, _ = call(A, "/api/writings/" + W["id"] + "/editors", "POST", {"username": UB}, TA); check("add editor", s == 200 and any(e["username"] == UB for e in j["writing"]["editors"]), j)
s, j, _ = call(A, "/api/writings?scope=shared", tok=TB); check("shared-with-me list", s == 200 and any(x["id"] == W["id"] for x in j["items"]), j)
s, j, _ = call(A, "/api/writings/" + W["id"], "PATCH", {"title": "by editor", "body": "e", "version": 2}, TB); check("editor can edit", s == 200 and j["writing"]["updated_by"]["username"] == UB, j)
s, j, _ = call(A, "/api/writings/" + W["id"], tok=TA); check("full writing has comments + editors", s == 200 and len(j["writing"]["comments"]) == 1 and len(j["writing"]["editors"]) == 1, j)
s, j, _ = call(A, "/api/writings/" + W["id"] + "/comments/" + C["id"], "DELETE", tok=TA); check("author deletes a comment", s == 200, j)
s, j, _ = call(A, "/api/writings/" + W["id"] + "/editors/" + UB, "DELETE", tok=TA); check("remove editor", s == 200 and not j["writing"]["editors"], j)
s, j, _ = call(A, "/api/backup", tok=TA); check("backup export", s == 200 and j["kind"] == "bibley-backup" and len(j["writings"]) == 1 and "bibley_prefs_v1" in j["sync"], (s, str(j)[:200]))
BK = j
s, j, _ = call(A, "/api/writings/" + W["id"], "DELETE", tok=TB); check("non-author delete -> 403", s == 403, j)
s, j, _ = call(A, "/api/writings/" + W["id"], "DELETE", tok=TA); check("author deletes writing", s == 200, j)
s, j, _ = call(A, "/api/migrate/writings", "POST", {"restore": True, "writings": BK["writings"]}, TA); check("restore writings from backup", s == 200 and len(j["imported"]) == 1, j)
# AI
if NOAI: print("(--no-ai: Cloud AI checks skipped)")
else:
    s, j, _ = call(A, "/api/ai/quota", tok=TA); check("AI quota (10.2: 100 a day, Bibley Cloud models listed)", s == 200 and j["limit"] == 100 and j["used"] == 0 and [m["id"] for m in j.get("models", [])] == ["bc3", "bc4"], j)
    t0 = time.time()
    s, j, _ = call(A, "/api/ai/chat", "POST", {"messages": [{"role": "user", "content": "What does John 3:16 mean?"}], "chips": True}, TA)
    check("AI reply, 10.1 app request (AI_MODEL) in %.1fs" % (time.time() - t0), s == 200 and len(j.get("text", "")) > 40 and "<think>" not in j.get("text", ""), j)
    check("AI follow-up chips (Granite) 2-3", s == 200 and 2 <= len(j.get("suggest", [])) <= 3, j.get("suggest") if s == 200 else j)
    if s == 200: print("   answer words:", len(j["text"].split()), "| chips:", j["suggest"]); AIJ = j
    s, j, _ = call(A, "/api/ai/quota", tok=TA); check("AI usage counted", s == 200 and j["used"] == 1 and j["remaining"] == 99, j)
    # 10.2 Bibley Cloud 3.0 / 4.0: persona on the server, the same daily count for every model
    for mid, nm in (("bc3", "Bibley Cloud 3.0"), ("bc4", "Bibley Cloud 4.0")):
        t0 = time.time()
        s, j, _ = call(A, "/api/ai/chat", "POST", {"model": mid, "context": "The reader has John 3 (KJV) open.", "messages": [{"role": "user", "content": "What does John 3:16 mean?"}], "chips": True}, TA)
        check("%s reply in %.1fs" % (nm, time.time() - t0), s == 200 and j.get("model") == nm and j.get("model_id") == mid and len(j.get("text", "")) > 40, j)
        if s == 200: print("   %s words: %d | chips: %s" % (nm, len(j["text"].split()), j.get("suggest")))
    s, j, _ = call(A, "/api/ai/chat", "POST", {"model": "gpt-9", "messages": [{"role": "user", "content": "hi"}]}, TA); check("unknown Bibley Cloud model refused (400)", s == 400, j)
    s, j, _ = call(A, "/api/ai/quota", tok=TA); check("one shared count across models (3 used, 97 left)", s == 200 and j["used"] == 3 and j["remaining"] == 97, j)
s, j, _ = call(A, "/api/ai/unlimited", "POST", {"reason": "I lead a youth Bible study"}, TA); check("request unlimited", s == 200 and j["status"] == "pending", j)
# admin
s, j, _ = call(A, "/api/admin/stats", tok=TA); check("admin stats refused for normal users (403)", s == 403, j)
s, j, _ = call(A, "/api/auth/register", "POST", K(ADM, "Smoke-admin-1"))
if s != 200: s, j, _ = call(A, "/api/auth/login", "POST", K(ADM, "Smoke-admin-1"))
TADM = j.get("token")
s, j, _ = call(A, "/api/auth/me", tok=TADM)
if not j.get("is_admin"): print("(admin checks skipped: smoke_admin is not in ADMIN_USERS)")
else:
    check("admin account sees is_admin", True)
    s, j, _ = call(A, "/api/admin/stats", tok=TADM); check("admin stats", s == 200 and j["total_users"] >= 3 and (NOAI or j["ai_today"]["replies"] >= 1) and j["pending_requests"] >= 1, j)
    check("admin stats: replies per Bibley Cloud model today", s == 200 and (NOAI or {"bc3", "bc4"} <= {m["id"] for m in j.get("ai_models_today", [])}), j.get("ai_models_today"))
    print("   stats:", json.dumps(j)[:400])
    s, j, _ = call(A, "/api/admin/requests", tok=TADM); uid = next((r["user_id"] for r in j.get("items", []) if r["username"] == UA), None); check("pending requests list", s == 200 and uid, j)
    s, j, _ = call(A, "/api/admin/requests/" + str(uid), "POST", {"decision": "approve"}, TADM); check("approve unlimited", s == 200 and j["status"] == "approved", j)
    s, j, _ = call(A, "/api/ai/quota", tok=TA); check("approved user is unlimited", s == 200 and j["unlimited"] is True, j)
# cap: user B, fake 50 uses straight in D1 is not possible from here, so the cap test runs with AI_DAILY_LIMIT via wrangler (see cap.sh)
# other devices switch by themselves (POST /api/migrate/adopt): a Tab account, two Tab sessions (two devices)
TU, TPW = "smoke_ad" + sfx, "Smoke-adopt-1"
s, j, _ = call(TAB, "/api/auth/register", "POST", {"username": TU, "password": TPW, "display_name": "Smoke Adopt"})   # Tab still takes the password
if s == 200:
    TK1, TUID = j["token"], j["user"]["id"]
    s, j, _ = call(TAB, "/api/auth/login", "POST", {"username": TU, "password": TPW}); TK2 = j.get("token")
    s, j, _ = call(A, "/api/migrate/adopt", "POST", {"tab_token": "zz"}); check("adopt: bad token refused (400)", s == 400, j)
    s, j, _ = call(A, "/api/migrate/adopt", "POST", {"tab_token": "0" * 64}); check("adopt: token Tab doesn't know -> 401 tab_refused", s == 401 and j.get("code") == "tab_refused", j)
    s, j, _ = call(A, "/api/migrate/adopt", "POST", {"tab_token": TK2}); check("adopt before the account moved -> moved:false (banner stays)", s == 200 and j.get("moved") is False and not j.get("token"), j)
    s, j, _ = call(A, "/api/migrate/account", "POST", K(TU, TPW, tab_token=TK1)); check("move the account with the key (device 1)", s == 200 and j["user"]["id"] == TUID, j)
    TN1 = j.get("token"); call(A, "/api/migrate/done", "POST", {"sync_keys": 0, "writings": 0}, TN1)
    s, j, _ = call(A, "/api/migrate/adopt", "POST", {"tab_token": TK2}); check("adopt after the move -> new-server session, same user id (device 2)", s == 200 and j.get("moved") is True and j["user"]["id"] == TUID and len(j.get("token", "")) == 64, j)
    TN2 = j.get("token")
    s, j, _ = call(A, "/api/auth/me", tok=TN2); check("adopted session works (me)", s == 200 and j["user"]["username"] == TU and j["server"] == "cloudflare", j)
    s, j, _ = call(A, "/api/sync", "POST", {"items": {"bibley_prefs_v1": {"value": "{\"from\":\"device2\"}", "updated_at": int(time.time() * 1000)}}}, TN2); check("adopted device syncs to the new server", s == 200, j)
    s, j, _ = call(A, "/api/sync", tok=TN1); check("device 1 sees device 2's change", s == 200 and "device2" in (j["items"].get("bibley_prefs_v1") or {}).get("value", ""), j)
    # clean up: the Tab test account and the new-server copy
    s, j, _ = call(TAB, "/api/auth/account", "DELETE", {"password": TPW}, TK1); check("clean up: Tab test account deleted", s == 200, j)
    s, j, _ = call(A, "/api/migrate/adopt", "POST", {"tab_token": TK2}); check("adopt with a Tab session that no longer exists -> 401", s == 401, j)
    s, j, _ = call(A, "/api/auth/account", "DELETE", {"key": key(TU, TPW), "kv": 2}, TN1); check("clean up: new-server test account deleted (key)", s == 200, j)
else:
    check("adopt: could make a Tab test account", False, j)
call(A, "/api/auth/logout", "POST", tok=TA2)
s, j, _ = call(A, "/api/sync", tok=TA2); check("logout ends the session", s == 401, j)
# 10.2.1: clean up every account this test made (A, B and the admin) with the key, the way a 10.2.1 app deletes
for tok, u, pw in ((TA, UA, "Smoke-pass-1"), (TB, UB, "Smoke-pass-2"), (TADM, ADM, "Smoke-admin-1")):
    s, j, _ = call(A, "/api/auth/account", "DELETE", {"key": key(u, pw), "kv": 2}, tok); check("clean up: %s deleted" % u, s == 200, j)
print("\n%d/%d passed" % (sum(1 for _, o in RES if o), len(RES)))
json.dump({"users": [UA, UB], "ai": AIJ if "AIJ" in dir() else None}, open("/tmp/smoke_last.json", "w"))
