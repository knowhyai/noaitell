const { expect, test } = require(process.env.PLAYWRIGHT_TEST_MODULE || '@playwright/test');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');

const screenshots = process.env.QA_OUTPUT;
if (!screenshots) throw new Error('Set QA_OUTPUT to the screenshot directory.');
const base = process.env.QA_ORIGIN || 'http://127.0.0.1:8476';
const en = 'Certainly! We leverage software to cut the waiting time by nine minutes.\n\nIt’s not a speed claim, it’s a record of the July test.';
const zh = '这不是一次宣传，而是对上线结果的记录。并非承诺，而是实测。先停止服务，再更新配置。底层逻辑是保留回滚路径。\n\n团队提出提质增效、创新驱动、深度融合。三次演练均在十分钟内完成。\n\n你怎么看？留言告诉我。';

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
}

async function health(page) {
  await settle(page);
  return page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    cls: window.editorialShifts.filter(entry => !entry.recent).reduce((sum, entry) => sum + entry.value, 0),
    shifts: window.editorialShifts,
  }));
}

for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 375, 812]]) {
  test(`${name}: editorial workflow and Skill page`, async ({ browser }) => {
    await mkdir(screenshots, { recursive: true });
    const context = await browser.newContext({ viewport: { width, height }, permissions: ['clipboard-read', 'clipboard-write'] });
    const results = {};
    const defects = { console: [], page: [], external: [], http: [] };
    try {
      await context.addInitScript(() => {
        window.editorialShifts = [];
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            window.editorialShifts.push({ value: entry.value, recent: entry.hadRecentInput,
              elements: entry.sources.map(source => source.node?.parentElement?.tagName + ':' + (source.node?.id || source.node?.className || '')) });
          }
        }).observe({ type: 'layout-shift', buffered: true });
      });
      const page = await context.newPage();
      page.on('console', message => { if (message.type() === 'error') defects.console.push(message.text()); });
      page.on('pageerror', error => defects.page.push(error.message));
      page.on('request', request => {
        const url = new URL(request.url());
        if (url.protocol.startsWith('http') && url.origin !== base) defects.external.push(url.origin);
      });
      page.on('response', response => { if (response.status() >= 400) defects.http.push(response.url()); });
      const register = page.getByLabel('Register', { exact: true });
      const editor = page.getByRole('textbox', { name: 'Source text' });
      const xray = page.getByRole('button', { name: /X-Ray Highlight/ });
      const score = page.locator('.tell-score strong');
      const capture = (state, fullPage = false) => page.screenshot({ path: join(screenshots, `${name}-${state}.png`), fullPage, animations: 'disabled' });
      await page.goto(base, { waitUntil: 'networkidle' });
      await expect(register).toHaveValue('general');
      await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content', /connect-src 'none'/);
      results.home = await health(page);
      await page.getByRole('button', { name: 'Edit', exact: true }).click();
      await editor.fill(en);
      await xray.click();
      await expect(page.locator('.tell-mark.structural[data-rule="en-chat-open"]').first()).toBeVisible();
      await expect(page.locator('.tell-mark.vocabulary[data-rule="lexical-vocabulary"]').first()).toBeVisible();
      await expect(page.getByText('Sentence patterns', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('AI clichés', { exact: true }).first()).toBeVisible();
      await expect(page.locator('.naturalness dt')).toHaveCount(5);
      const generalEn = await score.textContent();
      await capture('english-general', true);

      await page.evaluate(() => { window.editorialShifts.length = 0; });
      const controlsBefore = await register.boundingBox();
      await register.selectOption('editorial');
      await expect(score).not.toHaveText(generalEn);
      await expect(register).toBeFocused();
      const controlsAfter = await register.boundingBox();
      expect(controlsAfter).toEqual(controlsBefore);
      results.englishSwitch = await health(page);
      results.englishScores = { general: generalEn, editorial: await score.textContent() };
      await page.getByText('Preview rewrite prompt', { exact: true }).click();
      const prompt = page.getByLabel('Two-pass rewrite prompt');
      await expect(prompt).toContainText('Two-Pass Editorial Rewrite · Editorial');
      await expect(prompt).toContainText('Pass 2');
      await page.getByRole('button', { name: 'Copy Humanizer Prompt' }).click();
      await expect(page.getByText('Humanizer prompt copied.')).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toEqual(await prompt.textContent());
      await capture('english-editorial-prompt', true);
      await page.locator('.panes').screenshot({ path: join(screenshots, `${name}-english-workbench.png`), animations: 'disabled' });

      await page.getByText('Preview rewrite prompt', { exact: true }).click();
      await page.getByRole('button', { name: 'Edit', exact: true }).click();
      await editor.fill(zh);
      await register.selectOption('general');
      await xray.click();
      for (const id of ['zh-contrast', 'native-zh-buzzword', 'zh-engagement', 'lexical-chinese']) {
        await expect(page.locator(`.tell-mark[data-rule="${id}"]`).first()).toBeVisible();
      }
      // Current native rules preserve instructions that describe an actual sequence.
      await expect(page.locator('.tell-mark[data-rule="zh-steps"]')).toHaveCount(0);
      const generalZh = await score.textContent();
      await capture('chinese-general', true);
      await page.evaluate(() => { window.editorialShifts.length = 0; });
      await register.selectOption('technical');
      await expect(page.locator('.tell-mark[data-rule="zh-steps"]')).toHaveCount(0);
      await expect(page.locator('.tell-mark[data-rule="zh-contrast"]').first()).toBeVisible();
      await expect(score).not.toHaveText(generalZh);
      results.chineseSwitch = await health(page);
      results.chineseScores = { general: generalZh, technical: await score.textContent() };
      await page.getByText('Preview rewrite prompt', { exact: true }).click();
      await expect(prompt).toContainText('第二轮');
      await expect(prompt).toContainText('保留准确术语和合理操作步骤');
      await capture('chinese-technical-prompt', true);
      await page.locator('.panes').screenshot({ path: join(screenshots, `${name}-chinese-workbench.png`), animations: 'disabled' });
      results.homeFinal = await health(page);

      await page.goto(base + '/skill/', { waitUntil: 'networkidle' });
      await expect(page.getByRole('heading', { name: 'Audit, edit, and verify a draft' })).toBeVisible();
      const skillCommands = page.locator('#local-workflows pre');
      await expect(skillCommands).toContainText('--register technical');
      expect(await skillCommands.evaluate(pre => pre.scrollWidth)).toBe(await skillCommands.evaluate(pre => pre.clientWidth));
      await expect(page.getByRole('link', { name: 'Download Chrome extension (.zip)' })).toHaveAttribute('href', '/noaitell-chrome.zip');
      await page.getByRole('button', { name: 'Copy command' }).click();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('npx skills add knowhyai/noaitell');
      results.skill = await health(page);
      await capture('skill', true);
      for (const phase of ['home', 'englishSwitch', 'chineseSwitch', 'homeFinal', 'skill']) {
        expect(results[phase].scrollWidth, phase + ' overflow').toBe(results[phase].width);
      }
      for (const phase of ['home', 'englishSwitch', 'chineseSwitch', 'skill']) {
        expect(results[phase].cls, phase + ' layout shift').toBe(0);
      }
      expect(defects).toEqual({ console: [], page: [], external: [], http: [] });
    } finally {
      await writeFile(join(screenshots, `${name}-results.json`), JSON.stringify({ ...results, defects }, null, 2) + '\n');
      await context.close();
    }
  });
}
