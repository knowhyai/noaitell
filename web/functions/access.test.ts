import { generateKeyPairSync } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { onRequest as access } from './api/waffo/access';
import { onRequest as restore } from './api/waffo/restore';
import type { Entitlement } from './lib/entitlements';
import type { Env, Statement } from './lib/platform';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('./lib/waffo', async importOriginal => ({
  ...await importOriginal<typeof import('./lib/waffo')>(),
  createClient: () => ({ graphql: { query } }),
}));

const email = 'fixture@example.com';
const orderId = 'ORD_fixture';
const ref = 'NAT_12345678-1234-4321-8765-abcdefabcdef';
const entitled: Entitlement = { orderId, email, plan: 'day', periodEnd: '2099-12-01T00:00:00.000Z' };
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048,
  privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
  publicKeyEncoding: { format: 'pem', type: 'spki' },
});

function setup(initial: Entitlement | null = entitled) {
  const first = vi.fn<() => Promise<Entitlement | null>>().mockResolvedValue(initial);
  const run = vi.fn().mockResolvedValue(null);
  const bind = vi.fn().mockReturnValue({ first, run });
  const revoked = vi.fn().mockResolvedValue(null);
  const prepare = vi.fn<(sql: string) => Statement>().mockImplementation(sql => {
    const statement = { bind, first: async <T>() => await first() as T | null, run };
    if (!sql.startsWith('SELECT 1 AS revoked')) return statement;
    const revocationQuery = { bind: vi.fn(() => revocationQuery), first: revoked, run };
    return revocationQuery;
  });
  const batch = vi.fn().mockResolvedValue([]);
  const env: Env = {
    PAYMENTS_DB: { prepare, batch }, WAFFO_PRIVATE_KEY: privateKey,
    WAFFO_STORE_ID: 'STO_fixture', WAFFO_PRODUCT_DAY: 'PROD_day',
    WAFFO_PRODUCT_MONTHLY: 'PROD_monthly', WAFFO_PRODUCT_YEARLY: 'PROD_yearly',
  };
  return { env, first, bind, prepare, batch, run, revoked };
}

function restoreRequest(reference = orderId, buyer = email) {
  return new Request('https://noaitell.com/api/waffo/restore', {
    method: 'POST', headers: { Origin: 'https://noaitell.com', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: buyer, orderId: reference }),
  });
}

function accessRequest(cookie = '', method = 'GET', origin = 'https://noaitell.com') {
  return new Request('https://noaitell.com/api/waffo/access', {
    method, headers: { Cookie: cookie, Origin: origin },
  });
}

function remoteDay(overrides: Record<string, unknown> = {}) {
  const purchased = '2026-12-01T10:00:00Z';
  return {
    id: orderId, orderMerchantExternalId: ref, buyerEmail: email, store: { id: 'STO_fixture' },
    product: { id: 'PROD_day' }, testMode: false, status: 'completed', updatedAt: purchased,
    payments: [{ status: 'succeeded', refundStatus: null, refunds: [], createdAt: purchased }],
    ...overrides,
  };
}

afterEach(() => { vi.resetAllMocks(); vi.useRealTimers(); });

it('restores a known purchase with a private signed cookie and reads D1 on access', async () => {
  const ctx = setup();
  const response = await restore({ request: restoreRequest(orderId, ' FIXTURE@Example.COM '), env: ctx.env });
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.json()).toEqual({ active: true, plan: 'day', periodEnd: entitled.periodEnd });
  const cookie = response.headers.get('Set-Cookie')!;
  expect(cookie).toMatch(/^__Host-noaitell-pro=.*; Max-Age=\d+; Path=\/; HttpOnly; Secure; SameSite=Lax$/);
  const claims = JSON.parse(Buffer.from(cookie.split('=')[1]!.split('.')[0]!, 'base64url').toString());
  expect(claims).toEqual({ orderId, email: expect.stringMatching(/^[\w-]{43}$/), plan: 'day', exp: expect.any(Number) });
  expect(ctx.bind).toHaveBeenCalledWith(orderId, email);
  const state = await access({ request: accessRequest(cookie), env: ctx.env });
  expect(state.headers.get('Cache-Control')).toBe('no-store');
  expect(await state.json()).toEqual({ active: true, plan: 'day', periodEnd: entitled.periodEnd });
  expect(ctx.bind).toHaveBeenLastCalledWith(orderId);
  expect(query).not.toHaveBeenCalled();
});

it.each(['tampered', 'expired', 'refunded', 'changed-owner'])('clears a %s session', async reason => {
  vi.useFakeTimers();
  const ctx = setup();
  const response = await restore({ request: restoreRequest(), env: ctx.env });
  let cookie = response.headers.get('Set-Cookie')!.split(';')[0]!;
  if (reason === 'tampered') cookie = cookie.replace(/\.([\w-])/, (_, first) => first === 'a' ? '.b' : '.a');
  if (reason === 'expired') vi.setSystemTime(Date.now() + 91 * 86_400_000);
  if (reason === 'refunded') ctx.first.mockResolvedValue(null);
  if (reason === 'changed-owner') ctx.first.mockResolvedValue({ ...entitled, email: 'other@example.com' });
  const state = await access({ request: accessRequest(cookie), env: ctx.env });
  expect(await state.json()).toEqual({ active: false });
  expect(state.headers.get('Set-Cookie')).toContain('Max-Age=0');
  expect(ctx.first).toHaveBeenCalledTimes(['tampered', 'expired'].includes(reason) ? 1 : 2);
});

