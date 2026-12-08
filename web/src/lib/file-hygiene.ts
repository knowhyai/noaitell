import { zipSync } from 'fflate';
import { parse, type DefaultTreeAdapterTypes as Html } from 'parse5';
import { codePoint, meaningfulJoiner, microsoftMark } from '../engine/characters';
import { inspectImageMetadata, stripImageMetadata } from './image-metadata';
import { readOfficeZip } from './office-zip';
import { fileMime } from '../files';
import { inspectPdf } from './pdf-metadata';

export type FileFinding = { label: string; detail: string };
export type FileInspection = {
  text: string;
  findings: FileFinding[];
  warnings: string[];
  blocked?: boolean;
  clean: () => Uint8Array;
};

const encoder = new TextEncoder();
const officeProperties = /^docProps\/(core|app|custom)\.xml$/i;
const packages = {
  '.xlsx': { main: 'xl/workbook.xml', parts: /^xl\/(?:sharedStrings|worksheets\/sheet[^/]+)\.xml$/, ns: 'spreadsheetml' },
  '.pptx': { main: 'ppt/presentation.xml', parts: /^ppt\/(?:slides|notesSlides)\/(?:slide|notesSlide)[^/]+\.xml$/, ns: 'drawingml' },
} as const;
const rdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const xmp = 'adobe:ns:meta/';
const svg = 'http://www.w3.org/2000/svg';
const xmlSpace = 'http://www.w3.org/XML/1998/namespace';
function summarize(text: string) {
  const trimmed = text.trim();
  return trimmed.slice(0, 600) + (trimmed.length > 600 ? '…' : '');
}

function scrubInvisible(text: string, codes: Map<string, number>) {
  // Emoji ZWJ and script joiners remain where the existing engine recognizes meaningful shaping.
  return text.replace(new RegExp(`${microsoftMark}|[\u00AD\u034F\u061C\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u{E0000}-\u{E007F}]`, 'gu'), (char, offset: number) => {
    if ((char === '\u200c' || char === '\u200d') && meaningfulJoiner(text, offset)) return char;
    const label = [...char].map(codePoint).join(' ');
    codes.set(label, (codes.get(label) ?? 0) + 1);
    return '';
  });
}

function appendCodes(findings: FileFinding[], codes: Map<string, number>) {
  for (const [label, count] of codes) findings.push({ label, detail: `${count} invisible ${count === 1 ? 'match' : 'matches'}` });
}

function decoded(bytes: Uint8Array) {
  const le = bytes[0] === 0xff && bytes[1] === 0xfe || bytes[0] === 0x3c && bytes[1] === 0;
  const be = bytes[0] === 0xfe && bytes[1] === 0xff || bytes[0] === 0 && bytes[1] === 0x3c;
  return new TextDecoder(le ? 'utf-16le' : be ? 'utf-16be' : 'utf-8', { fatal: true }).decode(bytes);
}

function xmlDocument(bytes: Uint8Array) {
  const text = decoded(bytes);
  if (/<!DOCTYPE/i.test(text)) throw new Error('XML with an external or custom doctype is unsupported.');
  const document = new DOMParser().parseFromString(text, 'application/xml');
  if (document.getElementsByTagNameNS('*', 'parsererror').length) throw new Error('Invalid XML.');
  return document;
}
const serialize = (document: XMLDocument) => encoder.encode(new XMLSerializer().serializeToString(document));

export function inspectOfficeProperties(files: Record<string, Uint8Array>) {
  const findings: FileFinding[] = [];
  const paths = new Set(Object.keys(files).filter(name => officeProperties.test(name)));
  for (const name of paths) {
    const document = xmlDocument(files[name]);
    findings.push({ label: name, detail: summarize([...document.documentElement.children].map(element =>
      `${element.getAttribute('name') ?? element.localName}: ${element.textContent ?? ''}`).join('\n')) });
  }
  return { findings, strip(target: Record<string, Uint8Array>) {
    if (!paths.size) return;
    if (Object.keys(target).some(name => name.startsWith('_xmlsignatures/'))) throw new Error('Cleaning an Office package would invalidate its digital signature.');
    for (const name of paths) delete target[name];
    for (const [name, attr] of [['[Content_Types].xml', 'PartName'], ['_rels/.rels', 'Target']] as const) {
      if (!Object.hasOwn(target, name)) continue;
      const doc = xmlDocument(target[name]);
      let changed = false;
      for (const element of [...doc.documentElement.children]) {
        const part = element.getAttribute(attr)?.replace(/^\/?(?:\.\/)?/, '');
        if (!part || !paths.has(part)) continue;
        element.remove();
        changed = true;
      }
      if (changed) target[name] = serialize(doc);
    }
  } };
}

