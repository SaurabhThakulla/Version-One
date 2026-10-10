import assert from "node:assert/strict";
import test from "node:test";

import { yearlySavingPercent } from "../membershipPromo.ts";

test("yearly saving is rounded down, never up", () => {
    // 1499 against 12 x 199 = 2388 is 37.2%.
    assert.equal(yearlySavingPercent(19900, 149900), 37);
    // 39.99 against 12 x 4.99 = 59.88 is 33.2%.
    assert.equal(yearlySavingPercent(499, 3999), 33);
    // 59.9% must not be advertised as 60%.
    assert.equal(yearlySavingPercent(1000, 4810), 59);
});

test("no saving is claimed when yearly is not cheaper", () => {
    assert.equal(yearlySavingPercent(100, 1200), null);
    assert.equal(yearlySavingPercent(100, 1500), null);
    // Under one percent rounds down to nothing worth a badge.
    assert.equal(yearlySavingPercent(100, 1195), null);
});

test("missing or broken prices give no saving", () => {
    assert.equal(yearlySavingPercent(0, 1000), null);
    assert.equal(yearlySavingPercent(100, 0), null);
    assert.equal(yearlySavingPercent(Number.NaN, 1000), null);
});
