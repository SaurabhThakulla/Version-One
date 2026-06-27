# Ad Rewards Architecture

## Scope

Ad rewards grant coins for rewarded ads and use AdMob server-side verification
in production.

## Routes

- `POST /shop/rewards/ads/session`
- `GET /shop/rewards/ads/ssv`
- `POST /shop/rewards/ads/claim`

## Server Files

- `server/src/controllers/shop/shop.controller.ts`
- `server/src/services/admob-ssv.service.ts`
- `server/src/services/shop.service.ts`

## Data

- `ad_reward_claims`
- `coin_transactions`
- `user_wallets`

## Rules

- Production rewards are credited only after AdMob SSV signature validation.
- Client claims are development fallback only unless explicitly enabled.
- Daily reward limits are enforced by wallet/claim transactions.
- Provider transaction ids are unique to prevent duplicate SSV credit.
- Session data is signed and short-lived.

## Client

- Mobile ad components under `client-mobile/src/components/ads`
