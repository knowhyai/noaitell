# Waffo Pancake Live payments

NoAITell uses its existing Waffo Pancake store. Waffo.com Limited is the Merchant
of Record and handles payments, taxes and invoices. Use Cloudflare Pages Free
and D1 Free. The integration needs no additional Cloudflare services.

## Pages runtime configuration

Build from `web` with `npm run build` and publish `dist` with its sibling
`functions/` directory. Use compatibility date `2026-11-04` and
`nodejs_compat`. The payment endpoints are under `/api/waffo/*`.

| Binding | Production value |
| --- | --- |
| `WAFFO_MERCHANT_ID` | `MER_4Ol0Zkff9a43WmPKgp3ae6` |
| `WAFFO_STORE_ID` | `STO_4ZCSNbjIGj2BxBFxKNwJGE` |
| `WAFFO_PRIVATE_KEY` | Secret. Live merchant RSA key. Accepts PKCS#8 Base64, escaped PEM or multiline PEM. |
| `WAFFO_PRODUCT_DAY` | `PROD_591e3TvzJBAPVSkKzoLqgn` · USD 4.99 for 24 hours |
| `WAFFO_PRODUCT_MONTHLY` | `PROD_6DtfrSJZalRGWPxIwDXi6j` · USD 19.90 per month |
| `WAFFO_PRODUCT_YEARLY` | `PROD_08R1ANfxaoDcb6CAjM6VaY` · USD 199.00 per year |
| `PAYMENTS_DB` | D1 binding for `noaitell-payments-live` (`08acd4bd-3afb-4c02-bc91-e3b13696d9f3`) |
| `PRO_SESSION_SECRET` | Optional runtime secret. Otherwise the server derives a separate session key from the normalized RSA key via HKDF-SHA256. |

Keep secrets in Pages runtime bindings or ignored local runtime configuration.
Changing the session secret or the underlying RSA key invalidates existing
sessions. Customers can sign back in with their purchase details.

## D1 upgrade and webhook

The production D1 already has `0001_payments.sql`. Before releasing Functions,
apply only the idempotent `0002_checkout_ref.sql` to the existing database.
This command is for the production operator during rollout:

```sh
cd web
npx --yes --package=wrangler@3.114.17 wrangler d1 execute noaitell-payments-live --remote --file=migrations/0002_checkout_ref.sql
```

The migration adds the reference mapping and indexes, and replaces the
entitlement trigger and view. Existing orders and events remain in place. The
view recognizes older recorded refunds even if the previous projector did not
update the order.

Configure the existing Live webhook at
`https://noaitell.com/api/waffo/webhook` to send RAW payloads with
`X-Waffo-Signature`. Confirm dashboard subscriptions for `order.completed`,
`subscription.activated`, `subscription.payment_succeeded`,
`subscription.renewed`, `subscription.recovered`, `subscription.canceling`,
`subscription.uncanceled`, `subscription.canceled`, `subscription.past_due`,
`subscription.plan_changed`, `refund.succeeded`, and `chargeback.filed` where
available. Access also expires directly from the recorded period end, including
when no explicit expiration notification is delivered.

The handler verifies the original body in production mode and checks the
store ID before writing. Each batch commits the event and checkout reference
before acknowledging it. D1 deduplicates repeated events. Canceling retains
access until the paid period ends. A refund or filed chargeback permanently
revokes that order, even when received out of order.

## Customer flow

- Checkout validates that the product belongs to the configured Live store.
  The browser opens the official Waffo checkout and keeps a random checkout
  reference in session storage for the same-tab return.
- When the buyer returns, the pricing page prefills the reference. The buyer
  supplies their purchase email. On another device, they can use the order ID
  from their Waffo receipt with the same email.
- Restore first checks D1. If the webhook is late, the server verifies the
  order and payment in Waffo GraphQL, writes the verified state and rechecks
  D1 before issuing an HttpOnly, Secure, SameSite=Lax cookie. The cookie has an
  order ID and keyed email fingerprint. Raw payment payloads, card data,
  checkout credentials, and user drafts are excluded from app logs.
- The cookie lasts 90 days. Its lifetime is independent of the paid period.
  The access endpoint rechecks D1 on page load and before the workbench uses
  Pro to bypass a Free limit. Sign out clears the cookie in that browser.

## Local validation

```sh
cd web
npm ci
npm run build
npm test -- --maxWorkers=1 --minWorkers=1
python3 scripts/payments-db.test.py
npx --yes --package=wrangler@3.114.17 wrangler d1 migrations apply noaitell-payments-live --local
npx --yes --package=wrangler@3.114.17 wrangler pages functions build functions --outfile /tmp/noaitell-payments-worker.js --compatibility-date=2026-11-04 --compatibility-flags=nodejs_compat
npx --yes --package=wrangler@3.114.17 wrangler pages dev dist
```
