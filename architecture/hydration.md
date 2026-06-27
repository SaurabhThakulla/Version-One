# Hydration Architecture

## Scope

Hydration tracks daily water intake, daily goal, and progress.

## Routes

- `GET /hydration`
- `PUT /hydration/update`
- `PUT /hydration/goal`
- `PUT /hydration/add`
- `PUT /hydration/remove`

## Server File

- `server/src/controllers/hydration/hydration.controller.ts`

## Data

- `water_hydration`

## Rules

- One hydration row exists per user per date.
- Today's row is created lazily.
- A new row inherits the latest previous goal when available.
- Add/remove actions use 200 ml steps.
- Intake never drops below 0.
- Progress percentage is capped at 100 in the response.

## Client

- Mobile: `HydrationScreen`, hydration query and mutation hooks.
