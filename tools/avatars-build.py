#!/usr/bin/env python3
"""Writes the premade profile pictures in avatars/*.svg (2026-12-26).

Each picture is drawn by hand here as plain SVG shapes: a 96x96 square in one of four Bibley backgrounds
(navy, cream, gold, sage), a soft disc and a thin ring, and a Christian or Bible symbol kept inside the
middle circle so any round crop shows all of it. No text, no fonts, no images, no people's faces.
The list of ids must match AVATAR_PRESETS in cloudflare/worker.js and PRESETS in bibley-avatars.js
(tests/avatars-ui.py checks this). Run: python3 tools/avatars-build.py
"""
import os, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "avatars")

# B background, F soft disc, M main ink, S second ink, D a darker shade for depth
PAL = {
    "navy":  dict(B="#1d2741", F="#27345a", M="#d9b86f", S="#f4ecd8", D="#141b2e"),
    "cream": dict(B="#f3ead4", F="#e8dbb9", M="#1d2741", S="#a87f33", D="#c9a867"),
    "gold":  dict(B="#c9a867", F="#d6b97e", M="#1d2741", S="#f8f1e0", D="#a8873f"),
    "sage":  dict(B="#4a6352", F="#557060", M="#e2c47f", S="#f4ecd8", D="#2f4538"),
}

A = {}  # id -> (name, palette, body using {B} {F} {M} {S} {D})

A["dove"] = ("Dove", "navy", """
<path fill="{S}" d="M17 56c9 1 17-1 23-6 5-5 9-11 16-13 5-1 9 0 12 3l7-1-5 5c1 10-6 19-17 22-11 3-24-1-36-10z"/>
<path fill="{M}" d="M39 48c-4-11-1-22 8-30 2 9 6 15 12 19-8 1-15 5-20 11z"/>
<path fill="{M}" opacity=".7" d="M33 51c-6-7-8-15-6-24 5 5 10 9 17 11-5 3-8 8-11 13z"/>
<circle cx="66" cy="41" r="1.7" fill="{D}"/>
<path fill="none" stroke="{M}" stroke-width="1.8" stroke-linecap="round" d="M75 43c3 3 4 6 4 10"/>
<ellipse cx="78" cy="48" rx="2.2" ry="4.2" fill="{M}" transform="rotate(-30 78 48)"/>
<ellipse cx="81.5" cy="52" rx="2" ry="4" fill="{M}" transform="rotate(35 81.5 52)"/>
""")

A["lamb"] = ("Lamb", "gold", """
<path stroke="{M}" stroke-width="2.4" stroke-linecap="round" d="M30 66V22"/>
<path fill="{S}" stroke="{M}" stroke-width="1.6" stroke-linejoin="round" d="M30 22l14 4-14 5z"/>
<path stroke="{M}" stroke-width="3.2" stroke-linecap="round" d="M41 61v11M47 63v10M57 63v10M63 61v11"/>
<g fill="{S}"><circle cx="42" cy="52" r="9"/><circle cx="51" cy="47" r="10"/><circle cx="61" cy="51" r="9"/><circle cx="46" cy="58" r="8"/><circle cx="57" cy="58" r="8"/></g>
<ellipse cx="69" cy="43" rx="6.5" ry="5.5" fill="{M}"/>
<path fill="{M}" d="M64 40c-4-1-6 1-7 3 3 1 5 0 7-1z"/>
<circle cx="70.5" cy="42" r="1.1" fill="{S}"/>
""")

