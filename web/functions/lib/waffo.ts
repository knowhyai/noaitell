// Server-only. Never import from src/.
import process from 'node:process';
import { createPrivateKey } from 'node:crypto';
import { WaffoPancake, type GraphQLParams } from '@waffo/pancake-ts';
import type { Env } from './platform';

export const plans = ['day', 'monthly', 'yearly'] as const;
export type Plan = typeof plans[number];
export const isPlan = (value: unknown): value is Plan => plans.some(plan => plan === value);

export function setting(env: Env, key: Exclude<keyof Env, 'PAYMENTS_DB'>) {
  return env[key] || process.env[key];
}

export function normalizePrivateKey(raw: string): string {
  const value = raw.replace(/\\n/g, '\n').trim();
  const key = value.startsWith('-----BEGIN')
    ? createPrivateKey(value)
    : createPrivateKey({ key: Buffer.from(value, 'base64'), format: 'der', type: 'pkcs8' });
  if (key.asymmetricKeyType !== 'rsa') throw new Error('Expected an RSA key');
  return key.export({ format: 'pem', type: 'pkcs8' }).toString();
}

export function createClient(env: Env) {
  const merchantId = setting(env, 'WAFFO_MERCHANT_ID');
  const privateKey = setting(env, 'WAFFO_PRIVATE_KEY');
  if (!merchantId || !privateKey) throw new Error('Payments are not configured');
  // The gateway derives the API key's mode independently of this setting.
  return new WaffoPancake({ merchantId, privateKey: normalizePrivateKey(privateKey), environment: 'prod' });
}

export function productFor(plan: Plan, env: Env): string | undefined {
  const id = setting(env, plan === 'day' ? 'WAFFO_PRODUCT_DAY' :
    plan === 'monthly' ? 'WAFFO_PRODUCT_MONTHLY' : 'WAFFO_PRODUCT_YEARLY');
  return id && /^PROD_[A-Za-z0-9]+$/.test(id) ? id : undefined;
}

export async function queryWaffo<T>(client: WaffoPancake, query: string, variables: GraphQLParams['variables']) {
  const result = await client.graphql.query<T>({ query, variables });
  if (!result.data || result.errors?.length) throw new Error('Waffo lookup failed');
  return result.data;
}

export async function verifyCheckoutProduct(client: WaffoPancake, storeId: string, productId: string, plan: Plan) {
  // API-key permissions can span multiple stores. Verify ownership before creating a session.
  const field = plan === 'day' ? 'onetimeProducts' : 'subscriptionProducts';
  const { store } = await queryWaffo<{
    store: { id: string; prodEnabled: boolean; products: { id: string; status: string }[] } | null;
  }>(client, `query CheckoutProduct($storeId: String!) {
    store(id: $storeId) { id prodEnabled products: ${field} { id status } }
  }`, { storeId });
  if (store?.id !== storeId || store.prodEnabled !== true ||
      !store.products.some(product => product.id === productId && product.status === 'active')) {
    throw new Error('Invalid checkout product');
  }
}
