const tools = [
  ['/', 'Text Cleaner'],
  ['/remove-ai-metadata/', 'Image Metadata Stripper'],
  ['/png-prompt-viewer/', 'PNG Prompt Viewer'],
  ['/remove-c2pa/', 'Remove C2PA'],
  ['/markdown-cleaner/', 'Markdown Cleaner'],
  ['/mcp/', 'MCP'],
  ['/skill/', 'Local Agent Skill'],
];

export function toolNavigation(path, growthNavigation = false) {
  return `<details class="tools-nav"><summary>Tools</summary><ul>${tools.map(([url, title]) =>
    `<li><a href="${url}"${url === path ? ' aria-current="page"' : ''}>${title}</a></li>`).join('')}
    <li><a href="/guides/">Editorial Guides</a></li>${growthNavigation ? `
    <li><a href="/integrations/">Integrations</a></li>
    <li><a href="/vs/">Comparisons</a></li>` : ''}
    <li class="tools-nav-mobile"><a href="/pricing/">Pricing</a></li>
    <li class="tools-nav-mobile"><a href="/privacy/">Privacy</a></li></ul></details>`;
}

export const imageTool = slug => ['remove-ai-metadata', 'png-prompt-viewer', 'remove-c2pa'].includes(slug);

export function imageMarkup(slug) {
  const png = slug === 'png-prompt-viewer';
  return `<main class="image-studio" data-image-studio${png ? ' data-png-only' : ''}>
    <section class="image-ingest" aria-labelledby="image-ingest-title">
      <div class="image-drop" data-drop>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5"/><circle cx="15.5" cy="9" r="1.2"/></svg>
        <div><h2 id="image-ingest-title">Drop ${png ? 'PNG files' : 'images'} here</h2>
        <p>${png ? 'PNG' : 'PNG, JPEG and WebP'} · Up to 20 files, 50 MB each</p></div>
        <button type="button" class="primary" data-browse>Choose ${png ? 'PNG files' : 'images'}</button>
        <input data-image-files type="file" aria-label="Select image files" multiple accept="${png ? '.png,image/png' : '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp'}" hidden>
      </div>
      <div class="image-examples">
        <span>Try a synthetic demo</span>
        <button type="button" data-demo="png">Sample PNG</button>${png ? '' : '\n        <button type="button" data-demo="jpeg">Sample JPEG</button>'}
      </div>
    </section>
    <p class="image-notice">Files stay on this device. Scrubbing preserves compressed image data and does not remove pixel-level watermarks such as Google SynthID.</p>
    <p class="image-feedback" data-status role="status" aria-live="polite"></p>${png ? '\n    <section class="image-empty" data-image-empty><h2>Prompt &amp; workflow inspector</h2><p>Open a PNG to read its positive prompt, negative prompt, generation settings and ComfyUI JSON.</p></section>' : ''}
    <div class="image-workbench" data-image-workbench hidden>
      <section class="image-inspection" aria-labelledby="image-inspector-title">
        <div class="image-panel-heading"><h2 id="image-inspector-title">${png ? 'Prompt &amp; workflow inspector' : 'Metadata inspector'}</h2><span data-format></span></div>${png ? '\n        <div class="image-prompt-actions"><button type="button" class="primary image-prompt-download" data-prompt-download>Strip Prompt &amp; Download Clean PNG</button></div>' : ''}
        <div data-inspector></div>
      </section>
      <section class="image-batch" aria-labelledby="image-batch-title">
        <div class="image-panel-heading"><h2 id="image-batch-title">Scrub &amp; download</h2><button type="button" data-clear>Clear queue</button></div>
        <fieldset class="image-modes">
          <legend>Metadata to remove</legend>
          <label><input type="radio" name="image-mode" value="ai-c2pa" checked><span>AI &amp; C2PA Only</span></label>
          <label><input type="radio" name="image-mode" value="gps"><span>GPS Only</span></label>
          <label><input type="radio" name="image-mode" value="all"><span>All Metadata</span></label>
        </fieldset>
        <p class="image-mode-note" data-mode-note></p>
        <label class="image-icc" data-icc-option hidden><input type="checkbox" data-keep-icc checked> Keep ICC color profile</label>
        <div class="image-actions"><button type="button" class="primary" data-clean>Clean images</button>
        <button type="button" data-zip disabled>Download All as ZIP</button></div>
        <div class="image-queue-wrap"><table class="image-queue"><caption>Image queue</caption>
          <thead><tr><th scope="col">Image</th><th scope="col">Original → clean</th><th scope="col">Result</th></tr></thead>
          <tbody data-queue></tbody></table></div>
      </section>
    </div>
    <noscript><p>Enable JavaScript to inspect and scrub images locally.</p></noscript>
  </main>`;
}