A["lion"] = ("Lion of Judah", "navy", """
<path fill="{M}" d="M36 24l4 6 4-8 4 8 4-8 4 8 4-6v7H36z"/>
<g fill="{M}">""" + "".join(
    '<circle cx="{:.1f}" cy="{:.1f}" r="6.4"/>'.format(48 + 19 * __import__("math").cos(i * 3.14159 / 6), 54 + 19 * __import__("math").sin(i * 3.14159 / 6))
    for i in range(12)) + """</g>
<circle cx="48" cy="54" r="19" fill="{M}"/>
<circle cx="48" cy="55" r="13" fill="{S}"/>
<circle cx="43" cy="52" r="1.6" fill="{D}"/><circle cx="53" cy="52" r="1.6" fill="{D}"/>
<path fill="{D}" d="M45 57h6l-3 3.5z"/>
<path fill="none" stroke="{D}" stroke-width="1.4" stroke-linecap="round" d="M48 60.5v2.5M48 63c-1.5 1.6-3.5 1.6-5 .5M48 63c1.5 1.6 3.5 1.6 5 .5"/>
""")

A["fish"] = ("Ichthys", "cream", """
<path fill="none" stroke="{M}" stroke-width="4.2" stroke-linecap="round" d="M16 52C28 30 58 30 76 58M16 44C28 66 58 66 76 38"/>
<circle cx="62" cy="45.5" r="2.4" fill="{M}"/>
<path fill="none" stroke="{S}" stroke-width="2" stroke-linecap="round" d="M24 72c4-3 8-3 12 0s8 3 12 0 8-3 12 0 8 3 12 0"/>
""")

A["cross"] = ("Cross", "cream", """
<g stroke="{S}" stroke-width="2" stroke-linecap="round" opacity=".8">""" + "".join(
    '<path d="M{:.1f} {:.1f}L{:.1f} {:.1f}"/>'.format(48 + 20 * __import__("math").cos(a), 38 + 20 * __import__("math").sin(a), 48 + 31 * __import__("math").cos(a), 38 + 31 * __import__("math").sin(a))
    for a in [i * 3.14159 / 8 for i in range(16)]) + """</g>
<path fill="{M}" d="M44 18h8v14h14v8H52v38h-8V40H30v-8h14z"/>
""")

A["crown-of-thorns"] = ("Crown of thorns", "sage", """
<g fill="none" stroke-linecap="round">
<ellipse cx="48" cy="50" rx="31" ry="14" stroke="{D}" stroke-width="6"/>
<path stroke="{S}" stroke-width="3" d="M17 48c9 10 25 15 38 11s20-9 24-13M19 55c7-8 23-13 36-11s21 7 22 12M23 42c11 4 25 3 37-2s16-3 18 1"/>
</g>
<g stroke="{M}" stroke-width="2.6" stroke-linecap="round">
<path d="M22 41l-4-8M35 37l-1-9M50 36l2-9M64 38l5-8M76 46l8-3M19 55l-8 2M28 61l-4 7M44 64l-1 9M59 63l3 8M71 58l7 5"/>
</g>
""")

A["olive-branch"] = ("Olive branch", "sage", """
<path fill="none" stroke="{S}" stroke-width="2.8" stroke-linecap="round" d="M24 74C36 62 48 46 72 24"/>
<g fill="{M}">
<ellipse cx="34" cy="58" rx="3.6" ry="9" transform="rotate(-70 34 58)"/>
<ellipse cx="34" cy="70" rx="3.6" ry="9" transform="rotate(30 34 70)"/>
<ellipse cx="46" cy="46" rx="3.6" ry="9" transform="rotate(-75 46 46)"/>
<ellipse cx="48" cy="58" rx="3.6" ry="9" transform="rotate(25 48 58)"/>
<ellipse cx="58" cy="34" rx="3.6" ry="9" transform="rotate(-80 58 34)"/>
<ellipse cx="61" cy="45" rx="3.6" ry="9" transform="rotate(20 61 45)"/>
<ellipse cx="72" cy="24" rx="3.4" ry="8" transform="rotate(45 72 24)"/>
</g>
<circle cx="40" cy="63" r="3.6" fill="{D}"/><circle cx="54" cy="50" r="3.6" fill="{D}"/><circle cx="65" cy="38" r="3.2" fill="{D}"/>
""")

