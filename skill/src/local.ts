import { clarifyCleanupGoal, cleanupIntensities, contentTypes, type CleanupGoal, type ContentType, type CleanupIntensity } from '../../web/src/lib/cleanup-goal';
import { openSync, fstatSync, readFileSync, closeSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { cadenceFromRhythm } from '../../web/src/lib/cadence-analyzer';
import { clean, defaultOptions, detectLanguage, isLanguageOption, languageOptions, type LanguageOption } from '../../web/src/engine';
import { buildEditorialPrompt } from '../../web/src/lib/editorial-prompt';
import { editorialRegisters, isRegister } from '../../web/src/lib/editorial-rules';
import { auditWriting, rewriteAiTells } from '../../web/src/lib/rewrite-engine';
import { cleanDocx, readDocx } from '../../web/src/lib/docx-cleaner';
import { inspectImageMetadata, stripImageMetadata, type StripMode } from '../../web/src/lib/image-metadata';
import { editorialModes, protectedEditorialProse, zhVariants, type EditorialMode, type ZhVariant } from '../../web/src/lib/editorial-audit';
import type { Locale } from '../../web/src/lib/ai-tell-engine';
import { extractVoiceCard, MAX_SAMPLE_LENGTH, MAX_VOICE_SAMPLES } from '../../web/src/lib/voice-card';
import { antiFakeVoice, layerA } from './layer-a';
import { gaugeNote, measureStylometry, stylometryDelta } from './stylometry';
import { MAX_VOICE_SAMPLE_LENGTH } from '../../web/src/lib/voice-fingerprint';

const langUsage = `[--lang ${languageOptions.join('|')}]`;
const commands = [
  `--clarify [--content-type ${contentTypes.join('|')}] ${langUsage} [--intensity ${cleanupIntensities.join('|')}]`,
  `audit <draft.md|draft.txt|draft.docx|-> [--register <${editorialRegisters.join('|')}>] [--mode safe|deep] [--zh-variant auto|zh-Hans|zh-Hant] [--prompt] [--voice-sample <file>] ${langUsage}`,
  'voice-card <sample1.md> [sample2.md ...] [--locale auto|en|zh] [--ban <phrase> ...]',
  'layer-a <draft.md|draft.txt|draft.docx> <new-output>',
  `--stylometry <draft.md|draft.txt|draft.docx|-> [--register <register>] [--mode safe|deep] [--zh-variant auto|zh-Hans|zh-Hant] ${langUsage}`,
  `--compare <before> <after> [--register <register>] [--mode safe|deep] [--zh-variant auto|zh-Hans|zh-Hant] ${langUsage}`,
  `clean <draft.md|draft.txt|draft.docx> <new-output> ${langUsage}`,
  'image-inspect <image>',
  'image-strip <ai-c2pa|gps|all> <image> <new-output>',
];

function bytesView(buffer: Buffer): Uint8Array<ArrayBuffer> {
  if (buffer.buffer instanceof ArrayBuffer) return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  return Uint8Array.from(buffer);
}

async function readInput(path: string, limit: number) {
  if (path === '-') {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > limit) throw new Error('Input exceeds the local size limit.');
      chunks.push(bytesView(chunk));
    }
    return bytesView(Buffer.concat(chunks, size));
  }
  const fd = openSync(path, 'r');
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.size > limit) throw new Error('Expected a local file within the size limit.');
    const bytes = readFileSync(fd);
    if (bytes.length > limit) throw new Error('Input exceeds the local size limit.');
    return bytesView(bytes);
  } finally {
    closeSync(fd);
  }
}

function openDocx(bytes: Uint8Array) {
  const parser = new DOMParser({ onError() { throw new Error('Invalid Word XML.'); } });
  const adapter = {
    parseFromString: (xml: string) => parser.parseFromString(xml, 'application/xml') as unknown as XMLDocument,
  };
  return readDocx(bytes, adapter);
}

function printAudit(text: string, { register, prompt, mode, zhVariant, language }: ReturnType<typeof auditOptions>, voiceSample?: string) {
  const audit = auditWriting(text, 'auto', [], register, { mode, zhVariant, language: language ?? 'auto' });
  if (prompt) {
    const workflow = audit.language === 'zh'
      ? '对已通过第一遍本地 Layer A 清理的正文执行编辑。编辑完成后，须再次用本地 layer-a 命令处理改稿，并用 --compare 复核后再交付。仅用于编辑与格式卫生。'
      : 'Edit the source that has already passed local Layer A cleanup. After rewriting, run the local layer-a command again and verify the derivative with --compare before delivery. Use this workflow for editorial and formatting hygiene.';
    console.log([antiFakeVoice[audit.language === 'zh' ? 'zh' : 'en'], workflow, buildEditorialPrompt(text, audit, { voiceSample, mode })].join('\n\n'));
  }
  else {
    const cadence = audit.nativeCadence ? { ...audit.rhythm, ...audit.nativeCadence } : cadenceFromRhythm(text, audit.rhythm, audit.language, register, protectedEditorialProse(text).prose);
    console.log(JSON.stringify({ audit, cadence }));
  }
}

