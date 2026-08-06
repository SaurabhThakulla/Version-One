import assert from "node:assert/strict";
import test from "node:test";

import {
    addDaysToDateKey,
    CHALLENGE_DEFINITIONS,
    CHALLENGE_SWEEP_LOOKBACK_DAYS,
    evaluateChallengeClaim,
    getChallengeDefinition,
    getChallengePeriodKey,
    getWeekStartDateKey,
    isChallengeId,
    planChallengeSweep,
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

test("date keys step across month and year boundaries", () => {
    assert.equal(addDaysToDateKey("2026-08-04", 1), "2026-08-05");
    assert.equal(addDaysToDateKey("2026-08-04", -1), "2026-08-03");
    assert.equal(addDaysToDateKey("2026-08-31", 1), "2026-09-01");
    assert.equal(addDaysToDateKey("2026-01-01", -1), "2025-12-31");
    // Leap day, so the arithmetic cannot be a naive 30-day month.
    assert.equal(addDaysToDateKey("2028-02-28", 1), "2028-02-29");
    assert.throws(() => addDaysToDateKey("not-a-date", 1));
});

test("nothing is swept while the current period is still open", () => {
    const openToday = planChallengeSweep({
        lastSeenDateKey: "2026-08-04",
        todayKey: "2026-08-04",
    });
    assert.deepEqual(openToday, {
        dailyDateKeys: [],
        weekStartKeys: [],
        loginDateKey: null,
    });

    // No watermark: we have never served this user, so no day is provably
    // theirs and nothing is retro-awarded.
    assert.deepEqual(
        planChallengeSweep({ lastSeenDateKey: null, todayKey: "2026-08-04" }),
        { dailyDateKeys: [], weekStartKeys: [], loginDateKey: null }
    );

    // A clock or timezone shift that moves the user backwards must not sweep
    // the day they are currently sitting in.
    assert.deepEqual(
        planChallengeSweep({
            lastSeenDateKey: "2026-08-06",
            todayKey: "2026-08-04",
        }),
        { dailyDateKeys: [], weekStartKeys: [], loginDateKey: null }
    );
});

test("a closed day is swept, and its week only once the week has closed", () => {
    // 2026-08-05 and 2026-08-06 are Wednesday and Thursday of the same week.
    const nextDay = planChallengeSweep({
        lastSeenDateKey: "2026-08-05",
        todayKey: "2026-08-06",
    });
    assert.deepEqual(nextDay.dailyDateKeys, ["2026-08-05"]);
    assert.equal(nextDay.loginDateKey, "2026-08-05");
    // Still inside the same week, so the weekly collect button keeps its slot.
    assert.deepEqual(nextDay.weekStartKeys, []);

    // Thursday to the following Monday: last week is now closed, and its whole
    // week start is swept even though the user was not seen on the Monday.
    const acrossWeeks = planChallengeSweep({
        lastSeenDateKey: "2026-08-06",
        todayKey: "2026-08-10",
    });
    assert.deepEqual(acrossWeeks.dailyDateKeys, [
        "2026-08-06",
        "2026-08-07",
        "2026-08-08",
        "2026-08-09",
    ]);
    assert.deepEqual(acrossWeeks.weekStartKeys, ["2026-08-03"]);
    // Only the watermark day proves the app was opened.
    assert.equal(acrossWeeks.loginDateKey, "2026-08-06");
});

test("a long absence is bounded, and drops the unreachable login day", () => {
    const plan = planChallengeSweep({
        lastSeenDateKey: "2026-01-01",
        todayKey: "2026-08-04",
    });

    assert.equal(plan.dailyDateKeys.length, CHALLENGE_SWEEP_LOOKBACK_DAYS);
    assert.equal(
        plan.dailyDateKeys[0],
        addDaysToDateKey("2026-08-04", -CHALLENGE_SWEEP_LOOKBACK_DAYS)
    );
    assert.equal(plan.dailyDateKeys.at(-1), "2026-08-03");
    // The day they were last seen fell out of the window, so daily_login has
    // nothing provable left to settle.
    assert.equal(plan.loginDateKey, null);

    for (const weekStart of plan.weekStartKeys) {
        assert.ok(
            weekStart < getWeekStartDateKey("2026-08-04"),
            `${weekStart} is not a closed week`
        );
        assert.equal(getWeekStartDateKey(weekStart), weekStart);
    }
    assert.equal(new Set(plan.weekStartKeys).size, plan.weekStartKeys.length);
});

test("every swept period lines up with the claim slot it settles", () => {
    const plan = planChallengeSweep({
        lastSeenDateKey: "2026-07-28",
        todayKey: "2026-08-04",
    });

    for (const definition of CHALLENGE_DEFINITIONS) {
        const periodKeys =
            definition.cadence === "weekly" ? plan.weekStartKeys : plan.dailyDateKeys;

        for (const periodKey of periodKeys) {
            // A swept reward writes the same reward_date a manual collect on
            // that day would have, so the unique index still blocks doubles.
            assert.equal(
                getChallengePeriodKey(definition, periodKey),
                periodKey,
                `${definition.id} sweeps a period it cannot claim`
            );
        }
    }

    // daily_login is the one challenge with no stored rows behind it.
    const bySource = CHALLENGE_DEFINITIONS.filter(
        (challenge) => challenge.sweepSource === "app_open"
    ).map((challenge) => challenge.id);
    assert.deepEqual(bySource, ["daily_login"]);
});
