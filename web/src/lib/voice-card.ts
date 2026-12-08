import { detectLanguage } from '../engine/segments';
import { protectedEditorialProse } from './editorial-audit';
import type { Locale } from './ai-tell-engine';

export const MAX_VOICE_SAMPLES = 5;
export const MAX_SAMPLE_LENGTH = 8_000;
export const MAX_TOTAL_SAMPLE_LENGTH = 24_000;
export const MAX_EXTRA_BANS = 30;

const clichés = {
  en: ['unlock the potential', 'navigate the complexities', 'in today’s fast-paced world', 'drive meaningful change'],
  zh: ['全方位赋能', '注入新动能', '开启新篇章', '全面提质增效'],
};
const transitions = {
  en: /(?:^|[.!?]\s+)(?:\s*)(but|so|still|then|instead|for example|in practice|meanwhile)\b/gi,
  zh: /(?:^|[。！？\r\n])\s*(不过|不過|但是|后来|後來|比如|例如|接着|接著|于是|於是|其实|其實|反而)/gu,
};

function quantile(sorted: number[], q: number) {
  if (!sorted.length) return null;
  const index = (sorted.length - 1) * q;
  const lower = Math.floor(index);
  return Number((sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower)).toFixed(2));
}

export function extractVoiceCard(samples: readonly string[], locale: Locale = 'auto', extraBans: readonly string[] = []) {
  const sizes = samples.map(sample => [...sample].length);
  if (!sizes.length || sizes.length > MAX_VOICE_SAMPLES || sizes.some(size => size > MAX_SAMPLE_LENGTH) ||
    sizes.reduce((sum, size) => sum + size, 0) > MAX_TOTAL_SAMPLE_LENGTH) {
    throw new RangeError('Provide 1–5 samples within 8,000 characters each and 24,000 characters total.');
  }
  if (extraBans.length > MAX_EXTRA_BANS) throw new RangeError('Provide at most 30 extra banned phrases.');

  const excerpts = samples.map(sample => {
    const { prose } = protectedEditorialProse(sample);
    const masked = sample.split('');
    let cursor = 0;
    for (const part of prose) {
      masked.fill(' ', cursor, part.start);
      cursor = part.start + part.text.length;
    }
    masked.fill(' ', cursor);
    return masked.join('');
  });
  const language = locale === 'auto' ? detectLanguage(excerpts.join('\n')) : locale;
  const zh = language === 'zh';
  const unit = zh ? 'characters' : 'words';
  const shortLimit = zh ? 18 : 10;
  const sentenceSegmenter = new Intl.Segmenter(language, { granularity: 'sentence' });
  const wordSegmenter = new Intl.Segmenter(language, { granularity: 'word' });
  const lengths: number[] = [];
  let conciseQuestions = 0;
  const preferred = new Map<string, number>();
  const punctuation = { emDash: 0, colon: 0, question: 0, exclamation: 0 };
  for (const excerpt of excerpts) {
    for (const { segment } of sentenceSegmenter.segment(excerpt)) {
      const length = zh ? (segment.match(/[\p{L}\p{N}]/gu)?.length ?? 0)
        : [...wordSegmenter.segment(segment)].filter(word => word.isWordLike).length;
      if (!length) continue;
      lengths.push(length);
      if (length <= shortLimit && /[?？]\s*$/u.test(segment)) conciseQuestions++;
    }
    punctuation.emDash += excerpt.match(/—+/gu)?.length ?? 0;
    punctuation.colon += excerpt.match(/(?<!\d)[:：]|[:：](?!\d)/gu)?.length ?? 0;
    punctuation.question += excerpt.match(/[?？]+/gu)?.length ?? 0;
    punctuation.exclamation += excerpt.match(/[!！]+/gu)?.length ?? 0;
    for (const hit of excerpt.matchAll(transitions[language])) {
      const transition = hit[1].toLowerCase();
      preferred.set(transition, (preferred.get(transition) ?? 0) + 1);
    }
  }
  lengths.sort((a, b) => a - b);
  const units = lengths.reduce((sum, length) => sum + length, 0);
  const median = quantile(lengths, 0.5), q1 = quantile(lengths, 0.25), q3 = quantile(lengths, 0.75);
  const shortSentenceShare = lengths.length ? lengths.filter(length => length <= shortLimit).length / lengths.length : null;
  const punctuationSignature = {
    per: 1000, unit,
    emDash: rate(punctuation.emDash), colon: rate(punctuation.colon),
    question: rate(punctuation.question), exclamation: rate(punctuation.exclamation),
  };
  function rate(count: number) {
    return units ? Number((count * 1000 / units).toFixed(2)) : null;
  }
  const preferredTransitions = [...preferred].filter(([, count]) => count >= 2).sort((a, b) => b[1] - a[1])
    .slice(0, 5).map(([text, count]) => ({ text, count }));
  const ruleOverrides = [
    ...(punctuation.emDash ? [zh ? '保留作者自然使用的破折号。' : 'Keep the author’s natural em dashes.'] : []),
    ...(conciseQuestions ? [zh ? '保留样本可见的简短问句节奏。' : 'Keep the author’s concise questions.'] : []),
    ...(preferredTransitions.length ? [zh ? '保留作者常用的自然过渡词。' : 'Keep the author’s recurring transitions.'] : []),
  ];
  const voiceCard = { language, unit, sentenceCount: lengths.length,
    sentenceLength: { median, iqr: q1 === null || q3 === null ? null : Number((q3 - q1).toFixed(2)), q1, q3 },
    shortSentenceShare, shortSentenceLimit: shortLimit, punctuationSignature, preferredTransitions, ruleOverrides };

  const bans = new Map<string, string>();
  for (const phrase of [...clichés[language], ...extraBans]) {
    const clean = phrase.trim().replace(/\s+/gu, ' ');
    const key = clean.normalize('NFKC').toLowerCase().replaceAll('’', "'");
    if (clean && !bans.has(key)) bans.set(key, clean);
  }
  const banList = [...bans.values()];
  const measurements = lengths.length ? (zh
    ? `- 句长中位数 ${median} 字，中间一半为 ${q1}–${q3} 字。短句占 ${Math.round(shortSentenceShare! * 100)}%。\n- 每千字标点频次（破折号、冒号、问号、叹号）为 ${punctuationSignature.emDash} / ${punctuationSignature.colon} / ${punctuationSignature.question} / ${punctuationSignature.exclamation}。`
    : `- Median sentence length ${median} ${unit}. Middle half ${q1}–${q3}. Short sentences ${Math.round(shortSentenceShare! * 100)}%.\n- Punctuation per 1,000 ${unit} (em dash, colon, question, exclamation) ${punctuationSignature.emDash} / ${punctuationSignature.colon} / ${punctuationSignature.question} / ${punctuationSignature.exclamation}.`)
    : (zh ? '- 样本没有可测量的正文。' : '- The excerpts contain no measurable prose.');
  const observed = preferredTransitions.length ? [`- ${zh ? '常用过渡' : 'Recurring transitions'} · ${preferredTransitions.map(({ text }) => text).join(', ')}`] : [];
  return { voiceCard, banList, portablePromptBlock: [
    '## Voice Card',
    zh ? '以实测习惯为参考。作者习惯优先于通用编辑规则。' : 'Use the observed habits as a guide. Author habits take precedence over generic editing rules.',
    measurements, ...observed, ...ruleOverrides.map(rule => `- ${rule}`), '',
    '## Do-Not-Say List',
    zh ? '以下字面短语供检查。保留引文、术语和作者有意保留的用语。' : 'Review these literal phrases in context. Preserve quotations, terms, and deliberate author wording.',
    ...banList.map(phrase => `- ${JSON.stringify(phrase)}`),
  ].join('\n') };
}