A["ark"] = ("Noah's ark", "gold", """
<path fill="none" stroke="{S}" stroke-width="2" stroke-linecap="round" opacity=".9" d="M22 40a26 26 0 0 1 52 0M27 40a21 21 0 0 1 42 0"/>
<rect x="36" y="42" width="24" height="12" fill="{S}"/>
<path fill="{M}" d="M33 43l15-8 15 8z"/>
<rect x="45" y="46" width="6" height="5" fill="{M}"/>
<path fill="{M}" d="M18 54h60l-7 13H26z"/>
<path stroke="{S}" stroke-width="1.4" d="M23 60h50" opacity=".55"/>
<path fill="none" stroke="{S}" stroke-width="2.4" stroke-linecap="round" d="M20 73c4-3 8-3 12 0s8 3 12 0 8-3 12 0 8 3 12 0 6-2 8-1"/>
""")

A["burning-bush"] = ("Burning bush", "sage", """
<path fill="{M}" d="M48 16c6 9 14 15 13 27 6-4 6-10 5-15 7 8 9 19 4 30H26c-5-10-2-21 5-28 0 5 1 10 5 13-2-12 6-18 12-27z"/>
<path fill="{S}" d="M48 32c4 6 8 10 7 18 3-2 3-5 3-8 3 4 4 10 1 16H37c-3-6-1-11 2-15 0 3 1 5 3 7-1-8 3-12 6-18z"/>
<g fill="{D}"><circle cx="34" cy="64" r="9"/><circle cx="48" cy="60" r="10"/><circle cx="62" cy="64" r="9"/><circle cx="41" cy="70" r="8"/><circle cx="56" cy="70" r="8"/></g>
<path stroke="{D}" stroke-width="3" stroke-linecap="round" d="M48 72v8"/>
""")

A["scroll"] = ("Open scroll", "cream", """
<path fill="#fffaf0" stroke="{M}" stroke-width="1.6" d="M28 30h40v38H28z"/>
<g stroke="{S}" stroke-width="2" stroke-linecap="round"><path d="M34 38h28M34 44h28M34 50h24M34 56h28M34 62h18"/></g>
<rect x="20" y="26" width="9" height="46" rx="4.5" fill="{M}"/>
<rect x="67" y="26" width="9" height="46" rx="4.5" fill="{M}"/>
<g fill="{S}"><rect x="22.5" y="20" width="4" height="8" rx="2"/><rect x="22.5" y="70" width="4" height="8" rx="2"/><rect x="69.5" y="20" width="4" height="8" rx="2"/><rect x="69.5" y="70" width="4" height="8" rx="2"/></g>
""")

A["lamp"] = ("Oil lamp", "navy", """
<path fill="{M}" d="M22 58c2-8 14-12 30-12 10 0 17 2 22-2l4 3c-3 4-7 6-10 8 1 6-6 11-20 11-16 0-27-3-26-8z"/>
<ellipse cx="44" cy="51" rx="7" ry="2.4" fill="{D}"/>
<path fill="none" stroke="{M}" stroke-width="3" stroke-linecap="round" d="M23 57c-6-2-7-8-2-10"/>
<path fill="{M}" d="M73 44c-6-6-4-13 1-20 2 6 8 9 6 16-1 3-4 5-7 4z"/>
<path fill="{S}" d="M74 41c-3-3-2-7 1-11 1 3 4 5 3 8-1 2-2 3-4 3z"/>
<path fill="none" stroke="{S}" stroke-width="1.6" stroke-linecap="round" opacity=".7" d="M33 62c8 2 18 2 26 0"/>
""")

A["shepherds-staff"] = ("Shepherd's staff", "sage", """
<path fill="{D}" d="M12 72c12-8 26-10 40-8s24 3 32-1v20H12z"/>
<path fill="none" stroke="{S}" stroke-width="6" stroke-linecap="round" d="M52 78V36c0-15-18-18-22-5"/>
<path stroke="{M}" stroke-width="6" d="M52 50v6"/>
<g fill="{S}"><circle cx="70" cy="60" r="4.5"/><circle cx="75" cy="58" r="5"/><circle cx="80" cy="61" r="4"/></g>
<circle cx="66" cy="57" r="2.8" fill="{M}"/>
<path fill="none" stroke="{M}" stroke-width="2.2" stroke-linecap="round" d="M24 74c2-5 4-8 6-9M32 72c0-4 1-7 3-9M70 76c-1-5-2-7-4-8"/>
""")

