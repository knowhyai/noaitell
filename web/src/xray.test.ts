import { describe, expect, it } from 'vitest';
import { analyze, defaultOptions } from './engine';
import { cleanDetailed } from './engine/clean';
import { corpusCases } from './engine/test-corpus';
import { XRAY_CHAR_LIMIT, XRAY_MARK_LIMIT, explain, groupOf, layoutXray, truncationNotice, xrayCounts, xrayExplanations, xrayHtml, type XRayEvent, type XRayNode, type XRayView } from './xray';
import { examples } from './examples';
import { esc } from './escape';

type Tagged = Extract<XRayEvent, { node: XRayNode }>;
type Text = Extract<XRayEvent, { type: 'text' }>;
const textRuns = (view: XRayView) => view.events.filter((e): e is Text => e.type === 'text').map(e => e.text).join('');
const opened = (view: XRayView) => view.events.filter((e): e is Tagged => e.type === 'open').map(e => e.node);
const badges = (view: XRayView) => opened(view).filter(node => node.badge);
const marks = (view: XRayView) => opened(view).filter(node => !node.badge);

describe('X-Ray layout: one badge per invisible character, findings nested around them', () => {
  it('labels every invisible character with its short code, group and code point', () => {
    const text = 'A\u200BB hello\u00A0world\u202Fagain\u200B\u034F\u2060\u200B soft\u00ADly';
    const view = layoutXray(text, analyze(text).findings);
    expect(badges(view).map(b => [b.label, b.group, b.codePoints, b.watermark])).toEqual([
      ['ZWSP', 'invisible', ['U+200B'], false],
      ['NBSP', 'space', ['U+00A0'], false],
      ['NNBSP', 'space', ['U+202F'], false],
      ['MSWM', 'invisible', ['U+200B', 'U+034F', 'U+2060', 'U+200B'], true],
      ['SHY', 'invisible', ['U+00AD'], false],
    ]);
    // The visible text is reproduced exactly; badges stand in for the characters themselves.
    expect(textRuns(view)).toBe('AB helloworldagain softly');
    expect(view).toMatchObject({ truncated: false, shownChars: text.length, shownMarks: 5, totalChars: text.length });
  });

  it('names the punctuation characters the engine can report', () => {
    const text = 'a—b–c“d”e‘f’g…h';
    const view = layoutXray(text, analyze(text).findings);
    expect(marks(view).map(m => [m.group, m.label, m.codePoints[0]])).toEqual([
      ['typography', 'Em dash', 'U+2014'], ['typography', 'En dash', 'U+2013'], ['typography', 'Left double quotation mark', 'U+201C'],
      ['typography', 'Right double quotation mark', 'U+201D'], ['typography', 'Left single quotation mark', 'U+2018'],
      ['typography', 'Right single quotation mark', 'U+2019'], ['typography', 'Ellipsis', 'U+2026'],
    ]);
    // Punctuation stays in place as readable text; the mark only wraps it.
    expect(textRuns(view)).toBe(text);
    expect(xrayHtml(view).replace(/<[^>]+>/g, '')).toBe(text);
  });

  it('nests a finding around the badge inside it instead of dropping either', () => {
    const text = '**a\u200Bb** and\n#  Head\u00A0ing';
    const view = layoutXray(text, analyze(text).findings);
    const open = opened(view);
    expect(open.map(n => `${n.finding.ruleId}:${text.slice(n.finding.start, n.finding.end)}`)).toEqual(['MD01:**a\u200Bb**', 'CHAR01:\u200B', 'MD01:#  Head\u00A0ing', 'CHAR01:\u00A0']);
    expect(textRuns(view)).toBe('**ab** and\n#  Heading');
    // Properly nested: each close matches the most recent open.
    const stack: string[] = [];
    for (const event of view.events) {
      if (event.type === 'open') stack.push(event.node.finding.id);
      else if (event.type === 'close') expect(stack.pop()).toBe(event.node.finding.id);
    }
    expect(stack).toEqual([]);
  });

  it('keeps markup balanced and visible text exact on the whole pseudo-random corpus', () => {
    const withoutBadges = (text: string, view: XRayView) => {
      const hidden = new Set<number>();
      for (const node of badges(view)) for (let i = node.finding.start; i < node.finding.end; i++) hidden.add(i);
      return Array.from({ length: text.length }, (_, i) => i).filter(i => !hidden.has(i)).map(i => text[i]).join('');
    };
    const balanced = (html: string) => {
      const stack: string[] = [];
      for (const tag of html.matchAll(/<(\/?)(button|mark)\b[^>]*>/g)) {
        if (tag[2] === 'mark' && !tag[1]) expect(tag[0]).toMatch(/^<mark class="xray-mark (format|pattern|typography|link)" /);
        if (tag[1]) { expect(stack.pop(), html).toBe(tag[2]); } else stack.push(tag[2]);
      }
      return stack;
    };
    for (const text of corpusCases()) {
      const view = layoutXray(text, analyze(text).findings);
      const stack: string[] = [];
      for (const event of view.events) {
        if (event.type === 'text') { expect(event.text.length).toBeGreaterThan(0); continue; }
      if (event.type === 'open') { expect(event.node.end).toBeGreaterThan(event.node.finding.start); stack.push(event.node.finding.id); }
      else if (event.type === 'close') expect(stack.pop()).toBe(event.node.finding.id);
      }
      expect(stack, JSON.stringify(text.slice(0, 60))).toEqual([]);
      expect(textRuns(view)).toBe(withoutBadges(text, view));
      const html = xrayHtml(view);
      expect(balanced(html), html).toEqual([]);
      // Stripping the tags gives back the shown text with each badge label standing in for its character.
      const content = view.events.map(e => e.type === 'text' ? e.text : e.type === 'open' && e.node.badge ? e.node.label : '').join('');
      expect(html.replace(/<[^>]+>/g, '')).toBe(esc(content));
    }
  });

  it('counts by category and ignores findings the user ignored', () => {
    const text = 'a\u200Bb\u00A0c\u200B\u034F\u2060\u200Bd — e';
    const findings = analyze(text).findings;
    expect(xrayCounts(findings)).toEqual({ invisible: 2, space: 1, typography: 1, watermark: 1 });
    expect(xrayCounts(analyze(text, new Set([findings[0].id, findings[3].id])).findings)).toEqual({ invisible: 1, space: 1, typography: 0, watermark: 1 });
    expect(groupOf({ ruleId: 'MD01', text: '# x' })).toBe('other');
    const ignored = analyze(text, new Set(findings.map(f => f.id))).findings;
    expect(badges(layoutXray(text, ignored))).toEqual([]);
    expect(textRuns(layoutXray(text, ignored))).toBe(text);
  });
});

