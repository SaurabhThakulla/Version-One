import assert from "node:assert/strict";
import test from "node:test";

import {
    CHALLENGE_DEFINITIONS,
    evaluateChallengeClaim,
    getChallengeDefinition,
    getChallengePeriodKey,
    getWeekStartDateKey,
    isChallengeId,
} from "../src/services/challenge.utils.js";

test("weeks start on Monday and are stable across the whole week", () => {
    // 2026-08-03 is a Monday.
    assert.equal(getWeekStartDateKey("2026-08-03"), "2026-08-03");
    assert.equal(getWeekStartDateKey("2026-08-06"), "2026-08-03");
    // Sunday belongs to the week that began six days earlier, not the next one.
    assert.equal(getWeekStartDateKey("2026-08-09"), "2026-08-03");
    assert.equal(getWeekStartDateKey("2026-08-10"), "2026-08-10");

    // Crossing a month and a year boundary.
    assert.equal(getWeekStartDateKey("2026-03-01"), "2026-02-23");
    assert.equal(getWeekStartDateKey("2027-01-01"), "2026-12-28");
});

test("daily challenges claim per day and weekly ones per week", () => {
    const daily = getChallengeDefinition("meal_log")!;
    const weekly = getChallengeDefinition("weekly_meal_days")!;

    assert.equal(getChallengePeriodKey(daily, "2026-08-06"), "2026-08-06");
    // Two different days in the same week share one weekly claim slot, so the
    // existing (user, type, date) unique index prevents a second claim.
    assert.equal(getChallengePeriodKey(weekly, "2026-08-06"), "2026-08-03");
    assert.equal(getChallengePeriodKey(weekly, "2026-08-09"), "2026-08-03");
    assert.notEqual(
        getChallengePeriodKey(weekly, "2026-08-10"),
        getChallengePeriodKey(weekly, "2026-08-09")
    );
});

test("a reward is claimable only once, and only when complete", () => {
    assert.equal(
        evaluateChallengeClaim({ progress: 0, target: 1, claimed: false }),
        "incomplete"
    );
    assert.equal(
        evaluateChallengeClaim({ progress: 1, target: 1, claimed: false }),
        "claimable"
    );
    // Overshooting a target still claims exactly once.
    assert.equal(
        evaluateChallengeClaim({ progress: 9, target: 5, claimed: false }),
        "claimable"
    );
    assert.equal(
        evaluateChallengeClaim({ progress: 9, target: 5, claimed: true }),
        "already_claimed"
    );
});

test("challenge definitions stay consistent and identifiable", () => {
    const ids = CHALLENGE_DEFINITIONS.map((challenge) => challenge.id);
    assert.equal(new Set(ids).size, ids.length, "duplicate challenge id");

    for (const challenge of CHALLENGE_DEFINITIONS) {
        assert.ok(challenge.target >= 1, `${challenge.id} target must be positive`);
        assert.ok(
            challenge.auraReward > 0,
            `${challenge.id} must award Aura`
        );
        assert.ok(isChallengeId(challenge.id));
    }

    // Daily rewards match the 5 Aura the old automatic award granted.
    for (const challenge of CHALLENGE_DEFINITIONS) {
        if (challenge.cadence === "daily") {
            assert.equal(challenge.auraReward, 5, challenge.id);
        }
    }

    assert.equal(isChallengeId("not_a_challenge"), false);
    assert.equal(getChallengeDefinition("not_a_challenge"), null);
});
