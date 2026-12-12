import { auditAiTells, cleanInvisibleChars, editorialProse, fixEmDashes, stripAiMarkdown, type Locale, type Tell } from './ai-tell-engine';
import { applyEdits, styleMatches, type StyleRule } from './style-guide';
import { registerPresets, type Register, type StructuralId } from './editorial-rules';
import { rewriteAlternatives } from './tell-lexicon';
import { isUnifiedDiff } from './code-review';
import { protectedEditorialProse, type EditorialOptions } from './editorial-audit';
import { legacyLanguage } from '../engine/segments';

export const isCliché = (tell: Tell) => ['vocabulary', 'transition', 'chinese'].includes(tell.category);

export function auditWriting(text: string, locale: Locale = 'auto', rules: readonly StyleRule[] = [], register: Register = 'general', options?: EditorialOptions) {
  const audit = auditAiTells(text, locale, true, register, options);
  const shells = audit.matches.filter(match => match.category === 'structural' && !match.matchedText && match.ruleId !== 'uniform-rhythm');
  const prose = rules.length && options?.language && audit.language !== 'en' ? protectedEditorialProse(text, { regional: true }).prose
    : rules.length && (register === 'technical' || isUnifiedDiff(text)) ? editorialProse(text, register) : null;
  let partIndex = 0;
  let shellIndex = 0;
  const custom = styleMatches(text, rules).filter(match => {
    if (!prose) return true;
    while (partIndex < prose.length && prose[partIndex].start + prose[partIndex].text.length <= match.start) partIndex++;
    const part = prose[partIndex];
    return part && match.start >= part.start && match.end <= part.start + part.text.length;
  }).map(match => {
    while (shellIndex < shells.length && shells[shellIndex].end <= match.start) shellIndex++;
    const shell = shells[shellIndex];
    return shell && shell.start < match.end ? { ...match, coveredBy: shell.ruleId as StructuralId } : match;
  });
  let ruleIndex = 0;
  const builtIn = audit.matches.filter(tell => {
    if (!isCliché(tell)) return true;
    while (ruleIndex < custom.length && custom[ruleIndex].end <= tell.start) ruleIndex++;
    return !custom[ruleIndex] || custom[ruleIndex].start >= tell.end;
  });
  const unclaimedCustom = custom.filter(match => !match.coveredBy);
  const clichés = builtIn.filter(tell => isCliché(tell) && !tell.coveredBy).length + unclaimedCustom.length;
  const weights = { ...audit.weights, clichés: Math.min(40, clichés * registerPresets[register].lexical) };
  return {
    ...audit, weights, score: Object.values(weights).reduce((sum, points) => sum + points, 0),
    counts: { ...audit.counts, clichés, custom: custom.length },
    matches: [...custom, ...builtIn].sort((a, b) => a.start - b.start),
  };
}

