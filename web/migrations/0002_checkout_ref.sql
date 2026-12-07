-- Keep existing orders and receipts intact. A separate index table makes the
-- migration re-runnable without ALTER TABLE ADD COLUMN.
CREATE TABLE IF NOT EXISTS checkout_refs (
  checkout_ref TEXT NOT NULL,
  order_id TEXT NOT NULL,
  PRIMARY KEY (checkout_ref, order_id)
);
CREATE INDEX IF NOT EXISTS payment_revocations ON payment_events(order_id)
  WHERE event_type IN ('refund.succeeded', 'chargeback.filed') OR status IN ('refunded', 'chargeback');
CREATE INDEX IF NOT EXISTS payment_order ON payment_events(order_id);

-- A revocation is terminal even if it arrives before activation, carries no
-- product information, or has an earlier timestamp than a renewal.
DROP TRIGGER IF EXISTS project_payment;
CREATE TRIGGER project_payment AFTER INSERT ON payment_events
BEGIN
  UPDATE entitlements SET status = NEW.status, state_time = max(state_time, NEW.event_time),
    state_rank = NEW.state_rank, last_event_id = NEW.id
  WHERE order_id = NEW.order_id AND status NOT IN ('refunded', 'chargeback')
    AND NEW.status IN ('refunded', 'chargeback');

  INSERT INTO entitlements (order_id, email, plan, status, period_start, period_end, state_time, state_rank, last_event_id)
  SELECT NEW.order_id, NEW.email, NEW.plan, NEW.status, NEW.period_start, NEW.period_end, NEW.event_time, NEW.state_rank, NEW.id
  WHERE NEW.plan IS NOT NULL AND NEW.status IS NOT NULL
    AND (NEW.status IN ('refunded', 'chargeback') OR NOT EXISTS (
      SELECT 1 FROM payment_events WHERE order_id = NEW.order_id
        AND (event_type IN ('refund.succeeded', 'chargeback.filed') OR status IN ('refunded', 'chargeback'))
    ))
  ON CONFLICT(order_id) DO UPDATE SET
    email = excluded.email,
    plan = excluded.plan,
    status = excluded.status,
    period_start = COALESCE(excluded.period_start, entitlements.period_start),
    period_end = COALESCE(excluded.period_end, entitlements.period_end),
    state_time = excluded.state_time,
    state_rank = excluded.state_rank,
    last_event_id = excluded.last_event_id
  WHERE entitlements.status NOT IN ('refunded', 'chargeback') AND
    (excluded.state_time > entitlements.state_time OR
      (excluded.state_time = entitlements.state_time AND excluded.state_rank > entitlements.state_rank) OR
      (excluded.state_time = entitlements.state_time AND excluded.status = entitlements.status AND
       (entitlements.period_start IS NULL OR entitlements.period_end IS NULL) AND
       excluded.period_start IS NOT NULL AND excluded.period_end IS NOT NULL));
END;

-- Repair older projections where a newer renewal had hidden a late revocation.
UPDATE entitlements AS entitlement
SET (status, state_rank, state_time, last_event_id) = (
  SELECT
    CASE WHEN event_type = 'chargeback.filed' OR status = 'chargeback' THEN 'chargeback' ELSE 'refunded' END,
    CASE WHEN event_type = 'chargeback.filed' OR status = 'chargeback' THEN 6 ELSE 5 END,
    max(entitlement.state_time, event_time), id
  FROM payment_events
  WHERE order_id = entitlement.order_id
    AND (event_type IN ('refund.succeeded', 'chargeback.filed') OR status IN ('refunded', 'chargeback'))
  ORDER BY event_time DESC, id DESC LIMIT 1
)
WHERE entitlement.status NOT IN ('refunded', 'chargeback')
  AND EXISTS (
    SELECT 1 FROM payment_events WHERE order_id = entitlement.order_id
      AND (event_type IN ('refund.succeeded', 'chargeback.filed') OR status IN ('refunded', 'chargeback'))
  );

-- Consult the event log even when a terminal event arrived before activation.
DROP VIEW IF EXISTS current_entitlements;
CREATE VIEW current_entitlements AS
SELECT e.* FROM entitlements e
WHERE e.status IN ('active', 'canceling')
  AND julianday(e.period_start) <= julianday('now') AND julianday(e.period_end) > julianday('now')
  AND NOT EXISTS (
    SELECT 1 FROM payment_events WHERE order_id = e.order_id
      AND (event_type IN ('refund.succeeded', 'chargeback.filed') OR status IN ('refunded', 'chargeback'))
  );
