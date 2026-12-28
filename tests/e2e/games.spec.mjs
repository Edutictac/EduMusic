import { test, expect, createFakeApi } from './helpers.mjs';

// Con Math.random fijo a 0 siempre sale la primera nota configurada (MI).
const fixRandom = (page) => page.addInitScript(() => { Math.random = () => 0; });
const overlay = (page) => page.locator('.gameover-overlay');

// Con el reloj de la página parado, deja salir otra nota (una cada 1040 ms como mucho) y toca.
// Así el resultado no depende de la velocidad de la máquina.
const nextNote = (page) => page.clock.runFor(1100);
async function play(page, ...keys) {
  for (const key of keys) {
    await nextNote(page);
    await page.keyboard.press(key);
  }
}

test.describe('Atrapa Notes (Sol i Mi)', () => {
  test.beforeEach(async ({ page }) => {
    await fixRandom(page);
    await page.clock.install();
    await page.goto('/html/solmi.html');
    await page.clock.pauseAt(Date.now() + 60_000);
    await page.locator('#speedSelect').selectOption('fast');
    await page.locator('#startBtn').click();
    await play(page, 'm');
    await expect(page.locator('#score')).toHaveText('Punts: 1');
  });

  test('no cuenta en pausa y se puede volver a jugar', async ({ page }) => {
    await nextNote(page);
    await page.keyboard.press('p');
    await page.keyboard.press('m');
    await page.keyboard.press('s');
    await expect(page.locator('#score')).toHaveText('Punts: 1');
    await expect(page.locator('#lives')).toHaveText('Vides: 3');

    await page.keyboard.press('p');
    await play(page, 's', 's', 's');
    await page.clock.runFor(100); // el aviso de final aparece en el fotograma siguiente
    await overlay(page).locator('[data-action="retry"]').click();
    await expect(page.locator('#score')).toHaveText('Punts: 0');
    await expect(page.locator('#lives')).toHaveText('Vides: 3');
    await play(page, 'm');
    await expect(page.locator('#score')).toHaveText('Punts: 1');
  });

  test('guarda las iniciales en el ranking', async ({ page, api }) => {
    await play(page, 's', 's', 's');
    await page.clock.runFor(100); // el aviso de final aparece en el fotograma siguiente
    await overlay(page).locator('#gameoverName').fill('ana');
    await overlay(page).locator('[data-action="save"]').click();
    await expect(overlay(page)).not.toHaveClass(/is-visible/);
    await expect(page.locator('.scoreboard__list').first()).toContainText('ANA — 1');
    expect(api.posts).toEqual([{ game_id: 'solmi', name: 'ANA', score: 1 }]);
  });
});

test('Ritme: una pulsación de más tras acertar no quita vida', async ({ page }) => {
  await fixRandom(page);
  await page.goto('/html/rhythm.html');
  await page.locator('#startBtn').click();
  await page.locator('#ansTa').dblclick();
  await expect(page.locator('#score')).toHaveText('Punts: 1');
  await expect(page.locator('#lives')).toHaveText('Vides: 3');
});

test('Melodia: el doble clic en Inicia empieza una sola ronda', async ({ page }) => {
  await page.goto('/html/melody.html');
  await page.evaluate(() => {
    const button = document.getElementById('startMelodyBtn');
    button.click();
    button.click();
  });
  await page.waitForTimeout(500);
  await expect(page.locator('#melodyRound')).toHaveText(/1/);
});

test('Famílies: la partida se reinicia y no puntúa la racha de otra persona', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('instruments_best_streak', '25'));
  await page.goto('/html/instruments.html');
  const families = {
    'Violí': 'cuerdas', Viola: 'cuerdas', Violoncel: 'cuerdas', Contrabaix: 'cuerdas',
    Caixa: 'percusion', 'Xilòfon': 'percusion', Triangle: 'percusion',
  };
  for (let i = 0; i < 3; i += 1) {
    const name = await page.locator('#instrumentName').textContent();
    const wrong = families[name] === 'percusion' ? 'cuerdas' : 'percusion';
    await page.locator(`.family-btn[data-family="${wrong}"]`).click();
    if (i < 2) await page.waitForTimeout(1000);
  }
  await expect(overlay(page)).toHaveClass(/is-visible/);
  await expect(page.locator('#livesCount')).toHaveText('0');
  await expect(overlay(page).locator('.gameover-overlay__score-value')).toHaveText('0');
  await overlay(page).locator('[data-action="retry"]').click();
  await expect(page.locator('#livesCount')).toHaveText('3');
  await expect(page.locator('.family-btn').first()).toBeEnabled();
});

test('EduSnake arranca aunque Google Fonts esté bloqueado', async ({ page }) => {
  await page.goto('/minijocs/EduSnake/index.html');
  await expect.poll(
    () => page.evaluate(() => Boolean(window.requirejs?.s.contexts._.defined.menu)),
    { timeout: 12_000 },
  ).toBe(true);
});

test.describe('ranking', () => {
  test.use({
    api: async ({}, use) => use(createFakeApi([{ game_id: 'solmi', name: 'BEL', score: 9 }])),
  });

  test('la página de rankings muestra los datos y resiste una caída de la API', async ({ page, api }) => {
    await page.goto('/html/rankings.html');
    const list = page.locator('[data-game="solmi"][data-period="all-time"] .scoreboard__list');
    await expect(list).toContainText('BEL — 9');
    api.down = true;
    await page.reload();
    await expect(list).toContainText('BEL — 9');
  });
});
