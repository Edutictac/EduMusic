import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT) || 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: Number(process.env.WORKERS) || 4,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://127.0.0.1:${PORT}`,
    // El service worker se prueba aparte; en el resto estorba a las rutas simuladas.
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'node tests/server.mjs',
    url: `http://127.0.0.1:${PORT}/index.html`,
    env: { PORT: String(PORT) },
    reuseExistingServer: false,
  },
});
