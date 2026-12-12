import { describe, expect, it } from 'vitest';
import { buildEditorialPrompt, extractVoiceFingerprint } from './editorial-prompt';
import { auditWriting, rewriteAiTells } from './rewrite-engine';
import { cleanInvisibleChars, fixEmDashes } from './ai-tell-engine';
import { analyze, clean, defaultOptions } from '../engine';

const change = 'This PR implements a comprehensive, robust, and scalable solution.';
const headings = '## 🚀 Install\n\n## ✨ Run\n\n## 🔥 Check';
const matches = (text: string, register: 'general' | 'editorial' | 'technical' = 'editorial') => auditWriting(text, 'auto', [], register).matches;

describe('R7 editorial cues', () => {
  it.each([
    ['This approach empowers teams to ship.', 'en-false-agency'],
    ['The framework seamlessly enables delivery.', 'en-false-agency'],
    ['The solution allows teams to effortlessly ship.', 'en-false-agency'],
    ['该方案全面赋能运营。', 'zh-false-agency'],
    ['这一机制有效助力订单增长。', 'zh-false-agency'],
    ['该架构深度驱动增长。', 'zh-false-agency'],
    ['We conduct a comprehensive evaluation of payments.', 'en-nominalization'],
    ['We make an optimization to the pipeline.', 'en-nominalization'],
    ['Please perform an assessment of the damage.', 'en-nominalization'],
    ['They facilitate the implementation of the policy.', 'en-nominalization'],
    ['进行全面深入的优化评估。', 'zh-nominalization'],
    ['开展系统性的梳理分析。', 'zh-nominalization'],
    ['实现高效率的落地推进。', 'zh-nominalization'],
  ])('recognizes %s in prose and excludes the cue in Technical & PR', (text, ruleId) => {
    expect(matches(text)).toEqual(expect.arrayContaining([expect.objectContaining({ ruleId })]));
    expect(matches(text, 'general')).toEqual(expect.arrayContaining([expect.objectContaining({ ruleId })]));
    expect(matches(text, 'technical').some(match => match.ruleId === ruleId)).toBe(false);
  });

  it('uses concrete wording and preserves technical nouns, code and links', () => {
    const text = 'The framework enables TLS. We assessed the results. 该架构支持加密。\n`conduct a comprehensive evaluation of`';
    expect(matches(text).some(match => /agency|nominalization/.test(match.ruleId ?? ''))).toBe(false);
  });

  it('retains lexical evidence while charging for the owning interval only', () => {
    const text = '该方案全面赋能运营。';
    const audit = auditWriting(text, 'auto', [{ find: '赋能', replace: '支持' }]);
    expect(audit.matches.find(match => match.category === 'custom')).toMatchObject({ coveredBy: 'zh-false-agency' });
    expect(audit.weights).toEqual({ invisible: 0, clichés: 0, punctuation: 0, structure: 5 });
    expect(matches(text, 'general').some(match => match.category === 'chinese' && match.coveredBy === 'zh-false-agency')).toBe(true);
  });

  it('keeps R6 structure in charge of a partially overlapping R7 cue', () => {
    const text = '这不仅是计划，更要开展系统性的梳理分析。';
    const audit = auditWriting(text);
    expect(audit.matches.filter(match => match.category === 'structural').map(match => match.ruleId)).toEqual(['zh-escalation']);
    expect(audit.weights.structure).toBe(5);
  });
});

