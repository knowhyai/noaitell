import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import golden from './golden-hashes.json';
import { analyze, clean, defaultOptions, emojiSafeInvisible, scaffoldChainCount } from './index';
import { corpusCases } from './test-corpus';
import { describeInvisible, invisible, microsoftMark, spaceLike } from './characters';
import { meaningfulJoiner } from './characters';

const variants = [
  defaultOptions,
  { ...defaultOptions, typography: true, homoglyph: true, plainText: false },
  { invisible: false, markdown: false, typography: false, tracking: false, whitespace: false, homoglyph: false, plainText: false },
  { invisible: true, markdown: false, typography: true, tracking: true, whitespace: true, homoglyph: true, plainText: true },
];

describe('golden corpus: R2 engine performance work must not change any result', () => {
  it('matches the hashes recorded from the engine before the change, case by case', () => {
    const cases = corpusCases();
    expect(cases).toHaveLength(golden.hashes.length);
    const changed: number[] = [];
    for (const [index, text] of cases.entries()) {
      const first = analyze(text);
      const results: unknown[] = [first];
      results.push(analyze(text, new Set(first.findings.slice(0, 3).map(f => f.id))));
      results.push(analyze(text, new Set(first.findings.filter((_, k) => k % 2 === 0).map(f => f.id))));
      const ignored = new Set(first.findings.slice(1, 4).map(f => f.id));
      // Long cases keep every analysis pass but only the default cleaning pair, to bound test time.
      for (const v of (text.length > 5000 ? variants.slice(0, 1) : variants)) results.push(clean(text, v), clean(text, v, ignored));
      // Same record shape as the reference run that produced golden-hashes.json.
      const hash = createHash('sha256').update(JSON.stringify({ text, len: text.length, results, safe: emojiSafeInvisible(text) })).digest('hex').slice(0, 20);
      if (hash !== golden.hashes[index]) changed.push(index);
    }
    expect(changed).toEqual([]);
  });

  it('covers every rule and every invisible character in the corpus, so the hashes are not vacuous', () => {
    const findings = corpusCases().flatMap(text => analyze(text).findings);
    for (const rule of ['CHAR01', 'CHAR02', 'MD01', 'LINK01', 'CITE01', 'WS01', 'PUNC01', 'EN01', 'EN02', 'EN05', 'EN08', 'EN10', 'ZH01', 'ZH02', 'ZH04', 'ZH05', 'ZH06']) {
      expect(findings.some(f => f.ruleId === rule), rule).toBe(true);
    }
    expect(corpusCases().some(text => analyze(text).scaffoldChains > 0)).toBe(true);
    const matched = new Set(findings.filter(f => f.ruleId === 'CHAR01').map(f => f.text));
    for (const char of ['\u200B', '\u2060', '\u00AD', '\uFEFF', '\u200E', '\u200F', '\u202A', '\u202E', '\u2066', '\u2069', '\u200C', '\u200D', '\u00A0', '\u202F', '\u2000', '\u200A', '\u3000', microsoftMark]) {
      expect(matched.has(char), JSON.stringify(char)).toBe(true);
    }
  });
});

