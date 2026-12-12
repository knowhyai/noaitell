import { expect, it } from 'vitest';
import { auditMultilingualText } from './multilingual-audit';
import { runMcpTool } from './mcp-tools';

const audit = auditMultilingualText;
const ids = (text: string) => audit(text).matches.filter(m => !m.coveredBy).map(m => m.ruleId);

it.each([
  ['I tested v2.5.1 with Node 22 on 2026-12. In my experience 14.2%, 320ms, 2,400 words and 42ms matter.', 4, 3, 0, 2],
  ['我实测 3.2 秒，花了 500 元。在我看来，代价是 “超时”。', 2, 0, 1, 3],
  ['I still think Playwright, git status, log.csv and Lighthouse are useful.', 0, 0, 4, 1],
] as const)('separates positive spans in %s', (text, measurement, version, artifact, stance) => {
  const proof = audit(text).voiceProof!;
  expect(proof.counts).toEqual({ measurement, version, artifact, stance });
  expect(proof.anchorCount).toBe(measurement + version + artifact + stance);
  for (const { start, end } of proof.anchors) expect(text.slice(start, end).trim()).toBeTruthy();
});

it.each([['en', 'draft ', 150], ['zh', '字', 250]] as const)('nudges only at the %s threshold without evidence', (language, word, n) => {
  expect(audit(word.repeat(n - 1), language).voiceProof?.nudge).toBeNull();
  expect(audit(word.repeat(n), language).voiceProof?.nudge).toContain('1–2');
  expect(audit(word.repeat(n) + '42ms', language).voiceProof?.nudge).toBeNull();
});

it.each(['I think it probably works.', 'Honestly, I still think we should wait.', '说实话，我觉得这次我猜错了。'])('keeps %s', text => {
  expect(audit(text).score).toBe(0);
});
it.each(['The benchmark is saturated. The model still fails in production.', '跑分已经饱和了。线上照样翻车。'])('checks the missing link in %s', text => {
  expect(ids(text)).toEqual(['unlinked-claims']);
});
it.each(['Although the benchmark is saturated, the model still fails.', '跑分已经饱和了。因为超时，线上照样翻车。',
  'The benchmark is saturated.\n\nThe model still fails in production.', 'Mistakes were made by our team.',
  'Studies show [2] that the rate fell.', '“Experts agree” is a quote.', 'Use \x60mistakes were made\x60 here.'])('respects context in %s', text => {
  expect(ids(text)).not.toContain('unlinked-claims');
  expect(ids(text)).not.toContain('missing-actor');
  expect(ids(text)).not.toContain('phantom-authority');
});
for (const [id, phrases] of Object.entries({
  'phantom-authority': ['Studies show', 'Experts agree', 'Research suggests', 'Many believe', 'It is widely known', '据研究表明', '业内普遍认为', '专家指出', '众所周知', '大量数据显示'],
  'ornate-filler': ['connective tissue', 'load-bearing assumption', 'tapestry of', 'delicate dance of', '底层逻辑闭环', '关键抓手'],
  'missing-actor': ['decisions were made', 'mistakes were made', 'the release slipped', 'the timeline was impacted', '项目出现延期', '方案已做调整', '决定已经做出'],
  'editorial-opener': ['Caching is a technique that saves time.', 'In today’s fast-paced world', 'In this article, we will explore...', '所谓缓存是指', '在当今快速发展的', '本文将深入探讨'],
  'editorial-ending': ['In conclusion', 'To sum up', 'Looking ahead', 'The future is bright', '总而言之', '综上所述', '展望未来', '未来可期'],
})) {
  it.each(phrases)('assigns one owner to %s', phrase => {
    expect(ids(phrase)).toEqual([id]);
  });
}
it('limits stock openers and endings to the correct paragraph', () => {
  const result = ids('I tested it.\n\nIn this article, we will explore the issue. The future is bright.\n\nI disagree.');
  expect(result).not.toContain('editorial-opener');
  expect(result).not.toContain('editorial-ending');
});
it.each([['en', 'I tested Node 22. Mistakes were made.', 'honest caveats'], ['zh', '我实测 3 秒。项目出现延期。', '个人立场']])('keeps %s MCP audits and instructions aligned', (language, text, guard) => {
  for (const tool of ['audit_ai_tells', 'audit_multilingual_text']) {
    expect(runMcpTool(tool, { text, language })).toMatchObject({
      voiceProof: { anchorCount: 2, personalStanceCount: 1, guard: expect.stringContaining(guard) },
      matches: expect.arrayContaining([expect.objectContaining({ ruleId: 'missing-actor' })]),
    });
  }
  for (const tool of ['build_editorial_prompt', 'generate_humanize_prompt']) {
    expect(runMcpTool(tool, { text, language })).toMatchObject({ prompt: expect.stringContaining(guard) });
  }
});

it('gives the same guard to cleanup guidance and editorial prompts', () => {
  expect(runMcpTool('clarify_cleanup_goal', { language: 'zh' })).toMatchObject({
    voiceGuidance: expect.stringContaining('个人立场'),
  });
});
it('keeps inline commands and quoted artifacts distinct', () => {
  const text = 'I ran `git status` and saw “log.csv changed”.';
  const proof = audit(text).voiceProof!;
  expect(proof.anchors.map(a => text.slice(a.start, a.end))).toEqual(['I ran', '`git status`', '“log.csv changed”']);
});
