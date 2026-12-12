import { describe, expect, it } from 'vitest';
import { runMcpTool } from '../src/lib/mcp-tools';

const audit = (text, options = {}) => runMcpTool('audit_ai_tells', { text, ...options });
const ids = result => result.matches.map(match => match.ruleId ?? match.label);
const en = 'Was the rain supposed to let up by noon? The bell was damaged in transit. By noon the street had become a silver river. I packed faster, safer, clearer instructions for the evening shift. First I called Lee. Second I checked the loading bay. It was a gasket, not the pump, that failed.';
const hans = '还要等多久？记录被雨打湿了。天边压着一张灰毯，海风一吹，屋檐开始滴水。首先收好手套、量尺和标签，其次检查门栓。师傅说：“显而易见，你得等铃响了再进去。”这不是漏油，而是昨夜积下的雨水。';
const hant = '雨停了嗎？那扇門被風推開，院子裡像擱著一缸墨。先收好手套、量尺、標籤，再鎖門。他說：「你聽過『風會記路』嗎？」我站在門口等了一會兒。這不是腳步聲，而是雨打在窗框上。';
const translationese = '值得注意的是，执行效率还有待提高。我们检查了设备参数反复变动的夜间值班小组整理的纸质记录。当系统启动的时候，我们才能打开面板。对于交接流程来说，交接流程可以改善。排队速度确实变快了。换句话说，排队速度确实加快了。';
const abstract = 'The routing policy significantly improves reliability. The retry policy substantially improves the customer experience.';
const deepEn = `In today’s fast-paced world, teams need a reliable handoff. ${abstract} Ultimately, the future belongs to teams that embrace change.`;

