# Shop Architecture

## Request Flow

`ShopScreen` -> React Query hooks -> `src/api/shop.ts` -> Express `shopRouter` ->
`shop.service.ts` -> PostgreSQL through Drizzle.

The mobile app renders server state. It never calculates a trusted balance,
grants ownership, or activates a membership.

## Domain Model

- `user_wallets`: current coin balance for fast reads.
- `coin_transactions`: immutable balance ledger and idempotency record.
- `ad_reward_claims`: daily reward claims used to enforce the daily limit.
- `shop_banners`: server-managed banner catalog.
- `user_banners`: permanent banner ownership.
- `membership_plans`: server-managed plan catalog with prices in minor units.
- `membership_orders`: payment attempts. New orders remain `pending`.
- `user_subscriptions`: paid membership periods created by a payment webhook.

## Transaction Rules

- Reward and purchase operations lock the user's wallet row.
- Every write requires a per-action idempotency key.
- Banner ownership has a unique `(user_id, banner_id)` constraint.
- The coin ledger records the signed amount and resulting balance.
- The database enforces ten ad rewards per UTC day; HTTP rate limiting adds a
  second abuse-control layer.

## HTTP API

- `GET /shop`: wallet, reward status, plan catalog, banners, ownership, and the
  active subscription.
- `POST /shop/rewards/ads/claim`: credit a completed ad reward.
- `POST /shop/banners/:bannerId/purchase`: atomically spend coins and grant
  ownership.
- `POST /shop/memberships/:planId/orders`: create a pending membership order.

## Production Integrations

Before release, the ad claim endpoint should validate an ad-network completion
token or receive a signed server callback. The current endpoint provides the
wallet, ledger, idempotency, and daily-limit architecture but does not verify an
external ad network.

Membership activation must only happen from a verified payment-provider
webhook. That webhook should mark the order `paid`, create or extend a
subscription, and update premium entitlements in one database transaction.
