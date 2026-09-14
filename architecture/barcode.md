# Barcode Food Lookup Architecture

## Scope

Barcode lookup lets mobile users scan packaged food barcodes, resolve a product
from the local food database or Open Food Facts, then add it to the food diary
or create a custom food when not found.

## Route

- `GET /food/barcode/:barcode`

## Server Files

- `server/src/controllers/food/search-add.controller.ts`
- `server/src/controllers/food/search-add.service.ts`
- `server/src/controllers/food/search-add.mapper.ts`

## Client Files

- `client-mobile/src/screens/FoodDiary/BarcodeScannerScreen.tsx`
- `client-mobile/src/screens/FoodDiary/SelectMealScreen.tsx`
- `client-mobile/src/screens/FoodDiary/CreateFoodScreen.tsx`
- `client-mobile/src/api/foodDiary.ts`

## Data

- `food_storage`
- `food_serving_options`
- `food_diary` when a selected product is added

## Barcode Validation

The server accepts standard retail lengths:

- EAN-8: 8 digits
- UPC-A: 12 digits
- EAN-13: 13 digits
- ITF-14 / GTIN-14: 14 digits

The mobile scanner listens for EAN-13, EAN-8, UPC-A, and UPC-E. Scanned values
must be numeric and use one of the accepted lengths before lookup.

## Lookup Flow

1. Mobile camera scans a barcode.
2. `BarcodeScannerScreen` locks scanning to avoid repeated requests.
3. Mobile calls `GET /food/barcode/:barcode`.
4. Server validates barcode format.
5. Server checks accessible local foods by barcode.
6. If no local food exists, server queries Open Food Facts.
7. A valid Open Food Facts product is mapped to Aura's nutrient shape and saved.
8. The scanner logs a matched food with its default serving, asking for meal
   type first only when launched without meal context, then returns to the diary.
9. If no food is found, the response includes `shouldCreateCustomFood: true`,
   and mobile can route to custom food creation with the scanned barcode filled.

## Daily Limit

Barcode lookups are capped per UTC day (`BARCODE_DAILY_LIMIT`,
`BARCODE_FREEMIUM_DAILY_LIMIT`), well above ordinary logging. The lookup is
reserved before it runs and released if no product resolves, so an invalid
barcode or an Open Food Facts outage costs the user nothing. Running out offers
one more lookup for 5 coins; see `usage-credits.md`.

## Error Rules

- `400`: invalid barcode format.
- `404`: no product found or private inaccessible food already owns the barcode.
- `500`: unexpected lookup failure.

## Notes

Barcode lookup is part of the food diary flow but has its own file because it
uses camera permissions, external product lookup, local import, and fallback
custom-food creation.
