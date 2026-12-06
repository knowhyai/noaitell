import { Unzlib } from 'fflate';
import { inspectExif } from './image-exif';

export type ImageFormat = 'PNG' | 'JPEG' | 'WebP';
export type StripMode = 'ai-c2pa' | 'gps' | 'all';
export type ImageSignal = 'C2PA Content Credentials' | 'AI Prompt Found' | 'EXIF GPS' | 'XMP DigitalSourceType' | 'AI Generator';
export type MetadataEntry = {
  container: string;
  name: string;
  text?: string;
  source?: string;
  issue?: string;
  signals: ImageSignal[];
};
type Part = { start: number; end: number; offset: number; data: Uint8Array; type: string };
type ParsedImage = {
  format: ImageFormat;
  width: number;
  height: number;
  parts: Part[];
};

const pngSignature = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
const utf8 = new TextDecoder();
const latin1 = new TextDecoder('iso-8859-1');
const limit = 2 * 1024 * 1024;
const textBudget = 4 * limit;
const pngTextTypes = new Set(['tEXt', 'zTXt', 'iTXt']);
const primaryXmp = 'http://ns.adobe.com/xap/1.0/\0';
const extendedXmp = 'http://ns.adobe.com/xmp/extension/\0';

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
const ascii = (bytes: Uint8Array, offset: number, length: number) => latin1.decode(bytes.subarray(offset, offset + length));
const starts = (bytes: Uint8Array, value: string) => ascii(bytes, 0, value.length) === value;
const requireImage = (valid: unknown, message: string) => { if (!valid) throw new Error(message); };
const part = (bytes: Uint8Array, type: string, start: number, end: number, offset: number, length: number): Part =>
  ({ type, start, end, offset, data: bytes.subarray(offset, offset + length) });

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let crc = index;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  return crc;
});
export function pngCrc(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

function parsePng(bytes: Uint8Array): ParsedImage {
  const data = view(bytes), parts: Part[] = [];
  let width = 0, height = 0, pixels = false;
  for (let pos = 8; pos + 12 <= bytes.length;) {
    const size = data.getUint32(pos), type = ascii(bytes, pos + 4, 4), end = pos + 12 + size;
    requireImage(size <= 0x7fffffff && end <= bytes.length && /^[A-Za-z]{4}$/.test(type), 'Invalid PNG chunk');
    requireImage(pngCrc(bytes.subarray(pos + 4, end - 4)) === data.getUint32(end - 4), `Invalid PNG ${type} checksum`);
    if (pos === 8) {
      requireImage(type === 'IHDR' && size === 13, 'Missing PNG image header');
      width = data.getUint32(pos + 8);
      height = data.getUint32(pos + 12);
    } else requireImage(type !== 'IHDR', 'Duplicate PNG image header');
    parts.push(part(bytes, type, pos, end, pos + 8, size));
    if (type === 'IDAT') pixels = true;
    if (type === 'IEND') {
      requireImage(!size && end === bytes.length && width && height && pixels, 'Invalid PNG image end');
      return { format: 'PNG', width, height, parts };
    }
    pos = end;
  }
  throw new Error('PNG is missing IEND');
}

function parseJpeg(bytes: Uint8Array): ParsedImage {
  const data = view(bytes), parts: Part[] = [];
  let width = 0, height = 0, scanning = false, hasScan = false;
  for (let pos = 2; pos < bytes.length;) {
    const start = pos;
    if (scanning && bytes[pos] !== 0xff) { pos++; continue; }
    requireImage(bytes[pos++] === 0xff, 'Invalid JPEG marker');
    while (bytes[pos] === 0xff) pos++;
    requireImage(pos < bytes.length, 'Truncated JPEG marker');
    const marker = bytes[pos++];
    if (scanning && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) continue;
    scanning = false;
    if (marker === 0xd9) {
      requireImage(width && height && hasScan, 'JPEG is missing image data');
      return { format: 'JPEG', width, height, parts };
    }
    if (marker === 1) continue;
    requireImage(marker >= 0xc0 && marker !== 0xd8 && pos + 2 <= bytes.length, 'Invalid JPEG segment');
    const size = data.getUint16(pos), end = pos + size;
    requireImage(size >= 2 && end <= bytes.length, 'Truncated JPEG segment');
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      requireImage(size >= 8, 'Invalid JPEG frame');
      height = data.getUint16(pos + 3);
      width = data.getUint16(pos + 5);
    }
    if (marker === 0xda) { scanning = true; hasScan = true; }
    if (marker === 0xdc && hasScan) {
      requireImage(size === 4, 'Invalid JPEG line count');
      if (!height) height = data.getUint16(pos + 2);
      scanning = true;
    }
    if (marker >= 0xe0 && marker <= 0xef || marker === 0xfe) {
      parts.push(part(bytes, marker === 0xfe ? 'COM' : `APP${marker - 0xe0}`, start, end, pos + 2, size - 2));
    }
    pos = end;
  }
  throw new Error('JPEG is missing EOI');
}

