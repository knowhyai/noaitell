import { sentences } from '../engine/segments';

export function editorialSentences(text: string, offset = 0) {
  // Preserve indices for X-Ray, while keeping list ordinals and table rules
  // out of the sentence statistics. The shared splitter skips decimal dots.
  const prose = text.replace(/^[ \t]*\d{1,9}[.)][ \t]+|^[ \t]*\|?[ \t]*:?-+:?(?:[ \t]*\|[ \t]*:?-+:?)+[ \t]*\|?[ \t]*(?=\r?$)/gm,
    match => ' '.repeat(match.length));
  return sentences(prose, offset);
}
