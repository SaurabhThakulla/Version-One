import assert from "node:assert/strict";
import test from "node:test";

import {
    GLOBAL_DAILY_NUTRIENT_TARGETS,
    USER_EDITABLE_NUTRITION_GOAL_KEYS,
    resolveNutrientTargets,
} from "../src/constants/nutrition-targets.js";
import {
    SCAN_JSON_SCHEMA,
    withDerivedTotals,
} from "../src/services/meal-scan.service.js";
import { insertNutritionGoalSchema } from "../src/utils/food.validation.js";

test("ships a positive default target for every extended nutrient", () => {
    assert.equal(GLOBAL_DAILY_NUTRIENT_TARGETS.sugar, 50);
    assert.equal(GLOBAL_DAILY_NUTRIENT_TARGETS.sodium, 2300);
    assert.ok(
        Object.values(GLOBAL_DAILY_NUTRIENT_TARGETS).every((target) => target > 0)
    );
});

test("takes nutrient targets only from the nutrientTargets object", () => {
    assert.deepEqual(
        [...USER_EDITABLE_NUTRITION_GOAL_KEYS],
        ["calories", "protein", "carbs", "fat"]
    );

    const parsed = insertNutritionGoalSchema.parse({
        calories: 2200,
        protein: 160,
        carbs: 230,
        fat: 70,
        // Stray top-level nutrient keys are still ignored: the goal columns for
        // these are only written from the nested object below.
        sugar: 10,
        sodium: 500,
        nutrientTargets: { sugar: 40, sodium: null },
        effectiveDate: "2026-07-28",
    });

    assert.equal(parsed.calories, 2200);
    assert.equal(parsed.protein, 160);
    assert.equal("sugar" in parsed, false);
    assert.equal("sodium" in parsed, false);
    assert.deepEqual(parsed.nutrientTargets, { sugar: 40, sodium: null });
});

test("rejects a nutrient target that is not a positive number", () => {
    const base = { calories: 2200, effectiveDate: "2026-07-28" };

    assert.throws(() => insertNutritionGoalSchema.parse({
        ...base,
        nutrientTargets: { fiber: 0 },
    }));
    assert.throws(() => insertNutritionGoalSchema.parse({
        ...base,
        nutrientTargets: { fiber: -5 },
    }));
});

test("resolves a user's own target and falls back to the default", () => {
    assert.deepEqual(
        resolveNutrientTargets(null),
        { ...GLOBAL_DAILY_NUTRIENT_TARGETS }
    );

    // Goal rows come back from postgres numerics as strings.
    const targets = resolveNutrientTargets({ fiber: "40", sodium: null, vitaminD: 15 });

    assert.equal(targets.fiber, 40);
    assert.equal(targets.vitaminD, 15);
    assert.equal(targets.sodium, GLOBAL_DAILY_NUTRIENT_TARGETS.sodium);
    assert.equal(targets.sugar, GLOBAL_DAILY_NUTRIENT_TARGETS.sugar);
});

test("ignores a stored target that is unusable as a daily goal", () => {
    const targets = resolveNutrientTargets({ fiber: "0", iron: "not-a-number" });

    assert.equal(targets.fiber, GLOBAL_DAILY_NUTRIENT_TARGETS.fiber);
    assert.equal(targets.iron, GLOBAL_DAILY_NUTRIENT_TARGETS.iron);
});

/**
 * Totals are what the app shows as the meal's overall nutrition. The model is
 * asked to make them the sum of the items, but tends to drop the tail of the
 * object -- the micronutrients -- leaving per-item numbers and nothing overall
 * to show.
 */
test("a nutrient missing from totals is derived from the items", () => {
    const result = withDerivedTotals({
        items: [
            { name: "rice", calories: 200, protein: 4, carbs: 44, fat: 1, iron: 1.2 },
            { name: "dal", calories: 150, protein: 9, carbs: 20, fat: 3, iron: 2.3 },
        ],
        totals: { calories: 350, protein: 13, carbs: 64, fat: 4 },
    });

    assert.equal(result.totals.iron, 3.5);
});

test("a total that disagrees with the items is replaced by their sum", () => {
    // Real scan: the model said 515 kcal over items adding up to 415.
    const result = withDerivedTotals({
        items: [
            { name: "tofu", calories: 180, protein: 20, carbs: 4, fat: 10 },
            { name: "corn", calories: 235, protein: 5, carbs: 40, fat: 2 },
        ],
        totals: { calories: 515, protein: 25, carbs: 44, fat: 12, sodium: 400 },
    });

    assert.equal(result.totals.calories, 415);
    // No item carries sodium, so the supplied total is all there is.
    assert.equal(result.totals.sodium, 400);
});

test("a nutrient no item estimated stays absent rather than becoming zero", () => {
    // "Not measured" and "measured as none" must stay distinguishable, or the
    // diary records a zero nobody estimated.
    const result = withDerivedTotals({
        items: [{ name: "rice", calories: 200, protein: 4, carbs: 44, fat: 1 }],
        totals: { calories: 200, protein: 4, carbs: 44, fat: 1 },
    });

    assert.equal(result.totals.vitaminB12, undefined);
    assert.equal("vitaminB12" in result.totals, false);
});

/**
 * The models omit whatever is not required -- consistently the micronutrients,
 * which are the ones absent from a packaging label -- so these assertions are
 * what stop a scan silently going back to macros only.
 */
const MICRONUTRIENTS = [
    "potassium",
    "calcium",
    "iron",
    "vitaminA",
    "vitaminC",
    "vitaminD",
    "vitaminB12",
];

test("the scan schema requires every micronutrient", () => {
    const schema = SCAN_JSON_SCHEMA as any;
    for (const scope of [schema.properties.totals, schema.properties.items.items]) {
        MICRONUTRIENTS.forEach((key) => {
            assert.ok(
                scope.required.includes(key),
                `${key} must be required, or the model will omit it`
            );
        });
    }
});

test("the strict schema closes the object and requires every property", () => {
    // OpenAI strict mode rejects a schema that omits either.
    const json = SCAN_JSON_SCHEMA as any;
    const item = json.properties.items.items;

    assert.equal(json.additionalProperties, false);
    assert.equal(item.additionalProperties, false);
    assert.deepEqual(
        Object.keys(item.properties).sort(),
        [...item.required].sort(),
        "strict mode has no optional properties"
    );
});