function parseWebp(bytes: Uint8Array): ParsedImage {
  const data = view(bytes), parts: Part[] = [];
  requireImage(bytes.length >= 12 && data.getUint32(4, true) + 8 === bytes.length && !(bytes.length % 2), 'Invalid WebP RIFF size');
  let width = 0, height = 0, pixels = false;
  const u24 = (pos: number) => bytes[pos] + bytes[pos + 1] * 256 + bytes[pos + 2] * 65536;
  for (let pos = 12; pos < bytes.length;) {
    requireImage(pos + 8 <= bytes.length, 'Truncated WebP chunk');
    const type = ascii(bytes, pos, 4), size = data.getUint32(pos + 4, true), offset = pos + 8;
    const end = offset + size + (size % 2);
    requireImage(end <= bytes.length, 'Truncated WebP chunk');
    parts.push(part(bytes, type, pos, end, offset, size));
    if (type === 'VP8X') {
      requireImage(pos === 12 && size === 10, 'Invalid WebP extended header');
      width = 1 + u24(offset + 4);
      height = 1 + u24(offset + 7);
    } else if (type === 'VP8 ' || type === 'VP8L' || type === 'ANMF') {
      pixels = true;
      if (!width && type === 'VP8L') {
        requireImage(size >= 5 && bytes[offset] === 0x2f, 'Invalid lossless WebP frame');
        const packed = data.getUint32(offset + 1, true);
        width = 1 + (packed & 0x3fff);
        height = 1 + ((packed >>> 14) & 0x3fff);
      } else if (!width && type === 'VP8 ') {
        requireImage(size >= 10 && u24(offset + 3) === 0x2a019d, 'Invalid WebP frame');
        width = data.getUint16(offset + 6, true) & 0x3fff;
        height = data.getUint16(offset + 8, true) & 0x3fff;
      }
    }
    pos = end;
  }
  requireImage(width && height && pixels, 'WebP is missing image data');
  return { format: 'WebP', width, height, parts };
}

