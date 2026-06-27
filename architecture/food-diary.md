# Food Diary Architecture

## Scope

The food diary stores daily meal entries, calculated macros, nutrient snapshots,
and per-date nutrition summaries.

## Routes

- `GET /foods/diary`
- `POST /foods/diary`
- `PUT /foods/diary/:diaryId`
- `DELETE /foods/diary/:diaryId`
- `POST /food/diary/add-selected`
- `POST /food/diary/search-add`
- `GET /foods/nutrition-summary`

## Server Files

- `server/src/controllers/food/diary.controller.ts`
- `server/src/controllers/food/search-add.controller.ts`
- `server/src/controllers/food/search-add.service.ts`

## Data

- `food_diary`
- `food_storage`
- `food_serving_options`

## Rules

- Entries are scoped to the authenticated user.
- Diary dates default to today when allowed by the endpoint.
- Server calculates calories, protein, carbs, and fat.
- Entries store nutrient snapshots so history does not change if a food changes.
- Delete returns the refreshed diary payload for the entry date.

## Clients

- Mobile: `DiaryScreen`, `SelectMealScreen`
