import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.QA_ORIGIN || 'http://127.0.0.1:8743';
const output = process.env.QA_OUTPUT;
if (!output) throw new Error('Set QA_OUTPUT to the screenshot directory.');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.QA_CHROME });

const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const relationshipNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';
const wordDocumentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const docx = zipSync({
  '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="' + wordDocumentType + '.main+xml"/></Types>'),
  '_rels/.rels': strToU8('<Relationships xmlns="' + relationshipNamespace + '"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
  'word/document.xml': strToU8('<w:document xmlns="' + wordNamespace + '" xmlns:w="' + wordNamespace + '"><w:body><w:p>' +
    '<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Delve </w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t>into a crystal-clear plan for synergy\u200B.</w:t></w:r></w:p>' +
    '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Monday meeting</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>'),
});
const fixture = [
  { name: 'team-brief.docx', mimeType: wordDocumentType, buffer: Buffer.from(docx) },
  { name: 'release-notes.md', mimeType: 'text/markdown', buffer: Buffer.from('## Release notes\n\nIn conclusion, use synergy\u200B.') },
];

const faults = [];
function observe(page) {
  const sameOrigin = url => url.startsWith(origin + '/');
  page.on('console', message => { if (message.type() === 'error') faults.push(message.text()); });
  page.on('pageerror', error => faults.push(error.message));
  page.on('requestfailed', request => {
    if (sameOrigin(request.url())) faults.push(`${request.url()}: ${request.failure()?.errorText}`);
  });
  page.on('response', response => {
    if (sameOrigin(response.url()) && response.status() >= 400) faults.push(`${response.status()} ${response.url()}`);
  });
}

async function moveTo(locator) {
  await locator.evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' }));
}

async function screenshot(page, name, section) {
  if (section) await moveTo(section);
  await page.screenshot({ path: resolve(output, name) });
}

async function assertLayout(page, width) {
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `Horizontal overflow at ${width}: ${page.url()}`);
  if (width === 1440) {
    const headerHeight = await page.locator('.site-nav').evaluate(nav => nav.getBoundingClientRect().height);
    assert.ok(headerHeight <= 73, `Desktop nav wrapped: ${headerHeight}px`);
    const centers = await page.locator('.site-nav > :visible').evaluateAll(elements =>
      elements.map(element => { const box = element.getBoundingClientRect(); return box.y + box.height / 2; }));
    assert.ok(Math.max(...centers) - Math.min(...centers) < 5, 'Desktop nav items have a single center line');
  }
}

