interface ProAccess {
  active: true;
  plan: 'day' | 'monthly' | 'yearly';
  periodEnd: string;
}

const changes = new EventTarget();
export const onProAccessChange = (listener: () => void) => changes.addEventListener('change', listener);
let access: ProAccess | null = null;
let pending: Promise<boolean> | null = null;
let revision = 0;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;

export function hasPro() {
  return access !== null && Date.parse(access.periodEnd) > Date.now();
}

export function applyProAccess(value: unknown) {
  const result = value as Partial<ProAccess> | null;
  const next = result?.active === true && typeof result.periodEnd === 'string' &&
    Date.parse(result.periodEnd) > Date.now() && ['day', 'monthly', 'yearly'].some(plan => plan === result.plan)
    ? result as ProAccess : null;
  if (next?.plan === access?.plan && next?.periodEnd === access?.periodEnd) return;
  access = next;
  clearTimeout(expiryTimer);
  scheduleExpiry();
  changes.dispatchEvent(new Event('change'));
}

function scheduleExpiry() {
  if (!access) return;
  const remaining = Date.parse(access.periodEnd) - Date.now();
  if (remaining <= 0) {
    applyProAccess(null);
    void refreshProAccess();
  }
  else expiryTimer = setTimeout(scheduleExpiry, Math.min(remaining, 2_147_483_647));
}

export function refreshProAccess() {
  if (pending) return pending;
  const batch = revision;
  pending = (async () => {
    try {
      const response = await fetch('/api/waffo/access', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (!response.ok) return false;
      const result = await response.json();
      if (batch === revision) {
        applyProAccess(result);
        const message = document.querySelector<HTMLElement>('[data-pro-refresh-status]');
        if (message) message.textContent = '';
      }
      return true;
    } catch {
      return false;
    }
  })().finally(() => { pending = null; });
  return pending;
}

export function withCurrentPro(action: () => void) {
  if (!hasPro() && !pending) { action(); return; }
  // In an open tab, revalidate before each paid cleaning or batch.
  const wasActive = hasPro();
  void refreshProAccess().then(verified => {
    if (verified || !wasActive || !hasPro()) action();
    else {
      const message = document.querySelector<HTMLElement>('[data-pro-refresh-status]');
      if (message) message.textContent = 'Pro verification is unavailable. Try again.';
    }
  });
}

export function replaceProAccess(value: unknown) {
  revision++;
  applyProAccess(value);
}

export const proStatusMarkup = `<div class="pro-state" data-pro-state hidden>
  <strong class="pro-badge">Pro Active</strong><span>Until <time data-pro-end></time></span>
  <button type="button" data-pro-signout>Sign out</button>
  <span data-pro-refresh-status role="status"></span>
</div>`;

const displayDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const displayDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function paintProStatus(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('[data-pro-state]').forEach(node => {
    const active = hasPro();
    node.hidden = !active;
    node.parentElement?.classList.toggle('is-pro', active);
    if (active && access) {
      const time = node.querySelector<HTMLTimeElement>('[data-pro-end]')!;
      time.dateTime = access.periodEnd;
      time.textContent = (access.plan === 'day' ? displayDay : displayDate).format(new Date(access.periodEnd));
      time.title = new Date(access.periodEnd).toLocaleString();
    }
  });
}
