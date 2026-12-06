import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { unzipSync } from 'fflate';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.QA_ORIGIN || 'http://127.0.0.1:4173';
const output = process.env.QA_OUTPUT;
if (!output) throw new Error('Set QA_OUTPUT to a directory for the four screenshots.');
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ headless: true, executablePath: process.env.QA_CHROME });
const observed = { consoleErrors: [], failedSameOrigin: [], nonGet: [], externalImageRequests: [] };
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];
const results = [];
const simpleWebp = Buffer.from('UklGRnYAAABXRUJQVlA4IGoAAACQAgCdASoQAAwAAgA0JYgCdDBACIXMDpYadk1wIAD+952Ej9l41XTFpckj2uN9P/U/p1kqsPDzoy85Ja98BBe6jdZRUKmB698KBB6HclWKLmhc5OSgNMVkk6qx9YrU5tafZoJA87delYAA', 'base64');

function observe(page) {
  const isSameOrigin = address => address.startsWith(`${origin}/`);
  page.on('console', message => {
    if (message.type() === 'error') observed.consoleErrors.push(`${page.url()}: ${message.text()}`);
  });
  page.on('pageerror', error => observed.consoleErrors.push(`${page.url()}: ${error.message}`));
  page.on('requestfailed', request => {
    if (isSameOrigin(request.url())) observed.failedSameOrigin.push(`${request.url()}: ${request.failure()?.errorText}`);
  });
  page.on('response', response => {
    if (isSameOrigin(response.url()) && response.status() >= 400) observed.failedSameOrigin.push(`${response.status()} ${response.url()}`);
  });
  page.on('request', request => {
    const address = request.url();
    if (request.method() !== 'GET') observed.nonGet.push(`${request.method()} ${address}`);
    if (/^https?:/.test(address) && !isSameOrigin(address) && /remove-ai-metadata|png-prompt-viewer|remove-c2pa/.test(page.url())) {
      observed.externalImageRequests.push(address);
    }
  });
}

async function layout(page, width) {
  const geometry = await page.evaluate(() => {
    const nav = document.querySelector('.site-nav');
    const rects = [...nav.children].filter(child => child.getClientRects().length).map(child => child.getBoundingClientRect());
    const center = rect => rect.top + rect.height / 2;
    return {
      overflow: document.documentElement.scrollWidth > innerWidth,
      navRows: Math.round(Math.max(...rects.map(center)) - Math.min(...rects.map(center))),
    };
  });
  assert.equal(geometry.overflow, false, page.url());
  if (width >= 1280) assert.ok(geometry.navRows < 3, `Header wraps on ${page.url()}`);
}

async function downloaded(page, button) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  assert.equal(await file.failure(), null);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

async function imageSize(page, bytes, type) {
  return page.evaluate(async ({ bytes, type }) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type }));
    const size = [bitmap.width, bitmap.height];
    bitmap.close();
    return size;
  }, { bytes: [...bytes], type });
}

async function screenshot(page, file) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(output, file), animations: 'disabled' });
}

