import { test, expect } from './helpers.mjs';

const read = (page, fn) => page.evaluate(`(${fn})(window.eduMarioGame.scene.scenes[0])`);

// Deja caer al personaje sobre la tecla objetivo: la colisión la resuelve el juego.
async function hitTarget(page) {
  const before = await read(page, (s) => s.score);
  await read(page, (s) => {
    const key = s.keys.getChildren().find((k) => k.getData('noteIndex') === s.targetIndex);
    s.invincibleUntil = Infinity;
    s.player.body.reset(key.x, key.y - 60);
  });
  await expect.poll(() => read(page, (s) => s.score), { intervals: [50] }).toBeGreaterThan(before);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/minijocs/EduMario/index.html');
  await page.waitForFunction(() => window.eduMarioGame?.scene.scenes[0]?.missionText?.active);
});

test('EduMario: escuchar, misión, nota nueva, guardar y reiniciar', async ({ page, api }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
  expect(await read(page, (s) => s.missionText.text)).toBe('Missió: encerta Sol (0/3)');

  // Quedarse de pie sobre la tecla acertada no es un nuevo intento.
  await hitTarget(page);
  await page.waitForTimeout(800);
  expect(await read(page, (s) => [s.attempts, s.comboStreak])).toEqual([0, 1]);

  await page.keyboard.press('e');
  expect(await read(page, (s) => s.nextListenAt > s.time.now)).toBe(true);

  while (await read(page, (s) => s.score) < 10) await hitTarget(page);
  const banners = await read(page, (s) => s.children.list.map((o) => o.text).filter(Boolean));
  expect(banners).toContain('Nova nota: La!');
  expect(await read(page, (s) => s.notes[s.targetIndex])).toBe('La');

  await read(page, (s) => s.triggerGameOver());
  await page.keyboard.type('ana');
  await page.keyboard.press('Enter');
  await expect.poll(() => api.posts.length).toBe(1);
  expect(api.posts[0]).toMatchObject({ game_id: 'edumario', name: 'ANA' });

  await page.keyboard.press('Space');
  await expect.poll(() => read(page, (s) => s.isGameOver)).toBe(false);
  expect(await read(page, (s) => s.missionText.text)).toBe('Missió: encerta Sol (0/3)');
  expect(await read(page, (s) => s.hintArrow.active)).toBe(true);
  expect(errors).toEqual([]);
});

test('EduMario: cambiar el tamaño de la ventana no añade elementos', async ({ page }) => {
  const count = await read(page, (s) => s.children.list.length);
  await page.setViewportSize({ width: 800, height: 500 });
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(200);
  expect(await read(page, (s) => s.children.list.length)).toBe(count);
});
