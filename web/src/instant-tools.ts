import { hasPro, onProAccessChange, withCurrentPro } from './pro-access';
import { auditAiTells, cleanInvisibleChars, fixEmDashes, generateHumanizePrompt, stripAiMarkdown, type DashRule, type Tell } from './lib/ai-tell-engine';
import { annotatedText, auditSamples, bindTellDetails, copyText, sideBySide, telemetry, tellDetailHint, tellLegend } from './tell-workbench';
import { consumeUse, deviceStore, DAILY_LIMIT, WORD_LIMIT, usedToday } from './quota';
import { esc } from './escape';

const pages = {
  'invisible-character-remover': { mode: 'unicode', sample: '\uFEFFHello\u200B world. Order total: 20\u00A0USD.\nA soft hyphen in co\u00ADoperate and a direction mark after text\u200F.\nFull-width\u3000space and tag residue\u{E0061}.' },
  'remove-em-dashes': { mode: 'dashes', sample: '“The first draft — written in a rush — needed another pass.”\nTwo points stand out — clarity and rhythm. The 2023–2025 figures can stay as written.' },
  'ai-tell-checker': { mode: 'audit', sample: auditSamples[0].text + '\n\n' + auditSamples[2].text },
  'markdown-cleaner': { mode: 'markdown', sample: '### Weekly project update\n\n**Wins:** The draft is ready for review. [1]\n\n- Share it with the editing team.\n- Send the final copy by Friday.\n\n\n**Next step:** Archive the notes. [2]' },
} as const;

const resultOptions = {
  unicode: '<label class="check-option"><input type="checkbox" name="quotes"> Straighten curly quotes</label>',
  dashes: '<label for="instant-rule">Replace dashes with</label><select id="instant-rule"><option value="comma">Comma</option><option value="parens">Parentheses</option><option value="hyphen">Hyphen</option><option value="period">Period</option></select><label class="check-option"><input type="checkbox" name="quotes" checked> Straighten curly quotes</label>',
  audit: '<label for="instant-filter">Show highlights</label><select id="instant-filter"><option value="all">All categories</option><option value="vocabulary">Vocabulary</option><option value="transition">Transitions</option><option value="structural">Structural</option><option value="chinese">Chinese tells</option></select>',
  markdown: '<label class="check-option"><input type="checkbox" name="paragraphs" checked> Keep paragraph breaks</label>',
};
const cleanLabels = { unicode: 'Strip invisible characters', dashes: 'Fix punctuation', markdown: 'Clean Markdown' } as const;

function characterTable(matches: readonly Tell[]) {
  const counts = new Map<string, { label: string; count: number; first: number; kept: number }>();
  for (const match of matches) {
    if (!match.codePoint) continue;
    const row = counts.get(match.codePoint) ?? { label: match.label, count: 0, first: match.byteOffset, kept: 0 };
    row.count++;
    if (match.replacement === undefined) row.kept++;
    counts.set(match.codePoint, row);
  }
  return counts.size ? `<details class="unicode-table" open><summary>Code points · ${counts.size} distinct</summary>
    <div class="unicode-table-scroll" tabindex="0" role="region" aria-label="Unicode code points"><table><thead><tr><th scope="col">Code point</th><th scope="col">Count</th><th scope="col">First byte</th></tr></thead><tbody>
    ${[...counts].map(([point, entry]) => `<tr><th scope="row"><code>${point}</code> ${entry.label}</th><td>${entry.count}${entry.kept ? ` (${entry.kept} kept)` : ''}</td><td>${entry.first}</td></tr>`).join('')}
    </tbody></table></div></details>` : '<p class="muted">No invisible characters found.</p>';
}

