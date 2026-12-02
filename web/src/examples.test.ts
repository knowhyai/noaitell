import { describe, expect, it } from 'vitest';
import { analyze, clean, defaultOptions } from './engine';
import { WORD_LIMIT, countWords } from './quota';
import { examples } from './examples';
import { xrayCounts } from './xray';

const byRule = (text: string) => analyze(text).findings.reduce<Record<string, number>>((map, f) => (map[f.ruleId] = (map[f.ruleId] || 0) + 1, map), {});
const banned = ['bypass', 'undetectable', 'beat ai detectors', '100% remove watermark', 'guarantee'];

describe('one-click examples', () => {
  it('offers three distinct, short samples with honest labels', () => {
    expect(examples.map(e => e.id)).toEqual(['chatgpt', 'stress', 'typography']);
    expect(new Set(examples.map(e => e.label)).size).toBe(3);
    for (const example of examples) {
      expect(countWords(example.text)).toBeLessThanOrEqual(WORD_LIMIT);
      for (const phrase of banned) expect(`${example.label} ${example.title}`.toLowerCase()).not.toContain(phrase);
    }
  });

  it('Hidden spaces & dashes: zero-width spaces, a narrow no-break space, dashes and formulaic openers', () => {
    const { text } = examples[0];
    expect(xrayCounts(analyze(text).findings)).toEqual({ invisible: 4, space: 1, typography: 3, watermark: 0 });
    expect(byRule(text)).toEqual({ CHAR01: 5, LINK01: 1, CITE01: 1, PUNC01: 3, EN10: 1, EN08: 1, EN05: 1 });
    const cleaned = clean(text, defaultOptions);
    expect(analyze(cleaned.text).invisibleCount).toBe(0);
    expect(cleaned.text).toContain('following rules — it');
    expect(cleaned.text).toContain('As Dr. Evans puts it');
    expect(cleaned.text).not.toContain('utm_source');
  });

  it('Zero-width stress test: every hidden character is found, emoji and script joiners survive', () => {
    const { text } = examples[1];
    expect(xrayCounts(analyze(text).findings)).toEqual({ invisible: 16, space: 2, typography: 0, watermark: 1 });
    expect(byRule(text)).toEqual({ CHAR01: 18 });
    const cleaned = clean(text, defaultOptions);
    expect(cleaned).toMatchObject({ processed: 18, remaining: 0 });
    expect(analyze(cleaned.text).invisibleCount).toBe(0);
    // Words split by zero-width characters are restored; emoji sequences and Persian keep their joiners.
    expect(cleaned.text).toContain('The quick brown fox jumps over the lazy dog.');
    expect(cleaned.text).toContain('like document, and');
    expect(cleaned.text).toContain('10 AM and a no-break space in 100 kg.');
    expect(cleaned.text).toContain('👩🏽‍💻 developer ships ❤️‍🔥 features');
    expect(cleaned.text).toContain('می\u200cروم keeps its joiner');
    expect(cleaned.text).toContain('right here: End of sample.');
    expect(cleaned.text.startsWith('\uFEFF')).toBe(false);
  });

  it('Curly quotes & mixed typography: English punctuation is listed, Chinese punctuation is not penalized', () => {
    const { text } = examples[2];
    expect(xrayCounts(analyze(text).findings)).toEqual({ invisible: 1, space: 2, typography: 8, watermark: 0 });
    expect(byRule(text)).toEqual({ CHAR01: 3, MD01: 4, LINK01: 1, CITE01: 1, WS01: 2, PUNC01: 8, ZH01: 1, ZH04: 1, ZH05: 1 });
    const quoted = analyze(text).findings.filter(f => f.ruleId === 'PUNC01').map(f => text.slice(Math.max(0, f.start - 3), f.end));
    // The eight punctuation findings all sit in the English sentences (an ASCII run precedes each).
    expect(quoted.every(slice => /^[\x09-\x7E]*[“”‘’…—]$/.test(slice))).toBe(true);
    const cleaned = clean(text, defaultOptions);
    expect(cleaned).toMatchObject({ processed: 10, remaining: 12 });
    expect(analyze(cleaned.text).invisibleCount).toBe(0);
    expect(cleaned.text).toContain('leaves at 10 pm.');
    // Review-only findings are never rewritten.
    expect(cleaned.text).toContain('“Can we talk?”');
    expect(cleaned.text).toContain('这不仅仅是技术问题，更是一个沟通问题。');
    expect(cleaned.text).toContain('【†source】');
  });
});
