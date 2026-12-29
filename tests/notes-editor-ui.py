"""2026-12-25 notes editor batch, headless, on a disposable local copy (run notebook-ui.py's server: python3 -m http.server 8765).
Covers: highlighter colours, every Format tool (underline, strike, H3, text colour, size, indent/outdent, link + javascript: refused,
date/time, symbols incl. Greek and Hebrew, insert table + add/remove row and column, clear formatting), [[note links]] (autocomplete,
chip opens the note, create from [[...]], links by id survive a rename, Linked from with snippet, unlinked mention + one-tap link,
trashed target dimmed + restore, locked notes listed by title only), passcode lock encrypted on the device (no words in storage,
AES-GCM ciphertext, edits re-encrypted, wrong passcode refused, no live sharing), Trash (30-day purge, days left, delete forever,
empty Trash, tombstones win a sync merge), select many (move, trash), import .md, verse card through the Web Share API,
and no horizontal overflow at 390x844. notebook-tools-ui.py covers find/replace, duplicate, archive, read aloud, TOC, labels,
reorder (mouse + keyboard) and Word export. Run at 1440x900 and 390x844."""
import runpy, os, re, json, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
base = runpy.run_path(str(Path(__file__).with_name('notebook-ui.py')))
ctx_fn, open_nb, button, library, data = (base[k] for k in ('create_context', 'open_nb', 'button', 'library', 'data'))
DAY = 86400000
NOW = int(time.time() * 1000)
EXTRA = [
    dict(id="sn_oldtrash", nb="nb_main", title="Old trash", body="gone soon", tags=[], tpl="blank", created=NOW - 40 * DAY, updated=NOW - 31 * DAY, trash=True, trashedAt=NOW - 31 * DAY),
    dict(id="sn_recenttrash", nb="nb_main", title="Recent trash", body="still here", tags=[], tpl="blank", created=NOW - 3 * DAY, updated=NOW - 2 * DAY, trash=True, trashedAt=NOW - 2 * DAY),
    dict(id="sn_mention", nb="nb_main", title="Mention note", body="We studied Grace in Romans last week with the group.", tags=[], tpl="blank", created=NOW - DAY, updated=NOW - DAY),
]


def notes(page): return page.evaluate('JSON.parse(localStorage.getItem("bibley_nb_v1_notes"))')
def note(page, nid): return next((n for n in notes(page) if n['id'] == nid), None)
def by_title(page, t): return next((n for n in notes(page) if n.get('title') == t and not n.get('purged')), None)


