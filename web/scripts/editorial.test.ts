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
  for (const section of ['Voice Matching', 'Review a local PR and README', 'Write a reviewed derivative']) {
    expect(markdown).toContain('## ' + section);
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
