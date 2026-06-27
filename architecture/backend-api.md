# Backend API Architecture

## Purpose

`server/` is the trusted backend for identity, roles, user-owned data, admin
operations, XP, coins, memberships, nutrition, workouts, and notifications.

## Main Files

| Path | Responsibility |
| --- | --- |
| `server/src/server.ts` | Express app setup, middleware order, router mounts |
| `server/src/swagger.ts` | OpenAPI spec served at `/docs` |
| `server/src/controllers/` | HTTP route handlers |
| `server/src/services/` | Domain services and transaction-heavy logic |
| `server/src/db/` | Drizzle schema |
| `server/drizzle/` | SQL migrations and snapshots |
| `server/src/middleware/` | Auth, roles, rate limits |

## Request Flow

```text
HTTP request
  -> CORS
  -> route-specific public handlers where applicable
  -> globalRateLimiter
  -> express.json()
  -> authmiddleware for protected groups
  -> API/read/write/feature rate limiters
  -> role middleware when needed
  -> controller validation
  -> service or Drizzle query
  -> JSON response
```

## Public Routes

- `GET /docs`
- `GET /health`
- `GET /`
- Auth routes under `/signup`, `/login`, `/auth/*`
- `GET /shop/rewards/ads/ssv` for AdMob server-side verification

## Protected Route Groups

- `/profile`
- `/categories`
- `/tasks`
- `/posts`
- `/hydration`
- `/workouts`
- `/food`
- `/foods`
- `/shop`
- `/notifications`
- `/dashboard/stats`
- `/admin/*`

## Security Boundaries

- JWT auth is handled by `authmiddleware`.
- Admin routes use `requireAdmin`, which reads the current role from the DB.
- Premium meal scan uses `requirePremiumOrAdmin`.
- User-owned controllers scope records by `req.userId.id`.
- Client-side route guards improve UX but are not security boundaries.

## Rate Limiting

`server/src/middleware/rateLimiter.ts` defines shared and feature-specific
limiters. Auth routes use email/IP keys; authenticated API routes prefer user id.
Sensitive writes use strict write budgets.

## API Docs

Swagger is served at `/docs`. Keep `server/src/swagger.ts` in sync whenever
routes, request bodies, query params, or response shapes change.
