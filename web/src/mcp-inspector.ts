import './editorial-workbench.css';
import { bindCleanupGuide } from './cleanup-guide';
import { contentLabels, intensityLabels, languageLabels } from './lib/cleanup-goal';
import { MCP_SERVER, MCP_VERSIONS, mcpTools, runMcpTool } from './lib/mcp-tools';
import { auditSamples, copyText } from './tell-workbench';

const root = document.querySelector<HTMLElement>('[data-mcp-inspector]')!;
const select = root.querySelector<HTMLSelectElement>('#mcp-tool')!;
const source = root.querySelector<HTMLTextAreaElement>('#mcp-text')!;
const optionSlot = root.querySelector<HTMLElement>('[data-mcp-option]')!;
const desc = root.querySelector<HTMLElement>('[data-mcp-description]')!;
const status = root.querySelector<HTMLElement>('[data-mcp-status]')!;
const output = root.querySelector<HTMLElement>('[data-mcp-result]')!;
const run = root.querySelector<HTMLButtonElement>('[data-mcp-run]')!;
const remote = root.querySelector<HTMLButtonElement>('[data-mcp-remote]')!;
const sample = auditSamples[0].text;
let pending = false;

const groups = [...root.querySelectorAll<HTMLButtonElement>('[data-mcp-group]')];
const sourceLabel = root.querySelector<HTMLLabelElement>('[for="mcp-text"]')!;
const sampleRules = [{ find: 'tapestry', replace: 'mix' }];
const sampleDocuments = [{ name: 'Blog draft', text: sample }, { name: 'Short note', text: 'We posted the draft on Monday.' }];
const sampleVoice = ['I checked twice. Then I sent the log. The trace stopped at the same gate both times.'];
const drafts = { text: sample, documents: JSON.stringify(sampleDocuments, null, 2), samples: JSON.stringify(sampleVoice, null, 2) };
const sourceLabels = { text: 'Source text', documents: 'Documents (JSON)', samples: 'Author excerpts (JSON array)' };
let sourceKind: keyof typeof drafts | undefined = 'text';

function selectedTool() {
  return mcpTools.find(tool => tool.definition.name === select.value)!;
}

function renderGroup(group: string) {
  groups.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mcpGroup === group)));
  select.replaceChildren(...mcpTools.filter(tool => tool.group === group).map(({ definition }) => new Option(definition.title, definition.name)));
  renderOption();
}

const labels: Record<string, string> = {
  language: 'Native language', contentType: 'Content type', intensity: 'Cleanup intensity',
  locale: 'Language', register: 'Register', stripMarkdown: 'Strip Markdown', emDashReplacement: 'Em dash replacement',
  customRules: 'Custom rules (JSON, optional)', rules: 'Style rules (JSON)', caseSensitive: 'Case sensitive',
  normalizeQuotes: 'Normalize quotes', keepParagraphs: 'Keep paragraphs', tone: 'Tone', replacement: 'Replacement',
  voiceSample: 'Writing sample (optional)', extraBans: 'Extra banned phrases (optional JSON array)',
  maxEdits: 'Maximum edits in Deep mode (optional)', zhVariant: 'Chinese variant', mode: 'Mode', venue: 'Venue',
};

function renderOption() {
  const { definition } = selectedTool();
  sourceKind = (Object.keys(drafts) as (keyof typeof drafts)[]).find(kind => Object.hasOwn(definition.inputSchema.properties, kind));
  source.hidden = sourceLabel.hidden = !sourceKind;
  source.style.display = sourceLabel.style.display = sourceKind ? '' : 'none';
  if (sourceKind) {
    sourceLabel.textContent = sourceLabels[sourceKind];
    source.value = drafts[sourceKind];
  }
  optionSlot.replaceChildren();
  for (const [name, schema] of Object.entries(definition.inputSchema.properties)) {
    if (name === sourceKind) continue;
    const label = document.createElement('label');
    label.textContent = labels[name] ?? name;
    let control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (schema.type === 'boolean') {
      control = document.createElement('input');
      control.type = 'checkbox';
      control.checked = schema.default ?? false;
      label.className = 'check-option';
      label.prepend(control, ' ');
    } else if (schema.type === 'string' && schema.enum) {
      const field = document.createElement('select');
      const choices: Record<string, Record<string, string>> = { language: languageLabels, contentType: contentLabels, intensity: intensityLabels };
      if (!schema.default && !definition.inputSchema.required.includes(name)) field.add(new Option('Use default', ''));
      schema.enum.forEach(value => field.add(new Option(choices[name]?.[value] ?? value.replaceAll('-', ' '), value)));
      field.value = schema.default ?? field.options[0].value;
      control = field;
    } else if (schema.type === 'integer') {
      const field = document.createElement('input');
      field.type = 'number';
      field.min = String(schema.minimum);
      field.max = String(schema.maximum);
      control = field;
    } else {
      const field = document.createElement('textarea');
      field.rows = 3;
      field.spellcheck = false;
      if (schema.type === 'string') {
        if (schema.maxLength) field.maxLength = schema.maxLength;
      } else {
        field.placeholder = JSON.stringify(name === 'extraBans' ? ['stock phrase'] : sampleRules);
        if (name === 'rules') field.value = JSON.stringify(sampleRules);
      }
      control = field;
    }
    control.id = `mcp-option-${name}`;
    label.htmlFor = control.id;
    control.dataset.argument = name;
    if (schema.description) control.title = schema.description;
    const row = document.createElement('div');
    row.append(label);
    if (!label.contains(control)) row.append(control);
    optionSlot.append(row);
  }
  desc.textContent = definition.description;
  clearResult();
}

