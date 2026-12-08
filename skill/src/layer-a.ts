import { cleanInvisibleChars, fixEmDashes } from '../../web/src/lib/ai-tell-engine';
import { protectedEditorialProse } from '../../web/src/lib/editorial-audit';
import { editorialSentences } from '../../web/src/lib/editorial-sentences';
import { isUnifiedDiff } from '../../web/src/lib/code-review';

export const antiFakeVoice = {
  en: 'Anti-Fake-Voice Guard. Never invent first-person anecdotes, imply personal experience, force contrarianism, perform candor, or introduce an artificial persona. Preserve deliberate rough edges, the author’s point of view, and domain terminology. Ask the author for missing examples or evidence.',
  zh: '防伪文风约束。不得编造第一人称轶事或暗示亲历，不要刻意唱反调、表演坦率或虚构人设。保留作者有意留下的棱角、叙述视角和领域术语。缺少案例或证据时请作者补充。',
};

function cleanPass(text: string) {
  const protectedParts = protectedEditorialProse(text, { keepQuoteDelimiters: false }).prose;
  const sentences = editorialSentences(text);
  let cursor = 0;
  let sentenceIndex = 0;
  let removedInvisibleCount = 0;
  let cleanedText = '';
  for (const part of protectedParts) {
    cleanedText += text.slice(cursor, part.start);
    const end = part.start + part.text.length;
    let start = part.start;
    while (start < end) {
      while (sentenceIndex < sentences.length &&
        sentences[sentenceIndex].start + sentences[sentenceIndex].text.length <= start) sentenceIndex++;
      const sentence = sentences[sentenceIndex];
      const next = sentence ? Math.min(end, sentence.start + sentence.text.length) : end;
      const source = text.slice(start, next);
      const locale = sentence?.language === 'zh' ? 'zh' : 'en';
      const invisible = cleanInvisibleChars(source, true, locale);
      removedInvisibleCount += invisible.removedCount;
      // Preserve the meaning of numeric ranges written with an em dash.
      let dashes = invisible.text.replace(/(?<=\d)—(?=\d)/gu, '-');
      const lineStart = text.lastIndexOf('\n', start - 1) + 1;
      if (locale === 'en') {
        // An ASCII hyphen with a following space would create a Markdown list item.
        dashes = dashes.replace(/^([ \t]*)[—–](?=[ \t])/gmu, (match, indent: string, offset: number) =>
          offset > 0 || /^[ \t]*$/u.test(text.slice(lineStart, start)) ? indent + '--' : match);
      }
      cleanedText += fixEmDashes(dashes, 'space-hyphen', false, locale).text;
      start = next;
    }
    cursor = end;
  }
  return { cleanedText: cleanedText + text.slice(cursor), removedInvisibleCount };
}

export function layerA(input: string) {
  if (isUnifiedDiff(input)) return { cleanedText: input, removedInvisibleCount: 0, replacements: [] };
  let text = input;
  let removedInvisibleCount = 0;
  // Removing an artifact can expose punctuation or change a Markdown boundary.
  // Return only a stable result so the same pass is safe on both sides of an edit.
  for (let pass = 0; pass < 8; pass++) {
    const result = cleanPass(text);
    removedInvisibleCount += result.removedInvisibleCount;
    if (result.cleanedText === text) return { cleanedText: text, removedInvisibleCount, replacements: [] };
    text = result.cleanedText;
  }
  throw new Error('Layer A did not stabilize. Review the punctuation and formatting locally.');
}
