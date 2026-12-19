#!/usr/bin/env python3
"""Export the layout switcher for preview.publish_html, with pinned reader assets."""
import argparse
import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--ref', required=True, help='Published Git commit containing the reader assets')
parser.add_argument('--output', required=True)
args = parser.parse_args()
if not re.fullmatch(r'[0-9a-f]{7,40}', args.ref):
    parser.error('--ref must be a Git commit hash')
base = f'https://cdn.jsdelivr.net/gh/olivercraftboycompany-design/Bibley-@{args.ref}/'
reader = (ROOT / 'index.html').read_text()
version = re.search(r'const APP_VERSION = "([^"]+)"', (ROOT / 'bibley-studio.js').read_text())[1]
# Only the exported demo skips first-run tours. Normal app preferences are untouched.
setup = '''<script>try {
localStorage.setItem('bibley_seen_version', %r);
const now = new Date();
localStorage.setItem('bibley_today_seen_v1', now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0'));
if (!localStorage.getItem('bible_version_a_v1')) localStorage.setItem('bible_version_a_v1','kjv');
localStorage.setItem('bibley_planquiz_v1', JSON.stringify({seen:'2026-01-01',auto:'existing'}));
} catch(e) {}</script>''' % version
reader = reader.replace('<head>', '<head><base href="' + base + '">' + setup, 1)
preview = (ROOT / 'docs/layouts/preview.html').read_text()
preview = preview.replace('src="../../index.html"', 'srcdoc="' + html.escape(reader, quote=True) + '"', 1)
Path(args.output).write_text(preview)
print(args.output)
