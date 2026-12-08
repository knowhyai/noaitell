// A Latin-1 byte view keeps string indexes aligned with PDF byte offsets.
const whitespace = '[\\x00\\t\\n\\f\\r ]';
const tokenPattern = /[\x00\t\n\f\r ]+|%[^\r\n]*|\(|<<|>>|<[^>]*>|\[|\]|\/[^\x00\t\n\f\r ()<>\[\]{}/%]+|[^\x00\t\n\f\r ()<>\[\]{}/%]+/y;
const fields = new Set(['Author', 'Creator', 'Producer', 'Title', 'Subject', 'Keywords', 'CreationDate', 'ModDate']);
type Token = { start: number; end: number; value: string; dictionary?: Map<string, Token> };
type Edit = { start: number; end: number; replacement?: string };
const reference = /^(\d+) (\d+) R$/;
const unsupported = 'This PDF uses an unsupported cross-reference layout. No cleaned copy was created.';

function reader(source: string, start: number) {
  const pattern = new RegExp(tokenPattern);
  let cursor = start;
  let count = 0;
  function next(): Token {
    while (++count < 100_000) {
      pattern.lastIndex = cursor;
      const match = pattern.exec(source);
      if (!match) break;
      const begin = cursor;
      cursor = pattern.lastIndex;
      const value = match[0];
      if (value.startsWith('%') || /^[\x00\t\n\f\r ]/.test(value)) continue;
      if (value.startsWith('(')) {
        let depth = 1;
        cursor = begin + 1;
        while (cursor < source.length && depth) {
          const char = source[cursor++];
          if (char === '\\') cursor++;
          if (char === '(') depth++;
          if (char === ')') depth--;
        }
        if (depth) break;
        return { start: begin, end: cursor, value: source.slice(begin, cursor) };
      }
      return { start: begin, end: cursor, value };
    }
    throw new Error('Invalid PDF object syntax.');
  }
  function value(token = next(), depth = 0): Token {
    if (depth > 40) throw new Error('The PDF object nesting exceeds the local limit.');
    if (token.value === '<<' || token.value === '[') {
      const dictionary = token.value === '<<' ? new Map<string, Token>() : undefined;
      for (let item = next(); item.value !== (dictionary ? '>>' : ']'); item = next()) {
        if (!dictionary) { value(item, depth + 1); continue; }
        if (!item.value.startsWith('/')) throw new Error('Invalid PDF dictionary key.');
        const key = pdfName(item.value);
        if (dictionary.has(key)) throw new Error('Ambiguous PDF dictionary.');
        dictionary.set(key, value(next(), depth + 1));
      }
      return { ...token, end: cursor, dictionary };
    }
    if (/^\d+$/.test(token.value)) {
      const suffix = /^\s+(\d+)\s+R(?=[\x00\s()<>{}\[\]/%]|$)/.exec(source.slice(cursor, cursor + 48));
      if (suffix) {
        cursor += suffix[0].length;
        return { ...token, end: cursor, value: `${token.value} ${suffix[1]} R` };
      }
    }
    return token;
  }
  return { next, value };
}

const pdfName = (name: string) => name.slice(1).replace(/#([\da-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
function stringValue(value: string): string {
  const bytes = value.startsWith('<')
    ? (value.slice(1, -1).replace(/\s/g, '').match(/.{1,2}/g) ?? []).map(hex => parseInt(hex.padEnd(2, '0'), 16))
    : [...value.slice(1, -1).replace(/\\(\r\n|[\r\n]|[0-7]{1,3}|.)/g, (_, escaped: string) =>
      /^[0-7]/.test(escaped) ? String.fromCharCode(parseInt(escaped, 8) & 255)
        : ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '\r': '', '\n': '', '\r\n': '' })[escaped] ?? escaped)].map(char => char.charCodeAt(0));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(Uint8Array.from(bytes));
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder().decode(Uint8Array.from(bytes));
  return String.fromCharCode(...bytes.slice(0, 1_000)) + (bytes.length > 1_000 ? '…' : '');
}

