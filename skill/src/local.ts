import { openSync, fstatSync, readFileSync, closeSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { cadenceFromRhythm } from '../../web/src/lib/cadence-analyzer';
import { clean, defaultOptions } from '../../web/src/engine';
import { buildEditorialPrompt } from '../../web/src/lib/editorial-prompt';
import { editorialRegisters, isRegister } from '../../web/src/lib/editorial-rules';
import { auditWriting } from '../../web/src/lib/rewrite-engine';
import { cleanDocx, readDocx } from '../../web/src/lib/docx-cleaner';
import { inspectImageMetadata, stripImageMetadata, type StripMode } from '../../web/src/lib/image-metadata';
import { editorialModes, protectedEditorialProse, zhVariants, type EditorialMode, type ZhVariant } from '../../web/src/lib/editorial-audit';
import type { Locale } from '../../web/src/lib/ai-tell-engine';
import { extractVoiceCard, MAX_SAMPLE_LENGTH, MAX_VOICE_SAMPLES } from '../../web/src/lib/voice-card';
import { MAX_VOICE_SAMPLE_LENGTH } from '../../web/src/lib/voice-fingerprint';

const commands = [
  `audit <draft.md|draft.txt|draft.docx|-> [--register <${editorialRegisters.join('|')}>] [--mode safe|deep] [--zh-variant auto|zh-Hans|zh-Hant] [--prompt] [--voice-sample <file>]`,
  'voice-card <sample1.md> [sample2.md ...] [--locale auto|en|zh] [--ban <phrase> ...]',
  'clean <draft.md|draft.txt|draft.docx> <new-output>',
  'image-inspect <image>',
  'image-strip <ai-c2pa|gps|all> <image> <new-output>',
];

async function readInput(path: string, limit: number) {
  if (path === '-') {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > limit) throw new Error('Input exceeds the local size limit.');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  const fd = openSync(path, 'r');
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.size > limit) throw new Error('Expected a local file within the size limit.');
    const bytes = readFileSync(fd);
    if (bytes.length > limit) throw new Error('Input exceeds the local size limit.');
    return bytes;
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

function printAudit(text: string, { register, prompt, mode, zhVariant }: ReturnType<typeof auditOptions>, voiceSample?: string) {
  const audit = auditWriting(text, 'auto', [], register, { mode, zhVariant });
  if (prompt) console.log(buildEditorialPrompt(text, audit, { voiceSample, mode }));
  else {
    const cadence = cadenceFromRhythm(text, audit.rhythm, audit.language, register, protectedEditorialProse(text).prose);
    console.log(JSON.stringify({ audit, cadence }));
  }
}

function auditOptions(args: string[]) {
  let register: typeof editorialRegisters[number] | undefined;
  let mode: EditorialMode | undefined;
  let zhVariant: ZhVariant | undefined;
  let prompt = false;
  let voiceFile: string | undefined;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--register' && register === undefined) {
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
  return { register: register ?? 'general', mode: mode ?? 'safe', zhVariant: zhVariant ?? 'auto', prompt: prompt || voiceFile !== undefined, voiceFile } as const;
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

async function run([command, ...args]: string[]) {
  if (command === '--help' && args.length === 0) {
    console.log(commands.map(usage => 'node noaitell.mjs ' + usage).join('\n'));
    return;
  }
  if (command === 'voice-card') return localVoiceCard(args);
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
  if ((command === 'audit' && args.length >= 1) || (command === 'clean' && args.length === 2)) {
    const [file] = args;
    const destination = command === 'clean' ? args[1] : undefined;
    const flags = auditOptions(command === 'audit' ? args.slice(1) : []);
    const ext = extname(file).toLowerCase();
    if (!(command === 'audit' && file === '-') && !['.md', '.txt', '.docx'].includes(ext)) {
      throw new Error('Expected Markdown, UTF-8 text, or a .docx file.');
    }
    if (destination && extname(destination).toLowerCase() !== ext) throw new Error('Keep the original file extension.');
    const bytes = await readInput(file, 2_000_000);
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    const voiceSample = flags.voiceFile ? decoder.decode(await readInput(flags.voiceFile, 4 * MAX_VOICE_SAMPLE_LENGTH)) : undefined;
    if (voiceSample && voiceSample.length > MAX_VOICE_SAMPLE_LENGTH) throw new Error('Voice sample exceeds the local text limit.');
    const options = { rewriteClichés: false };
    if (ext === '.docx') {
      const document = openDocx(bytes);
      if (command === 'audit') {
        printAudit(document.text, flags, voiceSample);
      } else {
        const serializer = new XMLSerializer();
        const adapter = {
          serializeToString: (node: Node) => serializer.serializeToString(node as unknown as import('@xmldom/xmldom').Node),
        };
        const { bytes: cleaned, ...report } = cleanDocx(document, options, adapter, new Date(2020, 0, 1));
        output(destination, cleaned);
        console.log(JSON.stringify(report));
      }
      return;
    }
    const source = decoder.decode(bytes);
    if (command === 'audit') {
      printAudit(source, flags, voiceSample);
    } else {
      const { text, ...report } = clean(source, {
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
