import { replacementChoices } from './lib/rewrite-engine';
import { registerPresets } from './lib/editorial-rules';
import { summarizeNaturalness } from './lib/naturalness';
import { cadenceFromRhythm } from './lib/cadence-analyzer';
import { diffWordsWithSpace } from 'diff';
import { esc } from './escape';
import type { auditAiTells, Tell } from './lib/ai-tell-engine';

export const auditSamples = [
  {
    id: 'chatgpt-blog', label: 'ChatGPT blog post', title: 'ChatGPT blog post with heavy AI tells',
    text: '### A smarter way to work\n\nIn today’s fast-paced world, teams must delve into the rich tapestry of tools that promise to save time. It’s worth noting that “more automation” isn’t always the answer.\n\nIt’s not just about moving faster\u200B — it’s about making room for better decisions. A pivotal first step: choose one repetitive task and measure how long it takes.\n\n**Start small:** Try a shared checklist before you overhaul the entire process. The change can be a game-changer — especially during a busy week. [1]',
  },
  {
    id: 'claude-linkedin', label: 'Claude LinkedIn draft', title: 'Claude LinkedIn or email draft',
    text: 'Let’s unpack what changed this week. Here’s the catch: the team needed permission to work differently.\n\n- **Make time:** We cancelled one regular meeting.\n- **Share early:** We posted rough drafts on Monday.\n- **Ask directly:** We requested feedback by Wednesday.\n\nWhether you lead a team, review a draft, or start a project, feedback works best while the work is still easy to change.',
  },
  {
    id: 'chinese-draft', label: '中文公众号 / 汇报', title: '中文 AI 公众号及汇报腔样稿',
    text: '值得注意的是，本次试点不仅帮助团队缩短了沟通周期，更为基层协作持续赋能。我们以周报为抓手，深度剖析反馈数据，明确破局方向。\n\n具体来说，三支试点团队将每周会议从两场减为一场\u3000并将讨论纪要放进共享文档\u200B。总而言之，这套机制将全方位提升协作效率。',
  },
];

type Audit = ReturnType<typeof auditAiTells>;
const stats = (value: number | undefined | null) => value == null ? '—' : +value.toFixed(2);
export function telemetry(audit: Audit | null, id?: string, source?: string, isPreview = false) {
  const dimensions = [
    ['invisible', 'Invisible chars', audit?.counts.invisible, ''],
    ['vocabulary', 'AI clichés', audit?.counts.clichés, ''],
    ['punctuation', 'Dashes & punctuation', audit?.counts.punctuation, audit ? `${stats(audit.emDashesPer100Words)} em dashes / 100 words` : ''],
    ['structural', 'Sentence rhythm', audit?.rhythm.variance, 'Word-count variance'],
  ] as const;
  const naturalness = audit?.naturalness ?? summarizeNaturalness({ directness: 0, rhythm: 0, specificity: 0, structure: 0, cleanliness: 0 }, false);
  const preset = registerPresets[audit?.register ?? 'general'];
  const rhythm = audit && source ? cadenceFromRhythm(source, audit.rhythm, audit.language, audit.register) : null;
  const suggestions = rhythm?.suggestions ?? [];
  return `<aside class="tell-telemetry"${id ? ` id="${esc(id)}" tabindex="-1"` : ''} aria-label="Writing telemetry">
    <div class="tell-score"><div><h2>AI Tell Score</h2><p>${isPreview ? 'Source draft before cleanup.' : 'Observable writing cues and copy artifacts.'}</p></div><strong>${stats(audit?.score)}<small> / 100</small></strong></div>
    <div class="tell-score-track" aria-hidden="true"><span style="width:${audit?.score ?? 0}%"></span></div>
    <div class="tell-metrics">${dimensions.map(([category, label, value, sub]) => `<div class="tell-metric"><i class="tell-dot ${category}" aria-hidden="true"></i><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><b>${stats(value)}</b></div>`).join('')}</div>
    ${source !== undefined ? `<section class="naturalness"><h3>Naturalness diagnostics</h3><dl>
      ${naturalness.map(item => `<div><dt title="${esc(audit?.language === 'zh' ? item.tipZh : item.tip)}">${item.label}${audit?.language === 'zh' ? ` <small lang="zh">${item.zh}</small>` : ''}</dt><dd>${stats(item.score)}</dd></div>`).join('')}
    </dl><p>Scale 0–100. Higher means fewer observed cues.</p></section>` : ''}
    ${source !== undefined ? `<div class="rhythm-diagnostics"><h3>Writing Rhythm Diagnostics</h3>
    ${suggestions.length ? `<ul>${suggestions.slice(0, 4).map(tip => `<li>${esc(tip)}</li>`).join('')}</ul>` :
      `<p>${!rhythm ? 'Add a draft to see rhythm suggestions.' : rhythm.sentenceCount < 3 ? 'Add three or more sentences to check for repetitive rhythm.' : 'No recurring rhythm cues in this draft.'}</p>`}</div>` : ''}
    <details class="tell-formula"><summary>How the score works</summary><p>The score describes surface cues and does not estimate authorship. Add 5 points per removable invisible character (up to 25), up to 40 for lexical cues (${preset.lexical} each), up to 15 for punctuation, and up to 20 for structural cues. The selected register adjusts structure weights. An overlapping phrase or dash already covered by a structural cue does not add points. Uniform rhythm means at least three sentences with a word-count variance of 2 or less.</p></details>
  </aside>`;
}