function auditOptions(args: string[]) {
  let register: typeof editorialRegisters[number] | undefined;
  let mode: EditorialMode | undefined;
  let zhVariant: ZhVariant | undefined;
  let prompt = false;
  let voiceFile: string | undefined;
  let language: LanguageOption | undefined;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--lang' && language === undefined) {
      const value = args[++index];
      if (!isLanguageOption(value)) throw new Error(`Expected ${langUsage}.`);
      language = value;
    } else if (args[index] === '--register' && register === undefined) {
      const value = args[++index];
      if (!isRegister(value)) throw new Error(`Expected --register <${editorialRegisters.join('|')}>.`);
      register = value;
    } else if (args[index] === '--mode' && mode === undefined) {
      const value = args[++index] as EditorialMode;
      if (!editorialModes.includes(value)) throw new Error('Expected --mode safe|deep.');
      mode = value;
    } else if (args[index] === '--zh-variant' && zhVariant === undefined) {
      const value = args[++index] as ZhVariant;
      if (!zhVariants.includes(value)) throw new Error('Expected --zh-variant auto|zh-Hans|zh-Hant.');
      zhVariant = value;
    } else if (args[index] === '--prompt' && !prompt) {
      prompt = true;
    } else if (args[index] === '--voice-sample' && voiceFile === undefined) {
      const value = args[++index];
      if (!value || value.startsWith('-')) throw new Error('Expected --voice-sample <local UTF-8 file>.');
      voiceFile = value;
    } else {
      throw new Error('Invalid audit option. Run with --help.');
    }
  }
  return { register: register ?? 'general', mode: mode ?? 'safe', zhVariant: zhVariant ?? 'auto', prompt: prompt || voiceFile !== undefined, voiceFile, language } as const;
}

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const wordSerializer = {
  serializeToString: (node: Node) => new XMLSerializer().serializeToString(node as unknown as import('@xmldom/xmldom').Node),
};
const wordTimestamp = new Date(2020, 0, 1);
const draftExtensions = ['.md', '.txt', '.docx'];
async function readDraft(file: string, allowStdin = false) {
  const extension = extname(file).toLowerCase();
  if (!draftExtensions.includes(extension) && !(allowStdin && file === '-')) {
    throw new Error('Expected Markdown, UTF-8 text, or a .docx file.');
  }
  const bytes = await readInput(file, 2_000_000);
  const word = extension === '.docx' ? openDocx(bytes) : null;
  return { extension, bytes, word, text: word ? word.text : decoder.decode(bytes) };
}

function cleanLayerA(draft: Awaited<ReturnType<typeof readDraft>>) {
  if (!draft.word) {
    const result = layerA(draft.text);
    return { output: result.cleanedText, changed: result.cleanedText !== draft.text, removedInvisibleCount: result.removedInvisibleCount };
  }
  const result = cleanDocx(draft.word, {}, wordSerializer, wordTimestamp, layerA);
  const changed = openDocx(result.bytes).text !== draft.text;
  return { output: changed ? result.bytes : draft.bytes, changed, removedInvisibleCount: result.removedInvisibleCount };
}

async function stylometryCommand(command: '--stylometry' | '--compare', args: string[]) {
  const [first, last] = args;
  const comparing = command === '--compare';
  if (!first || comparing && (!last || first === '-' || last === '-')) throw new Error('Expected draft input. Run with --help.');
  const { register, mode, zhVariant, prompt, language } = auditOptions(args.slice(comparing ? 2 : 1));
  if (prompt) throw new Error('Prompt and voice-sample options are only available with audit.');
  const before = await readDraft(first, !comparing);
  const settings = { register, mode, zhVariant, ...(language ? { language } : {}) };
  const measure = (draft: typeof before) => measureStylometry(draft.text, register, { mode, zhVariant, language });
  if (!comparing) {
    console.log(JSON.stringify({ ...measure(before), settings }));
    return;
  }
  const after = await readDraft(last);
  const beforeMetrics = measure(before), afterMetrics = measure(after);
  const beforeClean = !cleanLayerA(before).changed, afterClean = !cleanLayerA(after).changed;
  console.log(JSON.stringify({
    ...stylometryDelta(beforeMetrics, afterMetrics), settings, before: beforeMetrics, after: afterMetrics,
    layerA: { beforeClean, afterClean, status: afterClean ? 'clean' : 'needs_cleanup' },
    note: gaugeNote + ' Compare the final draft directly with the source to verify facts, quotations, and voice.',
  }));
  if (!afterClean) process.exitCode = 1;
}

function output(path: string, bytes: Uint8Array | string) {
  writeFileSync(path, bytes, { flag: 'wx' });
}

async function localVoiceCard(args: string[]) {
  const files: string[] = [], extraBans: string[] = [];
  let locale: Locale | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--locale' && locale === undefined) {
      const value = args[++i] as Locale;
      if (!['auto', 'en', 'zh'].includes(value)) throw new Error('Expected --locale auto|en|zh.');
      locale = value;
    } else if (arg === '--ban' && args[i + 1] && !args[i + 1].startsWith('--')) {
      extraBans.push(args[++i]);
    } else if (!arg.startsWith('-')) files.push(arg);
    else throw new Error('Invalid voice-card option. Run with --help.');
  }
  if (files.length < 1 || files.length > MAX_VOICE_SAMPLES) throw new Error('Expected 1–5 local writing files.');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const samples = await Promise.all(files.map(async file => decoder.decode(await readInput(file, 4 * MAX_SAMPLE_LENGTH))));
  console.log(JSON.stringify(extractVoiceCard(samples, locale, extraBans)));
}

