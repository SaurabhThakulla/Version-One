# Usage Credits Architecture

## Scope

Paying coins for one more use of a daily-capped food-logging feature, once the
day's free allowance is spent. Covers photo meal scans, text meal scans and
barcode lookups.

The free tier's allowances are deliberately small. Running out used to leave two
ways forward — wait for the UTC reset, or buy a membership. This is the third:
spend coins the account already has, for exactly one more use.

## Prices

| Feature | Coins per extra use | Why |
| --- | --- | --- |
| `meal_scan` | 10 | The only one that ships an image to a vision model |
| `text_scan` | 5 | A cheap text round trip |
| `barcode_scan` | 5 | A cheap catalogue or Open Food Facts round trip |

Prices live in `usage-credits.service.ts`, not in the environment, and are
pinned by `tests/usage-credits.test.ts` so a refactor cannot silently re-price
the feature.

## Routes

- `GET /food/usage-credits`
- `POST /food/usage-credits/unlock`

Both are mounted under the same `/food` gate and rate limiters as the features
they report on.

## Server Files

- `server/src/services/usage-credits.service.ts` (prices, counting, the coin spend)
- `server/src/controllers/food/usage-credits.controller.ts`
- `server/src/db/usage-credits.schema.ts`

## Client Files

- `client-mobile/src/api/usageCredits.ts`
- `client-mobile/src/hooks/useUsageUnlock.ts` (sheet state, balance, purchase, retry)
- `client-mobile/src/components/ui/UnlockWithCoinsSheet.tsx`
- Wired into `MealScanScreen`, `DiaryScreen` (the text composer) and
  `BarcodeScannerScreen`

## Data

- `ai_usage_unlocks` — one row per purchased extra use
- `barcode_lookups` — one row per lookup, so barcode can be counted per day
- `coin_transactions` — the matching debit, type `scan_unlock`

## Rules

- An unlock **raises that day's limit by one**; it never bypasses a check. The
  ordinary quota check still runs, so a user with no coins sees exactly the
  limit they saw before this existed.
- Adding to the limit rather than marking a row consumed is deliberate: a failed
  scan already does not count towards `used`, so an unlock bought for a scan
  that then failed stays spendable for the rest of that day.
- Unlocks are filed under the UTC `day_key` the quota windows use, and expire
  with the day.
- The wallet row is locked for the debit, and the debit and the unlock row are
  written in one transaction — a debit without an unlock would take coins for
  nothing, and an unlock without a debit would be free.
- `idempotencyKey` is supplied by the client. A repeat returns the original
  purchase rather than buying a second unlock; reusing a key for a different
  feature is a `409`.
- Quota checks count unlocks inside the same transaction, behind the same
  advisory lock, that counts usage — reading them separately would let two
  concurrent requests spend the same single unlock.
- Available to every role, not only the free tier. A paying user who reaches
  their own larger cap can buy the same extra use.

## Barcode Cap

Barcode lookup had no daily cap before this feature; one was added so the coin
option has something to unlock. The defaults are set well above ordinary logging
(`BARCODE_DAILY_LIMIT`, `BARCODE_FREEMIUM_DAILY_LIMIT`), and the cap doubles as
protection against this endpoint being used to scrape Open Food Facts.

A lookup is reserved before it runs and released if the product cannot be
resolved, so an invalid barcode or an Open Food Facts outage costs nothing.

## Mobile Flow

1. The capped action fails with `429`.
2. `useUsageUnlock().handleLimitError` recognises it, opens the sheet and loads
   the balance. The screen shows no error of its own.
3. `UnlockWithCoinsSheet` states the price, the balance and the free reset time
   together, so a user who would rather wait can see that before paying.
4. On purchase the screen retries the exact action it was holding — the same
   photo and hint, the same typed description, the same barcode — rather than
   asking the user to start again.

There is no "get coins" route from the sheet: the shop is a tab inside
`MainShell`, not a stack route, so a user short of coins is told the shortfall
and closes the sheet.
