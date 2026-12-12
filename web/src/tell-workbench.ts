import { voiceRules } from './lib/voice-proof';
import { replacementChoices } from './lib/rewrite-engine';
import { registerPresets } from './lib/editorial-rules';
import { summarizeNaturalness } from './lib/naturalness';
import { cadenceFromRhythm } from './lib/cadence-analyzer';
import { diffWordsWithSpace } from 'diff';
import { esc } from './escape';
import { nativeCopy } from './lib/native-rules';
import type { auditAiTells, Tell } from './lib/ai-tell-engine';

export const auditSamples = [
  {
    id: 'chatgpt-blog', label: 'EN · ChatGPT Blog', title: 'A sample blog draft with stock phrases, dashes and hidden characters',
    text: 'A shorter Monday handoff\n\nIn today’s fast-paced world, teams must delve into new ways of working\u200B — even on Mondays. It is important to note that our support team used to spend 40 minutes on handoff.\n\nThe new checklist took just ten minutes on Monday\u2060 — a game-changer for the four people on call. The next step is simple — ask the evening shift to try it, too.',
  },
  {
    id: 'claude-linkedin', label: 'Claude LinkedIn', title: 'A sample LinkedIn draft with repeated structures and Markdown',
    text: 'Let’s unpack what changed this week. Here’s the catch: the team needed permission to work differently.\n\n- **Make time:** We cancelled one regular meeting.\n- **Share early:** We posted rough drafts on Monday.\n- **Ask directly:** We requested feedback by Wednesday.\n\nWhether you lead a team, review a draft, or start a project, feedback works best while the work is still easy to change.',
  },
  {
    id: 'chinese-draft', label: '中文', title: 'A sample Chinese editorial draft with stock phrases and hidden characters',
    text: '值得注意的是，本次试点缩短了沟通周期，也让老员工能赋能新同事。我们以周报为抓手，深度剖析反馈数据，明确破局方向。\n\n具体来说，三支试点团队将每周会议从两场减为一场\u3000并将讨论纪要放进共享文档\u200B。总而言之，这套机制将全方位提升协作效率。',
  },
  { id: 'japanese-draft', label: '日本語', title: 'Japanese editorial sample',
    text: '急速に変化する現代において、図書館は地域で重要な役割を果たしています。予約は窓口とウェブで受けられる仕組みだ。さらに、火曜の閉館時間を午後八時に延ばしました。\n\n多角的な視点から検討したと言えるでしょう。まとめると、まず来館者数を調べます。' },
  { id: 'spanish-draft', label: 'ES', title: 'Spanish editorial sample',
    text: 'En el mundo actual, la biblioteca desempeña un papel crucial para el barrio. Cabe destacar que el turno de tarde se llena los martes. Desde abril, la sala abre una hora más. En resumen, el equipo revisará los horarios con los datos del mes.' },
  { id: 'french-draft', label: 'FR', title: 'French editorial sample',
    text: 'Dans un monde en constante évolution, la bibliothèque joue un rôle crucial pour le quartier. Il est essentiel de noter que la salle se remplit le mardi. Depuis avril, les lecteurs peuvent y rester une heure de plus. En résumé, nous publierons les chiffres en juin.' },
  { id: 'german-draft', label: 'DE', title: 'German editorial sample',
    text: 'In der heutigen schnelllebigen Zeit ist die Bibliothek wichtig für das Viertel. Es ist wichtig zu beachten, dass der Lesesaal dienstags voll ist. Darüber hinaus bleibt er ab April eine Stunde länger geöffnet. Zusammenfassend lässt sich sagen: Im Juni prüfen wir die Zahlen.' },
  { id: 'hollow-en', label: 'EN · Hollow', title: 'A draft without first-hand evidence',
    text: 'In this article, we will explore reliability. Studies show the change matters.\n\nThe benchmark is saturated. The model still fails in production.\n\nMistakes were made. The future is bright.' },
  { id: 'grounded-en', label: 'EN · Grounded', title: 'A measurement and a personal judgment',
    text: 'I tested v2.5.1 with Playwright. On my laptop, the checkout took 320ms.\n\nI still think we should wait. My run skipped the slow payment callback that broke on Friday.' },
  { id: 'hollow-zh', label: '中文 · 空泛', title: '缺少一手证据的示例',
    text: '本文将深入探讨可靠性。业内普遍认为这是关键抓手。\n\n跑分已经饱和了。线上照样翻车。\n\n项目出现延期。未来可期。' },
  { id: 'grounded-zh', label: '中文 · 实测', title: '包含数据与个人判断的示例',
    text: '我实测 v2.5.1，用 Playwright 跑完结账流程花了 3.2 秒。\n\n在我看来，还得等一等。这次测试跳过了周五出错的支付回调。' },
];