function clarifyCommand(args: string[]) {
  const input: CleanupGoal = {};
  for (let i = 0; i < args.length; i += 2) {
    const [flag, value] = args.slice(i, i + 2);
    if (flag === '--content-type' && !input.contentType && contentTypes.includes(value as ContentType)) input.contentType = value as ContentType;
    else if (flag === '--lang' && !input.language && isLanguageOption(value)) input.language = value;
    else if (flag === '--intensity' && !input.intensity && cleanupIntensities.includes(value as CleanupIntensity)) input.intensity = value as CleanupIntensity;
    else throw new Error('Invalid clarification option. Run with --help.');
  }
  console.log(JSON.stringify(clarifyCleanupGoal(input)));
}

async function run([command, ...args]: string[]) {
  if (command === '--help' && args.length === 0) {
    console.log(commands.map(usage => 'node noaitell.mjs ' + usage).join('\n'));
    return;
  }
  if (command === '--clarify') return clarifyCommand(args);
  if (command === 'voice-card') return localVoiceCard(args);
  if (command === '--stylometry' || command === '--compare') return stylometryCommand(command, args);
  if (command === 'layer-a' && args.length === 2) {
    const [file, destination] = args;
    const draft = await readDraft(file);
    if (extname(destination).toLowerCase() !== draft.extension) throw new Error('Keep the original file extension.');
    const result = cleanLayerA(draft);
    if (result.changed && draft.word && Object.keys(draft.word.files).some(name => name.startsWith('_xmlsignatures/'))) {
      throw new Error('Layer A would invalidate the Word document signature.');
    }
    output(destination, result.output);
    console.log(JSON.stringify({ changed: result.changed, removedInvisibleCount: result.removedInvisibleCount }));
    return;
  }
  if (command === 'image-strip' && args.length === 3) {
    const [mode, file, destination] = args;
    if (!['ai-c2pa', 'gps', 'all'].includes(mode)) throw new Error('Unknown image strip mode.');
    const bytes = await readInput(file, 50_000_000);
    const result = stripImageMetadata(bytes, mode as StripMode);
    output(destination, result.bytes);
    console.log(JSON.stringify({ before: inspectImageMetadata(bytes), after: inspectImageMetadata(result.bytes) }));
    return;
  }
  if (command === 'image-inspect' && args.length === 1) {
    console.log(JSON.stringify(inspectImageMetadata(await readInput(args[0], 50_000_000))));
    return;
  }
  if ((command === 'audit' && args.length >= 1) || (command === 'clean' && (args.length === 2 || args.length === 4 && args[2] === '--lang' && isLanguageOption(args[3])))) {
    const [file] = args;
    const draft = await readDraft(file, command === 'audit');
    if (command === 'audit') {
      const flags = auditOptions(args.slice(1));
      if (flags.prompt && cleanLayerA(draft).changed) throw new Error('Run Layer A first. Use layer-a to prepare a local derivative for the editorial prompt.');
      const voiceSample = flags.voiceFile ? decoder.decode(await readInput(flags.voiceFile, 4 * MAX_VOICE_SAMPLE_LENGTH)) : undefined;
      if (voiceSample && voiceSample.length > MAX_VOICE_SAMPLE_LENGTH) throw new Error('Voice sample exceeds the local text limit.');
      printAudit(draft.text, flags, voiceSample);
      return;
    }
    const destination = args[1];
    if (extname(destination).toLowerCase() !== draft.extension) throw new Error('Keep the original file extension.');
    const language = args[3] as LanguageOption | undefined;
    const selected = language === 'auto' ? detectLanguage(protectedEditorialProse(draft.text).prose.map(part => part.text).join(' ')) : language;
    if (draft.word) {
      const options = { rewriteClichés: false, language: selected };
      const { bytes: cleaned, ...report } = cleanDocx(draft.word, options, wordSerializer, wordTimestamp);
      output(destination, cleaned);
      console.log(JSON.stringify(report));
    } else {
      if (selected && selected !== 'en') {
        const { cleanedText, ...report } = rewriteAiTells(draft.text, { language: selected, rewriteClichés: false });
        output(destination, cleanedText);
        console.log(JSON.stringify(report));
        return;
      }
      const { text, ...report } = clean(draft.text, {
        ...defaultOptions, plainText: false, markdown: false, whitespace: false, tracking: false, typography: true,
      });
      output(destination, text);
      console.log(JSON.stringify(report));
    }
    return;
  }
  throw new Error('Invalid arguments. Run with --help for local commands.');
}

run(process.argv.slice(2)).catch(error => {
  console.error(error instanceof Error ? error.message : 'Local processing failed.');
  process.exitCode = 1;
});
