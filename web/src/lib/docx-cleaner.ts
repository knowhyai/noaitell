import { unzipSync, zipSync } from 'fflate';
import { diffChars } from 'diff';
import { auditWriting, rewriteAiTells, type RewriteOptions } from './rewrite-engine';

const WORD_NAMESPACES = [
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
];
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const editablePart = /^word\/(?:document|header[^/]*|footer[^/]*)\.xml$/u;
const separators = new Set(['br', 'cr', 'tab', 'ptab', 'drawing', 'pict', 'object', 'fldChar', 'instrText',
  'del', 'moveFrom', 'sym', 'softHyphen', 'noBreakHyphen', 'footnoteReference', 'endnoteReference']);
const MAX_EXPANDED_BYTES = 24 * 1024 * 1024;
const encoder = new TextEncoder();

function* childElements(parent: Element): Iterable<Element> {
  for (let child = parent.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === 1) yield child as Element;
  }
}

function textGroups(doc: XMLDocument) {
  const namespace = doc.documentElement.namespaceURI;
  if (!namespace || !WORD_NAMESPACES.includes(namespace)) throw new Error('This is not a Word XML part.');
  const groups: Element[][] = [];
  for (const paragraph of doc.getElementsByTagNameNS(namespace, 'p')) {
    let group: Element[] = [];
    const flush = () => { if (group.length) groups.push(group); group = []; };
    const walk = (element: Element) => {
      if (element.namespaceURI === namespace) {
        if (element.localName === 'p' || separators.has(element.localName)) { flush(); return; }
        if (element.localName === 't') { group.push(element); return; }
      }
      for (const child of childElements(element)) walk(child);
    };
    for (const child of childElements(paragraph)) walk(child);
    flush();
  }
  return groups;
}

const groupText = (nodes: Element[]) => nodes.map(node => node.textContent ?? '').join('');

export function readDocx(bytes: Uint8Array, parser: Pick<DOMParser, 'parseFromString'> = new DOMParser()) {
  let expanded = 0;
  let entries = 0;
  const names = new Set<string>();
  const files = unzipSync(bytes, { filter: file => {
    if (!file.name || file.name === '__proto__' || file.name.startsWith('/') ||
      file.name.includes('\\') || file.name.split('/').includes('..') || names.has(file.name)) {
      throw new Error('The Word archive contains invalid part names.');
    }
    names.add(file.name);
    expanded += Math.max(file.originalSize, file.compression === 0 ? file.size : 0);
    if (++entries > 3000 || expanded > MAX_EXPANDED_BYTES) throw new Error('This Word archive exceeds the local expansion limit.');
    return true;
  } });
  if (!Object.hasOwn(files, 'word/document.xml') || !Object.hasOwn(files, '[Content_Types].xml')) {
    throw new Error('A Word document must contain word/document.xml and [Content_Types].xml.');
  }
  const parts = Object.entries(files).filter(([name]) => editablePart.test(name)).map(([name, data]) => {
    const littleEndian = data[0] === 0xff && data[1] === 0xfe || data[0] === 0x3c && data[1] === 0;
    const bigEndian = data[0] === 0xfe && data[1] === 0xff || data[0] === 0 && data[1] === 0x3c;
    const encoding = littleEndian ? 'utf-16le' : bigEndian ? 'utf-16be' : 'utf-8';
    const xml = new TextDecoder(encoding, { fatal: true }).decode(data);
    if (/<!DOCTYPE/i.test(xml)) throw new Error('Unsupported Word XML declaration.');
    const doc = parser.parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagNameNS('*', 'parsererror').length) throw new Error('Invalid Word XML.');
    return { name, doc };
  });
  const text = parts.flatMap(part => textGroups(part.doc).map(groupText)).join('\n');
  return { files, parts, text };
}

type TextEdit = { start: number; end: number; replacement: string };

// Distribute unchanged characters back to their original nodes, even when an edit spans differently formatted runs.
function editNodes(nodes: Element[], edits: TextEdit[]) {
  let offset = 0;
  let first = 0;
  for (const node of nodes) {
    const original = node.textContent ?? '';
    const stop = offset + original.length;
    let cursor = offset;
    let rewritten = '';
    while (first < edits.length && (edits[first].start < stop || (node === nodes.at(-1) && edits[first].start === stop))) {
      const edit = edits[first];
      if (edit.start >= offset) rewritten += original.slice(cursor - offset, edit.start - offset) + edit.replacement;
      cursor = Math.max(cursor, edit.end);
      if (edit.end > stop) break;
      first++;
    }
    rewritten += original.slice(Math.min(cursor, stop) - offset);
    if (original !== rewritten) {
      node.textContent = rewritten;
      if (/^\s|\s$/u.test(rewritten)) node.setAttributeNS(XML_NS, 'xml:space', 'preserve');
    }
    offset = stop;
  }
}

function cleanXmlText(value: string) {
  return value.replace(/[\r\n\t]/g, ' ').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu, '');
}

function artifactEdits(before: string, after: string) {
  const delta = diffChars(before, after);
  const edits: TextEdit[] = [];
  let offset = 0;
  let edit: TextEdit | undefined;
  for (const piece of delta) {
    if (!piece.added && !piece.removed) {
      edit = undefined;
      offset += piece.value.length;
      continue;
    }
    if (!edit) { edit = { start: offset, end: offset, replacement: '' }; edits.push(edit); }
    if (piece.added) edit.replacement += piece.value;
    else { offset += piece.value.length; edit.end = offset; }
  }
  return edits;
}

export function cleanDocx(input: ReturnType<typeof readDocx>, options: RewriteOptions = {},
  serializer: Pick<XMLSerializer, 'serializeToString'> = new XMLSerializer(), zipMtime?: Date) {
  let removedInvisibleCount = 0;
  let replacementCount = 0;
  const files = { ...input.files };
  const before = auditWriting(input.text, options.locale, options.customRules);
  const resultText: string[] = [];
  for (const part of input.parts) {
    let changed = false;
    const doc = part.doc.cloneNode(true) as XMLDocument;
    for (const group of textGroups(doc)) {
      const source = groupText(group);
      const result = rewriteAiTells(source, { ...options, stripMarkdown: false });
      // Word stores visible line breaks and tabs as separate elements.
      const cleaned = cleanXmlText(result.cleanedText);
      resultText.push(cleaned);
      removedInvisibleCount += result.removedInvisibleCount;
      replacementCount += result.replacements.length;
      if (cleaned === source) continue;
      changed = true;
      editNodes(group, result.replacements.map(edit => ({ ...edit, replacement: cleanXmlText(edit.replacement) })));
      editNodes(group, artifactEdits(groupText(group), cleaned));
    }
    if (changed) files[part.name] = encoder.encode(serializer.serializeToString(doc));
  }
  return { bytes: zipSync(files, zipMtime ? { mtime: zipMtime } : undefined), beforeScore: before.score,
    afterScore: auditWriting(resultText.join('\n'), options.locale, options.customRules).score, removedInvisibleCount, replacementCount };
}

export function zipCleanedFiles(entries: readonly { name: string; bytes: Uint8Array }[]) {
  const files: Record<string, Uint8Array> = Object.create(null);
  for (const { name, bytes } of entries) {
    let distinct = name;
    const ext = name.lastIndexOf('.');
    for (let i = 2; Object.hasOwn(files, distinct); i++) distinct = `${name.slice(0, ext)}-${i}${name.slice(ext)}`;
    files[distinct] = bytes;
  }
  return zipSync(files, { level: 0 });
}
