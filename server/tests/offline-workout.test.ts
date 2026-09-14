import assert from "node:assert/strict";
import test from "node:test";

import {
    getStaleSessionCutoff,
    isWorkoutSessionStale,
    MAX_OFFLINE_BACKDATE_MS,
    resolveOfflineStartedAt,
    STALE_SESSION_AFTER_MS,
} from "../src/utils/offline-workout.js";

const NOW = new Date("2026-03-15T12:00:00.000Z");

test("an offline workout keeps the day it was actually done", () => {
    // The whole point of accepting a client start time: a workout finished on
    // Monday with no signal and uploaded on Wednesday must count for Monday.
    const monday = new Date("2026-03-13T07:30:00.000Z");

    assert.equal(
        resolveOfflineStartedAt(monday.toISOString(), NOW).toISOString(),
        monday.toISOString()
    );
});

test("no claimed time means the workout started now", () => {
    assert.equal(resolveOfflineStartedAt(undefined, NOW).getTime(), NOW.getTime());
    assert.equal(resolveOfflineStartedAt(null, NOW).getTime(), NOW.getTime());
});

test("a future start is pulled back to now", () => {
    // A phone whose clock runs fast would otherwise file a workout on a day
    // that has not happened, and pre-earn the streak for it.
    const tomorrow = new Date("2026-03-16T12:00:00.000Z").toISOString();

    assert.equal(resolveOfflineStartedAt(tomorrow, NOW).getTime(), NOW.getTime());
});

test("a start beyond the backdate window is clamped to its edge", () => {
    const lastYear = new Date("2025-03-15T12:00:00.000Z").toISOString();
    const earliest = NOW.getTime() - MAX_OFFLINE_BACKDATE_MS;

    // Clamped rather than rejected: the workout still counts, it just cannot
    // reach back far enough to manufacture a streak that was never earned.
    assert.equal(resolveOfflineStartedAt(lastYear, NOW).getTime(), earliest);
});

test("a start exactly on the window edge is kept", () => {
    const edge = new Date(NOW.getTime() - MAX_OFFLINE_BACKDATE_MS);

    assert.equal(
        resolveOfflineStartedAt(edge.toISOString(), NOW).getTime(),
        edge.getTime()
    );
});

test("an unparseable start falls back to now rather than throwing", () => {
    assert.equal(resolveOfflineStartedAt("yesterday", NOW).getTime(), NOW.getTime());
    assert.equal(resolveOfflineStartedAt("", NOW).getTime(), NOW.getTime());
});

test("a session inside the six-hour window is not stale", () => {
    const startedAt = new Date(NOW.getTime() - 5 * 60 * 60 * 1000);

    assert.equal(isWorkoutSessionStale(startedAt, NOW), false);
});

test("a session past the six-hour window is stale", () => {
    const startedAt = new Date(NOW.getTime() - 7 * 60 * 60 * 1000);

    assert.equal(isWorkoutSessionStale(startedAt, NOW), true);
});

test("the boundary itself counts as stale", () => {
    const startedAt = new Date(NOW.getTime() - STALE_SESSION_AFTER_MS);

    assert.equal(isWorkoutSessionStale(startedAt, NOW), true);
});

test("a real workout length is nowhere near the window", () => {
    // The window has to clear the longest plausible session by a wide margin:
    // reaping someone mid-workout would cancel a session they are still using.
    const twoHourWorkout = new Date(NOW.getTime() - 2 * 60 * 60 * 1000);

    assert.equal(isWorkoutSessionStale(twoHourWorkout, NOW), false);
});

test("the SQL cutoff is six hours behind now", () => {
    assert.equal(
        NOW.getTime() - getStaleSessionCutoff(NOW).getTime(),
        STALE_SESSION_AFTER_MS
    );
});

test("a session started in the future is never stale", () => {
    // Sessions can carry a client-supplied start time. A clock skewed forward
    // must not make a brand-new session immediately reapable.
    const future = new Date(NOW.getTime() + 60 * 60 * 1000);

    assert.equal(isWorkoutSessionStale(future, NOW), false);
});
