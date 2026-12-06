import { zipSync, type Zippable } from 'fflate';
import { esc as escapeHtml } from './escape';
import { demoJpeg, demoPng } from './lib/image-demos';
import { inspectImageMetadata, parseGenerationParameters, stripImageMetadata, type StripMode } from './lib/image-metadata';

type Inspection = ReturnType<typeof inspectImageMetadata>;
type Cleaned = ReturnType<typeof stripImageMetadata>;
type ImageRow = {
  id: number;
  name: string;
  bytes: Uint8Array<ArrayBuffer>;
  inspection: Inspection;
  preview: string;
  cleaned?: Cleaned;
  issue?: string;
};

const studio = document.querySelector<HTMLElement>('[data-image-studio]')!;
const find = <T extends HTMLElement = HTMLElement>(selector: string) => studio.querySelector<T>(selector)!;
const files = find<HTMLInputElement>('[data-image-files]');
const browse = find<HTMLButtonElement>('[data-browse]');
const drop = find('[data-drop]');
const sampleButtons = [...studio.querySelectorAll<HTMLButtonElement>('[data-demo]')];
const workbench = find('[data-image-workbench]');
const status = find('[data-status]');
const inspector = find('[data-inspector]');
const queue = find<HTMLTableSectionElement>('[data-queue]');
const clean = find<HTMLButtonElement>('[data-clean]');
const zip = find<HTMLButtonElement>('[data-zip]');
const clear = find<HTMLButtonElement>('[data-clear]');
const keepIcc = find<HTMLInputElement>('[data-keep-icc]');
const promptDownload = studio.querySelector<HTMLButtonElement>('[data-prompt-download]');
const empty = studio.querySelector<HTMLElement>('[data-image-empty]');
const pngOnly = studio.hasAttribute('data-png-only');
const maxFileSize = 50_000_000;
const maxTotalSize = 250_000_000;
const formats = { PNG: { mime: 'image/png', suffix: 'png' }, JPEG: { mime: 'image/jpeg', suffix: 'jpg' }, WebP: { mime: 'image/webp', suffix: 'webp' } };
const modeNotes = {
  'ai-c2pa': 'Remove generation prompts, Content Credentials, AI-related XMP and JPEG comments. Keep camera EXIF and ICC.',
  gps: 'Erase EXIF GPS fields. Location written in captions or XMP may remain.',
  all: 'Remove EXIF, XMP, IPTC, Content Credentials, PNG text and comments. Removing EXIF can change the displayed rotation.',
};
const counts = new Intl.NumberFormat('en');
const rows: ImageRow[] = [];
let nextId = 0;
let activeId = 0;
let busy = false;

const selectedMode = () => find<HTMLInputElement>('input[name="image-mode"]:checked').value as StripMode;
const bytesLabel = (bytes: number) => `${counts.format(bytes)} B`;
const issueText = (error: unknown) => error instanceof Error ? error.message : 'The image could not be processed.';

function appendImage(name: string, bytes: Uint8Array<ArrayBuffer>) {
  if (rows.length >= 20) throw new Error('The queue holds up to 20 images.');
  if (bytes.length > maxFileSize || rows.reduce((total, row) => total + row.bytes.length, bytes.length) > maxTotalSize) {
    throw new Error('Choose files up to 50 MB each and 250 MB per batch.');
  }
  const inspection = inspectImageMetadata(bytes);
  if (pngOnly && inspection.format !== 'PNG') throw new Error('Choose a PNG for the prompt viewer.');
  const preview = URL.createObjectURL(new Blob([bytes], { type: formats[inspection.format].mime }));
  activeId = ++nextId;
  rows.push({ id: activeId, name, bytes, preview, inspection });
}

function updateControls() {
  workbench.hidden = rows.length === 0;
  if (empty) empty.hidden = rows.length > 0;
  find('[data-mode-note]').textContent = modeNotes[selectedMode()];
  find('[data-icc-option]').hidden = selectedMode() !== 'all';
  drop.setAttribute('aria-busy', String(busy));
  for (const button of [browse, clean, clear, ...sampleButtons]) button.disabled = busy;
  if (promptDownload) promptDownload.disabled = busy;
  zip.disabled = busy || !rows.some(row => row.cleaned);
}

async function addFiles(selection: FileList | File[]) {
  if (busy || !selection.length) return;
  busy = true;
  updateControls();
  status.textContent = 'Reading images locally…';
  const problems: string[] = [];
  let added = 0;
  try {
    for (const file of Array.from(selection).slice(0, 20)) {
      try {
        if (file.size > maxFileSize) throw new Error('This file exceeds 50 MB.');
        appendImage(file.name, new Uint8Array(await file.arrayBuffer()));
        added++;
      } catch (error) {
        problems.push(`${file.name}: ${issueText(error)}`);
      }
    }
    if (selection.length > 20) problems.push('Only the first 20 selected files were read.');
    status.textContent = [added ? `${added} ${added === 1 ? 'image' : 'images'} ready to inspect.` : '', ...problems].filter(Boolean).join(' ');
  } finally {
    busy = false;
    render();
  }
}