it('prefers the configured session secret and rejects a cross-origin sign-out', async () => {
  const ctx = setup();
  ctx.env.PRO_SESSION_SECRET = 'fixture-session-key';
  const response = await restore({ request: restoreRequest(), env: ctx.env });
  const cookie = response.headers.get('Set-Cookie')!;
  ctx.env.WAFFO_PRIVATE_KEY = 'irrelevant-to-session';
  expect(await (await access({ request: accessRequest(cookie), env: ctx.env })).json()).toMatchObject({ active: true });
  const external = await access({ request: accessRequest(cookie, 'DELETE', 'https://example.com'), env: ctx.env });
  expect(external.status).toBe(403);
  expect(external.headers.has('Set-Cookie')).toBe(false);
  const signedOut = await access({ request: accessRequest(cookie, 'DELETE'), env: ctx.env });
  expect(signedOut.headers.get('Set-Cookie')).toContain('Max-Age=0');
});

it('uses the checkout reference and seeds a verified Live Day Pass when webhook delivery is delayed', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T11:00:00Z'));
  const ctx = setup(null);
  ctx.first.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...entitled, periodEnd: '2026-12-02T10:00:00.000Z' });
  query.mockResolvedValue({ data: { day: [remoteDay()], recurring: [] } });
  const response = await restore({ request: restoreRequest(ref), env: ctx.env });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ active: true, plan: 'day', periodEnd: '2026-12-02T10:00:00.000Z' });
  expect(query).toHaveBeenCalledWith({ query: expect.stringContaining('orderMerchantExternalId: { eq: $ref }'),
    variables: { storeId: 'STO_fixture', ref } });
  expect(ctx.prepare).toHaveBeenCalledWith(expect.stringContaining('checkout_refs WHERE checkout_ref'));
  expect(ctx.bind).toHaveBeenCalledWith(expect.stringMatching(/^restore:/), 'restore.verified', orderId, email,
    'day', 'active', '2026-12-01T10:00:00.000Z', '2026-12-02T10:00:00.000Z', Date.parse('2026-12-01T10:00:00Z'), 1, null, 'restore.verified');
  expect(ctx.bind).toHaveBeenCalledWith(ref, orderId);
  expect(ctx.batch).toHaveBeenCalledOnce();
});

it('accepts a legacy receipt ID and the current successful subscription charge while canceling', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T11:00:00Z'));
  const ctx = setup(null);
  ctx.first.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...entitled, plan: 'monthly' });
  query.mockImplementation(({ query: operation }) => ({ data: { order: operation.includes('RestoreDay') ? null : remoteDay({
    product: { id: 'PROD_monthly' }, status: 'canceling', currentPeriodStart: '2026-12-01',
    currentPeriodEnd: '2027-01-01', currentPeriodNumber: 2, orderMerchantExternalId: null,
    payments: [{ status: 'succeeded', refundStatus: 'none', refunds: [], periodNumber: 2 }],
  }) } }));
  const response = await restore({ request: restoreRequest(), env: ctx.env });
  expect(response.status).toBe(200);
  expect(ctx.run).toHaveBeenCalledOnce();
  expect(query).toHaveBeenCalledTimes(2);
});

it.each([
  ['test', { testMode: true }],
  ['unspecified mode', { testMode: undefined }],
  ['other store', { store: { id: 'STO_other' } }],
  ['different email', { buyerEmail: 'other@example.com' }],
  ['unknown product', { product: { id: 'PROD_other' } }],
  ['other reference', { orderMerchantExternalId: null }],
  ['pending', { status: 'pending' }],
  ['expired', { updatedAt: '2026-11-29T10:00:00Z' }],
  ['refunded', { payments: [{ status: 'succeeded', refundStatus: null, refunds: [{ status: 'succeeded' }] }] }],
  ['disputed', { payments: [{ status: 'succeeded', refundStatus: 'chargeback', refunds: [] }] }],
  ['failed', { payments: [{ status: 'failed', refundStatus: null, refunds: [] }] }],
  ['unpaid subscription period', { product: { id: 'PROD_monthly' }, status: 'active',
    currentPeriodStart: '2026-12-01', currentPeriodEnd: '2027-01-01', currentPeriodNumber: 2,
    payments: [{ status: 'succeeded', refundStatus: null, refunds: [], periodNumber: 1 }] }],
])('does not backfill a %s order', async (_reason, overrides) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T11:00:00Z'));
  const ctx = setup(null);
  query.mockResolvedValue({ data: { day: [remoteDay(overrides)], recurring: [] } });
  const response = await restore({ request: restoreRequest(ref), env: ctx.env });
  expect(response.status).toBe(403);
  expect(response.headers.has('Set-Cookie')).toBe(false);
  expect(ctx.batch).not.toHaveBeenCalled();
});

it('does not issue a cookie if a refund wins the race with a successful GraphQL snapshot', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T11:00:00Z'));
  const ctx = setup(null);
  query.mockResolvedValue({ data: { day: [remoteDay()], recurring: [] } });
  const response = await restore({ request: restoreRequest(ref), env: ctx.env });
  expect(response.status).toBe(403);
  expect(ctx.batch).toHaveBeenCalledOnce();
  expect(ctx.first).toHaveBeenCalledTimes(2);
  expect(response.headers.has('Set-Cookie')).toBe(false);
});

it('rejects a locally revoked receipt without waiting for Waffo', async () => {
  const ctx = setup(null);
  ctx.revoked.mockResolvedValue({ revoked: 1 });
  const response = await restore({ request: restoreRequest(), env: ctx.env });
  expect(response.status).toBe(403);
  expect(query).not.toHaveBeenCalled();
});