function parse(bytes: Uint8Array) {
  if (pngSignature.every((byte, index) => bytes[index] === byte)) return parsePng(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return parseJpeg(bytes);
  if (starts(bytes, 'RIFF') && ascii(bytes, 8, 4) === 'WEBP') return parseWebp(bytes);
  throw new Error('Choose a PNG, JPEG or WebP image.');
}

function spendTextBudget(length: number, budget: { remaining: number }, max: number) {
  budget.remaining = Math.max(0, budget.remaining - length);
  if (length > max) throw new Error('Metadata text exceeds the inspection limit');
}

function inflateText(bytes: Uint8Array, decoder: TextDecoder, budget: { remaining: number }) {
  let text = '', remaining = limit;
  const stream = new Unzlib((chunk, final) => {
    spendTextBudget(chunk.length, budget, Math.min(remaining, budget.remaining));
    remaining -= chunk.length;
    text += decoder.decode(chunk, { stream: !final });
  });
  // Small pushes keep expansion bounded before the callback enforces the output limit.
  const end = Math.max(0, bytes.length - 4);
  for (let pos = 0; pos < end; pos += 1024) stream.push(bytes.subarray(pos, Math.min(pos + 1024, end)));
  stream.push(bytes.subarray(end), true);
  return text;
}

function pngText(type: string, bytes: Uint8Array, budget: { remaining: number }) {
  const keyEnd = bytes.indexOf(0);
  const key = keyEnd > 0 && keyEnd <= 79 ? ascii(bytes, 0, keyEnd) : '';
  const decode = (textBytes: Uint8Array, decoder: TextDecoder, compressed = false) => {
    if (compressed) return inflateText(textBytes, decoder, budget);
    spendTextBudget(textBytes.length, budget, Math.min(limit, budget.remaining));
    return decoder.decode(textBytes);
  };
  try {
    if (!key) throw new Error('Invalid PNG text keyword');
    if (!budget.remaining) throw new Error('PNG text budget exhausted');
    if (type === 'tEXt') return { key, text: decode(bytes.subarray(keyEnd + 1), latin1) };
    if (type === 'zTXt' && bytes[keyEnd + 1] === 0) return { key, text: decode(bytes.subarray(keyEnd + 2), latin1, true) };
    if (type === 'iTXt') {
      const langEnd = bytes.indexOf(0, keyEnd + 3);
      const translatedEnd = langEnd < 0 ? -1 : bytes.indexOf(0, langEnd + 1);
      const flag = bytes[keyEnd + 1];
      if (translatedEnd < 0 || flag > 1 || bytes[keyEnd + 2] !== 0) throw new Error('Invalid international PNG text');
      return { key, text: decode(bytes.subarray(translatedEnd + 1), utf8, flag === 1) };
    }
    throw new Error('Unsupported PNG text encoding');
  } catch {
    return { key, text: '', issue: 'This PNG text could not be read. It is invalid or exceeds the inspection limit.' };
  }
}

const generatorPattern = /\b(?:stable diffusion|automatic1111|comfyui|midjourney|novelai|chatgpt|dall[.· -]?e|adobe firefly|generative ai)\b/i;
const aiSourcePattern = /trainedAlgorithmicMedia|syntheticMedia|compositeSynthetic/i;
const credentialPattern = /\bc2pa\b|dcterms:provenance|jumbf=/i;
const promptKeys = /^(parameters|prompt|workflow|negative prompt|invokeai_metadata|dream)$/i;
const xmpXml = (text: string) => /<(?:\?xpacket\b|(?:\w+:)?(?:xmpmeta|RDF)\b)/i.test(text);
const aiSignals = (entry: MetadataEntry) =>
  entry.signals.some(signal => signal === 'AI Generator' || signal === 'AI Prompt Found' || signal === 'C2PA Content Credentials');
function textEntry(container: string, name: string, text: string, xmp = false): MetadataEntry {
  const signals: ImageSignal[] = [];
  const source = text.match(generatorPattern)?.[0];
  if (promptKeys.test(name) || /(?:^|\n)(?:negative prompt|prompt):|\bSteps:\s*\d+.*\bSampler:|"prompt"\s*:\s*"/i.test(text)) {
    signals.push('AI Prompt Found');
  }
  if (source || (xmp && aiSourcePattern.test(text))) signals.push('AI Generator');
  if (xmp && /DigitalSourceType/i.test(text)) signals.push('XMP DigitalSourceType');
  if (xmp && credentialPattern.test(text)) signals.push('C2PA Content Credentials');
  return { container, name: xmp ? 'XMP' : name, text, source, signals };
}

function isJumbf(bytes: Uint8Array, offset: number) {
  return ascii(bytes, offset + 4, 4) === 'jumb';
}
function isC2paBox(bytes: Uint8Array, offset: number) {
  const header = view(bytes).getUint32(offset) === 1 ? 16 : 8;
  return ascii(bytes, offset + header + 4, 8) === 'jumdc2pa';
}
function jumbfGroup(item: Part) {
  if (item.type !== 'APP11' && item.type !== 'APP2') return undefined;
  return starts(item.data, 'JP') && item.data.length >= 8
    ? `${item.type}:${view(item.data).getUint16(2)}` : undefined;
}
function exifPart(item: Part) {
  return item.type === 'eXIf' || item.type === 'EXIF' || item.type === 'APP1' && starts(item.data, 'Exif\0\0');
}
function iccPart(item: Part) {
  return item.type === 'iCCP' || item.type === 'ICCP' || item.type === 'APP2' && starts(item.data, 'ICC_PROFILE\0');
}

const iptcFields = new Map([[5, 'Title'], [25, 'Keyword'], [55, 'Date'], [80, 'Byline'],
  [90, 'City'], [95, 'Province'], [101, 'Country'], [105, 'Headline'], [116, 'Copyright'], [120, 'Caption']]);

function readIptc(payload: Uint8Array) {
  const labels: string[] = [];
  function datasets(bytes: Uint8Array) {
    const data = view(bytes);
    for (let pos = 0; pos + 5 <= bytes.length && bytes[pos] === 0x1c;) {
      const record = bytes[pos + 1], field = bytes[pos + 2];
      let size = data.getUint16(pos + 3);
      pos += 5;
      if (size & 0x8000) {
        const lengthBytes = size & 0x7fff;
        if (!lengthBytes || lengthBytes > 4 || pos + lengthBytes > bytes.length) break;
        size = 0;
        for (let i = 0; i < lengthBytes; i++) size = size * 256 + bytes[pos++];
      }
      if (pos + size > bytes.length) break;
      if (record === 2 && iptcFields.has(field)) {
        labels.push(`${iptcFields.get(field)}: ${utf8.decode(bytes.subarray(pos, pos + size))}`);
      }
      pos += size;
    }
  }
  const header = 'Photoshop 3.0\0';
  if (starts(payload, header)) {
    const data = view(payload);
    for (let pos = header.length; pos + 12 <= payload.length && ascii(payload, pos, 4) === '8BIM';) {
      const id = data.getUint16(pos + 4);
      const nameLength = 1 + payload[pos + 6];
      const lengthOffset = pos + 6 + nameLength + (nameLength % 2);
      if (lengthOffset + 4 > payload.length) break;
      const size = data.getUint32(lengthOffset), offset = lengthOffset + 4;
      if (offset + size > payload.length) break;
      if (id === 0x0404) datasets(payload.subarray(offset, offset + size));
      pos = offset + size + (size % 2);
    }
  } else datasets(payload);
  return labels.join('\n');
}

function collectMetadata(parts: Part[]) {
  const credentials = new Set<string>();
  const groups = new Set<string>();
  const aiExtended = new Set<string>();
  for (const item of parts) {
    const group = jumbfGroup(item);
    if (group && isJumbf(item.data, 8)) {
      groups.add(group);
      if (isC2paBox(item.data, 8)) credentials.add(group);
    }
    if (item.type === 'APP1' && starts(item.data, primaryXmp)) {
      const text = utf8.decode(item.data.subarray(primaryXmp.length));
      const guid = text.match(/HasExtendedXMP[^A-Fa-f0-9]*([a-f0-9]{32})\b/i)?.[1]?.toUpperCase();
      if (guid && aiSignals(textEntry(item.type, 'XMP', text, true))) aiExtended.add(guid);
    }
    if (item.type === 'APP1' && starts(item.data, extendedXmp)) {
      const text = utf8.decode(item.data.subarray(extendedXmp.length + 40));
      if (aiSignals(textEntry(item.type, 'XMP', text, true))) {
        aiExtended.add(ascii(item.data, extendedXmp.length, 32).toUpperCase());
      }
    }
  }
  const metadata = new Map<Part, MetadataEntry>();
  const budget = { remaining: textBudget };
  for (const item of parts) {
    const { data, type } = item;
    let entry: MetadataEntry | undefined;
    const group = jumbfGroup(item);
    if (exifPart(item)) {
      const exif = inspectExif(data);
      const text = Object.entries(exif.camera).map(([key, value]) => `${key}: ${value}`).join('\n');
      entry = { container: type, name: 'EXIF', text: text || (exif.malformed ? 'Unreadable EXIF' : undefined), signals: exif.hasGps ? ['EXIF GPS'] : [] };
    } else if (iccPart(item)) {
      entry = { container: type, name: 'ICC color profile', signals: [] };
    } else if (type === 'caBX' || type === 'C2PA' || (group && credentials.has(group))
      || ((type === 'APP2' || type === 'APP11') && isJumbf(data, 0) && isC2paBox(data, 0))) {
      entry = { container: type, name: 'C2PA', signals: ['C2PA Content Credentials'] };
    } else if ((group && groups.has(group)) || ((type === 'APP2' || type === 'APP11') && isJumbf(data, 0))) {
      entry = { container: type, name: 'JUMBF', signals: [] };
    } else if (pngTextTypes.has(type)) {
      const { key, text, issue } = pngText(type, data, budget);
      entry = textEntry(type, key || 'PNG text', text, /^XML:com\.adobe\.xmp$/i.test(key) || xmpXml(text));
      if (issue) entry.issue = issue;
    } else if (type === 'APP1' && (starts(data, primaryXmp) || starts(data, extendedXmp)) || type === 'XMP ') {
      const extension = type === 'APP1' && starts(data, extendedXmp);
      const offset = type === 'XMP ' ? 0 : extension ? extendedXmp.length + 40 : primaryXmp.length;
      const text = utf8.decode(data.subarray(offset, offset + limit));
      entry = textEntry(type, 'XMP', text, true);
      const guid = extension ? ascii(data, extendedXmp.length, 32)
        : text.match(/HasExtendedXMP[^A-Fa-f0-9]*([a-f0-9]{32})\b/i)?.[1];
      if (guid && aiExtended.has(guid.toUpperCase()) && !aiSignals(entry)) entry.signals.push('AI Generator');
    } else if (type === 'APP13' || type === 'COM' || type === 'tIME') {
      const text = type === 'APP13' ? readIptc(data)
        : type === 'COM' ? utf8.decode(data).replace(/[\x00-\x08\x0b-\x1f\x7f]+/g, ' ').trim() : undefined;
      entry = textEntry(type, type === 'APP13' ? 'IPTC' : type === 'COM' ? 'Comment' : 'Modification time', text ?? '');
    }
    if (entry) metadata.set(item, entry);
  }
  // NovelAI and other exporters can split a generation tag and its plain-text
  // prompt across different PNG chunks. Ordinary author/copyright text stays.
  const pngGenerator = [...metadata.values()].some(entry => pngTextTypes.has(entry.container)
    && /^(software|generator|creator tool)$/i.test(entry.name) && entry.source);
  if (pngGenerator) {
    for (const entry of metadata.values()) {
      if (pngTextTypes.has(entry.container) && /^(description|comment|generation data)$/i.test(entry.name)
        && !entry.signals.includes('AI Prompt Found')) entry.signals.push('AI Prompt Found');
    }
  }
  return metadata;
}

export function inspectImageMetadata(bytes: Uint8Array) {
  const { format, width, height, parts } = parse(bytes);
  const entries = [...collectMetadata(parts).values()];
  return { format, width, height, entries, signals: [...new Set(entries.flatMap(entry => entry.signals))] };
}

export function parseGenerationParameters(text: string) {
  const settingsStart = text.search(/(?:^|\n)Steps:\s*\d/i);
  const prompts = settingsStart < 0 ? text : text.slice(0, settingsStart);
  const negativeStart = prompts.search(/(?:^|\n)Negative prompt:\s*/i);
  const positive = (negativeStart < 0 ? prompts : prompts.slice(0, negativeStart)).replace(/^Prompt:\s*/i, '').trim();
  const negative = negativeStart < 0 ? '' : prompts.slice(negativeStart).trimStart().replace(/^Negative prompt:\s*/i, '').trim();
  const settings = settingsStart < 0 ? '' : text.slice(settingsStart).trim();
  const fields = Object.fromEntries([...settings.matchAll(/(?:^|,\s*)(Steps|Sampler|CFG scale|CFG|Seed|Model)(?::\s*)([^,\r\n]+)/gi)]
    .map(([, key, value]) => [key.toLowerCase(), value.trim()]));
  return { positive, negative, settings: fields };
}

export function stripImageMetadata(bytes: Uint8Array, mode: StripMode, { keepIcc = true } = {}) {
  if (mode !== 'ai-c2pa' && mode !== 'gps' && mode !== 'all') throw new Error('Unknown metadata scrub mode.');
  const { format, parts } = parse(bytes);
  const metadata = mode === 'ai-c2pa' ? collectMetadata(parts) : new Map<Part, MetadataEntry>();
  const edits = new Map<Part, { data: Uint8Array | null; tag: string }>();
  for (const item of parts) {
    const { type } = item;
    if (mode === 'gps') {
      if (!exifPart(item)) continue;
      const { cleaned } = inspectExif(item.data, true);
      if (cleaned !== item.data) edits.set(item, { data: cleaned, tag: cleaned ? 'EXIF GPS' : 'Unreadable EXIF' });
    } else if (mode === 'all') {
      const remove = pngTextTypes.has(type) || exifPart(item)
        || ['caBX', 'C2PA', 'XMP ', 'APP1', 'APP11', 'APP13', 'COM', 'tIME'].includes(type)
        || type === 'APP2' && (jumbfGroup(item) || isJumbf(item.data, 0))
        || !keepIcc && iccPart(item);
      if (remove) edits.set(item, { data: null, tag: iccPart(item) ? 'ICC color profile' : type });
    } else {
      const entry = metadata.get(item);
      if (entry && (aiSignals(entry) || type === 'COM')) {
        edits.set(item, { data: null, tag: entry.name });
      }
    }
  }

  // MPF contains file-relative offsets to additional JPEG images.
  if (edits.size && parts.some(item => item.type === 'APP2' && starts(item.data, 'MPF\0'))) {
    throw new Error('Multi-picture JPEG cannot be scrubbed safely.');
  }
  const removed = [...edits].filter(([, edit]) => !edit.data);
  const bytesRemoved = removed.reduce((total, [item]) => total + item.end - item.start, 0);
  const output = new Uint8Array(bytes.length - bytesRemoved);
  let read = 0, write = 0;
  for (const [item, edit] of edits) {
    output.set(bytes.subarray(read, item.start), write);
    write += item.start - read;
    if (edit.data) {
      const length = item.end - item.start;
      output.set(bytes.subarray(item.start, item.end), write);
      output.set(edit.data, write + item.offset - item.start);
      if (format === 'PNG') view(output).setUint32(write + length - 4, pngCrc(output.subarray(write + 4, write + length - 4)));
      write += length;
    }
    read = item.end;
  }
  output.set(bytes.subarray(read), write);
  if (format === 'WebP') {
    view(output).setUint32(4, output.length - 8, true);
    const extended = parts.find(item => item.type === 'VP8X');
    if (extended) {
      for (const [type, flag] of [['EXIF', 0x08], ['XMP ', 0x04], ['ICCP', 0x20]] as const) {
        if (!parts.some(item => item.type === type && edits.get(item)?.data !== null)) output[extended.offset] &= ~flag;
      }
    }
  }
  parse(output);
  return {
    bytes: output, format, bytesRemoved, chunksStripped: removed.length, chunksEdited: edits.size - removed.length,
    removedTags: [...new Set([...edits.values()].map(edit => edit.tag))], pixelRecompression: 0 as const,
  };
}
