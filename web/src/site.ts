import { paintProStatus, onProAccessChange, refreshProAccess, replaceProAccess } from './pro-access';
import { initAds, installAdPlacementBridge } from './ads';
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  initAds();
  installAdPlacementBridge();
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

const referenceKey = 'noaitell:checkout-reference';
const restoreForm = document?.querySelector?.<HTMLFormElement>('[data-pro-restore]');
const checkoutButtons = [...(document?.querySelectorAll?.<HTMLButtonElement>('[data-checkout-plan]') ?? [])];
const checkoutStatus = document?.querySelector?.<HTMLElement>('[data-checkout-status]');

if (document?.querySelector?.('#app, [data-instant], [data-pro-state]')) {
  onProAccessChange(() => paintProStatus(document));
  void refreshProAccess();
  window.addEventListener('pageshow', event => { if (event.persisted) void refreshProAccess(); });
  document.addEventListener('click', async event => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>('[data-pro-signout]');
    if (!button) return;
    button.disabled = true;
    try {
      const response = await fetch('/api/waffo/access', { method: 'DELETE' });
      if (!response.ok) throw new Error('Sign-out failed');
      replaceProAccess(null);
    } catch {
      button.textContent = 'Retry sign out';
    } finally {
      button.disabled = false;
    }
  });
}

for (const button of checkoutButtons) {
  button.addEventListener('click', async () => {
    for (const control of checkoutButtons) control.disabled = true;
    if (checkoutStatus) checkoutStatus.textContent = 'Opening secure Waffo checkout…';
    try {
      const response = await fetch('/api/waffo/checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: button.dataset.checkoutPlan }),
      });
      const result = await response.json() as { checkoutUrl?: string; orderRef?: string };
      if (!response.ok || !result.checkoutUrl || !result.orderRef) throw new Error('Invalid checkout response');
      try { sessionStorage.setItem(referenceKey, result.orderRef); } catch { /* Receipt order ID still works. */ }
      window.location.assign(result.checkoutUrl);
    } catch {
      if (checkoutStatus) checkoutStatus.textContent = 'Checkout is temporarily unavailable. Please try again.';
      for (const control of checkoutButtons) control.disabled = false;
    }
  });
}

if (restoreForm) {
  const status = restoreForm.querySelector<HTMLElement>('[data-restore-status]')!;
  const email = restoreForm.querySelector<HTMLInputElement>('[name="email"]')!;
  const orderId = restoreForm.querySelector<HTMLInputElement>('[name="orderId"]')!;
  const submit = restoreForm.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  if (new URLSearchParams(window.location.search).get('checkout') === 'success') {
    const card = restoreForm.closest<HTMLElement>('#restore-pro');
    card?.classList.add('checkout-return');
    try { orderId.value = sessionStorage.getItem(referenceKey) ?? ''; } catch { /* Use the receipt instead. */ }
    status.textContent = 'Enter the email you used at checkout to activate Pro.';
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'nearest' });
  }
  restoreForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !restoreForm.reportValidity()) return;
    submit.disabled = true;
    status.textContent = 'Checking your purchase…';
    try {
      const response = await fetch('/api/waffo/restore', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.value.trim(), orderId: orderId.value.trim() }),
      });
      if (response.status === 403) {
        status.textContent = 'No active purchase found. Check your details and retry if you just paid.';
        return;
      }
      if (!response.ok) throw new Error('Restore request failed');
      const result = await response.json();
      if (result.active !== true) throw new Error('Invalid restore response');
      replaceProAccess(result);
      restoreForm.reset();
      try { sessionStorage.removeItem(referenceKey); } catch { /* Access is already verified. */ }
      status.textContent = 'Pro is active. You can now open the workbench.';
    } catch {
      status.textContent = 'We could not check your purchase right now. Please try again.';
    } finally {
      submit.disabled = false;
    }
  });
}
