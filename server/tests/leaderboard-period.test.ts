import assert from "node:assert/strict";
import test from "node:test";

import { getLeaderboardWindow } from "../src/services/leaderboard-period.js";

const now = new Date("2026-07-16T18:45:00.000Z");

test("daily leaderboard uses one UTC calendar day", () => {
    const window = getLeaderboardWindow("daily", now);

    assert.equal(window.start.toISOString(), "2026-07-16T00:00:00.000Z");
    assert.equal(window.end.toISOString(), "2026-07-17T00:00:00.000Z");
    assert.equal(window.cacheKey, "daily:2026-07-16");
});

test("weekly leaderboard resets on Sunday at 00:00 UTC", () => {
    const window = getLeaderboardWindow("weekly", now);

    assert.equal(window.start.toISOString(), "2026-07-12T00:00:00.000Z");
    assert.equal(window.end.toISOString(), "2026-07-19T00:00:00.000Z");
    assert.equal(window.cacheKey, "weekly:2026-07-12");
});

test("Sunday begins a new weekly leaderboard window", () => {
    const sunday = new Date("2026-07-19T00:00:00.000Z");
    const window = getLeaderboardWindow("weekly", sunday);

    assert.equal(window.start.toISOString(), "2026-07-19T00:00:00.000Z");
    assert.equal(window.end.toISOString(), "2026-07-26T00:00:00.000Z");
});

test("monthly leaderboard handles the next month boundary", () => {
    const window = getLeaderboardWindow("monthly", now);

    assert.equal(window.start.toISOString(), "2026-07-01T00:00:00.000Z");
    assert.equal(window.end.toISOString(), "2026-08-01T00:00:00.000Z");
    assert.equal(window.cacheKey, "monthly:2026-07-01");
});
