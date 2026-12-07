"""Exercise the actual D1 SQLite schema, transaction and entitlement rules."""
import sqlite3
import unittest
from pathlib import Path


class PaymentsDatabaseTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.migrations = Path(__file__).parents[1] / 'migrations'
        self.db.executescript((self.migrations / '0001_payments.sql').read_text())
        self.migrate()

    def migrate(self):
        self.db.executescript((self.migrations / '0002_checkout_ref.sql').read_text())

    def event(self, id='e1', status='active', time=1, rank=1, end='2099-12-01T00:00:00Z', order='o1', plan='monthly', kind='test'):
        self.db.execute('''INSERT INTO payment_events
          (id,event_type,order_id,email,plan,status,period_start,period_end,event_time,state_rank)
          VALUES (?, ?, ?, 'buyer@example.com', ?, ?, '2020-11-01T00:00:00Z', ?, ?, ?)
          ON CONFLICT(id) DO NOTHING''', (id, kind, order, plan, status, end, time, rank))

    def status(self):
        return self.db.execute('SELECT status, period_end FROM entitlements WHERE order_id="o1"').fetchone()

    def test_duplicate_and_receipt_do_not_extend_period(self):
        self.event()
        self.event(end='2100-12-01T00:00:00Z')
        self.event(id='receipt', status=None, time=3, rank=0, end=None)
        self.assertEqual(self.status(), ('active', '2099-12-01T00:00:00Z'))
        self.assertEqual(self.db.execute('SELECT count(*) FROM payment_events').fetchone()[0], 2)

    def test_canceling_retains_access_and_canceled_revokes(self):
        self.event()
        self.event(id='e2', status='canceling', time=2, rank=2)
        self.assertEqual(self.db.execute('SELECT count(*) FROM current_entitlements').fetchone()[0], 1)
        self.event(id='e3', status='canceled', time=3, rank=4)
        self.assertEqual(self.db.execute('SELECT count(*) FROM current_entitlements').fetchone()[0], 0)

    def test_past_due_then_recovery_and_refund(self):
        self.event()
        self.event(id='e2', status='past_due', time=2, rank=3)
        self.assertEqual(self.db.execute('SELECT count(*) FROM current_entitlements').fetchone()[0], 0)
        self.event(id='e3', status='active', time=3)
        self.assertEqual(self.db.execute('SELECT count(*) FROM current_entitlements').fetchone()[0], 1)
        self.event(id='e4', status='refunded', time=4, rank=5)
        self.event(id='e5', status='active', time=5)
        self.assertEqual(self.status()[0], 'refunded')

    def test_stale_or_equal_time_activation_cannot_revive_canceled(self):
        self.event(status='canceled', time=3, rank=4)
        self.event(id='e2', time=2)
        self.event(id='e3', time=3)
        self.assertEqual(self.status()[0], 'canceled')

    def test_expired_access_and_separate_orders(self):
        self.event(end='2020-12-01T00:00:00Z')
        self.event(id='other', order='o2')
        self.assertEqual(self.db.execute('SELECT count(*) FROM current_entitlements').fetchone()[0], 1)
        self.assertEqual(self.db.execute('SELECT count(*) FROM entitlements').fetchone()[0], 2)

    def test_failed_projection_rolls_back_delivery_for_retry(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute('''INSERT INTO payment_events
              (id,event_type,order_id,email,plan,status,event_time,state_rank)
              VALUES ('bad','test','o1','buyer@example.com','invalid','active',1,1)''')
        self.assertEqual(self.db.execute('SELECT count(*) FROM payment_events').fetchone()[0], 0)

    def test_late_refund_overrides_newer_renewal_without_product_fields(self):
        self.event(time=30)
        self.event(id='refund', kind='refund.succeeded', time=10, plan=None, status='refunded', rank=5)
        self.event(id='late-renewal', time=40)
        self.assertEqual(self.status()[0], 'refunded')
        self.assertEqual(self.db.execute('SELECT count(*) FROM current_entitlements').fetchone()[0], 0)

    def test_chargeback_before_activation_blocks_even_verified_backfill(self):
        self.event(kind='chargeback.filed', status='chargeback', rank=6, plan=None)
        self.event(id='snapshot', kind='restore.verified', time=2)
        self.assertIsNone(self.status())

    def test_migration_preserves_legacy_rows_and_repairs_late_refund_visibility(self):
        self.db.executescript('DROP TABLE checkout_refs; DROP VIEW current_entitlements; DROP TRIGGER project_payment;')
        self.event(id='refund', kind='refund.succeeded', time=1, plan=None, status=None)
        self.db.execute("""INSERT INTO entitlements VALUES ('o1','buyer@example.com','monthly','active',
                        '2020-11-01','2099-12-01',20,1,'legacy')""")
        self.migrate()
        self.db.execute("INSERT INTO checkout_refs VALUES ('reference', 'o1')")
        self.migrate()
        self.assertEqual(self.db.execute('SELECT order_id FROM checkout_refs').fetchone(), ('o1',))
        self.assertEqual(self.db.execute('SELECT status, last_event_id FROM entitlements').fetchone(), ('refunded', 'refund'))
        self.assertEqual(self.db.execute('SELECT count(*) FROM current_entitlements').fetchone()[0], 0)

    def test_same_time_snapshot_can_fill_missing_period_without_extending_known_period(self):
        self.event(end=None)
        self.event(id='snapshot', kind='restore.verified')
        self.event(id='too-long', kind='restore.verified', end='2100-12-01T00:00:00Z')
        self.assertEqual(self.status(), ('active', '2099-12-01T00:00:00Z'))


if __name__ == '__main__':
    unittest.main()
