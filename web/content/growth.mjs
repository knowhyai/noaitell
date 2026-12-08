const install = 'npx skills add knowhyai/noaitell';
const endpoint = 'https://noaitell.com/api/mcp';
const remote = 'The hosted MCP processes the text you explicitly send. Use the local skill or browser workbench for private drafts.';
const scope = 'These are editorial checks for content you own or have permission to edit. Keep required attribution and disclosures.';
const request = 'Audit this excerpt for repeated sentence openings and invisible copy artifacts. Return the matching text and explain each suggested edit.';
const escape = value => String(value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);

function snippet(label, code) {
  return `<div class="growth-code"><div><strong>${escape(label)}</strong><button type="button" data-copy-snippet aria-label="Copy ${escape(label)}">Copy</button></div><pre><code>${escape(code)}</code></pre><p data-copy-result role="status"></p></div>`;
}
const note = (title, body) => `<aside class="growth-note"><strong>${title}</strong><p>${body}</p></aside>`;
const section = (title, body) => `<section class="growth-section"><h2>${title}</h2>${body}</section>`;
const json = value => JSON.stringify(value, null, 2);
const config = key => json({ [key]: { noaitell: { type: 'http', url: endpoint } } });
const agentSkill = client => snippet(`${client} skill install`, install) +
  '<p>Choose this agent in the installer, then open a new session. Installation fetches the skill. The bundled Node.js 18+ audit script reads and processes files locally.</p>';
const browser = '<a class="primary" href="/#dropzone">Open the local file cleaner</a>';
const inspector = '<a class="primary" href="/mcp/">Open the 12-tool MCP inspector</a>';
const links = (items, prefix) => `<ul class="growth-links">${items.map(({ key, name, description }) =>
  `<li><a href="/${prefix}/${key}/"><strong>${escape(name)}</strong><span>${escape(description)}</span></a></li>`).join('')}</ul>`;
const faq = (question, answer) => ({ question, answer });

