#!/usr/bin/env python3
"""Bibley 10.2.1 sign-in test (keys made on the phone, legacy upgrade, older apps, rate limits).

Usage:  python3 auth_test.py [base] [--local] [--limits]
  base      default https://bibley-api.bibley.workers.dev (use http://localhost:8787 with `wrangler dev`)
  --local   plant/read D1 rows in the local `wrangler dev` database instead of the real one
  --limits  also hit the attempt limits (30 sign-ins per username, 30 server-side PBKDF2 checks per address in 10 minutes):
            afterwards this address can't use the older-app path for 10 minutes, so run it last.
Needs wrangler (CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID for the real database) to plant a legacy (pw_v 1) row, the way
accounts made before 10.2.1 are stored, for a throwaway user. Every user it makes is deleted at the end; real users are never
touched. The Tab checks make a throwaway Tab account and delete it.
"""
import base64, hashlib, json, os, random, subprocess, sys, time, urllib.request, urllib.error, uuid

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
A = ARGS[0] if ARGS else "https://bibley-api.bibley.workers.dev"
LOCAL, LIMITS = "--local" in sys.argv, "--limits" in sys.argv
TAB = "https://bibley.sites.tab.bot"
HERE = os.path.dirname(os.path.abspath(__file__))
RES, MADE = [], []          # results; usernames to delete at the end


def call(base, path, method="GET", body=None, tok=None):
    h = {"Content-Type": "application/json", "Origin": "https://olivercraftboycompany-design.github.io", "User-Agent": "Mozilla/5.0 (bibley-auth-test)"}
    if tok: h["Authorization"] = "Bearer " + tok
    rq = urllib.request.Request(base + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
    try:
        with urllib.request.urlopen(rq, timeout=60) as r: return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw)
        except Exception: return e.code, {"raw": raw[:200].decode("utf8", "replace")}


def check(name, ok, info=""):
    RES.append((name, bool(ok))); print(("PASS " if ok else "FAIL ") + name + (("  -> " + str(info)[:300]) if not ok else ""))


def ckey(username, pw):     # what bibley-server.js key() makes on the phone
    return base64.b64encode(hashlib.pbkdf2_hmac("sha256", pw.encode(), ("bibley-v2:" + username.lower()).encode(), 100000, 32)).decode()


def d1(sql):
    cmd = ["npx", "wrangler", "d1", "execute", "bibley", "--local" if LOCAL else "--remote", "--json", "--command", sql]
    out = subprocess.run(cmd, cwd=os.environ.get("WRANGLER_DIR", HERE), capture_output=True, text=True, timeout=110)
    try: return json.loads(out.stdout)[0]["results"]
    except Exception: raise RuntimeError("d1 failed: " + out.stdout[-400:] + out.stderr[-400:])


def plant_legacy(username, pw, uid=None):
    """a row the way 10.1/10.2 stored it: PBKDF2-SHA256(password, 16-byte salt, 100k) made on the server, pw_v 1"""
    salt = os.urandom(16); h = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 100000, 32)
    uid = uid or str(uuid.uuid4()); t = int(time.time() * 1000)
    d1("INSERT INTO users (id,username,username_lower,display_name,password_salt,password_hash,pw_v,created_at,updated_at) VALUES "
       "('%s','%s','%s','%s','%s','%s',1,%d,%d)" % (uid, username, username.lower(), "Legacy " + username, salt.hex(), h.hex(), t, t))
    MADE.append(username); return uid


def pwv(username): r = d1("SELECT pw_v FROM users WHERE username_lower='%s'" % username.lower()); return r[0]["pw_v"] if r else None


sfx = str(random.randint(10000, 99999))
PW, PW2 = "Key-pass-1", "Key-pass-2"

s, j = call(A, "/api/health"); check("health says 10.2.1, auth 2", s == 200 and j.get("version") == "10.2.1" and j.get("auth") == 2, j)

