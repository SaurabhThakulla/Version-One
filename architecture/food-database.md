# Food Database Architecture

## Scope

The food database stores canonical foods, nutrients, serving bases, serving
options, visibility, source, and verification state.

## Routes

- `GET /foods`
- `GET /foods/:foodId`
- `POST /foods/add-food-data`
- `PUT /foods/:foodId`
- `DELETE /foods/:foodId`
- `GET /foods/my-submissions`

## Server Files

- `server/src/controllers/food/food.controller.ts`
- `server/src/controllers/food/serving-options.ts`
- `server/src/utils/food.validation.ts`

## Data

- `food_storage`
- `food_serving_options`

## Rules

- Users can access their own foods and verified public foods.
- Admin-created foods are verified immediately.
- User-created foods are pending until admin review.
- Duplicate foods are checked by barcode or owned name/brand pair.
- Serving options normalize household servings to gram weights.
- Non-admin edits move the food back to pending verification.

## Clients

- Mobile: `CreateFoodScreen`, `SelectMealScreen`, `DiaryScreen`
- Dashboard: Nutrition and food moderation pages
