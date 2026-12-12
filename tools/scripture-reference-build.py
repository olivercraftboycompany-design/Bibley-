#!/usr/bin/env python3
"""Build tests/fixtures/scripture-reference.json (vendored, so the test needs no network) from the eBible.org USFM of
each bundled translation, an independent copy of the same editions (https://ebible.org/Scriptures/<id>_usfm.zip).

    python3 tools/scripture-reference-build.py --usfm /tmp/usfm

Stores per translation: chapters per book and verses per chapter (the highest verse number, counting the end of a
range such as "\\v 40-43"), a few sample verses and Psalm titles as eBible prints them, and the verses eBible marks
as present only as a footnote or absent. Samples are kept only where the bundled text has the same words (our copy
was taken 2026-10-16; eBible updates some texts often), and the number left out is recorded.
"""
import argparse, gzip, json, os, re, importlib.util

spec = importlib.util.spec_from_file_location('bib', os.path.join(os.path.dirname(__file__), 'bible-integrity-build.py'))
bib = importlib.util.module_from_spec(spec); spec.loader.exec_module(bib)

SAMPLES = [(0, 1, 1), (0, 2, 16), (18, 23, 1), (18, 51, 1), (21, 1, 4), (22, 53, 5), (39, 17, 20), (42, 3, 16), (44, 8, 28), (65, 22, 21)]
TITLES = [(18, 3), (18, 51), (18, 90)]


def norm(s):
    return re.sub(r'[\s\u00b6]+', '', s)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--usfm', required=True)
    a = ap.parse_args()
    out = {'source': 'eBible.org USFM (ebible.org/Scriptures/<id>_usfm.zip), downloaded 2026-12-12',
           'note': 'Counts and samples are the eBible edition of each bundled translation; see tools/scripture-reference-build.py',
           'translations': {}}
    for v, eid in bib.EBIBLE.items():
        U = bib.parse_usfm(os.path.join(a.usfm, eid))
        b = json.load(gzip.open(os.path.join('bibles', v + '.json.gz')))
        B, X = b['b'], b.get('x', {})
        t = {'ebible': eid, 'chapters': [], 'verses': [], 'samples': {}, 'titles': {}, 'notInMainText': [], 'samplesSkipped': 0}
        for bi, code in enumerate(bib.CODES):
            u = U[code]
            chs = max(c for c, _ in u['verses'])
            t['chapters'].append(chs)
            row = []
            for c in range(1, chs + 1):
                vs = [x for cc, x in u['verses'] if cc == c] + [e for (cc, x), e in u['ranges'].items() if cc == c]
                row.append(max(vs))
            t['verses'].append(row)
            for (cc, vn) in sorted(u['verses']):
                txt = re.sub(r'\s+', ' ', u['text'].get((cc, vn), '')).strip()
                if not txt and not any(cc == c2 and a2 < vn <= e2 for (c2, a2), e2 in u['ranges'].items()):
                    t['notInMainText'].append('%d.%d.%d' % (bi, cc, vn))
        for (bi, c, vn) in SAMPLES:
            u = U[bib.CODES[bi]]
            src = re.sub(r'\s+', ' ', u['text'].get((c, vn), '')).strip()
            if not src or c > len(B[bi]) or vn > len(B[bi][c - 1]):
                continue
            ours = B[bi][c - 1][vn - 1]
            heads = ''.join(h[1] for h in X.get('h', {}).get('%d.%d.%d' % (bi, c, vn), []))
            title = X.get('t', {}).get('%d.%d' % (bi, c), '') if vn == 1 else ''
            if norm(ours + heads) == norm(src) or norm(title + ours + heads) == norm(src) or norm(ours) == norm(src):
                t['samples']['%d.%d.%d' % (bi, c, vn)] = src
            else:
                t['samplesSkipped'] += 1
        for (bi, c) in TITLES:
            d = U[bib.CODES[bi]]['d'].get(c) if 'd' in U[bib.CODES[bi]] else None
            if d:
                d = ' '.join(d)
                if norm(d) == norm(X.get('t', {}).get('%d.%d' % (bi, c), '')):
                    t['titles']['%d.%d' % (bi, c)] = d
                else:
                    t.setdefault('titlesSkipped', []).append(['%d.%d' % (bi, c), d, X.get('t', {}).get('%d.%d' % (bi, c), '')])
        out['translations'][v] = t
    os.makedirs('tests/fixtures', exist_ok=True)
    with open('tests/fixtures/scripture-reference.json', 'w') as f:
        json.dump(out, f, ensure_ascii=True, separators=(',', ':'))
    for v, t in out['translations'].items():
        print(v, len(t['samples']), 'samples', t['samplesSkipped'], 'skipped', len(t['titles']), 'titles', len(t['notInMainText']), 'not in main text')


if __name__ == '__main__':
    main()