A["wheat"] = ("Wheat", "sage", """
<g fill="none" stroke="{S}" stroke-width="2.2" stroke-linecap="round"><path d="M48 80V24M48 80C44 62 36 50 30 38M48 80c4-18 12-30 18-42"/></g>
<g fill="{M}">""" + "".join(
    '<ellipse cx="{:.1f}" cy="{:.1f}" rx="2.6" ry="5.4" transform="rotate({} {:.1f} {:.1f})"/>'.format(x, y, r, x, y)
    for (x, y, r) in [(44.5, 30, -30), (51.5, 30, 30), (44.5, 39, -30), (51.5, 39, 30), (44.5, 48, -30), (51.5, 48, 30), (48, 21, 0),
                      (27, 36, -55), (32, 33, 5), (28, 44, -55), (34, 41, 5), (31, 51, -55),
                      (69, 36, 55), (64, 33, -5), (68, 44, 55), (62, 41, -5), (65, 51, 55)]) + """</g>
""")

A["grapevine"] = ("Grapevine", "cream", """
<path fill="none" stroke="{S}" stroke-width="2.6" stroke-linecap="round" d="M24 26c10 0 18 2 24 8 4-6 12-8 20-6M74 26c3 3 4 7 2 10"/>
<path fill="{S}" d="M58 22c4-6 12-6 16-2-2 1-3 3-2 5-4 0-6 3-6 5-3-2-6-5-8-8z"/>
<g fill="{M}">""" + "".join('<circle cx="{}" cy="{}" r="5.2"/>'.format(x, y) for (x, y) in
    [(40, 40), (51, 40), (62, 40), (35, 50), (46, 50), (57, 50), (40, 60), (51, 60), (46, 70)]) + """</g>
<g fill="{F}" opacity=".7">""" + "".join('<circle cx="{}" cy="{}" r="1.4"/>'.format(x - 2, y - 2) for (x, y) in
    [(40, 40), (51, 40), (62, 40), (35, 50), (46, 50), (57, 50), (40, 60), (51, 60), (46, 70)]) + """</g>
""")

A["star"] = ("Star of Bethlehem", "navy", """
<path fill="{M}" d="M48 14l4 24 22 4-22 4-4 36-4-36-22-4 22-4z"/>
<path fill="{S}" d="M48 30l2.4 9.6L60 42l-9.6 2.4L48 54l-2.4-9.6L36 42l9.6-2.4z"/>
<g fill="{S}"><circle cx="26" cy="26" r="1.6"/><circle cx="70" cy="24" r="1.3"/><circle cx="72" cy="62" r="1.5"/><circle cx="25" cy="60" r="1.2"/><circle cx="62" cy="72" r="1"/></g>
""")

A["anchor"] = ("Anchor", "gold", """
<circle cx="48" cy="22" r="5.5" fill="none" stroke="{M}" stroke-width="3.6"/>
<path stroke="{M}" stroke-width="4.4" stroke-linecap="round" d="M48 28v46M36 36h24"/>
<path fill="none" stroke="{M}" stroke-width="4.4" stroke-linecap="round" d="M24 54c2 14 12 21 24 21s22-7 24-21"/>
<path fill="{M}" d="M19 56l6-8 5 8zM77 56l-6-8-5 8z"/>
<circle cx="48" cy="22" r="1.6" fill="{S}"/>
""")

A["tablets"] = ("Tablets of the Law", "cream", """
<path fill="{M}" d="M22 74V32c0-8 5-13 12-13s12 5 12 13v42zM50 74V32c0-8 5-13 12-13s12 5 12 13v42z"/>
<g stroke="{D}" stroke-width="2.2" stroke-linecap="round"><path d="M28 36h12M28 44h12M28 52h12M28 60h12M28 68h8M56 36h12M56 44h12M56 52h12M56 60h12M56 68h8"/></g>
""")

