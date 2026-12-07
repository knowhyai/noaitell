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

it('publishes eight guides linked from both the directory and their relevant tools', () => {
  expect(guides).toHaveLength(8);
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
    expect(words).toBeGreaterThanOrEqual(1000);
    expect(words).toBeLessThanOrEqual(1600);
    expect(audit.words).toBeGreaterThanOrEqual(900);
    expect(audit.score, JSON.stringify(matchSummary)).toBeLessThan(15);
    expect(expanded.matches.filter(match => ['transition', 'vocabulary', 'chinese'].includes(match.category))).toEqual([]);
    expect(cadence.sentenceCount).toBeGreaterThan(20);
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
    expect(general.audit.counts.structural).toBeGreaterThan(technical.audit.counts.structural);
    expect(technical.audit.naturalness).toHaveLength(5);
    const prompt = execFileSync(process.execPath, ['noaitell.mjs', 'audit', '-', '--prompt', '--register', 'technical'],
      { cwd: isolated, input: chinese, encoding: 'utf8' });
    expect(prompt).toContain('第二轮');
    expect(prompt).toContain(JSON.stringify(chinese));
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

it('keeps the four production payment and policy pages byte-for-byte equal to the approved baseline', async () => {
  const { createHash } = await import('node:crypto');
  const baseline = {
    pricing: '63ca90eda5750b9d7973bdd42a2fd7e81a49405a06ccc9da77997486ba261c31',
    refund: '0c5ff46cd26ac188734f1dfcd1a82242519673b683b753f9a9f0c27f7a1ab61d',
    terms: '56d883afb7f085184ddb53f9f1ec017fc13c69d4884a8cd25843fd402d308502',
    privacy: '5f909dceab44239e8347b1283c8782368dca6bfd3b70c16ce1a35cdc6184b445',
  };
  for (const [slug, digest] of Object.entries(baseline)) {
    expect(createHash('sha256').update(built(slug)).digest('hex'), slug).toBe(digest);
  }
});

// SHA-256 of the approved files at origin/main (7a84e6b).
it('preserves Waffo, D1, ads.txt and AdSense assets byte-for-byte', async () => {
  const { createHash } = await import('node:crypto');
  const baseline = {
    'pricing/index.html': 'b08a4df0d10bf2d7b003a71f403d1277d64d88d0484f68496e9e14c4b447b29b',
    'refund/index.html': 'd89f549f9976c9f3576d89a92e2df5fe40f404d96fd0ea2e931f9ab9b596bb5b',
    'terms/index.html': '17d7408e96cfe268953df47e1e7edfbadd6a256e5857915271234979085b79d5',
    'privacy/index.html': '824379a66b95dfde00273044cabfd254fa6b9ce369fa84170dd3ebe09e27aae1',
    'content/pages/pricing.json': 'e594fde7028dcb148dd2a123664c785a8f63ff330d831a489985dcfeb2c86604',
    'content/pages/refund.json': 'e1fcac1ea2f227a44ead030e841c21f17e46b1d81e55da1770c91291d3c1ca4d',
    'content/pages/terms.json': '02ce5340f2ade39a45c3e912a3cfd4e2c6394c08620ce88f3bfad93dcab209a6',
    'content/pages/privacy.json': '8e815a9b95528db03053fb0693e86e7a134cea5c0b8941e1844e74ef4807dc51',
    'public/ads.txt': '12c6a5786aee791c469fc66a85cf7b5db8f91d47e54dc9be3370fababc081584',
    'public/.well-known/waffo-verify.txt': '862e3582ad6943210790e94cd377d10bde3ad5ea5d1326dc0c15c258c25b7901',
    'vite.config.ts': '55390b24949bf47bdf7e2dafa1fd66e1718d57915f874591c2ef675837df3c9e',
    'src/ads.ts': 'e6bd39d716acffe1ae38530aa9db8eb126dd2e7aafcd6aca00cbd75d269307b1',
    'src/site.ts': 'e5b238ae8969b1c6dfe4452f9fc545508cad68169f48f26300b8bc8b52dda53d',
    'scripts/consent.mjs': '66818c2d80a626bcc9297004c5c9313c6b4e334eb4e89175e8bade00330923fd',
    'scripts/analytics.mjs': '41214347ec48c6a410ab8a6e8da3d086233ad7897c934ed87cdb2670f977621d',
    'functions/api/waffo/checkout.ts': 'a1f77d552ebac8326001b511bc5529ab86cf6ffe7f9d1c3c8e0a0179265d97df',
    'functions/api/waffo/webhook.ts': 'f54bb939dcdc2d92dc25aebdcfd2ed2d5ba349bd807581858a8c4b38de5437be',
    'functions/lib/events.ts': '58a359f382e2ecebc74587bc95d2872aebbbb3bfa8792dbbb55becff4e075a46',
    'functions/lib/platform.ts': '87f5860c663c418ceb0b88c505014ff2dadd6401b19576a91bf609bd4fd9cd0e',
    'functions/lib/waffo.ts': 'd486e61a7aacf1a7171e05bfc0c4b13ab51306415fb27d8f41e6b2ae4a06791f',
    'migrations/0001_payments.sql': 'e1d3e1b52e71a7a53f489ed720ba51cde7827e0a338a93bfc4af756ed7155edd',
    'wrangler.toml': 'a519dd8ecd0d1b2b5adce82e114d76386e2c8b31a867191309d05fdd5cdfb492',
    'public/_routes.json': '98f50ccac93217d28e39389d5aafa11d38ccd65d64c83223a462906517808068',
  };
  for (const [path, digest] of Object.entries(baseline)) {
    expect(createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex'), path).toBe(digest);
  }
  expect(readFileSync(resolve(root, 'dist/ads.txt'))).toEqual(readFileSync(resolve(root, 'public/ads.txt')));
  const siteAsset = /<script type="module" crossorigin src="(\/assets\/site-[^"]+\.js)"/.exec(built('privacy'))?.[1];
  expect(siteAsset).toBeDefined();
  expect(createHash('sha256').update(readFileSync(resolve(root, 'dist', '.' + siteAsset))).digest('hex'))
    .toBe('b5292f8d8fc1683c3f9ce2987b58335e78bac4eab0c99822191a72d25bd545de');
});
