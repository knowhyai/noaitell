import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCEPT_ATTRIBUTE, FILE_LIMITS, FileTextError, batchReport, cleanedName, decodeText, downloadText, formatSize, freeSkipReason, mergeCleaned, mergeName, readFileText, rejectionNote, resultName, validateFiles } from './files';

const file = (name: string, size = 100) => ({ name, size });
const MB = 1024 * 1024;
const utf8 = (text: string) => new TextEncoder().encode(text);

describe('file validation', () => {
  it('accepts .txt and .md in any letter case and rejects other types', () => {
    const { accepted, rejected } = validateFiles([file('a.txt'), file('B.MD'), file('c.markdown'), file('d.pdf'), file('notes'), file('x.txt.png')]);
    expect(accepted.map(f => f.name)).toEqual(['a.txt', 'B.MD']);
    expect(rejected.map(r => [r.file.name, r.reason])).toEqual([['c.markdown', 'unsupported'], ['d.pdf', 'unsupported'], ['notes', 'unsupported'], ['x.txt.png', 'unsupported']]);
    expect(ACCEPT_ATTRIBUTE).toBe('.txt,.md,text/plain,text/markdown');
  });

  it('enforces the 2 MB size limit and the 20-file limit without losing the rest', () => {
    const many = Array.from({ length: 25 }, (_, i) => file(`f${i}.txt`));
    const result = validateFiles(many);
    expect(result.accepted).toHaveLength(FILE_LIMITS.maxFiles);
    expect(result.rejected.map(r => r.file.name)).toEqual(['f20.txt', 'f21.txt', 'f22.txt', 'f23.txt', 'f24.txt']);
    expect(result.rejected.every(r => r.reason === 'too-many')).toBe(true);
    expect(validateFiles([file('big.md', 2 * MB + 1), file('edge.md', 2 * MB)])).toMatchObject({ accepted: [{ name: 'edge.md' }], rejected: [{ reason: 'too-large', file: { name: 'big.md' } }] });
    expect(validateFiles([])).toEqual({ accepted: [], rejected: [] });
  });

  it('skips empty files and explains every rejection by name', () => {
    expect(validateFiles([file('empty.txt', 0)])).toEqual({ accepted: [], rejected: [{ file: { name: 'empty.txt', size: 0 }, reason: 'empty' }] });
    expect(rejectionNote('unsupported', 'photo.png')).toBe('photo.png was skipped: only .txt and .md files are supported.');
    expect(rejectionNote('too-large', 'book.txt')).toBe('book.txt was skipped: files must be 2 MB or smaller.');
    expect(rejectionNote('too-many', 'extra.md')).toBe('extra.md was skipped: at most 20 files at a time.');
    expect(rejectionNote('empty', 'blank.md')).toBe('blank.md was skipped: the file is empty.');
    expect(rejectionNote('not-text', 'data.txt')).toBe('data.txt was skipped: it does not look like a text file.');
  });
});

describe('reading and decoding', () => {
  it('reads UTF-8 and keeps its byte order mark so X-Ray can show it', async () => {
    const bytes = new Uint8Array([0xEF, 0xBB, 0xBF, 0x48, 0x69]);
    expect(decodeText(bytes)).toBe('\uFEFFHi');
    expect(await readFileText(new Blob([bytes]))).toEqual({ text: '\uFEFFHi', undecodable: false });
    expect(decodeText(utf8('héllo — 世界 👩🏽‍💻'))).toBe('héllo — 世界 👩🏽‍💻');
  });

  it('reads UTF-16 files from their byte order mark', () => {
    expect(decodeText(new Uint8Array([0xFF, 0xFE, 0x48, 0x00, 0x69, 0x00]))).toBe('\uFEFFHi');
    expect(decodeText(new Uint8Array([0xFE, 0xFF, 0x00, 0x48, 0x00, 0x69]))).toBe('\uFEFFHi');
    expect(decodeText(new Uint8Array())).toBe('');
  });

  it('refuses files that are not text and flags bytes it could not decode', async () => {
    await expect(readFileText(new Blob([new Uint8Array([0x61, 0x00, 0x62])]))).rejects.toMatchObject({ reason: 'not-text' });
    await expect(readFileText(new Blob(['  \n\t\uFEFF']))).rejects.toBeInstanceOf(FileTextError);
    await expect(readFileText(new Blob(['   ']))).rejects.toMatchObject({ reason: 'empty' });
    expect(await readFileText(new Blob([new Uint8Array([0x61, 0xFF, 0x62])]))).toEqual({ text: 'a\uFFFDb', undecodable: true });
  });
});

