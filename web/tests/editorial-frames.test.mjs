import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { auditMultilingualText as audit } from '../src/lib/multilingual-audit';
import { telemetry } from '../src/tell-workbench';
import { runMcpTool } from '../src/lib/mcp-tools';

const zcode = readFileSync(new URL('../scripts/fixtures/zcode-zh.txt', import.meta.url), 'utf8').trim();
const ids = result => result.matches.filter(m => !m.coveredBy).map(m => m.ruleId);
const specificity = result => result.naturalness.find(d => d.id === 'specificity').score;
const frames = ['zh-manual-list', 'zh-couplet', 'zh-callback'];

it.each([
  ['ZCode', zcode],
  ['AI 测评说明书体', `很多朋友在选择智能助手的时候，都会关心同一个问题，那就是究竟哪款产品更适合自己的日常工作。经过一番体验，可以从下面几个维度来理解。
第一点是响应速度，决定了整体使用体验。第二点是内容质量，决定了最终交付效果。第三点是场景适配，决定了长期使用价值。
看似简单的选择，实则考验着每个人对自身需求的理解。
回到最初的问题，你准备好了吗？`],
  ['端水行业分析体', `这场席卷行业的转型，给参与其中的企业带来了前所未有的挑战，同时也给那些愿意率先拥抱变化的企业带来了难得的机会。
第一类企业选择观望，希望等到市场更加成熟。第二类企业选择跟进，希望抓住市场释放的红利。第三类企业选择自研，希望掌握发展的主动权。
技术本身没有对错，关键在于如何使用。表面上是路线之争，实质上是认知之争。
换作是你，愿意现在下注吗？`],
  ['假共情公众号鸡汤体', `有没有那么一个瞬间，你明明已经很努力了，却还是觉得自己做得不够好？每一个独自走过漫长黑夜的人，都值得被这个世界温柔地拥抱。
第一种情况是你太在意别人的眼光，把所有人的期待都背在了自己身上。第二种情况是你太害怕失败，把每次跌倒都当成了终点。
说到底，成长从来不是一场孤独的赛跑。
不妨问自己一个问题，你有多久没有好好爱自己了？`],
])('finds independent frames and missing evidence in %s', (_, text) => {
  const result = audit(text);
  expect(ids(result)).toEqual(expect.arrayContaining(frames));
  expect(result.score).toBeGreaterThanOrEqual(15);
  expect(result.voiceProof).toMatchObject({ anchorCount: 0, nudge: expect.stringContaining('实测') });
  expect(specificity(result)).toBeLessThan(100);
});

it.each(['audit_ai_tells', 'audit_multilingual_text'])('keeps exact sample spans and cadence in %s', tool => {
  const result = runMcpTool(tool, { text: zcode });
  expect(result.rhythm).toMatchObject({ sentenceLengths: [16,14,18,19,25,12,22,22], uniform: true });
  expect(ids(result)).toEqual(['uniform-rhythm', 'zh-manual-list', 'zh-couplet', 'zh-couplet', 'zh-couplet', 'zh-callback']);
  for (const m of result.matches) {
    expect(zcode.slice(m.start, m.end)).toBe(m.text);
    expect(m.byteOffset).toBe(Buffer.byteLength(zcode.slice(0, m.start)));
  }
});
it.each(['种','类','个','点','步'])('detects a %s run across paragraphs once', unit => {
  expect(ids(audit(`第一${unit}关注速度。\n\n第二${unit}考虑成本。\n\n第三${unit}强调质量。`))).toEqual(['zh-manual-list']);
});
it.each(['尴尬事小，失信事大', '表面上看是业务，本质上是选择', '表面上看很美，实际上很难', '看似合理实则错误',
  '归根结底，改变从来不是简单的事', '工具本身没有对错，关键在于边界', '问题从来不在工具，而在于选择'])('spots %s', value => {
  expect(ids(audit(value, 'zh'))).toEqual(['zh-couplet']);
});
it.each(['回到最开始的问题', '换成你，会选它吗？','如果是你，你会答应吗？','你觉得呢？欢迎在评论区留言。','欢迎在评论区聊聊','欢迎在评论区分享你的看法'])('claims a single ending for %s', text => {
  expect(ids(audit(text, 'zh'))).toEqual(['zh-callback']);
  expect(ids(audit(text + '\n\n后来下雨了。\n\n我赶紧收衣服。', 'zh'))).not.toContain('zh-callback');
});
it.each(['不是速度，而是温度。不是答案，而是态度。','不只是改变，更是成长。不只是机会，更是责任。'])('finds repeated reversals in %s', text => {
  expect(ids(audit(text))).toEqual(['zh-contrast','zh-contrast']);
});
it.each([
  ['unlinked-claims', 'The benchmark is saturated. The model still fails in production.'],
  ['phantom-authority', 'Experts agree that the next wave of productivity will transform work.'],
  ['en-about', 'It’s not about building faster. It’s about building smarter.'],
  ['en-contrast', 'It’s not just another tool — it’s the future of collaboration.'],
  ['en-stacked-hook', 'Unpopular opinion:\n\nShip less.\n\nLearn more.\n\nWin bigger.'],
  ['editorial-ending', 'Looking ahead, the future is bright for those who embrace change.'],
])('finds %s in English', (id, text) => {
  for (const intensity of ['balanced','deep']) {
    const result = audit(text, 'en', 'general', intensity);
    expect(ids(result)).toContain(id);
    expect(result.score).toBeGreaterThan(0);
  }
});

