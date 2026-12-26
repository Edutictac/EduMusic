import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ROOT, read, runScript } from './load.mjs';

const LANGS = ['es', 'val', 'en'];
const files = readdirSync(path.join(ROOT, 'js/i18n')).map((name) => `js/i18n/${name}`);

function bundlesOf(file) {
  const bundles = [];
  runScript(file, { i18n: { registerBundle: (name, payload) => bundles.push({ name, payload }) } });
  return bundles;
}

const placeholders = (text) => (String(text).match(/\{\w+\}/g) || []).sort().join(' ');

for (const file of files) {
  test(`${file}: mismas claves y parámetros en los tres idiomas`, () => {
    const bundles = bundlesOf(file);
    assert.ok(bundles.length, 'no registra ningún bundle');
    for (const { payload } of bundles) {
      const keys = new Set(LANGS.flatMap((lang) => Object.keys(payload[lang] || {})));
      for (const key of keys) {
        const texts = LANGS.map((lang) => payload[lang]?.[key]);
        texts.forEach((text, i) => assert.equal(typeof text, 'string', `falta ${key} en ${LANGS[i]}`));
        assert.equal(new Set(texts.map(placeholders)).size, 1, `parámetros distintos en ${key}`);
      }
    }
  });
}

test('cada página carga las traducciones que usa', () => {
  const app = read('js/app.js');
  const missing = [];
  for (const name of readdirSync(path.join(ROOT, 'html')).filter((f) => f.endsWith('.html'))) {
    const html = read(`html/${name}`);
    const known = new Set([...app.matchAll(/'([\w.]+)':/g)].map((m) => m[1]));
    for (const [, file] of html.matchAll(/src="\.\.\/(js\/i18n\/[\w-]+\.js)/g)) {
      for (const { payload } of bundlesOf(file)) Object.keys(payload.val).forEach((key) => known.add(key));
    }
    const used = [...html.matchAll(/data-(?:i18n|heading-key)="([^"]+)"/g)].map((m) => m[1]);
    if (html.includes('score-service.js')) used.push('game.save.button', 'game.rank.empty');
    if (html.includes('game-over-overlay.js')) used.push('game.over.title');
    used.filter((key) => !known.has(key)).forEach((key) => missing.push(`${name}: ${key}`));
  }
  assert.deepEqual(missing, []);
});
