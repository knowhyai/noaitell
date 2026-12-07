import { isPlan, type Plan } from './waffo';

export interface PaymentEvent {
  id: string; eventId?: string; timestamp: string; eventType: string; storeId: string; mode: string;
  data: {
    orderId: string; buyerEmail?: string; productName?: string;
    currentPeriodStart?: string; currentPeriodEnd?: string; paymentTimestamp?: string;
    orderMetadata?: Record<string, unknown>;
    orderMerchantExternalId?: string; paymentStatus?: string; orderStatus?: string;
    periodNumber?: number;
  };
}
const statuses = new Map<string, string>([
  ['subscription.activated', 'active'], ['subscription.renewed', 'active'],
  ['subscription.recovered', 'active'], ['subscription.uncanceled', 'active'],
  ['subscription.plan_changed', 'active'], ['subscription.canceling', 'canceling'],
  ['subscription.canceled', 'canceled'], ['subscription.expired', 'expired'],
  ['subscription.past_due', 'past_due'], ['refund.succeeded', 'refunded'],
  ['chargeback.filed', 'chargeback'], ['order.completed', 'active'],
]);
export const ranks: Record<string, number> = {
  active: 1, canceling: 2, past_due: 3, canceled: 4, expired: 4, refunded: 5, chargeback: 6,
};
const names = new Map<string, Plan>([
  ['NoAITell Pro Day Pass', 'day'], ['NoAITell Pro Monthly', 'monthly'], ['NoAITell Pro Yearly', 'yearly'],
]);
export const isPaymentEvent = (type: string) => statuses.has(type) || type === 'subscription.payment_succeeded';
export const isOrderId = (value: unknown): value is string => typeof value === 'string' && /^ORD_[A-Za-z0-9]{1,120}$/.test(value);
export const isCheckoutRef = (value: unknown): value is string =>
  typeof value === 'string' && /^NAT_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function date(value?: string | null): string | null {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
}

export function dayPassEnd(start: string): string {
  return new Date(Date.parse(start) + 86_400_000).toISOString();
}

export function project(event: PaymentEvent) {
  const status = statuses.get(event.eventType) ?? null;
  const terminal = status === 'refunded' || status === 'chargeback';
  if (!event.id || !event.data?.orderId || !Number.isFinite(Date.parse(event.timestamp)) ||
      (!terminal && typeof event.data.buyerEmail !== 'string')) throw new Error('Invalid event');

  const metadataPlan = event.data.orderMetadata?.noaitellPlan;
  const plan = names.get(event.data.productName ?? '') ?? (isPlan(metadataPlan) ? metadataPlan : null);
  const dayPayment = plan === 'day' && event.eventType === 'order.completed' &&
    (!event.data.paymentStatus || event.data.paymentStatus === 'succeeded') &&
    (!event.data.orderStatus || event.data.orderStatus === 'completed');
  const start = dayPayment ? date(event.data.paymentTimestamp) ?? date(event.timestamp) : date(event.data.currentPeriodStart);
  const end = dayPayment && start ? dayPassEnd(start) : date(event.data.currentPeriodEnd);
  const grantsAccess = event.eventType === 'order.completed' ? dayPayment :
    plan !== 'day' && !(status === 'active' && event.data.periodNumber === 0);
  return {
    plan: isPaymentEvent(event.eventType) && (grantsAccess || terminal) ? plan : null,
    status: grantsAccess || terminal || status !== 'active' ? status : null,
    rank: status ? ranks[status]! : 0,
    email: typeof event.data.buyerEmail === 'string' ? normalizeEmail(event.data.buyerEmail) : '',
    start, end, time: Date.parse(event.timestamp),
  };
}
