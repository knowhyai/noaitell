import { describe, expect, it } from 'vitest';
import { auditAiTells, cleanInvisibleChars, fixEmDashes, generateHumanizePrompt, stripAiMarkdown } from './ai-tell-engine';
import { chinese, transitions, vocabulary } from './tell-lexicon';

describe('editorial AI tell engine', () => {
  it('ships more than 120 distinct bilingual expressions and matches them with the same deterministic rules', () => {
    const phrases = [...vocabulary, ...transitions, ...chinese];
    expect(new Set(phrases).size).toBe(phrases.length);
    expect(phrases.length).toBeGreaterThan(120);
    for (const phrase of phrases) {
      const result = auditAiTells(phrase);
      expect(result.matches, phrase).toEqual(expect.arrayContaining([expect.objectContaining({ text: phrase, start: 0, end: phrase.length })]));
    }
  });

  it('audits curly English transitions and Chinese rhetorical cues with exact spans and locale filtering', () => {
    const text = 'It’s worth noting that we leverage this tool.\n不仅可以赋能团队，更能深度剖析数据。';
    const result = auditAiTells(text);
    expect(result.matches).toEqual(expect.arrayContaining([
      expect.objectContaining({ text: 'It’s worth noting that', category: 'transition', line: 1 }),
      expect.objectContaining({ text: 'leverage', replacement: 'use' }),
      expect.objectContaining({ text: '赋能', category: 'chinese', line: 2 }),
      expect.objectContaining({ label: '不仅……更……', category: 'structural', line: 2 }),
    ]));
    for (const match of result.matches) expect(text.slice(match.start, match.end)).toBe(match.text);
    expect(auditAiTells(text, 'en').matches.some(match => match.category === 'chinese')).toBe(false);
    expect(auditAiTells(text, 'zh').matches.some(match => match.category === 'vocabulary')).toBe(false);
    expect(auditAiTells('delved robustness `robust`').counts.clichés).toBe(0);
  });

  it('reports controls and tags with per-character UTF-16 spans, UTF-8 offsets, occurrence counts and a replacement report', () => {
    const sample = '稿😀\u200B\uFEFF\u00A0a\u00AD\u200F\u{E0061}。\n字\u200B';
    const result = auditAiTells(sample);
    expect(result.matches.filter(match => match.category === 'invisible').map(({ label, codePoint, start, end, byteOffset, line }) =>
      [label, codePoint, start, end, byteOffset, line])).toEqual([
      ['ZWSP', 'U+200B', 3, 4, 7, 1], ['BOM', 'U+FEFF', 4, 5, 10, 1], ['NBSP', 'U+00A0', 5, 6, 13, 1],
      ['SHY', 'U+00AD', 7, 8, 16, 1], ['RLM', 'U+200F', 8, 9, 18, 1], ['TAG', 'U+E0061', 9, 11, 21, 1],
      ['ZWSP', 'U+200B', 14, 15, 32, 2],
    ]);
    const clean = cleanInvisibleChars(sample);
    expect(clean.text).toBe('稿😀 a。\n字');
    expect(clean.removedCount).toBe(7);
    expect(clean.report.find(row => row.codePoint === 'U+200B')).toMatchObject({ label: 'ZWSP', count: 2, replacement: '' });
    expect(clean.report.find(row => row.codePoint === 'U+E0061')).toMatchObject({ label: 'TAG', count: 1 });
  });

  it('keeps meaningful emoji, language joiners, and subdivision tags while normalizing accidental spacing', () => {
    const joined = '👩🏽‍💻 می\u200Cروم 🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}';
    const text = joined + '\u200B\u3000“Hi”';
    expect(cleanInvisibleChars(text, true)).toMatchObject({ text: joined + ' "Hi"', removedCount: 2, normalizedQuotes: 2 });
    expect(auditAiTells(joined).weights.invisible).toBe(0);
  });

  it.each([
    ['comma', 'The draft, still incomplete, needs review.'],
    ['hyphen', 'The draft-still incomplete-needs review.'],
    ['space-hyphen', 'The draft - still incomplete - needs review.'],
    ['parens', 'The draft (still incomplete) needs review.'],
    ['period', 'The draft. Still incomplete. Needs review.'],
  ] as const)('uses the %s rule and counts each dash', (rule, output) => {
    expect(fixEmDashes('The draft — still incomplete — needs review.', rule)).toEqual({ text: output, changes: { dashes: 2, quotes: 0 } });
  });

  it('preserves numeric ranges and code and straightens quotes on request', () => {
    expect(fixEmDashes('a note. already lowercase — other text. 2020–2025 `a–b` “quote”', 'period', true)).toEqual({
      text: 'a note. already lowercase. Other text. 2020–2025 `a–b` "quote"', changes: { dashes: 1, quotes: 2 },
    });
  });

  it('cleans Markdown and numeric citations, preserves code content and respects paragraph preferences', () => {
    const source = '### Update\n\n- **Wins:** We shipped a draft [1].\n\n\nSee _notes_.\n\n```js\nconst a = [1];\n```';
    expect(stripAiMarkdown(source)).toEqual({ text: 'Update\n\nWins: We shipped a draft.\n\nSee notes.\n\nconst a = [1];', changed: true });
    expect(stripAiMarkdown(source, false).text).toBe('Update Wins: We shipped a draft. See notes. const a = [1];');
    expect(stripAiMarkdown('Use `items[1]` and `_raw_` here [3].').text).toBe('Use items[1] and _raw_ here.');
    expect(stripAiMarkdown('Plain copy.')).toEqual({ text: 'Plain copy.', changed: false });
    expect(stripAiMarkdown('a\n\n\nb')).toEqual({ text: 'a\n\nb', changed: true });
  });

  it('scores observed dashes, countable artifacts and uniform rhythm with visible weights', () => {
    const result = auditAiTells('We write — clearly. We read slowly. We edit words.');
    expect(result.rhythm).toEqual({ sentenceCount: 3, sentenceLengths: [3, 3, 3], variance: 0, uniform: true });
    expect(result.counts).toMatchObject({ emDashes: 1, punctuation: 1, structural: 1 });
    expect(result.emDashesPer100Words).toBeCloseTo(100 / 9);
    expect(result.score).toBe(Object.values(result.weights).reduce((sum, weight) => sum + weight, 0));
    expect(auditAiTells('leverage\u200B — this. '.repeat(40)).score).toBeLessThanOrEqual(100);
    expect(auditAiTells('').score).toBe(0);
    expect(auditAiTells('Just one sentence.').rhythm.variance).toBeNull();
  });

  it('produces line-referenced instructions grounded in the draft and the requested tone', () => {
    const { prompt } = generateHumanizePrompt('I edited today.\nLet’s unpack the results.\u200B', 'technical');
    expect(prompt).toContain('technical tone');
    expect(prompt).toContain('Line 2, transition, "Let’s unpack"');
    expect(prompt).toContain('Line 2, invisible, "U+200B"');
    expect(prompt).not.toContain('U+FEFF');
    expect(prompt).toContain(JSON.stringify('I edited today.\nLet’s unpack the results.\u200B'));
  });
});
