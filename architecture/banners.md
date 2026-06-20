# Banners Architecture

## Scope

Banners are shop catalog items that users unlock with coins and can display in
profile-related surfaces.

## Route

- `POST /shop/banners/:bannerId/purchase`

## Server Files

- `server/src/controllers/shop/shop.controller.ts`
- `server/src/services/shop.service.ts`

## Data

- `shop_banners`
- `user_banners`
- `coin_transactions`
- `user_wallets`

## Rules

- Banner catalog is server-managed.
- Purchase requires enough wallet balance.
- Purchase uses an idempotency key.
- Ownership is unique per `(user_id, banner_id)`.
- Coin debit and ownership grant happen atomically.

## Client

- Mobile: `ShopScreen`
