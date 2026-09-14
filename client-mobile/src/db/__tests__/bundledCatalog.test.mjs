import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("bundled catalog file exists and contains valid exercise catalog data", () => {
    const catalogPath = path.resolve(__dirname, "../../data/bundledCatalog.json");
    assert.ok(fs.existsSync(catalogPath), "bundledCatalog.json must exist in src/data");

    const raw = fs.readFileSync(catalogPath, "utf8");
    const catalog = JSON.parse(raw);

    assert.ok(catalog.version, "version must be present");
    assert.equal(typeof catalog.version, "string");
    assert.ok(catalog.version.includes("-252"), "version must reflect item count");

    assert.equal(catalog.itemCount, 252, "itemCount must be 252");
    assert.ok(Array.isArray(catalog.exercises), "exercises must be an array");
    assert.equal(catalog.exercises.length, 252, "exercises length must be 252");

    // Spot check popular exercises
    const benchPress = catalog.exercises.find((e) => e.name === "Bench Press");
    assert.ok(benchPress, "Bench Press must exist in bundled catalog");
    assert.equal(benchPress.equipment, "Barbell");
    assert.equal(benchPress.trackingType, "strength");
    assert.ok(benchPress.targets.length > 0, "Bench Press must have muscle targets");

    const squat = catalog.exercises.find((e) => e.name === "Back Squat");
    assert.ok(squat, "Back Squat must exist in bundled catalog");
    assert.equal(squat.equipment, "Barbell");

    // Verify all exercises have required fields
    for (const exercise of catalog.exercises) {
        assert.ok(exercise.id, `Exercise missing id: ${exercise.name}`);
        assert.ok(exercise.name, "Exercise missing name");
        assert.ok(exercise.slug, `Exercise missing slug: ${exercise.name}`);
        assert.ok(Array.isArray(exercise.instructions), `Exercise missing instructions array: ${exercise.name}`);
        assert.ok(Array.isArray(exercise.targets), `Exercise missing targets array: ${exercise.name}`);

        for (const target of exercise.targets) {
            assert.ok(target.id, "Target missing id");
            assert.ok(target.muscleGroupId, "Target missing muscleGroupId");
            assert.equal(typeof target.percentage, "number", "Target percentage must be a number");
            assert.ok(target.muscleGroup, "Target missing muscleGroup");
            assert.ok(target.muscleGroup.name, "Target missing muscleGroup.name");
            assert.ok(target.muscleGroup.slug, "Target missing muscleGroup.slug");
        }
    }
});
