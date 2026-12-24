import assert from "node:assert/strict";
import test from "node:test";

import { parsedResultSchema } from "../src/services/meal-scan.service.js";
import { expandLabels } from "../src/services/text-food-scan.service.js";

test("every short label the text model writes becomes the field the app reads", () => {
    const parsed = parsedResultSchema.parse(
        expandLabels({
            items: [{
                name: "egg", quantity: "1", kcal: 1, protein: 2, carbs: 3, fat: 4, fiber: 5,
                sodium: 6, sugar: 7, sat: 8, trans: 9, chol: 10, potassium: 11, calcium: 12,
                iron: 13, vitA: 14, vitC: 15, vitD: 16, b12: 17, level: "whole", fried: false,
            }],
            totals: { kcal: 1, protein: 2, carbs: 3, fat: 4 },
        })
    );

    // The schema drops unknown keys, so a label mapped wrongly would go missing.
    assert.deepEqual(parsed.items[0], {
        name: "egg", quantity: "1", calories: 1, protein: 2, carbs: 3, fat: 4, fiber: 5,
        sodium: 6, addedSugar: 7, saturatedFat: 8, transFat: 9, cholesterol: 10,
        potassium: 11, calcium: 12, iron: 13, vitaminA: 14, vitaminC: 15, vitaminD: 16,
        vitaminB12: 17, processingLevel: "whole", isFried: false,
    });
    assert.equal(parsed.totals.calories, 1);
});