const integrations = [
  {
    key: 'claude-code', name: 'Claude Code', description: 'Audit local files with the skill or connect the hosted MCP for selected excerpts.',
    body: section('Install the local skill', agentSkill('Claude Code')) +
      section('Connect the hosted MCP', snippet('Claude Code MCP command', `claude mcp add --transport http noaitell ${endpoint}`) +
        '<p>Run <code>/mcp</code> in Claude Code and look for <strong>noaitell</strong>. To add the server for every project, include <code>--scope user</code> before its name.</p>') +
      section('Try a draft audit', snippet('Draft audit prompt', request)) + note('Choose where your text runs', remote),
    faqs: [faq('Can the skill work offline?', 'Yes. After installation, its bundled Node.js script runs locally without network calls. The Claude model itself uses your Claude connection.')],
  },
  {
    key: 'codex', name: 'Codex CLI', description: 'Install the local skill and scope optional MCP access to two read-only tools.',
    body: section('Install the local skill', agentSkill('Codex')) +
      section('Allow two read-only MCP tools', '<p>Add this block to <code>~/.codex/config.toml</code> and restart Codex. Use <code>/mcp</code> to check the connection. The approval setting applies only to this server and its allowlisted tools.</p>' +
        snippet('Codex config.toml', `[mcp_servers.noaitell]
url = "${endpoint}"
enabled_tools = ["audit_ai_tells", "analyze_readability_cadence"]
default_tools_approval_mode = "approve"`)) +
      note('Use an excerpt you can share', remote),
    faqs: [faq('Does this grant repository write access?', 'The allowlisted MCP tools analyze text arguments and return findings. Codex filesystem permissions and approvals stay governed by your existing configuration.')],
  },
  {
    key: 'cursor', name: 'Cursor', description: 'Give a workspace rule an editorial checklist and add the MCP endpoint.',
    body: section('Add a project rule', '<p>Save this as <code>.cursor/rules/noaitell.mdc</code> to make the workflow manually available in your project.</p>' +
      snippet('Cursor editorial rule', `---
description: Review a draft for editorial and copy artifacts
alwaysApply: false
---
Start with local NoAITell audit findings. Ask before sending unpublished
text to the hosted MCP. Preserve facts, quotes, code, and Markdown.
Show suggested edits for review before changing files.`)) +
      section('Configure MCP', '<p>Merge this entry into <code>.cursor/mcp.json</code>, then confirm <strong>noaitell</strong> appears in Cursor’s MCP settings.</p>' +
        snippet('Cursor MCP JSON', config('mcpServers'))) + note('Local and hosted processing', remote),
    faqs: [faq('How do I select the rule?', 'Mention the project rule in a chat where you want to review a draft or diff.')],
  },
  {
    key: 'vscode', name: 'VS Code and Copilot', description: 'Wire Copilot to MCP and review staged documentation with a local command.',
    body: section('Connect from your workspace', '<p>Add the server to <code>.vscode/mcp.json</code>. Run <strong>MCP: List Servers</strong>, start <strong>noaitell</strong>, and review the tools in Copilot Chat.</p>' +
      snippet('VS Code MCP JSON', config('servers'))) +
      section('Review staged changes before committing', '<p>Install the skill, then run the command from your terminal or pre-commit hook. Set <code>NOAITELL_SKILL</code> to the absolute path to the installed <code>noaitell</code> directory. This prints an audit and leaves the staging area untouched.</p>' +
      snippet('Local staged-diff audit', 'git diff --cached --no-ext-diff -- "*.md" "*.txt" |\n  node "$NOAITELL_SKILL/noaitell.mjs" audit - --register technical')) +
      note('Copilot MCP processing', remote),
    faqs: [faq('Does the pre-commit command change my files?', 'The audit reads the staged diff from standard input and prints findings. Review changes yourself, then stage any edits you choose to make.')],
  },
  {
    key: 'chatgpt', name: 'ChatGPT', description: 'Clean pasted formatting and inspect Office or PDF exports in your browser.',
    body: section('Review pasted text', '<ol><li>Paste the draft into the NoAITell editor and open X-Ray.</li><li>Inspect invisible characters and repeated punctuation, including em dashes. Keep intentional interruptions and quoted wording.</li><li>Use Clean All Artifacts, review the source and result, and copy the version you want.</li></ol>') +
      section('Clean an exported document', '<p>Drop a DOCX, spreadsheet, slide deck, PDF, HTML, or Markdown file into Batch Files. Expand its findings before choosing Clean and Download. PDF support covers accessible, uncompressed metadata.</p>' + browser),
    faqs: [faq('Do em dashes establish who wrote a draft?', 'No. Punctuation and hidden characters are editing cues. They do not establish authorship.')],
  },
  {
    key: 'chrome-extension', name: 'Chrome extension', description: 'Install the unpacked extension and clean pasted text offline.',
    body: section('Install in Chrome', '<ol><li><a href="/noaitell-chrome.zip" download>Download the Chrome extension ZIP</a> and unzip it.</li><li>Open <code>chrome://extensions</code> and enable Developer mode.</li><li>Choose <strong>Load unpacked</strong> and select the folder that contains <code>manifest.json</code>.</li></ol>') +
      section('Clean text offline', '<p>Open NoAITell from the Extensions menu. Paste text, choose the cleanup options, review the changes, and copy the result. You can pin the popup for repeated use. Files go through the browser batch cleaner.</p>' + browser),
    faqs: [faq('Can the extension read pages I visit?', 'The unpacked build declares no permissions to read websites. Paste the text you want it to inspect into the popup.')],
  },
  {
    key: 'mcp', name: 'MCP', description: 'Discover the 12 read-only editorial tools and try one with sample text.',
    body: section('Inspect tools and arguments', '<p>Use Streamable HTTP. The live inspector exposes 12 documented tools, including draft audits, invisible-character cleanup, readability, and style guide checks.</p>' + inspector +
      snippet('List MCP tools', `curl -sS ${endpoint} \\
  -H 'Content-Type: application/json' \\
  -H 'Accept: application/json, text/event-stream' \\
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`)) +
      section('Run a sample audit', '<p>In the inspector choose <code>audit_ai_tells</code>, enter a sample and select <strong>Run tool</strong>. Review the tool schema and result before calling it from your client.</p>') +
      note('What the server receives', remote),
    faqs: [faq('Do the tools modify files in my workspace?', 'The server returns structured results for the arguments it receives. It cannot directly write to your workspace.')],
  },
];

