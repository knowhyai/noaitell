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
    jsonrpc: '2.0', id: 1, result: { protocolVersion: protocol, capabilities: { tools: {}, resources: {}, prompts: {} }, serverInfo: { name: 'com.noaitell/noaitell', version: '2.0.0' } },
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

it('lists twelve read-only tools with optional register and compatible original arguments', async () => {
  const response = await post(request('tools/list'), recent);
  const { result } = await response.json();
  expect(result.tools.map((tool: { name: string }) => tool.name)).toEqual([
    'audit_ai_tells', 'clean_invisible_chars', 'fix_em_dashes', 'strip_ai_markdown', 'generate_humanize_prompt',
    'rewrite_ai_tells', 'check_style_guide', 'analyze_readability_cadence', 'batch_audit_documents', 'build_editorial_prompt',
    'extract_voice_card', 'get_venue_editing_guide', 'clarify_cleanup_goal', 'audit_multilingual_text',
  ]);
  for (const tool of result.tools) {
    expect(tool.annotations).toEqual({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
    expect(tool.inputSchema).toMatchObject({ type: 'object', additionalProperties: false });
  }
  for (const tool of result.tools.filter((entry: { name: string }) => ['audit_ai_tells', 'build_editorial_prompt', 'rewrite_ai_tells'].includes(entry.name))) {
    const legacyRegisters = ['general', 'technical', 'editorial', 'social'];
    const added = tool.name === 'rewrite_ai_tells' ? [] : ['release-notes', 'pr-review', 'postmortem', 'fiction'];
    expect(tool.inputSchema.properties.register).toMatchObject({ enum: [...legacyRegisters, ...added], default: 'general' });
    expect(tool.inputSchema.required).toEqual(['text']);
  }
  for (const tool of result.tools.slice(0, 5)) {
    expect(tool.inputSchema.required).toEqual(['text']);
    expect(Object.keys(tool.inputSchema.properties)).toHaveLength(tool.name === 'audit_ai_tells' ? 6 : tool.name === 'generate_humanize_prompt' ? 3 : 2);
  }
  expect(result.tools.find((tool: { name: string }) => tool.name === 'build_editorial_prompt').inputSchema.properties.voiceSample)
    .toMatchObject({ type: 'string', maxLength: 12_000 });
});

it('uses the optional voice sample through HTTP and shares the technical review gates', async () => {
  const text = '// Increment counter\ncounter++;\n\nThis PR implements a comprehensive, robust, and scalable solution.';
  const voiceSample = 'I’ll wait. Our red pump ran for six minutes during the test.';
  const call = async (name: string, options = {}) => (await (await post(request('tools/call', { name,
    arguments: { text, register: 'technical', ...options } }), recent)).json()).result;
  const audit = (await call('audit_ai_tells')).structuredContent;
  expect(audit.matches.map((match: { ruleId: string }) => match.ruleId)).toEqual(expect.arrayContaining(['redundant-narrator-comment', 'pr-claims']));
  const { prompt } = (await call('build_editorial_prompt', { voiceSample })).structuredContent;
  expect(prompt).toContain('Voice Anchor');
  expect(prompt).toContain('Pass 2');
  expect(prompt).not.toContain(voiceSample);
  expect((await call('build_editorial_prompt')).structuredContent.prompt).not.toContain('Voice Anchor');
  expect((await call('build_editorial_prompt', { voiceSample: 7 })).isError).toBe(true);
  expect((await call('build_editorial_prompt', { voiceSample: 'a'.repeat(12_001) })).isError).toBe(true);
});

it('handles the Chinese editorial regression cases through the MCP endpoint', async () => {
  const text = ['1. 我们读过 v1.0 的记录。', '2. 组长说：“再核查一下 3.114。”随后抄写了结果——一切正常。',
    '| 版本 | 结果 |', '| --- | --- |', '不是速度，而是稳定。', '并非口号，而是记录。', '这不是标题，而是正文。',
    '并非广告，而是说明。', '换句话说，数据已经确认。遇到过类似问题吗？评论区聊聊你的看法！'].join('\n');
  const call = async (name: string, args: Record<string, unknown>) =>
    (await (await post(request('tools/call', { name, arguments: { locale: 'zh', ...args } }), recent)).json()).result.structuredContent;
  const audit = await call('audit_ai_tells', { text });
  expect(audit.counts).toMatchObject({ emDashes: 1, punctuation: 0 });
  expect(audit.rhythm.sentenceLengths).not.toContain(1);
  expect(audit.matches.map((match: { text: string }) => match.text)).toEqual(expect.arrayContaining([
    '不是速度，而是稳定', '遇到过类似问题吗？评论区聊聊你的看法！',
  ]));
  expect(audit.matches.some((match: { text: string }) => match.text === '换句话说')).toBe(false);
  const rewritten = await call('rewrite_ai_tells', { text });
  expect(rewritten.cleanedText).toContain('“再核查一下 3.114。”随后抄写了结果——一切正常。');
  const batch = await call('batch_audit_documents', { documents: [{ name: 'test', text: text + '\u200B' }] });
  expect(batch.documents[0].actionItems.length).toBeGreaterThan(0);
  for (const action of batch.documents[0].actionItems) expect(action).toMatch(/^\p{Script=Han}/u);
  const prompt = (await call('build_editorial_prompt', { text })).prompt.split('原稿（JSON 字符串）')[0];
  expect(prompt).toContain('第 5 行 "不是速度，而是稳定"');
  expect(prompt).toContain('第 6 行 "并非口号，而是记录"');
  expect(prompt).toContain('+1 处');
});

it('applies the requested register to the HTTP audit and prompt and rejects unknown registers', async () => {
  const text = '先停止服务，再更新配置。该框架全面赋能发布。';
  const call = async (name: string, register: string) =>
    (await (await post(request('tools/call', { name, arguments: { text, register } }), recent)).json()).result;
  const general = (await call('audit_ai_tells', 'general')).structuredContent;
  const technical = (await call('audit_ai_tells', 'technical')).structuredContent;
  expect(general.matches).toEqual(expect.arrayContaining([expect.objectContaining({ ruleId: 'zh-false-agency' })]));
  expect(technical.matches.some((match: { ruleId: string }) => match.ruleId === 'zh-false-agency')).toBe(false);
  expect(general.preservedNotes).toContain('保留表达实际次序的词语。');
  expect(technical.naturalness).toHaveLength(5);
  const prompt = (await call('build_editorial_prompt', 'technical')).structuredContent;
  expect(prompt).toMatchObject({ language: 'zh', register: 'technical', prompt: expect.stringContaining('第二轮') });
  expect((await call('build_editorial_prompt', 'unknown')).isError).toBe(true);
});

it.each([
  { name: 'audit_ai_tells', args: { text: '值得注意的是，方案可以赋能团队。', locale: 'zh' }, output: { counts: { clichés: 1, structural: 1 } } },
  { name: 'clean_invisible_chars', args: { text: '“hi”\u200B', normalizeQuotes: true }, output: { text: '"hi"', removedCount: 1 } },
  { name: 'fix_em_dashes', args: { text: 'The draft — incomplete — needs work.', replacement: 'parens' }, output: { text: 'The draft (incomplete) needs work.', changes: { dashes: 2 } } },
  { name: 'strip_ai_markdown', args: { text: '### Note\n\n**Read this** [1].', keepParagraphs: false }, output: { text: 'Note Read this.', changed: true } },
  { name: 'generate_humanize_prompt', args: { text: 'Here’s the catch.', tone: 'casual' }, output: { prompt: expect.stringContaining('casual tone'), matchCount: 2 } },
  { name: 'rewrite_ai_tells', args: { text: 'In today’s fast-paced world, leverage synergy\u200B.', customRules: [{ find: 'synergy', replace: 'teamwork' }] }, output: { cleanedText: 'Use teamwork.', afterScore: 0, removedInvisibleCount: 1 } },
  { name: 'check_style_guide', args: { text: '✅\nSynergy', rules: [{ find: 'synergy', replace: 'teamwork' }] }, output: { fixedText: '✅\nteamwork', matches: [{ line: 2, start: 2, end: 9, byteOffset: 4 }] } },
  { name: 'analyze_readability_cadence', args: { text: 'It runs each day. It posts each day. It works each day.' }, output: { uniform: true, burstiness: 0, repetitiveOpeners: [{ opener: 'it', count: 3 }] } },
  { name: 'batch_audit_documents', args: { documents: [{ name: 'Note', text: 'Synergy.' }, { name: 'Draft', text: 'Synergy\u200B and leverage.' }] }, output: { documents: [{ name: 'Draft' }, { name: 'Note' }], topClichés: [{ phrase: 'synergy', count: 2, documents: 2 }], totalInvisibleChars: 1 } },
  { name: 'build_editorial_prompt', args: { text: 'It might help.', mode: 'deep' }, output: { prompt: expect.stringContaining('Pass 3 — Fact-Conservation') } },
  { name: 'extract_voice_card', args: { samples: ['Hold on. Does it fit?'] }, output: { voiceCard: { sentenceCount: 2 }, banList: expect.any(Array) } },
  { name: 'get_venue_editing_guide', args: { venue: 'pr-review' }, output: { openingRule: expect.stringContaining('file:line') } },
])('runs $name via JSON-RPC and returns matching text and structured content', async ({ name, args, output }) => {
  const response = await post(request('tools/call', { name, arguments: args }), recent);
  expect(response.status).toBe(200);
  const { result } = await response.json();
  expect(result.structuredContent).toMatchObject(output);
  expect(JSON.parse(result.content[0].text)).toEqual(result.structuredContent);
});

it('lists five prompts and returns user messages with the requested source', async () => {
  const response = await post(request('prompts/list'), recent);
  const { result } = await response.json();
  expect(result.prompts.map((prompt: { name: string }) => prompt.name)).toEqual(['audit-and-humanize', 'strip-ai-artifacts', 'clean-chinese-article', 'polish-executive-email', 'enforce-style-guide']);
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

it('lists and reads the four native resources with matching content metadata', async () => {
  const { result: { resources } } = await (await post(request('resources/list'), recent)).json();
  expect(resources.map(({ uri }: { uri: string }) => uri)).toEqual([
    'noaitell://lexicon/en', 'noaitell://lexicon/zh', 'noaitell://presets/style-guides', 'noaitell://rules/scoring',
  ]);
  for (const { uri, mimeType } of resources) {
    const { result: { contents } } = await (await post(request('resources/read', { uri }), recent)).json();
    expect(contents).toEqual([{ uri, mimeType, text: expect.any(String) }]);
    if (mimeType === 'application/json') expect(JSON.parse(contents[0].text).length).toBeGreaterThan(0);
    else expect(contents[0].text).toContain('# AI Tell Score');
  }
  expect(await (await post(request('resources/templates/list'), recent)).json()).toMatchObject({ result: { resourceTemplates: [] } });
  expect(await (await post(request('resources/read', { uri: 'noaitell://unknown' }), recent)).json()).toMatchObject({ error: { code: -32002 } });
});

it('validates nested rules, document batches and optional tool settings', async () => {
  const cases = [
    ['rewrite_ai_tells', { text: 'hi', locale: false }],
    ['rewrite_ai_tells', { text: 'hi', customRules: [{ find: 'hi' }] }],
    ['check_style_guide', { text: 'hi', rules: [{ find: '   ' }] }],
    ['check_style_guide', { text: 'hi', rules: [{ find: 'hi', other: 'extra' }] }],
    ['batch_audit_documents', { documents: [{ text: 'missing name' }] }],
    ['batch_audit_documents', { documents: Array(11).fill({ name: 'x', text: 'hi' }) }],
    ['batch_audit_documents', { documents: [{ name: 'draft', text: 'x'.repeat(24_001) }] }],
  ];
  for (const [name, arguments_] of cases) {
    const response = await post(request('tools/call', { name, arguments: arguments_ }), recent);
    expect(await response.json()).toMatchObject({ result: { isError: true } });
  }
});

it('serves read-only discovery and multilingual spans over HTTP', async () => {
  const call = async (name: string, args?: Record<string, unknown>) =>
    (await (await post(request('tools/call', { name, arguments: args }), recent)).json()).result;
  expect((await call('clarify_cleanup_goal')).structuredContent).toMatchObject({
    missing: ['contentType', 'language', 'intensity'], route: { tool: 'rewrite_ai_tells' },
  });
  expect((await call('audit_multilingual_text', { text: 'まとめると、窓口は七時まで開いています。' })).structuredContent).toMatchObject({
    language: 'ja', cadence: { unit: 'japanese-character' },
    matches: [expect.objectContaining({ text: 'まとめると', start: 0, end: 5, byteOffset: 0, line: 1, rewriteOptions: [''] })],
  });
  expect((await call('audit_multilingual_text', { text: 'A draft', language: 'it' })).isError).toBe(true);
});

it('maps editorial mode aliases and explains conflicting intensity on multilingual calls', async () => {
  const call = async (args: Record<string, string>) => (await (await post(request('tools/call', {
    name: 'audit_multilingual_text', arguments: { text: '看似合理实则错误。', ...args },
  }), recent)).json()).result;
  expect((await call({ mode: 'deep' })).structuredContent).toEqual((await call({ intensity: 'deep' })).structuredContent);
  expect((await call({ mode: 'safe' })).structuredContent.intensity).toBe('balanced');
  expect((await call({ mode: 'deep', intensity: 'hard' })).content[0].text).toContain('Conflicting mode and intensity');
  expect((await call({ mode: 'strong' })).content[0].text).toContain('Invalid mode');
});
