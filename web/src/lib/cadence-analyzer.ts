import type { AuditLanguage } from '../engine/language';
import { auditAiTells, editorialProse, type Locale } from './ai-tell-engine';
import { editorialSentences } from './editorial-sentences';
import type { Register } from './editorial-rules';

const chineseOpeners = /^(此外|另外|同时|因此|首先|其次|最后|不过|但是|总之|我们|然而)/u;

export function analyzeReadabilityCadence(text: string, locale: Locale = 'auto') {
  const { rhythm } = auditAiTells(text, locale);
  return cadenceFromRhythm(text, rhythm, locale);
}

export function cadenceFromRhythm(text: string, rhythm: ReturnType<typeof auditAiTells>['rhythm'], locale: Locale | AuditLanguage = 'auto', register: Register = 'general', protectedProse?: { text: string; start: number }[]) {
  const segmenter = new Intl.Segmenter(locale === 'auto' ? 'en' : locale, { granularity: 'word' });
  const words = (value: string) => [...segmenter.segment(value)].filter(word => word.isWordLike);
  const prose = protectedProse ?? editorialProse(text, register);
  const proseSentences = prose.flatMap(part => editorialSentences(part.text, part.start)).filter(sentence => words(sentence.text).length);
  const starters = proseSentences.map(sentence => {
    const value = sentence.text.trimStart().replace(/^["“‘(]+/u, '');
    return chineseOpeners.exec(value)?.[0] ?? words(value)[0]?.segment.toLowerCase() ?? '';
  });
  const repetitiveOpeners: { opener: string; startSentence: number; count: number }[] = [];
  for (let first = 0, next = 1; next <= starters.length; next++) {
    if (next < starters.length && starters[first] === starters[next]) continue;
    if (starters[first] && next - first >= 3) repetitiveOpeners.push({ opener: starters[first], startSentence: first + 1, count: next - first });
    first = next;
  }
  const triadPattern = /\b[\p{L}\p{N}][\p{L}\p{N}'’ -]{0,36},\s*[\p{L}\p{N}][\p{L}\p{N}'’ -]{0,36},?\s+(?:and|or)\s+[\p{L}\p{N}]/iu;
  const triadicSentences = proseSentences.flatMap(({ text: sentence }, i) =>
    triadPattern.test(sentence) || /[\p{Script=Han}]{1,12}、[\p{Script=Han}]{1,12}(?:、|和|及)[\p{Script=Han}]/u.test(sentence) ? [i + 1] : []);
  const paragraphs = text.split(/(?:\r?\n[ \t]*){2,}/).filter(paragraph => paragraph.trim()).map((paragraph, i) => {
    const paragraphWords = words(paragraph).length;
    const sentenceCount = editorialSentences(paragraph).length;
    return { paragraph: i + 1, words: paragraphWords, sentenceCount,
      overlong: paragraphWords >= 120 || (paragraphWords >= 65 && sentenceCount <= 2) };
  });
  const suggestions = [
    ...(!protectedProse && rhythm.uniform ? ['The sentences are similar in length. Try a short sentence for the main claim, with detail in the next one.'] : []),
    ...(protectedProse ? [] : repetitiveOpeners).map(item => `${item.count} consecutive sentences start with “${item.opener}”. Vary an opener near sentence ${item.startSentence}.`),
    ...(!protectedProse && triadicSentences.length >= 2 ? [`Sentences ${triadicSentences.slice(0, 6).join(', ')} use three-part lists. Keep the strongest item or explain why each one matters.`] : []),
    ...paragraphs.filter(item => item.overlong).map(item => `Paragraph ${item.paragraph} runs to ${item.words} words. Start a new paragraph where the topic shifts.`),
  ];
  const mean = rhythm.sentenceLengths.reduce((sum, length) => sum + length, 0) / Math.max(1, rhythm.sentenceCount);
  return { ...rhythm, burstiness: rhythm.variance === null ? null : Math.sqrt(rhythm.variance) / mean,
    repetitiveOpeners, triadicSentences, paragraphs, suggestions };
}
