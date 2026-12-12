import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pages, pathFor, root } from './pages.mjs';
const banned = ['bypass '+'Turnitin', 'un'+'detectable', 'beat AI '+'detectors', '100% remove '+'watermark'];
it('ships unique, complete static page metadata and no prohibited claims', () => {
 const seen = {title:new Set(),h1:new Set(),description:new Set()};
 for(const p of pages) {
  const html=readFileSync(resolve(root,'dist',p.slug,'index.html'),'utf8');
  for(const phrase of banned) expect(html.toLowerCase()).not.toContain(phrase.toLowerCase());
  for(const [key,regex] of Object.entries({title:/<title>(.*?)<\/title>/s,h1:/<h1\b[^>]*>(.*?)<\/h1>/s,description:/<meta name="description" content="([^"]+)"/})) {
   const value=html.match(regex)?.[1]; expect(value).toBeTruthy(); expect(seen[key].has(value)).toBe(false); seen[key].add(value);
  }
  expect(html.match(/<h1\b[^>]*>/g)).toHaveLength(1);
  expect(html).toContain(`rel="canonical" href="https://noaitell.com${pathFor(p)}"`);
  expect(html).toContain(p.body);
  if(p.tool) expect(html).toContain('id="app"');
 }
});
it('contains substantive guide drafts and complete sitemap links', () => {
 const guides=['claude-watermark','chatgpt-watermark','gemini-ai-watermark','ai-watermark-checker','ai-text-watermark-remover','remove-ai-watermark-from-text','remove-em-dashes','invisible-character-remover','grok-watermark','textgrain','synthid-detector'];
 const sitemap=readFileSync(resolve(root,'dist/sitemap.xml'),'utf8');
 for(const p of pages) expect(sitemap).toContain(`https://noaitell.com${pathFor(p)}`);
 for(const slug of guides) {const p=pages.find(p=>p.slug===slug);expect(p).toBeTruthy();expect(p.body.replace(/<[^>]+>/g,' ').split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(300);}
});
it('ships social cards, contact details, real static tool content and matching FAQ schema', () => {
 for (const p of pages) {
  const html=readFileSync(resolve(root,'dist',p.slug,'index.html'),'utf8');
  for (const key of ['og:site_name','og:title','og:description','og:url','og:type']) expect(html).toContain(`property="${key}"`);
  for (const key of ['twitter:card','twitter:title','twitter:description']) expect(html).toContain(`name="${key}"`);
  expect(html).toContain(`property="og:url" content="https://noaitell.com${pathFor(p)}"`);
  const footer = html.match(/<footer[^>]*>(.*?)<\/footer>/s)?.[1] ?? '';
  if (['privacy', 'terms', 'refund', 'pricing'].includes(p.slug ?? '')) expect(footer).toContain('mailto:noaitell@knowhy.net');
  else if (p.slug !== 'contact') expect(footer).toContain('href="/contact/"');
  expect(footer).toContain('NoAITell · Runs locally');
  for (const slug of ['about', 'contact', 'acceptable-use']) expect(footer).toContain(`href="/${slug}/"`);
  expect(footer).not.toMatch(/https:\/\/[^\"]*knowhy\.net/);
  expect(html).not.toContain('Local cleaner loading');
  const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m => JSON.parse(m[1]));
  if(p.tool) {
   expect(html).toContain('id="static-editor"');
   expect(html).toContain('data-clarity-mask="true"');
   expect(schemas.some(s => s['@type'] === 'SoftwareApplication')).toBe(true);
  }
  if(p.faqs?.length) {
   const schema = schemas.find(s => s['@type'] === 'FAQPage');
   expect(schema).toBeDefined();
   expect(schema.mainEntity.map(q=>({question:q.name,answer:q.acceptedAnswer.text}))).toEqual(p.faqs.map(({question,answer})=>({question,answer})));
   expect(html.match(/<details class="faq-card">/g)).toHaveLength(p.faqs.length);
   expect(html).not.toContain('<details class="faq-card" open');
   for(const f of p.faqs) {expect(html).toContain(f.question);expect(html).toContain(f.answerHtml ?? f.answer);
    if(f.answerHtml) expect(f.answerHtml.replace(/<[^>]+>/g,'')).toBe(f.answer);}
  }
 }
 expect(readFileSync(resolve(root,'dist/sitemap.xml'),'utf8').match(/<url>/g)).toHaveLength(48);
});
it('offers Free access, all Live plans and a purchase verification form', () => {
 const html=readFileSync(resolve(root,'dist/pricing/index.html'),'utf8');
 expect(html).toContain('href="/#app">Free — use now');
 expect(html).toContain('type="email"');expect(html).toContain('required');
 expect(html).toContain('data-pro-restore');
 expect(html).toContain('Waffo.com Limited');
 expect(html).not.toMatch(/Coming soon|test.checkout preview/i);
 for (const plan of ['day', 'monthly', 'yearly']) expect(html).toContain(`data-checkout-plan="${plan}"`);
 for(const price of ['$4.99','$19.9','$199'])expect(html).toContain(price);
});
it('keeps home hierarchy, linked watermark details and Live pricing aligned', () => {
 const home=pages.find(p=>p.slug==='');
 const source=JSON.parse(readFileSync(resolve(root,'content/pages/home.json'),'utf8'));
 for(const field of ['body','faqs','pricingCard']) expect(home[field]).toEqual(source[field]);
 const html=readFileSync(resolve(root,'dist/index.html'),'utf8');
 expect(home.body.match(/class="cap-card"/g)).toHaveLength(3);
 expect(home.body.match(/class="tell-card"/g)).toHaveLength(3);
 expect(home.body.match(/class="steps"/g)).toHaveLength(1);
 expect(home.body).not.toContain('<h2>Contact</h2>');
 expect(home.body).not.toContain('U+200B');
 expect(html).toContain('U+200B U+034F U+2060 U+200B');
 expect(home.faqs.find(f=>f.answerHtml)?.answerHtml.match(/<a href=/g)).toHaveLength(5);
 expect(home.pricingCard).toContain('class="pricing-columns"');
 expect(home.pricingCard).toContain('Unlimited local cleaning');
 expect(home.pricingCard).toContain('href="/pricing/#restore-pro"');
 for (const plan of ['day', 'monthly', 'yearly']) expect(home.pricingCard).toContain(`href="/pricing/#plan-${plan}"`);
 for(const price of ['$4.99','$19.9','$199']) expect(home.pricingCard).toContain(price);
 expect(readFileSync(resolve(root,'dist/llms.txt'),'utf8')).toContain('https://noaitell.com/');
 expect(readFileSync(resolve(root,'dist/404.html'),'utf8')).toContain('noindex');
});

it('blocks workbench connections and confines entitlement requests to the access frame', () => {
 const html = readFileSync(resolve(root, 'dist/index.html'), 'utf8');
 expect(html).toContain("connect-src &#39;none&#39;");
 const frame = readFileSync(resolve(root, 'dist/local-access.html'), 'utf8');
 const sources = frame.match(/connect-src ([^;]+);/)?.[1].split(' ');
 expect(sources).toContain('https://noaitell.com/api/waffo/access');
 expect(sources?.every(source => source.endsWith('/api/waffo/access'))).toBe(true);
 expect(html).toMatch(/<script type="module" blocking="render" crossorigin src="\/assets\/main-/);
});


it('links both growth directories in Tools and the footer without cross-site promotion', () => {
 const home = readFileSync(resolve(root, 'dist/index.html'), 'utf8');
 for (const selector of [/<details class="tools-nav">.*?<\/details>/s, /<footer.*?<\/footer>/s]) {
   const region = home.match(selector)?.[0];
   expect(region).toContain('href="/integrations/"');
   expect(region).toContain('href="/vs/"');
 }
 for (const p of pages.filter(page => page.growth)) {
   const html = readFileSync(resolve(root, 'dist', p.slug, 'index.html'), 'utf8');
   expect(html).not.toMatch(/(?:knowhy\.net|uidesignmd\.com|pixelartvfx\.com)/i);
   expect(html).toContain('"@type":"Article"');
   expect(html).toContain('"@type":"FAQPage"');
   expect(html).toContain('"@type":"SoftwareApplication"');
 }
});
