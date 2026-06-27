# Custom Meals Architecture

## Scope

Custom meals let users save reusable recipes or meal combinations and log them
to the diary.

## Routes

- `GET /foods/custom-meals`
- `POST /foods/custom-meals`
- `PUT /foods/custom-meals/:mealId`
- `DELETE /foods/custom-meals/:mealId`
- `POST /foods/custom-meals/:mealId/log`
- `POST /foods/custom-meals/:mealId/items`
- `PUT /foods/custom-meals/:mealId/items/:itemId`
- `DELETE /foods/custom-meals/:mealId/items/:itemId`

## Server File

- `server/src/controllers/food/diary.controller.ts`

## Data

- `custom_meals`
- `custom_meal_items`
- `food_storage`
- `food_serving_options`
- `food_diary` when logged

## Rules

- Custom meals and items are user-owned.
- Ingredients use the same serving conversion logic as diary entries.
- A custom meal can be created with up to 30 initial items.
- Logging a custom meal writes one diary entry with an ingredients snapshot and
  combined macros.
- Empty custom meals cannot be logged.

## Client

- Mobile: `CreateRecipeScreen`