function mount(root: HTMLElement) {
  const page = pages[root.dataset.instant as keyof typeof pages];
  if (!page) return;
  const { mode } = page;
  const source = root.querySelector('textarea')!;
  const options = root.querySelector<HTMLElement>('[data-instant-options]')!;
  const label = root.querySelector<HTMLElement>('[data-instant-label]')!;
  const output = root.querySelector<HTMLElement>('[data-instant-output]')!;
  const status = root.querySelector<HTMLElement>('[data-instant-status]')!;
  const actions = root.querySelector<HTMLElement>('[data-instant-actions]')!;
  let cleaned: { text: string } | null = null;
  let showDiff = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let composing = false;
  options.innerHTML = resultOptions[mode];
  actions.innerHTML = mode === 'audit' ? '<button type="button" data-instant-copy disabled>Copy Precision Humanize Prompt</button>'
    : `<button type="button" class="primary" data-instant-clean disabled>${cleanLabels[mode]}</button><button type="button" data-instant-diff aria-pressed="false" disabled>Compare changes</button><button type="button" data-instant-copy disabled>Copy clean text</button>`;
  const cleanButton = root.querySelector<HTMLButtonElement>('[data-instant-clean]');
  const diffButton = root.querySelector<HTMLButtonElement>('[data-instant-diff]');
  const copyButton = root.querySelector<HTMLButtonElement>('[data-instant-copy]')!;
  const checkbox = (name: string) => root.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.checked ?? false;
  const allowance = () => hasPro() ? 'Pro Active · Unlimited local cleaning' : `${DAILY_LIMIT - usedToday(deviceStore())} local cleanings left today · ${WORD_LIMIT} words per cleaning`;

  function render() {
    clearTimeout(timer);
    const text = source.value;
    if (cleanButton) cleanButton.disabled = !text.trim();
    if (diffButton) {
      diffButton.disabled = !cleaned;
      diffButton.setAttribute('aria-pressed', String(showDiff));
      diffButton.textContent = showDiff ? 'Show clean text' : 'Compare changes';
    }
    copyButton.disabled = mode === 'audit' ? !text.trim() : !cleaned;
    if (!text) {
      label.textContent = mode === 'audit' || mode === 'unicode' ? 'Inspection' : 'Result';
      output.innerHTML = '<p class="muted">Paste text or try the sample to begin.</p>';
    } else if (cleaned) {
      label.textContent = showDiff ? 'Before / after' : 'Clean text';
      output.innerHTML = showDiff ? sideBySide(text, cleaned.text) : `<pre tabindex="0">${esc(cleaned.text)}</pre>`;
    } else if (mode === 'audit' || mode === 'unicode') {
      const data = auditAiTells(text);
      const filter = root.querySelector<HTMLSelectElement>('#instant-filter')?.value ?? 'all';
      const accepts = (tell: Tell) => mode === 'unicode' ? tell.category === 'invisible' : filter === 'all' || tell.category === filter;
      label.textContent = mode === 'unicode' ? `Inspection · ${data.counts.invisible} invisible characters` : 'X-Ray highlights';
      output.innerHTML = `${mode === 'audit' ? tellLegend : ''}<div class="instant-xray tell-text" data-tell-text>${annotatedText(text, data.matches, accepts)}</div>
        <div class="tell-detail" data-tell-detail aria-live="polite">${tellDetailHint}</div>${mode === 'unicode' ? characterTable(data.matches) : telemetry(data)}`;
      bindTellDetails(output, data.matches, tell => {
        if (tell.replacement === undefined) return;
        source.setRangeText(tell.replacement, tell.start, tell.end, 'end');
        source.focus();
        reset();
      });
    } else {
      label.textContent = 'Result';
      output.innerHTML = '<p class="muted">Apply the selected options to see your clean text.</p>';
    }
  }

  function reset(defer = false) {
    cleaned = null;
    showDiff = false;
    status.textContent = mode === 'audit' ? 'Your draft stays in this browser.' : allowance();
    clearTimeout(timer);
    if (defer) {
      // Drop stale buttons before the new source can be acted upon.
      copyButton.disabled = true;
      if (cleanButton) cleanButton.disabled = true;
      if (diffButton) diffButton.disabled = true;
      output.innerHTML = '<p class="muted">Updating…</p>';
      timer = setTimeout(render, 140);
    } else render();
  }
  source.addEventListener('compositionstart', () => { composing = true; clearTimeout(timer); });
  source.addEventListener('compositionend', () => { composing = false; reset(); });
  source.addEventListener('input', () => { if (!composing) reset(true); });
  options.addEventListener('change', () => reset());
  root.querySelector('[data-instant-sample]')?.addEventListener('click', () => { source.value = page.sample; reset(); });
  if (cleanButton) onProAccessChange(() => { status.textContent = allowance(); });
  cleanButton?.addEventListener('click', () => withCurrentPro(() => {
    const text = source.value;
    const quota = consumeUse(text, deviceStore());
    status.textContent = quota.message;
    if (!quota.ok) return;
    if (mode === 'unicode') {
      const result = cleanInvisibleChars(text, checkbox('quotes'));
      status.textContent = `${result.removedCount} characters removed or normalized · ${result.normalizedQuotes} quotes straightened. ${quota.message}`;
      cleaned = result;
    } else if (mode === 'dashes') {
      const rule = root.querySelector<HTMLSelectElement>('#instant-rule')!.value as DashRule;
      const result = fixEmDashes(text, rule, checkbox('quotes'));
      status.textContent = `${result.changes.dashes} dashes replaced · ${result.changes.quotes} quotes straightened. ${quota.message}`;
      cleaned = result;
    } else cleaned = stripAiMarkdown(text, checkbox('paragraphs'));
    render();
  }));
  diffButton?.addEventListener('click', () => { showDiff = !showDiff; render(); });
  copyButton.addEventListener('click', () => {
    const text = mode === 'audit' ? generateHumanizePrompt(source.value).prompt : cleaned?.text;
    if (text !== undefined) void copyText(text, status);
  });
  reset();
}

document.querySelectorAll<HTMLElement>('[data-instant]').forEach(mount);
