import { test, expect } from './helpers.mjs';

test('recorrido: portada, cambio de idioma, juego y rankings', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
  await expect(page.locator('.ett-footer')).toContainText('Privacitat');

  await page.locator('#langSelect').selectOption('es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('.ett-footer')).toContainText('Privacidad');

  await page.locator('a[href="html/game.html"]').first().click();
  await expect(page).toHaveURL(/html\/game\.html/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.locator('a[href$="solmi.html"]').first().click();
  await expect(page.locator('#startBtn')).toHaveText('Iniciar');
  await expect(page.locator('#score')).toHaveText('Puntos: 0');

  await page.goto('/html/rankings.html');
  await expect(page.locator('h1')).toHaveText('Rankings de EduMúsic');
});
