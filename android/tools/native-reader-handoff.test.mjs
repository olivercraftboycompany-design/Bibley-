import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const asset = new URL('../app/src/main/assets/native-reader-position.js', import.meta.url);
const key = 'bible_last_pos_v1';
const saved = {bookIdx: 1, chapter: 7, version: 'kjv', verse: 9, t: 20, futureField: 'keep'};
const stale = {bookIdx: 0, chapter: 2, version: 'web', t: 30};

function device() {
  class Storage {
    data = new Map();
    setItem(k, v) { this.data.set(k, String(v)); }
    getItem(k) { return this.data.get(k) ?? null; }
    removeItem(k) { this.data.delete(k); }
  }
  const localStorage = new Storage();
  localStorage.setItem(key, JSON.stringify(saved));
  const timers = [];
  const select = {value: stale.version};
  const document = {getElementById: () => select};
  let nativeOwns = true, chapterLoaded = true;
  const window = {
    localStorage,
    BibleyNativeShell: {ownsReadingPosition: () => nativeOwns},
    BibleyCore: {
      BOOKS: [['Genesis', 'Genesis', 50], ['Exodus', 'Exodus', 40]],
      VERSIONS: [['web'], ['kjv']], panes: {a: {...stale}},
      goTo(b, c) {
        const a = this.panes.a;
        a.bookIdx = b; a.chapter = c;
        chapterLoaded = false;
        localStorage.setItem(key, JSON.stringify({bookIdx: b, chapter: c, version: a.version, t: 40}));
      },
      paneVerses() { return chapterLoaded ? [{verse: 1}] : null; },
    },
  };
  if (existsSync(asset)) runInNewContext(readFileSync(asset, 'utf8'), {window, document, Storage, localStorage, setTimeout: f => timers.push(f)});
  return {localStorage, window, timers, select, setNative: v => {nativeOwns = v;}, load: () => {chapterLoaded = true;}};
}

test('hidden reader position writes cannot replace the native exact place', () => {
  const d = device();
  d.localStorage.setItem(key, JSON.stringify(stale));
  assert.deepEqual(JSON.parse(d.localStorage.getItem(key)), saved);
  d.window.__bibleyNativeWriting = 1;
  d.localStorage.setItem(key, JSON.stringify({...saved, verse: 15}));
  assert.equal(JSON.parse(d.localStorage.getItem(key)).verse, 15);
  d.window.__bibleyNativeWriting = 0;
  d.setNative(false);
  d.localStorage.setItem(key, JSON.stringify(stale));
  assert.deepEqual(JSON.parse(d.localStorage.getItem(key)), stale);
});

test('fallback More actions see the native chapter, not the hidden page chapter', () => {
  const d = device();
  d.window.BibleyNativeReader?.prepare(JSON.stringify(saved));
  assert.equal(d.window.BibleyCore.panes.a.chapter, 7);
  assert.equal(d.window.BibleyCore.panes.a.version, 'kjv');
  assert.equal(d.select.value, 'kjv');
  assert.deepEqual(JSON.parse(d.localStorage.getItem(key)), saved);
  let printed = null;
  d.window.BibleyNativeReader.afterChapterReady(() => { printed = d.window.BibleyCore.panes.a.chapter; });
  assert.equal(printed, null);
  d.load(); d.timers.shift()();
  assert.equal(printed, 7);
});

test('a delayed chapter action does not run against a new target', () => {
  const d = device();
  if (!d.window.BibleyNativeReader) return;
  d.window.BibleyNativeReader.prepare(JSON.stringify(saved));
  let acted = false;
  d.window.BibleyNativeReader.afterChapterReady(() => { acted = true; });
  d.window.BibleyCore.goTo(0, 1);
  d.load(); d.timers.shift()();
  assert.equal(acted, false);
});
