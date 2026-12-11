# Kazia — Telecom provider integration requirements

This document defines the interface information required before implementing a real MTN Syria or Syriatel adapter. It intentionally contains no invented endpoints, credentials, request fields, or success codes.

## Required provider package

For each network, obtain from the operator or authorized distributor:
- Executed reseller/integration agreement and legal entity details.
- Current API specification and sandbox base URL.
- Authentication method, request signing, key rotation, IP restrictions, TLS requirements.
- Product identifiers, denominations, pricing, wholesale cost and service limits.
- Submit-top-up request and response schemas.
- Idempotency and provider transaction-reference rules.
- Query-transaction-status endpoint and final-state semantics.
- Signed webhook/callback format, timestamp tolerance, replay protection and retry policy.
- Timeout, rate-limit and outage behavior.
- Daily reconciliation/export format, settlement schedule, refund/cancellation process.
- Production support contact and escalation SLA.

## Adapter contract

The backend adapter must implement:
- `validateRecipient`: normalize and verify network/number compatibility using official rules.
- `getProducts`: return only operator-authorized product IDs and denominations.
- `submitTopup`: submit once with a stable idempotency reference.
- `getTransaction`: resolve ambiguous timeouts without submitting again.
- `verifyWebhook`: validate the provider's documented signature and replay controls.
- `reconcile`: import provider statements and compare every provider reference with Kazia orders.

Never infer a final success from HTTP 200 alone. Only the documented provider final status, validated callback, or verified status-query result can settle an order.

## State and money invariants

- One Kazia order maps to at most one provider transaction.
- Retrying an HTTP request must not create a second top-up.
- A timeout is `UNKNOWN/PENDING`, not a failure and not a success.
- Provider references are unique and stored with the order.
- Customer debit/reservation and reversal must be ledger-backed, atomic and idempotent.
- A final success is immutable; corrections require a separately audited compensating transaction.
- Reconciliation exceptions must create alerts and remain visible to finance/admin users.

## Acceptance test matrix

| Scenario | Expected result |
|---|---|
| Valid recipient + provider success | One order settles SUCCESS once |
| Provider rejects before execution | FAILED; no success settlement |
| Network timeout after submit | PENDING/UNKNOWN; query provider before retry |
| Duplicate client idempotency key | Return original order; no second execution |
| Duplicate provider callback | Idempotent acknowledgement; no duplicate ledger entry |
| Invalid callback signature | Reject and log security event |
| Late success after timeout | Query/reconcile then settle once |
| Provider success but missing reference | Hold for manual reconciliation; do not settle silently |
| Price/catalog changed after order | Use the immutable order-time price/cost snapshot |
| Provider balance unavailable | Reject before execution; do not debit customer |

## Security

Provider secrets belong only in the production secret manager. Never commit them to Git, put them in Vite variables, return them from health endpoints, or embed them in the Android app. Sandbox and production credentials must be separate. Rotate credentials after staff changes or suspected exposure.