# --- new app: register + sign in with the key ---
U1 = "kt_new" + sfx; K1 = ckey(U1, PW)
s, j = call(A, "/api/auth/register", "POST", {"username": U1, "key": K1, "kv": 2, "display_name": "Key Test"}); MADE.append(U1)
check("register with a key (10.2.1 app)", s == 200 and len(j.get("token", "")) == 64, j)
check("  row stored as v2", pwv(U1) == 2)
s, j = call(A, "/api/auth/login", "POST", {"username": U1.upper(), "key": K1, "kv": 2}); check("login with the key (case-insensitive name)", s == 200 and j.get("token"), j)
s, j = call(A, "/api/auth/login", "POST", {"username": U1, "key": ckey(U1, "wrong-pass"), "kv": 2}); check("wrong key -> 401 wrong_password", s == 401 and j.get("code") == "wrong_password", j)
s, j = call(A, "/api/auth/login", "POST", {"username": U1, "key": "not-a-key", "kv": 2}); check("malformed key -> 400", s == 400, j)
s, j = call(A, "/api/auth/login", "POST", {"username": U1, "password": PW}); check("older app (password) signs in to a v2 row", s == 200 and j.get("token"), j)
s, j = call(A, "/api/auth/login", "POST", {"username": U1, "password": "wrong-pass"}); check("older app wrong password -> 401", s == 401, j)
s, j = call(A, "/api/auth/login", "POST", {"username": "kt_nobody" + sfx, "key": K1, "kv": 2}); check("unknown user -> 401 no_user (app then tries the old server)", s == 401 and j.get("code") == "no_user", j)

# --- older app registers with a password: stored as v2, and a 10.2.1 app's key works for it ---
U2 = "kt_old" + sfx
s, j = call(A, "/api/auth/register", "POST", {"username": U2, "password": PW}); MADE.append(U2)
check("older app registers (password)", s == 200 and j.get("token"), j)
check("  stored as v2 (key made on the server once)", pwv(U2) == 2)
s, j = call(A, "/api/auth/login", "POST", {"username": U2, "key": ckey(U2, PW), "kv": 2}); check("  10.2.1 app signs in with its key (server and phone make the same key)", s == 200, j)
s, j = call(A, "/api/auth/register", "POST", {"username": "kt_sh" + sfx, "password": "abc"}); check("older app: short password refused", s == 400, j)

# --- legacy row (made before 10.2.1) ---
U3 = "kt_leg" + sfx; plant_legacy(U3, PW)
check("legacy row planted (pw_v 1)", pwv(U3) == 1)
s, j = call(A, "/api/auth/login", "POST", {"username": U3, "password": PW}); check("older app signs in to a legacy row", s == 200, j)
check("  row stays legacy (older apps can't make the key cheaply)", pwv(U3) == 1)
s, j = call(A, "/api/auth/login", "POST", {"username": U3, "key": ckey(U3, PW), "kv": 2}); check("10.2.1 app, key only -> 409 upgrade_needed", s == 409 and j.get("code") == "upgrade_needed", j)
s, j = call(A, "/api/auth/login", "POST", {"username": U3, "key": ckey(U3, PW), "kv": 2, "password": "wrong-pass"}); check("  retry with a wrong password -> 401, row unchanged", s == 401 and pwv(U3) == 1, j)
s, j = call(A, "/api/auth/login", "POST", {"username": U3, "key": ckey(U3, PW), "kv": 2, "password": PW}); check("  retry with key + password -> signed in", s == 200 and j.get("token"), j)
check("  row upgraded to v2", pwv(U3) == 2)
s, j = call(A, "/api/auth/login", "POST", {"username": U3, "key": ckey(U3, PW), "kv": 2}); check("  next sign-in: key only, no PBKDF2 on the server", s == 200, j)
s, j = call(A, "/api/auth/login", "POST", {"username": U3, "password": PW}); check("  older app still signs in after the upgrade", s == 200, j)
T3 = j.get("token")