describe('X-Ray rendering is safe and bounded', () => {
  const onlyEmittedTags = (html: string) => html.replace(/<\/?(?:button|mark)\b(?:"[^"]*"|[^>])*>/g, '');
  const payloads = [
    '<img src=x onerror=alert(1)>', '"><script>alert(1)</script>', '<svg onload=alert(1)>', '</button><button onclick="alert(1)">',
    "'; alert(1); //", '<a href="javascript:alert(1)">x</a>', '<mark class="x" data-finding="y">z</mark>', '&lt;script&gt;', '<textarea></textarea><iframe srcdoc="<script>alert(1)</script>">',
  ];

  it('escapes every payload character: input markup never becomes markup', () => {
    for (const payload of payloads) {
      const text = `${payload}\u200B${payload}\u201C${payload}\u200B\u034F\u2060\u200B${payload}`;
      const html = xrayHtml(layoutXray(text, analyze(text).findings));
      // After removing the only tags this module emits, not one angle bracket is left.
      expect(onlyEmittedTags(html), html).not.toMatch(/[<>]/);
      for (const match of html.matchAll(/="([^"]*)"/g)) expect(match[1]).not.toMatch(/[<>'=]/);
      expect(html).not.toMatch(/<(?:img|script|svg|a|iframe|textarea)\b/i);
      expect(html.match(/<button\b/g)).toHaveLength(2);
      expect(html.match(/<\/button>/g)).toHaveLength(2);
    }
    const img = xrayHtml(layoutXray(`<img src=x onerror=alert(1)>\u200B`, analyze(`<img src=x onerror=alert(1)>\u200B`).findings));
    expect(img.startsWith('&lt;img src=x onerror=alert(1)&gt;<button type="button" class="xray-badge invisible"')).toBe(true);
    expect(img).toContain('>ZWSP</button>');
    // Text inside the editor, the findings list and the batch list goes through the same `esc`.
    expect(esc('<img src=x onerror=alert(1)">')).toBe('&lt;img src=x onerror=alert(1)&quot;&gt;');
  });

  it('emits keyboard-reachable badges with their description as the accessible name', () => {
    const html = xrayHtml(layoutXray('a\u200Bb\u202Fc', analyze('a\u200Bb\u202Fc').findings));
    expect(html).toContain('<button type="button" class="xray-badge invisible"');
    expect(html).toContain('aria-label="Invisible character: Zero width space, U+200B"');
    expect(html).toContain('aria-label="Unusual space: Narrow no-break space, U+202F"');
    expect(html).toContain('title="NNBSP · U+202F · Narrow no-break space"');
    const mark = xrayHtml(layoutXray('a — b', analyze('a — b').findings));
    expect(mark).toContain('<mark class="xray-mark typography"');
    expect(mark).toContain('title="Em dash · U+2014"');
  });

  it('truncates long text at the character limit and says so while counts cover everything', () => {
    const text = 'word\u200B ok\u200B. '.repeat(16_000); // 176,000 characters, 32,000 badges
    const findings = analyze(text).findings;
    const view = layoutXray(text, findings);
    expect(view.truncated).toBe(true);
    expect(view.shownChars).toBeLessThanOrEqual(XRAY_CHAR_LIMIT);
    expect(view.shownMarks).toBeLessThanOrEqual(XRAY_MARK_LIMIT);
    expect(xrayCounts(findings)).toMatchObject({ invisible: 32_000 });
    expect(view).toMatchObject({ shownMarks: XRAY_MARK_LIMIT, shownChars: 16_504, totalChars: 176_000 });
    expect(truncationNotice(view)).toBe('Large text: the preview stops after 3,000 marks and shows the first 16,504 of 176,000 characters. The counts above cover the whole text.');
    // Every shown character is either reproduced as text or stands behind a one-character badge.
    expect(textRuns(view).length + view.shownMarks).toBe(view.shownChars);
  });

  it('stops at the mark limit well before the character limit', () => {
    const text = 'a\u200B'.repeat(5_000);
    const view = layoutXray(text, analyze(text).findings);
    // Badges sit at odd offsets, so the run stops right before badge 3,001.
    expect(view).toMatchObject({ truncated: true, shownMarks: XRAY_MARK_LIMIT, shownChars: 2 * XRAY_MARK_LIMIT + 1, totalChars: 10_000 });
    expect(truncationNotice(view)).toContain('the preview stops after 3,000 marks');
  });

  it('respects custom limits and never truncates text that fits', () => {
    const text = 'abc\u200Bdef\u200Bghi';
    const findings = analyze(text).findings;
    const view = layoutXray(text, findings, 6, 10);
    expect(view).toMatchObject({ truncated: true, shownChars: 6, shownMarks: 1 });
    // The open badge is closed before the trailing text of the shown range.
    expect(view.events.map(e => e.type)).toEqual(['text', 'open', 'close', 'text']);
    // Hitting the mark limit still shows the text up to the next mark.
    expect(layoutXray(text, findings, 100, 1)).toMatchObject({ truncated: true, shownChars: 7, shownMarks: 1 });
    expect(layoutXray(text, findings, 100, 2).truncated).toBe(false);
    expect(layoutXray('', [], 0, 0).truncated).toBe(false);
  });

  it('renders a 2 MB input in bounded time', () => {
    const text = 'The quick brown fox jumps over the lazy dog. '.repeat(46_000) + '\u200B';
    const findings = analyze(text).findings;
    const before = process.cpuUsage();
    const html = xrayHtml(layoutXray(text, findings));
    const used = process.cpuUsage(before);
    expect(text.length).toBeGreaterThan(2_000_000);
    expect(html.length).toBeGreaterThanOrEqual(XRAY_CHAR_LIMIT);
    expect((used.user + used.system) / 1000).toBeLessThan(1500);
  });
});

describe('X-Ray explanations stay honest', () => {
  const found = xrayCounts(analyze(examples[1].text).findings);
  it('states what statistical watermarks are and that cleaning cannot touch them', () => {
    const plain = { invisible: 3, space: 0, typography: 0, watermark: 0 };
    const statistical = 'Statistical watermarks such as SynthID, textGrain or Claude text watermarking are encoded in word choice, so character cleaning can neither find nor remove them.';
    expect(explain(null, plain, null)).toBe(`X-Ray shows what the current rules found: invisible characters appear as labeled badges, unusual spaces and punctuation as soft marks. ${statistical}`);
    // A documented watermark sequence is named without being asked.
    expect(explain(null, found, null)).toBe(`1 match for the four-character sequence Microsoft documents for its AI text APIs. X-Ray shows what the current rules found: invisible characters appear as labeled badges, unusual spaces and punctuation as soft marks. ${statistical}`);
    expect(explain('invisible', found, null)).toBe(`1 match for the four-character sequence Microsoft documents for its AI text APIs. ${xrayExplanations.invisible}`);
    expect(explain('invisible', { ...found, watermark: 2 }, null)).toContain('2 matches for the four-character sequence');
    expect(explain('space', found, null)).toBe('Unusual spaces look like normal spaces but are different characters, such as no-break or narrow no-break spaces. They can break search, matching and data parsing. Cleaning normalizes them to regular spaces.');
    expect(explain('typography', found, null)).toContain('not evidence of AI authorship');
  });

  it('says when a category is empty and reports the real number of applied changes', () => {
    expect(explain('space', { invisible: 0, space: 0, typography: 0, watermark: 0 }, null)).toContain('Nothing found in this category by the current rules.');
    expect(explain('total', found, null)).toContain('No cleaning yet');
    const detail = cleanDetailed('a\u200Bb\u00A0c — d', { ...defaultOptions, typography: true });
    expect(explain('total', found, detail)).toBe('3 changes applied. Edits applied by the last cleaning with your current options. The source text is never modified.');
    expect(xrayCounts(detail.processedFindings)).toEqual({ invisible: 1, space: 1, typography: 1, watermark: 0 });
  });
});
