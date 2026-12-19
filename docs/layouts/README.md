# Bibley layout studies

Serve the repository (`python3 -m http.server 8080`), then open
`http://localhost:8080/docs/layouts/preview.html`.

These are interactive, opt-in CSS studies over the real reader, rather than
replacement app screens. The production entry point never loads the studies.

- **Library:** sage book navigation and a cream reading card on desktop;
  edge-to-edge reading on mobile.
- **Focus:** a centered, narrower page with warm paper colors and more breathing
  room; the desktop book rail starts hidden (Books restores navigation).
- **Night:** a compact desktop book rail, flat reading surface and muted green
  palette for evening reading.

The preview toolbar is outside the app. Previews use existing app preferences
and onboarding. Screenshot captures dismiss onboarding and use the bundled KJV.
No Scripture, app copy, data, or reader functionality is changed by the studies.

## Layout fix

The chapter heading previously squeezed edition metadata into a narrow column
next to Listen and Bookmark at phone widths. Allowing the heading to wrap moves
the actions below the title when space is tight and protects long book names.
The bundled stylesheet is rebuilt from `bibley-desktop-layout.css`.

## Evidence and verification

`evidence/` contains before/after production reader screenshots (375×812 and
1280×800) and six layout study PNGs (375×880 and 1280×860 including the preview
toolbar). These are browser captures of the app, not generated mockups.

Manually exercised in Chromium:

- Reader and book/chapter selection, including Song of Songs 1.
- Heading actions do not overlap at widths 360, 375, 430, 768, and 1280.
- Document scroll width equals viewport width at each of those widths.
- Mobile translation picker opens, fits within the viewport, and closes with Escape.
- Mobile search opens without horizontal document overflow.
- All three studies have no horizontal document overflow at 375 and 1280.
- `node tools/build.mjs --check` passes.

No deployment or change to the default branch is included.

## Publish an interactive demo

`python3 tools/export-layout-preview.py --ref 1db9f08 --output /tmp/bibley-interactive.html`
exports one HTML page for `preview.publish_html`. The export embeds the real app
in a same-origin `srcdoc` frame and resolves its assets from that pinned Task
commit on jsDelivr. It skips first-run tours only on the preview origin, so a
phone visitor can immediately explore the reader and the three layout tabs.
It needs internet access for reader assets and Bible downloads. The normal app
entry point and default branch are not modified by publication.

Published demo: https://bibley-layout-studies-3pfecvg9008007cywsq0jg0g000000000000008.salix-sites.comma.surf/

Tap Library, Focus, or Night at the top to switch layouts. Browser verification
of the hosted page covered switching all three layouts at 375px and selecting
Exodus 2 through Books. Focus uses the reader's actual sidebar toggle so book
navigation remains available on desktop.
