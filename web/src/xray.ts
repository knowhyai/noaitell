// X-Ray: a read-only rendering of the source text where what the engine found is made visible.
// It derives everything from `analyze()` findings and the engine's character catalogue; it detects nothing itself.
import type { Finding } from './engine/types';
import { codePoint, describeInvisible } from './engine/characters';
import type { CleanDetail } from './engine/clean';
import { esc } from './escape';
import { englishFinding } from './finding-copy';

export type XRayGroup = 'invisible' | 'space' | 'typography';
export type XRayCounts = Record<XRayGroup, number> & { watermark: number };

/** Beyond either limit the preview stops and says so. Counts always cover the whole text. */
export const XRAY_CHAR_LIMIT = 100_000;
export const XRAY_MARK_LIMIT = 3_000;

// Names for the punctuation characters rule PUNC01 can report.
const punctuation: Record<string, string> = {
  '\u2014': 'Em dash', '\u2013': 'En dash', '\u201C': 'Left double quotation mark', '\u201D': 'Right double quotation mark',
  '\u2018': 'Left single quotation mark', '\u2019': 'Right single quotation mark', '\u2026': 'Ellipsis',
};

export function groupOf(finding: Pick<Finding, 'ruleId' | 'text'>): XRayGroup | 'other' {
  if (finding.ruleId === 'CHAR01') return describeInvisible(finding.text).group === 'space' ? 'space' : 'invisible';
  return finding.ruleId === 'PUNC01' && punctuation[finding.text] ? 'typography' : 'other';
}

export function xrayCounts(findings: readonly Finding[]): XRayCounts {
  const counts: XRayCounts = { invisible: 0, space: 0, typography: 0, watermark: 0 };
  for (const finding of findings) {
    if (finding.ignored) continue;
    const group = groupOf(finding);
    if (group !== 'other') counts[group]++;
    if (finding.ruleId === 'CHAR01' && describeInvisible(finding.text).group === 'watermark') counts.watermark++;
  }
  return counts;
}

export interface XRayNode {
  finding: Finding; end: number; badge: boolean; watermark: boolean; group: XRayGroup | 'other';
  label: string; name: string; codePoints: string[];
}
export type XRayEvent = { type: 'text'; text: string } | { type: 'open' | 'close'; node: XRayNode };
export interface XRayView {
  events: XRayEvent[]; shownChars: number; totalChars: number; shownMarks: number; truncated: boolean; charLimit: number; markLimit: number;
}

function nodeFor(finding: Finding, end: number): XRayNode {
  if (finding.ruleId === 'CHAR01') {
    const mark = describeInvisible(finding.text);
    return { finding, end, badge: true, watermark: mark.group === 'watermark', group: mark.group === 'space' ? 'space' : 'invisible', label: mark.label, name: mark.name, codePoints: mark.codePoints };
  }
  const name = finding.ruleId === 'PUNC01' ? punctuation[finding.text] : undefined;
  return { finding, end, badge: false, watermark: false, group: name ? 'typography' : 'other', label: name ?? englishFinding(finding).label, name: name ?? englishFinding(finding).label, codePoints: name ? [codePoint(finding.text)] : [] };
}

/**
 * Splits the text into plain-text runs and properly nested marks.
 * Invisible characters become badges that stand in for the character. Other findings nest around
 * them where they occur, following the editor backdrop's rule that a finding overlapping an
 * earlier one is not drawn.
 */
export function layoutXray(text: string, findings: readonly Finding[], charLimit = XRAY_CHAR_LIMIT, markLimit = XRAY_MARK_LIMIT): XRayView {
  const active = findings.filter(f => !f.ignored && f.end > f.start && f.start >= 0);
  const badges = active.filter(f => f.ruleId === 'CHAR01');
  const marks: Finding[] = [];
  let taken = 0;
  // Same walk as the editor backdrop: in document order, a finding overlapping an earlier one is not drawn.
  for (const f of [...active].sort((a, b) => a.start - b.start)) {
    if (f.ruleId === 'CHAR01' || f.start < taken) continue;
    marks.push(f); taken = f.end;
  }
  // Longer ranges open first so shorter ones nest inside them.
  const ordered = [...badges, ...marks].sort((a, b) => a.start - b.start || b.end - a.end || Number(a.ruleId === 'CHAR01') - Number(b.ruleId === 'CHAR01'));
  const events: XRayEvent[] = [];
  const stack: XRayNode[] = [];
  let at = 0, shownMarks = 0, truncated = false, limit = Math.min(text.length, charLimit);
  const advance = (position: number) => { if (position > at) { events.push({ type: 'text', text: text.slice(at, position) }); at = position; } };
  const closeThrough = (position: number) => {
    while (stack.length && stack[stack.length - 1].end <= position) { const node = stack.pop()!; advance(node.end); events.push({ type: 'close', node }); }
  };
  for (const finding of ordered) {
    if (finding.start >= charLimit) { truncated = true; break; }
    if (shownMarks >= markLimit) { truncated = true; limit = finding.start; break; }
    closeThrough(finding.start);
    const parent = stack[stack.length - 1];
    // A finding that only partly overlaps its parent is drawn inside it, so nesting stays well formed.
    const node = nodeFor(finding, parent ? Math.min(finding.end, parent.end) : finding.end);
    advance(finding.start);
    stack.push(node); events.push({ type: 'open', node }); shownMarks++;
    if (node.badge) at = node.end;
  }
  closeThrough(limit);
  advance(limit);
  while (stack.length) events.push({ type: 'close', node: stack.pop()! });
  return { events, shownChars: at, totalChars: text.length, shownMarks, truncated: truncated || limit < text.length, charLimit, markLimit };
}

