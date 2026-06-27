# Nutrition Goals Architecture

## Scope

Nutrition goals store date-effective calorie and macro targets used by diary
summary screens.

## Routes

- `GET /foods/nutrition-goal`
- `PUT /foods/nutrition-goal`
- `PUT /foods/nutrition-goal/calories`
- `GET /foods/nutrition-summary`

## Server File

- `server/src/controllers/food/diary.controller.ts`

## Data

- `user_nutrition_goals`
- `food_diary` for consumed totals

## Rules

- Goals are scoped to the authenticated user.
- A goal applies by `effectiveDate`.
- Reads return the latest goal whose effective date is less than or equal to the
  requested date.
- Calorie-only updates preserve or inherit macro goals where possible.
- Nutrition summary combines consumed diary totals with the applicable goal.

## Clients

- Mobile: `DiaryScreen`
- Dashboard: Nutrition page
