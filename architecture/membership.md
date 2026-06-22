# Membership Architecture

## Scope

Membership handles premium plan catalog, coin pass purchases, cash order
creation, subscription periods, and user role synchronization.

## Routes

- `GET /shop`
- `POST /shop/memberships/:planId/orders`
- `POST /shop/memberships/:planId/purchase`

## Server Files

- `server/src/services/membership.service.ts`
- `server/src/services/shop.service.ts`
- `server/src/controllers/shop/shop.controller.ts`

## Data

- `membership_plans`
- `membership_orders`
- `user_subscriptions`
- `users`
- `coin_transactions`
- `user_wallets`

## Rules

- Membership state is server-owned.
- Coin purchases debit the wallet, create a paid order, create or extend a
  subscription, and update the user role to `premium`.
- Cash orders are pending until a payment provider flow is implemented.
- The `weekly-membership` cash plan costs ₹39 for 7 days and can have only one
  pending or paid order per user per calendar month. The window resets on the
  1st of the next month.
- Active subscription checks synchronize user role before profile/shop returns.
- Admin role is never downgraded by membership sync.

## Clients

- Mobile: `ShopScreen`
- Dashboard: `MembershipPage`
