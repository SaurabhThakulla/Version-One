# Food Admin Architecture

## Scope

Food admin covers reviewing foods imported from Open Food Facts, approving or
rejecting them, editing them, and deleting foods.

## Routes

- `GET /foods/admin`
- `GET /foods/admin/pending`
- `PATCH /foods/admin/:foodId/verification`
- `POST /foods/admin/:foodId/approve`
- `POST /foods/admin/:foodId/reject`
- `PATCH /foods/admin/:foodId`
- `DELETE /foods/admin/:foodId`

## Server File

- `server/src/controllers/food/admin.controller.ts`

## Data

- `food_storage`
- `users`

## Rules

- Requires live admin role.
- Verification values are `verified` or `rejected`.
- Approving a food awards no XP. User-submitted foods were removed with manual
  food entry; `verification_rewarded_at` and `verification_reward_xp` keep the
  rewards already paid so past Aura totals stay correct.

## Client

- Dashboard: Nutrition moderation page
