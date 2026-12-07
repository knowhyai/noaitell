import { segment } from '../engine/segments';

export interface ReviewLine {
  text: string;
  start: number;
  added: boolean;
}

export const isUnifiedDiff = (text: string) =>
  /^diff --git .+ .+$/m.test(text) || /^--- [^\r\n]+\r?\n\+\+\+ [^\r\n]+\r?\n@@ -\d/m.test(text);

function sourceLines(text: string): ReviewLine[] {
  return [...text.matchAll(/^[^\r\n]+/gm)].map(hit => ({ text: hit[0], start: hit.index, added: true }));
}

// Keep original offsets and the post-image line order. Context can confirm a
// comment or heading run, but only additions are reported in a patch.
export function reviewDocuments(text: string, diff: boolean) {
  const lines = sourceLines(text);
  if (!diff) return [{ markdown: true, hunks: [lines] }];
  const documents: { markdown: boolean; hunks: ReviewLine[][] }[] = [];
  let document: typeof documents[number] | undefined;
  let hunk: ReviewLine[] | undefined;
  let remaining = 0;
  for (const line of lines) {
    const header = /^@@ -\d+(?:,\d+)? \+\d+(?:,(\d+))? @@/.exec(line.text);
    if (line.text.startsWith('diff --git ')) {
      document = undefined;
      remaining = 0;
    } else if (document && header) {
      hunk = [];
      document.hunks.push(hunk);
      remaining = Number(header[1] ?? 1);
    } else if (remaining && hunk && /^[+ ]/.test(line.text)) {
      hunk.push({ text: line.text.slice(1), start: line.start + 1, added: line.text[0] === '+' });
      remaining--;
    } else if (!remaining && line.text.startsWith('+++ ')) {
      const path = line.text.slice(4).split('\t', 1)[0].trim();
      document = { markdown: /(?:\.(?:md|mdx|markdown)|(?:^|\/)README)"?$/i.test(path), hunks: [] };
      documents.push(document);
    }
  }
  return documents;
}

const narratorPairs = [
  [/^increment (?:the )?([\w$]+)[.!]?$/i, /^\s*(?:(?:\+\+)([\w$]+)|([\w$]+)\s*(?:\+\+|\+=\s*1))\s*;?\s*$/],
  [/^return (?:the )?([\w$]+)[.!]?$/i, /^\s*return\s+([\w$]+)\s*;?\s*$/],
  [/^initialize (?:the )?variables?[.!]?$/i, /^\s*(?:(?:let|const|var)\s+)?[\w$]+\s*=\s*(?:\[\s*\]|\{\s*\}|[0-9]+|null|None|true|false|True|False|["']["'])\s*;?\s*$/],
  [/^loop through (?:the )?([\w$]+)[.!]?$/i, /^\s*for\s*\(?(?:(?:const|let|var)\s+)?[\w$]+\s+(?:of|in)\s+([\w$]+)\s*(?:\)\s*\{|:)?\s*$/],
  [/^import (?:the )?necessary modules[.!]?$/i, /^\s*(?:import\s+\S|from\s+[\w.]+\s+import\b)/],
  [/^handle (?:the )?error[.!]?$/i, /^\s*(?:\}?\s*catch\s*\([^)]*\)\s*\{|except(?:\s+[\w.]+)?\s*:)/],
] as const;

export function narratorComment(line: ReviewLine, next: ReviewLine | undefined, adjacent: boolean) {
  if (!line.added || !next || !adjacent) return null;
  const comment = /^([ \t]*)(?:\/\/|#)[ \t]+(.+?)\s*$/.exec(line.text);
  if (!comment) return null;
  for (const [caption, operation] of narratorPairs) {
    const cue = caption.exec(comment[2]);
    if (!cue) continue;
    const code = operation.exec(next.text);
    if (code && (!cue[1] || cue[1].toLowerCase() === (code[1] ?? code[2])?.toLowerCase())) {
      return { start: line.start + comment[1].length, end: line.start + line.text.trimEnd().length };
    }
  }
  return null;
}

export const decorativeHeading = /^ {0,3}#{1,6}[ \t]+(?:🚀|✨|🔥|💡|🎯)\uFE0F?(?=[ \t]+\S|[ \t]*$)/u;

export function markdownReviewLines(lines: ReviewLine[]) {
  // A placeholder keeps inline code/links from turning an inline fragment into
  // a line start. Fences and quotes are removed for this line-oriented review.
  const projected = lines.map(line => line.text).join('\n');
  const parts = segment(projected);
  let part = 0;
  let offset = 0;
  return lines.map(line => {
    const start = offset;
    const end = start + line.text.length;
    offset = end + 1;
    while (parts[part] && parts[part].end <= start) part++;
    const first = parts[part];
    if (first?.excluded && (first.codeStyle === 'fenced' || first.kind === 'quote')) return { ...line, text: '' };
    let visible = line.text;
    for (let index = part; parts[index]?.start < end; index++) {
      const range = parts[index];
      if (!range.excluded) continue;
      const from = Math.max(0, range.start - start);
      const to = Math.min(line.text.length, range.end - start);
      visible = visible.slice(0, from) + '\0'.repeat(to - from) + visible.slice(to);
    }
    return { ...line, text: visible };
  });
}
