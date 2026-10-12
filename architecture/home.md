# Home Screen Architecture

## Scope

The mobile Home screen is a cross-feature overview. It summarizes tasks,
nutrition, hydration, workouts, ads, and quick entry points.

## Client File

- `client-mobile/src/screens/HomeScreen/HomeScreen.tsx`

## Data Sources

- Tasks: `useOverallTaskCompletionQuery`
- Hydration: `useHydrationQuery`
- Nutrition summary: `useNutritionSummaryQuery`
- Workout history: `useWorkoutHistoryQuery`
- Ads: `useAdEligibility`

## Rules

- Home does not own server state.
- It combines feature query results into today's overview messages.
- It refreshes feature queries on focus when the user is authenticated.
- Freemium users can see ad placements; premium/admin users skip them.

## Navigation

Home links into:

- Diary
- Workout
- Hydration
- Category/tasks through shell actions