describe('Code & PR review', () => {
  it.each([
    ['// Increment counter', 'counter++;'],
    ['# Return the result', 'return result'],
    ['// Initialize variables', 'let total = 0;'],
    ['# Loop through items', 'for item in items:'],
    ['// Import necessary modules', 'import { run } from "./runner";'],
    ['# Handle error', 'except ValueError:'],
  ])('requires an adjacent matching operation for %s', (comment, next) => {
    expect(matches(`${comment}\r\n  ${next}`, 'technical')).toEqual(expect.arrayContaining([
      expect.objectContaining({ ruleId: 'redundant-narrator-comment', text: comment, start: 0, end: comment.length, line: 1 }),
    ]));
    for (const text of [`${comment}\n${next}`, `${comment}\n\n${next}`]) {
      expect(matches(text, text.includes('\n\n') ? 'technical' : 'general')
        .some(match => match.ruleId === 'redundant-narrator-comment')).toBe(false);
    }
  });

  it('keeps rationale, meaningful headings, mismatched operations and fenced examples out of those gates', () => {
    const text = 'const raw = "// Increment counter";\n// Increment counter\nretries++;\n' +
      '// Return the result even if the cache is cold.\nreturn result;\n\n' + headings.split('\n\n').slice(0, 2).join('\n') +
      '\n```md\n' + headings + '\n```\n> ## 💡 Quoted title';
    expect(matches(text, 'technical').some(match => /narrator|emoji-headings/.test(match.ruleId ?? ''))).toBe(false);
  });

  it('claims PR vocabulary once and highlights the three headings for one score', () => {
    const draft = `${change}\nIt seamlessly integrates with existing architecture.\n\n${headings}`;
    const audit = auditWriting(draft, 'auto', [], 'technical');
    expect(audit.matches.filter(match => match.ruleId === 'pr-claims')).toHaveLength(2);
    expect(audit.matches.filter(match => match.ruleId === 'decorative-emoji-headings').map(match => match.coveredBy))
      .toEqual([undefined, 'decorative-emoji-headings', 'decorative-emoji-headings']);
    expect(audit.weights.clichés).toBe(0);
    expect(audit.counts.structural).toBe(3);
    expect(audit.weights.structure).toBe(12);
  });

  it('finds added cues at exact source offsets and leaves the patch intact', () => {
    const patch = ['diff --git a/counter.js b/counter.js', '--- a/counter.js', '+++ b/counter.js', '@@ -1,4 +1,4 @@',
      '-// Return the result', '-return result;', '+// Increment counter', '+counter++;', ' // Handle error', ' } catch (error) {',
      'diff --git a/README.md b/README.md', '--- a/README.md', '+++ b/README.md', '@@ -1,2 +1,4 @@',
      ' ## 🚀 Install', ' ## ✨ Run', '+## 🔥 Review', `+${change}`].join('\r\n');
    const flagged = matches(patch, 'general');
    expect(flagged.map(match => [match.text, match.ruleId])).toEqual([
      ['// Increment counter', 'redundant-narrator-comment'], ['## 🔥', 'decorative-emoji-headings'], [change.slice(0, -1), 'pr-claims'],
    ]);
    for (const { start, end, text, byteOffset } of flagged) {
      expect(patch.slice(start, end)).toBe(text);
      expect(byteOffset).toBe(new TextEncoder().encode(patch.slice(0, start)).length);
    }
    expect(rewriteAiTells(patch, { register: 'technical', stripMarkdown: true,
      customRules: [{ find: 'counter', replace: 'wrong' }] }).cleanedText).toBe(patch);
  });
});

describe('Voice Anchor', () => {
  const english = 'I’ll wait. We checked the pump again — it ran for six minutes without any trouble.';
  const chinese = '我先等着。我们又检查了一次泵——它运转了六分钟，并且没有出现任何问题。';

  it('measures English word lengths, population deviation, short sentences and punctuation', () => {
    const voice = extractVoiceFingerprint(english)!;
    expect(voice).toMatchObject({ language: 'en', unit: 'words', sentenceCount: 2, averageSentenceLength: 7.5,
      sentenceLengthDeviation: 5.5, shortSentenceRatio: 0.5, sentenceLengthRange: [2, 13], dashesPer100Units: 100 / 15,
      firstPerson: true, conversational: true });
  });

  it('counts Chinese letters without punctuation and treats a Chinese double dash as one', () => {
    const voice = extractVoiceFingerprint(chinese)!;
    expect(voice).toMatchObject({ language: 'zh', unit: 'characters', sentenceCount: 2, shortSentenceRatio: 0.5, firstPerson: true });
    expect(voice.dashesPer100Units).toBeCloseTo(100 / 30);
    expect(extractVoiceFingerprint('　🚀… — ')).toBeNull();
  });

  it('injects numeric goals without quoting the sample and preserves the no-sample prompt', () => {
    const draft = 'Our notes describe a test.';
    const audit = auditWriting(draft);
    const prompt = buildEditorialPrompt(draft, audit, { voiceSample: english });
    expect(prompt).toContain('Voice Anchor');
    expect(prompt).toContain('2–13 words per typical sentence, about 50% short sentences');
    expect(prompt).toContain('Do not copy wording or content from the sample.');
    expect(prompt).not.toContain(english);
    expect(buildEditorialPrompt(draft, audit, { voiceFingerprint: extractVoiceFingerprint(english) })).toBe(prompt);
    expect(buildEditorialPrompt(draft, audit, { voiceSample: '  ' })).toBe(buildEditorialPrompt(draft, audit));
    const zh = '我们记录了测试结果。';
    expect(buildEditorialPrompt(zh, auditWriting(zh), { voiceSample: chinese })).toContain('作者文风锚点（Voice Anchor）');
  });
});

