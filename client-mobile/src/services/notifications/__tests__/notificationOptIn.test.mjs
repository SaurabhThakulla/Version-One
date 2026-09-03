import assert from "node:assert/strict";
import test from "node:test";

import {
    needsPushOptInBackfill,
    shouldRegisterPushDevice,
} from "../notificationOptIn.ts";

const flags = (pushOptIn, reminderEnabled) => ({ pushOptIn, reminderEnabled });

test("a device that opted in registers", () => {
    assert.equal(shouldRegisterPushDevice(flags("true", "true")), true);
});

test("a device that never opted in does not register", () => {
    // Registering here would hand the server a token for someone who declined,
    // which is the one thing the opt-in exists to prevent.
    assert.equal(shouldRegisterPushDevice(flags(null, null)), false);
    assert.equal(shouldRegisterPushDevice(flags("false", "false")), false);
});

test("the reminder flag alone is enough to register", () => {
    // The regression this recovers from: onboarding set the reminder flag and
    // the push flag was lost to a 401, so these devices could never register
    // again. One device in a hundred and sixty had a token.
    assert.equal(shouldRegisterPushDevice(flags(null, "true")), true);
});

test("the push flag alone is enough to register", () => {
    // A user who enabled push from Settings but has reminders switched off.
    assert.equal(shouldRegisterPushDevice(flags("true", null)), true);
});

test("an explicit push opt-out still registers while reminders are on", () => {
    // Both halves are driven by one switch, so this combination means the two
    // flags have drifted rather than that the user asked for something subtle.
    // Reminders on is the more recent, more visible statement of intent.
    assert.equal(shouldRegisterPushDevice(flags("false", "true")), true);
});

test("only a device missing the push flag needs it backfilled", () => {
    assert.equal(needsPushOptInBackfill(flags(null, "true")), true);
    assert.equal(needsPushOptInBackfill(flags("false", "true")), true);
});

test("a device that already has the push flag is left alone", () => {
    assert.equal(needsPushOptInBackfill(flags("true", "true")), false);
    assert.equal(needsPushOptInBackfill(flags("true", null)), false);
});

test("a device with no opt-in at all is never backfilled", () => {
    // Backfilling here would invent consent nobody gave.
    assert.equal(needsPushOptInBackfill(flags(null, null)), false);
});
