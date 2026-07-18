import assert from "node:assert/strict";
import test from "node:test";

import {
    buildProfileAuraActivity,
    getAuraActivityQueryStart,
    type AuraActivityBucket,
} from "../src/services/aura-activity-period.js";

const now = new Date("2026-07-17T18:45:00.000Z");

const dailyBuckets: AuraActivityBucket[] = [
    { start: new Date("2025-08-10T00:00:00.000Z"), aura: 17 },
    { start: new Date("2026-02-10T00:00:00.000Z"), aura: 13 },
    { start: new Date("2026-05-10T00:00:00.000Z"), aura: 11 },
    { start: new Date("2026-06-30T00:00:00.000Z"), aura: 7 },
    { start: new Date("2026-07-12T00:00:00.000Z"), aura: 5 },
    { start: new Date("2026-07-17T00:00:00.000Z"), aura: 20 },
];

test("free Aura activity includes last week and month", () => {
    const activity = buildProfileAuraActivity(dailyBuckets, false, now);

    assert.deepEqual(activity.weekly.points.map((point) => point.label), [
        "Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri",
    ]);
    assert.deepEqual(activity.weekly.points.map((point) => point.aura), [0, 5, 0, 0, 0, 0, 20]);
    assert.deepEqual(activity.monthly.points.map((point) => point.aura), [0, 0, 7, 0, 5, 20]);
    assert.equal(activity.weekly.totalAura, 25);
    assert.equal(activity.monthly.totalAura, 32);
    assert.equal(activity.threeMonths, null);
    assert.equal(activity.yearly, null);
});

test("premium Aura activity includes three-month and yearly history", () => {
    const activity = buildProfileAuraActivity(dailyBuckets, true, now);

    assert.deepEqual(
        activity.threeMonths?.points.map((point) => point.aura),
        [0, 11, 0, 0, 7, 25]
    );
    assert.equal(activity.threeMonths?.totalAura, 43);
    assert.equal(activity.yearly?.points.length, 12);
    assert.equal(activity.yearly?.totalAura, 73);
});

test("query start covers only the ranges available to the user's plan", () => {
    assert.equal(getAuraActivityQueryStart(now, false).toISOString(), "2026-06-18T00:00:00.000Z");
    assert.equal(getAuraActivityQueryStart(now, true).toISOString(), "2025-08-01T00:00:00.000Z");
});
