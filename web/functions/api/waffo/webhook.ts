import { verifyWebhook } from '@waffo/pancake-ts';
import { isCheckoutRef, isOrderId, isPaymentEvent, project, type PaymentEvent } from '../../lib/events';
import { recordPayment } from '../../lib/entitlements';
import type { Context } from '../../lib/platform';

export async function onRequest({ request, env }: Context): Promise<Response> {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
  const body = await request.text(); // Exact signed bytes; never request.json().
  let event: PaymentEvent;
  try {
    event = verifyWebhook<PaymentEvent['data']>(body, request.headers.get('x-waffo-signature'), { environment: 'prod' });
  } catch { return new Response('Invalid signature', { status: 401 }); }
  if (event?.mode !== 'prod' || !env.WAFFO_STORE_ID || event.storeId !== env.WAFFO_STORE_ID) {
    return new Response('Unexpected store or environment', { status: 403 });
  }
  const ok = () => new Response('OK', { headers: { 'Cache-Control': 'no-store' } });
  if (!isPaymentEvent(event.eventType)) return ok();
  let projection: ReturnType<typeof project>;
  try {
    if (!isOrderId(event.data?.orderId)) throw new Error('Invalid order');
    projection = project(event);
  } catch { return new Response('Invalid event', { status: 400 }); }
  if (!env.PAYMENTS_DB) return new Response('Payments storage unavailable', { status: 503 });
  try {
    // The event, projection trigger, and optional reference mapping commit before ACK.
    await recordPayment(env.PAYMENTS_DB, {
      ...projection, id: `${event.eventType}:${event.eventId ?? event.id}`, legacyId: event.id,
      type: event.eventType, orderId: event.data.orderId,
      checkoutRef: isCheckoutRef(event.data.orderMerchantExternalId) ? event.data.orderMerchantExternalId : undefined,
    });
  } catch {
    return new Response('Payments storage unavailable', { status: 503 });
  }
  return ok();
}
