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
- `server/src/services/bedrock.service.ts` (AI calls, shared with the text scan)
- `server/src/middleware/role.middleware.ts`
- `server/src/middleware/rateLimiter.ts`
- `server/src/server.ts` (mounts a 10mb JSON body parser for `/food/meal-scan`
  before the global 100kb parser, since the base64 photo exceeds the default)

## Client Files

- `client-mobile/src/screens/FoodDiary/MealScanScreen.tsx`
- `client-mobile/src/api/mealScan.ts`
- `client-mobile/src/api/foodDiary.ts` (`addFoodDiaryMeal` logs each detected item)

## Data

- `meal_scans`
- `food_diary` when detected items are logged

## Rules

- Requires Bearer JWT.
- Requires live role of `premium` or `admin`.
- Daily scan quota is enforced per user, plus any extra uses bought with
  coins that day.
- Failed scans do not count against quota.
- Provider responses are parsed and validated before being saved.
- Amazon Bedrock is the only AI provider; there is no fallback.

## Mobile Flow

Mirrors the barcode lookup flow (own screen because it needs camera permissions
and a premium-gated external AI call).

1. Launched from the Home quick action (no meal context), from a meal on
   `DiaryScreen` (meal context known), or from the barcode scanner when a
   barcode is not found (meal context carried over).
2. `MealScanScreen` captures a photo (or picks one from the library) as base64.
3. Mobile calls `POST /food/meal-scan` with the base64 image and optional
   `userHint` context for ingredients, quantity, serving size, or preparation.
4. Server validates membership and the daily quota, then calls Bedrock.
5. The screen shows the detected items, per-item macros, and totals.
6. If no meal was passed in, the user picks one before logging.
7. Each detected item is logged to the food diary via `POST /foods/diary`
   under the chosen meal and date, then the screen returns to the diary.

## Error Rules (mobile-facing)

- `400`: invalid scan request (missing/oversized image).
- `403`: caller is not a premium or admin member.
- `429`: daily scan quota reached. The mobile client turns this into the coin
  unlock offer (10 coins for one more scan) rather than an error; see
  `usage-credits.md`.
- `502`: Bedrock failed to analyse the image.

## Provider

Amazon Bedrock in Mumbai (`ap-south-1`), through its OpenAI-compatible endpoint:

- Photo scan: Gemma 3 12B
- Text scan: gpt-oss-20b

The service requests strict JSON, validates the parsed nutrition result, and
stores the raw provider response plus normalized result. A throttle, a 5xx or an
invalid answer is retried once.

## Environment

- `AWS_BEARER_TOKEN_BEDROCK` (a Bedrock-only API key)
- `MEAL_SCAN_DAILY_LIMIT`
- `MEAL_SCAN_TOTAL_BUDGET_MS`
