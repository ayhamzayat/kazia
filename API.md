# Kazia API v1

Base path: `/api/v1`

All request and response bodies use JSON. Authenticated endpoints require:
`Authorization: Bearer <JWT>`

## Public
- `GET /health` — server/provider readiness.
- `GET /api/v1/services` — active services only.
- `POST /api/v1/auth/register` — create customer account.
- `POST /api/v1/auth/login` — login and receive a 12-hour JWT.

## Customer
- `GET /api/v1/me` — profile and wallet summary.
- `GET /api/v1/wallet` — wallet balance.
- `GET /api/v1/orders` — latest 50 customer orders.
- `POST /api/v1/orders` — request a top-up. Requires `serviceId`, `recipient`, `amount`, and unique `idempotencyKey`.

## Administrator
- `GET /api/v1/admin/overview` — summary counts; ADMIN role required.

## Important implementation state
The API foundation, authentication, PostgreSQL data model, and provider interface are present. Order creation intentionally fails closed until the RTC merchant API contract is verified and implemented. The seed services are disabled by default. Never mark an order successful based only on an HTTP request being accepted; confirm the provider result and reconcile pending orders.
