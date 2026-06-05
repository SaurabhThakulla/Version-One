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
  Production claims also store AdMob's globally unique transaction ID.
- `shop_banners`: server-managed banner catalog.
- `user_banners`: permanent banner ownership.
- `membership_plans`: server-managed cash plans plus coin pass pricing.
- `membership_orders`: cash or coin payment attempts.
- `user_subscriptions`: paid membership periods, including queued extensions.

## Transaction Rules

- Reward and purchase operations lock the user's wallet row.
- Every write requires a per-action idempotency key.
- Banner ownership has a unique `(user_id, banner_id)` constraint.
- The coin ledger records the signed amount and resulting balance.
- Coin membership purchases atomically debit the wallet, create a paid order,
  add subscription time, and update the user role to `premium`.
- Wallet row locking enforces seven ad rewards per UTC day under concurrent
  requests; HTTP rate limiting adds a second abuse-control layer.
- Production rewards are credited only after an ECDSA-verified AdMob
  server-side verification callback. Client claims are development-only unless
  explicitly enabled.
- PostgreSQL check constraints prevent negative balances, invalid prices,
  zero-value ledger entries, and invalid subscription date ranges.
- Rewarded ads are available to every authenticated role. Banner, native, and
  interstitial ads remain freemium-only.

## HTTP API

- `GET /shop`: wallet, reward status, plan catalog, banners, ownership, and the
  active subscription. Cash memberships and coin passes are returned separately.
- `POST /shop/rewards/ads/session`: create short-lived AdMob SSV request data.
- `GET /shop/rewards/ads/ssv`: public AdMob callback; verifies Google's
  signature before crediting coins.
- `POST /shop/rewards/ads/claim`: development fallback for test ads.
- `POST /shop/banners/:bannerId/purchase`: atomically spend coins and grant
  ownership.
- `POST /shop/memberships/:planId/purchase`: spend coins and activate or extend
  premium membership.
- `POST /shop/memberships/:planId/orders`: create a pending cash membership
  order only when `PAYMENT_CHECKOUT_ENABLED=true`.

## Production Integrations

For production, configure the rewarded ad unit's SSV callback URL as:

`https://<api-host>/shop/rewards/ads/ssv`

The server uses SSV automatically when `NODE_ENV=production`. Set a dedicated
`ADMOB_SSV_SECRET` with at least 32 characters and set
`ADMOB_REWARDED_AD_UNIT_ID` to the production rewarded unit ID. Client-side
claims can only be restored deliberately with
`ALLOW_CLIENT_AD_REWARD_CLAIMS=true`.

Production EAS builds require these variables:

- `EXPO_PUBLIC_ADMOB_ANDROID_APP_ID`
- `EXPO_PUBLIC_ADMOB_IOS_APP_ID`
- `EXPO_PUBLIC_ADMOB_BANNER_AD_UNIT_ID`
- `EXPO_PUBLIC_ADMOB_INTERSTITIAL_AD_UNIT_ID`
- `EXPO_PUBLIC_ADMOB_REWARDED_AD_UNIT_ID`
- `EXPO_PUBLIC_ADMOB_NATIVE_AD_UNIT_ID`

Membership activation must only happen from a verified payment-provider
webhook. That webhook should mark the order `paid`, create or extend a
subscription, and update premium entitlements in one database transaction.
