import assert from "node:assert/strict";
import test from "node:test";

import { getMealScanBaseLimit } from "../src/services/meal-scan.service.js";
import { getTextScanBaseLimit } from "../src/services/text-food-scan.service.js";
import {
    FEATURE_COIN_PRICES,
    USAGE_FEATURES,
    getBarcodeDailyLimit,
    getUsageWindow,
} from "../src/services/usage-credits.service.js";

/**
 * Prices are a product decision, not an implementation detail: a photo scan is
 * 10 coins because it is the only one that ships an image to a vision model,
 * and the other two are 5. Pinned here so a refactor cannot quietly re-price
 * the feature.
 */
test("prices one extra use of each capped feature", () => {
    assert.equal(FEATURE_COIN_PRICES.meal_scan, 10);
    assert.equal(FEATURE_COIN_PRICES.text_scan, 5);
    assert.equal(FEATURE_COIN_PRICES.barcode_scan, 5);
});

test("prices every feature the client can ask to unlock", () => {
    assert.deepEqual(USAGE_FEATURES, ["meal_scan", "text_scan", "barcode_scan"]);
    assert.ok(
        USAGE_FEATURES.every((feature) => FEATURE_COIN_PRICES[feature] > 0),
        "an unpriced feature would be unlockable for nothing"
    );
});

test("counts against a UTC day, not the server's local one", () => {
    const window = getUsageWindow();

    assert.equal(window.start.getUTCHours(), 0);
    assert.equal(window.start.getUTCMinutes(), 0);
    assert.equal(window.start.getUTCSeconds(), 0);
    assert.equal(window.start.getUTCMilliseconds(), 0);
    assert.equal(window.end.getTime() - window.start.getTime(), 24 * 60 * 60 * 1000);
    // The day key is what unlock rows are filed under, so it has to name the
    // same day the usage window covers.
    assert.equal(window.dayKey, window.start.toISOString().slice(0, 10));
});

test("gives the free tier a smaller allowance than a paid one", () => {
    const previous = {
        mealFree: process.env.MEAL_SCAN_FREEMIUM_DAILY_LIMIT,
        mealPaid: process.env.MEAL_SCAN_DAILY_LIMIT,
        textFree: process.env.FOOD_TEXT_SCAN_FREEMIUM_DAILY_LIMIT,
        textPaid: process.env.FOOD_TEXT_SCAN_DAILY_LIMIT,
        barcodeFree: process.env.BARCODE_FREEMIUM_DAILY_LIMIT,
        barcodePaid: process.env.BARCODE_DAILY_LIMIT,
    };

    delete process.env.MEAL_SCAN_FREEMIUM_DAILY_LIMIT;
    delete process.env.MEAL_SCAN_DAILY_LIMIT;
    delete process.env.FOOD_TEXT_SCAN_FREEMIUM_DAILY_LIMIT;
    delete process.env.FOOD_TEXT_SCAN_DAILY_LIMIT;
    delete process.env.BARCODE_FREEMIUM_DAILY_LIMIT;
    delete process.env.BARCODE_DAILY_LIMIT;

    try {
        assert.ok(getMealScanBaseLimit("freemium") < getMealScanBaseLimit("premium"));
        assert.ok(getTextScanBaseLimit("freemium") < getTextScanBaseLimit("premium"));
        assert.ok(getBarcodeDailyLimit("freemium") < getBarcodeDailyLimit("premium"));

        // Admins are not the free tier, so they get the paid allowance.
        assert.equal(getMealScanBaseLimit("admin"), getMealScanBaseLimit("premium"));
        assert.equal(getBarcodeDailyLimit("admin"), getBarcodeDailyLimit("premium"));
    } finally {
        for (const [key, value] of [
            ["MEAL_SCAN_FREEMIUM_DAILY_LIMIT", previous.mealFree],
            ["MEAL_SCAN_DAILY_LIMIT", previous.mealPaid],
            ["FOOD_TEXT_SCAN_FREEMIUM_DAILY_LIMIT", previous.textFree],
            ["FOOD_TEXT_SCAN_DAILY_LIMIT", previous.textPaid],
            ["BARCODE_FREEMIUM_DAILY_LIMIT", previous.barcodeFree],
            ["BARCODE_DAILY_LIMIT", previous.barcodePaid],
        ] as const) {
            if (value === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = value;
            }
        }
    }
});

test("takes barcode limits from the environment when they are usable", () => {
    const previous = process.env.BARCODE_FREEMIUM_DAILY_LIMIT;

    try {
        process.env.BARCODE_FREEMIUM_DAILY_LIMIT = "7";
        assert.equal(getBarcodeDailyLimit("freemium"), 7);

        // A zero or a negative would switch the cap off rather than tighten it,
        // so the configured default stands instead.
        process.env.BARCODE_FREEMIUM_DAILY_LIMIT = "0";
        assert.ok(getBarcodeDailyLimit("freemium") > 0);

        process.env.BARCODE_FREEMIUM_DAILY_LIMIT = "not a number";
        assert.ok(getBarcodeDailyLimit("freemium") > 0);
    } finally {
        if (previous === undefined) {
            delete process.env.BARCODE_FREEMIUM_DAILY_LIMIT;
        } else {
            process.env.BARCODE_FREEMIUM_DAILY_LIMIT = previous;
        }
    }
});
