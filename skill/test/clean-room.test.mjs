import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { strFromU8, strToU8, unzipSync, zipSync } from '../../web/node_modules/fflate/esm/index.mjs';

const localCli = fileURLToPath(new URL('../../skills/noaitell/noaitell.mjs', import.meta.url));
const skillDoc = readFileSync(new URL('../../skills/noaitell/SKILL.md', import.meta.url), 'utf8');
const run = (args, input) => spawnSync(process.execPath, [localCli, ...args], { input, encoding: 'utf8' });
const printed = (result, status = 0) => {
  assert.equal(result.status, status, result.stderr);
  return JSON.parse(result.stdout);
};
const gauge = text => printed(run(['--stylometry', '-'], text));
const blankMetrics = ['mattr', 'burstinessCv', 'aiCadenceDensityPer100Words', 'compositeGauge'];

function workspace(t) {
  const directory = mkdtempSync(join(tmpdir(), 'noaitell-clean-room-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return {
    path: name => join(directory, name),
    put(name, data) {
      const path = join(directory, name);
      writeFileSync(path, data);
      return path;
    },
  };
}

test('MATTR averages overlapping windows and normalizes the case of tokens', () => {
  const words = Array.from({ length: 31 }, (_, index) => `token${index}`);
  words[29] = 'TOKEN0';
  const result = gauge(words.join(' ') + '.');
  assert.equal(result.wordCount, 31);
  assert.equal(result.mattrWindowWords, 30);
  assert.equal(result.mattr, 0.9833); // (29/30 + 30/30) / 2
  assert.equal(result.burstinessCv, null);
  assert.equal(gauge('grain '.repeat(30)).mattr, 0.0333);
});

test('burstiness CV uses population sentence-length variance and tolerates uniform sentences', () => {
  const sentence = count => 'Grain ' + 'falls '.repeat(count - 1).trimEnd() + '.';
  const result = gauge([5, 10, 15].map(sentence).join(' '));
  assert.equal(result.wordCount, 30);
  assert.equal(result.sentenceCount, 3);
  assert.equal(result.burstinessCv, 0.4082); // sqrt((25 + 0 + 25) / 3) / 10
  assert.equal(gauge([10, 10, 10].map(sentence).join(' ')).burstinessCv, 0);
});

test('cadence density and the composite use rule counts, with no authorship verdict', () => {
  const text = 'The pump will send the water to the tank. The pump will send the water to the field. The pump will send the water to the drain. The pump will send the water to the pool.';
  const result = gauge(text);
  assert.equal(result.aiCadenceDensityPer100Words, 2.7778);
  assert.equal(result.compositeGauge, 86.1111);
  assert.match(result.note, /do not determine authorship/);
  assert.deepEqual(gauge(text), result);
});

test('0 and 29 words are insufficient, while 30 unprotected words permit measurement', () => {
  for (const [text, count] of [['', 0], ['word '.repeat(29) + '\n\n> quoted outside the measurement', 29]]) {
    const result = gauge(text);
    assert.equal(result.status, 'insufficient_length');
    assert.equal(result.wordCount, count);
    for (const key of blankMetrics) assert.equal(result[key], null, key);
  }
  assert.equal(gauge('word '.repeat(30)).status, 'ok');
});

test('the sandwich requires clean prompt input and a clean final, with a stable third pass', t => {
  const { path, put } = workspace(t);
  const quote = '> “The archive says 18–24.”\n';
  const protectedText = '\n`tag—value` https://example.test/a—b\n' + quote +
    '| Header | Cue |\n| --- | --- |\n| Original | “value”—here |\n';
  const heading = 'The “meter” records our pump’s output — about 18–24 liters.\n';
  const original = put('draft.md', heading.replace('records', 'rec\u200Bords') + protectedText);
  const prepared = path('prepared.md');
  const blockedPrompt = run(['audit', original, '--prompt']);
  assert.equal(blockedPrompt.status, 1);
  assert.match(blockedPrompt.stderr, /Run Layer A first/);
  assert.equal(blockedPrompt.stdout, '');
  assert.deepEqual(printed(run(['layer-a', original, prepared])), { changed: true, removedInvisibleCount: 1 });
  assert.equal(readFileSync(prepared, 'utf8'), 'The "meter" records our pump\'s output - about 18–24 liters.\n' + protectedText);

  const prompt = run(['audit', prepared, '--register', 'editorial', '--prompt']);
  assert.equal(prompt.status, 0, prompt.stderr);
  assert.match(prompt.stdout, /Anti-Fake-Voice Guard.*first-person anecdotes.*contrarianism.*perform candor.*artificial persona/s);
  assert.match(prompt.stdout, /deliberate rough edges.*domain terminology/s);
  assert.match(prompt.stdout, /After rewriting, run the local layer-a command again/);
  assert.match(prompt.stdout, /Verify|fidelity/);

  const edited = put('edited.md', 'The “meter” records 18–24 liters — the pump’s output.\u2060\n' + protectedText);
  const pending = printed(run(['--compare', original, edited]), 1);
  assert.equal(pending.layerA.status, 'needs_cleanup');
  const final = path('final.md');
  assert.deepEqual(printed(run(['layer-a', edited, final])), { changed: true, removedInvisibleCount: 1 });
  assert.equal(readFileSync(final, 'utf8'), 'The "meter" records 18–24 liters - the pump\'s output.\n' + protectedText);
  const verifier = path('again.md');
  assert.deepEqual(printed(run(['layer-a', final, verifier])), { changed: false, removedInvisibleCount: 0 });
  assert.deepEqual(readFileSync(verifier), readFileSync(final));
  const comparison = printed(run(['--compare', original, final, '--register', 'editorial']));
  assert.deepEqual(comparison.layerA, { beforeClean: false, afterClean: true, status: 'clean' });
  assert.equal(comparison.status, 'insufficient_length');
  assert.equal(comparison.delta, null);
  assert.equal(comparison.settings.register, 'editorial');
  assert.match(comparison.note, /verify facts, quotations, and voice/);
});

test('comparison returns signed deltas and retains both word counts', t => {
  const { put } = workspace(t);
  const before = put('before.txt', 'The pump will send the water to the tank. The pump will send the water to the field. The pump will send the water to the drain. The pump will send the water to the pool.');
  const after = put('after.txt', 'The pump sends water to the tank. The field gets water from the same pump. Water goes to the drain through the pump. The pump supplies water to the pool as well.');
  const result = printed(run(['--compare', before, after]));
  assert.equal(result.status, 'ok');
  assert.equal(result.delta.wordCount, result.after.wordCount - result.before.wordCount);
  assert.ok(result.delta.aiCadenceDensityPer100Words < 0);
  assert.ok(result.delta.compositeGauge > 0);
  assert.ok(result.delta.burstinessCv > 0);
});

test('comparison withholds deltas when the drafts use different segmentation languages', t => {
  const { put } = workspace(t);
  const before = put('before.txt', 'water '.repeat(30));
  const after = put('after.txt', '水 泵 和 閥 門 都 在 機 房。'.repeat(4));
  const comparison = printed(run(['--compare', before, after]));
  assert.equal(comparison.before.status, 'ok');
  assert.equal(comparison.after.status, 'ok');
  assert.equal(comparison.before.language, 'en');
  assert.equal(comparison.after.language, 'zh');
  assert.equal(comparison.status, 'different_languages');
  assert.equal(comparison.delta, null);
});

test('protects native typography, meaningful joins, and Markdown structure', t => {
  const { path, put } = workspace(t);
  const source = put('source.md', '中文“引号”与——是正常排版。\n\n— A line — with a pause.\n\nValue 5—9 and 👩‍💻.\u200B\n');
  const destination = path('clean.md');
  printed(run(['layer-a', source, destination]));
  assert.equal(readFileSync(destination, 'utf8'), '中文“引号”与——是正常排版。\n\n-- A line - with a pause.\n\nValue 5-9 and 👩‍💻.\n');
  const chinese = run(['audit', '-', '--prompt'], '中文原稿保留作者的语言习惯。');
  assert.equal(chinese.status, 0, chinese.stderr);
  assert.match(chinese.stdout, /不得编造第一人称轶事.*刻意唱反调.*表演坦率.*虚构人设/s);
  assert.match(chinese.stdout, /再次用本地 layer-a/);
});

test('normalizes English single-quote delimiters and preserves the quotation on later passes', t => {
  const { path, put } = workspace(t);
  const source = put('source.txt', 'Ada wrote ‘We don’t agree — yet.’\n');
  const first = path('clean.txt');
  const second = path('again.txt');
  assert.equal(printed(run(['layer-a', source, first])).changed, true);
  assert.equal(readFileSync(first, 'utf8'), "Ada wrote 'We don’t agree — yet.'\n");
  assert.equal(printed(run(['layer-a', first, second])).changed, false);
  assert.deepEqual(readFileSync(first), readFileSync(second));
});

test('Word cleanup preserves runs, reuses the same gate, and makes no edits on a stable derivative', t => {
  const { path, put } = workspace(t);
  const xml = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Me\u200B</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>ter’s — reading</w:t></w:r></w:p></w:body></w:document>';
  const source = put('source.docx', zipSync({ '[Content_Types].xml': strToU8('<Types/>'), 'word/document.xml': strToU8(xml) }));
  const clean = path('clean.docx');
  assert.equal(run(['audit', source, '--prompt']).status, 1);
  assert.equal(printed(run(['layer-a', source, clean])).changed, true);
  assert.equal(run(['audit', clean, '--prompt']).status, 0);
  const document = strFromU8(unzipSync(readFileSync(clean))['word/document.xml']);
  assert.match(document, /<w:t>Me<\/w:t>/);
  assert.match(document, /<w:rPr><w:b\/><\/w:rPr><w:t>ter's - reading<\/w:t>/);
  const again = path('again.docx');
  assert.equal(printed(run(['layer-a', clean, again])).changed, false);
  assert.deepEqual(readFileSync(again), readFileSync(clean));
});

test('the skill documents required cleanup around edits and limits the claims to editorial hygiene', () => {
  assert.match(skillDoc, /Layer A → Layer B → Layer A again/);
  assert.match(skillDoc, /for every editorial rewrite/);
  assert.match(skillDoc, /Anti-Fake-Voice Guard/);
  assert.match(skillDoc, /editorial and document hygiene/);
  assert.match(skillDoc, /cannot determine authorship/);
  assert.doesNotMatch(skillDoc, /(?:bypass|beat|evade) (?:GPTZero|Turnitin|AI detectors)|undetectable/iu);
});

test('audits and measures native language from the isolated CLI', () => {
  const japanese = printed(run(['audit', '-', '--lang', 'ja'], 'さらに、図書館は重要な役割を果たしています。窓口で予約できる仕組みだ。'));
  assert.equal(japanese.audit.language, 'ja');
  assert.ok(japanese.audit.matches.some(match => match.ruleId === 'native-ja-register'));
  assert.equal(japanese.cadence.unit, 'japanese-character');
  const chinese = printed(run(['--stylometry', '-', '--lang', 'auto'], '四月開始延長圖書館開放時間。'.repeat(6)));
  assert.equal(chinese.language, 'zh');
  assert.equal(chinese.nativeCadence.status, 'ok');
  assert.ok(chinese.nativeCadence.trigrams.repetitionRate > 0.9);
  assert.notEqual(run(['audit', '-', '--lang', 'it'], 'A draft.').status, 0);
});

test('clarifies an editing workflow without opening or uploading a source', () => {
  const defaults = printed(run(['--clarify']));
  assert.deepEqual(defaults.missing, ['contentType', 'language', 'intensity']);
  assert.equal(defaults.questions.length, 3);
  const plan = printed(run(['--clarify', '--content-type', 'wechat', '--lang', 'auto', '--intensity', 'deep']));
  assert.deepEqual(plan.route.arguments, { language: 'auto', register: 'social', mode: 'deep' });
  assert.equal(plan.route.tool, 'build_editorial_prompt');
});

test('keeps Chinese article framing and voice feedback in the packaged CLI', () => {
  const text = readFileSync(new URL('../../web/scripts/fixtures/zcode-zh.txt', import.meta.url), 'utf8').trim();
  const { audit } = printed(run(['audit', '-'], text));
  assert.equal(audit.rhythm.uniform, true);
  assert.ok(audit.voiceProof.nudge);
  for (const id of ['zh-manual-list', 'zh-couplet', 'zh-callback']) assert.ok(audit.matches.some(m => m.ruleId === id));
});