try {
  for (const viewport of viewports) {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport, colorScheme: scheme, acceptDownloads: true, reducedMotion: 'reduce' });
      try {
        const page = await context.newPage();
        observe(page);
        const desktop = viewport.width === 1440;
        await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });

        await page.goto(origin);
        await layout(page, viewport.width);
        const tools = page.locator('.tools-nav');
        await tools.locator('summary').click();
        await layout(page, viewport.width);
        assert.equal(await tools.locator('li').count(), 7);
        await tools.getByRole('link', { name: 'Image Metadata Stripper', exact: true }).click();
        await page.waitForURL(`${origin}/remove-ai-metadata/`);
        assert.equal(await page.locator('html').getAttribute('data-theme'), scheme);
        assert.match(await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content'), /connect-src 'none'/);
        assert.equal(await page.locator('script[data-noaitell-ads]').count(), 0);

        await page.getByRole('button', { name: 'Sample PNG' }).click();
        const signals = page.getByLabel('Detected image metadata signals');
        assert.match(await signals.innerText(), /C2PA Content Credentials/);
        assert.match(await signals.innerText(), /AI Prompt Found/);
        assert.match(await signals.innerText(), /EXIF GPS/);
        assert.match(await signals.innerText(), /XMP DigitalSourceType/);
        await page.waitForFunction(() => document.querySelector('.image-summary img')?.naturalWidth === 192);
        const prompt = page.locator('.image-detail').filter({ has: page.getByText('Positive prompt', { exact: true }) });
        await prompt.getByRole('button', { name: 'Copy Positive prompt' }).click();
        assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^Blue mountains at dusk/);
        await layout(page, viewport.width);
        await page.evaluate(() => scrollTo(0, 0));
        if (desktop && scheme === 'light') await screenshot(page, 'image-metadata-inspect-desktop.png');
        if (!desktop && scheme === 'dark') await screenshot(page, 'image-metadata-mobile.png');

        await page.getByRole('button', { name: 'Sample JPEG' }).click();
        assert.match(await signals.innerText(), /C2PA Content Credentials/);
        assert.match(await signals.innerText(), /XMP DigitalSourceType/);
        await page.waitForFunction(() => document.querySelector('.image-summary img')?.naturalWidth === 192);
        await page.getByRole('radio', { name: 'GPS Only' }).check();
        await page.getByRole('button', { name: 'Clean images' }).click();
        assert.match(await page.locator('[data-queue]').innerText(), /0 B removed[\s\S]*0 stripped · 1 edited · 0% pixel recompression/);
        await page.getByRole('radio', { name: 'AI & C2PA Only' }).check();
        assert.ok(await page.getByRole('button', { name: 'Download All as ZIP' }).isDisabled());
        await page.getByRole('button', { name: 'Clean images' }).click();
        const single = await downloaded(page, page.getByRole('button', { name: 'Download clean copy of Valley light.jpg' }));
        assert.equal(single.name, 'Valley light-clean.jpg');
        assert.deepEqual(await imageSize(page, single.bytes, 'image/jpeg'), [192, 128]);
        await page.getByRole('radio', { name: 'All Metadata' }).check();
        assert.equal(await page.getByRole('checkbox', { name: 'Keep ICC color profile' }).isChecked(), true);
        await page.getByRole('checkbox', { name: 'Keep ICC color profile' }).uncheck();
        await page.getByRole('button', { name: 'Clean images' }).click();
        assert.match(await page.locator('[data-queue]').innerText(), /0% pixel recompression/);
        assert.match(await page.locator('[data-queue]').innerText(), /APP1, APP11, COM/);
        const archive = await downloaded(page, page.getByRole('button', { name: 'Download All as ZIP' }));
        assert.equal(archive.name, 'noaitell-clean-images.zip');
        const unpacked = unzipSync(archive.bytes);
        assert.deepEqual(Object.keys(unpacked), ['Mountain dusk-clean.png', 'Valley light-clean.jpg']);
        assert.deepEqual(await imageSize(page, unpacked['Mountain dusk-clean.png'], 'image/png'), [192, 128]);
        assert.deepEqual(await imageSize(page, unpacked['Valley light-clean.jpg'], 'image/jpeg'), [192, 128]);
        await layout(page, viewport.width);
        await page.evaluate(() => scrollTo(0, 0));
        if (desktop && scheme === 'dark') {
          await page.evaluate(() => scrollTo(0, document.querySelector('.image-ingest').getBoundingClientRect().top + scrollY));
          await screenshot(page, 'image-metadata-cleaned-desktop.png');
        }

        await page.locator('[data-image-files]').setInputFiles([
          { name: 'sample.webp', mimeType: 'image/webp', buffer: simpleWebp },
          { name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('not an image') },
        ]);
        await page.getByRole('button', { name: 'sample.webp' }).waitFor();
        assert.match(await page.locator('[data-status]').innerText(), /invalid\.png/);
        await page.waitForFunction(() => document.querySelector('.image-summary img')?.naturalWidth === 16);
        await page.getByRole('button', { name: 'Clean images' }).click();
        const webp = await downloaded(page, page.getByRole('button', { name: 'Download clean copy of sample.webp' }));
        assert.deepEqual(webp.bytes, simpleWebp);
        await page.getByRole('button', { name: 'Clear queue' }).click();
        assert.ok(await page.locator('[data-image-workbench]').isHidden());
        const transfer = await page.evaluateHandle(bytes => {
          const data = new DataTransfer();
          data.items.add(new File([Uint8Array.from(bytes)], 'dropped.webp', { type: 'image/webp' }));
          return data;
        }, [...simpleWebp]);
        await page.locator('[data-drop]').dispatchEvent('drop', { dataTransfer: transfer });
        await transfer.dispose();
        await page.getByRole('heading', { name: 'dropped.webp' }).waitFor();

        await page.goto(`${origin}/png-prompt-viewer/`);
        await page.getByRole('heading', { name: 'Prompt & workflow inspector' }).waitFor();
        await page.getByRole('button', { name: 'Sample PNG' }).click();
        assert.match(await page.locator('[data-inspector]').innerText(), /Seed\s+18742/);
        assert.match(await page.locator('[data-inspector]').innerText(), /Model\s+Demo SDXL/);
        await page.getByText('Negative prompt', { exact: true }).click();
        assert.match(await page.locator('[data-inspector]').innerText(), /text, glare, harsh contrast/);
        await page.getByText('ComfyUI workflow JSON', { exact: true }).click();
        assert.match(await page.locator('[data-inspector]').innerText(), /CLIPTextEncode/);
        const png = await downloaded(page, page.getByRole('button', { name: 'Strip Prompt & Download Clean PNG' }));
        assert.equal(png.name, 'Mountain dusk-clean.png');
        assert.deepEqual(await imageSize(page, png.bytes, 'image/png'), [192, 128]);
        await layout(page, viewport.width);
        await page.evaluate(() => scrollTo(0, 0));
        if (desktop && scheme === 'light') await screenshot(page, 'png-prompt-viewer-desktop.png');

        await page.goto(`${origin}/remove-c2pa/`);
        await page.getByRole('button', { name: 'Sample JPEG' }).click();
        assert.ok(await page.getByRole('radio', { name: 'AI & C2PA Only' }).isChecked());
        assert.match(await page.getByLabel('Detected image metadata signals').innerText(), /C2PA Content Credentials/);
        await page.getByRole('button', { name: 'Clean images' }).click();
        const c2paClean = await downloaded(page, page.getByRole('button', { name: 'Download clean copy of Valley light.jpg' }));
        assert.deepEqual(await imageSize(page, c2paClean.bytes, 'image/jpeg'), [192, 128]);
        await page.locator('[data-image-files]').setInputFiles({ name: c2paClean.name, mimeType: 'image/jpeg', buffer: c2paClean.bytes });
        await page.getByRole('heading', { name: c2paClean.name }).waitFor();
        assert.equal(await page.getByLabel('Detected image metadata signals').innerText(), 'EXIF GPS');
        await page.locator('[data-theme-toggle]').click();
        assert.equal(await page.locator('html').getAttribute('data-theme'), scheme === 'light' ? 'dark' : 'light');
        await page.reload();
        assert.equal(await page.locator('html').getAttribute('data-theme'), scheme === 'light' ? 'dark' : 'light');
        await layout(page, viewport.width);
        results.push(`${viewport.width}×${viewport.height} ${scheme}`);
      } finally {
        await context.close();
      }
    }
  }

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    const page = await context.newPage();
    observe(page);
    for (const path of ['/', '/remove-ai-metadata/', '/png-prompt-viewer/', '/remove-c2pa/']) {
      await page.goto(origin + path);
      await layout(page, 1280);
    }
  } finally {
    await context.close();
  }
} finally {
  await browser.close();
}
assert.deepEqual(observed, { consoleErrors: [], failedSameOrigin: [], nonGet: [], externalImageRequests: [] });
console.log(JSON.stringify({ results, desktopHeaderAt1280: 'pass', ...observed }, null, 2));
