import { currentEntitlement, isRevoked, recordPayment } from '../../lib/entitlements';
import { isCheckoutRef, isOrderId, normalizeEmail } from '../../lib/events';
import { lookupPayment } from '../../lib/order-lookup';
import { json, readFields } from '../../lib/payment-http';
import { issueSession } from '../../lib/pro-session';
import type { Context } from '../../lib/platform';

export async function onRequest({ request, env }: Context): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' });
  const input = await readFields(request, ['email', 'orderId']);
  if (input instanceof Response) return input;
  const denied = () => json({ active: false }, 403);
  const email = typeof input.email === 'string' ? normalizeEmail(input.email) : '';
  const reference = typeof input.orderId === 'string' ? input.orderId.trim() : '';
  const checkout = isCheckoutRef(reference);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email) || (!checkout && !isOrderId(reference))) return denied();

  try {
    const db = env.PAYMENTS_DB;
    if (!db) throw new Error('Missing D1');
    let current = await currentEntitlement(db, reference, { email, checkout });
    if (!current) {
      if (!checkout && await isRevoked(db, reference)) return denied();
      // The signed event may arrive after the browser. Re-read the view after
      // saving the API snapshot so an intervening revocation always wins.
      for (const payment of await lookupPayment(env, reference, email)) {
        await recordPayment(db, payment);
        current = await currentEntitlement(db, payment.orderId, { email });
        if (current) break;
      }
    }
    if (!current) return denied();
    return json({ active: true, plan: current.plan, periodEnd: current.periodEnd }, 200,
      { 'Set-Cookie': issueSession(env, current) });
  } catch {
    return json({ active: false }, 503);
  }
}