describe('invisible character catalogue stays in step with the detection pattern', () => {
  it('keeps the detection pattern exactly as it was', () => {
    expect(invisible.source).toBe(String.raw`\u200B\u034F\u2060\u200B|[\u200B\u2060\u00AD\uFEFF\u200E\u200F\u202A-\u202E\u2066-\u2069\u200C\u200D\u00A0\u202F\u2000-\u200A\u3000]`);
    expect(invisible.flags).toBe('g');
  });

  it('labels every single character the pattern matches, and nothing else', () => {
    // The character class is the second alternative of the pattern, after the Microsoft sequence.
    const single = new RegExp(`^(?:${invisible.source.slice(invisible.source.indexOf('|[') + 1)})$`);
    for (let code = 0; code <= 0xFFFF; code++) {
      const char = String.fromCharCode(code);
      const info = describeInvisible(char);
      // Unlisted characters fall back to the code point as the label.
      expect(info.label !== info.codePoints[0], `U+${code.toString(16)}`).toBe(single.test(char));
      expect(info.group === 'space').toBe(spaceLike.test(char));
    }
  });

  it('describes the Microsoft sequence as one watermark badge', () => {
    const info = describeInvisible(microsoftMark);
    expect(info).toEqual({ label: 'MSWM', name: 'Microsoft watermark sequence', group: 'watermark', codePoints: ['U+200B', 'U+034F', 'U+2060', 'U+200B'] });
    expect(analyze(`Hello${microsoftMark} world`).findings.filter(f => f.ruleId === 'CHAR01').map(f => describeInvisible(f.text).label)).toEqual(['MSWM']);
  });

  it('gives space-like characters the space group and readable labels', () => {
    expect(describeInvisible('\u202F')).toEqual({ label: 'NNBSP', name: 'Narrow no-break space', group: 'space', codePoints: ['U+202F'] });
    expect(describeInvisible('\u00AD')).toEqual({ label: 'SHY', name: 'Soft hyphen', group: 'invisible', codePoints: ['U+00AD'] });
    expect(describeInvisible('\u00A0').group).toBe('space');
    expect(describeInvisible('\u3000').group).toBe('space');
    expect(describeInvisible('\u200B').group).toBe('invisible');
    expect(describeInvisible('\uFEFF').label).toBe('BOM');
  });
});

describe('large-text performance guard', () => {
  const repeat = (seed: string, length: number) => { let s = ''; while (s.length < length) s += seed; return s.slice(0, length); };
  const cpu = (fn: () => unknown) => { const before = process.cpuUsage(); fn(); const used = process.cpuUsage(before); return (used.user + used.system) / 1000; };

  it('keeps joiner-heavy, ordinal-heavy and exemption-heavy text near-linear', () => {
    const emoji = repeat('The team shipped 👩🏽‍💻 work and ❤️‍🔥 support today. First we planned. Second we built. Third we shipped. ', 200_000);
    const fences = repeat('```js\nconst a = 1;\n```\n\ntext after code block\n\n', 600_000);
    const links = repeat("In today's fast-paced digital world, it's important to note that this matters. Visit [our guide](https://example.com/guide?utm_source=chatgpt.com&id=42) for more.\n\n", 600_000);
    // The previous implementation needed 20 s, 3 s and 4 s+ of CPU here; quadratic regressions fail this bound.
    expect(cpu(() => analyze(emoji))).toBeLessThan(4000);
    expect(cpu(() => analyze(fences))).toBeLessThan(4000);
    expect(cpu(() => analyze(links))).toBeLessThan(4000);
    expect(cpu(() => scaffoldChainCount(repeat('First, gather data. Second, clean it. Third, publish. ', 600_000)))).toBeLessThan(3000);
  });

  it('treats joiners next to modifiers and astral symbols exactly like the reference', () => {
    const reference = (text: string, index: number) => {
      const before = [...text.slice(0, index)];
      const after = [...text.slice(index + 1)];
      const modifier = /[\p{M}\p{Emoji_Modifier}]/u;
      while (before.length && modifier.test(before.at(-1)!)) before.pop();
      while (after.length && modifier.test(after[0])) after.shift();
      const neighbor = /[\p{L}\p{Extended_Pictographic}\p{S}]/u;
      return neighbor.test(before.at(-1) || '') && neighbor.test(after[0] || '');
    };
    const pieces = ['a', 'Z', '中', '👩', '🏽', '💻', '❤', '\uFE0F', 'e', '\u0301', 'द', 'े', 'ی', '\u200C', '\u200D', '\u200B', ' ', '.', '\uD800', '\uDC00', '\u20D0', '🇨', '🇳', '1', '$'];
    let state = 12345;
    const next = () => (state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let round = 0; round < 4000; round++) {
      let text = '';
      const length = 1 + Math.floor(next() * 8);
      for (let i = 0; i < length; i++) text += pieces[Math.floor(next() * pieces.length)];
      const index = Math.floor(next() * (text.length + 1));
      const probe = text.slice(0, index) + (next() < 0.5 ? '\u200D' : '\u200C') + text.slice(index);
      expect(meaningfulJoiner(probe, index)).toBe(reference(probe, index));
    }
  });
});
