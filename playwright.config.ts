import { defineConfig } from '@playwright/test'

// Docker tests go through the same Nginx origin as a browser, with no second API.
const dockerPort = process.env.E2E_DOCKER_PORT
if (dockerPort && (!/^\d+$/.test(dockerPort) || +dockerPort < 1 || +dockerPort > 65535)) {
  throw new Error('E2E_DOCKER_PORT must be a local port between 1 and 65535')
}

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: dockerPort ? `http://localhost:${dockerPort}` : 'http://127.0.0.1:3199',
    channel: process.env.PW_CHANNEL || undefined,
    // Main flows stay fast and deterministic; roll-reel.spec.ts opts back into the animation.
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: dockerPort ? undefined : [
    {
      command: 'node apps/api/dist/main.js',
      env: {
        PGLITE_DIR: 'memory://',
        DATABASE_URL: process.env.TEST_DATABASE_URL || '',
        HOST: '127.0.0.1',
        PORT: '3199',
        PUBLIC_ORIGIN: '',
      },
      url: 'http://127.0.0.1:3199/api/health',
      timeout: 60_000,
    },
  ],
})
