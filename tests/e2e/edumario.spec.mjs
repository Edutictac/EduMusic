import { test, expect } from './helpers.mjs';

const read = (page, fn) => page.evaluate(`(${fn})(window.eduMarioGame.scene.scenes[0])`);

// Para el reloj del juego y lo avanza a mano y sin dibujar, para no depender de la velocidad de la máquina.
const stopClock = (page) => read(page, (s) => {
  let time = s.game.loop.time;
  s.game.loop.sleep();
  window.advance = (ms) => { time += ms; s.game.scene.update(time, ms); };
});
const resumeClock = (page) => read(page, (s) => s.game.loop.wake());
const advance = (page, ...frames) => page.evaluate((list) => list.forEach((ms) => window.advance(ms)), frames);
const FPS_60 = 1000 / 60;

// Deja caer al personaje sobre la tecla objetivo: la colisión la resuelve el juego.
async function hitTarget(page) {
  const points = await read(page, (s) => {
    const before = s.score;
    const key = s.keys.getChildren().find((k) => k.getData('noteIndex') === s.targetIndex);
    s.invincibleUntil = Infinity;
    s.player.body.reset(key.x, key.y - 60);
    for (let i = 0; i < 120 && s.score === before; i += 1) window.advance(1000 / 60);
    return s.score - before;
  });
  expect(points).toBeGreaterThan(0);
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

  await stopClock(page);
  await hitTarget(page);
  await page.keyboard.press('e');
  await advance(page, FPS_60);
  expect(await read(page, (s) => s.nextListenAt > s.time.now)).toBe(true);

  while (await read(page, (s) => s.score) < 10) await hitTarget(page);
  const banners = await read(page, (s) => s.children.list.map((o) => o.text).filter(Boolean));
  expect(banners).toContain('Nova nota: La!');
  expect(await read(page, (s) => s.notes[s.targetIndex])).toBe('La');

  await resumeClock(page);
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

for (const [name, frame, pause] of [
  ['a 60 fps', FPS_60, FPS_60],
  ['con una pausa de 200 ms', FPS_60, 200],
  ['a 6 fps', 1000 / 6, 1000 / 6],
]) {
  test(`EduMario: quedarse de pie en la tecla acertada no es otro intento, ${name}`, async ({ page }) => {
    await stopClock(page);
    await hitTarget(page);
    const second = Array(Math.round(1000 / frame)).fill(frame);
    await advance(page, ...second, pause, ...second);
    expect(await read(page, (s) => [s.attempts, s.comboStreak])).toEqual([0, 1]);

    // Saltar y volver a caer en la misma tecla sí lo es.
    await read(page, (s) => { s.touchJump = true; });
    await advance(page, FPS_60);
    await read(page, (s) => { s.touchJump = false; });
    await advance(page, ...Array(60).fill(FPS_60));
    expect(await read(page, (s) => [s.attempts, s.comboStreak])).toEqual([1, 0]);
  });
}

test('EduMario: cambiar el tamaño de la ventana no añade elementos', async ({ page }) => {
  const count = await read(page, (s) => s.children.list.length);
  await page.setViewportSize({ width: 800, height: 500 });
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(200);
  expect(await read(page, (s) => s.children.list.length)).toBe(count);
});
