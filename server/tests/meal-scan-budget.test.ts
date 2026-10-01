import assert from "node:assert/strict";
import test from "node:test";

import { getProviderOrder, resolveScanBudgetMs } from "../src/services/meal-scan.service.js";

const withoutOverride = <T>(fn: () => T) => {
    const saved = process.env.MEAL_SCAN_TOTAL_BUDGET_MS;
    delete process.env.MEAL_SCAN_TOTAL_BUDGET_MS;
    try {
        return fn();
    } finally {
        if (saved !== undefined) process.env.MEAL_SCAN_TOTAL_BUDGET_MS = saved;
    }
};

test("older app builds (no header, 30s wait) get a budget that ends before they give up", () => {
    withoutOverride(() => {
        assert.equal(resolveScanBudgetMs(undefined), 27000);
        assert.ok(resolveScanBudgetMs(undefined) < 30000);
    });
});

test("builds that send their timeout get a budget just inside it", () => {
    withoutOverride(() => {
        assert.equal(resolveScanBudgetMs(60000), 57000);
        assert.ok(resolveScanBudgetMs(45000) < 45000);
    });
});

test("the header cannot shrink below the default or stretch past the cap", () => {
    withoutOverride(() => {
        assert.equal(resolveScanBudgetMs(5000), 27000);
        assert.equal(resolveScanBudgetMs(10 * 60_000), 57000);
        assert.equal(resolveScanBudgetMs(Number.NaN), 27000);
    });
});

test("MEAL_SCAN_TOTAL_BUDGET_MS overrides everything", () => {
    const saved = process.env.MEAL_SCAN_TOTAL_BUDGET_MS;
    process.env.MEAL_SCAN_TOTAL_BUDGET_MS = "40000";
    try {
        assert.equal(resolveScanBudgetMs(60000), 40000);
        assert.equal(resolveScanBudgetMs(undefined), 40000);
    } finally {
        if (saved === undefined) delete process.env.MEAL_SCAN_TOTAL_BUDGET_MS;
        else process.env.MEAL_SCAN_TOTAL_BUDGET_MS = saved;
    }
});

test("providers run codecraft -> mistral -> groq -> gemini, skipping any without a key", () => {
    const keys = ["CODE_CRAFT_API_KEY", "MISTRAL_API_KEY", "GROQ_API_KEY", "GEMINI_API_KEY"];
    const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    try {
        for (const key of keys) process.env[key] = "test-key";
        assert.deepEqual(getProviderOrder(), ["codecraft", "mistral", "groq", "gemini"]);

        delete process.env.MISTRAL_API_KEY;
        process.env.GROQ_API_KEY = "  ";
        assert.deepEqual(getProviderOrder(), ["codecraft", "gemini"]);
    } finally {
        for (const key of keys) {
            if (saved[key] === undefined) delete process.env[key];
            else process.env[key] = saved[key];
        }
    }
});
