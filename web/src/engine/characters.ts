/** Microsoft documents this four-character sequence as the watermark added by its AI text APIs; `invisible` matches it as one unit. */
export const microsoftMark = '\u200B\u034F\u2060\u200B';
const literal = (char: string) => '\\u' + char.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0');
// What counts as an invisible or special character. Detection, cleaning and the X-Ray labels all read this one pattern.
export const invisible = new RegExp([...microsoftMark].map(literal).join('') + '|[\\u200B\\u2060\\u00AD\\uFEFF\\u200E\\u200F\\u202A-\\u202E\\u2066-\\u2069\\u200C\\u200D\\u00A0\\u202F\\u2000-\\u200A\\u3000]', 'g');

/** Space-like matches normalize to a regular space; every other `invisible` match is removed. */
export const spaceLike = /^[\u00A0\u202F\u2000-\u200A\u3000]$/;

// Code points next to a position, without materialising the two halves of the text.
const pointBefore = (text: string, end: number): string => {
  if (end <= 0) return '';
  const last = text.charCodeAt(end - 1), lead = end > 1 ? text.charCodeAt(end - 2) : 0;
  return last >= 0xDC00 && last <= 0xDFFF && lead >= 0xD800 && lead <= 0xDBFF ? text.slice(end - 2, end) : text.slice(end - 1, end);
};
const pointAfter = (text: string, start: number): string => start < text.length ? String.fromCodePoint(text.codePointAt(start)!) : '';

export function meaningfulJoiner(text: string, index: number): boolean {
  const modifier = /[\p{M}\p{Emoji_Modifier}]/u;
  const neighbor = /[\p{L}\p{Extended_Pictographic}\p{S}]/u;
  let before = index, left = pointBefore(text, before);
  while (left && modifier.test(left)) left = pointBefore(text, before -= left.length);
  let after = index + 1, right = pointAfter(text, after);
  while (right && modifier.test(right)) right = pointAfter(text, after += right.length);
  return neighbor.test(left) && neighbor.test(right);
}

export function emojiSafeInvisible(text: string): string {
  return text.replace(invisible, (char, index: number) => {
    if ((char === '\u200C' || char === '\u200D') && meaningfulJoiner(text, index)) return char;
    return spaceLike.test(char) ? ' ' : '';
  });
}

export const codePoint = (char: string): string => 'U+' + (char.codePointAt(0) || 0).toString(16).toUpperCase().padStart(4, '0');

export type InvisibleGroup = 'watermark' | 'invisible' | 'space';
export interface InvisibleMark { label: string; name: string; group: InvisibleGroup; codePoints: string[]; }

// Badge label and Unicode name for every character `invisible` can match on its own.
const catalogue: Record<number, [string, string]> = {
  0x00A0: ['NBSP', 'No-break space'], 0x00AD: ['SHY', 'Soft hyphen'],
  0x2000: ['EN QUAD', 'En quad'], 0x2001: ['EM QUAD', 'Em quad'], 0x2002: ['EN SP', 'En space'], 0x2003: ['EM SP', 'Em space'],
  0x2004: ['3/M SP', 'Three-per-em space'], 0x2005: ['4/M SP', 'Four-per-em space'], 0x2006: ['6/M SP', 'Six-per-em space'],
  0x2007: ['FIG SP', 'Figure space'], 0x2008: ['PUNCT SP', 'Punctuation space'], 0x2009: ['THIN SP', 'Thin space'], 0x200A: ['HAIR SP', 'Hair space'],
  0x200B: ['ZWSP', 'Zero width space'], 0x200C: ['ZWNJ', 'Zero width non-joiner'], 0x200D: ['ZWJ', 'Zero width joiner'],
  0x200E: ['LRM', 'Left-to-right mark'], 0x200F: ['RLM', 'Right-to-left mark'],
  0x202A: ['LRE', 'Left-to-right embedding'], 0x202B: ['RLE', 'Right-to-left embedding'], 0x202C: ['PDF', 'Pop directional formatting'],
  0x202D: ['LRO', 'Left-to-right override'], 0x202E: ['RLO', 'Right-to-left override'], 0x202F: ['NNBSP', 'Narrow no-break space'],
  0x2060: ['WJ', 'Word joiner'], 0x2066: ['LRI', 'Left-to-right isolate'], 0x2067: ['RLI', 'Right-to-left isolate'],
  0x2068: ['FSI', 'First strong isolate'], 0x2069: ['PDI', 'Pop directional isolate'],
  0x3000: ['IDEO SP', 'Ideographic space'], 0xFEFF: ['BOM', 'Byte order mark'],
};

/** Describes one CHAR01 match. Labels come from the same table for detection, cleaning and display. */
export function describeInvisible(text: string): InvisibleMark {
  if (text === microsoftMark) return { label: 'MSWM', name: 'Microsoft watermark sequence', group: 'watermark', codePoints: [...microsoftMark].map(codePoint) };
  const entry = catalogue[text.codePointAt(0)!];
  return {
    label: entry?.[0] ?? codePoint(text), name: entry?.[1] ?? 'Invisible or special character',
    group: spaceLike.test(text) ? 'space' : 'invisible', codePoints: [...text].map(codePoint),
  };
}

export function mixedWord(word: string): boolean {
  return [/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u].filter(script => script.test(word)).length > 1;
}

const homoglyphs: Record<string, string> = {
  А: 'A', В: 'B', Е: 'E', І: 'I', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X',
  а: 'a', Ь: 'b', с: 'c', һ: 'h', е: 'e', і: 'i', ј: 'j', о: 'o', р: 'p', ѕ: 's', х: 'x', у: 'y',
};

export function normaliseHomoglyph(word: string): string {
  return mixedWord(word) ? [...word].map(char => homoglyphs[char] || char).join('') : word;
}

export const normalizePunctuation = (text: string): string => text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/[—–]/g, '-');

// Numeric/mathematical lines may use > or - as operators rather than markup.
export const mathematical = (text: string): boolean => !/\p{L}/u.test(text) && /[\p{N}\p{Sm}]/u.test(text);