A["harp"] = ("Harp of David", "navy", """
<path fill="none" stroke="{M}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" d="M30 76V22c10 0 16 8 24 10s14-2 16 4"/>
<path fill="none" stroke="{M}" stroke-width="4.6" stroke-linecap="round" d="M70 36L32 76"/>
<g stroke="{S}" stroke-width="1.4" stroke-linecap="round" opacity=".9">""" + "".join(
    '<path d="M{x} {y1}V{y2}"/>'.format(x=x, y1=y1, y2=76 - (x - 30) * 40 / 38 - 2) for (x, y1) in [(36, 25), (42, 27.5), (48, 30.5), (54, 32.5), (60, 33), (65, 34.5)]) + """</g>
<circle cx="30" cy="22" r="3.4" fill="{S}"/>
""")

A["loaves-and-fish"] = ("Loaves and fish", "gold", """
<path fill="{M}" d="M22 54h52l-6 20H28z"/>
<path stroke="{S}" stroke-width="1.6" opacity=".55" d="M25 61h46M27 67h42"/>
<g fill="{S}" stroke="{M}" stroke-width="1.6"><ellipse cx="34" cy="50" rx="10" ry="6"/><ellipse cx="62" cy="50" rx="10" ry="6"/><ellipse cx="48" cy="47" rx="10" ry="6.5"/></g>
<g stroke="{M}" stroke-width="1.4" stroke-linecap="round" opacity=".7"><path d="M44 45l2-3M49 45l2-3M30 48l2-3M58 48l2-3M63 48l2-3"/></g>
<path fill="{S}" stroke="{M}" stroke-width="1.6" stroke-linejoin="round" d="M28 30c6-6 16-6 22 0-6 6-16 6-22 0zM50 30l7-5v10z"/>
<path fill="{S}" stroke="{M}" stroke-width="1.6" stroke-linejoin="round" d="M68 38c-6-6-16-6-22 0 6 6 16 6 22 0zM46 38l-7-5v10z"/>
<circle cx="33" cy="29.5" r="1.1" fill="{M}"/><circle cx="63" cy="37.5" r="1.1" fill="{M}"/>
""")

A["mustard-tree"] = ("Mustard seed tree", "sage", """
<path fill="{D}" d="M45 78h6l-1-22 7-8-2-2-6 6V40h-3v12l-6-6-2 2 7 8z"/>
<g fill="{M}"><circle cx="48" cy="34" r="13"/><circle cx="34" cy="42" r="10"/><circle cx="62" cy="42" r="10"/><circle cx="40" cy="28" r="9"/><circle cx="57" cy="27" r="9"/></g>
<g fill="none" stroke="{S}" stroke-width="1.8" stroke-linecap="round"><path d="M28 20q3-3 5 0q2-3 5 0M60 16q2.5-2.5 4.5 0q2-2.5 4.5 0"/></g>
<circle cx="48" cy="78" r="2" fill="{S}"/>
""")

A["empty-tomb"] = ("Empty tomb", "gold", """
<g stroke="{S}" stroke-width="2" stroke-linecap="round" opacity=".85"><path d="M48 22v-6M36 25l-3-5M60 25l3-5M28 33l-5-3M68 33l5-3"/></g>
<path fill="{M}" d="M16 70c6-20 20-32 34-32s26 10 30 32z"/>
<path fill="{S}" d="M34 70V58c0-7 5-12 11-12s11 5 11 12v12z"/>
<circle cx="66" cy="62" r="9" fill="{D}" stroke="{S}" stroke-width="1.8"/>
<path fill="{M}" d="M14 70h68v8H14z"/>
""")

