import { afterEach, expect, it, vi } from 'vitest';
import { onRequest } from './api/waffo/webhook';
import type { PaymentEvent } from './lib/events';

const { verify } = vi.hoisted(() => ({ verify: vi.fn() }));
vi.mock('@waffo/pancake-ts', () => ({ verifyWebhook: verify }));
afterEach(() => vi.clearAllMocks());
const event: PaymentEvent = {
  id: 'delivery-1', mode: 'prod', storeId: 'existing-store', timestamp: '2026-11-07T00:00:00Z',
  eventType: 'subscription.activated', data: { orderId: 'ORD_fixture', buyerEmail: 'buyer@example.com',
    productName: 'NoAITell Pro Monthly', currentPeriodStart: '2026-11-07T00:00:00Z', currentPeriodEnd: '2026-12-07T00:00:00Z' },
};
function context() {
  const run = vi.fn().mockResolvedValue({ success: true });
  const bind = vi.fn().mockReturnValue({ run });
  const prepare = vi.fn().mockReturnValue({ bind });
  const batch = vi.fn().mockResolvedValue([]);
  return { request: new Request('https://noaitell.com/api/waffo/webhook', {
    method: 'POST', body: '{  "raw": true }\n', headers: { 'x-waffo-signature': 'test-header' },
  }), env: { WAFFO_STORE_ID: 'existing-store', PAYMENTS_DB: { prepare, batch } }, run, bind, prepare, batch };
}
it('passes the exact raw body and explicit production environment to the SDK and durably records the delivery', async () => {
  verify.mockReturnValue(event);
  const ctx = context();
  expect((await onRequest(ctx)).status).toBe(200);
  expect(verify).toHaveBeenCalledWith('{  "raw": true }\n', 'test-header', { environment: 'prod' });
  expect(ctx.bind).toHaveBeenCalledWith('subscription.activated:delivery-1', 'subscription.activated', 'ORD_fixture', 'buyer@example.com',
    'monthly', 'active', '2026-11-07T00:00:00.000Z', '2026-12-07T00:00:00.000Z', Date.parse(event.timestamp), 1, 'delivery-1', 'subscription.activated');
  expect(ctx.run).toHaveBeenCalledOnce();
});
it.each([{ ...event, mode: 'test' }, { ...event, storeId: 'other-store' }])('rejects unexpected store or mode before persistence', async payload => {
  verify.mockReturnValue(payload);
  const ctx = context();
  expect((await onRequest(ctx)).status).toBe(403);
  expect(ctx.prepare).not.toHaveBeenCalled();
});
it('returns 503 on D1 failure so the delivery will be retried', async () => {
  verify.mockReturnValue(event);
  const ctx = context();
  ctx.run.mockRejectedValue(new Error('internal details'));
  const response = await onRequest(ctx);
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain('internal');
});

it('projects 24 hours from payment and commits checkout reference with the event', async () => {
  verify.mockReturnValue({ ...event, eventType: 'order.completed', data: {
    ...event.data, productName: 'NoAITell Pro Day Pass', paymentTimestamp: '2026-11-06T23:59:00Z',
    orderMerchantExternalId: 'NAT_12345678-1234-4321-8765-abcdefabcdef',
  } });
  const ctx = context();
  expect((await onRequest(ctx)).status).toBe(200);
  expect(ctx.bind).toHaveBeenCalledWith('order.completed:delivery-1', 'order.completed', 'ORD_fixture', 'buyer@example.com',
    'day', 'active', '2026-11-06T23:59:00.000Z', '2026-11-07T23:59:00.000Z', Date.parse(event.timestamp), 1, 'delivery-1', 'order.completed');
  expect(ctx.bind).toHaveBeenCalledWith('NAT_12345678-1234-4321-8765-abcdefabcdef', 'ORD_fixture');
  expect(ctx.batch).toHaveBeenCalledOnce();
  expect(ctx.run).not.toHaveBeenCalled();
});

it.each([['refund.succeeded', 'refunded', 5], ['chargeback.filed', 'chargeback', 6]])(
  'records terminal %s even without buyer or product fields', async (type, status, rank) => {
    verify.mockReturnValue({ ...event, eventType: type, data: { orderId: 'ORD_fixture' } });
    const ctx = context();
    expect((await onRequest(ctx)).status).toBe(200);
    expect(ctx.bind).toHaveBeenCalledWith(`${type}:delivery-1`, type, 'ORD_fixture', '', null, status,
      null, null, Date.parse(event.timestamp), rank, 'delivery-1', type);
  });
