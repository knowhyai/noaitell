import { detectLanguage } from '../engine/segments';

export const MAX_VOICE_SAMPLE_LENGTH = 12_000;

const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
const wordSegmenter = new Intl.Segmenter('en', { granularity: 'word' });
const firstPerson = /\b(?:i|me|my|mine|we|us|our|ours)\b|我们|咱们|我的|(?:^|[\s，。！？、])我/iu;
const conversational = /\b(?:i|we|you|they|it|he|she|that|there)[’'](?:m|re|d|ll|ve|s)\b|\b\w+n[’']t\b|\b(?:yeah|gonna|wanna|okay)\b|咱们|其实|说实话|[呀啦嘛呗吧](?=[，。！？?!\s]|$)/iu;

export function extractVoiceFingerprint(sampleText: string) {
  const text = sampleText.slice(0, MAX_VOICE_SAMPLE_LENGTH).trim();
  const language = detectLanguage(text);
  const unit = language === 'zh' ? 'characters' : 'words';
  const shortLimit = language === 'zh' ? 18 : 10;
  const lengths = Array.from(sentenceSegmenter.segment(text), ({ segment }) => {
    if (language === 'zh') return segment.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
    return Array.from(wordSegmenter.segment(segment)).filter(word => word.isWordLike).length;
  }).filter(Boolean);
  if (!lengths.length) return null;

  const units = lengths.reduce((sum, length) => sum + length, 0);
  const averageSentenceLength = units / lengths.length;
  const sentenceLengthDeviation = Math.sqrt(lengths.reduce((sum, length) => sum + (length - averageSentenceLength) ** 2, 0) / lengths.length);
  const shortSentenceRatio = lengths.filter(length => length <= shortLimit).length / lengths.length;
  const dashCount = [...text.matchAll(/—+|–/g)].filter(({ 0: dash, index }) =>
    dash !== '–' || !(/\d/.test(text[index - 1] ?? '') && /\d/.test(text[index + 1] ?? ''))).length;
  return {
    language, unit, sentenceCount: lengths.length, averageSentenceLength, sentenceLengthDeviation, shortSentenceRatio,
    sentenceLengthRange: [Math.max(1, Math.floor(averageSentenceLength - sentenceLengthDeviation)),
      Math.ceil(averageSentenceLength + sentenceLengthDeviation)] as const,
    dashesPer100Units: dashCount * 100 / units,
    firstPerson: firstPerson.test(text), conversational: conversational.test(text),
  };
}

export type VoiceFingerprint = NonNullable<ReturnType<typeof extractVoiceFingerprint>>;