export function detailText(node: XRayNode): string {
  const codes = node.codePoints.join(' ');
  return node.badge ? `${node.label} · ${codes} · ${node.name}` : codes ? `${node.label} · ${codes}` : node.label;
}

/** Escaped HTML for one layout. Every character of the source text goes through `esc`. */
export function xrayHtml(view: XRayView): string {
  let html = '';
  for (const event of view.events) {
    if (event.type === 'text') { html += esc(event.text); continue; }
    const { node } = event;
    if (event.type === 'close') { html += node.badge ? '</button>' : '</mark>'; continue; }
    const id = esc(node.finding.id), detail = esc(detailText(node));
    if (!node.badge) { html += `<mark class="xray-mark ${node.finding.category}" data-finding="${id}" data-xray-detail="${detail}" title="${detail}">`; continue; }
    const kind = node.watermark ? 'Watermark sequence' : node.group === 'space' ? 'Unusual space' : 'Invisible character';
    html += `<button type="button" class="xray-badge ${node.group}${node.watermark ? ' watermark' : ''}" data-finding="${id}" data-xray-detail="${detail}" title="${detail}" aria-label="${esc(`${kind}: ${node.name}, ${node.codePoints.join(' ')}`)}">${node.label}`;
  }
  return html;
}

export function truncationNotice(view: XRayView): string {
  const count = (n: number) => n.toLocaleString('en-US');
  const reason = view.shownMarks >= view.markLimit ? `${count(view.markLimit)} marks` : `${count(view.charLimit)} characters`;
  return `Large text: the preview stops after ${reason} and shows the first ${count(view.shownChars)} of ${count(view.totalChars)} characters. The counts above cover the whole text.`;
}

const statistical = 'Statistical watermarks such as SynthID, textGrain or Claude text watermarking are encoded in word choice, so character cleaning can neither find nor remove them.';
export const xrayExplanations: Record<XRayGroup | 'total' | 'none', string> = {
  none: `X-Ray shows what the current rules found: invisible characters appear as labeled badges, unusual spaces and punctuation as soft marks. ${statistical}`,
  invisible: 'Invisible characters are zero-width or control characters that copy along with text but display nothing, such as a zero width space or a byte order mark. They can break search and formatting. Cleaning removes them, except joiners that emoji or scripts need. Finding one is not proof of AI authorship.',
  space: 'Unusual spaces look like normal spaces but are different characters, such as no-break or narrow no-break spaces. They can break search, matching and data parsing. Cleaning normalizes them to regular spaces.',
  typography: 'Curly quotes, en and em dashes and ellipses are legitimate punctuation. The rules list them for English text because some editors prefer straight quotes and simple dashes; “Normalize English punctuation” converts them. They are a style choice, not evidence of AI authorship.',
  total: 'Edits applied by the last cleaning with your current options. The source text is never modified.',
};

const watermarkNote = (found: XRayCounts) => `${found.watermark} ${found.watermark === 1 ? 'match' : 'matches'} for the four-character sequence Microsoft documents for its AI text APIs. `;

export function explain(group: XRayGroup | 'total' | null, found: XRayCounts, lastClean: CleanDetail | null): string {
  if (group === 'total') {
    const n = lastClean?.changes.length ?? 0;
    return lastClean ? `${n} ${n === 1 ? 'change' : 'changes'} applied. ${xrayExplanations.total}` : 'No cleaning yet. Total changes counts the edits your next cleaning applies.';
  }
  // A documented watermark sequence is worth naming unprompted.
  const watermark = found.watermark > 0 ? watermarkNote(found) : '';
  if (!group) return watermark + xrayExplanations.none;
  if (group === 'invisible') return watermark + xrayExplanations.invisible;
  return `${found[group] === 0 ? 'Nothing found in this category by the current rules. ' : ''}${xrayExplanations[group]}`;
}