async function downloadFrom(page, control) {
  const [download] = await Promise.all([page.waitForEvent('download'), control.click()]);
  return { filename: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

const tells = 'In today’s fast-paced world, leverage a rich tapestry of tools — even with a pivotal constraint.\u200B ' +
  'Furthermore, we must delve into our data. In conclusion, teamwork helped. A robust approach saves hours.';
const quotaUsed = page => page.evaluate(() => JSON.parse(localStorage.getItem('noaitell:quota:v1') ?? '{}').used ?? 0);
async function workbench(page, width, theme) {
  await page.goto(origin + '/');
  const editor = page.locator('#editor');
  const xray = page.getByRole('button', { name: 'X-Ray Highlight', exact: false }).first();
  await editor.fill(tells);
  await xray.click();
  const choice = page.locator('button.tell-mark').filter({ hasText: 'delve into' });
  await choice.click();
  await page.getByRole('button', { name: 'Use look at', exact: true }).click();
  assert.match(await editor.inputValue(), /must look at our data/);
  assert.equal(await quotaUsed(page), 0);
  await page.getByRole('button', { name: 'Undo last edit' }).click();
  assert.equal(await editor.inputValue(), tells);

  await page.getByRole('button', { name: 'Clean & Rewrite Clichés' }).click();
  const summary = await page.locator('.rewrite-summary').innerText();
  const [, before, after] = summary.match(/(\d+) → (\d+)/);
  assert.ok(+before >= 40 && +after < 15, summary);
  assert.equal(await quotaUsed(page), 1);
  assert.match(await page.locator('.tell-diff [aria-label="After"]').innerText(), /Use a mix of tools/);
  await assertLayout(page, width);
  if (width === 1440 && theme === 'light') await screenshot(page, 'home-rewrite-desktop.png');
  if (width === 390 && theme === 'dark') await screenshot(page, 'home-r3-mobile.png', page.locator('.panes'));
  await page.getByRole('button', { name: 'Discard preview' }).click();
  assert.equal(await editor.inputValue(), tells);

  // A rich paste event tests the production textarea handler and paragraph preservation.
  await editor.fill('');
  await editor.evaluate(element => {
    const data = new DataTransfer();
    data.setData('text/html', '<p>Team <mark>synergy</mark><span style="display:none">noise</span>\u200B.</p><p>Ship it.</p>');
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  assert.equal(await editor.inputValue(), 'Team synergy.\n\nShip it.');
  assert.equal(await quotaUsed(page), 1);

  await page.locator('#style-guide > summary').click();
  await page.getByText('Banned phrase').fill('synergy');
  await page.getByText('Replacement', { exact: true }).fill('cooperation');
  await page.getByRole('button', { name: 'Add rule' }).click();
  await page.getByRole('button', { name: 'SaaS Marketing Anti-Buzzword' }).click();
  await page.locator('[data-style-import]').setInputFiles({
    name: 'policies.json', mimeType: 'application/json', buffer: Buffer.from('[{"find":"synergy","replace":"cooperation"}]'),
  });
  await page.getByText('Style guide imported.').waitFor();
  const json = await downloadFrom(page, page.getByRole('button', { name: 'Export JSON' }));
  assert.deepEqual(JSON.parse(json.bytes).find(rule => rule.find === 'synergy'), { find: 'synergy', replace: 'cooperation' });
  await xray.click();
  await page.locator('button.tell-mark.custom').filter({ hasText: 'synergy' }).click();
  await page.locator('[data-tell-detail] .custom-badge').waitFor();
  assert.equal(await quotaUsed(page), 1);
  if (width === 1440 && theme === 'light') await screenshot(page, 'home-style-guide-desktop.png', page.locator('.tell-detail'));
  await page.reload();
  await page.locator('#editor').waitFor();
  await page.locator('#style-guide > summary').click();
  await page.locator('.style-rules').getByText('cooperation', { exact: true }).waitFor();
  await page.locator('#style-guide > summary').click();

  const filesToClean = theme === 'light' ? fixture :
    [fixture[0], { name: 'release-notes.txt', mimeType: 'text/plain', buffer: Buffer.from('In conclusion, use synergy\u200B.') }];
  if (width === 1440 && theme === 'light') {
    const transfer = await page.evaluateHandle(files => {
      const data = new DataTransfer();
      for (const { name, type, bytes } of files) data.items.add(new File([Uint8Array.from(bytes)], name, { type }));
      return data;
    }, filesToClean.map(({ name, mimeType: type, buffer }) => ({ name, type, bytes: Array.from(buffer) })));
    await page.locator('#dropzone').dispatchEvent('drop', { dataTransfer: transfer });
    await transfer.dispose();
  } else {
    await page.locator('#file-input').setInputFiles(filesToClean);
  }
  await page.getByText(/words · ready/).nth(1).waitFor();
  await page.getByRole('button', { name: 'Clean all', exact: true }).click();
  await page.getByText(/AI Tell Score.*phrases rewritten/).nth(1).waitFor();
  assert.equal(await quotaUsed(page), 3);
  const wordRow = page.locator('.file-row').filter({ hasText: 'team-brief.docx' });
  const word = await downloadFrom(page, wordRow.getByRole('button', { name: 'Download', exact: true }));
  assert.equal(word.filename, 'team-brief-cleaned.docx');
  const cleanWord = strFromU8(unzipSync(word.bytes)['word/document.xml']);
  assert.match(cleanWord, /Examine/);
  assert.match(cleanWord, /cooperation/);
  const structure = await page.evaluate(({ xml, namespace }) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    return ['b', 'i', 'tbl'].map(name => doc.getElementsByTagNameNS(namespace, name).length);
  }, { xml: cleanWord, namespace: wordNamespace });
  assert.deepEqual(structure, [1, 1, 1]);
  assert.doesNotMatch(cleanWord, /\u200B/);
  const archive = await downloadFrom(page, page.getByRole('button', { name: 'Download ZIP' }));
  const files = unzipSync(archive.bytes);
  const secondName = `release-notes-cleaned.${theme === 'light' ? 'md' : 'txt'}`;
  assert.deepEqual(Object.keys(files), ['team-brief-cleaned.docx', secondName]);
  assert.equal(strFromU8(files[secondName]), theme === 'light' ? '## Release notes\n\nUse cooperation.' : 'Use cooperation.');
  await assertLayout(page, width);
  if (width === 1440 && theme === 'light') await screenshot(page, 'home-batch-docx-desktop.png', page.locator('.file-zone'));
  await editor.fill('Please review it.');
  await page.getByRole('button', { name: 'Clean & Rewrite Clichés' }).click();
  await page.getByText('You have used today’s 3 free cleanings. Come back tomorrow.').first().waitFor();
  assert.equal(await quotaUsed(page), 3);
  return `${before} → ${after}`;
}

async function inspector(page, width, theme) {
  await page.goto(origin + '/mcp/');
  const select = page.locator('#mcp-tool');
  const status = page.locator('[data-mcp-status]');
  const result = page.locator('[data-mcp-result]');
  const local = page.getByRole('button', { name: 'Run locally' });
  const remote = page.getByRole('button', { name: 'Test endpoint with a sample' });
  const verify = async (name, argument, resultKey) => {
    await select.selectOption(name);
    await page.locator('#mcp-text').fill(argument);
    await local.click();
    assert.ok(Object.hasOwn(JSON.parse(await result.innerText()), resultKey), name);
    const payloads = [];
    const request = call => { if (call.url() === origin + '/api/mcp') payloads.push(call.postData()); };
    page.on('request', request);
    await remote.click();
    await status.filter({ hasText: 'Endpoint verified · 10 tools' }).waitFor();
    page.off('request', request);
    assert.ok(payloads.length >= 4 && !payloads.some(body => body.includes('PRIVATE-QA-DRAFT')));
    assert.ok(Object.hasOwn(JSON.parse(await result.innerText()), resultKey), name);
    await assertLayout(page, width);
  };
  await verify('analyze_readability_cadence', 'It runs. It waits. It returns. PRIVATE-QA-DRAFT', 'repetitiveOpeners');
  await page.getByRole('button', { name: 'Rewrite & Batch' }).click();
  await verify('check_style_guide', 'A tapestry. PRIVATE-QA-DRAFT', 'fixedText');
  await verify('batch_audit_documents', JSON.stringify([{ name: 'PRIVATE-QA-DRAFT', text: 'Delve into it.' }]), 'documents');
  await verify('rewrite_ai_tells', 'In today’s fast-paced world, delve into a pivotal issue. PRIVATE-QA-DRAFT', 'cleanedText');
  await page.getByText('Slash prompts', { exact: true }).click();
  if (width === 1440 && theme === 'light') await screenshot(page, 'mcp-v2-desktop.png', page.locator('.mcp-grid'));
}

try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: 'reduce' });
      try {
        const page = await context.newPage();
        observe(page);
        const writes = [];
        const watchLocal = request => { if (request.method() !== 'GET') writes.push(request.url()); };
        page.on('request', watchLocal);
        const score = await workbench(page, width, theme);
        page.off('request', watchLocal);
        assert.deepEqual(writes, [], 'The homepage never sends files, rules or draft text');
        await inspector(page, width, theme);
        for (const route of ['pricing', 'refund', 'terms', 'privacy']) {
          const response = await page.goto(`${origin}/${route}/`);
          assert.equal(response.status(), 200);
          await assertLayout(page, width);
        }
        assert.deepEqual(faults, []);
        console.log(`${width}×${height} ${theme}: homepage X-Ray, rich paste, style rules, DOCX + ZIP, quotas, MCP local + HTTP, compliance routes. Score ${score}.`);
      } finally { await context.close(); }
    }
  }
} finally { await browser.close(); }
