#!/usr/bin/env python3
"""Bibley: publish the download-on-demand Bibles (one per language) after tools/bible-languages-build.py --catalog.

    python3 tools/bible-languages-publish.py --site ../bibley-bibles-site --report /tmp/lang-report.json

Writes
  * bible-languages.js (app): the list the reader adds to its picker. Each entry: id, code, title, english title, language
    (native + English), BCP-47 code, direction, licence, copyright line, source, file size, sha256 of the file, KJV-numbering stats.
  * <site>/index.html, <site>/CREDITS.txt, <site>/catalog.json beside the files.
With --upload every file in <site> is written to the Workers KV namespace bibley-bibles (needs CLOUDFLARE_API_TOKEN with
Workers KV edit), which the read-only Worker in cloudflare/bibles serves at https://bibley-bibles.bibley.workers.dev/<file>.
(Cloudflare Pages direct upload was tried first; it is not used.)
The files themselves are never committed to the app repository (see docs/TRANSLATIONS.md, "Download-on-demand Bibles").
"""
import argparse, hashlib, html, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
GOT = "2026-12-27"


ACCOUNT = "41522ed27183a43c57b5155c44b64116"
KV_NAMESPACE = "28f30694e17949f5acc437baf332bc1a"


def upload(site):
    import subprocess
    tok = os.environ.get("CLOUDFLARE_API_TOKEN", "")
    for f in sorted(os.listdir(site)):
        if f.startswith("_") or f.startswith("."):
            continue
        url = "https://api.cloudflare.com/client/v4/accounts/%s/storage/kv/namespaces/%s/values/%s" % (ACCOUNT, KV_NAMESPACE, f)
        r = subprocess.run(["curl", "-s", "-X", "PUT", "-H", "Authorization: Bearer " + tok, "-H", "Content-Type: application/octet-stream",
                            "--data-binary", "@" + os.path.join(site, f), url], capture_output=True, text=True)
        if '"success":true' not in r.stdout.replace(" ", ""):
            raise SystemExit("upload failed: " + f + " " + r.stdout[:200])
        print("uploaded", f)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", default=os.path.normpath(os.path.join(ROOT, "..", "bibley-bibles-site")))
    ap.add_argument("--report", required=True)
    ap.add_argument("--upload", action="store_true")
    a = ap.parse_args()
    cat = json.load(open(os.path.join(HERE, "bible-languages.json"), encoding="utf-8"))
    rep = json.load(open(a.report, encoding="utf-8"))
    out = []
    for o in cat:
        r = rep.get(o["id"])
        p = os.path.join(a.site, o["id"] + ".json.gz")
        if not r or not os.path.exists(p):
            raise SystemExit("not built: " + o["id"])
        data = open(p, "rb").read()
        e = {
            "id": o["id"], "code": o["iso"].upper(), "title": o["title"], "en": o["en_title"], "native": o["native"], "english": o["english"],
            "lang": o["lang"], "lic": o["lic"], "cr": o.get("copyright") or "", "hao": o["hao"],
            "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "got": GOT,
            "empty": r["missing"], "bridges": r.get("bridges", 0), "moved": r["moved"],
        }
        if r["dir"] == "rtl":
            e["dir"] = "rtl"
        if o.get("nc"):
            e["nc"] = 1
        out.append(e)
    out.sort(key=lambda e: e["english"].lower())
    js = ("/* Bibley: Bibles in other languages that download when picked (tools/bible-languages-publish.py; do not edit by hand).\n"
          "   Files: https://bibley-bibles.bibley.workers.dev/<id>.json.gz, built from the Free Use Bible API (bible.helloao.org) in KJV verse numbering.\n"
          "   Licences and copyright lines: docs/TRANSLATIONS.md. */\n"
          "window.BIBLEY_LANG_BIBLES = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")).replace("},{", "},\n{") + ";\n")
    open(os.path.join(ROOT, "bible-languages.js"), "w", encoding="utf-8").write(js)
    srcs = {o["id"]: o.get("website") or "" for o in cat}
    for e in out:
        e["src"] = srcs[e["id"]]
    site_cat = [{k: e[k] for k in ("id", "title", "en", "native", "english", "lang", "lic", "cr", "hao", "src", "bytes", "sha256")} for e in out]
    json.dump({"generated": GOT, "base": "https://bibley-bibles.bibley.workers.dev/", "bibles": site_cat}, open(os.path.join(a.site, "catalog.json"), "w"),
              ensure_ascii=False, indent=1)
    lines = ["Bibley: Bibles in other languages (download on demand)", "",
             "Each file is one Bible from the Free Use Bible API (https://bible.helloao.org), mostly built from eBible.org USFM.",
             "Bibley changed only the verse numbering (to the King James numbering, so compare and cross references line up)",
             "and the spacing; the words are unchanged. Files under CC BY-SA stay under CC BY-SA 4.0. NC = non-commercial only.", ""]
    for e in out:
        lines.append("%s.json.gz  %s (%s) - %s - %s%s%s" % (e["id"], e["title"], e["english"], e["en"], e["lic"],
                                                            (" - " + e["cr"]) if e["cr"] else "", (" - source: " + e["src"]) if e["src"] else ""))
    open(os.path.join(a.site, "CREDITS.txt"), "w", encoding="utf-8").write("\n".join(lines) + "\n")
    rows = "".join("<tr><td>%s</td><td lang=\"%s\"%s>%s</td><td>%s</td><td>%s</td><td><a href=\"%s.json.gz\">%s.json.gz</a> (%.1f MB)</td></tr>\n" % (
        html.escape(e["english"]), html.escape(e["lang"]), ' dir="rtl"' if e.get("dir") else "", html.escape(e["native"] + " - " + e["title"]),
        html.escape(e["lic"]), html.escape(e["cr"]), e["id"], e["id"], e["bytes"] / 1e6) for e in out)
    open(os.path.join(a.site, "index.html"), "w", encoding="utf-8").write(
        "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><title>Bibley Bibles</title>"
        "<style>body{font:15px/1.45 system-ui,sans-serif;margin:24px;max-width:1100px}td,th{padding:4px 8px;border-bottom:1px solid #ddd;vertical-align:top;text-align:left}</style>"
        "<h1>Bibley: Bibles in other languages</h1><p>Files the <a href='https://olivercraftboycompany-design.github.io/Bibley-/'>Bibley</a> reader downloads when you pick a "
        "language. Text from the <a href='https://bible.helloao.org'>Free Use Bible API</a> (eBible.org and others); verse numbers changed to the King James numbering, words unchanged. "
        "<a href='CREDITS.txt'>CREDITS.txt</a> &middot; <a href='catalog.json'>catalog.json</a></p><table><tr><th>Language</th><th>Bible</th><th>Licence</th><th>Copyright</th><th>File</th></tr>\n"
        + rows + "</table>\n")
    if a.upload:
        upload(a.site)
    print(len(out), "bibles,", round(sum(e["bytes"] for e in out) / 1e6, 1), "MB")


if __name__ == "__main__":
    main()
