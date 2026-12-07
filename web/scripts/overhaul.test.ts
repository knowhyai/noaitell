import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { expect, it } from 'vitest';
import { MCP_SERVER } from '../src/lib/mcp-tools';

const dist = new URL('../dist/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, dist), 'utf8');

it('validates the deployed server manifest against the official pinned MCP Registry schema', () => {
  const schema = JSON.parse(readFileSync(new URL('fixtures/mcp-server-2025-12-11.schema.json', import.meta.url), 'utf8'));
  const manifest = JSON.parse(read('server.json'));
  const ajv = new Ajv({ allErrors: true });
  // The official schema carries OpenAPI examples as annotations.
  ajv.addKeyword("example");
  addFormats(ajv);
  const validate = ajv.compile(schema);
  expect(validate(manifest), JSON.stringify(validate.errors)).toBe(true);
  expect(manifest).toMatchObject({
    $schema: schema.$id, ...MCP_SERVER, remotes: [{ type: 'streamable-http', url: 'https://noaitell.com/api/mcp' }],
  });
});

it('ships no cross-site brand references outside the NoAITell support mailbox and project repository', () => {
  const root = new URL(dist).pathname;
  const paths = readdirSync(root, { encoding: 'utf8', recursive: true });
  for (const path of paths.filter(path => /\.(?:html|js|css|svg|txt|xml|json)$/.test(path))) {
    const content = readFileSync(join(root, path), 'utf8')
      .replaceAll('noaitell@knowhy.net', '')
      // Exempt the exact installer command, which names this same repository.
      .replaceAll('npx skills add knowhyai/noaitell', '')
      .replace(/https:\/\/github\.com\/knowhyai\/noaitell(?:\/issues)?(?=")/g, '');
    expect(content, path).not.toMatch(/knowhy|uidesignmd|pixelartvfx/i);
  }
});

it('routes MCP through Pages Functions while retaining the Waffo include rule', () => {
  expect(JSON.parse(read('_routes.json'))).toEqual({ version: 1, include: ['/api/waffo/*', '/api/mcp'], exclude: [] });
  const html = read('mcp/index.html');
  expect(html).toContain('href="/server.json"');
  expect(html).toContain('https://noaitell.com/api/mcp');
  expect(read('index.html')).toContain('AI Text <em>Cleaner</em>');
});