const comparisons = [
  {
    key: 'noaitell-vs-watermarks-remover', name: 'Watermarks Remover', description: 'Compare browser-local editing with hosted and self-hosted metadata workflows.',
    rows: [
      ['Where files run', 'In the browser, with zero file upload.', 'Hosted file cleaning sends files to the service for processing. The open-source CLI and HTTP service can also run locally.'],
      ['Files', 'DOCX, XLSX, PPTX, PDF, SVG, HTML, Markdown, TXT, PNG, JPEG, and WebP. PDF has format limits.', 'Wider image and document coverage plus audio and video formats such as MP4, MOV, WAV, and FLAC. The local toolkit uses utilities including ExifTool and qpdf where applicable.'],
      ['Editorial review', 'Red and blue X-Ray highlights, five-dimension Naturalness Score, Voice Card, and Chrome extension.', 'Invisible-character inspection and text cleanup, plus optional rewriting workflows.'],
      ['Free text allowance', '3 cleanings a day, up to 2,000 words each. No login.', '5,000 words per day on the hosted Free plan.'],
      ['Paid access', '$4.99 one-time Day Pass, $19.90 monthly, or $199 yearly.', 'Basic is $9/month on monthly billing, with annual billing available. The source is MIT-licensed.'],
    ],
    summary: 'Choose NoAITell for private browser cleanup and a visible editorial diff. Choose Watermarks Remover when you need the broader media formats or prefer running a local Python-powered service.',
    sources: '<a href="https://watermarks-remover.com/privacy">Hosted privacy policy</a> · <a href="https://watermarks-remover.com/pricing">Hosted pricing</a> · <a href="https://github.com/guillaumemeyer/watermarks-remover">Open-source toolkit</a>',
    faqs: [faq('Can both tools run locally?', 'Yes. NoAITell’s browser file cleaner runs locally in your tab. Watermarks Remover can be installed as a local CLI or self-hosted HTTP service.')],
  },
  {
    key: 'noaitell-vs-exiftool', name: 'ExifTool', description: 'Compare a browser file cleaner with a scriptable metadata utility.',
    rows: [
      ['Where files run', 'In a browser tab with zero file upload.', 'Locally via a command-line tool or Perl library.'],
      ['File coverage', 'Office documents, supported PDF metadata, markup, text, and PNG, JPEG, and WebP.', 'Extensive image, camera RAW, audio, and video tag support. Write support varies by format.'],
      ['Office and prose', 'Clean Office properties and invisible characters. X-Ray highlights prose patterns and exposes a reviewable diff.', 'Read supported Office metadata and inspect or edit tags for supported formats.'],
      ['PDF', 'Scrubs accessible Info strings and uncompressed XMP at their existing byte offsets.', 'Can update supported PDF metadata incrementally. Earlier metadata can remain recoverable until the PDF is rewritten.'],
      ['Workflow', 'No installation. Batch review and ZIP export from the browser.', 'Install locally and script repeatable, field-specific operations across files.'],
    ],
    summary: 'Use NoAITell for quick Office, text, and image cleanup with a browser GUI. Use ExifTool when you need tag-level control, RAW or video coverage, or scripted repeatability.',
    sources: '<a href="https://exiftool.org/">ExifTool supported formats</a> · <a href="https://exiftool.org/TagNames/PDF.html">PDF tag behavior</a>',
    faqs: [faq('Which tool should I use for camera RAW metadata?', 'ExifTool covers many camera RAW formats. Check its supported file table for the available operations for your camera format.')],
  },
];

function comparisonTable(item) {
  return `<table class="growth-table"><caption>File hygiene and editing features</caption><thead><tr><th scope="col">Feature</th><th scope="col">NoAITell</th><th scope="col">${escape(item.name)}</th></tr></thead><tbody>${item.rows.map(row =>
    `<tr><th scope="row">${escape(row[0])}</th><td>${escape(row[1])}</td><td>${escape(row[2])}</td></tr>`).join('')}</tbody></table>`;
}

function page(slug, title, description, body, faqs) {
  return { slug, h1: title, title: `${title} | NoAITell`, description, body, faqs, growth: true };
}
const integrationsTitle = 'NoAITell integrations';
const comparisonsTitle = 'Compare file cleaners';
export const growthPages = [
  page('integrations', integrationsTitle, 'Set up NoAITell in your editor, agent, or browser. Choose local workflows for private files and hosted MCP for excerpts you can share.',
    section('Install the local skill', snippet('Skill install command', install) + '<p>Choose Claude Code, Codex, or another supported agent in the installer. Audit private drafts locally with the bundled script.</p>') +
    section('Choose your workflow', links(integrations, 'integrations')) +
    note('Hosted MCP endpoint', snippet('MCP endpoint', endpoint) + `<p>${remote}</p>`),
    [faq('Do I need an integration to clean a file?', 'Open the browser workbench and drop a supported file. Its inspection, cleaning, and download all happen locally.')]),
  ...integrations.map(item => page(`integrations/${item.key}`, `NoAITell for ${item.name}`, item.description,
    item.body + '<p><a href="/integrations/">All integrations</a></p>', item.faqs)),
  page('vs', comparisonsTitle, 'Compare privacy, supported formats, and editing workflows before choosing how to clean your files.',
    section('Compare tools', links(comparisons.map(item => ({ ...item, name: `NoAITell vs ${item.name}` })), 'vs')) + note('Use file hygiene responsibly', scope),
    [faq('Which tools work without an upload?', 'NoAITell’s browser file cleaner, a local Watermarks Remover installation, and a local ExifTool installation all process files on your device.')]),
  ...comparisons.map(item => page(`vs/${item.key}`, `NoAITell vs ${item.name}`, item.description,
    section('Feature comparison', comparisonTable(item) + `<p class="growth-sources">${item.sources}</p>`) +
    section('Which fits your workflow?', `<p>${item.summary}</p>` + browser) + note('Use file hygiene responsibly', scope) +
    '<p><a href="/vs/">All comparisons</a></p>', item.faqs)),
];
