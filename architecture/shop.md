# Shop Architecture

## Scope

The shop aggregates wallet, rewards, banners, membership plans, owned banners,
and active subscription state for clients.

## Routes

- `GET /shop`
- `GET /shop/frames`, `POST /shop/frames/:id/buy` (see `profile-customization.md`)

## Server Files

- `server/src/controllers/shop/shop.controller.ts`
- `server/src/services/shop.service.ts`

## Feature Docs

- `coins-wallet.md`
- `ad-rewards.md`
- `banners.md`
- `profile-customization.md`
- `membership.md`

## Client

- Mobile: `ShopScreen`
- Dashboard: `MembershipPage`
