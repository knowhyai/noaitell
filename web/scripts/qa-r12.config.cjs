module.exports = {
  ...require('./qa-r11.config.cjs'),
  testMatch: ['qa-r11.playwright.cjs', 'qa-r12.playwright.cjs'],
};
