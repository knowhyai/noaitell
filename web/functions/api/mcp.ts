import { getMcpPrompt, InvalidArguments, isRecord, MCP_SERVER, MCP_VERSIONS, mcpPrompts, mcpTools, runMcpTool } from '../../src/lib/mcp-tools';

import { mcpResources, readMcpResource } from '../../src/lib/mcp-resources';

type Id = string | number | null;
type Version = typeof MCP_VERSIONS[number];
const supported = (version: unknown): version is Version => MCP_VERSIONS.some(value => value === version);
const BASE_HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const MAX_BODY = 192 * 1024;

const error = (id: Id, code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });
const ok = (id: Id, result: unknown) => ({ jsonrpc: '2.0', id, result });
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: BASE_HEADERS });
const empty = (status: number, headers?: Record<string, string>) => new Response(null, { status, headers: { ...BASE_HEADERS, ...headers } });

function dispatch(message: unknown, version: Version): ReturnType<typeof error> | ReturnType<typeof ok> | undefined {
  if (!isRecord(message) || message.jsonrpc !== '2.0') return error(null, -32600, 'Invalid Request');
  const hasId = Object.hasOwn(message, 'id');
  const id = typeof message.id === 'string' || (typeof message.id === 'number' && Number.isFinite(message.id)) ? message.id : null;
  if (typeof message.method !== 'string') {
    if (id !== null && (Object.hasOwn(message, 'result') !== Object.hasOwn(message, 'error'))) return;
    return error(null, -32600, 'Invalid Request');
  }
  if (hasId && id === null) return error(null, -32600, 'Invalid Request');
  if (message.params !== undefined && !isRecord(message.params)) return hasId ? error(id, -32602, 'Invalid params') : undefined;
  if (!hasId) return;
  const params = message.params ?? {};
  try {
    switch (message.method) {
      case 'initialize': {
        if (typeof params.protocolVersion !== 'string' || !isRecord(params.capabilities) ||
          !isRecord(params.clientInfo) || typeof params.clientInfo.name !== 'string' || typeof params.clientInfo.version !== 'string') {
          return error(id, -32602, 'Provide protocolVersion, capabilities, and clientInfo.');
        }
        return ok(id, {
          protocolVersion: supported(params.protocolVersion) ? params.protocolVersion : MCP_VERSIONS[0],
          capabilities: { tools: {}, resources: {}, prompts: {} }, serverInfo: MCP_SERVER,
          instructions: 'Deterministic text inspection and cleanup. Send only text you intend this endpoint to process.',
        });
      }
      case 'ping': return ok(id, {});
      case 'tools/list': return ok(id, { tools: mcpTools.map(tool => tool.definition) });
      case 'resources/list': return ok(id, { resources: mcpResources });
      case 'resources/templates/list': return ok(id, { resourceTemplates: [] });
      case 'resources/read': return ok(id, readMcpResource(params.uri));
      case 'prompts/list': return ok(id, { prompts: mcpPrompts });
      case 'prompts/get': return ok(id, getMcpPrompt(params.name, params.arguments));
      case 'tools/call': {
        if (typeof params.name !== 'string' || !mcpTools.some(tool => tool.definition.name === params.name)) {
          return error(id, -32602, 'Unknown tool.');
        }
        const result = runMcpTool(params.name, params.arguments);
        const content = [{ type: 'text', text: JSON.stringify(result) }];
        return ok(id, version >= '2025-06-18' ? { content, structuredContent: result } : { content });
      }
      default: return error(id, -32601, 'Method not found');
    }
  } catch (failure) {
    if (!(failure instanceof InvalidArguments)) return error(id, -32603, 'Internal error');
    if (message.method === 'tools/call') return ok(id, { content: [{ type: 'text', text: failure.message }], isError: true });
    return error(id, message.method === 'resources/read' ? -32002 : -32602, failure.message);
  }
}

class BodyTooLarge extends Error {}
async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > MAX_BODY) throw new BodyTooLarge();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Empty request body');
  let length = 0;
  let content = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY) throw new BodyTooLarge();
      content += decoder.decode(value, { stream: true });
    }
    return JSON.parse(content + decoder.decode());
  } finally {
    // Terminate a rejected upload without draining the rest of the request.
    await reader.cancel().catch(() => {});
  }
}

export async function onRequest({ request }: { request: Request }): Promise<Response> {
  const origin = request.headers.get('Origin');
  if (origin !== null && origin !== new URL(request.url).origin) return empty(403);
  const protocol = request.headers.get('MCP-Protocol-Version') ?? '2025-03-26';
  if (!supported(protocol)) return json(error(null, -32600, 'Unsupported MCP-Protocol-Version.'), 400);
  // Stateless HTTP responds with JSON, so there is no SSE listener or session to delete.
  if (request.method !== 'POST') return empty(405, { Allow: 'POST' });
  if (!/^application\/json\s*(?:;|$)/i.test(request.headers.get('Content-Type') ?? '')) {
    return json(error(null, -32600, 'Content-Type must be application/json.'), 415);
  }
  const accept = request.headers.get('Accept');
  if (accept && !accept.split(',').some(item => /^(?:application\/(?:json|\*)|\*\/\*)\s*(?:;|$)/i.test(item.trim()) && !/;\s*q\s*=\s*0(?:\.0*)?\s*(?:;|$)/.test(item))) {
    return json(error(null, -32600, 'Accept must allow application/json.'), 406);
  }
  let input: unknown;
  try { input = await readBody(request); }
  catch (failure) {
    return failure instanceof BodyTooLarge ? json(error(null, -32600, 'Request body is too large.'), 413)
      : json(error(null, -32700, 'Parse error'), 400);
  }
  if (Array.isArray(input)) {
    if (protocol >= '2025-06-18' || !input.length || input.length > 8) return json(error(null, -32600, 'Invalid Request'), 400);
    const responses = input.map(message => dispatch(message, protocol)).filter(response => response !== undefined);
    return responses.length ? json(responses) : empty(202);
  }
  const response = dispatch(input, protocol);
  return response ? json(response, 'error' in response && response.id === null ? 400 : 200) : empty(202);
}