# --- change password ---
s, j = call(A, "/api/auth/password", "POST", {"current_key": ckey(U3, "nope-nope"), "new_key": ckey(U3, PW2), "kv": 2}, T3); check("change password: wrong current key -> 401", s == 401, j)
s, j = call(A, "/api/auth/password", "POST", {"current_key": ckey(U3, PW), "new_key": ckey(U3, PW2), "kv": 2}, T3); check("change password with keys (10.2.1)", s == 200, j)
s, j = call(A, "/api/auth/login", "POST", {"username": U3, "key": ckey(U3, PW2), "kv": 2}); check("  new password's key signs in", s == 200, j); T3 = j.get("token")
s, j = call(A, "/api/auth/login", "POST", {"username": U3, "key": ckey(U3, PW), "kv": 2}); check("  old password's key refused", s == 401, j)
s, j = call(A, "/api/auth/password", "POST", {"current_password": PW2, "new_password": PW}, T3); check("change password from an older app (passwords)", s == 200, j)
s, j = call(A, "/api/auth/login", "POST", {"username": U3, "key": ckey(U3, PW), "kv": 2}); check("  then the 10.2.1 key for the new password works", s == 200 and pwv(U3) == 2, j); T3 = j.get("token")
U4 = "kt_lpw" + sfx; plant_legacy(U4, PW)
s, j = call(A, "/api/auth/login", "POST", {"username": U4, "password": PW}); T4 = j.get("token")
s, j = call(A, "/api/auth/password", "POST", {"current_key": ckey(U4, PW), "new_key": ckey(U4, PW2), "kv": 2}, T4); check("change password on a legacy row, key only -> 409 upgrade_needed", s == 409 and j.get("code") == "upgrade_needed", j)
s, j = call(A, "/api/auth/password", "POST", {"current_key": ckey(U4, PW), "new_key": ckey(U4, PW2), "kv": 2, "current_password": PW}, T4); check("  retry with current_password -> changed, v2", s == 200 and pwv(U4) == 2, j)
s, j = call(A, "/api/auth/login", "POST", {"username": U4, "key": ckey(U4, PW2), "kv": 2}); check("  signs in with the new key", s == 200, j)

# --- delete account ---
s, j = call(A, "/api/auth/account", "DELETE", {"key": ckey(U4, "nope-nope"), "kv": 2}, T4); check("delete: wrong key -> 401", s == 401, j)
s, j = call(A, "/api/auth/account", "DELETE", {"key": ckey(U4, PW2), "kv": 2}, T4); check("delete with the key (10.2.1)", s == 200 and pwv(U4) is None, j)
U5 = "kt_ldel" + sfx; plant_legacy(U5, PW)
s, j = call(A, "/api/auth/login", "POST", {"username": U5, "password": PW}); T5 = j.get("token")
s, j = call(A, "/api/auth/account", "DELETE", {"key": ckey(U5, PW), "kv": 2}, T5); check("delete on a legacy row, key only -> 409 upgrade_needed", s == 409 and j.get("code") == "upgrade_needed", j)
s, j = call(A, "/api/auth/account", "DELETE", {"key": ckey(U5, PW), "kv": 2, "password": PW}, T5); check("  retry with the password -> deleted", s == 200 and pwv(U5) is None, j)
U6 = "kt_odel" + sfx
s, j = call(A, "/api/auth/register", "POST", {"username": U6, "key": ckey(U6, PW), "kv": 2}); MADE.append(U6); T6 = j.get("token")
s, j = call(A, "/api/auth/account", "DELETE", {"password": PW}, T6); check("older app deletes a v2 account (password)", s == 200 and pwv(U6) is None, j)

