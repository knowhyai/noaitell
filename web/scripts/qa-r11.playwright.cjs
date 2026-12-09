const { test, expect } = require(process.env.PLAYWRIGHT_TEST_MODULE ?? '@playwright/test');
const { mkdirSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const artifactDir = process.env.QA_ARTIFACTS;
const samples = [
  ['chatgpt-blog', 'en', 'EN', 'delve'],
  ['chinese-draft', 'zh', '中文', '赋能'],
  ['japanese-draft', 'ja', '日本語', 'さらに、'],
  ['spanish-draft', 'es', 'ES', 'Cabe destacar'],
  ['french-draft', 'fr', 'FR', 'joue un rôle crucial'],
  ['german-draft', 'de', 'DE', 'Darüber hinaus'],
];

async function geometry(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
}

async function screenshot(page, name) {
  if (!artifactDir) return;
  mkdirSync(artifactDir, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(artifactDir, name), fullPage: true, animations: 'disabled' });
}

async function captureMarkup(page, selector, name) {
  if (!artifactDir) return;
  const html = await page.locator(selector).evaluateAll(nodes => {
    const styles = document.querySelector('style[data-keyboard-focus]')?.outerHTML ?? '';
    const content = nodes.map(node => node.outerHTML).join('\n');
    return `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1">${styles}</head><body>${content}</body></html>`;
  });
  writeFileSync(resolve(artifactDir, name), html);
}

function watch(page) {
  const errors = [], posts = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', event => { if (event.type() === 'error') errors.push(event.text()); });
  page.on('request', request => { if (request.method() === 'POST') posts.push(request.url()); });
  return { errors, posts };
}

async function walkGuide(page, content, language, intensity) {
  const guide = page.locator('.cleanup-guide');
  await guide.getByText('Not sure? 3-step guide', { exact: true }).click();
  await guide.getByLabel('1 of 3 · What are you cleaning up?').selectOption(content);
  await guide.getByRole('button', { name: 'Next', exact: true }).click();
  await guide.getByLabel('2 of 3 · What language is it written in?').selectOption(language);
  await guide.getByRole('button', { name: 'Next', exact: true }).click();
  await guide.getByLabel('3 of 3 · How much editing do you want?').selectOption(intensity);
}

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`Proof Desk and MCP at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { errors, posts } = watch(page);
    await page.goto('/', { waitUntil: 'networkidle' });
    const language = page.locator('#editorial-language');
    const register = page.locator('#editorial-register');
    for (const [id, code, label, phrase] of samples) {
      await page.locator('.sample-menu summary').click();
      await page.locator(`[data-example="${id}"]`).click();
      await expect(language).toHaveAttribute('data-language', code);
      await expect(language.locator('option:checked')).toHaveText(`Auto · ${label}`);
      const cue = page.locator('#xray-output .tell-mark').filter({ hasText: phrase }).first();
      await expect(cue).toBeVisible();
      await cue.click();
      await expect(page.locator('[data-tell-detail]')).not.toHaveText('Hover, focus, or select a highlight to see its editing cue.');
      await geometry(page);
      if (width === 1440 && (code === 'zh' || code === 'ja')) {
        await page.evaluate(() => scrollTo(0, 0));
        if (code === 'zh') {
          await captureMarkup(page, '.flagship-workbench .workbench-meta, .flagship-workbench .panes', 'proof-desk-rendered.html');
        }
        await screenshot(page, `r11-home-${code}-desktop.png`);
      }
      if (width === 390 && code === 'zh') {
        await page.evaluate(() => scrollTo(0, 0));
        await screenshot(page, 'r11-home-mobile.png');
      }
      if (code === 'zh') {
        await page.getByRole('button', { name: 'Use 帮助', exact: true }).click();
        await expect(page.locator('#editor')).toHaveValue(/让老员工能帮助新同事/u);
        await expect(page.locator('.quota-note')).toContainText('3 free uses left');
      }
    }
    await language.selectOption('es');
    await expect(language).toHaveAttribute('data-language', 'es');
    await walkGuide(page, 'wechat', 'zh', 'hard');
    await geometry(page);
    await page.getByRole('button', { name: 'Apply settings' }).click();
    await expect(language).toHaveValue('zh');
    await expect(language).toBeFocused();
    await expect(language).toHaveCSS('outline-width', '2px');
    await expect(register).toHaveValue('social');
    await expect(page.getByRole('button', { name: 'Clean Hard Tells' })).toBeVisible();
    await page.goto('/mcp/', { waitUntil: 'networkidle' });
    await walkGuide(page, 'blog', 'fr', 'deep');
    await geometry(page);
    if (width === 1440) {
      await page.evaluate(() => scrollTo(0, 0));
      await captureMarkup(page, '.mcp-inspector', 'mcp-rendered.html');
      await screenshot(page, 'r11-mcp-socratic-desktop.png');
    }
    await page.getByRole('button', { name: 'Apply settings' }).click();
    await expect(page.locator('#mcp-tool')).toHaveValue('build_editorial_prompt');
    await expect(page.locator('#mcp-option-language')).toHaveValue('fr');
    await expect(page.locator('#mcp-option-register')).toHaveValue('editorial');
    await expect(page.locator('#mcp-option-mode')).toHaveValue('deep');
    await page.locator('#mcp-text').fill('En résumé, nous avons ouvert la salle à neuf heures.');
    await page.getByRole('button', { name: 'Run locally' }).click();
    await expect(page.locator('[data-mcp-result]')).toContainText('Révisez le texte en français');
    await geometry(page);
    expect(errors).toEqual([]);
    expect(posts).toEqual([]);
  });
}
