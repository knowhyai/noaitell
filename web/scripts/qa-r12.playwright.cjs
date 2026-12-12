const { test, expect } = require(process.env.PLAYWRIGHT_TEST_MODULE ?? '@playwright/test');
const { join } = require('node:path');
const output = process.env.R12_DIR;
for (const [width, height] of [[1440, 900], [390, 844]]) {
  for (const lang of ['en', 'zh']) {
    test(`Voice, reasoning, MCP and guide · ${lang} ${width}`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
      await page.setViewportSize({ width, height });
      const capture = async (name, target) => {
        await page.evaluate(() => document.fonts.ready);
        await target.evaluate(el => el.scrollIntoView({ block: 'center' }));
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        if (output) await page.screenshot({ path: join(output, `${lang}-${width}-${name}.png`), animations: 'disabled' });
      };
      await page.goto('/');
      const panel = page.locator('.voice-proof');
      const sample = async kind => {
        await page.locator('.sample-menu summary').click();
        await page.locator(`[data-example="${kind}-${lang}"]`).click();
        await expect(panel).toHaveAttribute('lang', lang);
      };
      await sample('hollow');
      await expect(panel.locator('h3 b')).toHaveText('0');
      for (const rule of ['editorial-opener', 'phantom-authority', 'unlinked-claims', 'missing-actor', 'editorial-ending']) {
        await expect(page.locator(`#xray-output [data-rule="${rule}"]`).first()).toBeVisible();
      }
      await panel.locator('summary').click();
      await expect(panel.locator('ol')).toContainText(lang === 'zh' ? '因为' : 'because');
      await capture('reasoning', panel);
      await sample('grounded');
      await panel.locator('summary').first().click();
      await expect(panel.locator('mark')).toHaveCount(5);
      await expect(panel).toContainText(lang === 'zh' ? '3.2 秒' : '320ms');
      await capture('proof', panel);
      await panel.locator('a').click();
      await expect(page.locator('h1')).toContainText(lang === 'zh' ? '一手实测' : 'First-Hand Proof');
      await capture('title', page.locator('h1'));
      await capture('guide', page.locator('.guide-prose table'));
      await page.goto('/mcp/');
      await page.locator('#mcp-tool').selectOption('audit_ai_tells');
      await page.locator('#mcp-text').fill(lang === 'zh' ? '我实测 3 秒。项目出现延期。' : 'I tested Node 22. Mistakes were made.');
      await page.locator('[data-mcp-run]').click();
      await expect(page.locator('[data-mcp-result]')).toContainText('voiceProof');
      await expect(page.locator('[data-mcp-result]')).toContainText('missing-actor');
      expect(errors).toEqual([]);
    });
  }
}

const zcode = require('node:fs').readFileSync(join(__dirname, 'fixtures/zcode-zh.txt'), 'utf8').trim();
for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`Chinese article frames and editing suggestions · ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(process.env.R121_PREVIEW || '/');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('textbox', { name: 'Source text' }).fill(zcode);
    await page.getByRole('button', { name: /X-Ray Highlight/ }).click();
    await expect(page.locator('#editorial-language')).toHaveAttribute('data-language', 'zh');
    const panel = page.locator('.voice-proof');
    await expect(panel).toContainText('暂未检测到');
    const capture = async (name, target) => {
      await page.evaluate(() => document.fonts.ready);
      await target.evaluate(el => el.scrollIntoView({ block: 'center' }));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (output) await page.screenshot({ path: join(output, `zcode-${width}-${name}.png`), animations: 'disabled' });
    };
    const marks = id => page.locator(`#xray-output [data-rule="${id}"]`);
    await expect(marks('zh-couplet')).toHaveCount(3);
    await expect(marks('zh-manual-list')).toBeVisible();
    await expect(marks('uniform-rhythm')).toBeVisible();
    await marks('zh-callback').click();
    await expect(page.locator('[data-tell-detail]')).toContainText('直接亮明');
    await capture('hits', width === 390 ? marks('zh-callback') : marks('zh-couplet').nth(1));
    await panel.locator('summary').click();
    const hints = panel.locator('ol');
    for (const hint of ['最重要的一项','具体影响','直接亮明']) await expect(hints).toContainText(hint);
    await capture('hints', hints);
  });
}

for (const width of [1440, 390]) {
  test(`Density excerpts and detail · ${width}`, async ({ page }) => {
    const { hollow } = await import('./fixtures/density.mjs');
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('textbox', { name: 'Source text' }).fill(hollow);
    await page.getByRole('button', { name: /X-Ray Highlight/ }).click();
    const panel = page.locator('.voice-proof');
    await panel.locator('summary').click();
    for (const [id, cue] of [['evidence-desert', '真实场景'], ['circular-restatement', '重复铺陈']]) {
      await expect(panel.locator('ol')).toContainText(cue);
      const mark = page.locator(`#xray-output [data-rule="${id}"]`).first();
      await mark.click();
      await expect(page.locator('[data-tell-detail]')).toContainText(cue);
      expect((await mark.textContent()).length).toBeLessThanOrEqual(120);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (output) await page.screenshot({ path: join(output, `density-${width}.png`), animations: 'disabled' });
  });
}