// First-hand observations from this regression run, including the packaged
// extension under Node 22.23.5. Timings are prose fixtures, never test budgets.
it.each([
  '我实测了三轮，每轮拿同一篇稿子跑 100 次。第一轮花了 33 毫秒，第二轮只花了 22 毫秒，第三轮是 21 毫秒。我觉得拿最快的一轮写进宣传页挺糊弄人的，光是预热就能差这么多。',
  '我觉得把这篇稿子叫作一百七十字有点含糊。第一步用 `trim()` 掐掉尾巴上的换行，第二步数汉字，第三步才轮到算字节。我实测有 148 字，连标点和空行一起存下来占了 498 个字节。',
  '我试过在 390px 宽的窗口里读这段稿子。改之前，连着 3 行建议一字不差，读到第二行我就想跳过去。我觉得写清判断的依据比反复劝人改句式管用。',
  'I ran the same draft through the extension engine 100 times per batch on Node 22. The first batch took 33ms and the next two took 22ms and 21ms. I would keep the cold run in the chart, especially for a popup.',
  'I tested the old preview with the same Chinese article in both tools. One counter gave me nine units for the opening sentence, the other sixteen. I prefer counting Han characters here because I can check the result with a pencil.',
  'I measured the trimmed fixture with Node 22 and got 498 bytes for 170 UTF-16 units. I still think one offset would be easier to explain, but the byte count earns its keep when a client highlights the wrong phrase.',
  // Additional synthetic edge cases.

  '我实测过两次。第一次跑了 38 秒，第二次只用 7 秒。别急着夸它，缓存没清。我觉得把第一次的结果贴出来才算厚道。',
  '我觉得这个按钮该删。上周我看着 3 人挨个点错，最后一位把手机递给我，说你来。那一刻我脸都红了。',
  '我实测在旧机器上等了 42 秒。第一步运行 `npm ci`。第二步运行 `npm test`。第三步翻开 test.log 看报错。我不肯把这段等待算到编译头上。',
  'I ran the importer on 3 GB of logs. It took 42 seconds on my laptop, with the fan rattling like a spoon in a jar. I prefer the slower version because I can stop it halfway.',
  'I measured 320ms in Chrome DevTools after a cold start. My first chart hid that spike, so I threw it out. I still think we should keep the plain form.',
  'I tested Node 22 with 700 requests. The socket stayed open for 5 seconds after shutdown, which surprised me. I suspect the test harness, but I have no trace yet.',
])('leaves first-person reporting alone — %s', text => {
  for (const intensity of ['balanced','deep']) {
    const result = audit(text, 'auto', 'general', intensity);
    expect(result.matches).toEqual([]);
    expect(telemetry(result, 'proof', text)).not.toContain('The sentences are similar in length');
    expect(result.score).toBe(0);
    expect(result.voiceProof.anchorCount).toBeGreaterThanOrEqual(2);
    expect(result.voiceProof.personalStanceCount).toBeGreaterThan(0);
    expect(result.voiceProof.nudge).toBeNull();
  }
});
it.each(['“看似容易实则很难。”','`尴尬事小，失信事大`','第一步等 30 秒。第二步按 2 次。第三步关机。',
  '第一种方法便宜。第二种反而更快。','第一点是价格。说到这儿先插一句。第二点是速度。第三点是稳定性。'])('preserves %s', text => {
  expect(ids(audit(text))).not.toContain('zh-manual-list');
  expect(ids(audit(text))).not.toContain('zh-couplet');
});
it('keeps short notes, irregular cadence and hard-only mode outside the new calibration', () => {
  const note = audit('雨停了，楼下修车的师傅把凳子挪到了树底下。我从窗口把钥匙丢给他，他一把就接住了。');
  expect(note.voiceProof.nudge).toBeNull();
  expect(specificity(note)).toBe(100);
  expect(audit(zcode + '不。').rhythm.uniform).toBe(false);
  expect(audit(zcode, 'zh', 'general', 'hard').matches).toEqual([]);
});

it.each([
  ['en', 'Experts agree. Mistakes were made. ', 'draft ', 95, 'I think so.'],
  ['zh', '尴尬事小，失信事大。看似合理实则错误。', '字', 104, '我觉得。'],
])('only lowers specificity at the %s boundary with multiple independent cues', (lang, prefix, pad, n, stance) => {
  const at = prefix + pad.repeat(n);
  expect(audit(at, lang).voiceProof.nudge).toContain('1–2');
  expect(specificity(audit(at, lang))).toBe(85);
  for (const text of [prefix + pad.repeat(n - 1), at + stance]) {
    expect(audit(text, lang).voiceProof.nudge).toBeNull();
    expect(specificity(audit(text, lang))).toBe(100);
  }
});