const priority: Record<Tell['category'], number> = { custom: -1, invisible: 0, punctuation: 2, vocabulary: 2, transition: 2, chinese: 2, structural: 1 };
const PREVIEW_LIMIT = 1500;
const CHAR_LIMIT = 24_000;

export function annotatedText(text: string, matches: readonly Tell[], accepts: (tell: Tell) => boolean = () => true) {
  const visible = matches.map((tell, id) => ({ tell, id })).filter(({ tell }) => accepts(tell));
  const shown = visible.slice(0, PREVIEW_LIMIT).filter(({ tell }) => tell.start < CHAR_LIMIT);
  let stop = Math.min(text.length, CHAR_LIMIT);
  if (visible.length > shown.length) stop = Math.min(stop, visible[shown.length].tell.start);
  if (/[\uDC00-\uDFFF]/.test(text[stop] ?? '')) stop--;
  const events = new Map<number, { enter: number[]; leave: number[] }>();
  const event = (at: number) => {
    if (!events.has(at)) events.set(at, { enter: [], leave: [] });
    return events.get(at)!;
  };
  for (const { tell, id } of shown) {
    if (tell.start >= stop) continue;
    event(tell.start).enter.push(id);
    event(Math.min(tell.end, stop)).leave.push(id);
  }
  const active = new Set<number>();
  let pos = 0;
  let html = '';
  for (const [at, edges] of [...events].sort(([a], [b]) => a - b)) {
    const raw = esc(text.slice(pos, at));
    if (active.size && at > pos) {
      const ids = [...active].sort((a, b) => priority[matches[a].category] - priority[matches[b].category]);
      const tell = matches[ids[0]];
      const label = tell.codePoint ? `[${tell.label} ${tell.codePoint}]` : raw;
      html += `<button type="button" class="tell-mark ${tell.category}" data-tell="${ids.join(',')}"${tell.ruleId ? ` data-rule="${esc(tell.ruleId)}"` : ''} aria-label="${esc(tell.codePoint ? label : `${tell.label}: ${text.slice(pos, at)}`)}">${label}</button>`;
    } else html += raw;
    edges.leave.forEach(id => active.delete(id));
    edges.enter.forEach(id => active.add(id));
    pos = at;
  }
  return html + esc(text.slice(pos, stop)) + (stop < text.length
    ? `<p class="tell-preview-note">Showing the first ${stop.toLocaleString('en-US')} UTF-16 units. Counts cover the full text.</p>` : '');
}