function inspectOffice(bytes: Uint8Array, extension: keyof typeof packages): FileInspection {
  const files = readOfficeZip(bytes);
  const { main, parts, ns } = packages[extension];
  if (!Object.hasOwn(files, main) || !Object.hasOwn(files, '[Content_Types].xml')) throw new Error('This is not a supported Office package.');
  const properties = inspectOfficeProperties(files);
  const codes = new Map<string, number>();
  const textRuns: string[] = [];
  const edits = new Map<string, Uint8Array>();
  const namespaces = [`http://schemas.openxmlformats.org/${ns}/2006/main`, `http://purl.oclc.org/ooxml/${ns}/main`];
  for (const [name, part] of Object.entries(files)) {
    if (!parts.test(name)) continue;
    const doc = xmlDocument(part);
    let changed = false;
    for (const namespace of namespaces) {
      for (const node of doc.getElementsByTagNameNS(namespace, 't')) {
        // Spreadsheet <t> can also appear inside extension metadata. Limit edits to cell strings.
        if (extension === '.xlsx' && !['si', 'is', 'r'].includes(node.parentElement?.localName ?? '')) continue;
        const before = node.textContent ?? '';
        const after = scrubInvisible(before, codes);
        textRuns.push(after);
        if (before === after) continue;
        node.textContent = after;
        if (/^\s|\s$/.test(after)) node.setAttributeNS(xmlSpace, 'xml:space', 'preserve');
        changed = true;
      }
    }
    if (changed) edits.set(name, serialize(doc));
  }
  const findings = properties.findings;
  appendCodes(findings, codes);
  const blocked = Object.keys(files).some(name => name.startsWith('_xmlsignatures/'));
  return { text: textRuns.join(' '), findings, blocked, warnings: blocked ? ['This Office package is digitally signed. Editing it would invalidate the signature.'] : [], clean() {
    if (blocked) throw new Error('Signed Office packages cannot be cleaned.');
    if (!edits.size && !properties.findings.length) return bytes;
    const output = { ...files, ...Object.fromEntries(edits) };
    properties.strip(output);
    return zipSync(output);
  } };
}

