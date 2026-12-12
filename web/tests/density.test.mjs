import { it, expect } from 'vitest';
import { hollow, groundedEn, groundedZh } from '../scripts/fixtures/density.mjs';
import { runMcpTool } from '../src/lib/mcp-tools';
import { auditMultilingualText } from '../src/lib/multilingual-audit';

const density = text => auditMultilingualText(text).matches.filter(m => m.matchedText);
const dry = 'evidence-desert', circular = 'circular-restatement';
it.each(['audit_ai_tells', 'audit_multilingual_text'])('%s catches the hollow article', tool => {
  expect(hollow.length).toBeGreaterThanOrEqual(2500);
  expect(hollow).not.toMatch(/赋能|生态|不仅|更是|事小事大|回到开头的问题/);
  const audit = runMcpTool(tool, { text: hollow });
  expect(audit.score).toBeGreaterThan(0);
  expect(audit.naturalness.find(d => d.id === 'specificity').score).toBeLessThan(100);
  for (const id of [dry, circular]) {
    const m = audit.matches.find(m => m.ruleId === id);
    expect(m.line).toBe(3);
    expect(m.text).toBe(hollow.slice(m.start, m.end));
    expect(m.matchedText).toBe(m.text.slice(0, 120));
  }
});
it('exempts grounded technical repetition in both languages', () => {
  expect(groundedZh.match(/\p{Script=Han}/gu).length).toBeGreaterThan(1500);
  expect(groundedEn.split(/\s+/).length).toBeGreaterThan(500);
  for (const text of [groundedEn, groundedZh]) expect(density(text)).toEqual([]);
});
it.each([['字',150,220],['draft ',120,180]])('checks exact thresholds and protected boundaries for %s', (word, single, run) => {
  const half = word.repeat(run / 2);
  expect(density(word.repeat(single - 1))).toEqual([]);
  expect(density(word.repeat(single))[0].ruleId).toBe(dry);
  expect(density(half + '\r\n\r\n' + half)).toHaveLength(1);
  expect(density(half + '\n' + word.repeat(run / 2 - 1))).toEqual([]);
  for (const separator of ['> note', '```\ncode\n```', '42ms', '“hello”'])
    expect(density([half, separator, half].join('\n'))).toEqual([]);
  for (const anchor of ['Cloudflare', '42ms', '2026-03', '“hello”', 'I think', '我觉得', 'owner/repo'])
    expect(density(word.repeat(single) + ' ' + anchor)).toEqual([]);
});
it('reports exact excerpts and omissions for mixed drafts', () => {
  const en = 'The key is to make the process work better so that the workflow can run more smoothly. '.repeat(10);
  const documents = [hollow, en, 'Synergy and leverage.', '我实测 12 秒。', 'I tested Playwright.'].map((text, i) => ({ name: String(i), text }));
  const batch = runMcpTool('batch_audit_documents', { documents });
  expect(batch.documents).toHaveLength(5);
  for (const { name, highlights, truncatedMatchesCount, voiceProof, score } of batch.documents) {
    const { text } = documents[name];
    expect(voiceProof).toMatchObject({ anchorCount: expect.any(Number), personalStanceCount: expect.any(Number) });
    expect(voiceProof).toHaveProperty("nudge");
    if (+name >= 3) expect(highlights).toEqual([]);
    else expect(highlights.length).toBeGreaterThan(0);
    if (+name < 2) {
      expect(score).toBeGreaterThan(0);
      expect(highlights.map(m => m.ruleId)).toEqual(expect.arrayContaining([dry, circular]));
    }
    if (name === '0') {
      expect(highlights).toHaveLength(12);
      expect(truncatedMatchesCount).toBeGreaterThan(0);
    }
    for (const m of highlights) {
      expect(m.matchedText).toBe(text.slice(m.start, m.end).slice(0,120));
      expect(m.line).toBe(text.slice(0,m.start).split('\n').length);
      expect(m.ruleId && m.category && m.cue).toBeTruthy();
      if (name === '0') expect(m.cue).toMatch(/\p{Script=Han}/u);
    }
  }
});

it('checks low novelty beyond the phrase list and caps scoring across the draft', () => {
  for (const text of ['把事情安排清楚之后就可以让后面的事情更好安排。'.repeat(16),
    'Working together makes the work feel easy so that everyone can work together more easily. '.repeat(14)]) {
    expect(density(text).map(m => m.ruleId)).toContain(circular);
    expect(auditMultilingualText(text, 'auto', 'general', 'hard').matches).toEqual([]);
  }
  expect(auditMultilingualText(hollow).naturalness.find(d => d.id === 'specificity').score).toBe(76);
});