export function inspectPdf(bytes: Uint8Array) {
  // TextDecoder('latin1') maps bytes through Windows-1252. This view preserves all byte values.
  let source = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    source += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  if (!/^%PDF-\d\.\d/.test(source)) throw new Error('This file has no PDF header.');
  const findings: { label: string; detail: string }[] = [];
  const warnings = new Set<string>();
  const edits: Edit[] = [];
  const blocked = (note: string) => ({ findings, warnings: [...warnings, note], blocked: true, clean: () => { throw new Error(note); } });
  const footer = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(source);
  const offsets = new Map<number, string>();
  const sections: { table: Map<string, number>; info?: Token }[] = [];
  const visited = new Set<number>();
  let crossref = Number(footer?.[1]);
  if (!Number.isSafeInteger(crossref)) return blocked(unsupported);
  while (Number.isSafeInteger(crossref)) {
    if (visited.has(crossref) || visited.size >= 100) return blocked(unsupported);
    visited.add(crossref);
    if (!source.startsWith('xref', crossref)) {
      const note = /\/ObjStm\b/.test(source) ? 'This PDF uses compressed object streams (ObjStm). No cleaned copy was created.'
        : 'This PDF uses a cross-reference stream. No cleaned copy was created.';
      return blocked(note);
    }
    const scan = reader(source, crossref + 4);
    const table = new Map<string, number>();
    for (let token = scan.next(); token.value !== 'trailer'; token = scan.next()) {
      const first = Number(token.value);
      const length = Number(scan.next().value);
      if (!Number.isSafeInteger(first) || !Number.isSafeInteger(length) || length < 0 || length > 40_000) return blocked(unsupported);
      for (let index = 0; index < length; index++) {
        const offset = Number(scan.next().value);
        const generation = Number(scan.next().value);
        const state = scan.next().value;
        if (state === 'f') continue;
        if (state !== 'n' || !Number.isSafeInteger(offset) || offset < 0 || offset >= source.length || offsets.size > 40_000) return blocked(unsupported);
        const id = `${first + index} ${generation}`;
        offsets.set(offset, id);
        table.set(id, offset);
      }
    }
    const trailer = scan.value().dictionary;
    if (!trailer) return blocked(unsupported);
    if (trailer.has('Encrypt')) return blocked('This PDF is encrypted. No cleaned copy was created.');
    if (trailer.has('XRefStm')) return blocked('This PDF uses hybrid cross-reference streams and may contain compressed objects (ObjStm). No cleaned copy was created.');
    sections.push({ table, info: trailer.get('Info') });
    const previous = trailer.get('Prev');
    if (previous && !/^\d+$/.test(previous.value)) return blocked(unsupported);
    crossref = Number(previous?.value);
  }

  function objectAt(offset: number, id: string) {
    const scan = reader(source, offset);
    if (`${scan.next().value} ${scan.next().value}` !== id || scan.next().value !== 'obj') throw new Error('A PDF cross-reference does not point to its object.');
    return { scan, token: scan.value() };
  }
  const inspected = new Set<number>();
  for (const [index, section] of sections.entries()) {
    if (!section.info) continue;
    const ref = reference.exec(section.info.value);
    if (!ref) return blocked(unsupported);
    const id = `${ref[1]} ${ref[2]}`;
    const offset = sections.slice(index).map(part => part.table.get(id)).find(value => value !== undefined);
    if (offset === undefined) return blocked(unsupported);
    if (inspected.has(offset)) continue;
    inspected.add(offset);
    const info = objectAt(offset, id).token.dictionary;
    if (!info) return blocked(unsupported);
    for (const [label, token] of info) {
      if (!fields.has(label)) continue;
      if (!/^(?:\(|<(?!<))/.test(token.value)) {
        if (token.value !== 'null') warnings.add(`/${label} uses an unsupported PDF value and was left intact.`);
        continue;
      }
      const detail = stringValue(token.value);
      if (detail) {
        findings.push({ label: `/${label}`, detail });
        edits.push({ start: token.start, end: token.end, replacement: '()' });
      }
    }
  }

  const boundaries = [...new Set([...offsets.keys(), ...visited])].sort((a, b) => a - b);
  for (const [index, offset] of boundaries.entries()) {
    const id = offsets.get(offset);
    if (!id) continue;
    const { scan, token } = objectAt(offset, id);
    const dictionary = token.dictionary;
    if (!dictionary) continue;
    const type = pdfName(dictionary.get('Type')?.value ?? '');
    if (type === 'ObjStm') return blocked('This PDF uses compressed object streams (ObjStm). No cleaned copy was created.');
    if (dictionary.has('ByteRange') || type === 'Sig' || type === 'DocTimeStamp') return blocked('This PDF contains a digital signature. Editing its bytes would invalidate the signature.');
    if (type !== 'Metadata' && pdfName(dictionary.get('Subtype')?.value ?? '') !== 'XML') continue;
    if (dictionary.has('Filter')) {
      warnings.add('Compressed XMP was left intact.');
      continue;
    }
    const stream = scan.next();
    const lineBreak = /^(?:\r\n|\r|\n)/.exec(source.slice(stream.end, stream.end + 2));
    const lengthToken = dictionary.get('Length');
    const lengthRef = reference.exec(lengthToken?.value ?? '');
    const revision = sections.findIndex(section => section.table.get(id) === offset);
    const lengthId = lengthRef && `${lengthRef[1]} ${lengthRef[2]}`;
    const lengthOffset = lengthId ? sections.slice(revision).map(section => section.table.get(lengthId)).find(value => value !== undefined) : undefined;
    const length = Number(lengthOffset !== undefined && lengthId ? objectAt(lengthOffset, lengthId).token.value : lengthToken?.value);
    if (stream.value !== 'stream' || !lineBreak || !Number.isSafeInteger(length) || length < 0) {
      warnings.add('An XMP stream with an unsupported length was left intact.');
      continue;
    }
    const start = stream.end + lineBreak[0].length;
    const end = start + length;
    if (end > (boundaries[index + 1] ?? bytes.length)) return blocked(unsupported);
    if (!new RegExp(`^${whitespace}*endstream\\b`).test(source.slice(end, end + 256))) return blocked(unsupported);
    const xml = source.slice(start, end);
    if (!/<(?:[\w.-]+:)?(?:xmpmeta|RDF)(?=[\s>])/i.test(xml)) {
      if (xml.trim()) warnings.add('An unrecognized XML metadata stream was left intact.');
      continue;
    }
    findings.push({ label: 'XMP packet', detail: new TextDecoder().decode(bytes.subarray(start, Math.min(end, start + 600))).trim() + (length > 600 ? '…' : '') });
    edits.push({ start, end });
  }
  return { findings, warnings: [...warnings], blocked: false, clean: () => {
    const output = bytes.slice();
    for (const { start, end, replacement } of edits) {
      output.fill(0x20, start, end);
      if (replacement) output.set(new TextEncoder().encode(replacement), start);
    }
    return output;
  } };
}
