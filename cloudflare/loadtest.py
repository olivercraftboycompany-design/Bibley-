#!/usr/bin/env python3
"""Steady sign-in load test for bibley-api (Bibley 10.2.1).

Usage: python3 loadtest.py [--rps 8] [--secs 240] [--users 100] [--base URL] [--out /tmp/bibley_load.json]
Plants --users throwaway accounts (username lt_<run>_<n>, stored the 10.2.1 way: SHA-256(salt || key made on the phone))
straight into D1 with wrangler, signs in to them round-robin with their keys at a steady --rps for --secs, then deletes the
accounts and their sessions and rate-limit rows. Counts every status, Cloudflare error codes in the body (1102 = CPU limit,
1015/1027 = rate limited), and latency. The per-address sign-in limit (LOGIN_IP_MAX, 600 per 10 minutes) must be raised
for the run (wrangler deploy --var LOGIN_IP_MAX:100000) and put back afterwards; each username stays under LOGIN_USER_MAX.
"""
import argparse, base64, hashlib, json, os, random, re, subprocess, threading, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

ap = argparse.ArgumentParser()
ap.add_argument("--rps", type=float, default=8); ap.add_argument("--secs", type=int, default=240); ap.add_argument("--users", type=int, default=100)
ap.add_argument("--base", default="https://bibley-api.bibley.workers.dev"); ap.add_argument("--out", default="/tmp/bibley_load.json")
a = ap.parse_args()
HERE = os.path.dirname(os.path.abspath(__file__)); RUN = "%04d" % random.randint(0, 9999); PW = "Load-pass-1"


def d1(sql):
    out = subprocess.run(["npx", "wrangler", "d1", "execute", "bibley", "--remote", "--json", "--command", sql], cwd=HERE, capture_output=True, text=True, timeout=110)
    try: return json.loads(out.stdout)[0]["results"]
    except Exception: raise RuntimeError(out.stdout[-300:] + out.stderr[-300:])


def key(u): return base64.b64encode(hashlib.pbkdf2_hmac("sha256", PW.encode(), ("bibley-v2:" + u).encode(), 100000, 32)).decode()


users, rows, t0 = [], [], int(time.time() * 1000)
for i in range(a.users):
    u = "lt_%s_%d" % (RUN, i); k = key(u); salt = os.urandom(16)
    h = hashlib.sha256(salt + base64.b64decode(k)).hexdigest()
    users.append((u, k)); rows.append("('lt-%s-%d','%s','%s','Load test','%s','%s',2,%d,%d)" % (RUN, i, u, u, salt.hex(), h, t0, t0))
for i in range(0, len(rows), 50):
    d1("INSERT INTO users (id,username,username_lower,display_name,password_salt,password_hash,pw_v,created_at,updated_at) VALUES " + ",".join(rows[i:i + 50]))
print("planted", len(users), "users, run", RUN, flush=True)

lock = threading.Lock(); stats = {"n": 0, "status": {}, "cf_codes": {}, "lat": [], "errors": [], "per_min": {}}


def one(i):
    u, k = users[i % len(users)]
    body = json.dumps({"username": u, "key": k, "kv": 2}).encode()
    rq = urllib.request.Request(a.base + "/api/auth/login", data=body, method="POST", headers={"Content-Type": "application/json", "Origin": "https://olivercraftboycompany-design.github.io", "User-Agent": "Mozilla/5.0 (bibley-loadtest)"})
    t = time.time(); code, txt = 0, ""
    try:
        with urllib.request.urlopen(rq, timeout=30) as r: code, txt = r.status, r.read(400).decode("utf8", "replace")
    except urllib.error.HTTPError as e: code, txt = e.code, e.read(2000).decode("utf8", "replace")
    except Exception as e: code, txt = -1, repr(e)[:200]
    dt = (time.time() - t) * 1000
    m = re.search(r"Error (1\d{3})|error code: (1\d{3})", txt)
    with lock:
        stats["n"] += 1; stats["status"][str(code)] = stats["status"].get(str(code), 0) + 1; stats["lat"].append(dt)
        mn = str(int((t - T0) // 60)); pm = stats["per_min"].setdefault(mn, {}); pm[str(code)] = pm.get(str(code), 0) + 1
        if m: c = m.group(1) or m.group(2); stats["cf_codes"][c] = stats["cf_codes"].get(c, 0) + 1
        if code != 200 and len(stats["errors"]) < 20: stats["errors"].append({"t": round(t - T0, 1), "code": code, "body": txt[:200]})


T0 = time.time()
with ThreadPoolExecutor(max_workers=32) as ex:
    i = 0
    while time.time() - T0 < a.secs:
        nxt = T0 + i / a.rps
        if nxt > time.time(): time.sleep(nxt - time.time())
        ex.submit(one, i); i += 1
        if i % int(a.rps * 30) == 0:
            with lock: print("t=%ds sent=%d done=%d status=%s cf=%s" % (time.time() - T0, i, stats["n"], stats["status"], stats["cf_codes"]), flush=True)
dur = time.time() - T0
lat = sorted(stats["lat"])
q = lambda p: round(lat[min(len(lat) - 1, int(p * len(lat)))], 1) if lat else None
res = {"run": RUN, "base": a.base, "target_rps": a.rps, "secs": round(dur, 1), "requests": stats["n"], "achieved_rps": round(stats["n"] / dur, 2), "status": stats["status"],
       "cloudflare_error_codes": stats["cf_codes"], "latency_ms": {"p50": q(.5), "p90": q(.9), "p99": q(.99), "max": round(lat[-1], 1) if lat else None}, "per_minute": stats["per_min"], "first_errors": stats["errors"]}
print(json.dumps(res, indent=1), flush=True)
json.dump(res, open(a.out, "w"), indent=1)
# clean up: the load-test accounts, their sessions and their rate-limit rows (never anything else)
d1("DELETE FROM sessions WHERE user_id LIKE 'lt-%s-%%'" % RUN)
d1("DELETE FROM daily_active WHERE user_id LIKE 'lt-%s-%%'" % RUN)
d1("DELETE FROM users WHERE id LIKE 'lt-%s-%%'" % RUN)
d1("DELETE FROM rate_limits WHERE k LIKE 'la:u:lt!_%s!_%%' ESCAPE '!'" % RUN)
left = d1("SELECT COUNT(*) AS n FROM users WHERE id LIKE 'lt-%s-%%'" % RUN)[0]["n"]
print("cleaned up; load-test users left:", left, flush=True)
