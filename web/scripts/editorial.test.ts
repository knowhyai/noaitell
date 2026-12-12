import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';
import { auditAiTells } from '../src/lib/ai-tell-engine';
import { analyzeReadabilityCadence } from '../src/lib/cadence-analyzer';
import { demoPng, encode } from '../src/lib/image-demos';
import { BASE_URL, pages, pathFor, root } from './pages.mjs';

const guides = pages.filter(page => page.editorial);
const built = (slug: string) => readFileSync(resolve(root, 'dist', slug, 'index.html'), 'utf8');
const skillRoot = resolve(root, '../skills/noaitell');

it('publishes ten guides linked from both the directory and their relevant tools', () => {
  expect(guides).toHaveLength(10);
  const hub = new JSDOM(built('guides'));
  try {
    for (const page of guides) {
      expect(hub.window.document.querySelector(`.editorial-card[href="${pathFor(page)}"]`)).not.toBeNull();
    }
  } finally {
    hub.window.close();
  }
});

it.each(guides.map(guide => [guide.slug as string, guide] as const))('%s clears the editorial dogfood and structured data checks', (slug, guide) => {
  const dom = new JSDOM(built(slug));
  try {
    const { document } = dom.window;
    const body = document.querySelector('.guide-prose')!;
    const content = (selector: string, parent: ParentNode = body) =>
      [...parent.querySelectorAll(selector)].map(node => node.textContent!.trim()).filter(Boolean).join('\n\n');
    // Score the published prose including its headings, table cells and FAQ copy.
    // Fenced commands are executable examples, so they do not contribute to word count.
    const prose = content('h2, h3, p, li, caption, th, td');
    const text = prose + '\n\n' + content('summary, p', document.querySelector('.guide-column .faq')!);
    const audit = auditAiTells(text, 'en');
    const expanded = auditAiTells(text, 'en', true);
    const cadence = analyzeReadabilityCadence(text, 'en');
    const words = [...new Intl.Segmenter('en', { granularity: 'word' }).segment(prose)].filter(word => word.isWordLike).length;
    const matchSummary = audit.matches.map(({ text, label }) => [text, label]);
    console.info(slug, { words, scoredWords: audit.words, score: audit.score, expanded: expanded.score, burstiness: cadence.burstiness });
    const shortGuide = slug.startsWith('guides/personal-voice');
    if (shortGuide) {
      expect(document.documentElement.lang).toBe(guide.articleLanguage);
      expect(body.querySelectorAll('tbody tr')).toHaveLength(3);
      expect(body.querySelectorAll('ol li')).toHaveLength(3);
    }
    expect(words).toBeGreaterThanOrEqual(shortGuide ? 130 : 1000);
    expect(words).toBeLessThanOrEqual(1600);
    expect(audit.words).toBeGreaterThanOrEqual(shortGuide ? 100 : 900);
    expect(audit.score, JSON.stringify(matchSummary)).toBeLessThan(15);
    expect(expanded.matches.filter(match => ['transition', 'vocabulary', 'chinese'].includes(match.category))).toEqual([]);
    expect(cadence.sentenceCount).toBeGreaterThan(shortGuide ? 8 : 20);
    expect(cadence.burstiness).toBeGreaterThan(0);
    expect(body.querySelector('table caption')).not.toBeNull();
    expect(document.querySelector(`a[href="${guide.toolLink.href}"]`)).not.toBeNull();
    for (const link of body.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      expect(link.getAttribute('href')).toMatch(/^\/(?!\/)/);
    }
    const schemas = [...document.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent!));
    const article = schemas.find(schema => schema['@type'] === 'Article');
    expect(article).toMatchObject({
      headline: document.querySelector('h1')!.textContent, url: BASE_URL + pathFor(guide),
      mainEntityOfPage: { '@id': BASE_URL + pathFor(guide) },
      author: { '@type': 'Organization', name: 'NoAITell' },
    });
    const faq = schemas.find(schema => schema['@type'] === 'FAQPage');
    expect(faq.mainEntity.length).toBeGreaterThanOrEqual(3);
    for (const [index, node] of [...document.querySelectorAll('.guide-column .faq-card')].entries()) {
      expect(node.querySelector('summary')?.firstChild?.textContent).toBe(faq.mainEntity[index].name);
      expect(node.querySelector('p')?.textContent).toBe(faq.mainEntity[index].acceptedAnswer.text);
    }
  } finally {
    dom.window.close();
  }
});