# --- Move my account (needs the Tab server) ---
TU = "kt_mv" + sfx
s, j = call(TAB, "/api/auth/register", "POST", {"username": TU, "password": PW, "display_name": "Key Move"})
if s == 200:
    TK, TUID = j["token"], j["user"]["id"]; MADE.append(TU)
    s, j = call(A, "/api/migrate/account", "POST", {"username": TU, "key": ckey(TU, PW), "kv": 2, "tab_token": TK}); check("move: key only, stored as v2 (no password sent here)", s == 200 and j["user"]["id"] == TUID and pwv(TU) == 2, j)
    s, j = call(A, "/api/migrate/account", "POST", {"username": TU, "key": ckey(TU, PW), "kv": 2, "tab_token": TK}); check("move again (2nd phone): key checked, OK", s == 200, j)
    s, j = call(A, "/api/migrate/account", "POST", {"username": TU, "key": ckey(TU, PW2), "kv": 2, "tab_token": TK}); check("move again with another password -> 401 moved_other_password", s == 401 and j.get("code") == "moved_other_password", j)
    s, j = call(A, "/api/auth/login", "POST", {"username": TU, "key": ckey(TU, PW), "kv": 2}); check("moved account signs in with the key", s == 200, j); TN = j.get("token")
    s, j = call(A, "/api/auth/account", "DELETE", {"key": ckey(TU, PW), "kv": 2}, TN); check("  new-server copy deleted", s == 200, j)
    # a legacy row for a moved account (moved with a 10.1/10.2 app), then the 10.2.1 app moves again from another phone
    plant_legacy(TU, PW, TUID)
    s, j = call(A, "/api/migrate/account", "POST", {"username": TU, "key": ckey(TU, PW), "kv": 2, "tab_token": TK}); check("move onto a legacy row, key only -> 409 upgrade_needed", s == 409 and j.get("code") == "upgrade_needed", j)
    s, j = call(A, "/api/migrate/account", "POST", {"username": TU, "key": ckey(TU, PW), "kv": 2, "password": PW, "tab_token": TK}); check("  retry with the password -> OK, row now v2", s == 200 and pwv(TU) == 2, j); TN = j.get("token")
    s, j = call(A, "/api/auth/account", "DELETE", {"key": ckey(TU, PW), "kv": 2}, TN)
    s, j = call(A, "/api/migrate/account", "POST", {"username": TU, "password": PW, "tab_token": TK}); check("older app moves (password): stored as v2", s == 200 and pwv(TU) == 2, j); TN = j.get("token")
    s, j = call(A, "/api/auth/login", "POST", {"username": TU, "key": ckey(TU, PW), "kv": 2}); check("  10.2.1 key signs in to it", s == 200, j)
    call(A, "/api/auth/account", "DELETE", {"key": ckey(TU, PW), "kv": 2}, TN)
    s, j = call(TAB, "/api/auth/account", "DELETE", {"password": PW}, TK); check("clean up: Tab test account deleted", s == 200, j)
else:
    check("move: could make a Tab test account", False, j)

# --- limits ---
if LIMITS:
    U7 = "kt_lim" + sfx; K7 = ckey(U7, PW)
    s, j = call(A, "/api/auth/register", "POST", {"username": U7, "key": K7, "kv": 2}); MADE.append(U7)
    codes = [call(A, "/api/auth/login", "POST", {"username": U7, "key": K7, "kv": 2})[0] for _ in range(32)]
    check("31st sign-in for one username in 10 min -> 429 (successful ones count)", codes.count(200) >= 29 and codes[-1] == 429, codes)
    KA, KB = "kt_kda" + sfx, "kt_kdb" + sfx
    for u in (KA, KB): call(A, "/api/auth/register", "POST", {"username": u, "key": ckey(u, PW), "kv": 2}); MADE.append(u)
    out = [call(A, "/api/auth/login", "POST", {"username": (KA, KB)[i % 2], "password": PW}) for i in range(34)]
    check("server-side PBKDF2 (older apps) limited per address -> 429", any(s == 429 and "10 minutes" in j.get("error", "") and "sign-ins" not in j.get("error", "") for s, j in out), [s for s, _ in out])
    s, j = call(A, "/api/auth/login", "POST", {"username": KA, "key": ckey(KA, PW), "kv": 2}); check("  10.2.1 keys still sign in meanwhile", s == 200, j)

# --- clean up every user this test made (never anyone else) ---
for u in MADE:
    r = d1("SELECT id FROM users WHERE username_lower='%s'" % u.lower())
    for row in r:
        uid = row["id"]
        d1(";".join(q % uid for q in ["DELETE FROM sessions WHERE user_id='%s'", "DELETE FROM user_sync_state WHERE user_id='%s'", "DELETE FROM daily_active WHERE user_id='%s'",
                                       "DELETE FROM migrations WHERE user_id='%s'", "DELETE FROM ai_usage WHERE user_id='%s'", "DELETE FROM users WHERE id='%s'"]))
d1("DELETE FROM rate_limits WHERE k LIKE 'la:u:kt!_%' ESCAPE '!'")
d1("DELETE FROM auth_failures WHERE k LIKE 'u:kt!_%' ESCAPE '!'")
left = d1("SELECT COUNT(*) AS n FROM users WHERE username_lower LIKE 'kt!_%' ESCAPE '!'")[0]["n"]
check("clean up: no kt_ test users left", left == 0, left)
print("\n%d/%d passed" % (sum(1 for _, o in RES if o), len(RES)))
sys.exit(0 if all(o for _, o in RES) else 1)
