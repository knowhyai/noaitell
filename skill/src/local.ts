import { openSync, fstatSync, readFileSync, closeSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { cadenceFromRhythm } from '../../web/src/lib/cadence-analyzer';
import { clean, defaultOptions } from '../../web/src/engine';
import { buildEditorialPrompt } from '../../web/src/lib/editorial-prompt';
import { isRegister, registers, type Register } from '../../web/src/lib/editorial-rules';
import { auditWriting } from '../../web/src/lib/rewrite-engine';
import { cleanDocx, readDocx } from '../../web/src/lib/docx-cleaner';
import { inspectImageMetadata, stripImageMetadata, type StripMode } from '../../web/src/lib/image-metadata';
import { MAX_VOICE_SAMPLE_LENGTH } from '../../web/src/lib/voice-fingerprint';

const commands = [
  `audit <draft.md|draft.txt|draft.docx|-> [--register <${registers.join('|')}>] [--prompt] [--voice-sample <file>]`,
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

function printAudit(text: string, register: Register, prompt: boolean, voiceSample?: string) {
  const audit = auditWriting(text, 'auto', [], register);
  console.log(prompt ? buildEditorialPrompt(text, audit, { voiceSample }) :
    JSON.stringify({ audit, cadence: cadenceFromRhythm(text, audit.rhythm, audit.language, register) }));
}

function auditOptions(args: string[]) {
  let register: Register | undefined;
  let prompt = false;
  let voiceFile: string | undefined;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--register' && register === undefined) {
      const value = args[++index];
      if (!isRegister(value)) throw new Error(`Expected --register <${registers.join('|')}>.`);
      register = value;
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
  return { register: register ?? 'general', prompt: prompt || voiceFile !== undefined, voiceFile } as const;
}

function output(path: string, bytes: Uint8Array | string) {
  writeFileSync(path, bytes, { flag: 'wx' });
}

async function run([command, ...args]: string[]) {
  if (command === '--help' && args.length === 0) {
    console.log(commands.map(usage => 'node noaitell.mjs ' + usage).join('\n'));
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
        printAudit(document.text, flags.register, flags.prompt, voiceSample);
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
      printAudit(source, flags.register, flags.prompt, voiceSample);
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