it('exposes a valid standard skill with its executable beside the skill instructions', () => {
  const markdown = readFileSync(resolve(skillRoot, 'SKILL.md'), 'utf8');
  // The frontmatter uses YAML plain and JSON-compatible quoted scalar values.
  const fields = markdown.match(/^---\nname: ([a-z][a-z-]*)\ndescription: ("[^\n]+")\n---\n/);
  expect(fields?.[1]).toBe('noaitell');
  expect(JSON.parse(fields![2]).length).toBeLessThanOrEqual(1024);
  expect(markdown.split('\n').length).toBeGreaterThanOrEqual(120);
  expect(markdown.split('\n').length).toBeLessThanOrEqual(160);
  for (const section of ['Voice Matching', 'Review a local PR and README', 'Write a reviewed derivative']) {
    expect(markdown).toContain('### ' + section);
  }
  for (const guide of ['en-editorial', 'zh-editorial', 'tech-pr']) {
    expect(readFileSync(resolve(skillRoot, 'references', guide + '.md'), 'utf8').trim()).toMatch(/^# /);
    expect(markdown).toContain(`(references/${guide}.md)`);
  }
  expect(built('skill')).toContain('npx skills add knowhyai/noaitell');
  expect(built('skill')).toContain('href="/noaitell-chrome.zip"');
  const archive = unzipSync(readFileSync(resolve(root, 'dist/noaitell-chrome.zip')));
  expect(JSON.parse(new TextDecoder().decode(archive['manifest.json'])).manifest_version).toBe(3);
  expect(archive['popup.js']).toEqual(new Uint8Array(readFileSync(resolve(root, '../extension/popup.js'))));
});

it('runs the bundled skill in isolation on text, stdin, DOCX and PNG', () => {
  const isolated = mkdtempSync(resolve(tmpdir(), 'noaitell-skill-'));
  try {
    writeFileSync(resolve(isolated, 'noaitell.mjs'), readFileSync(resolve(skillRoot, 'noaitell.mjs')));
    const run = (args: string[], input?: string) => JSON.parse(execFileSync(process.execPath, ['noaitell.mjs', ...args], { cwd: isolated, input, encoding: 'utf8' }));
    const put = (path: string, value: Uint8Array | string) => writeFileSync(resolve(isolated, path), value);
    const get = (path: string) => readFileSync(resolve(isolated, path));
    const source = '# Release\n\nA local ex\u200bport.\n';
    put('draft.md', source);
    put('draft.txt', source);
    const chinese = '先停止服务，再更新配置。真正重要的是保留回滚路径。';
    const general = run(['audit', '-', '--register', 'general'], chinese);
    const technical = run(['audit', '-', '--register', 'technical'], chinese);
    expect(general.audit.matches.some(({ ruleId }: { ruleId: string }) => ruleId === 'zh-steps')).toBe(false);
    expect(general.audit.preservedNotes).toContain('保留表达实际次序的词语。');
    expect(technical.audit.naturalness).toHaveLength(5);
    const prompt = execFileSync(process.execPath, ['noaitell.mjs', 'audit', '-', '--prompt', '--register', 'technical'],
      { cwd: isolated, input: chinese, encoding: 'utf8' });
    expect(prompt).toContain('第二轮');
    expect(prompt).toContain(JSON.stringify(chinese));
    const deeper = run(['audit', '-', '--register', 'postmortem', '--mode', 'deep', '--zh-variant', 'zh-Hant'],
      '新流程顯著提升效率。新設定大幅優化交接體驗。');
    expect(deeper.audit).toMatchObject({ mode: 'deep', zhVariant: 'zh-Hant', register: 'postmortem', authorGaps: [expect.any(Object)] });
    const reference = 'Hold on. Then pull the first latch. Then check the door.';
    put('sample.md', reference);
    const voice = run(['voice-card', 'sample.md', '--locale', 'en', '--ban', 'stock phrase']);
    expect(voice.voiceCard.preferredTransitions).toEqual([{ text: 'then', count: 2 }]);
    expect(voice.banList).toContain('stock phrase');
    expect(voice.portablePromptBlock).not.toContain(reference);
    expect(() => run(['audit', 'draft.md', '--register', 'invalid'])).toThrow();
    expect(run(['audit', 'draft.md'])).toEqual(run(['audit', '-'], source));
    expect(run(['audit', 'draft.txt']).audit.counts.invisible).toBe(1);
    run(['clean', 'draft.md', 'clean.md']);
    expect(get('clean.md').toString()).toBe(source.replace('\u200b', ''));
    expect(get('draft.md').toString()).toBe(source);

    const part = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>ex\u200b</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>port</w:t></w:r></w:p></w:body></w:document>';
    put('draft.docx', zipSync({ 'word/document.xml': encode(part), '[Content_Types].xml': encode('<Types/>'), 'word/styles.xml': encode('<Styles/>') }));
    expect(run(['audit', 'draft.docx']).audit.counts.invisible).toBe(1);
    run(['clean', 'draft.docx', 'clean.docx']);
    run(['clean', 'draft.docx', 'second.docx']);
    expect(get('clean.docx')).toEqual(get('second.docx'));
    const cleaned = unzipSync(get('clean.docx'));
    expect(new TextDecoder().decode(cleaned['word/document.xml'])).toBe(part.replace('\u200b', ''));
    expect(cleaned['word/styles.xml']).toEqual(encode('<Styles/>'));

    put('sample.png', demoPng());
    expect(run(['image-inspect', 'sample.png']).signals).toContain('AI Prompt Found');
    const image = run(['image-strip', 'ai-c2pa', 'sample.png', 'clean.png']);
    expect(image.after.signals).not.toContain('AI Prompt Found');
    expect(image.after.width).toBe(image.before.width);
    const originalCopy = get('clean.png');
    expect(() => execFileSync(process.execPath, ['noaitell.mjs', 'image-strip', 'all', 'sample.png', 'clean.png'],
      { cwd: isolated, stdio: 'pipe' })).toThrow();
    expect(get('clean.png')).toEqual(originalCopy);
  } finally {
    rmSync(isolated, { recursive: true, force: true });
  }
});

const trustFooter = /<nav class="footer-links" aria-label="About and policies">(?:<a [^>]+>[^<]+<\/a>){3}<\/nav>/;
const restoreAnchor = '<div id="restore"></div>';
const advertisingDisclosure = /\n<section id="advertising-cookies">[\s\S]*?<\/section>/;
const socialCard = '<meta property="og:image" content="https://noaitell.com/og-image.png">'
  + '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">'
  + '<meta name="twitter:card" content="summary_large_image">'
  + '<meta name="twitter:image" content="https://noaitell.com/og-image.png">';

function reviewedHtml(html: string) {
  const headEnd = html.indexOf('</head>');
  const head = html.slice(0, headEnd).replace(socialCard, '<meta name="twitter:card" content="summary">');
  const body = html.slice(headEnd).replace(trustFooter, '').replace(restoreAnchor, '').replace(advertisingDisclosure, '');
  return (head + body)
    .replace(/\n\s*<style data-keyboard-focus="">[^<]*<\/style>\n/, '')
    .replace(/\/assets\/site-[\w-]+\.js/, '/assets/site-Cl6IBZeO.js')
    .replace(/\/assets\/site-[\w-]+\.css/, '/assets/site-0SHU6i0b.css')
    .replaceAll('2,000 words', '500 words');
}

it('keeps the reviewed Live-payment HTML byte-for-byte outside the approved edits', async () => {
  const { createHash } = await import('node:crypto');
  // Normalize the R10 keyboard outline, free allowance and hashed asset paths.
  // The reviewed checkout, payment and policy markup retains its original digests.
  const baseline = {
    pricing: '8209a0ad2b69954d8c793e07ee481deb7da214e6b08238fb6791d699c35ea8a0',
    refund: 'd544c52273f3860a8ce729f6707fc94e3b289e976ac7afd40bb3b05c0ccefe70',
    terms: '75d66e1dd756d0444b9bffe2625bd17bcaa454a057b685f84746f8afff5301da',
    privacy: '280e31df6611d2f779de3494475ea4fdeb9a807de11fc7cfe256e57773d7a966',
  };
  for (const [slug, digest] of Object.entries(baseline)) {
    expect(createHash('sha256').update(reviewedHtml(built(slug))).digest('hex'), slug).toBe(digest);
  }
});

// The Live upgrade refreshes payment files only. Ads, Waffo verification, routes and 0001 retain their baseline digests.
it('preserves Waffo, D1, ads.txt and AdSense assets byte-for-byte', async () => {
  const { createHash } = await import('node:crypto');
  const baseline = {
    'pricing/index.html': '4ff0d26848aea3003795c3c20be6d201e458632d6770ce4b88b7fc444349c8e6',
    'refund/index.html': 'd8a6e8d8867173c1d8c9b02062e08afd78b3c164b4d53f4a5cbf9e41b02614de',
    'terms/index.html': '5c4facc214797481111f486594daf319d48dba2a118b4d93ab41088371aa3b7d',
    'privacy/index.html': '82f835e1aba042f1f8229394d92738e696186a9da285921ccf6ad65fdda4fd53',
    'content/pages/pricing.json': '85b35ff2b0f72eaa578337d7579905fb6b16d76b67d4247c86bd2159d681b845',
    'content/pages/refund.json': '83e6918c5dbcf35506953d220a1f168cbd520100afe439dc537c8add9d73c6f0',
    'content/pages/terms.json': '3b32c5255c4a6ce473b0e39922d759037ada9bcfc74eaad22839eec7dd32b0f6',
    'content/pages/privacy.json': 'b55587c583cd875bab4f3bda7eb357693492a4be6f8b105c70890480d07465f0',
    'public/ads.txt': '12c6a5786aee791c469fc66a85cf7b5db8f91d47e54dc9be3370fababc081584',
    'public/.well-known/waffo-verify.txt': '862e3582ad6943210790e94cd377d10bde3ad5ea5d1326dc0c15c258c25b7901',
    'src/ads.ts': 'e6bd39d716acffe1ae38530aa9db8eb126dd2e7aafcd6aca00cbd75d269307b1',
    'src/site.ts': '4e76d46dd15fbbec4943ef9282626dca9201f45d114504216d14c4c601e06853',
    'scripts/consent.mjs': '66818c2d80a626bcc9297004c5c9313c6b4e334eb4e89175e8bade00330923fd',
    'scripts/analytics.mjs': '41214347ec48c6a410ab8a6e8da3d086233ad7897c934ed87cdb2670f977621d',
    'functions/api/waffo/access.ts': '260a7d05f66c3d689ea710405161151ea712ce8566a5284e60fb45d2a822d868',
    'functions/api/waffo/restore.ts': 'f93b7345eee08c46a30f7790d6d1abacec3ba30837754af34f8907d31fc9af0f',
    'functions/api/waffo/checkout.ts': '340bd07c40ec530117bad555b87c1b499cf180deffc729e90b4fb5f17e7b1487',
    'functions/api/waffo/webhook.ts': 'b9f78c30d50b08a169f3512c6a41d053fcb31d297ba74d2cc36f26ad8f9ba4f0',
    'functions/lib/events.ts': '3c94ed8447cf27033d4705ac9d46ea4137461a75fb551fca42137f7ffcbab680',
    'functions/lib/platform.ts': '0179dcb29ffa36caca33f39c2c08f9c795949992d750579a4dff395346cc919a',
    'functions/lib/waffo.ts': '296011fb433633661ea133a049e9d7de71f1df0bc9fd4dc46270357d31efd755',
    'migrations/0001_payments.sql': 'e1d3e1b52e71a7a53f489ed720ba51cde7827e0a338a93bfc4af756ed7155edd',
    'wrangler.toml': 'b3991ff0eb5fd535b3ceec545313ee2c50531422b9fa3ca3dc203d21321c1a5d',
    'public/_routes.json': '98f50ccac93217d28e39389d5aafa11d38ccd65d64c83223a462906517808068',
  };
  for (const [path, digest] of Object.entries(baseline)) {
    let source = readFileSync(resolve(root, path), 'utf8');
    if (path.endsWith('/index.html')) source = reviewedHtml(source);
    if (path === 'content/pages/pricing.json') source = source.replaceAll('2,000 words', '500 words').replace(String.raw`<div id=\"restore\"></div>`, '');
    if (path === 'src/site.ts') source = source
      .replace(', requestProAccess }', ' }')
      .replace("requestProAccess('DELETE')", "fetch('/api/waffo/access', { method: 'DELETE' })");
    if (path === 'content/pages/privacy.json') source = source.replace(/\\n<section id=\\"advertising-cookies\\">.*?<\/section>/, '');
    expect(createHash('sha256').update(source).digest('hex'), path).toBe(digest);
  }
  expect(readFileSync(resolve(root, 'dist/ads.txt'))).toEqual(readFileSync(resolve(root, 'public/ads.txt')));
  const siteAsset = /<script type="module" crossorigin src="(\/assets\/site-[^"]+\.js)"/.exec(built('privacy'))?.[1];
  expect(siteAsset).toBeDefined();
  expect(createHash('sha256').update(readFileSync(resolve(root, 'dist', '.' + siteAsset))).digest('hex'))
    .toBe('d6968ea2fb0cd4195bfc8c6af9d4b01d2d342c563654076324661572c078fa42');
});
