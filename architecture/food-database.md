# Food Database Architecture

## Scope

The food database stores canonical foods, nutrients, serving bases, serving
options, visibility, source, and verification state.

Users no longer create foods. Manual food entry was removed (migration `0090`
deleted every `source = 'user'` row), so foods arrive only through barcode
lookups that import from Open Food Facts, plus any admin-created rows that
predate the change.

## Routes

There are no user-facing food routes. Foods are read through the barcode
lookup (`barcode.md`) and managed through the admin routes (`food-admin.md`).

## Server Files

- `server/src/controllers/food/search-add.service.ts`
- `server/src/controllers/food/serving-options.ts`
- `server/src/db/food.schema.ts`

## Data

- `food_storage`
- `food_serving_options`

## Rules

- Users can access foods they imported and verified public foods.
- Open Food Facts imports are public and pending until admin review.
- Serving options normalize household servings to gram weights.
- `user` stays in the `source` enum because Postgres cannot drop an enum value
  in place; nothing writes it.

## Clients

- Mobile: `BarcodeScannerScreen`
- Dashboard: Food moderation pages (admin routes only)
