import { generateKeyPairSync } from 'node:crypto';
import { normalizePrivateKey } from './lib/waffo';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest as checkout } from './api/waffo/checkout';
import { onRequest as webhook } from './api/waffo/webhook';
import { project } from './lib/events';
import type { Context } from './lib/platform';

const { create, query } = vi.hoisted(() => ({ create: vi.fn(), query: vi.fn() }));
vi.mock('./lib/waffo', async importOriginal => {
  const original = await importOriginal<typeof import('./lib/waffo')>();
  return { ...original, createClient: () => ({ checkout: { anonymous: { create } }, graphql: { query } }) };
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });
function request(body: string, headers = {}, method = 'POST'): Context {
  return { request: new Request('https://noaitell.com/api/waffo/checkout', {
    method, headers: { Origin: 'https://noaitell.com', 'Content-Type': 'application/json', ...headers },
    ...(method === 'POST' ? { body } : {}),
  }), env: { WAFFO_STORE_ID: 'STO_fixture' } };
}
describe('checkout validation', () => {
  it.each(['null', '[]', '{}', '{', '{"plan":"invalid"}', '{"plan":"monthly","priceSnapshot":{"amount":"0"}}', '{"plan":"monthly","successUrl":"https://example.com"}'])('rejects %s before calling Waffo', async body => {
    expect((await checkout(request(body))).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });
  it('rejects cross-origin requests and non-JSON bodies', async () => {
    expect((await checkout(request('{}', { Origin: 'https://example.com' }))).status).toBe(403);
    expect((await checkout(request('{}', { 'Content-Type': 'text/plain' }))).status).toBe(415);
    expect((await checkout(request('', {}, 'GET'))).status).toBe(405);
  });
  it('fails closed for a missing product, including future plans', async () => {
    for (const plan of ['monthly', 'day', 'yearly']) {
      vi.stubEnv(`WAFFO_PRODUCT_${plan === 'day' ? 'DAY' : plan.toUpperCase()}`, '');
      expect((await checkout(request(JSON.stringify({ plan })))).status).toBe(503);
    }
  });
  it.each(['day', 'monthly', 'yearly'])('creates a production session for %s', async plan => {
    const product = `PROD_${plan}`;
    vi.stubEnv(`WAFFO_PRODUCT_${plan.toUpperCase()}`, product);
    query.mockResolvedValue({ data: { store: { id: 'STO_fixture', prodEnabled: true, products: [{ id: product, status: 'active' }] } } });
    create.mockResolvedValue({ checkoutUrl: 'https://pancake.waffo.ai/store/live/checkout/session' });
    const response = await checkout(request(JSON.stringify({ plan })));
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const result = await response.json();
    expect(result).toEqual({ checkoutUrl: 'https://pancake.waffo.ai/store/live/checkout/session', orderRef: expect.stringMatching(/^NAT_/u) });
    expect(query).toHaveBeenCalledWith({ query: expect.stringContaining(plan === 'day' ? 'onetimeProducts' : 'subscriptionProducts'), variables: { storeId: 'STO_fixture' } });
    expect(create).toHaveBeenCalledWith({ productId: product, currency: 'USD',
      successUrl: 'https://noaitell.com/pricing/?checkout=success', metadata: { noaitellPlan: plan },
      orderMerchantExternalId: result.orderRef });
  });
  it.each([
    'http://pancake.waffo.ai/session',
    'https://pancake.waffo.ai.example.com/session',
    'https://pancake.waffo.ai:8443/session',
    'https://user@pancake.waffo.ai/session',
    'https://checkout.waffo.ai/session?TEST=%74rue',
  ])('rejects unsafe checkout URL %s', async checkoutUrl => {
    vi.stubEnv('WAFFO_PRODUCT_DAY', 'PROD_day');
    query.mockResolvedValue({ data: { store: { id: 'STO_fixture', prodEnabled: true, products: [{ id: 'PROD_day', status: 'active' }] } } });
    create.mockResolvedValue({ checkoutUrl });
    expect((await checkout(request('{"plan":"day"}'))).status).toBe(502);
  });
  it.each([
    { id: 'STO_other', prodEnabled: true, products: [{ id: 'PROD_day', status: 'active' }] },
    { id: 'STO_fixture', prodEnabled: false, products: [{ id: 'PROD_day', status: 'active' }] },
    { id: 'STO_fixture', prodEnabled: true, products: [{ id: 'PROD_other', status: 'active' }] },
  ])('checks product ownership and Live status before checkout', async store => {
    vi.stubEnv('WAFFO_PRODUCT_DAY', 'PROD_day');
    query.mockResolvedValue({ data: { store } });
    expect((await checkout(request('{"plan":"day"}'))).status).toBe(502);
    expect(create).not.toHaveBeenCalled();
  });
  it('does not disclose SDK errors', async () => {
    vi.stubEnv('WAFFO_PRODUCT_MONTHLY', 'PROD_testMonthly');
    query.mockResolvedValue({ data: { store: { id: 'STO_fixture', prodEnabled: true, products: [{ id: 'PROD_testMonthly', status: 'active' }] } } });
    create.mockRejectedValue(new Error('sensitive upstream request details'));
    const response = await checkout(request('{"plan":"monthly"}'));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('sensitive');
  });
});

it.each([undefined, 'bad-signature', `t=${Date.now()},v1=invalid`])('returns 401 for an invalid webhook signature without touching D1', async signature => {
  const context = request('{ "not": "a verified event" }', signature ? { 'x-waffo-signature': signature } : {});
  const prepare = vi.fn();
  context.env.PAYMENTS_DB = { prepare, batch: vi.fn() };
  const response = await webhook(context);
  expect(response.status).toBe(401);
  expect(prepare).not.toHaveBeenCalled();
});

it('uses authoritative subscription periods and does not infer them from payment receipts', () => {
  const event = { id: 'delivery', storeId: 'store', mode: 'test', timestamp: '2026-11-07T00:00:00Z',
    eventType: 'subscription.payment_succeeded', data: { orderId: 'order', buyerEmail: 'Buyer@Example.com', productName: 'NoAITell Pro Monthly' } };
  expect(project(event)).toMatchObject({ plan: 'monthly', status: null, start: null, end: null, email: 'buyer@example.com' });
  expect(project({ ...event, eventType: 'subscription.canceling', data: { ...event.data,
    currentPeriodStart: '2026-11-01T00:00:00Z', currentPeriodEnd: '2026-12-01T00:00:00Z' } })).toMatchObject({ status: 'canceling', end: '2026-12-01T00:00:00.000Z' });
});

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048,
  privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
  publicKeyEncoding: { format: 'pem', type: 'spki' },
});
it.each([
  ['single-line Base64 PKCS#8', privateKey.replace(/-----[^-]+-----|\s/g, '')],
  ['escaped PEM', privateKey.replace(/\n/g, '\\n')],
  ['multiline PEM', privateKey],
])('normalizes %s to the same RSA key', (_name, key) => {
  expect(normalizePrivateKey(key)).toBe(privateKey);
});
