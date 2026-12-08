import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze } from './engine';
import { examples } from './examples';
import { esc } from './escape';

// The only browser side effect of the file features is saving; capture it instead of touching the disk.
const store = vi.hoisted(() => ({ saved: [] as Array<[string, string]> }));
vi.mock('./files', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./files')>();
  return { ...actual, downloadText: (name: string, text: string) => { store.saved.push([name, text]); } };
});

type Listener = (event?: unknown) => void;
function makeNode(extra: Record<string, unknown> = {}) {
  const listeners: Record<string, Listener> = {};
  const classes = new Set<string>();
  const attrs: Record<string, string> = {};
  const classList = {
    add: (...names: string[]) => names.forEach(c => classes.add(c)),
    remove: (...names: string[]) => names.forEach(c => classes.delete(c)),
    contains: (c: string) => classes.has(c),
    toggle: (c: string, force?: boolean) => { const next = force === undefined ? !classes.has(c) : force; if (next) classes.add(c); else classes.delete(c); return next; },
  };
  const node = {
    innerHTML: '', textContent: '', value: '', checked: false, scrollTop: 0, style: {} as Record<string, string>,
    selection: [-1, -1], selectionStart: 0, dataset: {} as Record<string, string>, attrs, classList, listeners, isConnected: true,
    files: [] as File[],
    onclick: undefined as unknown as ((e?: unknown) => void) | undefined,
    ondrop: undefined as unknown as ((e?: unknown) => void) | undefined,
    ondragover: undefined as unknown as ((e?: unknown) => void) | undefined,
    onmouseover: undefined as unknown as ((e?: unknown) => void) | undefined,
    onmouseout: undefined as unknown as ((e?: unknown) => void) | undefined,
    onmousemove: undefined as unknown as ((e?: unknown) => void) | undefined,
    scrollIntoView: vi.fn(), focus: vi.fn(), click: vi.fn(), closest: () => null,
    addEventListener: (event: string, listener: Listener) => { listeners[event] = listener; },
    setAttribute: (name: string, value: string) => { attrs[name] = value; },
    getAttribute: (name: string) => (name in attrs ? attrs[name] : name.startsWith('data-') ? node.dataset[name.slice(5)] ?? null : null),
    setSelectionRange: (start: number, end: number) => { node.selection = [start, end]; },
    ...extra,
  };
  return node;
}
type Node = ReturnType<typeof makeNode>;

const SELECTORS = ['#app', '#editor', '#clean', '#high', '#restore', '#backdrop', '#hide', '#clear', '#download', '#file-input', '#dropzone', '#xray-output', '#xray-detail', '#xray-explain', '#batch-clean', '#batch-merge', '#batch-report', '#batch-clear'];
// File reads are asynchronous: wait for what the workbench should show rather than a fixed delay.
const until = async (app: { html: () => string }, shown: string, timeout = 8000) => {
  const end = Date.now() + timeout;
  while (!app.html().includes(shown)) {
    if (Date.now() > end) throw new Error(`timed out waiting for "${shown}"`);
    await new Promise<void>(resolve => setTimeout(resolve, 10));
  }
};

