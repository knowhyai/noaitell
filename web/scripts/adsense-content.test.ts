import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';
import { auditAiTells } from '../src/lib/ai-tell-engine';
import { root } from './pages.mjs';

function inspect(slug: string, check: (document: Document) => void) {
  const dom = new JSDOM(readFileSync(resolve(root, 'dist', slug, 'index.html'), 'utf8'));
  try {
    check(dom.window.document);
  } finally {
    dom.window.close();
  }
}

function prose(parent: ParentNode) {
  return [...parent.querySelectorAll('h2, p, li, caption, th, td, summary')]
    .map(node => node.textContent!.trim())
    .join('\n\n');
}

const words = (text: string) => text.trim().split(/\s+/).length;

it.each([
  ['about', 500, 700, ['Waffo.com Limited', 'NoAITell project team', 'entirely on your device']],
  ['contact', 300, 450, ['noaitell@knowhy.net', '1–2 business days', 'GitHub Issues']],
  ['acceptable-use', 500, 700, ['Academic dishonesty', 'impersonation', 'Concealing required disclosures']],
] as const)('publishes the %s trust page with its substantive copy', (slug, min, max, required) => {
  inspect(slug, document => {
    const text = prose(document.querySelector('article.page-content')!);
    expect(words(text)).toBeGreaterThanOrEqual(min);
    expect(words(text)).toBeLessThanOrEqual(max);
    for (const phrase of required) expect(text).toContain(phrase);
  });
});

it('links contact directly to the published Pro restore form and GitHub issues', () => {
  inspect('contact', document => {
    expect(document.querySelector('article a[href="/pricing/#restore"]')).not.toBeNull();
    expect(document.querySelector('article a[href="https://github.com/knowhyai/noaitell/issues"]')).not.toBeNull();
  });
  inspect('pricing', document => {
    expect(document.querySelector('#restore + #restore-pro [data-pro-restore]')).not.toBeNull();
  });
});

it.each(['grok-watermark', 'textgrain'])('publishes a dated timeline, operational FAQ and low-scoring prose for %s', slug => {
  inspect(slug, document => {
    const article = document.querySelector('article.page-content')!;
    const addition = article.querySelector('[data-guide-addendum]')!;
    const faq = article.querySelector('.faq')!;
    // The cleaner replaces a smaller static fallback; render it before the first paint.
    expect(document.querySelector('head script[blocking="render"][src^="/assets/main-"]')).not.toBeNull();
    const text = prose(article);
    const fresh = prose(addition) + '\n\n' + prose(faq);
    const score = auditAiTells(fresh, 'en', true);
    const wordCount = words(text);
    console.info(slug, { wordCount, addedWords: words(fresh), score: score.score, matches: score.matches.length });
    expect(wordCount).toBeGreaterThanOrEqual(1050);
    expect(wordCount).toBeLessThanOrEqual(1350);
    expect(addition.textContent).toContain('December 7, 2026');
    expect(addition.querySelectorAll('table tbody tr').length).toBeGreaterThanOrEqual(3);
    expect(faq.querySelectorAll('details').length).toBeGreaterThanOrEqual(5);
    expect(faq.querySelectorAll('details').length).toBeLessThanOrEqual(8);
    expect(score.score, JSON.stringify(score.matches)).toBeLessThan(15);
    expect(score.matches.filter(match => ['transition', 'vocabulary', 'chinese'].includes(match.category))).toEqual([]);
  });
});

it.each(['', 'remove-ai-metadata', 'remove-c2pa'])('links tool use boundaries to the policy on /%s', slug => {
  inspect(slug, document => {
    const section = document.querySelector('article.page-content')!.lastElementChild!;
    expect([...section.querySelectorAll('h2')].map(heading => heading.textContent))
      .toEqual(['When to use', 'When not to use']);
    expect(section.querySelector('a[href="/acceptable-use/"]')).not.toBeNull();
  });
});

it('appends ad cookies, consent withdrawal and the payment relationship to privacy', () => {
  inspect('privacy', document => {
    const section = document.querySelector('article.page-content')!.lastElementChild!;
    expect(section.id).toBe('advertising-cookies');
    expect(section.querySelector('h2')?.textContent).toBe('Advertising Cookies & Consent Withdrawal');
    for (const phrase of ['Google AdSense', 'third-party advertising vendors', 'cookies', 'local identifiers',
      'measure ad performance', 'withdraw your consent', 'Waffo.com Limited', 'Merchant of Record']) {
      expect(section.textContent).toContain(phrase);
    }
    expect(section.querySelector('a[href="https://adssettings.google.com"]')).not.toBeNull();
    expect(section.querySelector('a[href="/privacy/?noads=1#advertising-cookies"]')).not.toBeNull();
  });
});
