# Coins And Wallet Architecture

## Scope

Coins are the in-app currency used for banner purchases and coin-based premium
passes.

## Server Files

- `server/src/services/shop.service.ts`
- `server/src/db/shop.schema.ts`

## Data

- `user_wallets`
- `coin_transactions`

## Rules

- Wallet balance is trusted only on the server.
- Balance-changing operations lock the wallet row.
- Every coin write creates an immutable ledger row.
- Coin transactions store signed amount, resulting balance, reference id, and
  idempotency key.
- Database checks prevent negative balances and zero-value transactions.

## Clients

- Mobile: `ShopScreen`
- Dashboard: Membership page reads shop state
