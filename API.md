# Kazia API v1

Base path: `/api/v1`

All request and response bodies use JSON. Authenticated endpoints require:
`Authorization: Bearer <JWT>`

## Public
- `GET /health` — Kazia API and database service status.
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

## Independent provider architecture
Kazia owns its catalog, pricing, users, wallets, orders, and API. The provider adapter contract is internal and network-oriented (MTN / SYRIATEL), with no dependency on a third-party reseller platform.

Live top-ups remain disabled until a direct, authorized carrier or distributor integration is implemented and tested. Never mark an order successful based only on an HTTP request being accepted; confirm the provider result and reconcile pending orders. Never store provider credentials in Android or browser code.