function leadingCue(text: string, start: number) {
  let at = start;
  while (at > 0 && /[ \t\r"“‘(]/u.test(text[at - 1])) at--;
  return at === 0 || /[.!?。！？\n]/u.test(text[at - 1]);
}

function matchCase(replacement: string, source: string) {
  if (!replacement || !/^\p{Lu}/u.test(source)) return replacement;
  if (source.length > 1 && !/\p{Ll}/u.test(source)) return replacement.toUpperCase();
  return replacement[0].toUpperCase() + replacement.slice(1);
}

export function replacementChoices(tell: Tell): readonly string[] {
  if (tell.ruleId?.startsWith('native-') || !isCliché(tell)) return tell.replacement === undefined ? [] : [tell.replacement];
  return rewriteAlternatives(tell.text).filter((option): option is string => option !== undefined);
}

export function replacementEdit(text: string, tell: Tell, choice: string, capitalize = true) {
  let { start, end } = tell;
  let replacement = isCliché(tell) ? matchCase(choice, tell.text) : choice;
  if (choice === '' && isCliché(tell)) {
    const next = /^[ \t]*[,，:：、]?[ \t]*/u.exec(text.slice(end))![0];
    end += next.length;
    if (capitalize && leadingCue(text, start) && /^\p{Ll}/u.test(text[end] ?? '')) {
      replacement = text[end].toUpperCase();
      end++;
    } else if (/^\s*[.!?。！？]/u.test(text.slice(end)) && leadingCue(text, start)) {
      end += /^[ \t]*[.!?。！？][ \t]*/u.exec(text.slice(end))?.[0].length ?? 0;
    }
  }
  return { start, end, replacement, original: text.slice(start, end), category: tell.category };
}

export interface RewriteOptions {
  locale?: Locale;
  language?: EditorialOptions['language'];
  intensity?: EditorialOptions['intensity'];
  register?: Register;
  stripMarkdown?: boolean;
  emDashReplacement?: 'comma' | 'hyphen' | 'parens';
  customRules?: readonly StyleRule[];
  rewriteClichés?: boolean;
}

function cleanProse(text: string, options: RewriteOptions) {
  const invisibles = cleanInvisibleChars(text, true, options.locale);
  const dashes = fixEmDashes(invisibles.text, options.emDashReplacement ?? 'comma', false, options.locale);
  const normalized = dashes.text.replaceAll('…', '...');
  return {
    cleanedText: options.stripMarkdown ? stripAiMarkdown(normalized).text : normalized,
    removedInvisibleCount: invisibles.removedCount,
  };
}

export function cleanArtifacts(text: string, options: RewriteOptions = {}) {
  if (isUnifiedDiff(text)) return { cleanedText: text, removedInvisibleCount: 0 };
  if (options.register !== 'technical') return cleanProse(text, options);
  const locale = options.locale === 'zh' || legacyLanguage(text) === 'zh' ? 'zh' : options.locale;
  let removedInvisibleCount = 0;
  let cursor = 0;
  let cleanedText = '';
  for (const part of editorialProse(text, 'technical')) {
    const cleaned = cleanProse(part.text, { ...options, locale, stripMarkdown: false });
    const content = options.stripMarkdown && cleaned.cleanedText.trim()
      ? (cleaned.cleanedText.match(/^\s*/)?.[0] ?? '') + stripAiMarkdown(cleaned.cleanedText).text + (cleaned.cleanedText.match(/\s*$/)?.[0] ?? '')
      : cleaned.cleanedText;
    cleanedText += text.slice(cursor, part.start) + content;
    cursor = part.start + part.text.length;
    removedInvisibleCount += cleaned.removedInvisibleCount;
  }
  return { cleanedText: cleanedText + text.slice(cursor), removedInvisibleCount };
}

export function rewriteAiTells(text: string, options: RewriteOptions = {}) {
  const { locale, register, customRules, rewriteClichés = true } = options;
  const settings = options.language ? { language: options.language, intensity: options.intensity,
    ...(options.intensity === 'deep' ? { mode: 'deep' as const } : {}) } : undefined;
  const before = auditWriting(text, locale, customRules, register, settings);
  const candidates = rewriteClichés && options.intensity !== 'hard' ? before.matches.filter(tell => isCliché(tell) || tell.category === 'custom')
    .flatMap(tell => {
      const preferred = replacementChoices(tell).find(choice =>
        choice !== '' || tell.category === 'custom' || leadingCue(text, tell.start) || /^[ \t]*[,:，：、]/u.test(text.slice(tell.end)));
      if (preferred === undefined) return [];
      const edit = replacementEdit(text, tell, preferred, false);
      return edit.original === edit.replacement ? [] : [edit];
    }) : [];
  // Explicit style rules take precedence over overlapping built-in cues.
  candidates.sort((a, b) => Number(b.category === 'custom') - Number(a.category === 'custom') || a.start - b.start || b.end - a.end);
  const positions = new Uint8Array(text.length);
  const replacements = candidates.filter(edit => {
    if (positions.subarray(edit.start, edit.end).includes(1)) return false;
    positions.fill(1, edit.start, edit.end);
    return true;
  }).sort((a, b) => a.start - b.start);
  let removedOpenerEnd = -1;
  for (const [i, edit] of replacements.entries()) {
    if (edit.replacement !== '' || edit.category === 'custom' ||
      (removedOpenerEnd !== edit.start && !leadingCue(text, edit.start))) continue;
    const next = replacements[i + 1];
    if (next?.start === edit.end) {
      removedOpenerEnd = edit.end;
      if (next.category !== 'custom') next.replacement = next.replacement.replace(/^\p{Ll}/u, letter => letter.toUpperCase());
    } else if (/^\p{Ll}/u.test(text[edit.end] ?? '')) {
      edit.replacement = text[edit.end].toUpperCase();
      edit.end++;
      edit.original = text.slice(edit.start, edit.end);
    }
  }
  const revised = applyEdits(text, replacements);
  const native = !!settings && before.language !== 'en';
  const artifacts = native ? auditWriting(revised, locale, [], register, { language: before.language, intensity: 'hard' }).matches
    .filter(tell => !tell.coveredBy && tell.replacement !== undefined &&
      (tell.category === 'invisible' || tell.ruleId?.endsWith('-width'))) : [];
  const { cleanedText, removedInvisibleCount } = native
    ? { cleanedText: applyEdits(revised, artifacts.map(tell => replacementEdit(revised, tell, tell.replacement!))),
      removedInvisibleCount: artifacts.filter(tell => tell.category === 'invisible').length }
    : cleanArtifacts(revised, options);
  const output = native && options.stripMarkdown ? applyEdits(cleanedText, protectedEditorialProse(cleanedText, { regional: true }).prose.map(part => ({
    start: part.start, end: part.start + part.text.length,
    replacement: part.text.replace(/(?<!\*)\*\*([^*\r\n]+)\*\*(?!\*)|(?<!_)__([^_\r\n]+)__(?!_)/gu,
      (_match, bold?: string, underlined?: string) => bold ?? underlined ?? ''),
  }))) : cleanedText;
  const after = auditWriting(output, locale, customRules, register, settings && { ...settings, language: before.language });
  const scoreDelta = before.score - after.score;
  return { cleanedText: output, beforeScore: before.score, afterScore: after.score, scoreDelta, replacements, removedInvisibleCount,
    summary: `${replacements.length} phrases rewritten · ${removedInvisibleCount} invisible characters cleaned · AI Tell Score ${before.score} → ${after.score}` };
}
