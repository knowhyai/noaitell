import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, relative, resolve } from 'node:path';
import { expect, it } from 'vitest';

// Whole-site consistency check over the production build: canonical URLs, internal links, the sitemap,
// redirects and structured data must all agree with each other and with the trailing-slash URL shape.
const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
const ORIGIN = 'https://noaitell.com';
const ROUTES = [
  '/guides/ai-slop-checklist-github-prs-readmes/',
  '/guides/ai-writing-tells-beyond-delve/',
  '/guides/clean-word-docx-without-breaking-styles/',
  '/guides/comfyui-stable-diffusion-png-metadata/',
  '/guides/fix-chatgpt-em-dashes-and-punctuation/',
  '/guides/metadata-vs-synthid-watermarks/',
  '/guides/personal-voice/',
  '/guides/personal-voice-zh/',
  '/guides/remove-c2pa-content-credentials/',
  '/guides/zero-width-spaces-in-ai-text/',
  '/guides/',
  '/skill/',
  '/integrations/', '/integrations/chatgpt/', '/integrations/chrome-extension/', '/integrations/claude-code/', '/integrations/codex/',
  '/integrations/cursor/', '/integrations/mcp/', '/integrations/vscode/',
  '/vs/', '/vs/noaitell-vs-exiftool/', '/vs/noaitell-vs-watermarks-remover/',
  '/about/', '/contact/', '/acceptable-use/',
  '/', '/ai-tell-checker/', '/ai-text-watermark-remover/', '/ai-watermark-checker/', '/chatgpt-watermark/', '/claude-watermark/', '/gemini-ai-watermark/', '/grok-watermark/', '/invisible-character-remover/', '/markdown-cleaner/', '/mcp/', '/png-prompt-viewer/', '/pricing/', '/privacy/', '/refund/', '/remove-ai-metadata/', '/remove-ai-watermark-from-text/', '/remove-c2pa/', '/remove-em-dashes/', '/synthid-detector/', '/terms/', '/textgrain/'];
/** A canonical route: slash-separated lower-case words, each followed by a slash. */
const CANONICAL_PATH = /^\/(?:[a-z0-9-]+\/)*$/;

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(resolve(dir, entry.name)) : [resolve(dir, entry.name)]);
const read = (file: string) => readFileSync(file, 'utf8');
const routeOf = (file: string) => '/' + relative(dist, file).replace(/\\/g, '/').replace(/index\.html$/, '');
const name = (file: string) => relative(dist, file);
const links = (html: string) => [...html.matchAll(/\b(?:href|src)="([^"]*)"/g)].map(m => m[1]!);
const unescape = (text: string) => text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
/** The dist file an internal link must resolve to; 'external' for anything off-site. */
function targetOf(href: string, file: string): string | 'external' {
  let url: URL;
  try { url = new URL(href, ORIGIN + routeOf(file)); } catch { return 'external'; }
  if (url.origin !== ORIGIN) return 'external';
  return resolve(dist, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
}

// The access frame is an internal runtime asset with no public landing route.
const htmlFiles = walk(dist).filter(file => file.endsWith('.html') && !file.endsWith('/local-access.html'));
const pages = htmlFiles.filter(file => !file.endsWith('404.html'));
const textFiles = walk(dist).filter(file => /\.(html|xml|txt|json|svg)$/.test(file) || !extname(file));

it('builds the 46 canonical routes and a 404 page', () => {
  expect(pages.map(routeOf).sort()).toEqual([...ROUTES].sort());
  expect(htmlFiles.map(routeOf)).toContain('/404.html');
});

it('ships a 1200×630 PNG and exactly one matching social card on every HTML page', () => {
  const image = readFileSync(resolve(dist, 'og-image.png'));
  expect(image.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(image.toString('ascii', 12, 16)).toBe('IHDR');
  expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 630]);

  const tags = [
    ['property="og:image"', ORIGIN + '/og-image.png'],
    ['property="og:image:width"', '1200'],
    ['property="og:image:height"', '630'],
    ['name="twitter:card"', 'summary_large_image'],
    ['name="twitter:image"', ORIGIN + '/og-image.png'],
  ];
  for (const file of htmlFiles) {
    const html = read(file);
    for (const [attribute, content] of tags) {
      expect(html.match(new RegExp(`<meta ${attribute}[^>]*>`, 'g')), name(file))
        .toEqual([`<meta ${attribute} content="${content}">`]);
    }
  }
});

