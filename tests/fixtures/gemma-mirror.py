# Local stand-in for huggingface.co used by tests/ondevice-ai-ui.py: <repo>/resolve/<rev>/<file> with Range, CORS, throttling.
# Put the real shards in /tmp/gm first: s1/s2.gguf = Felladrin/gguf-sharded-Q4_K_S-gemma-3-270m-it shards 1-2, b1..b3.gguf = ...-gemma-3-1b-it shards 1-3
# (revisions and SHA-256 in bibley-gemma.js), e.g. curl -L -o /tmp/gm/s1.gguf https://huggingface.co/<repo>/resolve/<rev>/model.shard-00001-of-00002.gguf
import http.server, os, re, sys, time, threading
MAP = {"gemma-3-270m-it": {"model.shard-00001-of-00002.gguf": "/tmp/gm/s1.gguf", "model.shard-00002-of-00002.gguf": "/tmp/gm/s2.gguf"},
       "gemma-3-1b-it": {"model.shard-00001-of-00003.gguf": "/tmp/gm/b1.gguf", "model.shard-00002-of-00003.gguf": "/tmp/gm/b2.gguf", "model.shard-00003-of-00003.gguf": "/tmp/gm/b3.gguf"}}
ST = {"bps": float(os.environ.get("MIRROR_BPS", "60e6")), "corrupt": False, "hits": [], "ignore_range": False}
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*"); self.send_header("Access-Control-Allow-Headers", "Range")
        self.send_header("Access-Control-Expose-Headers", "Content-Range, Content-Length, Accept-Ranges"); self.send_header("Cross-Origin-Resource-Policy", "cross-origin")
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.send_header("Content-Length", "0"); self.end_headers()
    def do_GET(self):
        p = self.path
        if p.startswith("/__ctl"):
            for kv in p.split("?", 1)[-1].split("&"):
                k, _, v = kv.partition("=")
                if k == "bps": ST["bps"] = float(v)
                if k == "corrupt": ST["corrupt"] = v == "1"
                if k == "ignore_range": ST["ignore_range"] = v == "1"
                if k == "reset": ST["hits"] = []
            body = repr({k: (v if k != "hits" else v[-30:]) for k, v in ST.items()}).encode()
            self.send_response(200); self.cors(); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
        m = re.match(r"^/[^/]+/gguf-sharded-Q4_K_S-([^/]+)/resolve/[0-9a-f]+/([^/?]+)", p)
        f = m and MAP.get(m.group(1), {}).get(m.group(2))
        if not f:
            self.send_response(404); self.cors(); self.send_header("Content-Length", "0"); self.end_headers(); return
        size = os.path.getsize(f); a, b = 0, size - 1; rng = self.headers.get("Range")
        mm = rng and re.match(r"bytes=(\d+)-(\d*)", rng)
        ST["hits"].append((m.group(2), rng or ""))
        if mm and not ST["ignore_range"]:
            a = int(mm.group(1)); b = int(mm.group(2)) if mm.group(2) else size - 1
            self.send_response(206); self.send_header("Content-Range", "bytes %d-%d/%d" % (a, b, size))
        else: self.send_response(200)
        self.cors(); self.send_header("Accept-Ranges", "bytes"); self.send_header("Content-Length", str(b - a + 1)); self.send_header("Content-Type", "application/octet-stream"); self.end_headers()
        with open(f, "rb") as fh:
            fh.seek(a); left = b - a + 1; pos = a; t0 = time.time(); sent = 0
            while left > 0:
                chunk = fh.read(min(262144, left))
                if ST["corrupt"] and pos <= 1000 < pos + len(chunk):
                    ba = bytearray(chunk); ba[1000 - pos] ^= 0xFF; chunk = bytes(ba)
                try: self.wfile.write(chunk)
                except Exception: return
                left -= len(chunk); pos += len(chunk); sent += len(chunk)
                lag = sent / ST["bps"] - (time.time() - t0)
                if lag > 0: time.sleep(lag)
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8903), H).serve_forever()
