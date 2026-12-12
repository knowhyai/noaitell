import type { AuditLanguage } from '../engine/language';
import { editorialSentences } from './editorial-sentences';

type Part = { text: string; start: number };
type NativeLanguage = Exclude<AuditLanguage, 'en'>;
const cjk = { zh: /\p{Script=Han}/gu, ja: /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}ー]/gu };
const counts = (text: string, language: NativeLanguage) => language === 'zh' || language === 'ja'
  ? (text.match(cjk[language])?.length ?? 0)
  : (text.match(/\p{L}[\p{L}\p{M}]*(?:[’'-]\p{L}[\p{L}\p{M}]*)*/gu)?.length ?? 0);

function ngrams(prose: string, size: number) {
  const frequencies = new Map<string, number>();
  let total = 0;
  for (const hit of prose.matchAll(/\p{Script=Han}+/gu)) {
    const chars = [...hit[0]];
    for (let i = 0; i <= chars.length - size; i++) {
      const gram = chars.slice(i, i + size).join('');
      frequencies.set(gram, (frequencies.get(gram) ?? 0) + 1);
      total++;
    }
  }
  let repeated = 0;
  for (const n of frequencies.values()) if (n > 1) repeated += n;
  return { total, unique: frequencies.size, lexicalDiversity: total ? frequencies.size / total : null,
    repetitionRate: total ? repeated / total : null };
}

export function nativeCadence(source: string, prose: readonly Part[], language: NativeLanguage) {
  // Mask protected spans so an inline link or code span cannot create a sentence boundary.
  let end = 0;
  const masked = prose.map(part => {
    const previous = end;
    end = part.start + part.text.length;
    return source.slice(previous, part.start).replace(/[^\r\n]/gu, ch => ' '.repeat(ch.length)) + part.text;
  }).join('').replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+|\b[vV]?\d+(?:\.\d+)+\b/gmu, hit => ' '.repeat(hit.length));
  const pieces = language === 'zh' || language === 'ja'
    ? [...masked.matchAll(language === 'zh' ? /[^。！？；\r\n]+[。！？；]?/gu : /[^。！？\r\n]+[。！？]?/gu)]
      .map(hit => ({ text: hit[0].trim(), start: hit.index + hit[0].length - hit[0].trimStart().length }))
    : editorialSentences(masked);
  const lengths = pieces.map(piece => ({ ...piece, words: counts(piece.text, language) })).filter(piece => piece.words > 0);
  const totalUnits = lengths.reduce((sum, sentence) => sum + sentence.words, 0);
  const mean = totalUnits / Math.max(1, lengths.length);
  const variance = lengths.length < 2 ? null : lengths.reduce((sum, sentence) => sum + (sentence.words - mean) ** 2, 0) / lengths.length;
  const burstinessCv = variance === null ? null : Math.sqrt(variance) / mean;
  const minimumUnits = language === 'zh' ? 60 : language === 'ja' ? 50 : 30;
  const enough = totalUnits >= minimumUnits;
  const bigrams = enough && language === 'zh' ? ngrams(masked, 2) : null;
  const trigrams = enough && language === 'zh' ? ngrams(masked, 3) : null;
  // For sustained Chinese prose allow modest variation, but exclude a
  // short punch line or a long explanation even when the overall CV is low.
  const flatChinese = language === 'zh' && lengths.length >= 6 && burstinessCv !== null && burstinessCv <= 0.25
    && lengths.every(({ words }) => words >= 8 && words <= 32 && Math.abs(words - mean) <= mean * 0.4)
    && lengths.reduce((max, s) => Math.max(max, s.words), 0) - lengths.reduce((min, s) => Math.min(min, s.words), Infinity) <= 14;
  return {
    lengths, variance, uniform: enough && lengths.length >= 3 && burstinessCv !== null && (burstinessCv <= 0.12 || flatChinese),
    metrics: { unit: language === 'zh' ? 'han-character' as const : language === 'ja' ? 'japanese-character' as const : 'word' as const,
      totalUnits, minimumUnits, status: enough ? 'ok' as const : 'insufficient_length' as const,
      burstinessCv, bigrams, trigrams },
  };
}
