const { tmpdir } = require('node:os');
const { resolve } = require('node:path');

const base = 'http://127.0.0.1:8476';

module.exports = {
  testDir: __dirname,
  testMatch: 'qa-editorial-r6.playwright.cjs',
  outputDir: resolve(tmpdir(), 'noaitell-editorial-playwright'),
  timeout: 35000,
  reporter: 'line',
  use: { browserName: 'chromium', launchOptions: { executablePath: process.env.QA_CHROME } },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 8476 --strictPort',
    cwd: resolve(__dirname, '..'),
    url: base,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
};