it('describes the browser-local AI text cleaner and identifies the site and its publisher on the homepage', () => {
  const html = read(resolve(dist, 'index.html'));
  const description = html.match(/<meta name="description" content="([^"]+)">/)?.[1] ?? '';
  expect(description).toMatch(/AI text cleaner/);
  expect(description).toContain('browser-local');
  expect(description.length).toBeGreaterThanOrEqual(115);
  expect(description.length).toBeLessThanOrEqual(150);

  const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .map(match => JSON.parse(match[1]!));
  const identities = schemas.filter(schema => ['WebSite', 'Organization'].includes(schema['@type']));
  expect(identities).toHaveLength(2);
  expect(identities).toEqual(expect.arrayContaining([
    expect.objectContaining({
      '@type': 'WebSite', name: 'NoAITell', url: ORIGIN,
      publisher: { '@id': ORIGIN + '/#organization' },
    }),
    expect.objectContaining({
      '@type': 'Organization', '@id': ORIGIN + '/#organization', name: 'NoAITell',
      url: ORIGIN, sameAs: ['https://github.com/knowhyai/noaitell'],
    }),
  ]));
});

it('allows the named AI crawlers and points them to llms.txt', () => {
  const robots = read(resolve(dist, 'robots.txt'));
  const allowed = robots.split(/\n\s*\n/).filter(group => /^Allow: \/$/m.test(group))
    .flatMap(group => [...group.matchAll(/^User-agent: (.+)$/gm)].map(match => match[1]));
  expect(allowed).toEqual(expect.arrayContaining([
    '*', 'OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'PerplexityBot',
    'ClaudeBot', 'Google-Extended', 'Applebot-Extended',
  ]));
  expect(robots).toMatch(/^#.*https:\/\/noaitell\.com\/llms\.txt$/m);
});

it('serves the exact IndexNow key and preserves the approved ads.txt bytes', () => {
  const key = 'e4c8a1f3b7d24906a5e1c3f8b2d47609';
  expect(readFileSync(resolve(dist, `${key}.txt`))).toEqual(Buffer.from(key));
  // Approved ads.txt from the trust-page baseline in PR #14.
  const ads = createHash('sha256').update(readFileSync(resolve(dist, 'ads.txt'))).digest('hex');
  expect(ads).toBe('12c6a5786aee791c469fc66a85cf7b5db8f91d47e54dc9be3370fababc081584');
});

it.each(pages.map(file => [routeOf(file), file] as [string, string]))('%s: declares exactly one canonical and one og:url, both its own trailing-slash address', (_route, file) => {
  const html = read(file), expected = ORIGIN + routeOf(file);
  expect(html.match(/<link rel="canonical" href="([^"]+)">/g)).toEqual([`<link rel="canonical" href="${expected}">`]);
  expect(html.match(/<meta property="og:url" content="([^"]+)">/g)).toEqual([`<meta property="og:url" content="${expected}">`]);
  expect(html).toContain('<meta property="og:type" content="website">');
});

it.each(htmlFiles.map(file => [routeOf(file), file] as [string, string]))('%s: every internal link and asset uses the canonical trailing-slash shape and resolves to a built file', (_route, file) => {
  const internal = links(read(file)).filter(href => targetOf(href, file) !== 'external');
  expect(internal.length).toBeGreaterThanOrEqual(file.endsWith('404.html') ? 2 : 10);
  for (const href of internal) {
    if (/^https?:\/\//.test(href)) expect(href, 'absolute self-reference').toMatch(/^https:\/\/noaitell\.com\/(?:[a-z0-9-]+\/)*(?:[#].*)?$/);
    const path = new URL(href, ORIGIN).pathname;
    // Directory routes end with a slash; only real files may carry an extension.
    if (!extname(path)) expect(path, `link ${href}`).toMatch(CANONICAL_PATH);
    expect(existsSync(targetOf(href, file) as string), `dead link ${href} in ${name(file)}`).toBe(true);
  }
});

it('never ships a pages.dev address or a plain-http self-link', () => {
  expect(textFiles.length).toBeGreaterThan(20);
  for (const file of textFiles) {
    expect(read(file), name(file)).not.toContain('pages.dev');
    expect(read(file), name(file)).not.toMatch(/http:\/\/noaitell\.com/);
  }
});

it('lists every page exactly once in the sitemap, in canonical form, and nothing else', () => {
  const locs = [...read(resolve(dist, 'sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]!);
  expect(new Set(locs).size).toBe(locs.length);
  expect(locs.sort()).toEqual(ROUTES.map(route => ORIGIN + route).sort());
  for (const loc of locs) expect(new URL(loc).pathname).toMatch(CANONICAL_PATH);
  expect(read(resolve(dist, 'robots.txt'))).toContain('Sitemap: https://noaitell.com/sitemap.xml');
});

it('points redirects and llms.txt at the same canonical routes', () => {
  const routes = pages.map(routeOf);
  const redirects = read(resolve(dist, '_redirects')).split('\n').filter(line => line.trim()).map(line => line.split(/\s+/));
  expect(redirects.length).toBeGreaterThanOrEqual(4);
  for (const [from, to, status] of redirects) {
    expect(status).toBe('301');
    expect(from).toMatch(/^\/(?:[a-z0-9-]+\/?)?$/);
    expect(to).toMatch(CANONICAL_PATH);
    expect(routes).toContain(to);
    expect(routes, 'a redirect source must not also be a built page').not.toContain(from);
    expect(routes).not.toContain(from + '/');
  }
  const llms = read(resolve(dist, 'llms.txt'));
  const urls = [...new Set([...llms.matchAll(/https:\/\/noaitell\.com[^\s)`]*/g)].map(m => m[0]))].filter(url => !url.endsWith('sitemap.xml'));
  expect(urls.sort()).toEqual(ROUTES.map(route => ORIGIN + route).sort());
});

it.each(pages.map(file => [routeOf(file), file] as [string, string]))('%s: ships valid, complete JSON-LD that matches the visible page', (_route, file) => {
  const html = read(file);
  const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m => JSON.parse(m[1]!));
  for (const schema of schemas) {
    expect(schema['@context']).toBe('https://schema.org');
    expect(typeof schema['@type']).toBe('string');
  }
  // Every page that embeds the cleaner describes it as software; the policy and pricing pages do not.
  const growth = /^\/(?:integrations|vs)\//.test(routeOf(file));
  const application = schemas.filter(s => s['@type'] === 'SoftwareApplication');
  if (growth || html.includes('id="app"') || html.includes('data-image-studio')) {
    expect(application).toHaveLength(1);
    for (const key of ['name', 'url', 'applicationCategory', 'operatingSystem', 'browserRequirements', 'description']) expect(application[0][key], key).toBeTruthy();
    expect(application[0].url).toBe(ORIGIN + (growth ? '/' : routeOf(file)));
    expect(application[0].applicationCategory).toBe('UtilitiesApplication');
    expect(application[0].offers).toMatchObject({ '@type': 'Offer', price: '0', priceCurrency: 'USD' });
    expect(application[0].publisher).toMatchObject({ '@type': 'Organization', name: 'NoAITell', url: ORIGIN + '/' });
  } else expect(application).toHaveLength(0);
  // FAQ rich results need one Question per visible accordion entry, each with an acceptedAnswer text.
  const faq = schemas.filter(s => s['@type'] === 'FAQPage');
  const visible = [...html.matchAll(/<details class="faq-card"><summary>(.*?)<span class="faq-icon"/gs)].map(m => unescape(m[1]!));
  // Pages with content to describe carry structured data; a policy page without FAQs may carry none.
  expect(schemas.length > 0 || (!visible.length && !(html.includes('id="app"') || html.includes('data-image-studio')))).toBe(true);
  if (visible.length) {
    expect(faq).toHaveLength(1);
    expect(faq[0].mainEntity).toHaveLength(visible.length);
    for (const [index, question] of faq[0].mainEntity.entries()) {
      expect(question['@type']).toBe('Question');
      expect(question.name).toBe(visible[index]);
      expect(question.acceptedAnswer['@type']).toBe('Answer');
      expect(question.acceptedAnswer.text.length).toBeGreaterThan(20);
    }
  } else expect(faq).toHaveLength(0);
});

it('keeps the 404 page out of the index and pointing home', () => {
  const html = read(resolve(dist, '404.html'));
  expect(html).toContain('<meta name="robots" content="noindex">');
  expect(links(html)).toEqual(['/favicon.svg', '/']);
  expect(read(resolve(dist, 'favicon.svg'))).toContain('<svg');
});

it('keeps image routes free of the site ads bootstrap and blocks network connections', () => {
  for (const route of ['remove-ai-metadata', 'png-prompt-viewer', 'remove-c2pa']) {
    const html = read(resolve(dist, route, 'index.html'));
    expect(html).toContain('data-image-studio');
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("connect-src &#39;none&#39;");
    expect(html).not.toMatch(/<script[^>]*src="[^"]*\/site-[^"]+\.js"/);
    expect(html).toContain('does not remove pixel-level watermarks such as Google SynthID');
  }
  for (const file of textFiles) expect(read(file), name(file)).not.toMatch(/uidesignmd\.com|pixelartvfx\.com/i);
});
