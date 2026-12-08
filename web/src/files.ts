// Local .txt/.md files. Validation, naming and export formats are pure; only `readFileText` and
// `downloadText` touch the browser, and neither ever opens a network connection.
import { WORD_LIMIT, countWords } from './quota';
import type { XRayCounts } from './xray';
const officeMime = 'application/vnd.openxmlformats-officedocument.';
export const fileMime: Record<string, string> = {
  '.docx': officeMime + 'wordprocessingml.document',
  '.xlsx': officeMime + 'spreadsheetml.sheet',
  '.pptx': officeMime + 'presentationml.presentation',
  '.pdf': 'application/pdf',
  '.svg': 'image/svg+xml',
  '.html': 'text/html',
  '.md': 'text/markdown',
  '.txt': 'text/plain',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

export const FILE_LIMITS = { maxBytes: 2 * 1024 * 1024, maxFiles: 20 } as const;
export const ACCEPTED_EXTENSIONS = ['.txt', '.md'];
export const ACCEPT_ATTRIBUTE = '.txt,.md,text/plain,text/markdown';

export interface FileLike { name: string; size: number; }
export type RejectionReason = 'unsupported' | 'too-large' | 'empty' | 'too-many' | 'not-text';
export interface Rejection { file: FileLike; reason: RejectionReason; }

export const extension = (name: string): string => { const dot = name.lastIndexOf('.'); return dot > 0 ? name.slice(dot).toLowerCase() : ''; };

export function validateFiles(files: readonly FileLike[], limits = FILE_LIMITS, allFormats = false): { accepted: FileLike[]; rejected: Rejection[] } {
  const accepted: FileLike[] = [], rejected: Rejection[] = [];
  for (const file of files) {
    const reason: RejectionReason | null =
      !(ACCEPTED_EXTENSIONS.includes(extension(file.name)) || (allFormats && Object.hasOwn(fileMime, extension(file.name)))) ? 'unsupported'
      : file.size > limits.maxBytes ? 'too-large'
      : file.size === 0 ? 'empty'
      : accepted.length >= limits.maxFiles ? 'too-many'
      : null;
    if (reason) rejected.push({ file, reason }); else accepted.push(file);
  }
  return { accepted, rejected };
}

export function rejectionNote(reason: RejectionReason, name: string, limits = FILE_LIMITS, allFormats = false): string {
  switch (reason) {
    case 'unsupported': return `${name} was skipped: only ${allFormats ? Object.keys(fileMime).join(', ') : '.txt and .md'} files are supported.`;
    case 'too-large': return `${name} was skipped: files must be ${limits.maxBytes / 1024 / 1024} MB or smaller.`;
    case 'too-many': return `${name} was skipped: at most ${limits.maxFiles} files at a time.`;
    case 'empty': return `${name} was skipped: the file is empty.`;
    case 'not-text': return `${name} was skipped: it does not look like a text file.`;
  }
}

/** Decodes bytes as text. A UTF-16 byte order mark selects that encoding; anything else is read as UTF-8. The mark itself is kept so X-Ray can show it. */
export function decodeText(bytes: Uint8Array): string {
  const encoding = bytes[0] === 0xFF && bytes[1] === 0xFE ? 'utf-16le' : bytes[0] === 0xFE && bytes[1] === 0xFF ? 'utf-16be' : 'utf-8';
  return new TextDecoder(encoding, { ignoreBOM: true }).decode(bytes);
}

export class FileTextError extends Error {
  constructor(public readonly reason: 'empty' | 'not-text') { super(reason); }
}

export async function readFileText(file: Blob): Promise<{ text: string; undecodable: boolean }> {
  const text = decodeText(new Uint8Array(await file.arrayBuffer()));
  // A text file with NUL bytes or no readable content is not something the cleaner can show.
  if (text.includes('\u0000')) throw new FileTextError('not-text');
  if (!text.trim()) throw new FileTextError('empty');
  return { text, undecodable: text.includes('\uFFFD') };
}

/** Short status for a file that could not be read. */
export const readFailure = (error: unknown): string =>
  error instanceof FileTextError ? (error.reason === 'empty' ? 'Empty file' : 'Not a text file') : 'Could not be read';

/** draft.md → draft-cleaned.md, README → README-cleaned.txt. Path separators and control characters never reach the download name. */
export function cleanedName(name: string, allFormats = false): string {
  const base = name.split(/[\\/]/).pop() || '';
  const dot = base.lastIndexOf('.');
  const ext = dot < 0 ? '' : base.slice(dot).toLowerCase();
  const kept = ACCEPTED_EXTENSIONS.includes(ext) || (allFormats && Object.hasOwn(fileMime, ext)) ? ext : '.txt';
  const stem = (dot > 0 ? base.slice(0, dot) : dot === 0 ? '' : base).replace(/[\u0000-\u001f\u007f]/g, '').replace(/^\.+/, '');
  const clipped = [...stem].slice(0, 80).join('').replace(/[. ]+$/, '');
  return `${clipped || 'file'}-cleaned${kept}`;
}

/** Download name for a cleaned result: the source file's name, or a default for pasted text. */
export function resultName(sourceName: string, keepMarkdown: boolean): string {
  return sourceName ? cleanedName(sourceName) : `noaitell-cleaned.${keepMarkdown ? 'md' : 'txt'}`;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Why the Free plan cannot clean a text, or null when it can. */
export function freeSkipReason(text: string): string | null {
  return countWords(text) > WORD_LIMIT ? `Over ${WORD_LIMIT.toLocaleString('en-US')} words per cleaning on the Free plan` : null;
}

export interface ExportEntry { name: string; text: string; }

export function mergeName(names: readonly string[], keepMarkdown: boolean): string {
  const allMarkdown = keepMarkdown && names.length > 0 && names.every(name => name.toLowerCase().endsWith('.md'));
  return `noaitell-cleaned-${names.length}-files${allMarkdown ? '.md' : '.txt'}`;
}

/** One document from several cleaned files, each under its own name. */
export function mergeCleaned(entries: readonly ExportEntry[]): string {
  const body = entries.map(entry => `===== ${entry.name} =====\n${entry.text}${entry.text.endsWith('\n') ? '' : '\n'}`).join('\n');
  return `NoAITell cleaned export\n${entries.length} ${entries.length === 1 ? 'file' : 'files'} · processed locally in your browser, never uploaded\n\n${body}`;
}

export interface BatchSummary { name: string; status: 'reading' | 'ready' | 'cleaned' | 'skipped' | 'error'; note: string; counts?: XRayCounts; inspection?: { findings: { label: string; detail: string }[]; warnings: string[] }; }

const foundLine = (counts: XRayCounts) => `Found: ${counts.invisible} invisible ${counts.invisible === 1 ? 'character' : 'characters'}, ${counts.space} unusual ${counts.space === 1 ? 'space' : 'spaces'}, ${counts.typography} typography`;

/** Plain-text summary of a batch, for the record. */
export function batchReport(items: readonly BatchSummary[]): string {
  const cleaned = items.filter(item => item.status === 'cleaned').length;
  const sections = items.map(item => {
    const lines = [item.name];
    if (item.inspection) {
      for (const finding of item.inspection.findings) lines.push(`  ${finding.label}: ${finding.detail}`);
      for (const warning of item.inspection.warnings) lines.push(`  ${warning}`);
    }
    if (item.counts) lines.push(`  ${foundLine(item.counts)}`);
    lines.push(`  ${item.status === 'cleaned' ? `Cleaned: ${item.note}` : item.status === 'ready' ? 'Ready: not cleaned yet' : item.status === 'reading' ? 'Still reading' : `${item.status === 'skipped' ? 'Skipped' : 'Failed'}: ${item.note}`}`);
    return lines.join('\n');
  });
  return `NoAITell batch report\n${items.length} ${items.length === 1 ? 'file' : 'files'} · processed locally in your browser, nothing was uploaded\n\n${sections.join('\n\n')}\n\nSummary: ${cleaned} of ${items.length} ${items.length === 1 ? 'file' : 'files'} cleaned. Counts are rule matches, not evidence of AI authorship.\n`;
}

const mime = (name: string): string => {
  switch (extension(name)) {
    case '.json': return 'application/json';
    case '.md': return 'text/markdown;charset=utf-8';
    default: return 'text/plain;charset=utf-8';
  }
};

/** Saves text as a file through a temporary object URL. Nothing leaves the browser. */
export function downloadText(name: string, text: string): void {
  downloadBlob(name, new Blob([text], { type: mime(name) }));
}

export function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = name; link.rel = 'noopener';
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
