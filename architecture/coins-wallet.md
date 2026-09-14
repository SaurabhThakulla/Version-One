# Coins And Wallet Architecture

## Scope

Coins are the in-app currency used for banner purchases, coin-based premium
passes, and buying one more use of a daily-capped food-logging feature once the
day's free allowance is spent (see `usage-credits.md`).

## Server Files

- `server/src/services/shop.service.ts`
- `server/src/db/shop.schema.ts`

## Data

- `user_wallets`
- `coin_transactions`
- `ai_usage_unlocks` (the `scan_unlock` debit's counterpart; see
  `usage-credits.md`)

## Rules

- Wallet balance is trusted only on the server.
- Balance-changing operations lock the wallet row.
- Every coin write creates an immutable ledger row.
- Coin transactions store signed amount, resulting balance, reference id, and
  idempotency key.
- Database checks prevent negative balances and zero-value transactions.
- Spending coins on an extra scan writes the debit and the unlock row in one
  transaction, so neither can exist without the other.

## Clients

- Mobile: `ShopScreen`
- Dashboard: Membership page reads shop state
