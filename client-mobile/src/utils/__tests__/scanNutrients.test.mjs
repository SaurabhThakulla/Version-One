import test from "node:test";
import assert from "node:assert/strict";

import {
    SCAN_NUTRIENT_DISPLAY,
    formatScanNutrient,
    toDiaryNutrients,
} from "../scanNutrients.ts";

/**
 * The breakdown is rendered from this list whether or not the scan estimated
 * each nutrient, so the list itself has to stay complete and its formatting has
 * to keep trace amounts readable.
 */

test("every nutrient the scan can return is displayable", () => {
    // The regression this guards: the scan estimates seventeen nutrients and the
    // result screen showed four, so twelve were collected, stored, and never
    // shown to anyone.
    const displayed = new Set(SCAN_NUTRIENT_DISPLAY.map((n) => n.key));
    const storable = Object.keys(
        toDiaryNutrients({
            fiber: 1,
            addedSugar: 1,
            saturatedFat: 1,
            transFat: 1,
            sodium: 1,
            cholesterol: 1,
            potassium: 1,
            calcium: 1,
            iron: 1,
            vitaminA: 1,
            vitaminC: 1,
            vitaminD: 1,
            vitaminB12: 1,
        })
    );

    assert.equal(
        displayed.size,
        storable.length,
        "every nutrient stored on a diary entry should have a display row"
    );
});

test("a nutrient the scan did not estimate has no value to show", () => {
    // Distinct from zero: the caller renders a dash, so "not measured" never
    // reads as "contains none".
    assert.equal(formatScanNutrient(undefined, "g"), null);
    assert.equal(formatScanNutrient(Number.NaN, "mg"), null);
    assert.equal(formatScanNutrient(-1, "mg"), null);
    assert.equal(formatScanNutrient(0, "g"), "0 g");
});

test("trace micronutrients keep their decimals", () => {
    // 2.4 mcg of B12 is a real daily target; rounding it to whole would show 2.
    assert.equal(formatScanNutrient(2.4, "mcg"), "2.40 mcg");
    assert.equal(formatScanNutrient(0.35, "mg"), "0.35 mg");
});

test("large values stay readable", () => {
    assert.equal(formatScanNutrient(880, "mg"), "880 mg");
    assert.equal(formatScanNutrient(12.5, "g"), "12.5 g");
});

test("each display row is grouped and carries a unit", () => {
    SCAN_NUTRIENT_DISPLAY.forEach((nutrient) => {
        assert.ok(nutrient.label.trim(), `${nutrient.key} needs a label`);
        assert.ok(
            ["g", "mg", "mcg"].includes(nutrient.unit),
            `${nutrient.key} needs a real unit`
        );
        assert.ok(
            ["macro", "micro"].includes(nutrient.group),
            `${nutrient.key} needs a group`
        );
    });
});