type Audit = ReturnType<typeof auditAiTells>;
const voiceIds = new Set<string>(['editorial-opener', 'editorial-ending', ...voiceRules.map(rule => rule.id)]);
function densityPreview(value: string) {
  return value.slice(0, 36).replace(/[\uD800-\uDBFF]$/, '');
}

function voicePanel(audit: Audit, source: string) {
  const proof = audit.voiceProof;
  if (!proof) return '';
  const zh = audit.language === 'zh';
  const labels = zh ? ['实测', '版本与日期', '工具与引文', '立场']
    : ['Metrics', 'Versions / dates', 'Tools / quotes', 'Stance'];
  const cues = audit.matches.filter(m => m.ruleId && voiceIds.has(m.ruleId) && !m.coveredBy);
  return `<section class="voice-proof" lang="${zh ? 'zh' : 'en'}">
    <h3>${zh ? '个人声音与一手锚点' : 'Personal Voice &amp; First-Hand Proof'} <b>${proof.anchorCount}</b></h3>
    <dl>${Object.values(proof.counts).map((n, i) => `<div><dt>${labels[i]}</dt><dd>${n}</dd></div>`).join('')}</dl>
    ${proof.nudge ? `<p>${proof.nudge}</p>` : ''}
    <p>${zh ? '锚点供你核对。长稿多次出现套话又缺少锚点时，具体度会降低。' : 'Check these clues. Longer drafts with repeated stock phrasing and no anchors score lower on specificity.'}</p>
    ${proof.anchorCount ? `<details><summary>${zh ? '查看一手锚点' : 'Show highlights'}</summary><div class="proof-marks">${proof.anchors.slice(0, 60).map(a =>
      `<mark>${esc(source.slice(a.start, a.end))}</mark>`).join(' ')}${proof.anchorCount > 60 ? ' …' : ''}</div></details>` : ''}
    ${cues.length ? `<details><summary>${zh ? '只看论证与结构' : 'Review reasoning & structure'} (${cues.length})</summary><ol>${cues.slice(0, 30).map(c =>
      `<li><strong>${esc(c.matchedText ? c.label + (zh ? ` · 第 ${c.line} 行 · ` : ` · Line ${c.line} · `) + densityPreview(c.matchedText) + '…' : c.text)}</strong><br>${esc(c.suggestion)}</li>`).join('')}</ol>${cues.length > 30 ? '…' : ''}</details>` : ''}
    <a href="/guides/personal-voice${zh ? '-zh' : ''}/">${zh ? '如何保留个人观点' : 'How to keep your voice'} ↗</a>
  </section>`;
}
const stats = (value: number | undefined | null) => value == null ? '—' : +value.toFixed(2);
export function telemetry(audit: Audit | null, id?: string, source?: string, isPreview = false) {
  const native = audit?.nativeCadence;
  const units = native?.unit === 'han-character' ? 'Han characters' : native?.unit === 'japanese-character' ? 'Japanese characters' : 'words';
  const dimensions = [
    ['invisible', 'Invisible chars', audit?.counts.invisible, ''],
    ['vocabulary', 'AI clichés', audit?.counts.clichés, ''],
    ['punctuation', 'Dashes & punctuation', audit?.counts.punctuation, audit ? `${stats(audit.emDashesPer100Words)} em dashes / 100 ${units}` : ''],
    ['structural', 'Sentence rhythm', audit?.rhythm.variance, native && native.unit !== 'word' ? 'Character-count variance' : 'Word-count variance'],
  ] as const;
  const naturalness = audit?.naturalness ?? summarizeNaturalness({ directness: 0, rhythm: 0, specificity: 0, structure: 0, cleanliness: 0 }, false);
  const preset = registerPresets[audit?.register ?? 'general'];
  const showRhythmCue = audit?.matches.some(m => m.ruleId === 'uniform-rhythm') ?? false;
  const rhythm = audit && source ? native ? audit.rhythm
    : cadenceFromRhythm(source, { ...audit.rhythm, uniform: showRhythmCue }, audit.language, audit.register) : null;
  const suggestions = native && audit ? (showRhythmCue && audit.language !== 'en' ? [nativeCopy[audit.language].revise] : [])
    : rhythm && 'suggestions' in rhythm ? rhythm.suggestions as string[] : [];
  return `<aside class="tell-telemetry"${id ? ` id="${esc(id)}" tabindex="-1"` : ''} aria-label="Writing telemetry">
    <div class="tell-score"><div><h2>AI Tell Score</h2><p>${isPreview ? 'Source draft before cleanup.' : 'Observable writing cues and copy artifacts.'}</p></div><strong>${stats(audit?.score)}<small> / 100</small></strong></div>
    <meter class="tell-score-track" min="0" max="100" value="${audit?.score ?? 0}" aria-label="AI Tell Score"${audit ? '' : ' aria-hidden="true"'}></meter>
    <div class="tell-metrics">${dimensions.map(([category, label, value, sub]) => `<div class="tell-metric"><i class="tell-dot ${category}" aria-hidden="true"></i><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><b>${stats(value)}</b></div>`).join('')}</div>
    ${source && audit ? voicePanel(audit, source) : ''}
    ${source !== undefined ? `<section class="naturalness"><h3>Naturalness diagnostics</h3><dl>
      ${naturalness.map(item => `<div><dt title="${esc(item.tip)}">${item.label}</dt><dd>${stats(item.score)}</dd></div>`).join('')}
    </dl><p>Scale 0–100. Higher means fewer observed cues.</p></section>` : ''}
    ${source !== undefined ? `<div class="rhythm-diagnostics"><h3>Writing Rhythm Diagnostics</h3>
    ${native ? `<p>Burstiness CV ${stats(native.burstinessCv)}${native.bigrams ? ` · 2-gram diversity ${stats(native.bigrams.lexicalDiversity)} · 3-gram diversity ${stats(native.trigrams?.lexicalDiversity)}` : ''}</p>` : ''}
    ${suggestions.length ? `<ul>${suggestions.slice(0, 4).map(tip => `<li>${esc(tip)}</li>`).join('')}</ul>` :
      `<p>${!rhythm ? 'Add a draft to see rhythm suggestions.' : native?.status === 'insufficient_length' ? `Add more prose for stylometry (${native.minimumUnits} ${units} minimum).` : rhythm.sentenceCount < 3 ? 'Add three or more sentences to check for repetitive rhythm.' : 'No recurring rhythm cues in this draft.'}</p>`}</div>` : ''}
    <details class="tell-formula"><summary>How the score works</summary><p>The score describes surface cues and does not estimate authorship. Add 5 points per removable invisible character (up to 25), up to 40 for lexical cues (${preset.lexical} each), up to 15 for punctuation, and up to 20 for structural cues. The selected register adjusts structure weights. An overlapping phrase or dash already covered by a structural cue does not add points. ${native ? 'Native cadence uses variation relative to typical sentence length and requires a minimum amount of prose.' : 'Uniform rhythm means at least three sentences with a word-count variance of 2 or less.'}</p></details>
  </aside>`;
}