describe('download naming', () => {
  it('adds a -cleaned suffix and keeps the original extension', () => {
    expect(cleanedName('draft.md')).toBe('draft-cleaned.md');
    expect(cleanedName('notes.txt')).toBe('notes-cleaned.txt');
    expect(cleanedName('Report.MD')).toBe('Report-cleaned.md');
    expect(cleanedName('README')).toBe('README-cleaned.txt');
  });

  it('never lets a path, control character or endless name reach the download', () => {
    expect(cleanedName('../../etc/passwd.txt')).toBe('passwd-cleaned.txt');
    expect(cleanedName('C:\\Users\\me\\secret.txt')).toBe('secret-cleaned.txt');
    expect(cleanedName('bad\u0000\nname.md')).toBe('badname-cleaned.md');
    expect(cleanedName(`${'x'.repeat(300)}.txt`)).toBe(`${'x'.repeat(80)}-cleaned.txt`);
    expect(cleanedName('.md')).toBe('file-cleaned.md');
    expect(cleanedName('...')).toBe('file-cleaned.txt');
    expect(cleanedName('name... .txt')).toBe('name-cleaned.txt');
  });

  it('names pasted-text results by output mode', () => {
    expect(resultName('', false)).toBe('noaitell-cleaned.txt');
    expect(resultName('', true)).toBe('noaitell-cleaned.md');
    expect(resultName('draft.md', true)).toBe('draft-cleaned.md');
  });
});

describe('merged export and report', () => {
  it('merges cleaned files under their own names', () => {
    expect(mergeCleaned([{ name: 'a.md', text: 'Clean A' }, { name: 'b.txt', text: 'Clean B\n' }]))
      .toBe('NoAITell cleaned export\n2 files · processed locally in your browser, never uploaded\n\n===== a.md =====\nClean A\n\n===== b.txt =====\nClean B\n');
    expect(mergeName(['a.md', 'b.md'], true)).toBe('noaitell-cleaned-2-files.md');
    expect(mergeName(['a.md', 'b.md'], false)).toBe('noaitell-cleaned-2-files.txt');
    expect(mergeName(['a.md', 'b.txt'], true)).toBe('noaitell-cleaned-2-files.txt');
    expect(mergeName([], true)).toBe('noaitell-cleaned-0-files.txt');
  });

  it('writes a report that states what was found, cleaned or skipped for each file', () => {
    const report = batchReport([
      { name: 'draft.md', status: 'cleaned', note: '9 changes', counts: { invisible: 12, space: 1, typography: 2, watermark: 0 } },
      { name: 'long.txt', status: 'skipped', note: 'Over 2,000 words per cleaning on the Free plan', counts: { invisible: 0, space: 0, typography: 0, watermark: 0 } },
      { name: 'scan.pdf', status: 'error', note: 'Not a text file' },
      { name: 'pending.md', status: 'ready', note: '' },
    ]);
    expect(report).toBe(
      'NoAITell batch report\n4 files · processed locally in your browser, nothing was uploaded\n\n' +
      'draft.md\n  Found: 12 invisible characters, 1 unusual space, 2 typography\n  Cleaned: 9 changes\n\n' +
      'long.txt\n  Found: 0 invisible characters, 0 unusual spaces, 0 typography\n  Skipped: Over 2,000 words per cleaning on the Free plan\n\n' +
      'scan.pdf\n  Failed: Not a text file\n\n' +
      'pending.md\n  Ready: not cleaned yet\n\n' +
      'Summary: 1 of 4 files cleaned. Counts are rule matches, not evidence of AI authorship.\n');
  });

  it('formats sizes and explains the free limit', () => {
    expect([0, 1023, 1536, 20 * 1024, 2 * MB].map(formatSize)).toEqual(['0 B', '1023 B', '1.5 KB', '20 KB', '2.0 MB']);
    expect(freeSkipReason('word '.repeat(2001))).toBe('Over 2,000 words per cleaning on the Free plan');
    expect(freeSkipReason('word '.repeat(2000))).toBeNull();
  });
});

describe('downloading', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('saves through a temporary object URL, with the right name and type, and releases it', async () => {
    vi.useFakeTimers();
    let saved: Blob | undefined;
    const url = { createObjectURL: vi.fn((blob: Blob) => { saved = blob; return 'blob:temporary'; }), revokeObjectURL: vi.fn() };
    const anchor: Record<string, unknown> = { click: vi.fn(), remove: vi.fn() };
    vi.stubGlobal('URL', url);
    vi.stubGlobal('document', { createElement: () => anchor, body: { appendChild: vi.fn() } });
    downloadText('draft-cleaned.md', '# Clean');
    expect(anchor.download).toBe('draft-cleaned.md');
    expect(anchor.href).toBe('blob:temporary');
    expect(anchor.click).toHaveBeenCalledTimes(1);
    expect(anchor.remove).toHaveBeenCalledTimes(1);
    expect(await saved!.text()).toBe('# Clean');
    expect(saved!.type).toBe('text/markdown;charset=utf-8');
    expect(url.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(url.revokeObjectURL).toHaveBeenCalledWith('blob:temporary');
  });
});
