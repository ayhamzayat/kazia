# Kazia API v1

Base path: `/api/v1`

All request and response bodies use JSON. Authenticated endpoints require:
`Authorization: Bearer <JWT>`

## Public
- `GET /health` — Kazia API and database service status.
- `GET /api/v1/services` — active services only.
- `POST /api/v1/auth/register` — create a CUSTOMER account in the shared Kazia database. Production registration requires successful phone-ownership OTP verification.
- `POST /api/v1/auth/otp/request` — request an SMS verification code for a Syrian mobile number when the Twilio Verify provider is configured.
- `POST /api/v1/auth/otp/verify` — verify the SMS code and return a short-lived `verificationToken`; include this token in registration in production. Android registration now exposes this flow. Development mode may allow registration without the token; production rejects unverified phone numbers.
- `POST /api/v1/auth/login` — shared login for CUSTOMER, AGENT, and ADMIN accounts; returns the account role and a 12-hour JWT. The website routes the signed-in user to the matching customer, agent, or admin area. Android and website use the same account database and credentials.

## Customer
- `GET /api/v1/me` — profile and wallet summary.
- `GET /api/v1/wallet` — wallet balance.
- `GET /api/v1/orders` — latest 50 customer orders.
- `GET /api/v1/orders/:id` — details for one order owned by the authenticated customer; returns 404 for orders belonging to other accounts.
- `POST /api/v1/orders` — request a top-up. Requires `serviceId`, `recipient`, `amount`, and unique `idempotencyKey`.

## Administrator
- `GET /api/v1/admin/overview` — summary counts; ADMIN role required.
- `GET /api/v1/admin/system/readiness` — production blockers and carrier integration status; does not expose secrets.

## Independent provider architecture
Kazia owns its catalog, pricing, users, wallets, orders, and API. The provider adapter contract is internal and network-oriented (MTN / SYRIATEL), with no dependency on a third-party reseller platform.

Live top-ups remain disabled until a direct, authorized carrier or distributor integration is implemented and tested. The legacy shared-secret settlement endpoint is development-only; production callbacks are disabled until the provider's documented signature and replay-protection scheme is implemented. Never mark an order successful based only on an HTTP request being accepted; confirm the provider result and reconcile pending orders. Never store provider credentials in Android or browser code.


## Admin API (ADMIN role required)

All admin endpoints require `Authorization: Bearer <token>`.

### Services
- `GET /api/v1/admin/services` — list all services, including disabled ones.
- `POST /api/v1/admin/services` — create a service. Required: `code`, `name`, `category`, `provider` (`MTN` or `SYRIATEL`). Optional: `description`, `isActive`, `requiresPhone`, `price`, `denominations`.
- `PATCH /api/v1/admin/services/:id` — update service fields.
- `DELETE /api/v1/admin/services/:id` — safely disable a service; historical orders are retained.

### Users and agents
- `GET /api/v1/admin/users?q=<name-or-phone>&role=AGENT` — list users, optionally filtered by role or search text.
- `PATCH /api/v1/admin/users/:id` — update `role` (`CUSTOMER`, `AGENT`, `ADMIN`) and/or `isActive`.

### Orders
- `GET /api/v1/admin/orders?status=PENDING` — list orders, optionally filtered by status.
- `PATCH /api/v1/admin/orders/:id` — review a request by setting `PENDING`, `PROCESSING`, or `FAILED`, with optional `failureReason`.

These management endpoints do not perform telecom top-ups and do not mark an order as successful. Live fulfillment remains disabled until a direct, authorized operator/distributor integration is configured and verified.


## Internal wallet ledger

All wallet movements are controlled by the administrator and recorded in the immutable ledger. Customer-to-customer wallet transfers are not supported. These movements do not execute external telecom top-ups.

- `GET /api/v1/wallet/transactions` — latest 100 immutable ledger entries for the signed-in user's wallet.
- `POST /api/v1/admin/wallets/:userId/adjust` — ADMIN-only credit/debit. Body: `direction` (`CREDIT` or `DEBIT`), positive `amount`, unique `idempotencyKey`, required `description`. Insufficient funds prevent debits.
- `GET /api/v1/admin/ledger` — ADMIN-only ledger, optional `userId`, `direction`, `type`, and `limit` filters.
- `GET /api/v1/admin/ledger/summary` — ADMIN-only aggregate credits, debits, and current wallet balances.