function detail(name: string, text: string, open = false) {
  return `<details class="image-detail"${open ? ' open' : ''}><summary>${escapeHtml(name)}</summary>
    <div><button type="button" data-copy aria-label="Copy ${escapeHtml(name)}">Copy</button><pre>${escapeHtml(text)}</pre></div></details>`;
}

function comfyPrompts(graph: Record<string, { inputs?: Record<string, unknown> }>) {
  const textFor = (link: unknown) => {
    if (!Array.isArray(link)) return '';
    const text = graph[String(link[0])]?.inputs?.text;
    return typeof text === 'string' ? text : '';
  };
  for (const node of Object.values(graph)) {
    const inputs = node?.inputs;
    if (!inputs) continue;
    const positive = textFor(inputs.positive), negative = textFor(inputs.negative);
    if (positive || negative) return { positive, negative };
  }
  return null;
}

function metadataDetails(inspection: Inspection) {
  let shownPrompt = false;
  return inspection.entries.map(entry => {
    if (entry.issue) return `<p class="image-meta-label">${escapeHtml(entry.name)} <span>${escapeHtml(entry.issue)}</span></p>`;
    if (entry.name.toLowerCase() === 'parameters' && entry.text) {
      const { positive, negative, settings } = parseGenerationParameters(entry.text);
      const expanded = !shownPrompt;
      shownPrompt = shownPrompt || Boolean(positive);
      const labels: Record<string, string> = { steps: 'Steps', sampler: 'Sampler', 'cfg scale': 'CFG', cfg: 'CFG', seed: 'Seed', model: 'Model' };
      const pills = Object.entries(settings).map(([key, value]) =>
        `<span class="image-pill"><strong>${labels[key]}</strong> ${escapeHtml(value)}</span>`).join('');
      return `${pills ? `<div class="image-pills">${pills}</div>` : ''}${positive ? detail('Positive prompt', positive, expanded) : ''}
        ${negative ? detail('Negative prompt', negative) : ''}${detail('Generation parameters', entry.text)}`;
    }
    if (!entry.text) return `<p class="image-meta-label">${escapeHtml(entry.name)} <span>${escapeHtml(entry.container)}</span></p>`;
    if (/^(prompt|workflow)$/i.test(entry.name)) {
      try {
        const parsed = JSON.parse(entry.text);
        const prompts = entry.name.toLowerCase() === 'prompt' && parsed && typeof parsed === 'object' ? comfyPrompts(parsed) : null;
        const extracted = !shownPrompt && prompts
          ? `${prompts.positive ? detail('Positive prompt', prompts.positive, true) : ''}${prompts.negative ? detail('Negative prompt', prompts.negative) : ''}` : '';
        shownPrompt = shownPrompt || Boolean(extracted);
        return extracted + detail(entry.name.toLowerCase() === 'workflow' ? 'ComfyUI workflow JSON' : 'ComfyUI prompt JSON', JSON.stringify(parsed, null, 2), pngOnly && !shownPrompt);
      } catch {
        // A plain-text prompt is also a valid metadata entry.
      }
    }
    return detail(entry.name, entry.text);
  }).join('');
}

function renderInspector() {
  const row = rows.find(row => row.id === activeId);
  if (!row) { inspector.replaceChildren(); return; }
  const { inspection } = row;
  find('[data-format]').textContent = `Original · ${inspection.format}`;
  inspector.innerHTML = `<div class="image-summary"><img src="${row.preview}" alt="Preview of ${escapeHtml(row.name)}">
    <div><h3>${escapeHtml(row.name)}</h3><p>${inspection.width} × ${inspection.height} px · ${bytesLabel(row.bytes.length)}</p></div></div>
    <div class="image-pills image-signals" aria-label="Detected image metadata signals">
      ${inspection.signals.map(signal => `<span class="image-pill" data-signal="${escapeHtml(signal)}">${escapeHtml(signal)}</span>`).join('') || '<span class="image-pill">No AI, C2PA or GPS signals found</span>'}
    </div>
    <div class="image-entry-list">${metadataDetails(inspection) || '<p>No supported metadata found in this image.</p>'}</div>`;
}

function renderQueue() {
  queue.innerHTML = rows.map(row => {
    const result = row.cleaned;
    const edited = result?.chunksEdited ? ` · ${result.chunksEdited} edited` : '';
    const output = result ? `<strong>${bytesLabel(result.bytesRemoved)} removed</strong>
      <span>${result.chunksStripped} stripped${edited} · 0% pixel recompression</span>
      ${result.removedTags.length ? `<span>${escapeHtml(result.removedTags.join(', '))}</span>` : ''}
      <button type="button" data-download="${row.id}" aria-label="Download clean copy of ${escapeHtml(row.name)}">Download</button>`
      : row.issue ? `<span>${escapeHtml(row.issue)}</span>` : '<span>Ready to clean</span>';
    return `<tr>
      <th scope="row"><button type="button" data-inspect="${row.id}" aria-pressed="${row.id === activeId}">${escapeHtml(row.name)}</button></th>
      <td>${bytesLabel(row.bytes.length)}${result ? ` → ${bytesLabel(result.bytes.length)}` : ''}</td><td>${output}</td>
    </tr>`;
  }).join('');
}

