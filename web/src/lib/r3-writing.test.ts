// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { strToU8, strFromU8, zipSync, unzipSync } from 'fflate';
import { analyzeReadabilityCadence } from './cadence-analyzer';
import { cleanDocx, readDocx, zipCleanedFiles } from './docx-cleaner';
import { auditWriting, replacementChoices, replacementEdit, rewriteAiTells } from './rewrite-engine';
import { plainTextFromHtml } from './rich-paste';
import { checkStyleGuide, mergeStyleRules, validateStyleRules } from './style-guide';
import { lexiconEntries } from './tell-lexicon';

describe('deterministic rewrites', () => {
  it('publishes a preferred replacement and 2–3 distinct choices for every lexicon phrase', () => {
    const all = [...lexiconEntries('en'), ...lexiconEntries('zh')];
    expect(all.length).toBeGreaterThanOrEqual(180);
    for (const { phrase, preferred, alternatives } of all) {
      expect(typeof preferred, phrase).toBe('string');
      expect(alternatives.length, phrase).toBeGreaterThanOrEqual(2);
      expect(alternatives.length, phrase).toBeLessThanOrEqual(3);
      expect(new Set(alternatives).size, phrase).toBe(alternatives.length);
    }
  });

  it('drops a high score, removes an adjacent filler and handles CJK and protected code', () => {
    const text = 'In today’s fast-paced world, leverage a rich tapestry of tools — even with a pivotal constraint.\u200B 值得注意的是，团队会持续赋能。';
    const result = rewriteAiTells(text);
    expect(result.beforeScore).toBeGreaterThanOrEqual(35);
    expect(result.afterScore).toBeLessThan(15);
    expect(result.cleanedText).toBe('Use a mix of tools, even with a key constraint. 团队会持续支持。');
    expect(result.removedInvisibleCount).toBe(1);
    expect(result.replacements.length).toBe(6);
    expect(rewriteAiTells('In conclusion, as we have seen, keep it.').cleanedText).toBe('Keep it.');
    expect(rewriteAiTells('This is code: `delve into`.').cleanedText).toBe('This is code: `delve into`.');
  });

  it('provides offset-safe replacement choices in X-Ray', () => {
    const text = 'Delve into the results.';
    const match = auditWriting(text).matches[0];
    expect(replacementChoices(match)).toEqual(['examine', 'look at', 'explore']);
    expect(replacementEdit(text, match, 'look at')).toMatchObject({ start: 0, end: 10, replacement: 'Look at' });
    const opener = 'In conclusion, check the totals.';
    expect(replacementEdit(opener, auditWriting(opener).matches[0], '')).toMatchObject({ replacement: 'C', end: 16 });
  });
});

describe('custom and cadence diagnostics', () => {
  it('supports style rules with notes, literal punctuation, word boundaries and Unicode offsets', () => {
    const rules = validateStyleRules([{ find: 'team synergy', replace: 'teamwork', note: 'House style' }, { find: 'C++' }, { find: '赋能', replace: '帮助' }]);
    const text = 'Hi 👋\nTeam synergy is about C++. 团队赋能。 synergyville.';
    const checked = checkStyleGuide(text, rules);
    expect(checked.fixedText).toBe('Hi 👋\nteamwork is about C++. 团队帮助。 synergyville.');
    expect(checked.matches[0]).toMatchObject({ start: 6, end: 18, byteOffset: 8, line: 2, reason: 'House style' });
    expect(checkStyleGuide(text, rules, true).matches).toHaveLength(2);
    expect(auditWriting(text, 'auto', rules).counts.custom).toBe(3);
    expect(rewriteAiTells(text, { customRules: rules }).cleanedText).toBe(checked.fixedText);
    expect(mergeStyleRules(rules, [{ find: 'TEAM SYNERGY', replace: '' }])).toHaveLength(3);
    expect(() => validateStyleRules([{ find: ' ', replace: 'test' }])).toThrow();
  });

  it('reports actionable English and Chinese cadence cues', () => {
    const draft = 'It lists red, green, and blue. It lists dogs, cats, and birds. It lists tea, milk, and water.';
    expect(analyzeReadabilityCadence(draft)).toMatchObject({ burstiness: 0, uniform: true,
      repetitiveOpeners: [{ opener: 'it', startSentence: 1, count: 3 }], triadicSentences: [1, 2, 3],
      suggestions: expect.arrayContaining([expect.stringContaining('3 consecutive sentences')]),
    });
    const zh = '此外，可以看到数据。此外，我们会核对结果。此外，团队会继续收集信息。';
    expect(analyzeReadabilityCadence(zh, 'zh').repetitiveOpeners[0]).toMatchObject({ opener: '此外', count: 3 });
    expect(analyzeReadabilityCadence('word '.repeat(130)).paragraphs[0].overlong).toBe(true);
  });

  it('sanitizes pasted formatting without parsing external content into the active page', () => {
    const text = plainTextFromHtml('<p>Hello<span style="display:none">hidden</span><span>\u200B</span> <mark>world</mark>.</p>' +
      '<script>no</script><p><b>Next</b><img src="https://example.invalid/track"><br>line</p>');
    expect(text).toBe('Hello world.\n\nNext\nline');
  });
});