function argumentsForSample() {
  switch (selectedTool().definition.name) {
    case 'clarify_cleanup_goal': return {};
    case 'batch_audit_documents': return { documents: sampleDocuments };
    case 'extract_voice_card': return { samples: sampleVoice };
    case 'get_venue_editing_guide': return { venue: 'pr-review' };
    case 'check_style_guide': return { text: sample, rules: sampleRules };
    default: return { text: sample };
  }
}

function localArguments() {
  const { properties } = selectedTool().definition.inputSchema;
  const args: Record<string, unknown> = sourceKind
    ? { [sourceKind]: sourceKind === 'text' ? source.value : parseJson(source.value, sourceLabels[sourceKind]) } : {};
  for (const control of optionSlot.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-argument]')) {
    const name = control.dataset.argument!;
    if (control instanceof HTMLTextAreaElement) {
      if (control.value.trim()) args[name] = properties[name].type === 'string' ? control.value : parseJson(control.value, labels[name]);
    } else if (control instanceof HTMLInputElement && control.type === 'number') {
      if (control.value) args[name] = control.valueAsNumber;
    } else if (!(control instanceof HTMLSelectElement) || control.value) {
      args[name] = control instanceof HTMLInputElement ? control.checked : control.value;
    }
  }
  return args;
}

function parseJson(value: string, label: string): unknown {
  try { return JSON.parse(value); }
  catch { throw new Error(`${label}: enter a valid JSON array.`); }
}

function setDisabled(disabled: boolean) {
  for (const control of [select, source, remote, run, ...groups,
    ...optionSlot.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-argument]')]) control.disabled = disabled;
}

async function rpc(method: string, params: Record<string, unknown> = {}, id: number | undefined = undefined, protocol?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (protocol) headers['MCP-Protocol-Version'] = protocol;
  const response = await fetch('/api/mcp', {
    method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method, params, id }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Endpoint returned HTTP ${response.status}.`);
  // Consume the response body for every request, including the 202 acknowledgement.
  const body = await response.text();
  if (id === undefined) return;
  return JSON.parse(body) as { error?: { message: string }; result?: Record<string, unknown> };
}

function show(result: unknown, message: string) {
  output.textContent = JSON.stringify(result, null, 2);
  status.textContent = message;
}
function clearResult() { output.textContent = 'Tool results appear here.'; status.textContent = ''; }
source.value = sample;
renderGroup('audit');
const guideSlot = document.querySelector<HTMLElement>('[data-cleanup-guide]');
if (guideSlot) bindCleanupGuide(guideSlot, {}, plan => {
  if (plan.route.input === 'local image') { window.location.assign(plan.route.href); return; }
  const tool = mcpTools.find(({ definition }) => definition.name === plan.route.tool);
  if (!tool) return;
  renderGroup(tool.group);
  select.value = tool.definition.name;
  renderOption();
  for (const [key, value] of Object.entries(plan.route.arguments)) {
    const field = optionSlot.querySelector<HTMLSelectElement>(`[data-argument="${key}"]`);
    if (field) field.value = value;
  }
  status.textContent = 'Settings applied. Run locally when your draft is ready.';
  select.focus();
});
groups.forEach(button => button.onclick = () => renderGroup(button.dataset.mcpGroup!));
select.addEventListener('change', renderOption);
source.addEventListener('input', () => { if (sourceKind) drafts[sourceKind] = source.value; clearResult(); });
optionSlot.addEventListener('input', clearResult);
run.addEventListener('click', () => {
  try {
    const result = runMcpTool(selectedTool().definition.name, localArguments());
    show(result, 'Ran locally in your browser.');
  } catch (failure) {
    output.textContent = 'Tool results appear here.';
    status.textContent = failure instanceof Error ? failure.message : 'The tool could not run.';
  }
});
remote.addEventListener('click', async () => {
  if (pending) return;
  pending = true;
  setDisabled(true);
  try {
    status.textContent = 'Connecting with a built-in sample…';
    const init = await rpc('initialize', { protocolVersion: MCP_VERSIONS[0], capabilities: {}, clientInfo: { name: 'noaitell-inspector', version: MCP_SERVER.version } }, 1);
    const protocol = init?.result?.protocolVersion;
    if (typeof protocol !== 'string') throw new Error(init?.error?.message ?? 'Endpoint did not negotiate a protocol.');
    await rpc('notifications/initialized', {}, undefined, protocol);
    const listed = await rpc('tools/list', {}, 2, protocol);
    const tools = listed?.result?.tools;
    const name = selectedTool().definition.name;
    if (!Array.isArray(tools) || !tools.some(tool => tool.name === name)) throw new Error('The endpoint did not list this tool.');
    const result = await rpc('tools/call', { name, arguments: argumentsForSample() }, 3, protocol);
    if (result?.error || result?.result?.isError) throw new Error(result.error?.message ?? 'The remote tool returned an error.');
    if (!result?.result) throw new Error('The endpoint returned no result.');
    show(result.result.structuredContent ?? result.result.content, `Endpoint verified · ${tools.length} tools · ${protocol} · Built-in sample only.`);
  } catch (failure) {
    output.textContent = 'Tool results appear here.';
    status.textContent = failure instanceof Error ? failure.message : 'Could not reach the endpoint.';
  } finally {
    pending = false;
    setDisabled(false);
  }
});

document.querySelectorAll<HTMLButtonElement>('[data-copy-setup]').forEach(button => {
  button.addEventListener('click', () => {
    const code = button.parentElement?.querySelector('code')?.textContent ?? '';
    void copyText(code, document.querySelector('[data-setup-status]'), 'Setup copied.');
  });
});
