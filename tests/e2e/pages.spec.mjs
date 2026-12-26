import { readdirSync } from 'node:fs';
import { test, expect } from './helpers.mjs';

const pages = [
  'index.html',
  'offline.html',
  ...readdirSync('html').filter((name) => name.endsWith('.html')).map((name) => `html/${name}`),
  ...['EduMario', 'EduFlappyBird', 'EduSnake', 'EduBeatrix', 'EduMelody'].map((name) => `minijocs/${name}/index.html`),
  'minijocs/EduZop/docs/index.html',
];

for (const path of pages) {
  test(`${path} carga sin errores`, async ({ page, baseURL }) => {
    const problems = [];
    page.on('pageerror', (error) => problems.push(`excepción: ${error.message}`));
    page.on('response', (response) => {
      if (response.status() >= 400 && response.url().startsWith(baseURL)) {
        problems.push(`${response.status()} ${response.url()}`);
      }
    });
    await page.goto(`/${path}`);
    await page.waitForLoadState('load');
    await page.waitForTimeout(400);

    // Una clave sin traducir se muestra tal cual en pantalla.
    const untranslated = await page.evaluate(() => {
      if (!window.i18n) return [];
      return [...document.querySelectorAll('[data-i18n]')]
        .map((el) => el.getAttribute('data-i18n'))
        .filter((key) => key && window.i18n.t(key) === key);
    });
    expect([...problems, ...untranslated.map((key) => `sin traducir: ${key}`)]).toEqual([]);
  });
}
