import { createClient, plans, productFor, queryWaffo, setting } from './waffo';
import { date, dayPassEnd, isCheckoutRef, isOrderId, normalizeEmail, ranks } from './events';
import type { Env } from './platform';

interface OrderPayment {
  status: string;
  refundStatus: string | null;
  refunds: { status: string }[];
  createdAt: string;
  periodNumber?: number | null;
}

interface Order {
  id: string;
  store: { id: string } | null;
  product: { id: string } | null;
  buyerEmail: string;
  status: string;
  testMode: boolean;
  orderMerchantExternalId: string | null;
  updatedAt: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  currentPeriodNumber?: number | null;
  payments: OrderPayment[];
}

const fields = `id buyerEmail status testMode orderMerchantExternalId updatedAt
  store { id }
  `;
const payments = "status refundStatus createdAt refunds { status }";
const oneTime = `${fields} payments { ${payments} } product: onetimeProduct { id }`;
const subscription = `${fields} payments { ${payments} periodNumber }
  product: subscriptionProduct { id } currentPeriodStart currentPeriodEnd currentPeriodNumber`;

function verifiedPayment(order: Order, reference: string, email: string, storeId: string, env: Env) {
  if (!isOrderId(order.id) || (isCheckoutRef(reference) ? order.orderMerchantExternalId !== reference : order.id !== reference) ||
      order.testMode !== false || order.store?.id !== storeId ||
      typeof order.buyerEmail !== 'string' || normalizeEmail(order.buyerEmail) !== email) return null;

  const plan = plans.find(candidate => order.product?.id && order.product.id === productFor(candidate, env));
  // The current paid period must be supported by an actual successful charge.
  // Any successful refund or non-clear refund status prevents a fallback grant.
  if (!plan || !Array.isArray(order.payments) || order.payments.some(payment =>
    (payment.refundStatus !== null && payment.refundStatus !== 'none') ||
    !Array.isArray(payment.refunds) || payment.refunds.some(refund => refund.status === 'succeeded'))) return null;
  const paid = order.payments.filter(payment => payment.status === 'succeeded');
  const updated = date(order.updatedAt);
  if (!updated) return null;
  let start: string | null;
  let end: string | null;
  let status: 'active' | 'canceling';
  if (plan === 'day') {
    if (order.status !== 'completed' || !paid.length) return null;
    start = updated; // The completed one-time order's last state transition.
    end = dayPassEnd(start);
    status = 'active';
  } else {
    if (order.status !== 'active' && order.status !== 'canceling') return null;
    status = order.status;
    start = date(order.currentPeriodStart);
    end = date(order.currentPeriodEnd);
    if (!start || !end || order.currentPeriodNumber === 0 || !paid.some(payment =>
      order.currentPeriodNumber == null ? !!date(payment.createdAt) && Date.parse(payment.createdAt) >= Date.parse(start!)
        : payment.periodNumber === order.currentPeriodNumber)) return null;
  }
  const now = Date.now();
  if (Date.parse(start) > now || Date.parse(end) <= now) return null;
  return {
    id: `restore:${order.id}:${plan}:${status}:${updated}:${start}:${end}`, type: 'restore.verified', orderId: order.id,
    checkoutRef: isCheckoutRef(order.orderMerchantExternalId) ? order.orderMerchantExternalId : undefined,
    email, plan, status, start, end, time: Date.parse(updated), rank: ranks[status]!,
  };
}

export async function lookupPayment(env: Env, reference: string, email: string) {
  const storeId = setting(env, 'WAFFO_STORE_ID');
  if (!storeId) throw new Error('Missing Waffo store');
  const client = createClient(env);
  let candidates: Order[];
  if (isCheckoutRef(reference)) {
    const { day, recurring } = await queryWaffo<{ day: Order[]; recurring: Order[] }>(client,
      `query RestoreByReference($storeId: String!, $ref: String!) {
        day: onetimeOrders(storeId: $storeId, filter: { orderMerchantExternalId: { eq: $ref } }, limit: 5) { ${oneTime} }
        recurring: subscriptionOrders(storeId: $storeId, filter: { orderMerchantExternalId: { eq: $ref } }, limit: 5) { ${subscription} }
      }`, { storeId, ref: reference });
    candidates = [...day, ...recurring];
  } else {
    const result = await Promise.allSettled([
      queryWaffo<{ order: Order | null }>(client,
        `query RestoreDay($id: String!) { order: onetimeOrder(id: $id) { ${oneTime} } }`, { id: reference }),
      queryWaffo<{ order: Order | null }>(client,
        `query RestoreSubscription($id: String!) { order: subscriptionOrder(id: $id) { ${subscription} } }`, { id: reference }),
    ]);
    candidates = result.flatMap(entry => entry.status === 'fulfilled' && entry.value.order ? [entry.value.order] : []);
    if (!candidates.length && result.some(entry => entry.status === 'rejected')) throw new Error('Waffo lookup failed');
  }
  return candidates.flatMap(order => {
    const payment = verifiedPayment(order, reference, email, storeId, env);
    return payment ? [payment] : [];
  }).sort((a, b) => b.end.localeCompare(a.end));
}