def check(browser, width, height):
    ctx = ctx_fn(browser, width, height)
    ctx.add_init_script('''(() => { if (sessionStorage.nbExtra) return; sessionStorage.nbExtra = "1";
      const k = "bibley_nb_v1_notes", a = JSON.parse(localStorage.getItem(k) || "[]"); localStorage.setItem(k, JSON.stringify(a.concat(EXTRA))); })()'''.replace('EXTRA', json.dumps(EXTRA)))
    ctx.add_init_script('''(() => { window.sharedFiles = []; navigator.canShare = o => !!(o && o.files && o.files.length);
      navigator.share = async o => { window.sharedFiles = (o.files || []).map(f => ({ name: f.name, type: f.type, size: f.size })); };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [], cancel() {}, speak(u) { setTimeout(() => u.onend && u.onend(), 1); } } });
      window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } }; })()''')
    page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(5000)
    phone = width < 840
    open_nb(page)
    body, md = page.locator('.snb-wys'), page.locator('.snb-ta')

    def back():
        if phone and page.locator('.snbx-editor-back:visible, [aria-label="Back to notes"]:visible').count():
            button(page, 'Back to notes').click()
    def open_title(t):
        back()
        if not page.locator('.snb-card', has_text=t).count():
            library(page); page.locator('[data-nb=all]').click()
        page.locator('.snb-card').filter(has=page.get_by_role('button', name=t, exact=True)).locator('.snbx-card-open').click()
        expect(page.locator('.snb-tin')).to_have_value(t)
        if page.locator('[data-mode=write]').count() and page.locator('.snbx-work').get_attribute('data-mode') == 'preview':
            page.locator('[data-mode=write]').click()
    def set_md(t):
        page.evaluate('t=>{const el=document.querySelector(".snb-ta");el.value=t;el.dispatchEvent(new InputEvent("input",{bubbles:true}));}', t)
    def fmt(name):
        # 2026-12-28 every tool is in the toolbar row; highlight comes from the selection bar
        if name == 'Highlight text': page.wait_for_timeout(300); return
        page.locator(f'.snbx-tools button[aria-label^="{name}"]').first.click()
    def tool(key):
        button(page, 'More actions').click(); page.locator(f'.snbx-modal [data-m={key}]').click()
    def end():
        body.focus(); page.keyboard.press('Control+End')
    def select_first_line():
        body.evaluate('(e)=>{const r=document.createRange();r.selectNodeContents(e.querySelector("p")||e.firstChild);const s=getSelection();s.removeAllRanges();s.addRange(r)}')
    def saved():
        page.wait_for_timeout(800)

    # --- Trash: notes older than 30 days are purged on open and leave a tombstone
    assert note(page, 'sn_oldtrash') == {'id': 'sn_oldtrash', 'purged': True, 'updated': note(page, 'sn_oldtrash')['updated']}, note(page, 'sn_oldtrash')
    # a tombstone wins a sync merge against the older cloud copy, so the note never comes back
    merged = page.evaluate('''() => { const t = window.BibleySync && BibleySync._test; if (!t) return null;
      const local = localStorage.getItem("bibley_nb_v1_notes"), cloud = JSON.stringify([{ id: "sn_oldtrash", title: "Old trash", body: "gone soon", trash: true, updated: Date.now() - 31 * 864e5 }]);
      return JSON.parse(t.mergeRaw("bibley_nb_v1_notes", local, cloud, Date.now(), Date.now() - 1000)); }''')
    if merged is not None:
        assert next(n for n in merged if n['id'] == 'sn_oldtrash').get('purged'), 'tombstone lost in merge'

    # --- [[note links]]: autocomplete, chip, create
    open_title('Sunday study')
    end(); page.keyboard.type(' see [[Gra')
    expect(page.locator('.snbx-nlac')).to_be_visible()
    expect(page.locator('.snbx-nlac-o').first).to_contain_text('Grace in Romans')
    page.keyboard.press('Enter')
    expect(page.locator('.snbx-nlac')).to_have_count(0)
    expect(md).to_have_value(re.compile(r'\[\[sn_seed1\|Grace in Romans\]\]'))
    expect(body.locator('[data-nlink=sn_seed1]')).to_have_text('Grace in Romans')
    page.keyboard.type('and [[Brand new topic')
    page.locator('.snbx-nlac-o', has_text='Create note').click()
    expect(md).to_have_value(re.compile(r'\[\[sn_\w+\|Brand new topic\]\]'))
    brand = by_title(page, 'Brand new topic'); assert brand and brand['body'] == ''
    saved()
    # tap the chip: opens the linked note
    body.locator('[data-nlink=sn_seed1]').click()
    expect(page.locator('.snb-tin')).to_have_value('Grace in Romans')
    bl = page.locator('.snbx-backlinks')
    expect(bl.locator('.snbx-bl', has_text='Sunday study')).to_contain_text('see')
    # unlinked mention with a one-tap link
    expect(bl.locator('.snbx-mention', has_text='Mention note')).to_be_visible()
    bl.get_by_role('button', name='Link the mention in Mention note').click()
    assert '[[sn_seed1|Grace in Romans]]' in note(page, 'sn_mention')['body']
    expect(bl.locator('.snbx-bl-list').first.locator('.snbx-bl', has_text='Mention note')).to_contain_text('studied')
    # rename: links are by id, chips show the current title
    page.locator('.snb-tin').fill('Grace in Romans 5'); saved()
    open_title('Sunday study')
    expect(body.locator('[data-nlink=sn_seed1]')).to_have_text('Grace in Romans 5')
    assert '[[sn_seed1|Grace in Romans]]' in md.input_value()
    page.locator('[data-mode=preview]').click()
    expect(page.locator('.snbx-pv [data-nlink=sn_seed1]')).to_have_text('Grace in Romans 5')
    page.locator('[data-mode=write]').click()
    # [[Title that doesn't exist]] typed by hand offers to create the note
    set_md(md.input_value() + '\n\nAlso [[Totally new]] here.'); saved()
    chip = body.locator('.mde-nlink.is-unresolved', has_text='Totally new'); expect(chip).to_be_visible()
    chip.click(); page.locator('.bdlg-ok').click()
    expect(page.locator('.snb-tin')).to_have_value('Totally new')
    tn = by_title(page, 'Totally new'); assert tn
    assert f"[[{tn['id']}|Totally new]]" in note(page, 'sn_seed2')['body'], note(page, 'sn_seed2')['body']
    # link to a trashed note: dimmed, restore from the chip
    open_title('Brand new topic'); tool('del'); page.locator('.bdlg-ok').click()
    open_title('Sunday study')
    tchip = body.locator(f"[data-nlink={brand['id']}]"); expect(tchip).to_have_class(re.compile('is-trash'))
    tchip.click(); expect(page.get_by_role('dialog', name='Note in Trash')).to_be_visible(); button(page, 'Restore').click()
    expect(body.locator(f"[data-nlink={brand['id']}]")).not_to_have_class(re.compile('is-trash'))
    assert not note(page, brand['id']).get('trash')

    # --- passcode lock: encrypted on the device
    open_title('Mention note')
    expect(page.locator('[data-a=share-live]')).to_have_count(1)
    tool('lock')
    expect(page.locator('.snbx-modal')).to_contain_text("can't be recovered")
    page.locator('[name=pin]').fill('river-1234'); page.locator('[name=again]').fill('river-1234'); button(page, 'Lock note').click()
    page.wait_for_function('JSON.parse(localStorage.getItem("bibley_nb_v1_notes")).find(n=>n.id==="sn_mention")?.lock?.v===2')
    m = note(page, 'sn_mention'); raw = page.evaluate('localStorage.getItem("bibley_nb_v1_notes")')
    assert m['body'] == '' and len(m['lock']['ct']) > 40 and m['lock']['iv'] and m['lock']['salt'] and 'hash' not in m['lock'], m
    assert 'studied' not in raw and 'last week' not in raw, 'plaintext of a locked note in storage'
    assert m['lock']['links'] == ['sn_seed1'], m['lock']
    # a locked note shows in Linked from by title only
    open_title('Grace in Romans 5')
    lk = bl.locator('.snbx-bl', has_text='Mention note'); expect(lk).to_contain_text('Locked note'); expect(lk).not_to_contain_text('studied')
    # wrong passcode refused, right one decrypts; edits are re-encrypted
    back(); library(page); page.locator('[data-nb=all]').click()
    page.locator('.snb-card').filter(has=page.get_by_role('button', name='Mention note', exact=True)).locator('.snbx-card-open').click()
    page.locator('[name=pin]').fill('wrong-0000'); button(page, 'Continue').click(); expect(page.get_by_text('Incorrect passcode.')).to_be_visible()
    page.locator('[name=pin]').fill('river-1234'); button(page, 'Continue').click()
    expect(page.locator('.snb-tin')).to_have_value('Mention note'); expect(md).to_have_value(re.compile('studied'))
    expect(page.locator('[data-a=share-live]')).to_have_count(0)
    ct0 = note(page, 'sn_mention')['lock']['ct']
    end(); page.keyboard.type(' Psalm notes added.'); saved()
    page.wait_for_function(f'(()=>{{const n=JSON.parse(localStorage.getItem("bibley_nb_v1_notes")).find(n=>n.id==="sn_mention");return n.lock.ct!=={json.dumps(ct0)};}})()')
    raw = page.evaluate('localStorage.getItem("bibley_nb_v1_notes")'); assert 'Psalm notes added' not in raw and note(page, 'sn_mention')['body'] == ''
    ok = page.evaluate('''async () => { const n = JSON.parse(localStorage.getItem("bibley_nb_v1_notes")).find(n => n.id === "sn_mention"), L = n.lock;
      const u = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)), e = new TextEncoder();
      const base = await crypto.subtle.importKey("raw", e.encode("river-1234"), "PBKDF2", false, ["deriveKey"]);
      const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: u(L.salt), iterations: L.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u(L.iv), additionalData: e.encode(n.id) }, key, u(L.ct));
      return JSON.parse(new TextDecoder().decode(pt)).body; }''')
    assert 'Psalm notes added' in ok and 'studied' in ok, ok

    # --- highlighter colours, every Format tool, sanitised links
    open_title('Totally new')
    def seed(t): set_md(t); end()
    for colour, want in [('green', '<hl:green>Mercy</hl>'), ('pink', '<hl:pink>Mercy</hl>'), ('gold', '<hl:gold>Mercy</hl>')]:
        seed('Mercy'); select_first_line(); fmt('Highlight text'); page.locator(f'.snbx-hlpop [data-hl={colour}]').click(); expect(md).to_have_value(want)
    expect(body.locator('mark')).to_have_count(1)
    seed('Mercy'); select_first_line(); fmt('Highlight text'); page.locator('.snbx-hlpop [data-hl=blue]').click(); expect(body.locator('mark[data-md-hl=blue]')).to_have_text('Mercy')
    select_first_line(); fmt('Clear formatting'); expect(md).to_have_value('Mercy')
    for label, want in [('Underline', '<u>Mercy</u>'), ('Strikethrough', '~~Mercy~~')]:
        seed('Mercy'); select_first_line(); fmt(label); expect(md).to_have_value(want)
    seed('Mercy'); select_first_line(); fmt('Text color'); button(page, 'Blue').click(); expect(md).to_have_value('<color:blue>Mercy</color>')
    seed('Mercy'); select_first_line(); fmt('Text size'); button(page, 'Large').click(); expect(md).to_have_value('<size:large>Mercy</size>')
    seed('Point'); fmt('Heading 3'); expect(body.locator('h4')).to_have_text('Point')
    seed('- Task'); end(); fmt('Indent list item'); expect(md).to_have_value('  - Task'); fmt('Outdent list item'); expect(md).to_have_value('- Task')
    seed('Mercy'); select_first_line(); fmt('Insert link'); page.locator('.snbx-modal [name=url]').fill('javascript:alert(1)'); page.locator('.snbx-modal').get_by_role('button', name='Insert link', exact=True).click()
    expect(page.locator('.snbx-modal [name=url]')).to_be_visible(); assert 'javascript' not in md.input_value()
    page.locator('.snbx-modal [name=url]').fill('https://example.org/x'); page.locator('.snbx-modal').get_by_role('button', name='Insert link', exact=True).click(); expect(body.locator('a')).to_have_attribute('href', 'https://example.org/x')
    set_md('[bad](javascript:alert(1)) <script>alert(1)</script> <img src=x onerror=alert(1)>'); page.locator('[data-mode=preview]').click()
    expect(page.locator('.snbx-pv a[href^="javascript"]')).to_have_count(0); expect(page.locator('.snbx-pv script, .snbx-pv img')).to_have_count(0)
    page.locator('[data-mode=write]').click()
    seed(''); fmt('Insert date and time'); assert re.search(r'\d', md.input_value())
    seed(''); fmt('Insert symbol'); button(page, 'α').click(); fmt('Insert symbol'); button(page, 'א').click(); fmt('Insert symbol'); button(page, '✝').click(); fmt('Insert symbol'); button(page, '→').click()
    expect(md).to_have_value('αא✝→')
    # table + add/remove row and column; a link inside a cell survives
    seed(''); fmt('Insert table'); page.locator('.snbx-modal').get_by_role('button', name='Insert table', exact=True).click()
    expect(body.locator('table tr')).to_have_count(3); expect(body.locator('table th')).to_have_count(3)
    body.locator('td').first.click(); fmt('Add table row'); expect(body.locator('table tr')).to_have_count(4)
    body.locator('td').first.click(); fmt('Add table column'); expect(body.locator('table th')).to_have_count(4)
    body.locator('td').first.click(); fmt('Remove table column'); expect(body.locator('table th')).to_have_count(3)
    body.locator('td').first.click(); fmt('Remove table row'); expect(body.locator('table tr')).to_have_count(3)
    set_md('| Note | Ref |\n| --- | --- |\n| [[sn_seed1|Grace]] | Rom 5 |'); saved()
    expect(body.locator('td [data-nlink=sn_seed1]')).to_have_text('Grace in Romans 5')
    body.locator('td').nth(1).click(); page.keyboard.press('End'); page.keyboard.type(':8')
    expect(md).to_have_value(re.compile(r'\| \[\[sn_seed1\|Grace\]\] \| Rom 5 ?:8 \|'))

    # --- verse card through the Web Share API
    set_md('## Grace\n\nRomans 5:8 shows love.'); saved(); tool('card')
    page.wait_for_function('window.sharedFiles.length === 1')
    f = page.evaluate('window.sharedFiles[0]'); assert f['type'] == 'image/png' and f['size'] > 10000, f

    # --- Trash: days left, delete forever, empty Trash
    back(); library(page); page.locator('[data-nb=trash]').click()
    rc = page.locator('.snb-card', has_text='Recent trash'); expect(rc).to_contain_text('28 days left')
    expect(page.locator('.snb-card', has_text='Old trash')).to_have_count(0)
    rc.locator('.snbx-card-open').click(); button(page, 'Delete forever').click(); page.locator('.bdlg-ok').click()
    assert note(page, 'sn_recenttrash').get('purged') and 'body' not in note(page, 'sn_recenttrash')
    library(page); page.locator('[data-nb=all]').click()
    # select many: move, then trash
    if page.get_by_role('button', name='Select notes').count() == 0: back()
    button(page, 'Select notes').click()
    page.get_by_role('checkbox', name='Select Totally new', exact=True).check(); page.get_by_role('checkbox', name='Select Brand new topic', exact=True).check()
    page.locator('[data-bulk=move]').click(); page.locator('.snbx-modal [name=val]').select_option('nb_romans'); button(page, 'Move notes').click()
    assert by_title(page, 'Totally new')['nb'] == 'nb_romans' and by_title(page, 'Brand new topic')['nb'] == 'nb_romans'
    button(page, 'Select notes').click()
    page.get_by_role('checkbox', name='Select Totally new', exact=True).check(); page.get_by_role('checkbox', name='Select Brand new topic', exact=True).check()
    page.locator('[data-bulk=trash]').click(); page.locator('.bdlg-ok').click()
    assert by_title(page, 'Totally new')['trash'] and by_title(page, 'Totally new')['trashedAt']
    library(page); page.locator('[data-nb=trash]').click(); button(page, 'Empty Trash').click(); page.locator('.bdlg-ok').click()
    expect(page.locator('.snb-card')).to_have_count(0)
    assert note(page, tn['id']).get('purged') and note(page, brand['id']).get('purged')
    # a link to a note deleted forever shows as deleted
    library(page); page.locator('[data-nb=all]').click(); open_title('Sunday study')
    expect(body.locator(f"[data-nlink={tn['id']}]")).to_have_class(re.compile('is-gone'))
    # import .md: markdown kept as the editor's format, [[Title]] links resolve
    back(); button(page, 'Import file').click()
    page.locator('[name=file]').set_input_files({'name': 'Import me.md', 'mimeType': 'text/markdown', 'buffer': b'## Imported\n\n- **bold** and ==marked==\n- see [[Sunday study]]'})
    button(page, 'Import note').click(); expect(page.locator('.snb-tin')).to_have_value('Import me')
    expect(body.locator('h3')).to_have_text('Imported'); expect(body.locator('b')).to_have_text('bold'); expect(body.locator('[data-nlink]')).to_have_text('Sunday study')

    # --- phone: the toolbar scrolls instead of overflowing, nothing wider than the screen
    ov = page.evaluate('''() => ({ doc: document.documentElement.scrollWidth - innerWidth, nb: (()=>{const e=document.querySelector(".snbx");return e.scrollWidth-e.clientWidth;})(),
       tools: getComputedStyle(document.querySelector(".snbx-tools")).overflowX, toolsRight: document.querySelector(".snbx-tools").getBoundingClientRect().right - innerWidth,
       wide: [...document.querySelectorAll(".snbx *")].filter(e => { const r = e.getBoundingClientRect(); return r.width && e.offsetParent && r.right > innerWidth + 1 && !e.closest(".snbx-tools"); }).map(e => e.className).slice(0, 5) })''')
    assert ov['doc'] <= 0 and ov['nb'] <= 0, ov
    if phone: assert not ov['wide'] and ov['tools'] in ('auto', 'scroll') and ov['toolsRight'] <= 0, ov
    expect(page.locator('.snbx-tools [data-f=size]')).to_have_count(1); assert page.locator('.snbx-tools [data-a=format]').count() == 0
    shots = os.environ.get('SHOTS')
    if shots:
        Path(shots).mkdir(parents=True, exist_ok=True); page.screenshot(path=f'{shots}/notes-editor-{width}.png')
    assert not errors, errors
    ctx.close()


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('BIBLEY_BROWSER_PATH'))
    for wh in [(1440, 900), (390, 844)]:
        check(b, *wh)
        print('PASS', wh, flush=True)
    b.close()
