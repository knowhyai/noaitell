const { resolve } = require('node:path');
const { tmpdir } = require('node:os');
const origin = 'http://127.0.0.1:8511';

module.exports = {
  testDir: __dirname,
  testMatch: 'qa-r11.playwright.cjs',
  outputDir: resolve(tmpdir(), 'noaitell-r11-playwright'),
  timeout: 45_000,
  workers: 1,
  reporter: 'line',
  use: { baseURL: origin, browserName: 'chromium', launchOptions: { executablePath: process.env.QA_CHROME } },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 8511 --strictPort',
    cwd: resolve(__dirname, '..'),
    url: origin,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
};
