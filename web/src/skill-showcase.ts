const copyCommand = document.querySelector<HTMLButtonElement>('[data-copy-skill]');
const command = document.querySelector<HTMLElement>('#skill-command');
const copyStatus = document.querySelector<HTMLElement>('[data-copy-result]');

if (copyCommand && command && copyStatus) {
  copyCommand.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(command.textContent ?? '');
      copyStatus.textContent = 'Install command copied.';
    } catch {
      const selection = window.getSelection();
      selection?.selectAllChildren(command);
      copyStatus.textContent = 'Select and copy the install command.';
    }
  });
}