const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const documentXml = `<w:document xmlns:w="${w}"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Delve </w:t></w:r>
<w:r><w:rPr><w:i/></w:rPr><w:t>into results\u200B</w:t></w:r><w:r><w:tab/><w:t>Team synergy</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>data</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`;
const headerXml = `<w:hdr xmlns:w="${w}"><w:p><w:r><w:t>In conclusion, read on.</w:t></w:r></w:p></w:hdr>`;
const footerXml = `<w:ftr xmlns:w="${w}"><w:p><w:r><w:t>值得注意的是，全文已审阅。</w:t></w:r></w:p></w:ftr>`;
const untouched = {
  '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
  'word/styles.xml': strToU8(`<w:styles xmlns:w="${w}"/>`),
  'word/media/image1.png': Uint8Array.of(137, 80, 78, 71),
  'word/_rels/document.xml.rels': strToU8('<Relationships/>'),
};

it('round-trips DOCX runs, styles, tables, headers and footers, and keeps other ZIP entries byte-exact', () => {
  const original = readDocx(zipSync({ ...untouched, 'word/document.xml': strToU8(documentXml),
    'word/header1.xml': strToU8(headerXml), 'word/footer1.xml': strToU8(footerXml) }));
  const result = cleanDocx(original, { customRules: [{ find: 'Team synergy', replace: 'Teamwork' }] });
  expect(result).toMatchObject({ replacementCount: 4, removedInvisibleCount: 1 });
  expect(result.afterScore).toBeLessThan(result.beforeScore);
  const reopened = readDocx(result.bytes);
  expect(reopened.text).toContain('Examine results\nTeamwork\ndata');
  expect(reopened.text).toContain('Read on.');
  expect(reopened.text).toContain('全文已审阅。');
  for (const [path, bytes] of Object.entries(untouched)) expect([...reopened.files[path]]).toEqual([...bytes]);
  const afterXml = strFromU8(reopened.files['word/document.xml']);
  expect(afterXml).toContain('<w:b/>');
  expect(afterXml).toContain('<w:i/>');
  expect(afterXml).toContain('<w:tab/>');
  expect(afterXml).toContain('<w:pStyle w:val="Heading1"/>');
  expect(afterXml).toContain('<w:tbl>');
  expect(afterXml).toContain('xml:space="preserve">Examine</w:t>');
  expect(afterXml).toContain('<w:t xml:space="preserve"> results</w:t>');
  const zip = unzipSync(zipCleanedFiles([{ name: 'report.docx', bytes: result.bytes }, { name: 'report.docx', bytes: result.bytes }]));
  expect(Object.keys(zip)).toEqual(['report.docx', 'report-2.docx']);
  expect(readDocx(zip['report-2.docx']).text).toBe(reopened.text);
  expect(cleanDocx(original).beforeScore).toBe(result.beforeScore);
});

it('rejects invalid or missing Word XML before cleaning', () => {
  expect(() => readDocx(zipSync({ 'word/document.xml': strToU8(documentXml) }))).toThrow('must contain');
  expect(() => readDocx(zipSync({ ...untouched, 'word/document.xml': strToU8('<broken>') }))).toThrow('Invalid Word XML');
});
