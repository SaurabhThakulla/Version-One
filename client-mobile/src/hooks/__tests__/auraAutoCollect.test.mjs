import assert from "node:assert/strict";
import test from "node:test";

import {
    AURA_AUTO_COLLECT_DELAY_MS,
    getDueChallengeIds,
    getNextCheckDelayMs,
    trackClaimableSince,
} from "../auraAutoCollect.ts";

const MINUTE = 60 * 1000;
const T0 = 1_700_000_000_000;

const challenge = (id, overrides = {}) => ({
    id,
    claimable: true,
    claimed: false,
    ...overrides,
});

test("the grace period is three minutes", () => {
    assert.equal(AURA_AUTO_COLLECT_DELAY_MS, 3 * MINUTE);
});

test("nothing is collected before the grace period is up", () => {
    const challenges = [challenge("steps"), challenge("meals")];
    const since = trackClaimableSince(challenges, new Map(), T0);

    assert.deepEqual(getDueChallengeIds(challenges, since, T0), []);
    assert.deepEqual(
        getDueChallengeIds(challenges, since, T0 + 3 * MINUTE - 1),
        [],
        "a millisecond short is still short"
    );
    assert.deepEqual(
        getDueChallengeIds(challenges, since, T0 + 3 * MINUTE),
        ["steps", "meals"],
        "everything waiting that long is collected together"
    );
});

test("the clock starts when the challenge finishes, not when the app looks", () => {
    const inProgress = [challenge("steps", { claimable: false })];
    let since = trackClaimableSince(inProgress, new Map(), T0);
    assert.equal(since.size, 0, "an unfinished challenge has nothing to wait for");

    // Finishes two minutes in, so it is due three minutes after *that*.
    const finished = [challenge("steps")];
    since = trackClaimableSince(finished, since, T0 + 2 * MINUTE);

    assert.deepEqual(getDueChallengeIds(finished, since, T0 + 4 * MINUTE), []);
    assert.deepEqual(getDueChallengeIds(finished, since, T0 + 5 * MINUTE), ["steps"]);
});

test("repeated passes do not restart the wait", () => {
    const challenges = [challenge("steps")];
    let since = trackClaimableSince(challenges, new Map(), T0);

    // The shell re-renders constantly; each pass must keep the original start.
    for (let elapsed = 0; elapsed < 3 * MINUTE; elapsed += 15 * 1000) {
        since = trackClaimableSince(challenges, since, T0 + elapsed);
    }

    assert.equal(since.get("steps"), T0);
    assert.deepEqual(getDueChallengeIds(challenges, since, T0 + 3 * MINUTE), ["steps"]);
});

test("a reward collected by hand drops out and cannot be collected again", () => {
    const waiting = [challenge("steps")];
    let since = trackClaimableSince(waiting, new Map(), T0);

    // The user taps Collect a minute in. Some already-claimed rows keep
    // `claimable` set, so `claimed` is what settles it.
    const collected = [challenge("steps", { claimed: true })];
    since = trackClaimableSince(collected, since, T0 + MINUTE);

    assert.equal(since.size, 0);
    assert.deepEqual(getDueChallengeIds(collected, since, T0 + 10 * MINUTE), []);
    assert.equal(getNextCheckDelayMs(collected, since, T0 + MINUTE), null);
});

test("a new period reusing an id waits its own three minutes", () => {
    const yesterday = [challenge("steps")];
    let since = trackClaimableSince(yesterday, new Map(), T0);

    // Claimed and rolled over: the id is briefly absent from the waiting set,
    // which must clear the expired countdown rather than let the fresh
    // challenge inherit it and collect itself instantly.
    since = trackClaimableSince([challenge("steps", { claimed: true })], since, T0 + 4 * MINUTE);
    const today = [challenge("steps")];
    since = trackClaimableSince(today, since, T0 + 24 * 60 * MINUTE);

    assert.deepEqual(getDueChallengeIds(today, since, T0 + 24 * 60 * MINUTE), []);
    assert.deepEqual(
        getDueChallengeIds(today, since, T0 + 24 * 60 * MINUTE + 3 * MINUTE),
        ["steps"]
    );
});

test("time spent backgrounded counts towards the wait", () => {
    const challenges = [challenge("steps")];
    const since = trackClaimableSince(challenges, new Map(), T0);

    // Timers stop while the app is away, so the check that matters is the one
    // on the way back: an hour later the reward is long overdue.
    assert.deepEqual(getDueChallengeIds(challenges, since, T0 + 60 * MINUTE), ["steps"]);
});

test("the next check is scheduled for the earliest reward, never negative", () => {
    const first = [challenge("steps")];
    let since = trackClaimableSince(first, new Map(), T0);
    const both = [challenge("steps"), challenge("meals")];
    since = trackClaimableSince(both, since, T0 + MINUTE);

    // "steps" started a minute earlier, so it is what the timer waits for.
    assert.equal(getNextCheckDelayMs(both, since, T0 + MINUTE), 2 * MINUTE);
    // Already overdue: ask for another look now rather than a wait in the past.
    assert.equal(getNextCheckDelayMs(both, since, T0 + 10 * MINUTE), 0);
    // Nothing waiting means no timer at all.
    assert.equal(getNextCheckDelayMs([], new Map(), T0), null);
});