async function mount() {
  vi.resetModules();
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => values.set(k, v) });
  const nodes = new Map<string, Node>();
  for (const selector of SELECTORS) nodes.set(selector, makeNode());
  nodes.set('.xray-output', nodes.get('#xray-output')!);
  const pill = makeNode({ dataset: { xray: 'space' } });
  const bodyClasses = new Set<string>();
  const classList = {
    add: (c: string) => bodyClasses.add(c),
    remove: (c: string) => bodyClasses.delete(c),
    contains: (c: string) => bodyClasses.has(c),
    toggle: (c: string) => (bodyClasses.has(c) ? bodyClasses.delete(c) : bodyClasses.add(c)),
  };
  const typography = { dataset: { option: 'typography' }, checked: false, onchange: () => {} };
  vi.stubGlobal('document', {
    body: { classList },
    querySelector: (selector: string) => nodes.get(selector) || null,
    querySelectorAll: (selector: string) => selector === '[data-option]' ? [typography] : selector === '[data-xray]' ? [pill] : nodes.has(selector) ? [nodes.get(selector)!] : [],
  });
  vi.stubGlobal('location', { pathname: '/' });
  await import('./main');
  const app = nodes.get('#app')!;
  return {
    nodes, pill, store,
    html: () => app.innerHTML,
    editor: () => nodes.get('#editor')!.value,
    input: (text: string) => { nodes.get('#editor')!.value = text; nodes.get('#editor')!.listeners.input!(); },
    click: (selector: string) => nodes.get(selector)!.listeners.click?.({}),
    key: (selector: string, event: { key: string; preventDefault: () => void }) => nodes.get(selector)!.listeners.keydown?.(event),
    tap: (dataset: Record<string, string>, classes: string[] = []) => app.onclick?.({ target: { closest: () => ({ dataset, classList: { contains: (c: string) => classes.includes(c) } }) } } as unknown as Event),
    choose: (files: File[]) => { const input = nodes.get('#file-input')!; input.files = files; input.listeners.change!(); },
    drop: (files: File[], types = ['Files']) => app.ondrop?.({ preventDefault: vi.fn(), dataTransfer: { types, files } }),
    dragOver: (types: string[]) => app.ondragover?.({ preventDefault: vi.fn(), dataTransfer: { types, files: [] } }),
  };
}

beforeEach(() => { store.saved.length = 0; });
afterEach(() => vi.unstubAllGlobals());

