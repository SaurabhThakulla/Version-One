# Membership Architecture

## Scope

Membership handles premium plan catalog, coin pass purchases, cash order
creation, subscription periods, and user role synchronization.

## Routes

- `GET /shop`
- `POST /shop/memberships/:planId/orders`
- `POST /shop/memberships/:planId/purchase`
- `POST /shop/memberships/:planId/upi-orders`
- `GET /shop/upi-orders/:orderId`
- `POST /shop/upi-orders/:orderId/report`

## Server Files

- `server/src/services/membership.service.ts`
- `server/src/services/shop.service.ts`
- `server/src/controllers/shop/shop.controller.ts`
- `server/src/services/upi.service.ts`, `upi.utils.ts`
- `server/scripts/review-upi-payments.ts`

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
- Cash orders are pending until their payment is confirmed.
- The `weekly-membership` cash plan costs ₹39 for 7 days and can have only one
  pending or paid order per user per calendar month. The window resets on the
  1st of the next month.
- Active subscription checks synchronize user role before profile/shop returns.
- Admin role is never downgraded by membership sync.

## Android payment by region

The phone's timezone decides (`client-mobile/src/config/pricingRegion.ts`):
India pays by UPI (101 a month, 699 a year, no renewal), Nepal on aurax.fit,
everyone else through Paddle. The Paddle routes still serve older app versions
in India and existing Paddle subscriptions.

A UPI order costs the plan price plus 1-99 paise, so the amount names the order.
The server reads the bank's credit emails over IMAP while an order is waiting
(`UPI_*` in `.env.example`) and accepts only email signed by the bank. One UTR
pays one order.

The bank sends no email for credits under 100 rupees, so keep every price above
that. When a payment still isn't confirmed after 5 minutes (or `UPI_*` is not
set), the buyer sends the UTR, the purchases bot posts it, and
`review-upi-payments.ts` approves or rejects it.

The same inbox and account serve Prepyo. Never give a plan here a price Prepyo
uses.

## Clients

- Mobile: `ShopScreen`
- Dashboard: `MembershipPage`
