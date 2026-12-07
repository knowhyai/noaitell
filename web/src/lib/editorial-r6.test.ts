import { describe, expect, it } from 'vitest';
import { auditAiTells } from './ai-tell-engine';
import { buildEditorialPrompt } from './editorial-prompt';
import { editorialRules, registers } from './editorial-rules';
import { auditWriting, rewriteAiTells } from './rewrite-engine';

const ids = (audit: ReturnType<typeof auditAiTells>) =>
  audit.matches.filter(match => match.category === 'structural').map(match => match.ruleId);

describe('register-aware editorial audit', () => {
  it('applies unique structural metadata and recognizes English shells with exact spans', () => {
    const ruleIds = [...editorialRules.lexical, ...editorialRules.structural].map(rule => rule.id);
    expect(new Set(ruleIds).size).toBe(ruleIds.length);
    const text = [
      'Certainly! Here’s a breakdown.',
      'In today’s fast-paced digital world, work changes weekly.',
      'It’s not speed, it’s leverage. Not merely speed, rather reliability.',
      'Whether you plan, review, or ship a change, give each step a name. Make it clearer. Stay clear, concise, and compelling.',
      'This serves as a testament to the team. The future looks bright.',
      'Hope this helps.',
    ].join('\n');
    const audit = auditAiTells(text);
    expect(ids(audit)).toEqual(expect.arrayContaining(['en-chat-open', 'en-setup', 'en-contrast', 'en-triad', 'en-uplift', 'en-chat-close']));
    for (const match of audit.matches) expect(text.slice(match.start, match.end)).toBe(match.text);
    expect(audit.matches.filter(match => match.ruleId === 'en-contrast')).toHaveLength(2);
  });

  it.each(['不是速度，而是稳定', '并非速度，而是稳定', '不在于速度，而在于稳定', '不只是速度，更是稳定', '与其说比速度，不如说比稳定'])(
    'recognizes the Chinese contrast %s', text => {
      expect(ids(auditAiTells(text))).toContain('zh-contrast');
    },
  );

  it('locates the four Chinese structures and an abstract stack, and protects legitimate procedures', () => {
    const text = '这不是口号，而是实际改动。先关闭服务，再更新配置。第一步停止服务。第二步上传配置。核心在于验证。我们推动提质增效、创新驱动、深度融合。你怎么看？留言告诉我。';
    const audit = auditAiTells(text);
    expect(ids(audit)).toEqual(expect.arrayContaining(['zh-contrast', 'zh-steps', 'zh-essence', 'zh-engagement', 'zh-four-character-stack']));
    expect(audit.matches.filter(match => match.ruleId === 'zh-steps')).toHaveLength(2);
    expect(ids(auditAiTells(text, 'auto', false, 'technical'))).not.toContain('zh-steps');
    expect(ids(auditAiTells('下载附件、打开终端、安装软件。'))).not.toContain('zh-four-character-stack');
  });

  it('scores a shell once, keeping the nested lexical locations for review', () => {
    const audit = auditAiTells('It’s not speed, it’s leverage.');
    expect(audit.weights).toMatchObject({ clichés: 0, structure: 5 });
    expect(audit.counts.clichés).toBe(0);
    expect(audit.matches.find(match => match.text === 'leverage')).toMatchObject({ coveredBy: 'en-contrast' });
    expect(auditWriting('It’s not speed, it’s leverage.', 'auto', [{ find: 'leverage' }]).weights.clichés).toBe(0);
    expect(auditAiTells('We leverage a tool. It’s not speed, it’s leverage.').weights.clichés).toBe(4);
    const stack = auditAiTells('加快提质增效、创新驱动、深度融合。');
    expect(stack.weights).toMatchObject({ clichés: 0, structure: 5 });
    expect(ids(stack)).toEqual(['zh-four-character-stack']);
  });

  it('deduplicates layout signals and keeps punctuation telemetry', () => {
    const dashes = auditAiTells('These — repeated — dashes — interrupt.');
    expect(ids(dashes)).toEqual(['dense-dashes']);
    expect(dashes.counts.emDashes).toBe(3);
    expect(dashes.weights).toMatchObject({ punctuation: 0, structure: 5 });
    const bold = auditAiTells('- **One:** Locate a file.\n- **Two:** Open it.\n- **Three:** Compare the result.\n- **Four:** Save.');
    expect(ids(bold)).toEqual(['bold-list-density']);
  });

  it('uses different register priorities and preserves technical prose spans', () => {
    const text = 'Certainly! It’s not speed, it’s leverage. We need synergy to keep the job on schedule.';
    const scores = registers.map(register => auditAiTells(text, 'auto', true, register).score);
    expect(new Set(scores).size).toBe(4);
    const technical = auditAiTells('```sh\nCertainly!\n```\n> It’s not speed, it’s leverage.\nUse a robust estimator and `delve`. See “game-changer”. Visit https://example.com/leverage. Check 2021–2025.', 'auto', true, 'technical');
    expect(technical.counts).toMatchObject({ clichés: 0, structural: 0, punctuation: 0 });
    expect(auditAiTells('Certainly!', 'auto', false, 'technical').weights.structure).toBeGreaterThan(auditAiTells('Certainly!').weights.structure);
    expect(auditAiTells('你怎么看？留言告诉我。', 'zh', false, 'social').weights.structure).toBeGreaterThan(auditAiTells('你怎么看？留言告诉我。').weights.structure);
  });

  it('preserves technical code, quoted content, citations and links through a cleanup preview', () => {
    const text = 'The result — measured Monday — is ready [1]. “Keep … this.” `const t = "a\u200Bb…"` [Notes](https://example.com/a)\n> Keep — the exact quote.';
    const result = rewriteAiTells(text, { register: 'technical', stripMarkdown: true });
    for (const literal of ['[1]', '“Keep … this.”', '`const t = "a\u200Bb…"`', '[Notes](https://example.com/a)', '> Keep — the exact quote.']) {
      expect(result.cleanedText).toContain(literal);
    }
    expect(result.cleanedText).toContain('The result, measured Monday, is ready');
    expect(result.removedInvisibleCount).toBe(0);
  });

  it('provides honest dimension values and exports tailored source-preserving two-pass instructions', () => {
    const text = 'Certainly! It’s not speed, it’s leverage.\nUse `a < b`. [Notes](https://example.com)\u200B';
    const audit = auditWriting(text, 'auto', [], 'editorial');
    expect(audit.naturalness.map(item => item.id)).toEqual(['directness', 'rhythm', 'specificity', 'structure', 'cleanliness']);
    expect(audit.naturalness.find(item => item.id === 'directness')?.score).toBeLessThan(100);
    expect(auditAiTells('').naturalness.every(item => item.score === null)).toBe(true);
    const prompt = buildEditorialPrompt(text, audit);
    expect(prompt).toContain('Two-Pass Editorial Rewrite · Editorial');
    expect(prompt).toContain('Pass 2 — Review your Pass 1 draft');
    expect(prompt).toContain('Keep code blocks, inline code, links, citations and quoted text verbatim');
    expect(prompt).toContain('U+200B');
    expect(prompt).not.toContain('"leverage"');
    expect(prompt).not.toContain('Stock uplift');
    expect(prompt).toContain(JSON.stringify(text));
    expect(buildEditorialPrompt(text, audit)).toBe(prompt);

    const zh = '这不是口号，而是实际改动。先关闭服务，再更新配置。';
    const zhPrompt = buildEditorialPrompt(zh, auditWriting(zh, 'auto', [], 'technical'));
    expect(zhPrompt).toContain('第一轮');
    expect(zhPrompt).toContain('第二轮');
    expect(zhPrompt).toContain('保留准确术语和合理操作步骤');
    expect(zhPrompt).not.toContain('第 1 行 "先关闭服务，再更新配置"');
    expect(zhPrompt).toContain(JSON.stringify(zh));
  });
});