const badgeCount = (html: string) => (html.match(/class="xray-badge /g) || []).length;

describe('R2 workbench: X-Ray tab', () => {
  it('opens X-Ray with real badges and counts right after an example click', async () => {
    const app = await mount();
    expect(app.html()).toContain('data-tab="edit" class="active"');
    app.tap({ example: 'stress' });
    const html = app.html();
    expect(html).toContain('data-tab="xray" class="active"');
    expect(html).toContain('class="tab-panel active" data-panel="xray"');
    expect((html.match(/class="xray-badge invisible"/g) || []).length).toBe(15);
    expect((html.match(/class="xray-badge space"/g) || []).length).toBe(2);
    expect((html.match(/class="xray-badge invisible watermark"/g) || []).length).toBe(1);
    expect(html).toContain('>MSWM</button>');
    expect(html).toContain('>ZWSP</button>');
    expect(html).toContain('>NNBSP</button>');
    expect(html).toContain('aria-label="Watermark sequence: Microsoft watermark sequence, U+200B U+034F U+2060 U+200B"');
    expect(html).toContain('<span>Invisible characters</span><b>16</b>');
    expect(html).toContain('<span>Unusual spaces</span><b>2</b>');
    expect(html).toContain('<span>Typography &amp; dashes</span><b>0</b>');
    expect(html).toContain('<span>Total changes</span><b>—</b>');
    expect(html).toContain('1 match for the four-character sequence Microsoft documents for its AI text APIs');
    expect(html).toContain('X-Ray <small class="tab-count">18</small>');
    expect(html).toContain('id="xray-output" tabindex="0" role="region" aria-label="X-Ray view of your text"');
  });

  it('keeps the paste → clean flow unchanged and puts X-Ray one click away', async () => {
    const app = await mount();
    app.input('Hello\u200B world');
    expect(app.html()).toContain('data-tab="edit" class="active"');
    expect(app.nodes.get('#backdrop')!.innerHTML).not.toContain('<mark');
    expect(app.nodes.get('#backdrop')!.innerHTML).toContain('Hello');
    // Off its tab the X-Ray panel is not built at all, so large text costs nothing in the editor.
    expect(app.html()).toContain('X-Ray <small class="tab-count">1</small>');
    expect(app.html()).not.toContain('xray-badge');
    expect(app.html()).not.toContain('xray-output');
    app.tap({ tab: 'xray' });
    expect(badgeCount(app.html())).toBe(1);
    expect(app.html()).toContain('Hello<button type="button" class="xray-badge invisible"');
    expect(app.html()).toContain('class="tab-panel active" data-panel="xray"');
    // Back in the editor the backdrop is drawn again.
    app.nodes.get('#backdrop')!.innerHTML = '';
    app.tap({ tab: 'edit' });
    expect(app.nodes.get('#backdrop')!.innerHTML).toContain('Hello');
    // Nothing was spent: scanning and inspecting stay free.
    expect(app.html()).toContain('3 free uses left today');
  });

  it('escapes markup wherever it renders text, including the X-Ray view and the textarea', async () => {
    const app = await mount();
    const payload = '<img src=x onerror=alert(1)>';
    const text = `${payload}\u200B${payload}\u201C<script>alert(1)</script>`;
    app.input(text);
    app.tap({ tab: 'xray' });
    const html = app.html();
    expect(html).not.toMatch(/<(?:img|script|iframe)\b/);
    expect(html).not.toContain('<svg onload');
    // Every payload occurrence is shown as escaped text, both in the editor and in X-Ray.
    const shown = `&lt;img src=x onerror=alert(1)&gt;`;
    expect(html.split(shown).length - 1).toBe(4);
    expect(html.split('<img src=x').length - 1).toBe(0);
    expect(html).toContain(`placeholder="Paste or type text to check locally…">${esc(text)}</textarea>`);
    expect(html).toMatch(/<mark class="xray-mark typography" data-finding="PUNC01:\d+:\d+"[^>]*>“<\/mark>&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  });

  it('toggles a category pill in place, without re-rendering or losing focus', async () => {
    const app = await mount();
    app.tap({ example: 'chatgpt' });
    const before = app.html();
    app.tap({ xray: 'space' });
    expect(app.html()).toBe(before);
    expect(app.pill.attrs['aria-pressed']).toBe('true');
    expect(app.nodes.get('#xray-output')!.classList.contains('focus-space')).toBe(true);
    expect(app.nodes.get('#xray-explain')!.textContent).toContain('Unusual spaces look like normal spaces but are different characters');
    app.tap({ xray: 'space' });
    expect(app.pill.attrs['aria-pressed']).toBe('false');
    expect(app.nodes.get('#xray-output')!.classList.contains('focus-space')).toBe(false);
    expect(app.nodes.get('#xray-explain')!.textContent).toContain('X-Ray shows what the current rules found');
    app.tap({ xray: 'typography' });
    expect(app.nodes.get('#xray-explain')!.textContent).toContain('a style choice, not evidence of AI authorship');
  });

  it('always states the limit that character cleaning cannot cross', async () => {
    const app = await mount();
    app.input('plain text');
    app.tap({ tab: 'xray' });
    expect(app.html()).toContain('Statistical watermarks such as SynthID, textGrain or Claude text watermarking are encoded in word choice, so character cleaning can neither find nor remove them.');
    expect(app.html()).toContain('Hover or focus a badge to see its name and code point.');
  });

  it('links a badge to its finding row when activated', async () => {
    const app = await mount();
    app.tap({ example: 'stress' });
    const id = analyze(examples[1].text).findings.find(f => f.ruleId === 'CHAR01')!.id;
    const row = makeNode({ dataset: { find: id, finding: id } });
    app.nodes.set(`.finding[data-find="${id}"]`, row);
    app.nodes.set('mark[data-finding],.xray-badge[data-finding]', row);
    const badge = makeNode({ dataset: { finding: id } });
    badge.classList.add('xray-badge');
    app.nodes.get('#app')!.onclick!({ target: { closest: (selector: string) => selector.includes('xray-badge') ? badge : null } } as unknown as Event);
    expect(row.classList.contains('hl-hot')).toBe(true);
    expect(row.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('reports what the last cleaning really changed in each category', async () => {
    const app = await mount();
    app.tap({ example: 'chatgpt' });
    app.tap({ xray: 'total' });
    expect(app.nodes.get('#xray-explain')!.textContent).toBe('No cleaning yet. Total changes counts the edits your next cleaning applies.');
    app.click('#clean');
    expect(app.html()).toContain('Cleaned 6 items');
    app.tap({ tab: 'xray' });
    const html = app.html();
    expect(html).toContain('<span>Total changes</span><b>6</b>');
    expect(html).toContain('<span>Invisible characters</span><b>4</b><small>4 cleaned</small>');
    expect(html).toContain('<span>Unusual spaces</span><b>1</b><small>1 cleaned</small>');
    // Typography is off by default: three were found, none was touched.
    expect(html).toContain('<span>Typography &amp; dashes</span><b>3</b><small>0 cleaned</small>');
    // The selected pill keeps explaining after the re-render that follows a cleaning.
    expect(html).toContain('6 changes applied. Edits applied by the last cleaning with your current options. The source text is never modified.');
  });

  it('truncates the X-Ray preview for large text while counting every character', async () => {
    const app = await mount();
    app.input('word\u200B '.repeat(4_000));
    app.tap({ tab: 'xray' });
    const html = app.html();
    expect(html).toContain('Large text: the preview stops after 3,000 marks and shows the first 18,004 of 24,000 characters. The counts above cover the whole text.');
    expect(html).toContain('<span>Invisible characters</span><b>4000</b>');
    expect(badgeCount(html)).toBe(3_000);
    expect(html).toContain('X-Ray <small class="tab-count">4000</small>');
  });

  it('never draws X-Ray marks for stale text', async () => {
    const app = await mount();
    app.tap({ example: 'chatgpt' });
    app.click('#clean');
    app.input(`${examples[0].text} edited after cleaning`);
    expect(app.html()).toContain('Text changed, results may be out of date');
    app.tap({ tab: 'xray' });
    expect(app.html()).toContain('Text changed. Check again to refresh the X-Ray.');
    expect(badgeCount(app.html())).toBe(0);
    expect(app.html()).not.toContain('xray-mark');
  });

  it('caps the findings list on dense text while counts and navigation stay complete', async () => {
    const app = await mount();
    app.input('word\u200B '.repeat(250));
    const html = app.html();
    expect((html.match(/class="finding typography"/g) || []).length).toBe(200);
    expect(html).toContain('Showing the first 200 of 250 matches. Previous and Next still step through every match.');
    expect(html).toContain('<span class="count typography">250</span>');
    // The trailing space at the very end is a 251st, formatting finding.
    expect(html).toContain('Findings <small>251 items</small>');
    expect(html).toContain('X-Ray <small class="tab-count">250</small>');
    app.tap({ nav: 'next' });
    expect(app.nodes.get('#editor')!.selection[0]).toBe(4);
    app.tap({ nav: 'prev' });
    expect(app.nodes.get('#editor')!.selection[0]).toBe(6 * 250 - 1);
  });

  it('ignores the synthetic mouseover that scrolling fires under a resting pointer', async () => {
    const app = await mount();
    app.tap({ example: 'stress' });
    const id = analyze(examples[1].text).findings[0]!.id;
    const row = makeNode({ dataset: { find: id, finding: id } });
    app.nodes.set(`.finding[data-find="${id}"]`, row);
    app.nodes.set('mark[data-finding],.xray-badge[data-finding]', row);
    const badge = makeNode({ dataset: { finding: id } });
    badge.classList.add('xray-badge');
    const target = { closest: (selector: string) => selector.includes('xray-badge') || selector.includes('data-xray-detail') ? badge : null };
    const workbench = app.nodes.get('#app')!;
    const move = (x: number, y: number) => workbench.onmousemove?.({ clientX: x, clientY: y });
    // The pointer rests at (10, 10) …
    move(10, 10);
    // … and content scrolls under it. The synthetic mouse events repeat that position and are ignored.
    workbench.onmouseover?.({ clientX: 10, clientY: 10, target: { closest: () => null } });
    // Enter on the focused badge highlights its card …
    workbench.onclick!({ target } as unknown as Event);
    expect(row.classList.contains('hl-hot')).toBe(true);
    // … and the synthetic mouse events caused by that scroll do not undo it.
    workbench.onmouseover?.({ clientX: 10, clientY: 10, target: { closest: () => null } });
    workbench.onmouseout?.({ clientX: 10, clientY: 10, target, relatedTarget: null });
    expect(row.classList.contains('hl-hot')).toBe(true);
    // A real pointer move still drives the linkage in both directions (mouseover precedes mousemove).
    workbench.onmouseover?.({ clientX: 30, clientY: 30, target });
    move(30, 30);
    expect(row.classList.contains('hl-hot')).toBe(true);
    workbench.onmouseout?.({ clientX: 50, clientY: 50, target, relatedTarget: null });
    move(50, 50);
    expect(row.classList.contains('hl-hot')).toBe(false);
  });

  it('brings the annotated text into view on a phone after an explicit load, and never scrolls elsewhere', async () => {
    vi.stubGlobal('window', { matchMedia: (query: string) => ({ matches: query === '(max-width: 767px)' }) });
    const app = await mount();
    const panes = makeNode();
    app.nodes.set('.panes', panes);
    app.tap({ example: 'stress' });
    expect(panes.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
    // Pasting or switching tabs is not an explicit load and leaves the scroll position alone.
    panes.scrollIntoView.mockClear();
    app.tap({ tab: 'edit' });
    app.input('typed text\u200B');
    app.tap({ tab: 'xray' });
    expect(panes.scrollIntoView).not.toHaveBeenCalled();
    // Desktop: nothing to bring into view.
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    app.tap({ example: 'chatgpt' });
    expect(panes.scrollIntoView).not.toHaveBeenCalled();
  });

  it('Clear resets text, result and the active tab', async () => {
    const app = await mount();
    app.tap({ example: 'typography' });
    app.click('#clean');
    expect(app.html()).toContain('id="download"');
    app.click('#clear');
    const html = app.html();
    expect(html).toContain('Paste text to see pattern density and findings');
    expect(html).toContain('data-tab="edit" class="active"');
    expect(html).not.toContain('xray-badge');
    expect(html).not.toContain('id="download"');
    expect(html).not.toContain('Cleaned ');
    expect(html).toMatch(/id="clear" disabled/);
  });
});

describe('R2 workbench: local files', () => {
  const file = (name: string, text: string) => new File([text], name);

  it('loads one .md file locally, shows it in X-Ray and downloads the cleaned file under its own name', async () => {
    const app = await mount();
    app.choose([file('draft.md', '# Draft\u200B\n\nHello\u00A0world')]);
    await until(app, 'Loaded <strong>draft.md</strong>');
    const html = app.html();
    expect(html).toContain('Loaded <strong>draft.md</strong>');
    expect(html).toContain('read locally, never uploaded');
    expect(html).toContain('data-tab="xray" class="active"');
    expect(badgeCount(html)).toBe(2);
    expect(html).toMatch(/<textarea[^>]*># Draft\u200B\n\nHello\u00A0world<\/textarea>/);
    app.click('#clean');
    expect(app.html()).toContain('title="draft-cleaned.md"');
    app.click('#download');
    // Plain-text output also drops the Markdown heading marker, exactly as for pasted text.
    expect(store.saved.at(-1)).toEqual(['draft-cleaned.md', 'Draft\n\nHello world']);
  });

  it('explains rejected files and loads nothing from them', async () => {
    const app = await mount();
    app.choose([file('photo.png', 'x'), new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.md')]);
    await until(app, 'photo.png was skipped: only .txt and .md files are supported.');
    const html = app.html();
    expect(html).toContain('photo.png was skipped: only .txt and .md files are supported.');
    expect(html).toContain('big.md was skipped: files must be 2 MB or smaller.');
    expect(html).not.toContain('file-row');
    expect(html).not.toContain('Loaded <strong>');
    expect(html).toMatch(/<textarea[^>]*><\/textarea>/);
  });

  it('explains why a single file could not be shown', async () => {
    const app = await mount();
    app.choose([file('blank.txt', ' \uFEFF')]);
    await until(app, 'blank.txt was skipped: the file is empty.');
    expect(app.html()).toContain('blank.txt was skipped: the file is empty.');
    app.choose([new File([new Uint8Array([0x61, 0, 0x62])], 'binary.txt')]);
    await until(app, 'binary.txt was skipped: it does not look like a text file.');
    const html = app.html();
    expect(html).toContain('binary.txt was skipped: it does not look like a text file.');
    expect(html).not.toContain('data-tab="xray" class="active"');
  });

  it('keeps unreadable files visible as failed rows in a batch instead of dropping them silently', async () => {
    const app = await mount();
    app.choose([file('blank.txt', ' \uFEFF'), new File([new Uint8Array([0x61, 0, 0x62])], 'binary.txt'), file('fine.md', 'ok\u200B')]);
    await until(app, 'class="file-row ready" data-file="f3"');
    const html = app.html();
    expect(html).toContain('class="file-row error" data-file="f1"');
    expect(html).toContain('Failed · Empty file');
    expect(html).toContain('Failed · Not a text file');
    expect(html).toContain('class="file-row ready" data-file="f3"');
    expect(html).not.toContain('data-file-open="f1"');
    expect(html).toContain('data-file-open="f3"');
  });

  it('lists several files with per-file counts and cleans them through the same daily allowance', async () => {
    const app = await mount();
    app.choose([file('a.md', 'A\u200B1'), file('b.txt', 'B\u00A02'), file('c.md', 'C\u200B\u034F\u2060\u200B3'), file('d.txt', 'D\u200B4'), file('skip.pdf', 'x')]);
    await until(app, 'class="file-row ready" data-file="f4"');
    const html = app.html();
    expect((html.match(/class="file-row ready"/g) || []).length).toBe(4);
    expect(html).toContain('skip.pdf was skipped: only .txt and .md files are supported.');
    expect(html).toContain('1 invisible · 0 spaces · 0 typography');
    expect(html).toContain('0 invisible · 1 space · 0 typography');
    expect(html).toContain('Each cleaned file uses one of your daily cleanings (3 per day, 2,000 words each on the Free plan). Files never leave this device.');
    app.click('#batch-clean');
    const cleaned = app.html();
    expect((cleaned.match(/Cleaned · 1 change/g) || []).length).toBe(3);
    expect(cleaned).toContain('Skipped · You have used today’s 3 free cleanings. Come back tomorrow.');
    expect(cleaned).toContain('You have used today’s 3 free cleanings');
    app.click('#batch-merge');
    expect(store.saved.at(-1)?.[0]).toBe('noaitell-cleaned-3-files.txt');
    expect(store.saved.at(-1)?.[1]).toContain('===== a.md =====\nA1');
    expect(store.saved.at(-1)?.[1]).toContain('===== c.md =====\nC3');
    app.click('#batch-report');
    expect(store.saved.at(-1)?.[0]).toBe('noaitell-report.txt');
    expect(store.saved.at(-1)?.[1]).toContain('Summary: 3 of 4 files cleaned.');
    const first = cleaned.match(/data-file-download="([^"]+)"/)![1];
    app.tap({ fileDownload: first });
    expect(store.saved.at(-1)).toEqual(['a-cleaned.md', 'A1']);
    // A file that was skipped for the allowance stays inspectable.
    const skipped = cleaned.match(/data-file-open="(f4)"/)![1];
    app.tap({ fileOpen: skipped });
    expect(app.html()).toContain('Loaded <strong>d.txt</strong>');
    expect(badgeCount(app.html())).toBe(1);
  });

  it('skips files over the free word limit without spending an allowance', async () => {
    const app = await mount();
    app.choose([file('long.txt', 'word '.repeat(2001)), file('ok.txt', 'ok\u200B')]);
    await until(app, 'class="file-row ready" data-file="f2"');
    app.click('#batch-clean');
    const html = app.html();
    expect(html).toContain('Skipped · Over 2,000 words per cleaning on the Free plan');
    expect(html).toContain('Cleaned · 1 change');
    expect(html).toContain('2 free uses left today');
  });

  it('opens the picker from the drop zone by click and by keyboard, and accepts drops anywhere on the workbench', async () => {
    const app = await mount();
    const input = app.nodes.get('#file-input')!, zone = app.nodes.get('#dropzone')!;
    app.click('#dropzone');
    expect(input.click).toHaveBeenCalledTimes(1);
    app.key('#dropzone', { key: ' ', preventDefault: vi.fn() });
    expect(input.click).toHaveBeenCalledTimes(2);
    const escape = { key: 'Escape', preventDefault: vi.fn() };
    app.key('#dropzone', escape);
    expect(input.click).toHaveBeenCalledTimes(2);
    expect(escape.preventDefault).not.toHaveBeenCalled();
    // A dragged text selection keeps its default behaviour; only file drags are claimed.
    app.drop([], ['text/plain']);
    expect(zone.classList.contains('dragging')).toBe(false);
    app.dragOver(['Files']);
    expect(zone.classList.contains('dragging')).toBe(true);
    app.drop([file('dropped.md', 'drop\u200Bped')]);
    await until(app, 'Loaded <strong>dropped.md</strong>');
    expect(app.html()).toContain('Loaded <strong>dropped.md</strong>');
    expect(badgeCount(app.html())).toBe(1);
    expect(app.html()).toContain('Files are read in your browser only and never uploaded. Up to 20 files, 2 MB each.');
  });
});
