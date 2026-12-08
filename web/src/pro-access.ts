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

let accessFrame: HTMLIFrameElement | undefined;
let accessFrameReady: Promise<void> | undefined;
let accessRequestId = 0;

export async function requestProAccess(method: 'GET' | 'DELETE') {
  // The workbench blocks all connections. Only the entitlement frame can make
  // the fixed access request, and it receives a method and request ID only.
  if (!document.querySelector('meta[data-local-workbench]')) {
    const response = await fetch('/api/waffo/access', { method, cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return { ok: response.ok, access: response.ok && method === 'GET' ? await response.json() : null };
  }
  if (!accessFrame) {
    const frame = document.createElement('iframe');
    accessFrame = frame;
    frame.hidden = true;
    frame.title = 'NoAITell Pro access';
    frame.src = '/local-access.html';
    accessFrameReady = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        frame.remove();
        accessFrame = undefined;
        accessFrameReady = undefined;
        reject(new Error('Pro access frame did not load.'));
      }, 5000);
      frame.addEventListener('load', () => { clearTimeout(timeout); resolve(); }, { once: true });
    });
    document.body.append(frame);
  }
  const frame = accessFrame;
  await accessFrameReady;
  return new Promise<{ ok: boolean; access: unknown }>((resolve) => {
    const id = ++accessRequestId;
    const finish = (result: { ok: boolean; access: unknown }) => {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      resolve(result);
    };
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.contentWindow ||
          event.data?.type !== 'noaitell:access-result' || event.data.id !== id) return;
      finish({ ok: event.data.ok === true, access: event.data.access });
    };
    const timeout = setTimeout(() => finish({ ok: false, access: null }), 5500);
    window.addEventListener('message', receive);
    frame.contentWindow?.postMessage({ type: 'noaitell:access', id, method }, location.origin);
  });
}

export function refreshProAccess() {
  if (pending) return pending;
  const batch = revision;
  pending = (async () => {
    try {
      const { ok, access: result } = await requestProAccess('GET');
      if (!ok) return false;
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
