import { growthPages } from '../content/growth.mjs';
import { articleSchema, editorialNavigation, guideDirectory, loadGuides } from "./editorial.mjs";
import { instantMarkup, instantType, mcpMarkup } from './workbench.mjs';
import { imageMarkup, imageTool, toolNavigation } from './image-workbench.mjs';
import { CONSENT_INIT } from "./consent.mjs";
import { readdirSync, readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
export const root = fileURLToPath(new URL('../', import.meta.url));
export const BASE_URL = 'https://noaitell.com';
const SOCIAL_IMAGE = `${BASE_URL}/og-image.png`;
const SOCIAL_CARD = `<meta property="og:image" content="${SOCIAL_IMAGE}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${SOCIAL_IMAGE}">`;

function renderHomeSchemas() {
 const organizationId = BASE_URL + "/#organization";
 const identity = { "@context": "https://schema.org", name: "NoAITell", url: BASE_URL };
 const schemas = [
  { ...identity, "@type": "WebSite", "@id": BASE_URL + "/#website", publisher: { "@id": organizationId } },
  { ...identity, "@type": "Organization", "@id": organizationId, sameAs: ["https://github.com/knowhyai/noaitell"] },
 ];
 return schemas.map(schema => `<script type="application/ld+json">${JSON.stringify(schema)}</script>`).join("");
}

export const watermarkTimelineSlugs = ['grok-watermark', 'textgrain'];

export function validateLocales(raw) {
  if (!Array.isArray(raw)) throw new Error('content/locales.json must contain an array of locale records');
  const seen = new Set();
  for (const record of raw) {
    for (const field of ['code', 'name', 'enabled', 'indexable', 'htmlLang']) {
      if (record?.[field] === undefined || record?.[field] === null || record?.[field] === '') throw new Error(`locale record is missing the "${field}" field`);
    }
    const { code, name, enabled, indexable, htmlLang } = record;
    if (typeof code !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(code)) throw new Error(`locale code "${code}" must be a lowercase url-safe string`);
    if (typeof name !== 'string') throw new Error(`locale "${code}" name must be a string`);
    if (typeof enabled !== 'boolean' || typeof indexable !== 'boolean') throw new Error(`locale "${code}" fields "enabled" and "indexable" must be booleans`);
    if (typeof htmlLang !== 'string') throw new Error(`locale "${code}" htmlLang must be a string`);
    if (seen.has(code)) throw new Error(`duplicate locale code "${code}" in content/locales.json`);
    seen.add(code);
  }
  if (!raw.some(l => l.code === 'en')) throw new Error('content/locales.json must define the "en" default locale');
  return raw;
}

export function loadLocales(webRoot = root) {
  return validateLocales(JSON.parse(readFileSync(resolve(webRoot, 'content/locales.json'), 'utf8')));
}

export function enabledLocales(definitions = loadLocales()) {
  return definitions.filter(l => l.enabled);
}

export function collectPages(webRoot = root, locales = enabledLocales(loadLocales(webRoot))) {
  const collected = [];
  for (const loc of locales) {
    const dir = loc.code === 'en' ? resolve(webRoot, 'content/pages') : resolve(webRoot, 'content/locales', loc.code);
    if (!existsSync(dir)) continue;
    if (loc.code === "en") collected.push(...loadGuides(webRoot).map(guide => ({ ...guide, locale: loc.code, localeConf: loc })));
    if (loc.code === 'en' && existsSync(resolve(webRoot, 'content/growth.mjs'))) collected.push(...growthPages.map(page => ({ ...page, locale: loc.code, localeConf: loc })));
    for (const file of readdirSync(dir).filter(n => n.endsWith('.json'))) {
      const page = JSON.parse(readFileSync(resolve(dir, file), 'utf8'));
      if (loc.code === 'en') {
        const localized = resolve(webRoot, 'content/locales/en', file);
        if (existsSync(localized)) Object.assign(page, JSON.parse(readFileSync(localized, 'utf8')));
      }
      if (page.slug === "guides" && page.editorialHub) page.body = guideDirectory(collected.filter(guide => guide.editorial));
      page.locale = loc.code;
      page.localeConf = loc;
      collected.push(page);
    }
  }
  return collected;
}

export function localePagePath(code = 'en', slug) {
  if (code === 'en') return slug ? `/${slug}/` : '/';
  return slug ? `/${code}/${slug}/` : `/${code}/`;
}
export const pathFor = p => localePagePath(p.locale ?? 'en', p.slug);
const pageKey = p => p.slug ?? '';

function indexableLocales(locales) {
  return locales.filter(l => l.indexable);
}

export function localeGroups(pages, locales) {
  const allowed = new Set(indexableLocales(locales).map(l => l.code));
  const groups = new Map();
  for (const p of pages) {
    if (!allowed.has(p.locale ?? 'en')) continue;
    const key = pageKey(p);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  return groups;
}

export function alternatesFor(p, groups) {
  const group = groups.get(pageKey(p));
  if (!group || group.length < 2) return [];
  const enEntry = group.find(q => (q.locale ?? 'en') === 'en');
  const list = [];
  if (enEntry) list.push({ hreflang: 'x-default', href: BASE_URL + pathFor(enEntry) });
  for (const q of group) list.push({ hreflang: q.localeConf.htmlLang, href: BASE_URL + pathFor(q) });
  return list;
}

export function renderLangSwitcher(p, locales, pages) {
  if (locales.length < 2) return '';
  const current = esc(p.localeConf?.htmlLang ?? 'en');
  const items = locales.map(loc => {
    const lang = esc(loc.htmlLang);
    const name = esc(loc.name);
    if ((p.locale ?? 'en') === loc.code) return `<span lang="${lang}" hreflang="${lang}" aria-current="true">${name}</span>`;
    const target = pages.find(q => q.locale === loc.code && pageKey(q) === pageKey(p));
    const href = esc(BASE_URL + (target ? pathFor(target) : localePagePath(loc.code)));
    return `<a lang="${lang}" hreflang="${lang}" href="${href}">${name}</a>`;
  }).join('<span aria-hidden="true"> · </span>');
  return `<nav class="lang-switcher" aria-label="Language">${items}</nav>`;
}

export function sitemapXml(pages, locales = localesOf(pages)) {
  const groups = localeGroups(pages, locales);
  const entries = pages.filter(p => p.localeConf?.indexable !== false).map(p => {
    const alternates = alternatesFor(p, groups);
    const links = alternates.map(a => `<xhtml:link rel="alternate" hreflang="${esc(a.hreflang)}" href="${esc(a.href)}"/>`).join('');
    return `<url><loc>${BASE_URL}${pathFor(p)}</loc>${links}</url>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${entries}</urlset>\n`;
}

function localesOf(pages) {
  return [...new Map(pages.map(p => [p.locale ?? 'en', p.localeConf]).filter(([, v]) => v)).values()];
}
const esc = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const THEME_INIT_SCRIPT = `<script>(function(){try{var t=localStorage.getItem('noaitell:theme');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;}else if(window.matchMedia&&window.matchMedia('(prefers-color-scheme:dark)').matches){document.documentElement.dataset.theme='dark';}}catch(e){}})()</script>`;
const THEME_TOGGLE_BTN = `<button type="button" class="theme-toggle" data-theme-toggle aria-label="Switch to dark theme" aria-pressed="false" title="Switch to dark theme"><svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg><svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg></button>`;
export function renderFAQs(p) {
 if (!p.faqs?.length) return '';
 const schema = {'@context':'https://schema.org','@type':'FAQPage',mainEntity:p.faqs.map(f => ({'@type':'Question',name:f.question,acceptedAnswer:{'@type':'Answer',text:f.answer}}))};
 return `<section class="faq"><h2>Frequently asked questions</h2>${p.faqs.map(f=>`<details class="faq-card"><summary>${esc(f.question)}<span class="faq-icon" aria-hidden="true">+</span></summary><div class="faq-answer"><p>${f.answerHtml ?? esc(f.answer)}</p></div></details>`).join('')}</section><script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>`;
}
export function renderSoftwareSchema(p) {
 if (!p.tool && !imageTool(p.slug) && !p.growth) return '';
 const schema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: p.growth ? 'NoAITell' : p.slug ? `${p.h1} — NoAITell` : 'NoAITell — AI Text Cleaner',
  url: BASE_URL + (p.growth ? '/' : pathFor(p)),
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'Web, Chrome',
  browserRequirements: p.growth ? 'Requires JavaScript. Processes supported files locally in your browser without uploading.' : imageTool(p.slug) ? 'Requires JavaScript. Processes images locally in your browser without uploading.'
    : 'Requires JavaScript. Processes text locally in your browser without uploading.',
  description: p.growth ? 'Browser-based file hygiene and editorial review.' : p.description,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  publisher: { '@type': 'Organization', name: 'NoAITell', url: BASE_URL + '/' },
 };
 return `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>`;
}
function localeLink(pages, p, slug) {
  const sameLocale = pages.find(q => (q.locale ?? 'en') === (p.locale ?? 'en') && pageKey(q) === slug);
  const enPage = pages.find(q => (q.locale ?? 'en') === 'en' && pageKey(q) === slug);
  return escapeHref(pathFor(sameLocale ?? enPage ?? { locale: p.locale ?? 'en', slug }));
}
const escapeHref = href => esc(href);
function cleanerMarkup(p, flagship, dedicated) {
  if (!p.tool) return '';
  const fallback = `<main><h2>Check and clean your text</h2><p>Your text stays on this device. Free: 3 uses/day, 2,000 words per use.</p><label for="static-editor">Source text</label><textarea id="static-editor" placeholder="Paste or type text to check locally…"></textarea><button class="primary" disabled>${esc(p.toolCopy?.cleanLabel ?? '')}</button><p class="trust-line">${esc(p.toolCopy?.trustLine ?? '')}</p><noscript><p>Enable JavaScript to inspect and clean text locally.</p></noscript></main>`;
  if (p.slug === 'markdown-cleaner') return `<div id="app">${instantMarkup(p.slug, 'static-editor')}</div>`;
  const full = `<div id="app"${flagship ? ' data-workbench="flagship"' : ''} data-clarity-mask="true">${fallback}</div>`;
  return dedicated
    ? `${instantMarkup(p.slug)}<details class="advanced-workbench"><summary>Full cleaner and batch files</summary>${full}</details>`
    : full;
}
const PAYMENT_BRAND_MARK = `<svg viewBox="0 0 24 28" fill="none" aria-hidden="true"><path d="M4 24L9 5L16 2L21 8L13 24L4 26Z" stroke="currentColor" stroke-width="1.6"/><path d="M5 24L13 15M9 5L18 10" stroke="currentColor" stroke-width="1.6"/><circle cx="13" cy="15" r="2" fill="currentColor"/></svg>`;
const PROOF_BRAND_MARK = `<svg viewBox="0 0 24 28" fill="none" aria-hidden="true"><path d="M3 23L16 4L21 8L8 26L2 27Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path class="brand-proof" d="M13 9L18 13M3 23L8 26" stroke="currentColor" stroke-width="1.7"/></svg>`;
const trustLinks = new Map([
  ['about', 'About'],
  ['contact', 'Contact'],
  ['acceptable-use', 'Acceptable Use'],
]);

const workbenchModes = [
  ['/', 'Text &amp; File Proof Desk'],
  ['/remove-ai-metadata/', 'Image Metadata &amp; C2PA'],
  ['/skill/', 'Local Skill &amp; Extension'],
];
function workbenchNavigation(path) {
  if (!workbenchModes.some(([url]) => url === path)) return '';
  return `<nav class="workbench-modes" aria-label="Workbench modes">${workbenchModes.map(([url, label]) =>
    `<a href="${url}"${url === path ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
}

export function renderPage(p, pages = modulePages, locales = moduleLocales) {
 const flagship = !p.slug;
 const dedicated = instantType(p.slug);
 const mcp = p.slug === 'mcp';
 const image = imageTool(p.slug);
 const localEditorialAssets = flagship || p.slug === 'skill' || p.growth
  ? '<link rel="preload" href="/fonts/ac-2.ttf" as="font" type="font/ttf" crossorigin><link rel="preload" href="/fonts/ac-3.ttf" as="font" type="font/ttf" crossorigin><link rel="stylesheet" href="/src/editorial-workbench.css">'
  : '';
 // Freeze the existing payment and policy documents, including their related-guide list.
 const protectedPage = ['pricing', 'refund', 'terms', 'privacy'].includes(p.slug);
 const growthNavigation = !protectedPage && !p.editorial && !p.editorialHub && !trustLinks.has(p.slug) && pages.some(q => q.growth);
 const htmlLang = esc(p.articleLanguage ?? p.localeConf?.htmlLang ?? 'en');
 const noindex = p.localeConf?.indexable === false ? '<meta name="robots" content="noindex">' : '';
 const alternates = alternatesFor(p, localeGroups(pages, locales)).map(a => `<link rel="alternate" hreflang="${esc(a.hreflang)}" href="${esc(a.href)}">`).join('');
 const switcher = renderLangSwitcher(p, locales, pages);
 const editorial = p.editorial || p.editorialHub;
 const hasTimeline = watermarkTimelineSlugs.includes(p.slug);
 const navLink = (slug, label) => `<a href="/${slug}/"${p.slug === slug || p.slug?.startsWith(slug + "/") ? " aria-current=\"page\"" : ""}>${label}</a>`;
 const editorialLinks = protectedPage || !pages.some(q => q.slug === "guides") ? "" : navLink("guides", "Guides") + navLink("skill", "Skill");
 const guides = pages.filter(q => q.editorial);
 const utilityLinks = ['<a href="/guides/">Guides</a>', '<a href="/skill/">Skill</a>', ...(growthNavigation ? [navLink('integrations', 'Integrations'), navLink('vs', 'Comparisons')] : [])].join(`<span aria-hidden="true"> · </span>`);
 const trustFooter = [...trustLinks].filter(([slug]) => pages.some(q => q.slug === slug))
   .map(([slug, label]) => navLink(slug, label)).join('');
 const links = pages.filter(q => (q.locale ?? 'en') === (p.locale ?? 'en') && q !== p && !q.growth && !q.editorial && !trustLinks.has(q.slug) && (!protectedPage || (!imageTool(q.slug) && !q.editorialHub))).map(q => `<li><a href="${escapeHref(pathFor(q))}">${esc(q.h1)}</a></li>`).join('');
 const growthLinks = ['/', '/remove-ai-metadata/', '/skill/', '/mcp/', '/pricing/']
   .map(url => pages.find(page => pathFor(page) === url)).filter(Boolean)
   .map(page => `<li><a href="${pathFor(page)}">${esc(page.h1)}</a></li>`).join('');
 const description = esc(p.metaDescription ?? p.description);
 const canonical = `${esc(BASE_URL)}${escapeHref(pathFor(p))}`;
 return `<!doctype html><html lang="${htmlLang}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="color-scheme" content="light dark"><meta name="theme-color" content="${protectedPage ? '#FAF9F5' : '#FAF8F4'}" media="(prefers-color-scheme: light)"><meta name="theme-color" content="${protectedPage ? '#111214' : '#121110'}" media="(prefers-color-scheme: dark)"><title>${esc(p.title)}</title><meta name="description" content="${description}"><meta property="og:site_name" content="NoAITell"><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${description}"><meta property="og:url" content="${canonical}"><meta property="og:type" content="website">${SOCIAL_CARD}<meta name="twitter:title" content="${esc(p.title)}"><meta name="twitter:description" content="${description}"><!-- GSC verification is injected when VITE_GSC_VERIFICATION is configured. --><link rel="canonical" href="${canonical}">${noindex}${alternates}<link rel="icon" href="/favicon.svg"><script>${CONSENT_INIT}</script>${THEME_INIT_SCRIPT}<link rel="stylesheet" href="/src/style.css">${protectedPage ? '' : '<link rel="stylesheet" href="/src/image-studio.css">'}${editorial || hasTimeline ? "<link rel=\"stylesheet\" href=\"/src/editorial.css\">" : ""}${localEditorialAssets}${p.growth ? '<link rel="stylesheet" href="/src/growth.css">' : ''}${canonical === BASE_URL + "/" ? renderHomeSchemas() : ""}</head><body${flagship ? ' class="flagship-page"' : p.growth ? ' class="growth-page"' : ''}><nav class="site-nav" aria-label="Main"><a class="brand" href="/">${protectedPage ? PAYMENT_BRAND_MARK : PROOF_BRAND_MARK} NoAITell</a>${protectedPage ? '<a href="/#tool-directory">Tools</a>' : toolNavigation(pathFor(p), growthNavigation)}${editorialLinks}<a href="/mcp/">MCP</a><a href="${localeLink(pages, p, 'pricing')}">Pricing</a><a class="nav-privacy" href="${localeLink(pages, p, 'privacy')}">Privacy</a>${THEME_TOGGLE_BTN}</nav>${switcher}<section class="page-intro${editorial ? " editorial-intro" : ""}">${p.editorial ? `<p class="guide-topic"><a href="/guides/">Guides</a> / ${esc(p.topic)}</p>` : ""}<h1${p.heroTitle ? ' class="hero-title"' : ''}>${p.heroTitle ?? esc(p.h1)}</h1><p>${esc(p.description)}</p>${flagship ? '' : p.introExample ?? ''}</section>${workbenchNavigation(pathFor(p))}${cleanerMarkup(p, flagship, dedicated)}${mcp ? mcpMarkup() : ''}${image ? imageMarkup(p.slug) : ''}${p.slug === 'remove-ai-metadata' ? '<p class="page-content"><a href="/#dropzone">Clean Office, PDF, SVG, HTML, or text files in Batch Files</a></p>' : ''}${flagship && p.introExample ? `<div class="page-content editorial-example">${p.introExample}</div>` : ''}<article class="page-content${editorial ? " editorial-content" : ""}${p.growth ? ' growth-content' : ''}${p.editorial ? " guide-layout" : ""}">${p.editorial ? editorialNavigation(p, guides) + "<div class=\"guide-column\">" : ""}${p.body}${renderFAQs(p)}${p.pricingCard ?? ''}${p.closingSection ?? ''}${p.editorial ? "</div>" : ""}</article>${p.editorial || p.growth ? articleSchema(p, canonical, BASE_URL) : ""}${renderSoftwareSchema(p)}<nav id="tool-directory" class="page-content" aria-label="Related guides"><h2>Explore NoAITell</h2><ul class="guide-links">${p.growth ? growthLinks : links}</ul></nav><footer class="site-footer page-content"><div class="footer-primary"><div class="footer-links">${editorialLinks ? utilityLinks + `<span aria-hidden="true"> · </span>` : ""}<a href="${localeLink(pages, p, 'privacy')}">Privacy</a><span aria-hidden="true"> · </span><a href="${localeLink(pages, p, 'terms')}">Terms</a><span aria-hidden="true"> · </span><a href="${localeLink(pages, p, 'refund')}">Refund policy</a>${p.growth ? '' : protectedPage ? '<span aria-hidden="true"> · </span><a href="mailto:noaitell@knowhy.net">noaitell@knowhy.net</a>' : p.slug === 'contact' ? '' : '<span aria-hidden="true"> · </span><a href="/contact/">Contact</a>'}</div>${trustFooter ? `<nav class="footer-links" aria-label="About and policies">${trustFooter}</nav>` : ''}<span class="footer-badge">NoAITell · Runs locally in your browser · Never uploads ${image ? 'images' : 'text'}</span></div></footer><script type="module" src="/src/site.ts"></script>${p.tool && p.slug !== 'markdown-cleaner' ? '<script type="module" src="/src/main.ts"></script>' : ''}${dedicated ? '<script type="module" src="/src/instant-tools.ts"></script>' : ''}${mcp ? '<script type="module" src="/src/mcp-inspector.ts"></script>' : ''}${image ? '<script type="module" src="/src/image-studio.ts"></script>' : ''}${p.slug === "skill" ? "<script type=\"module\" src=\"/src/skill-showcase.ts\"></script>" : ""}${p.growth ? '<script type="module" src="/src/growth.ts"></script>' : ''}</body></html>`;
}
export function generatePages(targetRoot = root) {
  const locales = enabledLocales(loadLocales(targetRoot));
  const pages = collectPages(targetRoot, locales);
  for (const p of pages) {
    const dir = p.locale === 'en' ? resolve(targetRoot, p.slug ?? '') : resolve(targetRoot, p.locale, p.slug ?? '');
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, 'index.html'), renderPage(p, pages, locales));
  }
  mkdirSync(resolve(targetRoot, 'public'), { recursive: true });
  writeFileSync(resolve(targetRoot, 'public/sitemap.xml'), sitemapXml(pages, locales));}
const localeDefinitions = loadLocales(root);
const moduleLocales = enabledLocales(localeDefinitions);
const modulePages = collectPages(root, moduleLocales);
export { moduleLocales as locales, modulePages as pages };
if (process.argv[1] === fileURLToPath(import.meta.url)) generatePages();
