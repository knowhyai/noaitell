import type { Database } from './platform';
import type { Plan } from './waffo';

export interface Entitlement {
  orderId: string;
  email: string;
  plan: Plan;
  periodEnd: string;
}

interface EventRecord {
  id: string;
  legacyId?: string;
  type: string;
  orderId: string;
  checkoutRef?: string;
  email: string;
  plan: Plan | null;
  status: string | null;
  start: string | null;
  end: string | null;
  time: number;
  rank: number;
}

export function recordPayment(db: Database, event: EventRecord) {
  const insert = db.prepare(`INSERT INTO payment_events
    (id, event_type, order_id, email, plan, status, period_start, period_end, event_time, state_rank)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM payment_events WHERE id = ? AND event_type = ?)
    ON CONFLICT(id) DO NOTHING`)
    .bind(event.id, event.type, event.orderId, event.email, event.plan, event.status,
      event.start, event.end, event.time, event.rank, event.legacyId ?? null, event.type);
  if (!event.checkoutRef) return insert.run();
  return db.batch([insert, db.prepare(`INSERT INTO checkout_refs (checkout_ref, order_id)
    VALUES (?, ?) ON CONFLICT DO NOTHING`).bind(event.checkoutRef, event.orderId)]);
}

export function currentEntitlement(db: Database, reference: string, options: { email?: string; checkout?: boolean } = {}) {
  const { email, checkout } = options;
  const order = checkout ? 'order_id IN (SELECT order_id FROM checkout_refs WHERE checkout_ref = ?)' : 'order_id = ?';
  const values = email === undefined ? [reference] : [reference, email];
  return db.prepare(`SELECT order_id AS orderId, email, plan, period_end AS periodEnd
    FROM current_entitlements WHERE ${order}${email === undefined ? '' : ' AND email = ?'}
    ORDER BY period_end DESC, order_id LIMIT 1`).bind(...values).first<Entitlement>();
}

export async function isRevoked(db: Database, orderId: string) {
  return !!await db.prepare(`SELECT 1 AS revoked FROM payment_events WHERE order_id = ?
    AND (event_type IN ('refund.succeeded', 'chargeback.filed') OR status IN ('refunded', 'chargeback'))
    LIMIT 1`).bind(orderId).first<{ revoked: number }>();
}
