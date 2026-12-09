import { describe, expect, it } from 'vitest';
import { detectLanguage } from '../engine';
import { auditMultilingualText } from './multilingual-audit';
import { auditWriting, rewriteAiTells } from './rewrite-engine';
import { auditSamples } from '../tell-workbench';
import { runMcpTool } from './mcp-tools';

const examples = [
  ['en', 'This is the note we sent to our friends with the details for next week.'],
  ['zh', '周三停水，昨天我去楼下借了两桶。晚上水就来了。'],
  ['ja', '図書館は火曜も開いています。窓口で予約してください。'],
  ['es', 'Hoy en día, los vecinos también usan el patio para comer cuando hay sol.'],
  ['fr', 'Nous avons ouvert la porte et puis les enfants sont allés dans le jardin.'],
  ['de', 'Die Kinder sind heute mit dem Rad zur Schule gefahren und kommen später zurück.'],
] as const;

describe('native language routing', () => {
  it.each(examples)('recognizes %s in ordinary prose', (language, text) => {
    expect(detectLanguage(text)).toBe(language);
    expect(auditMultilingualText(text).language).toBe(language);
  });

  it('distinguishes unaccented European languages, kana and protected text', () => {
    expect(detectLanguage('La casa del pueblo es un lugar para todos los vecinos.')).toBe('es');
    expect(detectLanguage('Les enfants jouent dans le parc avec leur chien.')).toBe('fr');
    expect(detectLanguage('Das ist der Garten von meinem Vater und die Kinder spielen dort.')).toBe('de');
    expect(detectLanguage('運行情報')).toBe('zh');
    expect(detectLanguage('運行情報はこちら')).toBe('ja');
    expect(detectLanguage('Ordinary text with the link https://example.org/かな and `これは日本語です`.')).toBe('en');
    expect(auditMultilingualText('重要な役割を果たしています。', 'en').language).toBe('en');
  });

  it('keeps existing English scoring and offsets', () => {
    const text = auditSamples[0].text;
    const before = auditWriting(text);
    const after = auditMultilingualText(text);
    expect(after.weights).toEqual(before.weights);
    expect(after.rhythm).toEqual(before.rhythm);
    expect(after.matches.map(({ rewriteOptions, ...match }) => match)).toEqual(before.matches);
    expect(after.cadence.burstinessCv).toBeGreaterThan(0);
  });
});

