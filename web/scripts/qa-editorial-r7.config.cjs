const previous = require('./qa-editorial-r6.config.cjs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const port = 8497;
const origin = `http://127.0.0.1:${port}`;
process.env.QA_ORIGIN = origin;

module.exports = {
  ...previous,
  testMatch: ['qa-editorial-r6.playwright.cjs', 'qa-editorial-r7.playwright.cjs'],
  outputDir: join(tmpdir(), 'noaitell-r7-playwright'),
  workers: 1,
  webServer: {
    ...previous.webServer,
    command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: origin,
  },
};