describe('golden editorial evaluations', () => {
  it.each([['English', en, 'en', 'zh-Hans'], ['Simplified Chinese', hans, 'zh', 'zh-Hans'], ['Traditional Chinese', hant, 'zh', 'zh-Hant']])(
    'preserves authentic %s prose in both modes', (_, text, locale, zhVariant) => {
      for (const mode of ['safe', 'deep']) {
        const result = audit(text, { locale, mode });
        expect(result).toMatchObject({ score: 0, matches: [], authorGaps: [], zhVariant });
        expect(result.preservedNotes.length).toBeGreaterThanOrEqual(4);
      }
    });

  it('preserves code, inline code, links, tables and transcripts with accurate offsets for nearby cues', () => {
    const text = '听见了吗？\n> 值得注意的是，团队的体验显著提升！！\n\n```text\nIn today’s fast-paced world.\u200B\n```\n| 主机 | 备注 |\n| --- | --- |\n| 甲 | 显著提升！！！ |\n访问 https://example.com/a?b=3.14 后读 `x,y`。\n他说：“接下来让我们深入看看，先运行 `make`！！”。\n\n我们准备就绪,现在交接。';
    const result = audit(text, { mode: 'deep', zhVariant: 'zh-Hans' });
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]).toMatchObject({ text: ',', line: 13, label: '中文正文半角标点' });
    const match = result.matches[0];
    expect(text.slice(match.start, match.end)).toBe(',');
    expect(match.byteOffset).toBe(Buffer.byteLength(text.slice(0, match.start)));
    expect(result.preservedNotes.some(note => note.includes('代码'))).toBe(true);
  });

  it('requires neighboring contrast frames, with a narrow formulaic opening exception', () => {
    expect(ids(audit('并非水泵停了，而是过滤器堵住了。'))).toEqual([]);
    expect(ids(audit('The plug was not loose, but bent.'))).toEqual([]);
    expect(ids(audit('表面是例行检查，实则只是背熟流程。与其说这是反馈，不如说这是复读。'))).toEqual(['zh-contrast', 'zh-contrast']);
    expect(ids(audit('It’s not just another change — it’s the future of collaboration.'))).toEqual(['en-contrast']);
    expect(ids(audit('这不是改版，而是全新的工作方式。并非简化步骤，而是重新设计流程。'))).toEqual(['zh-contrast', 'zh-contrast']);
  });

  it('detects structural repetition in adjacent sentences without scoring inline parallelism', () => {
    const text = 'The service routes events quickly, keeping the queue empty. The service reads packets quietly, keeping the status current.';
    expect(ids(audit(text))).toEqual(['adjacent-isomorphism']);
    expect(ids(audit(text, { register: 'fiction' }))).toEqual([]);
    expect(ids(audit('She wanted it faster, safer, clearer by Friday.'))).toEqual([]);
  });

  it('finds all five Chinese structures with exact IDs and a lower score after revision', () => {
    expect(ids(audit(translationese))).toEqual(['zh-meta-opener', 'zh-stacked-modifier', 'zh-temporal-shell', 'zh-topic-shell', 'zh-redundant-restatement']);
    const clean = '执行效率还有待提高。我们检查了夜班小组整理的纸质记录，记录里提到设备参数反复变动。系统启动后才能打开面板。交接流程可以改善。排队速度变快了。';
    expect(audit(translationese).score).toBeGreaterThan(audit(clean).score);
    expect(audit(clean).score).toBe(0);
  });

  it('keeps needed time, scope, evidence and an explanatory paraphrase', () => {
    const text = '当电压回升时，控制器会自动复位。对于夜班人员来说，白天开放的窗口没有用。值得注意的是，旧版只有 3 台终端能连接。流程改了。换句话说，值班同事现在可以从侧门进楼。';
    expect(audit(text).matches).toEqual([]);
  });

  it('checks Chinese prosaic emphasis and punctuation while keeping values, technical tokens and one emphasis', () => {
    const text = '这是 **统一流程**、**高效标准**、**改进方案**！！测试记录,今天入库。参数是 3.14，字段来自 JSON:API。';
    expect(ids(audit(text))).toEqual(['中文正文加粗过密', 'Repeated exclamations', '中文正文半角标点']);
    expect(audit('这回只标出 **关键阀门**。测试输入是 3.14；接口返回 JSON:API。').matches).toEqual([]);
    expect(audit('她冲进院子大喊，快开门！！', { register: 'fiction' }).matches).toEqual([]);
  });

  it('uses deep mode for English opener, abstract claims, author questions and ending', () => {
    expect(ids(audit(deepEn))).toEqual(['editorial-opener', 'editorial-ending']);
    expect(audit(deepEn).authorGaps).toEqual([]);
    const deep = audit(deepEn, { mode: 'deep' });
    expect(ids(deep)).toEqual(['editorial-opener', 'abstract-claim-cluster', 'editorial-ending']);
    expect(deep.authorGaps).toEqual([expect.objectContaining({ line: 1, text: abstract, prompt: expect.stringContaining('[Author detail needed:') })]);
    const revision = 'Teams need a reliable handoff. The routing policy and retry policy aim to help. We still need measurements to check the outcomes.';
    expect(audit(revision, { mode: 'deep' }).score).toBeLessThan(deep.score);
  });

  it('uses deep mode for Chinese structure and preserves concrete evidence', () => {
    const text = '接下来让我们深入看看，项目已经开始。新流程显著提升处理效率。新设置大幅优化了交接体验。让我们拭目以待。';
    const deep = audit(text, { mode: 'deep' });
    expect(ids(deep)).toEqual(['editorial-opener', 'abstract-claim-cluster', 'editorial-ending']);
    expect(deep.authorGaps).toHaveLength(1);
    expect(audit('新版显著提升处理效率。新版大幅优化交接体验。实测排队从 8 分钟降到 3 分钟。', { mode: 'deep' }).authorGaps).toEqual([]);
  });

  it.each([
    ['pr-review', 'This PR implements a robust, comprehensive and scalable solution.', 'pr-claims', 'This PR caps retries at four in queue/worker.ts:81. I checked the unit tests.'],
    ['release-notes', 'We’re thrilled to announce a groundbreaking update. The new experience raises the bar.', 'release-stock-claim', 'You can export a filtered report from the History tab in version 1.4.'],
  ])('routes %s and scores the revised copy lower', (register, text, id, revised) => {
    const before = audit(text, { register });
    expect(ids(before)).toContain(id);
    expect(audit(revised, { register }).score).toBe(0);
    expect(before.score).toBeGreaterThan(0);
  });

  it('builds a restrained deep prompt and locks information and voice in both modes', () => {
    const voiceSample = 'Shall we wait? I moved it — just a little.';
    const text = deepEn + '\n\nIt might help. See https://example.com.\n| Key | Value |\n| --- | --- |\n| A | 3 |';
    const run = options => runMcpTool('build_editorial_prompt', { text, voiceSample, ...options }).prompt;
    for (const mode of ['safe', 'deep']) {
      const prompt = run({ mode });
      expect(prompt).toContain('Information Conservation Lock');
      expect(prompt).toContain('override conflicting generic editing rules');
      expect(prompt).toContain('“might” stays “might”');
      expect(prompt).toContain(JSON.stringify(text));
      expect(prompt).not.toContain(voiceSample);
    }
    const deep = run({ mode: 'deep', maxEdits: 1, register: 'postmortem' });
    expect(deep).toContain('Pass 3 — Fact-Conservation');
    expect(deep).toContain('up to 1');
    expect(deep).toContain('[Author detail needed:');
    expect(deep).toContain('affected service');
  });

  it('reports deterministic voice statistics and deduplicates custom bans independently of voice', () => {
    const samples = ['Wait. Then take the red bag. Then close the hatch — gently. Why rush?'];
    const result = runMcpTool('extract_voice_card', { samples, extraBans: [' unlock the potential ', 'Big Talk', 'big talk'] });
    expect(result.voiceCard).toMatchObject({
      language: 'en', unit: 'words', sentenceCount: 4, sentenceLength: { median: 3.5, q1: 1.75, q3: 5, iqr: 3.25 },
      shortSentenceShare: 1, punctuationSignature: { per: 1000, emDash: 76.92, question: 76.92 },
      preferredTransitions: [{ text: 'then', count: 2 }],
    });
    expect(result.voiceCard.ruleOverrides).toContain('Keep the author’s natural em dashes.');
    expect(result.banList.filter(phrase => /big talk|unlock the potential/i.test(phrase))).toEqual(['unlock the potential', 'Big Talk']);
    expect(result.portablePromptBlock).toMatch(/^## Voice Card[\s\S]+## Do-Not-Say List/);
    expect(result.portablePromptBlock).not.toContain(samples[0]);
  });

  it.each(['release-notes', 'pr-review', 'postmortem', 'tech-article', 'editorial', 'fiction', 'social'])(
    'returns a bounded, localized checklist for %s', venue => {
      const guide = runMcpTool('get_venue_editing_guide', { venue, locale: 'zh-Hant' });
      expect(guide.structuralTraps).toHaveLength(3);
      expect(guide.selfCheckQuestions).toHaveLength(3);
      expect(guide.preservationWhitelist).toHaveLength(3);
      expect(guide.punctuationAndRegister).toContain('「」');
      expect(guide.punctuationAndRegister).toContain('『』');
      expect(runMcpTool('get_venue_editing_guide', { venue, locale: 'zh-Hans' }).punctuationAndRegister).toContain('“”');
    });

  it('rejects invalid options and sample sizes through the shared tool boundary', () => {
    for (const [tool, args] of [
      ['audit_ai_tells', { text: '', mode: 'strict' }],
      ['audit_ai_tells', { text: '', zhVariant: 'zh' }],
      ['build_editorial_prompt', { text: '', maxEdits: 1.5 }],
      ['build_editorial_prompt', { text: '', maxEdits: 13 }],
      ['extract_voice_card', { samples: [] }],
      ['extract_voice_card', { samples: [1] }],
      ['extract_voice_card', { samples: ['🧰'.repeat(8001)] }],
      ['extract_voice_card', { samples: Array(4).fill('文'.repeat(8000)) }],
      ['extract_voice_card', { samples: ['句子。'], extraBans: Array(31).fill('phrase') }],
      ['get_venue_editing_guide', { venue: 'general' }],
    ]) {
      expect(() => runMcpTool(tool, args)).toThrow();
    }
    expect(runMcpTool('extract_voice_card', { samples: Array(3).fill('文'.repeat(8000)) }).voiceCard.language).toBe('zh');
  });
});
