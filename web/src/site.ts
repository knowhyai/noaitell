import { initAds, installAdPlacementBridge } from './ads';
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  initAds();
  installAdPlacementBridge();
}

export function proNotificationURL(email: string): string {
  return `mailto:noaitell@knowhy.net?subject=${encodeURIComponent('Notify me: NoAITell Pro')}&body=${encodeURIComponent(`Please notify me when NoAITell Pro launches.\nEmail: ${email}`)}`;
}

const THEME_KEY = 'noaitell:theme';
function currentTheme(): 'light' | 'dark' {
  const root = typeof document !== 'undefined' ? document.documentElement : null;
  if (root?.dataset?.theme === 'dark' || root?.dataset?.theme === 'light') {
    return root.dataset.theme;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}
function applyTheme(theme: 'light' | 'dark', persist = false): void {
  const root = typeof document !== 'undefined' ? document.documentElement : null;
  if (root?.dataset) root.dataset.theme = theme;
  if (persist) {
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore storage restrictions */ }
  }
  const btn = document?.querySelector?.<HTMLButtonElement>('[data-theme-toggle]');
  if (btn) {
    const isDark = theme === 'dark';
    btn.setAttribute('aria-pressed', String(isDark));
    const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  }
}

applyTheme(currentTheme());
document?.querySelector?.<HTMLButtonElement>('[data-theme-toggle]')?.addEventListener('click', () => {
  applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
});

document?.querySelector?.<HTMLFormElement>('[data-pro-notify]')?.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  if (!form.reportValidity()) return;
  const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
  window.location.href = proNotificationURL(email);
});

export async function startCheckout(plan: string): Promise<string> {
  const response = await fetch('/api/waffo/checkout', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan }),
  });
  const result = await response.json() as { checkoutUrl?: string; error?: string };
  if (!response.ok || !result.checkoutUrl) throw new Error(result.error || 'Checkout is unavailable. Please try again later.');
  return result.checkoutUrl;
}
document?.querySelectorAll?.<HTMLButtonElement>('[data-checkout-plan]')?.forEach(button => {
  button.addEventListener('click', async () => {
    const message = document.querySelector<HTMLElement>('[data-checkout-status]');
    button.disabled = true;
    if (message) message.textContent = 'Opening Waffo test checkout…';
    try {
      window.location.href = await startCheckout(button.dataset.checkoutPlan!);
    } catch (error) {
      if (message) message.textContent = error instanceof Error ? error.message : 'Checkout is unavailable.';
      button.disabled = false;
    }
  });
});