A["alpha-omega"] = ("Alpha and Omega", "cream", """
<path fill="none" stroke="{M}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="M17 66L28 32l11 34M21.5 54h13"/>
<path fill="none" stroke="{M}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="M56 66h8c-9-5-10-14-7-21 2-6 6-9 11-9s9 3 11 9c3 7 2 16-7 21h8"/>
<path stroke="{S}" stroke-width="2.6" stroke-linecap="round" d="M48 26v16M42.5 31.5h11"/>
<path stroke="{S}" stroke-width="2" stroke-linecap="round" d="M44 74h8"/>
""")

A["praying-hands"] = ("Praying hands", "gold", """
<path fill="{M}" d="M48 16c-4 0-6 3-7 8l-3 20c-3 2-6 6-6 11l1 7c1 4 4 6 7 8l2 4h6z"/>
<path fill="{M}" opacity=".8" d="M48 16c4 0 6 3 7 8l3 20c3 2 6 6 6 11l-1 7c-1 4-4 6-7 8l-2 4h-6z"/>
<path fill="none" stroke="{S}" stroke-width="1.4" stroke-linecap="round" d="M48 17v57M44.5 22v20M51.5 22v20M38.5 46c3 1 6 4 7 8M57.5 46c-3 1-6 4-7 8"/>
<rect x="38" y="74" width="20" height="7" rx="2" fill="{S}"/>
<g stroke="{S}" stroke-width="1.8" stroke-linecap="round" opacity=".85"><path d="M30 30l-5-4M28 41h-6M66 30l5-4M68 41h6"/></g>
""")

A["sunrise"] = ("Sunrise", "navy", """
<g stroke="{M}" stroke-width="2.2" stroke-linecap="round">""" + "".join(
    '<path d="M{:.1f} {:.1f}L{:.1f} {:.1f}"/>'.format(48 + 18 * __import__("math").cos(a), 58 - 18 * __import__("math").sin(a), 48 + 27 * __import__("math").cos(a), 58 - 27 * __import__("math").sin(a))
    for a in [i * 3.14159 / 8 for i in range(1, 8)]) + """</g>
<path fill="{M}" d="M34 58a14 14 0 0 1 28 0z"/>
<path fill="{S}" d="M14 66c10-6 20-8 34-6s24 2 34-2v22H14z" opacity=".95"/>
<path fill="{F}" d="M14 72c12-4 24-4 36-2s22 1 32-2v14H14z"/>
<path stroke="{M}" stroke-width="2" stroke-linecap="round" d="M66 50v12M62 54h8"/>
""")

ORDER = ["dove", "lamb", "lion", "fish", "cross", "crown-of-thorns", "olive-branch", "ark", "burning-bush", "scroll", "lamp", "shepherds-staff",
         "wheat", "grapevine", "star", "anchor", "tablets", "harp", "loaves-and-fish", "mustard-tree", "empty-tomb", "alpha-omega", "praying-hands", "sunrise"]


def svg(key):
    name, pal, body = A[key]
    c = PAL[pal]
    b = body
    for k, v in c.items(): b = b.replace("{" + k + "}", v)
    lines = [l.strip() for l in b.strip().splitlines() if l.strip()]
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="' + name + '">'
            '<rect width="96" height="96" fill="' + c["B"] + '"/><circle cx="48" cy="48" r="40" fill="' + c["F"] + '"/>'
            '<circle cx="48" cy="48" r="44.5" fill="none" stroke="' + c["M"] + '" stroke-opacity=".28" stroke-width="1.2"/>'
            + "".join(lines) + "</svg>\n")


if __name__ == "__main__":
    assert set(ORDER) == set(A) and len(ORDER) == 24
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".svg") and f[:-4] not in A: os.remove(os.path.join(OUT, f))
    tot = 0
    for k in ORDER:
        s = svg(k); tot += len(s)
        open(os.path.join(OUT, k + ".svg"), "w").write(s)
    print(json.dumps([[k, A[k][0], A[k][1]] for k in ORDER]))
    print("wrote", len(ORDER), "files,", tot, "bytes")
