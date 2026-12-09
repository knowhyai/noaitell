import { JSDOM } from 'jsdom';
import { afterEach, expect, it, vi } from 'vitest';
import { analyze, rules } from './engine';
import { examples } from './examples';
import { englishFinding, findingCopy } from './finding-copy';
import { QUOTA_KEY, usedToday } from './quota';

let dom: JSDOM;
afterEach(() => { dom?.window.close(); vi.unstubAllGlobals(); });
async function mount(flagship = false) {
  vi.resetModules();
  dom = new JSDOM(`<div id="app"${flagship ? ' data-workbench="flagship"' : ''}></div>`, { url: 'https://noaitell.com/' });
  const win = dom.window;
  for (const [name, value] of Object.entries({ window: win, document: win.document, localStorage: win.localStorage, navigator: win.navigator, location: win.location })) vi.stubGlobal(name, value);
  win.HTMLElement.prototype.scrollIntoView = () => {};
  await import('./main');
  return win.document;
}
const han = /\p{Script=Han}/u;
function assertEnglishUI(doc: Document) {
  const clone = doc.querySelector('#app')!.cloneNode(true) as HTMLElement;
  // User text stays verbatim in these source/result surfaces, including the CJK
  // demonstration in example 3. It is never treated as translatable UI copy.
  clone.querySelectorAll('textarea, #backdrop, #xray-output, .result-body, [data-source-text], #editorial-language, .sample-menu [data-example]').forEach(el => {
    if (el.id === 'xray-output') el.querySelectorAll('[title], [aria-label], [data-xray-detail]').forEach(mark => {
      for (const name of ['title', 'aria-label', 'data-xray-detail']) expect(mark.getAttribute(name) ?? '').not.toMatch(han);
    });
    el.remove();
  });
  expect(clone.textContent).not.toMatch(han);
  clone.querySelectorAll('*').forEach(el => {
    for (const name of ['title', 'aria-label', 'data-xray-detail', 'placeholder']) expect(el.getAttribute(name) ?? '').not.toMatch(han);
  });
}

it('opens the Proof Desk with real X-Ray findings and spends quota only on explicit cleaning', async () => {
  const doc = await mount(true);
  const store = dom.window.localStorage;
  const click = (selector: string) => doc.querySelector<HTMLButtonElement>(selector)!.click();
  expect(doc.querySelector('[data-tab="xray"]')?.getAttribute('aria-pressed')).toBe('true');
  expect(doc.querySelectorAll('#xray-output .tell-mark.invisible')).toHaveLength(2);
  expect(doc.querySelector('.tell-score strong')?.textContent).toMatch(/^\d+ \/ 100$/);
  expect(store.getItem(QUOTA_KEY)).toBeNull();
  assertEnglishUI(doc);
  click('#clear');
  expect((doc.querySelector('#editor') as HTMLTextAreaElement).value).toBe('');
  expect(doc.activeElement?.id).toBe('editor');
  click('[data-example="chatgpt-blog"]');
  expect(store.getItem(QUOTA_KEY)).toBeNull();
  click('#clean-rewrite');
  expect(doc.querySelectorAll('.tell-diff section')).toHaveLength(2);
  expect(usedToday(store)).toBe(1);
});

it.each(examples)('$id: runs example → X-Ray → findings → clean with English UI and verbatim source', async example => {
  const doc = await mount();
  (doc.querySelector(`[data-example="${example.id}"]`) as HTMLButtonElement).click();
  expect(doc.querySelectorAll('.finding').length).toBe(analyze(example.text).findings.length);
  expect(doc.querySelector('#editor')!.textContent).toBe(example.text);
  assertEnglishUI(doc);
  (doc.querySelector('#clean') as HTMLButtonElement).click();
  expect(doc.querySelector('.clean-stats')!.textContent).toMatch(/^Cleaned \d+ items/);
  assertEnglishUI(doc);
});

it.each([
  ['invisible characters', 'A\u200BB\u00AD C\u202FD\uFEFF E\u200B\u034F\u2060\u200B'],
  ['format and links', '# Heading\n**bold**  word\n- item\n[x](https://example.com/?utm_source=chatgpt&id=2) [1]'],
  ['English patterns', "It is not just software, but a system. It's not about speed. It's about precision. Let's dive into it. In today's digital world, it is important to note that this works."],
  ['CJK patterns', '这不仅提高了效率，更改变了团队协作。真正重要的不是效率，而是价值。随着人工智能的不断发展，内容创作正在改变。值得注意的是，这一趋势仍在持续。\n\n综上所述，我们应关注变化。'],
  ['typography and homoglyphs', 'English “curly quotes” — and… pаypal.'],
])('%s: renders complete localized findings through the real input handler', async (_name, text) => {
  const doc = await mount();
  const editor = doc.querySelector<HTMLTextAreaElement>('#editor')!;
  editor.value = text;
  editor.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  expect(doc.querySelectorAll('.finding').length).toBeGreaterThan(0);
  (doc.querySelector('[data-tab="xray"]') as HTMLButtonElement).click();
  assertEnglishUI(doc);
});

it('covers every deterministic and experimental rule without mutating shared findings', () => {
  for (const rule of rules) expect(findingCopy).toHaveProperty(rule.id);
  const findings = examples.flatMap(e => analyze(e.text).findings);
  const before = JSON.stringify(findings);
  for (const finding of findings) expect(JSON.stringify(englishFinding(finding))).not.toMatch(han);
  expect(JSON.stringify(findings)).toBe(before);
});
