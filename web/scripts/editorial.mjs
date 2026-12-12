import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const escape = text => text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);

export function loadGuides(webRoot) {
  const dir = resolve(webRoot, 'content/guides');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(name => name.endsWith('.json')).map(name => {
    const guide = JSON.parse(readFileSync(resolve(dir, name), 'utf8'));
    const slug = name.slice(0, -5);
    return {
      ...guide, slug: 'guides/' + slug, editorial: true,
      body: '<div class="guide-prose">' + readFileSync(resolve(dir, slug + '.html'), 'utf8') + '</div>',
    };
  });
}

export function guideDirectory(guides) {
  const groups = ['Images & provenance', 'Text & editing', 'Documents & repositories'];
  return groups.map(group => `<section class="guide-group"><h2>${group}</h2><ul class="editorial-grid">${guides
    .filter(guide => guide.topic === group).map(guide => `<li><a class="editorial-card" href="/${guide.slug}/">
      <h3>${escape(guide.h1)} <span aria-hidden="true">↗</span></h3><p>${escape(guide.description)}</p>
    </a></li>`).join('')}</ul></section>`).join('');
}

export function articleSchema(guide, canonical, origin) {
  const author = { '@type': 'Organization', name: 'NoAITell', url: origin + '/' };
  const schema = {
    '@context': 'https://schema.org', '@type': 'Article', headline: guide.h1, description: guide.description,
    url: canonical, mainEntityOfPage: { '@type': 'WebPage', '@id': canonical }, inLanguage: guide.articleLanguage ?? 'en', author, publisher: author,
  };
  return `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`;
}

export function editorialNavigation(page, guides) {
  const related = guides.filter(guide => guide.topic === page.topic && guide !== page);
  const zh = page.articleLanguage === 'zh-Hans';
  return `<aside class="guide-rail" aria-label="Guide navigation">
    <a href="/guides/">← ${zh ? '全部指南' : 'All guides'}</a>
    <h2>${zh ? '本页目录' : 'In this guide'}</h2><ul>${[...page.body.matchAll(/<h2 id="([a-z0-9-]+)">([^<]+)<\/h2>/g)].map(
      ([, id, title]) => `<li><a href="#${id}">${title}</a></li>`).join('')}</ul>
    <h2>${zh ? '本地试用' : 'Try it locally'}</h2><a href="${page.toolLink.href}">${escape(page.toolLink.label)} ↗</a>
    ${related.length ? `<h2>${zh ? '延伸阅读' : 'Related reading'}</h2><ul>${related.map(guide =>
      `<li><a href="/${guide.slug}/">${escape(guide.h1)}</a></li>`).join('')}</ul>` : ''}
  </aside>`;
}
