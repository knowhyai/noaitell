const { expect, test } = require(process.env.PLAYWRIGHT_TEST_MODULE || '@playwright/test');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');

const screenshots = process.env.QA_OUTPUT;
const origin = process.env.QA_ORIGIN;
const voice = 'I’ll wait. We checked the pump again — it ran for six minutes without any trouble.';
const patch = [
  'diff --git a/counter.js b/counter.js', '--- a/counter.js', '+++ b/counter.js', '@@ -1 +1,4 @@',
  '+// Increment counter', '+counter++;', '+// Keep the old value for the report.', ' return result;',
  'diff --git a/README.md b/README.md', '--- a/README.md', '+++ b/README.md', '@@ -1,2 +1,4 @@',
  ' ## 🚀 Install', ' ## ✨ Run', '+## 🔥 Review', '+This PR implements a comprehensive, robust, and scalable solution.',
].join('\n');
const zh = [
  '1. 我们读过 v1.0 的记录。', '2. 组长说：“再核查一下 3.114。”随后抄写了结果——一切正常。',
  '| 版本 | 结果 |', '| --- | --- |', '不是速度，而是稳定。', '并非口号，而是记录。', '这不是标题，而是正文。',
  '并非广告，而是说明。', '该方案全面赋能运营。团队开展系统性的梳理分析。',
  '说实话，先把结论放最前面。换句话说，值得关注的是范式转移、护城河、打破壁垒与重塑生态。',
  '遇到过类似问题吗？评论区聊聊你的看法！',
].join('\n');

