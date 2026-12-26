import assert from 'node:assert/strict';
import test from 'node:test';
import { createStorage, read, runScript } from './load.mjs';

const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

function setup({ rows = [], online = true, storage = createStorage() } = {}) {
  const api = { rows, online, status: 0, posts: [], urls: [] };
  const fetch = async (url, options = {}) => {
    api.urls.push(url);
    if (!api.online) throw new TypeError('Failed to fetch');
    if (options.method === 'POST') {
      if (api.status) return json({}, api.status);
      const body = JSON.parse(options.body);
      api.posts.push(body);
      api.rows.push({ ...body, ts: new Date().toISOString() });
      return json({ ok: true });
    }
    return json(api.rows);
  };
  const { ScoreService } = runScript('js/score-service.js', {
    fetch, localStorage: storage, EDUMUSIC_SCORE_AUTOSCAN: false,
  });
  const boards = ['all-time', 'weekly'].map((period) => {
    const board = { options: { gameId: 'solmi', rankKey: 'solmi', maxEntries: 10, showSaveAt: 1, period } };
    ScoreService.boards.set(board, board);
    return board;
  });
  return { api, ScoreService, storage, allTime: boards[0], weekly: boards[1] };
}

const row = (name, score, ts = new Date().toISOString()) => ({ name, score, ts });
const pairs = (entries) => Array.from(entries, ({ name, score }) => [name, score]);

test('normaliza las iniciales', () => {
  const { ScoreService } = setup();
  assert.equal(ScoreService.normalizeInitials('àñç-99'), 'ANC');
  assert.equal(ScoreService.normalizeInitials(null), '');
});

test('ordena por puntos y deja una entrada por iniciales', async () => {
  const { ScoreService, allTime } = setup({ rows: [row('ANA', 3), row('BEL', 9), row('ANA', 7)] });
  assert.deepEqual(pairs(await ScoreService.loadEntries(allTime, 'all-time')), [['BEL', 9], ['ANA', 7]]);
});

test('el ranking semanal descarta las semanas anteriores', async () => {
  const { ScoreService, weekly } = setup({ rows: [row('OLD', 99, '2020-01-01T00:00:00Z'), row('NEW', 5)] });
  assert.deepEqual(pairs(await ScoreService.loadEntries(weekly, 'weekly')), [['NEW', 5]]);
});

test('envía la puntuación a la API con el formato acordado', async () => {
  const { ScoreService, allTime, api } = setup();
  await ScoreService.addEntry(allTime, 'ana', 12);
  assert.deepEqual(api.posts, [{ game_id: 'solmi', name: 'ANA', score: 12 }]);
});

test('una puntuación buena se puede guardar aunque AAA ya tenga una mejor', async () => {
  const { ScoreService, allTime, weekly } = setup({ rows: [row('AAA', 50)] });
  await ScoreService.loadEntries(allTime, 'all-time');
  await ScoreService.loadEntries(weekly, 'weekly');
  assert.equal(ScoreService.canSaveScore('solmi', 30), true);
  assert.equal(ScoreService.canSaveScore('solmi', 0), false);
});

test('con el ranking lleno solo entra quien supera a la última posición', async () => {
  const rows = Array.from({ length: 10 }, (_, i) => row(`P0${i}`, 100 - i));
  const { ScoreService, allTime, weekly } = setup({ rows });
  await ScoreService.loadEntries(allTime, 'all-time');
  await ScoreService.loadEntries(weekly, 'weekly');
  assert.equal(ScoreService.canSaveScore('solmi', 91), false);
  assert.equal(ScoreService.canSaveScore('solmi', 92), true);
});

test('sin conexión la puntuación queda en local y se envía una sola vez al volver', async () => {
  const { ScoreService, allTime, weekly, api } = setup({ rows: [row('BEL', 9)] });
  api.online = false;
  await ScoreService.addEntry(allTime, 'ANA', 12);
  assert.deepEqual(pairs(await ScoreService.loadEntries(allTime, 'all-time')), [['ANA', 12]]);

  api.online = true;
  const [entries] = await Promise.all([
    ScoreService.loadEntries(allTime, 'all-time'),
    ScoreService.loadEntries(weekly, 'weekly'),
  ]);
  assert.deepEqual(pairs(entries), [['ANA', 12], ['BEL', 9]]);
  await ScoreService.loadEntries(allTime, 'all-time');
  assert.equal(api.posts.length, 1);
});

test('si la API rechaza temporalmente, la puntuación no desaparece de la lista', async () => {
  const { ScoreService, allTime, api } = setup({ rows: [row('BEL', 9)] });
  api.status = 503;
  await ScoreService.addEntry(allTime, 'ANA', 12);
  assert.deepEqual(pairs(await ScoreService.loadEntries(allTime, 'all-time')), [['ANA', 12], ['BEL', 9]]);
});

test('una puntuación que la API no acepta no se reintenta sin fin', async () => {
  const { ScoreService, allTime, api } = setup();
  api.status = 422;
  await ScoreService.addEntry(allTime, 'ANA', 12);
  api.status = 0;
  await ScoreService.loadEntries(allTime, 'all-time');
  assert.equal(api.posts.length, 0);
});

test('EduMario usa la misma copia de score-service', () => {
  assert.equal(read('minijocs/EduMario/score-service.js'), read('js/score-service.js'));
});
