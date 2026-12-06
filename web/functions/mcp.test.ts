import { expect, it } from 'vitest';
import { onRequest } from './api/mcp';
import { MCP_VERSIONS } from '../src/lib/mcp-tools';

const endpoint = 'https://noaitell.com/api/mcp';
const post = (data: unknown, headers: Record<string, string> = {}) => onRequest({
  request: new Request(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
    body: JSON.stringify(data),
  }),
});
const request = (method: string, params = {}, id: number | string = 1) => ({ jsonrpc: '2.0', id, method, params });
const recent = { 'MCP-Protocol-Version': MCP_VERSIONS[0] };

it.each(MCP_VERSIONS)('negotiates %s and serves ready and tool calls', async protocol => {
  const initialized = await post(request('initialize', { protocolVersion: protocol, capabilities: {}, clientInfo: { name: 'test', version: '1' } }));
  expect(initialized.status).toBe(200);
  expect(initialized.headers.get('cache-control')).toBe('no-store');
  expect(initialized.headers.has('mcp-session-id')).toBe(false);
  expect(await initialized.json()).toMatchObject({
    jsonrpc: '2.0', id: 1, result: { protocolVersion: protocol, capabilities: { tools: {}, prompts: {} }, serverInfo: { name: 'com.noaitell/noaitell' } },
  });
  const version = { 'MCP-Protocol-Version': protocol };
  const notification = await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, version);
  expect(notification.status).toBe(202);
  expect(await notification.text()).toBe('');
  const called = await post(request('tools/call', { name: 'audit_ai_tells', arguments: { text: 'delve into this' } }, 'draft'), version);
  const body = await called.json();
  expect(body.id).toBe('draft');
  expect(JSON.parse(body.result.content[0].text)).toMatchObject({ counts: { clichés: 1 } });
  expect(Object.hasOwn(body.result, 'structuredContent')).toBe(protocol >= '2025-06-18');
});

it('lists exactly five read-only tools with one required text argument and a validated optional setting', async () => {
  const response = await post(request('tools/list'), recent);
  const { result } = await response.json();
  expect(result.tools.map((tool: { name: string }) => tool.name)).toEqual([
    'audit_ai_tells', 'clean_invisible_chars', 'fix_em_dashes', 'strip_ai_markdown', 'generate_humanize_prompt',
  ]);
  for (const tool of result.tools) {
    expect(tool.annotations).toEqual({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
    expect(tool.inputSchema).toMatchObject({ type: 'object', required: ['text'], additionalProperties: false });
    expect(Object.keys(tool.inputSchema.properties)).toHaveLength(2);
  }
});

it.each([
  { name: 'audit_ai_tells', args: { text: '值得注意的是，方案可以赋能团队。', locale: 'zh' }, output: { counts: { clichés: 2 } } },
  { name: 'clean_invisible_chars', args: { text: '“hi”\u200B', normalizeQuotes: true }, output: { text: '"hi"', removedCount: 1 } },
  { name: 'fix_em_dashes', args: { text: 'The draft — incomplete — needs work.', replacement: 'parens' }, output: { text: 'The draft (incomplete) needs work.', changes: { dashes: 2 } } },
  { name: 'strip_ai_markdown', args: { text: '### Note\n\n**Read this** [1].', keepParagraphs: false }, output: { text: 'Note Read this.', changed: true } },
  { name: 'generate_humanize_prompt', args: { text: 'Here’s the catch.', tone: 'casual' }, output: { prompt: expect.stringContaining('casual tone'), matchCount: 2 } },
])('runs $name via JSON-RPC and returns matching text and structured content', async ({ name, args, output }) => {
  const response = await post(request('tools/call', { name, arguments: args }), recent);
  expect(response.status).toBe(200);
  const { result } = await response.json();
  expect(result.structuredContent).toMatchObject(output);
  expect(JSON.parse(result.content[0].text)).toEqual(result.structuredContent);
});

it('lists both prompts and returns user messages with the requested source', async () => {
  const response = await post(request('prompts/list'), recent);
  const { result } = await response.json();
  expect(result.prompts.map((prompt: { name: string }) => prompt.name)).toEqual(['audit-and-humanize', 'strip-ai-artifacts']);
  for (const prompt of result.prompts) {
    const response = await post(request('prompts/get', { name: prompt.name, arguments: { text: 'delve — hi' } }), recent);
    expect(await response.json()).toMatchObject({ result: { messages: [{ role: 'user', content: { type: 'text', text: expect.stringContaining('delve — hi') } }] } });
  }
});

it('answers ping, proposes the newest version on negotiation, and rejects unknown versions in HTTP headers', async () => {
  const response = await post(request('initialize', { protocolVersion: '1900-01-01', capabilities: {}, clientInfo: { name: 'test', version: '1' } }));
  expect(await response.json()).toMatchObject({ result: { protocolVersion: MCP_VERSIONS[0] } });
  expect((await post(request('ping'), { 'MCP-Protocol-Version': '1900-01-01' })).status).toBe(400);
  expect(await (await post(request('ping'), recent)).json()).toMatchObject({ result: {} });
});

it('uses stateless HTTP, rejects foreign origins, and negotiates JSON content types', async () => {
  expect((await post(request('ping'), { Origin: 'https://other.example' })).status).toBe(403);
  expect((await post(request('ping'), { Origin: 'https://noaitell.com' })).status).toBe(200);
  expect((await post(request('ping'), { Accept: 'text/event-stream' })).status).toBe(406);
  expect((await post(request('ping'), { 'Content-Type': 'text/plain' })).status).toBe(415);
  for (const method of ['GET', 'DELETE']) {
    const response = await onRequest({ request: new Request(endpoint, { method }) });
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('POST');
  }
});

it('bounds requests, rejects malformed JSON and returns meaningful JSON-RPC failures', async () => {
  const failed = await onRequest({ request: new Request(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }) });
  expect(failed.status).toBe(400);
  expect(await failed.json()).toMatchObject({ error: { code: -32700 } });
  expect((await post(request('tools/call', { name: 'audit_ai_tells', arguments: { text: 'a'.repeat(200_000) } }))).status).toBe(413);
  const unknown = await post(request('does/not/exist'));
  expect(await unknown.json()).toMatchObject({ error: { code: -32601 } });
  for (const arguments_ of [{ text: 123 }, { text: 'ok', locale: 'invalid' }, { text: 'a'.repeat(24_001) }, { text: 'ok', extra: true }]) {
    const response = await post(request('tools/call', { name: 'audit_ai_tells', arguments: arguments_ }), recent);
    expect(await response.json()).toMatchObject({ result: { isError: true } });
  }
});

it('supports legacy batches and rejects batching after removal from the protocol', async () => {
  const batch = [{ jsonrpc: '2.0', method: 'notifications/initialized' }, request('ping')];
  expect(await (await post(batch)).json()).toEqual([{ jsonrpc: '2.0', id: 1, result: {} }]);
  expect((await post(batch, recent)).status).toBe(400);
});