function render() {
  updateControls();
  renderInspector();
  renderQueue();
}

function invalidateResults() {
  for (const row of rows) { row.cleaned = undefined; row.issue = undefined; }
  status.textContent = '';
  updateControls();
  renderQueue();
}

function resultName(row: ImageRow) {
  const base = row.name.replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 135);
  return `${base || 'image'}-clean.${formats[row.inspection.format].suffix}`;
}

function download(bytes: Uint8Array, name: string, type: string) {
  const data = bytes.buffer instanceof ArrayBuffer
    ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength) : Uint8Array.from(bytes);
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function downloadRow(row: ImageRow, result: Cleaned) {
  download(result.bytes, resultName(row), formats[row.inspection.format].mime);
}

function cleanRow(row: ImageRow, mode: StripMode) {
  try {
    row.issue = undefined;
    return stripImageMetadata(row.bytes, mode, { keepIcc: keepIcc.checked });
  } catch (error) {
    row.issue = issueText(error);
    return undefined;
  }
}

browse.addEventListener('click', () => files.click());
files.addEventListener('change', () => {
  const selection = Array.from(files.files ?? []);
  files.value = '';
  void addFiles(selection);
});

for (const eventName of ['dragenter', 'dragover', 'dragleave', 'drop'] as const) {
  drop.addEventListener(eventName, event => {
    event.preventDefault();
    if (eventName === 'dragleave' && event.relatedTarget instanceof Node && drop.contains(event.relatedTarget)) return;
    drop.classList.toggle('is-dragging', eventName === 'dragenter' || eventName === 'dragover');
    if (eventName === 'drop' && event.dataTransfer) void addFiles(event.dataTransfer.files);
  });
}

for (const button of sampleButtons) {
  button.addEventListener('click', () => {
    try {
      const png = button.dataset.demo === 'png';
      appendImage(png ? 'Mountain dusk.png' : 'Valley light.jpg', png ? demoPng() : demoJpeg());
      status.textContent = 'Demo ready to inspect.';
      render();
    } catch (error) { status.textContent = issueText(error); }
  });
}

clear.addEventListener('click', () => {
  for (const row of rows) URL.revokeObjectURL(row.preview);
  rows.length = 0;
  status.textContent = 'Queue cleared.';
  render();
  browse.focus();
});

studio.querySelectorAll<HTMLInputElement>('input[name="image-mode"], [data-keep-icc]').forEach(input => {
  input.addEventListener('change', invalidateResults);
});

clean.addEventListener('click', () => {
  const mode = selectedMode();
  for (const row of rows) row.cleaned = cleanRow(row, mode);
  const count = rows.filter(row => row.cleaned).length;
  status.textContent = `${count} of ${rows.length} images ready to download.`;
  updateControls();
  renderQueue();
});

promptDownload?.addEventListener('click', () => {
  const row = rows.find(row => row.id === activeId);
  if (!row) return;
  const result = cleanRow(row, 'ai-c2pa');
  status.textContent = result ? `${bytesLabel(result.bytesRemoved)} removed · 0% pixel recompression.` : row.issue!;
  if (result) downloadRow(row, result);
});

queue.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!button) return;
  if (button.dataset.inspect) {
    activeId = Number(button.dataset.inspect);
    queue.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    renderInspector();
  }
  if (button.dataset.download) {
    const row = rows.find(row => row.id === Number(button.dataset.download));
    if (row?.cleaned) downloadRow(row, row.cleaned);
  }
});

inspector.addEventListener('click', async event => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-copy]');
  const text = target?.parentElement?.querySelector('pre')?.textContent;
  if (!target || !text) return;
  try {
    await navigator.clipboard.writeText(text);
    target.textContent = 'Copied';
  } catch {
    target.textContent = 'Copy unavailable';
  }
});

zip.addEventListener('click', () => {
  const archive: Zippable = Object.create(null);
  for (const row of rows) {
    if (!row.cleaned) continue;
    const name = resultName(row), extension = name.lastIndexOf('.');
    let unique = name, i = 2;
    while (unique in archive) unique = `${name.slice(0, extension)}-${i++}${name.slice(extension)}`;
    // The image payloads are already compressed. Store them directly in the archive.
    archive[unique] = [row.cleaned.bytes, { level: 0 }];
  }
  try {
    download(zipSync(archive), 'noaitell-clean-images.zip', 'application/zip');
  } catch (error) { status.textContent = issueText(error); }
});

updateControls();

const theme = document.querySelector<HTMLButtonElement>('[data-theme-toggle]')!;
document.documentElement.dataset.theme ??= 'light';
function updateThemeControl() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
  theme.setAttribute('aria-pressed', String(dark));
  theme.setAttribute('aria-label', label);
  theme.title = label;
}
theme.addEventListener('click', () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('noaitell:theme', root.dataset.theme); } catch { /* Theme remains active for this page. */ }
  updateThemeControl();
});
updateThemeControl();