Every balance change and its ledger entry are committed in one serializable database transaction. Ledger rows are append-only at the application API level; never edit or delete them to correct a balance. Use a new compensating adjustment with a clear description. Reuse of an idempotency key is rejected to prevent duplicate movements.


## Agent commissions and financial reports

- `PATCH /api/v1/admin/users/:id` accepts `commissionRate` (0–100 percent); it is configurable for agent accounts and stored as a percentage of order gross profit.
- `GET /api/v1/admin/commissions` lists recorded commissions; optional `agentId`, `from`, `to`, `limit`.
- `GET /api/v1/admin/reports/financial?period=day|month&from=ISO&to=ISO` returns successful-order sales, recorded cost, gross profit, commissions, and net profit. Defaults to the last 30 days.
- `POST /api/v1/internal/orders/:id/settle` is a private provider callback protected by `PROVIDER_WEBHOOK_SECRET`; it accepts only provider-reported `SUCCESS` or `FAILED`. Successful agent orders calculate commission as `max(sellPrice - costPrice, 0) * commissionRate / 100`, credit the agent wallet, and write a commission ledger entry in the same transaction. This endpoint remains disabled (503) until the secret and authorized provider integration are configured.
- Service `costPrice` and order `costPrice` are wholesale-cost snapshots used for margin reporting. Configure costs before real order processing; historical orders default to zero cost.


### Agent assignment

- `PATCH /api/v1/admin/users/:id` also accepts `agentId` (an active AGENT account) to assign a customer to an agent, or `null` to unassign.
- Commissions are credited to the assigned agent when that customer's order is confirmed successful by the authorized provider callback. Orders placed by an agent account itself also earn commission for that agent.


### Agent account statements

- `GET /api/v1/agent/statement` — authenticated AGENT-only statement for the signed-in agent. Optional query: `from`, `to` (ISO dates), and `limit` (1–200). Returns agent profile, assigned-customer count and assigned customers list (id, name, phone, active status), current wallet balance, commission totals, commission history, and matching commission ledger entries.
- `GET /api/v1/agent/customers/:customerId/orders` — AGENT-only read access to the latest orders (default 50, maximum 100) for a customer currently assigned to the signed-in agent. Returns the assigned customer profile and order/service details. Requests for customers outside the agent assignment return 404. This endpoint cannot modify order status or trigger fulfillment.
- `GET /api/v1/admin/agents/:id/statement` — ADMIN-only version of the same statement for a selected agent; supports the same filters.
- These endpoints are read-only and use the commission records and immutable wallet ledger. Commission amounts are credited to the agent wallet when a provider callback confirms a successful order; this is not an unpaid-liability or cash-settlement workflow. Wallet balance can also reflect other ledger movements.


## Customer phone verification (production)

- `POST /api/v1/auth/otp/request` — body: `{ "phone": "09xxxxxxxx" }`; requests an SMS verification using the server-side Twilio Verify service.
- `POST /api/v1/auth/otp/verify` — body: `{ "phone": "09xxxxxxxx", "code": "123456" }`; returns a short-lived `verificationToken` only after the SMS provider approves the code.
- Production `POST /api/v1/auth/register` requires the matching `verificationToken`. Verification tokens expire after 10 minutes.
- Configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_VERIFY_SERVICE_SID` as server environment secrets. Never commit real values or expose them to the browser or Android application.
- Syrian local numbers in the `09xxxxxxxx` format are converted to the international `+9639xxxxxxxx` format before requesting verification. Confirm that the chosen SMS provider and account are authorized and can deliver to the intended destination before enabling production signup.


## Shared website and Android accounts

- A customer account created in the Android app is stored in the same PostgreSQL `User` table used by the website and appears in the ADMIN users list automatically.
- Customers can sign in to the website with the same phone number and password used in Android. The website loads only the signed-in customer's profile, wallet, and orders through authenticated self-service endpoints.
- The website's shared sign-in checks the role returned by `POST /api/v1/auth/login`: CUSTOMER opens the personal account, AGENT opens the agent portal, and ADMIN opens the administration dashboard.
- ADMIN-only endpoints remain protected by server-side role checks. Customer-facing endpoints derive the user ID from the verified JWT and do not accept a browser-supplied user ID to select another account.
- The website session uses browser session storage; Android stores its own token locally. Both tokens represent the same server-side account and permissions.
