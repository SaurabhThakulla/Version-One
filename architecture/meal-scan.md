# AI Meal Scan Architecture

## Scope

AI meal scan lets premium and admin users submit a meal image and receive an
estimated nutrition breakdown.

## Routes

- `POST /food/meal-scan`
- `GET /food/meal-scan/usage`
- `GET /food/meal-scan/history`

## Server Files

- `server/src/controllers/food/meal-scan.controller.ts`
- `server/src/services/meal-scan.service.ts`
- `server/src/middleware/role.middleware.ts`
- `server/src/middleware/rateLimiter.ts`

## Data

- `meal_scans`

## Rules

- Requires Bearer JWT.
- Requires live role of `premium` or `admin`.
- Daily scan quota is enforced per user.
- Failed scans do not count against quota.
- Provider responses are parsed and validated before being saved.
- Supported providers are Gemini and Groq when configured.

## Providers

Providers are tried in order when configured:

- Gemini through `GEMINI_API_KEY`
- Groq through `GROQ_API_KEY`

The service requests strict JSON, validates the parsed nutrition result, and
stores the raw provider response plus normalized result.

## Environment

- `MEAL_SCAN_DAILY_LIMIT`
- `MEAL_SCAN_AI_TIMEOUT_MS`
- `GEMINI_API_KEY`
- `GEMINI_MODEL`
- `GROQ_API_KEY`
- `GROQ_MODEL`
