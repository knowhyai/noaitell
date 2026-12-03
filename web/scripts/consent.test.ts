import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { CONSENT_INIT, CONSENT_REGIONS } from './consent.mjs';
import { pages, pathFor, root } from './pages.mjs';

const denied = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' };
it.each([false, true])('initializes all v2 defaults synchronously, including 32 regions, with GPC=%s', gpc => {
  const win = { dataLayer: [] as unknown[][] };
  runInNewContext(CONSENT_INIT, { window: win, navigator: { globalPrivacyControl: gpc } });
  const commands = win.dataLayer.map(item => Array.from(item));
  expect(commands[0].slice(0, 2)).toEqual(['consent', 'default']);
  expect(commands[0][2]).toMatchObject(denied);
  expect(commands[1][2]).toMatchObject({ ...denied, region: CONSENT_REGIONS });
  expect(CONSENT_REGIONS).toHaveLength(32);
  expect(new Set(CONSENT_REGIONS).size).toBe(32);
  expect(commands[2]).toEqual(['set', 'ads_data_redaction', true]);
  if (gpc) expect(commands[3]).toEqual(['consent', 'update', denied]);
  expect(JSON.stringify(commands)).not.toContain('granted');
});
it('ships the exact authorized ads.txt, independent footers and inline consent on every route', () => {
  expect(readFileSync(resolve(root, 'dist/ads.txt'), 'utf8')).toBe('google.com, pub-6985995128507886, DIRECT, f08c47fec0942fa0\n');
  for (const page of pages) {
    const html = readFileSync(resolve(root, 'dist', page.slug, 'index.html'), 'utf8');
    expect(html, pathFor(page)).toContain(CONSENT_INIT);
    expect(html.indexOf(CONSENT_INIT)).toBeLessThan(html.indexOf('</head>'));
    const footer = html.match(/<footer\b[^>]*>(.*?)<\/footer>/s)![1];
    expect(footer).toContain('NoAITell');
    expect(footer).not.toMatch(/https:\/\/(?:[^/]+\.)?knowhy\.net/);
    expect(html).not.toMatch(/<ins\b|class="ad-placement/);
  }
  const llms = readFileSync(resolve(root, 'dist/llms.txt'), 'utf8');
  expect(llms).not.toMatch(/https:\/\/(?:[^/]+\.)?knowhy\.net/);
  const privacy = readFileSync(resolve(root, 'dist/privacy/index.html'), 'utf8');
  for (const text of ['Google AdSense', 'https://adssettings.google.com/', 'https://www.aboutads.info/choices/', '100% locally', 'Global Privacy Control', 'noaitell:noads']) expect(privacy).toContain(text);
});
