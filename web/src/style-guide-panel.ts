import { esc } from './escape';
import { stylePacks, validateStyleRules, STYLE_GUIDE_KEY, type StyleRule } from './lib/style-guide';
import { downloadText } from './files';
import { deviceStore } from './quota';

export function savedStyleRules() {
  try { return validateStyleRules(JSON.parse(deviceStore().getItem(STYLE_GUIDE_KEY) ?? '[]')); }
  catch { return []; }
}

export function styleGuideMarkup(open: boolean, rules: StyleRule[], message: string) {
  return `<details class="style-guide local-panel" id="style-guide"${open ? ' open' : ''}>
    <summary><strong>Custom Style Guide</strong><small>${rules.length} ${rules.length === 1 ? 'rule' : 'rules'}</small></summary>
    <div class="local-panel-body">
      <p class="muted">Set preferred wording for X-Ray, rewrites and batch files. Rules are saved on this device.</p>
      <form data-style-form><label>Banned phrase<input name="find" required maxlength="200" placeholder="synergy"></label>
        <label>Replacement<input name="replace" maxlength="500" placeholder="teamwork"></label>
        <button class="primary" type="submit">Add rule</button></form>
      ${rules.length ? `<ul class="style-rules">${rules.map(({ find, replace }, i) => `<li><span>${esc(find)} <span aria-hidden="true">→</span> <strong>${replace === '' ? 'Remove phrase' : esc(replace ?? 'Flag for review')}</strong></span><button type="button" data-style-remove="${i}" aria-label="Remove rule for ${esc(find)}">Remove</button></li>`).join('')}</ul>` : ''}
      <div class="style-tools">
        ${stylePacks.map(({ name }, i) => `<button type="button" data-style-pack="${i}">${esc(name === '中文职场去黑话' ? 'Plain Chinese for the Workplace' : name)}</button>`).join('')}
        <input type="file" accept=".json,application/json" aria-label="Select a style guide JSON file" data-style-import hidden>
        <button type="button" data-style-pick>Import JSON</button><button type="button" data-style-export>Export JSON</button>
      </div>
      <p role="status" data-style-status>${esc(message)}</p>
    </div>
  </details>`;
}

export function bindStyleGuide(panel: HTMLDetailsElement, rules: StyleRule[], save: (added: StyleRule[], action: 'merge' | 'replace', message: string) => void) {
  const failure = (error: unknown) => {
    panel.querySelector('[data-style-status]')!.textContent = error instanceof Error ? error.message : 'Could not save your rules.';
  };
  panel.querySelector<HTMLFormElement>('[data-style-form]')!.onsubmit = event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    try { save([{ find: String(data.get('find')), replace: String(data.get('replace')) }], 'merge', 'Rule saved.'); }
    catch (error) { failure(error); }
  };
  panel.querySelectorAll<HTMLButtonElement>('[data-style-remove]').forEach(button => {
    button.onclick = () => save(rules.filter((_, i) => i !== Number(button.dataset.styleRemove)), 'replace', 'Rule removed.');
  });
  panel.querySelectorAll<HTMLButtonElement>('[data-style-pack]').forEach(button => {
    button.onclick = () => {
      try { save(stylePacks[Number(button.dataset.stylePack)].rules, 'merge', 'Starter rules added.'); }
      catch (error) { failure(error); }
    };
  });
  const input = panel.querySelector<HTMLInputElement>('[data-style-import]')!;
  panel.querySelector<HTMLButtonElement>('[data-style-pick]')!.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > 500_000) throw new Error('Style guide JSON must be 500 KB or smaller.');
      save(validateStyleRules(JSON.parse(await file.text())), 'merge', 'Style guide imported.');
    } catch (error) { failure(error); }
  };
  panel.querySelector<HTMLButtonElement>('[data-style-export]')!.onclick = () =>
    downloadText('noaitell-style-guide.json', JSON.stringify(rules, null, 2));
}
