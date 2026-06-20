# Food Admin Architecture

## Scope

Food admin covers reviewing user and Open Food Facts submissions, approving or
rejecting foods, deleting foods, and awarding creator XP.

## Routes

- `GET /foods/admin`
- `GET /foods/admin/pending`
- `PATCH /foods/admin/:foodId/verification`
- `POST /foods/admin/:foodId/approve`
- `POST /foods/admin/:foodId/reject`
- `DELETE /foods/admin/:foodId`

## Server File

- `server/src/controllers/food/admin.controller.ts`

## Data

- `food_storage`
- `users`

## Rules

- Requires live admin role.
- Verification values are `verified` or `rejected`.
- Moving a food to `verified` can award 15 XP to its creator.
- XP reward is one-time only and guarded by `verification_rewarded_at`.
- Verification and reward happen in a transaction with row locking.

## Client

- Dashboard: Nutrition moderation page
