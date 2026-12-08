import { copyText } from './tell-workbench';

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy-snippet]')) {
  button.addEventListener('click', () => {
    const snippet = button.closest('.growth-code');
    void copyText(snippet?.querySelector('code')?.textContent ?? '', snippet?.querySelector('[data-copy-result]') ?? null);
  });
}