describe('native editorial evidence', () => {
  it('counts Han characters across protected spans and skips stylometry scores on short drafts', () => {
    const audit = auditMultilingualText('1. 甲乙 `这是代码` 丙丁。\n2. 戊己 https://example.com/示例 庚辛；壬癸 v1.2.3。\n\n| 项目 | 单位 |\n| --- | --- |\n| 规格 | 文本 |', 'zh');
    expect(audit.rhythm.sentenceLengths).toEqual([4, 4, 2]);
    expect(audit.rhythm.variance).toBeCloseTo(8 / 9);
    expect(audit.cadence).toMatchObject({ unit: 'han-character', totalUnits: 10, minimumUnits: 60, status: 'insufficient_length',
      bigrams: null, trigrams: null });
    expect(audit.matches).not.toContainEqual(expect.objectContaining({ ruleId: 'uniform-rhythm' }));
  });

  it('measures Unicode Han 2-grams and 3-grams only within prose runs', () => {
    const audit = auditMultilingualText('甲𠀀乙丙'.repeat(5).concat('。').repeat(3), 'zh');
    expect(audit.cadence).toMatchObject({ totalUnits: 60, burstinessCv: 0, bigrams: { total: 57, unique: 4 },
      trigrams: { total: 54, unique: 4 } });
    expect(audit.matches).toContainEqual(expect.objectContaining({ ruleId: 'native-zh-ngram' }));
  });

  it('owns Chinese phrase overlap, preserves technical terms, and allows dialogue dashes', () => {
    const audit = auditMultilingualText('值得注意的是，规模还会扩大。\n\n我们不仅讨论底层逻辑，而且重塑格局。大家不仅写了方案，而且深度剖析数据。', 'zh');
    expect(audit.matches.filter(match => match.text === '值得注意的是')).toHaveLength(2);
    expect(audit.matches).toContainEqual(expect.objectContaining({ text: '值得注意的是', ruleId: 'native-zh-translationese', coveredBy: 'zh-meta-opener' }));
    expect(audit.matches).toContainEqual(expect.objectContaining({ text: '深度剖析', coveredBy: 'native-zh-paired' }));
    expect(audit.matches.filter(match => match.ruleId === 'native-zh-paired')).toHaveLength(1);
    const literal = auditMultilingualText('闭环控制器读取压差。多维度数组从零开始。机械抓手夹住传感器。', 'zh', 'technical');
    expect(literal.matches).toHaveLength(0);
    const list = auditMultilingualText('1. **核心优势**：少一台泵\n2. **基本优势**：少一根管\n3. **另外优势**：少一人值班', 'zh');
    expect(list.matches.filter(match => match.category === 'structural')).toMatchObject([{ ruleId: 'native-zh-bold' }]);
    const dashes = auditMultilingualText('——快跑！\n——等我。\n他说：“别急——就在门外——等着。”', 'zh');
    expect(dashes.matches.some(match => match.ruleId === 'zh-dense-dashes')).toBe(false);
    expect(auditMultilingualText('事情——你知道——其实——没那么复杂。', 'zh').matches)
      .toContainEqual(expect.objectContaining({ ruleId: 'zh-dense-dashes' }));
  });

  it('finds Japanese register drift only within a paragraph and applies native punctuation', () => {
    const text = '会場は空いています。予約は不要だ。\n\n「もう満員だ。」と彼は言いました。案内,ここにあります。';
    const audit = auditMultilingualText(text);
    expect(audit.language).toBe('ja');
    expect(audit.cadence.unit).toBe('japanese-character');
    expect(audit.matches.filter(match => match.ruleId === 'native-ja-register')).toMatchObject([{ text: 'だ', line: 1 }]);
    expect(audit.matches.find(match => match.text === ',')).toMatchObject({ ruleId: 'native-ja-width', rewriteOptions: ['、'] });
    expect(auditMultilingualText('資料はあります。\n\n案内は不要だ。\n`必要です。不要だ。`', 'ja').matches).toHaveLength(0);
  });

  it.each([
    ['es', 'En resumen, no solo se amplía el horario, sino también la sala.', 'En resumen', 'La ciudad de Resumen queda lejos.'],
    ['fr', 'En résumé, non seulement la salle ouvre, mais aussi la cour.', 'En résumé', 'Nous avons acheté du pain pour le pique-nique.'],
    ['de', 'Darüber hinaus gibt es nicht nur Bänke, sondern auch Tische.', 'Darüber hinaus', 'Die Kinder spielen heute draußen.'],
  ] as const)('matches %s phrases, paired structures and word boundaries', (language, text, span, ordinary) => {
    const report = auditMultilingualText('Préface\n\n' + text, language);
    expect(report.cadence.unit).toBe('word');
    expect(report.matches).toContainEqual(expect.objectContaining({ text: span, start: 9, byteOffset: 10, line: 3 }));
    expect(report.matches).toContainEqual(expect.objectContaining({ ruleId: `native-${language}-paired` }));
    expect(auditMultilingualText(ordinary, language).matches).toHaveLength(0);
    expect(auditMultilingualText('> ' + text + '\n\n`' + text + '`', language).matches).toHaveLength(0);
  });

  it('performs language-matched local edits without changing protected text', () => {
    const original = 'En resumen, la sala abre. `cabe destacar` y «en resumen».';
    expect(rewriteAiTells(original, { language: 'es' }).cleanedText).toBe('La sala abre. `cabe destacar` y «en resumen».');
    expect(rewriteAiTells(original, { language: 'es', intensity: 'hard' }).cleanedText).toBe(original);
    expect(rewriteAiTells('周一,我们开门。引文「周二,休息」。', { language: 'zh' }).cleanedText).toBe('周一，我们开门。引文「周二,休息」。');
  });

  it('routes discovery defaults and optional language across tools', () => {
    expect(runMcpTool('clarify_cleanup_goal', undefined)).toMatchObject({ settings: { contentType: 'blog', language: 'auto', intensity: 'balanced' },
      route: { tool: 'rewrite_ai_tells' }, missing: ['contentType', 'language', 'intensity'] });
    expect(runMcpTool('clarify_cleanup_goal', { contentType: 'wechat', intensity: 'deep' })).toMatchObject({
      route: { tool: 'build_editorial_prompt', arguments: { language: 'zh', register: 'social', mode: 'deep' } } });
    expect(runMcpTool('clarify_cleanup_goal', { contentType: 'image-metadata' })).toMatchObject({ route: { tool: 'image-inspect', input: 'local image' } });
    expect(runMcpTool('audit_ai_tells', { text: 'En resumen, abrimos.', locale: 'en', language: 'es' })).toMatchObject({ language: 'es' });
    expect(() => runMcpTool('audit_multilingual_text', { text: 'A draft', language: 'it' })).toThrow('Invalid language');
  });
});
