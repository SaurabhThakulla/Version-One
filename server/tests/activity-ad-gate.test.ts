import assert from "node:assert/strict";
import test from "node:test";

import { isActivityAdGateEnabled } from "../src/controllers/activity/activity.service.js";

/**
 * The gate is a monetisation switch that can lock a user out of recording an
 * activity, so the thing worth pinning is that it stays *shut off* unless
 * someone deliberately turns it on. Every ambiguous value has to read as off.
 */

const withEnv = (value: string | undefined, run: () => void) => {
    const previous = process.env.ACTIVITY_AD_GATE_ENABLED;

    try {
        if (value === undefined) {
            delete process.env.ACTIVITY_AD_GATE_ENABLED;
        } else {
            process.env.ACTIVITY_AD_GATE_ENABLED = value;
        }
        run();
    } finally {
        if (previous === undefined) {
            delete process.env.ACTIVITY_AD_GATE_ENABLED;
        } else {
            process.env.ACTIVITY_AD_GATE_ENABLED = previous;
        }
    }
};

test("leaves the activity ad gate open unless it is explicitly switched on", () => {
    withEnv(undefined, () => {
        assert.equal(isActivityAdGateEnabled(), false, "unset must be off");
    });

    for (const value of ["", "false", "0", "no", "off", "TRUE_ISH", "1"]) {
        withEnv(value, () => {
            assert.equal(
                isActivityAdGateEnabled(),
                false,
                `${JSON.stringify(value)} must not switch the gate on`
            );
        });
    }
});

test("switches the activity ad gate on for a deliberate true", () => {
    for (const value of ["true", "TRUE", " True "]) {
        withEnv(value, () => {
            assert.equal(
                isActivityAdGateEnabled(),
                true,
                `${JSON.stringify(value)} should switch the gate on`
            );
        });
    }
});
