import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts/,
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, threshold: 0.15 } },
  use: {
    baseURL: 'http://localhost:5172',
    viewport: { width: 960, height: 540 },
    deviceScaleFactor: 1,
    launchOptions: {
      executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      args: ['--enable-gpu', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: 'pnpm --filter studio dev',
    url: 'http://localhost:5172/lab/',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
