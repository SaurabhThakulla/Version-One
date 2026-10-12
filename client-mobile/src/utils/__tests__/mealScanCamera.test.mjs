import test from "node:test";
import assert from "node:assert/strict";

import { shouldRunCamera } from "../mealScanCamera.ts";

/**
 * The regression this guards: the preview used to stay mounted for as long as
 * the screen was focused, so the camera kept running behind the note sheet and
 * for the whole analysis, long after the photo had been taken.
 */

const live = {
    isFocused: true,
    isAppActive: true,
    hasPhoto: false,
    isIdle: false,
};

test("the camera runs while the user is framing a shot", () => {
    assert.equal(shouldRunCamera(live), true);
});

test("the camera stops once a photo is in hand", () => {
    assert.equal(shouldRunCamera({ ...live, hasPhoto: true }), false);
});

test("the camera stops when another screen is on top", () => {
    assert.equal(shouldRunCamera({ ...live, isFocused: false }), false);
});

test("the camera stops when the app is in the background", () => {
    assert.equal(shouldRunCamera({ ...live, isAppActive: false }), false);
});

test("the camera stops when the viewfinder was left untouched", () => {
    assert.equal(shouldRunCamera({ ...live, isIdle: true }), false);
});
