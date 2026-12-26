import { test as base, expect } from '@playwright/test';

// API del ranking simulada en memoria. Ninguna prueba sale a la red.
export function createFakeApi(seed = []) {
  const api = { rows: seed.map((row) => ({ ts: new Date().toISOString(), ...row })), posts: [], down: false };
  api.handle = async (route) => {
    const request = route.request();
    if (api.down) return route.fulfill({ status: 503, json: { detail: 'caída simulada' } });
    if (request.method() === 'POST') {
      const body = request.postDataJSON();
      api.posts.push(body);
      api.rows.push({ ...body, ts: new Date().toISOString() });
      return route.fulfill({ status: 201, json: { ok: true } });
    }
    const gameId = new URL(request.url()).searchParams.get('game_id');
    return route.fulfill({ json: api.rows.filter((row) => row.game_id === gameId) });
  };
  return api;
}

export const test = base.extend({
  lang: ['val', { option: true }],
  api: async ({}, use) => use(createFakeApi()),
  page: async ({ page, api, lang, baseURL }, use) => {
    await page.route('**/*', (route) => (
      new URL(route.request().url()).origin === new URL(baseURL).origin ? route.fallback() : route.abort()
    ));
    await page.route('**/api/scores**', api.handle);
    await page.addInitScript((value) => {
      try {
        if (!localStorage.getItem('lang')) localStorage.setItem('lang', value);
      } catch { /* iframe externo bloqueado: no tiene almacenamiento */ }
    }, lang);
    await use(page);
  },
});

export { expect };