// Conditional comments and server-side includes can affect rendering and are kept.
const removableComment = (data: string) => !/^\s*(?:\[if\b|<!\[endif\b|#)/i.test(data);
function inspectSvg(bytes: Uint8Array, codes: Map<string, number>, findings: FileFinding[]) {
  const doc = xmlDocument(bytes);
  if (doc.documentElement.namespaceURI !== svg || doc.documentElement.localName !== 'svg') throw new Error('Invalid SVG root.');
  for (const element of [...doc.getElementsByTagName('*')]) {
    if (!element.parentNode || !doc.contains(element)) continue;
    if (element.namespaceURI !== rdf && element.namespaceURI !== xmp &&
      !(element.namespaceURI === svg && element.localName === 'metadata')) continue;
    findings.push({ label: element.tagName, detail: summarize(new XMLSerializer().serializeToString(element)) });
    element.remove();
  }
  // Walk detached XML only. The submitted markup is never inserted into the page.
  const nodes = doc.createTreeWalker(doc, 4 | 8 | 128);
  const comments: Node[] = [];
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    const value = node.nodeValue ?? '';
    if (node.nodeType === 8) {
      if (removableComment(value)) {
        findings.push({ label: 'XML comment', detail: summarize(value) });
        comments.push(node);
      }
    } else if (!node.parentElement?.closest('script, style')) {
      const after = scrubInvisible(value, codes);
      if (value !== after) node.nodeValue = after;
    }
  }
  for (const node of comments) node.parentNode?.removeChild(node);
  return () => findings.length ? serialize(doc) : bytes;
}

function inspectHtml(text: string, codes: Map<string, number>, findings: FileFinding[]) {
  const doc = parse(text, { sourceCodeLocationInfo: true, scriptingEnabled: true });
  const edits: { start: number; end: number; after: string }[] = [];
  const visible: string[] = [];
  function visit(node: Html.Node) {
    const loc = 'sourceCodeLocation' in node ? node.sourceCodeLocation : undefined;
    if ('tagName' in node) {
      const tag = node.tagName;
      if (['script', 'style', 'xmp', 'noscript'].includes(tag)) return;
      const generator = tag === 'meta' && node.attrs.some(attr => attr.name === 'name' && attr.value.trim().toLowerCase() === 'generator');
      const metadata = /^(?:metadata|rdf:rdf|[\w.-]+:xmpmeta)$/.test(tag);
      if (loc && (generator || metadata && 'endTag' in loc && loc.endTag)) {
        findings.push({ label: generator ? 'Generator meta tag' : tag, detail: summarize(text.slice(loc.startOffset, loc.endOffset)) });
        edits.push({ start: loc.startOffset, end: loc.endOffset, after: '' });
        return;
      }
      if (tag === 'template' && 'content' in node) visit((node as Html.Template).content);
    }
    if (loc && node.nodeName === '#comment' && removableComment((node as Html.CommentNode).data)) {
      findings.push({ label: 'HTML comment', detail: summarize((node as Html.CommentNode).data) });
      edits.push({ start: loc.startOffset, end: loc.endOffset, after: '' });
    }
    if (loc && node.nodeName === '#text') {
      visible.push((node as Html.TextNode).value);
      const raw = text.slice(loc.startOffset, loc.endOffset);
      const after = scrubInvisible(raw, codes).replace(/&#(x[\da-f]+|\d+);?/gi, (entity, number: string) => {
        const point = number.toLowerCase().startsWith('x') ? parseInt(number.slice(1), 16) : Number(number);
        if (point > 0x10ffff) return entity;
        const char = String.fromCodePoint(point);
        if (char === '\u200c' || char === '\u200d') return entity;
        return scrubInvisible(char, codes) ? entity : '';
      });
      if (raw !== after) edits.push({ start: loc.startOffset, end: loc.endOffset, after });
    }
    if ('childNodes' in node) for (const child of node.childNodes) visit(child);
  }
  visit(doc);
  edits.sort((left, right) => left.start - right.start);
  return { text: visible.join(' '), clean: () => {
    const output: string[] = [];
    let cursor = 0;
    for (const edit of edits) {
      if (edit.start < cursor) continue;
      output.push(text.slice(cursor, edit.start), edit.after);
      cursor = edit.end;
    }
    output.push(text.slice(cursor));
    return encoder.encode(output.join(''));
  } };
}

// Clean literal HTML metadata blocks in Markdown while preserving code examples.
function cleanMarkdownMetadata(text: string, findings: FileFinding[]) {
  let fence = '';
  let outside = '';
  const output: string[] = [];
  const flush = () => {
    // A standalone comment or metadata element is raw HTML in Markdown.
    const block = /^ {0,3}(<!--[\s\S]*?-->|<(?:metadata|rdf:rdf|[\w.-]+:xmpmeta)(?:\s[^>]*|)>[\s\S]*?<\/(?:metadata|rdf:rdf|[\w.-]+:xmpmeta)>|<meta\b(?:[^'"<>]|"[^"]*"|'[^']*')*>)[ \t]*(?=\r?$)/gim;
    output.push(outside.replace(block, (raw, markup: string) => {
      if (markup.startsWith('<!--') && !removableComment(markup.slice(4, -3))) return raw;
      if (/^<meta\b/i.test(markup) && !/\sname\s*=\s*(?:"generator"|'generator'|generator(?=[\s/>]))/i.test(markup)) return raw;
      findings.push({ label: 'Markdown HTML metadata', detail: summarize(markup) });
      return '';
    }));
    outside = '';
  };
  for (const line of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const delimiter = /^ {0,3}(`{3,}|~{3,})([^\r\n]*)/.exec(line);
    if (fence) {
      output.push(line);
      if (delimiter && delimiter[1][0] === fence[0] && delimiter[1].length >= fence.length && !delimiter[2].trim()) fence = '';
    } else if (delimiter) {
      flush();
      fence = delimiter[1];
      output.push(line);
    } else outside += line;
  }
  flush();
  return output.join('');
}

export function inspectLocalFile(bytes: Uint8Array, extension: string): FileInspection {
  if (extension === '.xlsx' || extension === '.pptx') return inspectOffice(bytes, extension);
  if (extension === '.pdf') return { text: '', ...inspectPdf(bytes) };
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(extension)) {
    const image = inspectImageMetadata(bytes);
    if (fileMime[extension] !== fileMime['.' + image.format.toLowerCase()]) throw new Error('The image contents do not match the file extension.');
    return { text: '', warnings: [], findings: image.entries.map(entry => ({ label: entry.name, detail: summarize(entry.text ?? entry.issue ?? entry.container) })),
      clean: () => stripImageMetadata(bytes, 'all').bytes };
  }
  const codes = new Map<string, number>();
  const findings: FileFinding[] = [];
  let text = '';
  let clean: () => Uint8Array;
  if (extension === '.svg') {
    clean = inspectSvg(bytes, codes, findings);
    text = [...xmlDocument(bytes).getElementsByTagNameNS(svg, 'text')].map(node => node.textContent ?? '').join(' ');
  } else if (extension === '.html') {
    ({ text, clean } = inspectHtml(decoded(bytes), codes, findings));
  } else if (extension === '.md' || extension === '.txt') {
    const original = decoded(bytes);
    if (original.includes('\u0000')) throw new Error('This does not look like a text file.');
    text = original;
    const cleaned = scrubInvisible(extension === '.md' ? cleanMarkdownMetadata(original, findings) : original, codes);
    clean = () => encoder.encode(cleaned);
  } else {
    throw new Error('Unsupported file type.');
  }
  appendCodes(findings, codes);
  return { text, findings, warnings: [], clean };
}
