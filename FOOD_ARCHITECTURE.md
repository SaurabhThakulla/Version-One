# AURA Food And Nutrition Architecture

## Scope

The food module supports local food search, Open Food Facts imports, reusable serving
options, gram-normalized nutrient calculations, diary logging, custom meals, admin
verification, and one-time creator XP rewards.

Existing routes and legacy gram payloads remain supported.

## Data Model

### `food_storage`

Stores the canonical food and nutrients for its base serving.

- `serving_size` and `serving_unit` define the nutrient base.
- `source` is `admin`, `user`, or `open_food_facts`.
- `verification` is `pending`, `verified`, or `rejected`.
- Open Food Facts imports are public and pending until reviewed.
- `verification_rewarded_at` and `verification_reward_xp` prevent duplicate rewards.

### `food_serving_options`

Stores user-selectable household and mass servings.

- `label`: display text such as `1 slice` or `1 medium banana`
- `quantity` and `unit`: the amount represented by the option
- `gram_weight`: the option's total gram equivalent
- `is_default`: the option initially selected by clients

The table cascades when its food is deleted. Diary and custom-meal references use
`ON DELETE SET NULL` so historical nutrition snapshots remain readable.

### Diary And Custom Meals

`food_diary` and `custom_meal_items` store:

- the quantity and unit entered by the user
- the selected `serving_option_id`, when applicable
- `calculated_grams`, which is the normalized amount used for nutrient scaling

Diary entries also store macro values and a nutrient snapshot so historical totals do
not change if the canonical food is edited later.

## Serving Calculation

The backend is authoritative for food selection calculations.

1. With a serving option:
   `calculatedGrams = quantity * option.gramWeight / option.quantity`
2. Without an option, mass units convert directly:
   `g = 1`, `kg = 1000`, `oz = 28.349523125`, `lb = 453.59237`
3. Household units require a selected option. The backend may resolve a saved option
   with the same unit when the ID is omitted.
4. The nutrient ratio is:
   `calculatedGrams / baseFoodGrams`
5. Mass-based foods derive `baseFoodGrams` from their base serving. Non-mass foods use
   the default serving option's gram weight.

Legacy requests that send `servingSize` and `servingUnit: "g"` are normalized as
quantity-based requests.

## Search And Import

`GET /food/diary/search` searches accessible `food_storage` rows first.

- If enough local results exist, they are returned immediately.
- Otherwise, Open Food Facts is queried with a timeout.
- Valid remote products are mapped to a 100 g nutrient base and persisted.
- Imported rows use `source: open_food_facts`, `verification: pending`, and
  `visibility: public`.
- A default `100 g` serving is saved. A reliable household serving is also saved when
  its gram weight can be parsed.
- Open Food Facts failures do not fail usable local search results.

`OPEN_FOOD_FACTS_BASE_URL` and `OPEN_FOOD_FACTS_TIMEOUT_MS` are optional. No API key is
required.

## Verification And XP

Admin verification runs in a database transaction with a row lock.

- A transition from `pending` or `rejected` to `verified` awards 15 XP.
- XP goes to `food_storage.created_by`.
- No reward is issued without a creator.
- `verification_rewarded_at` is checked and set atomically.
- Re-verifying or editing an already rewarded food awards 0 XP.
- Existing user XP and level rollover logic is reused.

## Mobile Flow

`SelectMealScreen` displays search results and serving choices. It submits `quantity`,
`servingUnit`, and `servingOptionId`.

Users can open `CreateFoodScreen` to save nutrition for a custom mass or household
serving and add it to the current diary. `My Foods` loads the user's submitted foods,
including pending and private entries.

`CreateRecipeScreen` searches the same food catalog, captures a serving for each
ingredient, saves the combination through the custom-meal API, and logs the saved
recipe into the selected diary meal.

`DiaryScreen` displays the logged quantity, verified status, nutrient totals, and a
confirmation-based delete action. Add and delete mutations invalidate the selected
diary date and nutrition summary without forcing a full-screen reload.
