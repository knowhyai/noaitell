import { MCP_VERSIONS, mcpTools, runMcpTool } from './lib/mcp-tools';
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

for (const { definition } of mcpTools) select.add(new Option(definition.title, definition.name));
source.value = sample;

function selectedTool() {
  return mcpTools[select.selectedIndex];
}

function renderOption() {
  const { definition, option } = selectedTool();
  const label = document.createElement('label');
  label.htmlFor = 'mcp-option';
  const name = option.name.replace(/[A-Z]/g, char => ' ' + char.toLowerCase());
  label.textContent = name[0].toUpperCase() + name.slice(1);
  let control: HTMLInputElement | HTMLSelectElement;
  if (option.schema.type === 'boolean') {
    control = document.createElement('input');
    control.type = 'checkbox';
    control.checked = option.schema.default;
    label.className = 'check-option';
    label.prepend(control, ' ');
    optionSlot.replaceChildren(label);
  } else {
    control = document.createElement('select');
    const schema = option.schema;
    schema.enum.forEach(value => (control as HTMLSelectElement).add(new Option(value.replaceAll('-', ' '), value)));
    control.value = schema.default;
    optionSlot.replaceChildren(label, control);
  }
  control.id = 'mcp-option';
  control.title = option.description;
  desc.textContent = definition.description;
  status.textContent = '';
  output.textContent = 'Tool results appear here.';
}

function argumentsFor(text: string) {
  const control = optionSlot.querySelector<HTMLInputElement | HTMLSelectElement>('#mcp-option')!;
  return { text, [selectedTool().option.name]: control instanceof HTMLInputElement ? control.checked : control.value };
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
renderOption();
select.addEventListener('change', renderOption);
source.addEventListener('input', clearResult);
optionSlot.addEventListener('change', clearResult);
run.addEventListener('click', () => {
  try {
    const result = runMcpTool(selectedTool().definition.name, argumentsFor(source.value));
    show(result, 'Ran locally in your browser.');
  } catch (failure) {
    output.textContent = 'Tool results appear here.';
    status.textContent = failure instanceof Error ? failure.message : 'The tool could not run.';
  }
});
remote.addEventListener('click', async () => {
  if (pending) return;
  pending = true;
  for (const control of [select, source, remote, run, optionSlot.querySelector<HTMLInputElement | HTMLSelectElement>('#mcp-option')!]) control.disabled = true;
  try {
    status.textContent = 'Connecting with a built-in sample…';
    const init = await rpc('initialize', { protocolVersion: MCP_VERSIONS[0], capabilities: {}, clientInfo: { name: 'noaitell-inspector', version: '1.0.0' } }, 1);
    const protocol = init?.result?.protocolVersion;
    if (typeof protocol !== 'string') throw new Error(init?.error?.message ?? 'Endpoint did not negotiate a protocol.');
    await rpc('notifications/initialized', {}, undefined, protocol);
    const listed = await rpc('tools/list', {}, 2, protocol);
    const tools = listed?.result?.tools;
    const name = selectedTool().definition.name;
    if (!Array.isArray(tools) || !tools.some(tool => tool.name === name)) throw new Error('The endpoint did not list this tool.');
    const result = await rpc('tools/call', { name, arguments: argumentsFor(sample) }, 3, protocol);
    if (result?.error || result?.result?.isError) throw new Error(result.error?.message ?? 'The remote tool returned an error.');
    if (!result?.result) throw new Error('The endpoint returned no result.');
    show(result.result.structuredContent ?? result.result.content, `Endpoint verified · ${tools.length} tools · ${protocol} · Built-in sample only.`);
  } catch (failure) {
    output.textContent = 'Tool results appear here.';
    status.textContent = failure instanceof Error ? failure.message : 'Could not reach the endpoint.';
  } finally {
    pending = false;
    for (const control of [select, source, remote, run, optionSlot.querySelector<HTMLInputElement | HTMLSelectElement>('#mcp-option')!]) control.disabled = false;
  }
});

document.querySelectorAll<HTMLButtonElement>('[data-copy-setup]').forEach(button => {
  button.addEventListener('click', () => {
    const code = button.parentElement?.querySelector('code')?.textContent ?? '';
    void copyText(code, document.querySelector('[data-setup-status]'), 'Setup copied.');
  });
});
