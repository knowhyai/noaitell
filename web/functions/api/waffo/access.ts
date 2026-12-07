import { currentEntitlement } from '../../lib/entitlements';
import { json, sameOrigin } from '../../lib/payment-http';
import { clearSession, emailMatches, readSession } from '../../lib/pro-session';
import type { Context } from '../../lib/platform';

export async function onRequest({ request, env }: Context): Promise<Response> {
  const inactive = () => json({ active: false }, 200, { 'Set-Cookie': clearSession() });
  if (request.method === 'DELETE') return sameOrigin(request) ? inactive() : json({ active: false }, 403);
  if (request.method !== 'GET') return json({ active: false }, 405, { Allow: 'GET, DELETE' });

  const session = readSession(env, request);
  if (!session) return request.headers.get('Cookie')?.includes('__Host-noaitell-pro=')
    ? inactive() : json({ active: false });
  try {
    if (!env.PAYMENTS_DB) throw new Error('Missing D1');
    const current = await currentEntitlement(env.PAYMENTS_DB, session.orderId);
    if (!current || !emailMatches(env, session, current.email)) return inactive();
    return json({ active: true, plan: current.plan, periodEnd: current.periodEnd });
  } catch {
    // A transient outage blocks access for this request without signing the browser out.
    return json({ active: false }, 503);
  }
}