describe('Chinese editorial regression cases', () => {
  it.each(['auto', 'zh'] as const)('preserves Chinese quotes and double dashes with locale %s', locale => {
    const text = '组长说：“结果很清楚，‘稳定’比速度重要。”我们复查了一次——随后关掉设备。';
    const audit = auditWriting(text, locale);
    expect(audit.counts).toMatchObject({ emDashes: 1, punctuation: 0 });
    expect(audit.weights.punctuation).toBe(0);
    expect(audit.naturalness.find(item => item.id === 'cleanliness')?.score).toBe(100);
    expect(audit.matches.some(match => /dash|punctuation/.test(match.ruleId ?? match.category))).toBe(false);
    expect(rewriteAiTells(text, { locale, stripMarkdown: true }).cleanedText).toBe(text);
    expect(rewriteAiTells(text, { locale, register: 'technical' }).cleanedText).toBe(text);
    expect(cleanInvisibleChars(text, true, locale)).toMatchObject({ text, normalizedQuotes: 0 });
    expect(fixEmDashes(text, 'comma', true, locale)).toEqual({ text, changes: { dashes: 0, quotes: 0 } });
    expect(analyze(text).findings.some(match => match.ruleId === 'PUNC01')).toBe(false);
    expect(clean(text, { ...defaultOptions, typography: true }).text).toBe(text);
  });

  it('protects quoted English in explicitly Chinese drafts and still handles mixed-language sentences', () => {
    const text = '“Status.”\n我们说：“测试结束。”';
    expect(cleanInvisibleChars(text, true, 'zh').text).toBe(text);
    expect(cleanInvisibleChars(text, true).text).toBe('"Status."\n我们说：“测试结束。”');
  });

  it('reports one density cue for three double dashes and leaves the punctuation score alone', () => {
    const text = '我去了车间——看了仪表——听到报警——于是关闭了电源。';
    const audit = auditWriting(text, 'zh');
    expect(audit.counts.emDashes).toBe(3);
    expect(audit.matches.filter(match => match.ruleId === 'zh-dense-dashes')).toHaveLength(1);
    expect(audit.matches.filter(match => match.category === 'punctuation').map(match => [match.text, match.coveredBy]))
      .toEqual(Array.from({ length: 3 }, () => ['——', 'zh-dense-dashes']));
    expect(audit.weights.punctuation).toBe(0);
    expect(auditWriting('现场的声音继续响着'.repeat(20) + text, 'zh').matches.some(match => match.ruleId === 'zh-dense-dashes')).toBe(false);
  });

  it.each(['你平时最头疼哪一个？留言区说说你的想法。', '遇到过类似问题吗？\n评论区聊聊你的看法！',
    '你有什么经验？说说你的办法。'])('flags the complete question and invitation in %s', ending => {
    const text = `我们已经看过数据。${ending}`;
    expect(auditWriting(text, 'zh').matches.find(match => match.ruleId === 'zh-engagement')?.text).toBe(ending);
    expect(auditWriting('你平时最头疼哪一个？请先核查订单记录。', 'zh').matches.some(match => match.ruleId === 'zh-engagement')).toBe(false);
  });

  it('finds seven Chinese phrases while preserving honest caveats and scores a covered one only once', () => {
    expect(auditWriting('说实话', 'zh').score).toBe(0);
    const phrases = ['先把结论放最前面', '换句话说', '值得关注的是', '范式转移', '护城河', '打破壁垒', '重塑生态'];
    for (const phrase of phrases) expect(auditWriting(phrase, 'zh').matches[0]?.text).toBe(phrase);
    const overlapping = auditWriting('这不是护城河，而是连续交付后的结果。', 'zh');
    expect(overlapping.matches.find(match => match.text === '护城河')?.coveredBy).toBe('zh-contrast');
    expect(overlapping.weights.clichés).toBe(0);
  });

  it('quotes the actual excerpt from each of the first three hits of the same rule', () => {
    const lines = ['不是口号，而是实际改动。', '并非速度，而是稳定。', '不是标题，而是正文。', '不是广告，而是说明。'];
    const draft = [lines[0], ...Array(6).fill(''), lines[1], lines[2], lines[3]].join('\n');
    const prompt = buildEditorialPrompt(draft, auditWriting(draft, 'zh')).split('原稿（JSON 字符串）')[0];
    for (const [i, line] of [1, 8, 9].entries()) expect(prompt).toContain(`第 ${line} 行 ${JSON.stringify(lines[i].slice(0, -1))}`);
    expect(prompt).toContain('+1 处');
    expect(prompt).not.toContain(lines[3]);
  });

  it('ignores list ordinals and Markdown table separators, while keeping versions intact', () => {
    const bare = 'Run v1.0 today.\nCheck 3.114 logs.\n| Version | Status |\n| 3.114.17 | ready |';
    const formatted = '1. Run v1.0 today.\n2. Check 3.114 logs.\n| Version | Status |\n| :--- | ---: |\n| 3.114.17 | ready |';
    const normalized = auditWriting(formatted).rhythm;
    expect(normalized).toEqual(auditWriting(bare).rhythm);
    expect(normalized.sentenceLengths).toEqual([3, 3, 2, 2]);
  });
});
