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

- Production rewards are credited only after AdMob SSV signature validation,
  except for the tester accounts named in `AD_REWARD_CLIENT_CLAIM_USER_IDS`.
- Client claims are development fallback only unless explicitly enabled, and
  outside production they take precedence over SSV: AdMob cannot deliver a
  callback to a dev machine.
- Internal test builds use Google's test ad units, which have no AdMob console
  entry and therefore no SSV callback. The tester allowlist is what makes those
  builds able to earn coins; it is server-side only and bounded by the daily
  reward limit.
- Daily reward limits are enforced by wallet/claim transactions.
- Provider transaction ids are unique to prevent duplicate SSV credit.
- Session data is signed and short-lived.

## Client

- Mobile ad components under `client-mobile/src/components/ads`
