import { auditWriting } from '../../web/src/lib/rewrite-engine';
import { protectedEditorialProse, type EditorialOptions } from '../../web/src/lib/editorial-audit';
import { detectLanguage } from '../../web/src/engine/language';
import { nativeCadence } from '../../web/src/lib/native-cadence';
import { structureById, type Register, type StructuralId } from '../../web/src/lib/editorial-rules';
import { isUnifiedDiff } from '../../web/src/lib/code-review';

const windowSize = 30;
const longSentence = 25;
const measurements = {
  mattr: 'Mean distinct-token proportion across consecutive 30-word windows.',
  burstinessCv: 'Population standard deviation of sentence word counts divided by mean sentence length. Requires two sentences.',
  aiCadenceDensityPer100Words: 'Uncovered cadence rule matches per 100 words.',
  compositeGauge: 'Mean of the short-sentence score and the editorial cue score (0–100). Sentences over 25 words count against the first score, and each editorial cue per 100 words subtracts 10 from the second score.',
};
export const gaugeNote = 'These measurements describe observable prose and rule matches. They do not determine authorship, establish factual accuracy, or predict detector results.';

const scored = (match: { coveredBy?: string }) => match.coveredBy === undefined;
const round = (value: number) => Math.round(value * 10_000) / 10_000;
const segmenters = {
  en: { words: new Intl.Segmenter('en', { granularity: 'word' }), sentences: new Intl.Segmenter('en', { granularity: 'sentence' }) },
  zh: { words: new Intl.Segmenter('zh', { granularity: 'word' }), sentences: new Intl.Segmenter('zh', { granularity: 'sentence' }) },
};

function mattr(tokens: string[]) {
  const frequencies = new Map<string, number>();
  let distinctTotal = 0;
  for (let index = 0; index < tokens.length; index++) {
    if (index >= windowSize) {
      const expired = tokens[index - windowSize];
      const remaining = frequencies.get(expired)! - 1;
      if (remaining) frequencies.set(expired, remaining);
      else frequencies.delete(expired);
    }
    const word = tokens[index];
    frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
    if (index >= windowSize - 1) distinctTotal += frequencies.size;
  }
  return distinctTotal / ((tokens.length - windowSize + 1) * windowSize);
}

export function measureStylometry(text: string, register: Register, options: EditorialOptions) {
  // Keep the paragraph layout while excluding protected content from the metrics.
  const regions = isUnifiedDiff(text) ? [] : protectedEditorialProse(text).prose;
  let end = 0;
  const prose = regions.map(({ start, text: part }) => {
    const previous = end;
    end = start + part.length;
    return text.slice(previous, start).replace(/[^\r\n]/g, ' ') + part;
  }).join('');
  const language = options.language && options.language !== 'auto' ? options.language : detectLanguage(prose);
  const native = language === 'en' ? null : nativeCadence(text, regions, language);
  if (native && (language !== 'zh' || options.language !== undefined)) {
    const { metrics, lengths, variance, uniform } = native;
    return { language, wordCount: metrics.unit === 'word' ? metrics.totalUnits : 0, sentenceCount: lengths.length,
      status: metrics.status, mattr: null, burstinessCv: metrics.burstinessCv, aiCadenceDensityPer100Words: null,
      compositeGauge: null, nativeCadence: { ...metrics, sentenceLengths: lengths.map(sentence => sentence.words), variance, uniform }, note: gaugeNote };
  }
  const { words, sentences } = segmenters[language === 'zh' ? 'zh' : 'en'];
  const tokens: string[] = [];
  const lengths: number[] = [];
  for (const paragraph of prose.split(/\r?\n[ \t]*\r?\n/u)) {
    for (const sentence of sentences.segment(paragraph)) {
      const start = tokens.length;
      for (const word of words.segment(sentence.segment)) {
        if (word.isWordLike) tokens.push(word.segment.normalize('NFC').toLowerCase().replaceAll('’', "'"));
      }
      if (tokens.length > start) lengths.push(tokens.length - start);
    }
  }
  const wordCount = tokens.length;
  const sentenceCount = lengths.length;
  const base = { language, wordCount, sentenceCount, minimumWords: windowSize, mattrWindowWords: windowSize,
    measures: measurements, note: gaugeNote, ...(native ? { nativeCadence: native.metrics } : {}) };
  if (wordCount < windowSize) return { ...base, status: 'insufficient_length' as const,
    mattr: null, burstinessCv: null, aiCadenceDensityPer100Words: null, compositeGauge: null };

  const mean = wordCount / sentenceCount;
  const variance = lengths.reduce((sum, length) => sum + (length - mean) ** 2, 0) / sentenceCount;
  const matches = auditWriting(text, 'auto', [], register, options).matches.filter(scored);
  const cadenceCues = matches.filter(match => match.category === 'structural' &&
    structureById[match.ruleId as StructuralId]?.weight === 'cadence').length;
  const editorialCues = matches.filter(match => ['vocabulary', 'transition', 'chinese', 'structural'].includes(match.category)).length;
  const readability = 100 * (1 - lengths.filter(length => length > longSentence).length / sentenceCount);
  const editorial = Math.max(0, 100 - editorialCues * 1000 / wordCount);
  return { ...base, status: 'ok' as const,
    mattr: round(mattr(tokens)),
    burstinessCv: sentenceCount < 2 ? null : round(Math.sqrt(variance) / mean),
    aiCadenceDensityPer100Words: round(cadenceCues * 100 / wordCount),
    compositeGauge: round((readability + editorial) / 2),
  };
}

export function stylometryDelta(before: ReturnType<typeof measureStylometry>, after: ReturnType<typeof measureStylometry>) {
  if (before.language !== after.language) return { status: 'different_languages' as const, delta: null };
  if (before.status !== 'ok' || after.status !== 'ok') return { status: 'insufficient_length' as const, delta: null };
  const delta = (first: number | null, last: number | null) => first === null || last === null ? null : round(last - first);
  return { status: 'ok' as const, delta: {
    wordCount: after.wordCount - before.wordCount,
    sentenceCount: after.sentenceCount - before.sentenceCount,
    mattr: delta(before.mattr, after.mattr),
    burstinessCv: delta(before.burstinessCv, after.burstinessCv),
    aiCadenceDensityPer100Words: delta(before.aiCadenceDensityPer100Words, after.aiCadenceDensityPer100Words),
    compositeGauge: delta(before.compositeGauge, after.compositeGauge),
    ...(before.nativeCadence && after.nativeCadence ? { nativeUnits: after.nativeCadence.totalUnits - before.nativeCadence.totalUnits } : {}),
  } };
}
