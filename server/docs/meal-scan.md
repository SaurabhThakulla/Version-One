# AI Meal Scan

AI-powered meal photo analysis. A user submits a food image and gets back an
estimated nutrition breakdown (per item + totals). Results are stored in a
dedicated `meal_scans` history table.

It mirrors the barcode lookup flow but is gated to paying members and capped per
day.

## Access & limits

- **Who:** `premium` and `admin` roles only. Freemium (free) users get `403`.
  Enforced by the `requirePremiumOrAdmin` middleware (role read live from the DB,
  not the JWT).
- **Auth:** standard `Authorization: Bearer <jwt>`. The scan is attributed to the
  authenticated user (`req.userId.id`).
- **Daily limit:** **10 scans per user per day** (UTC day). Failed scans do **not**
  count against the quota. Configurable via `MEAL_SCAN_DAILY_LIMIT`.
- **Rate limit:** `mealScanRateLimiter` — 12 requests/min per user, on top of the
  global/API/food limiters.

## AI providers

Tried in order; the first valid response wins, the rest are fallbacks. Only
providers with a configured API key are attempted.

1. **Gemini** (`GEMINI_API_KEY`) — `generativelanguage.googleapis.com`,
   model `gemini-2.0-flash` (override with `GEMINI_MODEL`).
2. **Groq** (`GROQ_API_KEY`) — OpenAI-compatible vision endpoint,
   model `meta-llama/llama-4-scout-17b-16e-instruct` (override with `GROQ_MODEL`).

Both are asked for strict JSON. The response is parsed and validated before being
saved. AI request timeout: `MEAL_SCAN_AI_TIMEOUT_MS` (default 20000 ms).

### Environment variables

```bash
GEMINI_API_KEY=your-gemini-api-key
GROQ_API_KEY=your-groq-api-key
# Optional overrides
MEAL_SCAN_DAILY_LIMIT=10
GEMINI_MODEL=gemini-2.0-flash
GROQ_MODEL=meta-llama/llama-4-scout-17b-16e-instruct
MEAL_SCAN_AI_TIMEOUT_MS=20000
```

## Endpoints

All under `/food`, requiring auth + premium/admin.

### `POST /food/meal-scan`

Scan a meal image.

**Request body**

| Field      | Type   | Required | Notes                                                        |
| ---------- | ------ | -------- | ------------------------------------------------------------ |
| `image`    | string | yes      | Base64 image, raw or as a `data:<mime>;base64,...` URL.      |
| `mimeType` | string | no       | e.g. `image/jpeg`. Defaults to `image/jpeg` if not in a data URL. |
| `imageUrl` | string | no       | Optional reference URL where the client already stored the photo; saved on the record. |

**Response `201`**

```json
{
  "success": true,
  "message": "Meal scanned",
  "data": {
    "scanId": "uuid",
    "status": "success",
    "provider": "gemini",
    "result": {
      "items": [
        { "name": "Grilled chicken breast", "quantity": "150 g", "calories": 248, "protein": 46.5, "carbs": 0, "fat": 5.4 },
        { "name": "Steamed rice", "quantity": "1 cup", "calories": 205, "protein": 4.3, "carbs": 45, "fat": 0.4 }
      ],
      "totals": { "calories": 453, "protein": 50.8, "carbs": 45, "fat": 5.8 },
      "notes": ""
    },
    "usage": { "limit": 10, "used": 3, "remaining": 7 }
  }
}
```

### `GET /food/meal-scan/usage`

Current daily quota.

```json
{ "success": true, "message": "Fetched meal scan usage", "data": { "used": 3, "limit": 10, "remaining": 7 } }
```

### `GET /food/meal-scan/history`

Last 20 scans for the user (newest first).

```json
{
  "success": true,
  "message": "Fetched meal scan history",
  "data": [
    {
      "id": "uuid",
      "imageUrl": null,
      "status": "success",
      "aiProvider": "gemini",
      "parsedResult": { "items": [], "totals": {} },
      "createdAt": "2026-06-20T10:12:00.000Z"
    }
  ]
}
```

## Error responses

| Status | When                                                        |
| ------ | ----------------------------------------------------------- |
| `400`  | Invalid request body (missing/invalid `image`).             |
| `401`  | Missing/invalid token.                                      |
| `403`  | Freemium user (premium/admin only).                         |
| `429`  | Daily scan limit reached — body includes `limit`.           |
| `502`  | AI providers failed or returned unusable output.            |
| `500`  | Unexpected server error.                                    |

## Data model — `meal_scans`

| Column            | Type        | Notes                                  |
| ----------------- | ----------- | -------------------------------------- |
| `id`              | uuid (PK)   | `gen_random_uuid()`                    |
| `user_id`         | uuid (FK)   | → `users.id`, `ON DELETE CASCADE`      |
| `image_url`       | text        | nullable                               |
| `status`          | enum        | `pending` \| `success` \| `failed`     |
| `ai_provider`     | enum        | `gemini` \| `groq`                     |
| `raw_ai_response` | jsonb       | nullable — full provider payload       |
| `parsed_result`   | jsonb       | nullable — validated nutrition result  |
| `created_at`      | timestamp   | `now()`                                |
| `updated_at`      | timestamp   | `now()`                                |

Indexes: `(user_id)` and `(user_id, created_at)`.

**Lifecycle:** a `pending` row is inserted before the AI call, then updated to
`success` (with `raw_ai_response` + `parsed_result`) or `failed`.

## Migration

```bash
npm run migrate   # applies drizzle/0031_big_shooting_star.sql
```

## Source

- Schema: `src/db/food.schema.ts` (`mealScans`)
- Service: `src/services/meal-scan.service.ts`
- Controller/routes: `src/controllers/food/meal-scan.controller.ts`
- Gate: `src/middleware/role.middleware.ts` (`requirePremiumOrAdmin`)
- Rate limiter: `src/middleware/rateLimiter.ts` (`mealScanRateLimiter`)
- Wiring: `src/server.ts`