export function bindTellDetails(container: HTMLElement, matches: readonly Tell[], replace: (tell: Tell, choice?: string) => void, source?: string) {
  const detail = container.querySelector<HTMLElement>('[data-tell-detail]');
  const output = container.querySelector<HTMLElement>('[data-tell-text]');
  if (!detail || !output) return;
  const actions = new Map<string, string>();
  let active: HTMLButtonElement | null = null;
  let pinned = false;
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  const reveal = (mark: HTMLButtonElement) => {
    if (active === mark) return;
    active?.removeAttribute('data-selected');
    active = mark;
    mark.dataset.selected = '';
    actions.clear();
    detail.innerHTML = (mark.dataset.tell ?? '').split(',').map(Number).map(id => {
      const tell = matches[id];
      const choices = source !== undefined ? replacementChoices(tell) :
        tell.replacement === undefined ? [] : [tell.replacement];
      const pills = choices.map((choice, index) => {
        actions.set(`${id}:${index}`, choice);
        const label = choice === '' ? (tell.category === 'invisible' ? 'Remove character' : 'Remove phrase') :
          choice === ' ' ? 'Use ordinary space' : /^\n+$/.test(choice) ? 'Normalize line break' : `Use ${esc(choice)}`;
        return `<button type="button" data-tell-replace="${id}" data-choice="${index}">${label}</button>`;
      });
      return `<div><strong>${esc(tell.label)}</strong> ${tell.category === 'custom' ? '<span class="custom-badge">Custom</span> ' : tell.category === 'structural' ? '<span class="tell-kind structural">Structural shell</span> ' : ['vocabulary', 'transition', 'chinese'].includes(tell.category) ? '<span class="tell-kind vocabulary">Lexical</span> ' : ''}<span class="tell-offset">Line ${tell.line}${tell.codePoint ? ` · ${tell.codePoint} · UTF-8 byte ${tell.byteOffset}` : ''}</span>
        <p>${esc(tell.reason)} ${esc(source === undefined || !pills.length ? tell.suggestion : '')}</p>
        ${pills.length ? `<div class="replacement-pills">${pills.join('')}</div>` : ''}</div>`;
    }).join('');
  };
  const target = (event: Event) => (event.target as HTMLElement).closest<HTMLButtonElement>('[data-tell]');
  output.onpointerover = event => {
    const mark = target(event);
    if (!mark || pinned || event.pointerType === 'touch') return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => { if (mark.isConnected && !pinned) reveal(mark); }, active ? 0 : 220);
  };
  output.onpointerout = () => clearTimeout(hoverTimer);
  output.addEventListener('focusin', event => {
    const mark = target(event);
    if (mark) { pinned = false; reveal(mark); }
  });
  output.onclick = event => {
    const mark = target(event);
    if (mark) { reveal(mark); pinned = true; }
  };
  output.onkeydown = event => {
    if (event.key === 'Escape') {
      pinned = false;
      active?.removeAttribute('data-selected');
      active = null;
      detail.textContent = tellDetailHint;
    } else if (event.key === 'Enter' && target(event)) {
      const button = detail.querySelector<HTMLButtonElement>('[data-tell-replace]');
      if (button) { event.preventDefault(); button.focus(); }
    }
  };
  detail.onclick = event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-tell-replace]');
    if (button) replace(matches[Number(button.dataset.tellReplace)], actions.get(`${button.dataset.tellReplace}:${button.dataset.choice}`));
  };
}

export const tellDetailHint = 'Hover, focus, or select a highlight to see its editing cue.';
export const tellLegend = `<div class="tell-legend" aria-label="Highlight key">
  <span><i class="tell-dot invisible"></i>Invisible</span><span><i class="tell-dot vocabulary"></i>Lexical</span>
  <span><i class="tell-dot punctuation"></i>Punctuation</span><span><i class="tell-dot structural"></i>Structural shell</span>
</div>`;

export function sideBySide(before: string, after: string) {
  if (before === after) return `<p class="muted">No changes. Your source already matches the selected rules.</p><pre>${esc(after)}</pre>`;
  const changes = diffWordsWithSpace(before, after, { maxEditLength: 3500, timeout: 100 });
  const column = (removed: boolean) => changes?.filter(change => removed ? !change.added : !change.removed).map(change => {
    const value = esc(change.value);
    return change.removed ? `<del>${value}</del>` : change.added ? `<ins>${value}</ins>` : value;
  }).join('') ?? esc(removed ? before : after);
  return `<div class="tell-diff"><section aria-label="Before"><h3>Before</h3><pre>${column(true)}</pre></section>
    <section aria-label="After"><h3>After</h3><pre>${column(false)}</pre></section></div>`;
}

export async function copyText(text: string, status: HTMLElement | null, success = 'Copied to clipboard.') {
  if (!status) return;
  try { await navigator.clipboard.writeText(text); status.textContent = success; }
  catch { status.textContent = 'Clipboard unavailable. Select the output to copy it manually.'; }
}