const priority: Record<Tell['category'], number> = { custom: -1, invisible: 0, punctuation: 1, structural: 2, vocabulary: 3, transition: 3, chinese: 3 };
const PREVIEW_LIMIT = 1500;
const CHAR_LIMIT = 24_000;

// The browser UI is English. Keep the original match and replacements for editing.
const chineseTellCopy: Record<string, Pick<Tell, 'label' | 'reason' | 'suggestion'>> = {
  'lexical-chinese': { label: 'Stock phrase', reason: 'This phrase can obscure the action or result.', suggestion: 'Name who did what, what changed, or what the reader needs to know.' },
  'zh-contrast': { label: 'Rhetorical reversal', reason: 'A paired reversal can bury the main claim.', suggestion: 'Lead with the claim. Keep the contrast when it corrects a misconception.' },
  'zh-escalation': { label: 'Repeated escalation', reason: 'Repeated “not only … but also” constructions can make paragraphs sound alike.', suggestion: 'State both facts directly and explain their relationship where needed.' },
  'zh-steps': { label: 'Formulaic steps', reason: 'Turning a claim into steps can obscure how the actions relate.', suggestion: 'Name each action and dependency. Use steps when order matters.' },
  'zh-essence': { label: 'Unsupported emphasis', reason: 'Calling something fundamental leaves the underlying cause unexplained.', suggestion: 'Name the cause or mechanism and cite details already in the draft.' },
  'zh-engagement': { label: 'Generic invitation to respond', reason: 'A stock invitation can dilute the actual question for readers.', suggestion: 'Ask a specific question when you need a response.' },
  'zh-four-character-stack': { label: 'Abstract phrase sequence', reason: 'A run of abstract expressions can hide the actions and results.', suggestion: 'Name an action, owner, or result supported by the draft.' },
  'zh-dense-dashes': { label: 'Dense em dashes', reason: 'Several dashes interrupt the same short passage.', suggestion: 'Keep the pauses that help readers follow the sentence.' },
  'zh-false-agency': { label: 'Unclear actor', reason: 'An abstract subject conceals who performs the action.', suggestion: 'Name the actor and use a specific verb.' },
  'zh-nominalization': { label: 'Nominalization', reason: 'An abstract noun lengthens an action that can be stated directly.', suggestion: 'State what someone needs to assess, analyze, improve, or implement.' },
};
function tellCopy(tell: Tell) {
  return chineseTellCopy[tell.ruleId ?? ''] ?? (tell.label === '中文破折号'
    ? { label: 'Chinese em dash', reason: 'Repeated dashes interrupt this passage.', suggestion: 'Keep the pauses that help readers follow the sentence.' }
    : tell);
}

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
    event(Math.min(tell.matchedText ? tell.start + densityPreview(tell.matchedText).length : tell.end, stop)).leave.push(id);
  }
  const active = new Set<number>();
  let pos = 0;
  let html = '';
  for (const [at, edges] of [...events].sort(([a], [b]) => a - b)) {
    const raw = esc(text.slice(pos, at));
    if (active.size && at > pos) {
      const ids = [...active].sort((a, b) => priority[matches[a].category] - priority[matches[b].category]);
      const tell = matches[ids[0]];
      const copy = tellCopy(tell);
      const label = tell.codePoint ? `[${copy.label} ${tell.codePoint}]` : raw;
      html += `<button type="button" class="tell-mark ${tell.category}" data-tell="${ids.join(',')}"${tell.ruleId ? ` data-rule="${esc(tell.ruleId)}"` : ''} aria-label="${esc(tell.codePoint ? label : `${copy.label}: ${text.slice(pos, at)}`)}">${label}</button>`;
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
      const copy = tellCopy(tell);
      const choices = source !== undefined ? replacementChoices(tell) :
        tell.replacement === undefined ? [] : [tell.replacement];
      const pills = choices.map((choice, index) => {
        actions.set(`${id}:${index}`, choice);
        const label = choice === '' ? (tell.category === 'invisible' ? 'Remove character' : 'Remove phrase') :
          choice === ' ' ? 'Use ordinary space' : /^\n+$/.test(choice) ? 'Normalize line break' : `Use ${esc(choice)}`;
        return `<button type="button" data-tell-replace="${id}" data-choice="${index}">${label}</button>`;
      });
      return `<div><strong>${esc(copy.label)}</strong> ${tell.category === 'custom' ? '<span class="custom-badge">Custom</span> ' : tell.category === 'structural' ? '<span class="tell-kind structural">Structural shell</span> ' : ['vocabulary', 'transition', 'chinese'].includes(tell.category) ? '<span class="tell-kind vocabulary">Lexical</span> ' : ''}<span class="tell-offset">Line ${tell.line}${tell.codePoint ? ` · ${tell.codePoint} · UTF-8 byte ${tell.byteOffset}` : ''}</span>
        <p>${esc(copy.suggestion.startsWith(copy.reason) ? '' : copy.reason)} ${esc(source === undefined || !pills.length ? copy.suggestion : '')}</p>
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
  <span><i class="tell-dot vocabulary" aria-hidden="true"></i>AI clichés</span><span><i class="tell-dot structural" aria-hidden="true"></i>Sentence patterns</span>
  <span><i class="tell-dot invisible" aria-hidden="true"></i>Invisible chars</span><span><i class="tell-dot punctuation" aria-hidden="true"></i>Dashes &amp; punctuation</span>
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
