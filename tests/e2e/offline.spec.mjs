import { spawn } from 'node:child_process';
import { test, expect } from '@playwright/test';

// Aquí sí actúa el service worker. context.setOffline() no corta sus peticiones,
// así que la prueba usa un servidor propio y lo apaga para quedarse sin conexión.
test.use({ serviceWorkers: 'allow' });

test('sin conexión: abre lo precargado y muestra el aviso en el resto', async ({ page }) => {
  const port = (Number(process.env.PORT) || 4173) + 1000;
  const url = (path) => `http://127.0.0.1:${port}/${path}`;
  const server = spawn(process.execPath, ['tests/server.mjs'], { env: { ...process.env, PORT: String(port) } });
  try {
    await expect.poll(() => fetch(url('manifest.json')).then((r) => r.ok, () => false)).toBe(true);
    await page.goto(url('index.html'));
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  } finally {
    const closed = new Promise((resolve) => { server.once('exit', resolve); });
    server.kill();
    await closed;
  }

  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const path of ['html/instruments.html', 'html/solmi.html?level=mono']) {
    await page.goto(url(path));
    await expect(page.locator('.scoreboard__list').first()).toBeAttached();
  }
  expect(errors).toEqual([]);

  await page.goto(url('html/no-visitada.html'));
  await expect(page.locator('h1[data-i18n="offline.heading"]')).toBeVisible();
  await expect(page.locator('a[href="index.html"]')).toHaveJSProperty('href', url('index.html'));
  expect(errors).toEqual([]);
});
