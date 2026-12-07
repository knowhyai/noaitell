import { createClient, isPlan, productFor, setting, verifyCheckoutProduct } from '../../lib/waffo';
import { json, readFields } from '../../lib/payment-http';
import type { Context } from '../../lib/platform';

export async function onRequest({ request, env }: Context): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' });
  const input = await readFields(request, ['plan']);
  if (input instanceof Response) return input;
  if (!isPlan(input.plan)) return json({ error: 'Choose day, monthly, or yearly' }, 400);

  const productId = productFor(input.plan, env);
  const storeId = setting(env, 'WAFFO_STORE_ID');
  if (!productId || !storeId) return json({ error: 'This plan is temporarily unavailable.' }, 503);

  try {
    const client = createClient(env);
    await verifyCheckoutProduct(client, storeId, productId, input.plan);
    const orderRef = `NAT_${crypto.randomUUID()}`;
    const session = await client.checkout.anonymous.create({
      productId, currency: 'USD', successUrl: 'https://noaitell.com/pricing/?checkout=success',
      orderMerchantExternalId: orderRef, metadata: { noaitellPlan: input.plan },
    });
    const url = new URL(session.checkoutUrl);
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        !['pancake.waffo.ai', 'checkout.waffo.ai'].includes(url.hostname) ||
        [...url.searchParams].some(([key, value]) => key.toLowerCase() === 'test' && value.toLowerCase() === 'true')) {
      throw new Error('Invalid checkout URL');
    }
    return json({ checkoutUrl: url.href, orderRef });
  } catch {
    // Upstream errors can contain signed request details.
    return json({ error: 'Checkout is temporarily unavailable. Please try again later.' }, 502);
  }
}
