import assert from "node:assert/strict";
import test from "node:test";

import {
    GLOBAL_DAILY_NUTRIENT_TARGETS,
    USER_EDITABLE_NUTRITION_GOAL_KEYS,
} from "../src/constants/nutrition-targets.js";
import { insertNutritionGoalSchema } from "../src/utils/food.validation.js";

test("uses one positive global target for every non-editable nutrient", () => {
    assert.equal(GLOBAL_DAILY_NUTRIENT_TARGETS.sugar, 50);
    assert.equal(GLOBAL_DAILY_NUTRIENT_TARGETS.sodium, 2300);
    assert.ok(
        Object.values(GLOBAL_DAILY_NUTRIENT_TARGETS).every((target) => target > 0)
    );
});

test("allows personal calorie and macro goals but strips nutrient-limit overrides", () => {
    assert.deepEqual(
        [...USER_EDITABLE_NUTRITION_GOAL_KEYS],
        ["calories", "protein", "carbs", "fat"]
    );

    const parsed = insertNutritionGoalSchema.parse({
        calories: 2200,
        protein: 160,
        carbs: 230,
        fat: 70,
        sugar: 10,
        sodium: 500,
        effectiveDate: "2026-07-28",
    });

    assert.equal(parsed.calories, 2200);
    assert.equal(parsed.protein, 160);
    assert.equal("sugar" in parsed, false);
    assert.equal("sodium" in parsed, false);
});
