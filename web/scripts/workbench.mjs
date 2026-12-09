const instant = {
  'invisible-character-remover': ['Unicode microscope', 'Inspect exact code points then strip unwanted characters.'],
  'remove-em-dashes': ['Punctuation fixer', 'Choose how to replace dashes, then compare the result.'],
  'ai-tell-checker': ['Writing cue auditor', 'Filter the highlighted cues and review them in context.'],
  'markdown-cleaner': ['Markdown to plain text', 'Remove Markdown and citation markers before pasting into a document.'],
};

export const instantType = slug => Object.hasOwn(instant, slug) ? slug : '';
export function instantMarkup(slug, sourceId = 'instant-source') {
  const [label, description] = instant[slug];
  return `<section class="instant-tool" data-instant="${slug}" data-clarity-mask="true" aria-label="${label}">
    <header class="instant-head"><div><h2>${label}</h2><p>${description}</p></div><button type="button" data-instant-sample>Try a sample</button></header>
    <div class="instant-grid"><div class="instant-input"><label for="${sourceId}">Source text</label>
      <textarea id="${sourceId}" placeholder="Paste or type your text…"></textarea><div data-instant-options></div>
      <div class="instant-footer"><div data-instant-actions></div><p role="status" data-instant-status>Processed in your browser.</p></div></div>
    <div class="instant-result"><div class="instant-output-label" data-instant-label>Inspection</div><div data-instant-output><p class="muted">Paste text to begin.</p></div></div></div>
    </section>`;
}

const url = 'https://noaitell.com/api/mcp';
const clients = [
  ['Claude Code', 'Terminal', `claude mcp add --transport http noaitell ${url}`],
  ['Codex CLI', 'Terminal', `codex mcp add noaitell --url ${url}`],
  ['Cursor', '.cursor/mcp.json', `{"mcpServers":{"noaitell":{"url":"${url}"}}}`],
  ['Windsurf', '~/.codeium/windsurf/mcp_config.json', `{"mcpServers":{"noaitell":{"serverUrl":"${url}"}}}`],
  ['VS Code', 'Terminal', `code --add-mcp '{"name":"noaitell","type":"http","url":"${url}"}'`],
];
export function mcpMarkup() {
  return `<section class="mcp-grid" aria-label="MCP setup and inspector">
    <div class="instant-tool mcp-inspector" data-mcp-inspector data-clarity-mask="true">
      <header class="instant-head"><div><h2>Tool inspector</h2><p>Run each tool locally. Test the remote connection with a built-in sample.</p></div></header>
      <div class="mcp-group-switch" role="group" aria-label="Tool group">
        <button type="button" data-mcp-group="audit" aria-pressed="true">Audit &amp; Inspect</button>
        <button type="button" data-mcp-group="rewrite" aria-pressed="false">Rewrite &amp; Batch</button>
      </div>
      <div data-cleanup-guide></div>
      <div class="mcp-inputs"><label for="mcp-tool">Tool</label><select id="mcp-tool"></select><div data-mcp-option></div>
      <label for="mcp-text">Source text</label><textarea id="mcp-text"></textarea>
      <p class="muted" data-mcp-description></p><div class="mcp-actions"><button type="button" class="primary" data-mcp-run>Run locally</button>
      <button type="button" data-mcp-remote>Test endpoint with a sample</button></div></div>
      <p role="status" data-mcp-status></p><pre class="mcp-result" data-mcp-result aria-label="JSON result" tabindex="0">Tool results appear here.</pre>
    </div>
    <section class="instant-tool mcp-setup" aria-label="Client configuration">
      <header class="instant-head"><div><h2>Connect your editor</h2><p>Streamable HTTP · Public endpoint</p></div></header>
      <div class="mcp-endpoint"><code>${url}</code><a href="/server.json">Server manifest</a></div>
      ${clients.map(([name, destination, command], index) => `<details class="mcp-client" ${index === 0 ? 'open' : ''}><summary>${name}<span>${destination}</span></summary>
        <div><code>${command}</code><button type="button" data-copy-setup>Copy</button></div></details>`).join('')}
      <p role="status" data-setup-status></p>
      <p class="mcp-privacy">Remote tool calls send the supplied text to this endpoint for processing. The server runs deterministic TypeScript without an LLM or draft storage. Client trust and approval settings still apply.</p>
      <section class="mcp-reference" aria-label="Native MCP features">
        <h3>Native resources &amp; 5 slash prompts</h3>
        <details open><summary>Resources</summary><ul>
          <li><code>noaitell://lexicon/en</code></li><li><code>noaitell://lexicon/zh</code></li>
          <li><code>noaitell://presets/style-guides</code></li><li><code>noaitell://rules/scoring</code></li>
        </ul></details>
        <details><summary>Slash prompts</summary><ul>
          <li><code>audit-and-humanize</code></li><li><code>strip-ai-artifacts</code></li>
          <li><code>clean-chinese-article</code></li><li><code>polish-executive-email</code></li>
          <li><code>enforce-style-guide</code></li>
        </ul></details>
      </section>
    </section></section>`;
}
