# Food Search Architecture

## Scope

Food search combines local food storage and Open Food Facts so users can find
foods to log in the diary.

## Routes

- `GET /food/diary/search`
- `POST /food/diary/search-add`
- `POST /food/diary/add-selected`

## Server Files

- `server/src/controllers/food/search-add.controller.ts`
- `server/src/controllers/food/search-add.service.ts`
- `server/src/controllers/food/search-add.mapper.ts`
- `server/src/controllers/food/search-add.types.ts`

## Data

- `food_storage`
- `food_serving_options`
- `food_diary`

## Rules

- Local accessible foods are searched first.
- Open Food Facts is queried when local results are insufficient.
- Imported products are stored as `source: open_food_facts`,
  `visibility: public`, and `verification: pending`.
- Remote failures do not break usable local search results.
- Adding a selected food runs server-side serving conversion and diary nutrient
  calculation.

## Clients

- Mobile: `SelectMealScreen`, `BarcodeScannerScreen`
