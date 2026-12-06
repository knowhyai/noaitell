import { segment } from '../engine/segments';
import { addOffsets } from './ai-tell-engine';

export interface StyleRule { find: string; replace?: string; note?: string }
export const STYLE_GUIDE_KEY = 'noaitell:style-guide:v1';
export const MAX_RULES = 100;

export const stylePacks: readonly { name: string; rules: StyleRule[] }[] = [
  { name: 'SaaS Marketing Anti-Buzzword', rules: [
    { find: 'synergy', replace: 'teamwork' }, { find: 'leverage', replace: 'use' },
    { find: 'best-in-class', replace: 'reliable' }, { find: 'single pane of glass', replace: 'one dashboard' },
  ] },
  { name: '中文职场去黑话', rules: [
    { find: '赋能', replace: '帮助' }, { find: '对齐颗粒度', replace: '统一细节要求' },
    { find: '闭环', replace: '完成并确认' }, { find: '抓手', replace: '办法' },
  ] },
];

export function validateStyleRules(value: unknown, replacementsRequired = false): StyleRule[] {
  if (!Array.isArray(value) || value.length > MAX_RULES) throw new Error('Supply an array of up to 100 rules.');
  return value.map(rule => {
    if (!rule || typeof rule !== 'object' || Array.isArray(rule) ||
      Object.keys(rule).some(key => !['find', 'replace', 'note'].includes(key)) ||
      typeof rule.find !== 'string' || !rule.find.trim() || rule.find.length > 200 ||
      (replacementsRequired && typeof rule.replace !== 'string') ||
      (rule.replace !== undefined && (typeof rule.replace !== 'string' || rule.replace.length > 500)) ||
      (rule.note !== undefined && (typeof rule.note !== 'string' || rule.note.length > 500))) {
      throw new Error('Each rule needs a non-empty find phrase (up to 200 characters) and optional replacement and note (up to 500 characters).');
    }
    return { find: rule.find.trim(), ...(rule.replace !== undefined ? { replace: rule.replace } : {}),
      ...(rule.note !== undefined ? { note: rule.note } : {}) };
  });
}

export function mergeStyleRules(current: StyleRule[], added: StyleRule[]) {
  const rules = new Map(current.map(rule => [rule.find.toLowerCase(), rule]));
  for (const rule of added) rules.set(rule.find.toLowerCase(), rule);
  return validateStyleRules([...rules.values()]);
}

export function styleMatches(text: string, rules: readonly StyleRule[], caseSensitive = false) {
  if (!rules.length) return [];
  const prose = segment(text).filter(part => !part.excluded);
  return addOffsets(text, rules.flatMap(rule => {
    const literal = rule.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const left = /^[\p{Script=Latin}\p{N}_]/u.test(rule.find) ? '(?<![\\p{L}\\p{N}_])' : '';
    const right = /[\p{Script=Latin}\p{N}_]$/u.test(rule.find) ? '(?![\\p{L}\\p{N}_])' : '';
    const pattern = new RegExp(left + literal + right, caseSensitive ? 'gu' : 'giu');
    return prose.flatMap(part => [...part.text.matchAll(pattern)].map(hit => ({
      category: 'custom' as const, start: part.start + hit.index, end: part.start + hit.index + hit[0].length,
      label: rule.find, reason: rule.note || 'Matches a custom style rule.',
      suggestion: rule.replace === undefined ? 'Review in context.' : 'Apply your preferred wording.',
      replacement: rule.replace,
    })));
  }));
}

export function applyEdits(text: string, edits: readonly { start: number; end: number; replacement: string }[]) {
  let offset = 0;
  const chunks = edits.map(edit => {
    const chunk = text.slice(offset, edit.start) + edit.replacement;
    offset = edit.end;
    return chunk;
  });
  return chunks.join('') + text.slice(offset);
}

export function checkStyleGuide(text: string, rules: readonly StyleRule[], caseSensitive = false) {
  const matches = styleMatches(text, rules, caseSensitive);
  let end = 0;
  const edits = matches.filter((match): match is typeof match & { replacement: string } => {
    if (match.replacement === undefined || match.start < end) return false;
    end = match.end;
    return true;
  });
  return { matches, fixedText: applyEdits(text, edits), replacementCount: edits.length };
}
