import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Reads the real stylesheet: the R2 controls must meet WCAG AA in both themes, with the tokens as shipped.
const css = readFileSync(fileURLToPath(new URL('./style.css', import.meta.url)), 'utf8');

function body(after: string): string {
  const at = css.indexOf(after);
  if (at < 0) throw new Error(`missing ${after}`);
  const open = css.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error(`unterminated block after ${after}`);
}
const variables = (text: string) => Object.fromEntries([...text.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const declarations = (selector: string) => Object.fromEntries([...body(selector).matchAll(/([a-z-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const resolveToken = (name: string, vars: Record<string, string>): string => {
  let value = vars[name];
  if (value === undefined) throw new Error(`unknown token --${name}`);
  while (value.startsWith('var(')) value = vars[value.slice(4, -1).trim()];
  return value;
};
const luminance = (hex: string) => {
  const channels = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const light = variables(body(':root'));
const dark = variables(body(":root[data-theme='dark']"));
const systemDark = variables(body(":root:not([data-theme='light'])"));
const themes: Array<[string, Record<string, string>]> = [['light', light], ['dark', dark], ['dark by system preference', systemDark]];

describe('R2 controls use the brand tokens and meet WCAG AA in both themes', () => {
  it('only overrides tokens that the light theme defines, identically in both dark blocks', () => {
    for (const name of Object.keys(dark)) expect(light, `--${name}`).toHaveProperty(name);
    expect(Object.keys(systemDark).sort()).toEqual(Object.keys(dark).sort());
    for (const name of Object.keys(dark)) expect(systemDark[name]).toBe(dark[name]);
  });

  it('derives X-Ray badges, marks, pills, example chips and the drop zone from existing tokens', () => {
    expect(declarations('button.xray-badge.invisible')).toMatchObject({ background: 'var(--text)', color: 'var(--card)' });
    expect(declarations('button.xray-badge.watermark')).toMatchObject({ background: 'var(--accent-btn)', color: 'var(--accent-fg)' });
    expect(declarations('button.xray-badge.space')).toMatchObject({ background: 'var(--card)', color: 'var(--accent)', 'border-color': 'var(--accent)' });
    expect(declarations('button.xray-badge:hover:not(:disabled)')).toMatchObject({ background: 'var(--card)', color: 'var(--accent)', 'border-color': 'var(--accent)' });
    expect(declarations('.xray-mark')).toMatchObject({ background: 'var(--accent-soft)', color: 'inherit' });
    expect(declarations('.xray-explain')).toMatchObject({ color: 'var(--muted)' });
    expect(declarations('.xray-detail')).toMatchObject({ color: 'var(--muted)' });
    expect(declarations(".xray-pill[aria-pressed='true']")).toMatchObject({ background: 'var(--accent-soft)', color: 'var(--text)' });
    expect(declarations('.examples button')).toMatchObject({ background: 'var(--card)', color: 'var(--accent)' });
    expect(declarations('.dropzone')).toMatchObject({ background: 'var(--card)', color: 'var(--muted)', border: '1px dashed var(--accent)' });
    expect(declarations('.dropzone.dragging')).toMatchObject({ background: 'var(--accent-soft)' });
  });

  // [what, foreground token, background token]
  const textPairs: Array<[string, string, string]> = [
    ['invisible-character badge', 'card', 'text'],
    ['watermark-sequence badge', 'accent-fg', 'accent-btn'],
    ['unusual-space badge', 'accent', 'card'],
    ['badge under the pointer', 'accent', 'card'],
    ['X-Ray explanation', 'muted', 'card'],
    ['X-Ray detail line', 'muted', 'card'],
    ['selected category pill', 'text', 'accent-soft'],
    ['text inside a soft mark', 'text', 'accent-soft'],
    ['example chip', 'accent', 'card'],
    ['drop zone text', 'muted', 'card'],
    ['drop zone while dragging', 'muted', 'accent-soft'],
    ['file row status', 'muted', 'card'],
  ];
  for (const [theme, vars] of themes) {
    it(`keeps text at or above 4.5:1 (${theme})`, () => {
      for (const [label, fg, bg] of textPairs) {
        expect(contrast(resolveToken(fg, vars), resolveToken(bg, vars)), `${label} in ${theme}`).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`keeps control boundaries and the focus ring at or above 3:1 (${theme})`, () => {
      // WCAG 1.4.11 for the dashed drop target, the outlined space badge and the typography underline.
      for (const [label, fg, bg] of [['drop zone border on the page', 'accent', 'bg'], ['drop zone border on the card', 'accent', 'card'], ['drop zone border while dragging', 'accent', 'accent-soft'], ['space badge outline', 'accent', 'card'], ['typography underline', 'accent', 'accent-soft'], ['focus ring', 'accent', 'card']] as Array<[string, string, string]>) {
        expect(contrast(resolveToken(fg, vars), resolveToken(bg, vars)), `${label} in ${theme}`).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it('gives the new controls 44px targets on phones and keeps the example row to one line', () => {
    const phones = body('@media (max-width: 767px) {\n  .edit-hint');
    expect(phones).toContain('.examples button, .edit-tools #clear { min-height: 44px; }');
    expect(phones).toContain('.xray-pill { min-height: 44px; padding: 4px 10px; font-size: 12px; }');
    expect(phones).toContain('.file-list-actions button { min-height: 44px; }');
    expect(phones).toContain('.file-actions button { min-height: 40px; }');
    expect(declarations('.examples')).toMatchObject({ 'overflow-x': 'auto', 'min-width': '0' });
    expect(declarations('.xray-output')).toMatchObject({ overflow: 'auto', 'word-break': 'break-word', 'white-space': 'pre-wrap' });
  });

  it('focuses visibly: every interactive R2 control inherits the accent focus ring', () => {
    expect(css).toContain(':focus-visible {\n  outline: 2px solid var(--accent);\n  outline-offset: 2px;\n}');
    expect(declarations('.xray-output:focus-visible')).toMatchObject({ outline: '2px solid var(--accent)' });
    expect(declarations('.dropzone:focus-visible')).toMatchObject({ outline: '2px solid var(--accent)' });
    expect(css).toContain('.xray-badge:focus-visible,');
  });
});