for (const [view, width, height] of [['desktop', 1440, 900], ['mobile', 375, 812]]) {
  test(`${view}: Voice Anchor, patch review and Chinese editorial cues`, async ({ browser }) => {
    await mkdir(screenshots, { recursive: true });
    const context = await browser.newContext({ viewport: { width, height }, permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce' });
    const results = {};
    const defects = { console: [], page: [], external: [], http: [], failed: [] };
    try {
      await context.addInitScript(() => {
        window.r7Shifts = [];
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) window.r7Shifts.push({ value: entry.value, elements: entry.sources.map(source => source.node?.parentElement?.className) });
          }
        }).observe({ type: 'layout-shift', buffered: true });
      });
      const page = await context.newPage();
      page.on('console', message => { if (message.type() === 'error') defects.console.push(message.text()); });
      page.on('pageerror', error => defects.page.push(error.message));
      page.on('request', request => { if (new URL(request.url()).origin !== origin) defects.external.push(request.url()); });
      page.on('response', response => { if (response.status() >= 400) defects.http.push(response.url()); });
      page.on('requestfailed', request => defects.failed.push(request.url()));
      const measure = async (label, expectedCls = 0) => {
        results[label] = await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          return {
            viewport: [innerWidth, innerHeight], width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth,
            cls: window.r7Shifts.reduce((total, entry) => total + entry.value, 0), shifts: window.r7Shifts,
          };
        });
        expect(results[label].viewport).toEqual([width, height]);
        expect(results[label].scrollWidth, `${label} overflow`).toBe(results[label].width);
        if (expectedCls !== null) expect(results[label].cls, `${label} CLS`).toBe(expectedCls);
      };

      await page.goto(origin, { waitUntil: 'networkidle' });
      const toggle = page.locator('.voice-panel summary');
      const sample = page.getByRole('textbox', { name: 'Your writing sample' });
      const editor = page.getByRole('textbox', { name: 'Source text' });
      const xray = page.getByRole('button', { name: /X-Ray Highlight/ });
      const register = page.getByLabel('Register', { exact: true });
      const copy = page.getByRole('button', { name: 'Copy Humanizer Prompt' });
      const prompt = page.getByLabel('Two-pass rewrite prompt');
      const screenshot = suffix => page.screenshot({ path: join(screenshots, `${view}-r7-${suffix}.png`), fullPage: true, animations: 'disabled' });
      await expect(page.locator('.voice-panel')).not.toHaveAttribute('open');
      await expect(sample).toBeHidden();
      await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content', /connect-src 'none'/);
      await measure('collapsed');

      await page.getByRole('button', { name: 'Edit', exact: true }).click();
      await editor.click();
      await editor.fill(patch);
      await register.selectOption('technical');
      await xray.click();
      await expect(page.locator('[data-rule="redundant-narrator-comment"]')).toHaveText('// Increment counter');
      await expect(page.locator('[data-rule="decorative-emoji-headings"]')).toHaveText('## 🔥');
      await expect(page.locator('[data-rule="pr-claims"]')).toHaveCount(1);
      await measure('diff');
      await screenshot('diff');

      await toggle.click();
      await expect(toggle).toContainText('Match My Voice (optional)');
      const storageBefore = await page.evaluate(() => JSON.stringify(localStorage));
      await page.getByText('Preview rewrite prompt', { exact: true }).click();
      await expect(prompt).not.toContainText('Voice Anchor');
      await sample.fill(voice);
      await expect(page.locator('[data-voice-average]')).toHaveText('7.5 words');
      await expect(page.locator('[data-voice-short]')).toHaveText('50%');
      await expect(page.locator('[data-voice-variation]')).toHaveText('5.5 words');
      await expect(page.locator('[data-voice-dashes]')).toHaveText('6.7 / 100 words');
      await expect(prompt).toContainText('Voice Anchor');
      await copy.click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(await prompt.textContent());
      expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain(voice);
      expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(storageBefore);
      await measure('voice');
      await screenshot('voice');
      await page.locator('.voice-panel').screenshot({ path: join(screenshots, `${view}-r7-voice-panel.png`), animations: 'disabled' });

      await sample.fill('');
      await expect(prompt).not.toContainText('Voice Anchor');
      await page.getByRole('button', { name: 'Edit', exact: true }).click();
      await editor.fill(zh);
      await register.selectOption('editorial');
      await xray.click();
      for (const [id, excerpt] of [
        ['zh-false-agency', '该方案全面赋能'], ['zh-nominalization', '开展系统性的梳理分析'],
        ['zh-engagement', '遇到过类似问题吗？评论区聊聊你的看法！'],
      ]) {
        const marks = page.locator(`.tell-mark[data-rule="${id}"]`);
        await expect(marks.first()).toBeVisible();
        expect((await marks.allTextContents()).join('')).toBe(excerpt);
      }
      await expect(page.locator('#xray-output .tell-mark.punctuation')).toHaveCount(0);
      await expect(page.locator('#xray-output')).toContainText('“再核查一下 3.114。”');
      const lexical = page.locator('#xray-output .tell-mark[data-rule="lexical-chinese"]');
      expect(await lexical.allTextContents()).toEqual(['先把结论放最前面', '值得关注的是', '范式转移', '打破壁垒', '重塑生态']);
      await expect(page.locator('.tell-metric').filter({ hasText: 'Sentence rhythm' }).locator('b')).toHaveText('24.85');
      await sample.fill('我先等着。我们又检查了一次泵——它运转了六分钟，并且没有出现任何问题。');
      await expect(page.locator('[data-voice-average]')).toContainText('characters');
      await expect(prompt).toContainText('作者文风锚点（Voice Anchor）');
      await expect(prompt).toContainText('第 5 行 "不是速度，而是稳定"');
      await expect(prompt).toContainText('第 6 行 "并非口号，而是记录"');
      await expect(prompt).toContainText('+1 处');
      await measure('chinese');
      await screenshot('chinese');

      await page.goto(origin + '/mcp/', { waitUntil: 'networkidle' });
      await measure('mcpInitial', null);
      const tool = page.locator('#mcp-tool');
      const localRun = page.locator('[data-mcp-run]');
      const output = page.locator('[data-mcp-result]');
      await tool.press('b');
      await expect(tool).toHaveValue('build_editorial_prompt');
      await page.locator('#mcp-text').fill(zh);
      await page.getByLabel('Writing sample (optional)', { exact: true }).fill(voice);
      await localRun.click();
      await expect(output).toContainText('作者文风锚点（Voice Anchor）');
      await expect(output).not.toContainText(voice);
      await page.locator('[data-mcp-group="rewrite"]').click();
      await tool.press('b');
      await expect(tool).toHaveValue('batch_audit_documents');
      await page.getByLabel('Language', { exact: true }).press('z');
      await page.getByLabel('Documents (JSON)', { exact: true }).fill(JSON.stringify([{ name: 'Draft', text: zh }]));
      await localRun.click();
      await expect(output).toContainText('actionItems');
      const actions = JSON.parse(await output.textContent()).documents[0].actionItems;
      expect(actions.length).toBeGreaterThan(0);
      expect(actions.every(action => /^\p{Script=Han}/u.test(action))).toBe(true);
      await measure('mcpInspector', results.mcpInitial.cls);
      expect(defects).toEqual({ console: [], page: [], external: [], http: [], failed: [] });
    } finally {
      await context.close();
      await writeFile(join(screenshots, `${view}-r7-results.json`), JSON.stringify({ ...results, defects }, null, 2) + '\n');
    }
  });
}
