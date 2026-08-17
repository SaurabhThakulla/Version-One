import assert from "node:assert/strict";
import test from "node:test";

import {
    GLOBAL_DAILY_NUTRIENT_TARGETS,
    USER_EDITABLE_NUTRITION_GOAL_KEYS,
    resolveNutrientTargets,
} from "../src/constants/nutrition-targets.js";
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
