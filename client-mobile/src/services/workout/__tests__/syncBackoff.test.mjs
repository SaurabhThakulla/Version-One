import assert from "node:assert/strict";
import test from "node:test";

import {
    getNextAttemptAt,
    getRetryDelaySeconds,
    isAttemptDue,
    RETRY_BACKOFF_SECONDS,
} from "../syncBackoff.ts";

test("the first retry is immediate", () => {
    // A connection that has only just come back is the commonest reason an
    // upload failed, and making that case wait would be a delay for nothing.
    assert.equal(getRetryDelaySeconds(0), 0);
});

test("delays grow with each failure", () => {
    const delays = [1, 2, 3, 4].map(getRetryDelaySeconds);

    for (let index = 1; index < delays.length; index += 1) {
        assert.ok(
            delays[index] > delays[index - 1],
            `attempt ${index + 1} should wait longer than attempt ${index}`
        );
    }
});

test("delay stops growing instead of retrying forever", () => {
    const last = RETRY_BACKOFF_SECONDS[RETRY_BACKOFF_SECONDS.length - 1];

    // A queue that gave up would silently drop the user's workout, so far-out
    // attempts settle on a long interval rather than an infinite one.
    assert.equal(getRetryDelaySeconds(RETRY_BACKOFF_SECONDS.length), last);
    assert.equal(getRetryDelaySeconds(500), last);
});

test("a negative or fractional attempt count is clamped, not thrown", () => {
    assert.equal(getRetryDelaySeconds(-3), RETRY_BACKOFF_SECONDS[0]);
    assert.equal(getRetryDelaySeconds(2.7), getRetryDelaySeconds(2));
});

test("next attempt is scheduled the delay away from now", () => {
    const now = new Date("2026-01-01T10:00:00.000Z");
    const next = getNextAttemptAt(3, now);

    assert.equal(
        next.getTime() - now.getTime(),
        getRetryDelaySeconds(3) * 1000
    );
});

test("an item that has never been attempted is due", () => {
    assert.equal(isAttemptDue(null, new Date()), true);
});

test("an item inside its backoff is not due", () => {
    const now = new Date("2026-01-01T10:00:00.000Z");
    const soon = new Date("2026-01-01T10:00:30.000Z").toISOString();

    assert.equal(isAttemptDue(soon, now), false);
});

test("an item whose backoff has elapsed is due", () => {
    const now = new Date("2026-01-01T10:00:00.000Z");
    const past = new Date("2026-01-01T09:59:30.000Z").toISOString();

    assert.equal(isAttemptDue(past, now), true);
});

test("an unreadable schedule is retried rather than stranded", () => {
    // The upload is idempotent, so an extra attempt costs one request. Never
    // retrying costs the user the workout.
    assert.equal(isAttemptDue("not a date", new Date()), true);
});
