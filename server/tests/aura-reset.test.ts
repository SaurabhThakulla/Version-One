import assert from "node:assert/strict";
import test from "node:test";

import { getAuraDateKey } from "../src/utils/date.js";
import { getLeaderboardWindow } from "../src/services/leaderboard-period.js";

test("the Aura day is UTC, whatever the device's timezone says", () => {
    // 23:30 UTC is already "tomorrow" in Asia/Kolkata (+05:30) and still
    // "yesterday" in America/Los_Angeles (-07:00). The Aura day follows
    // neither -- a period must close at one instant for everyone, or the same
    // calendar day means different things to different users and the
    // leaderboard stops agreeing with the challenge that fed it.
    assert.equal(getAuraDateKey(new Date("2026-08-11T23:30:00Z")), "2026-08-11");
    assert.equal(getAuraDateKey(new Date("2026-08-12T00:30:00Z")), "2026-08-12");

    // The boundary itself belongs to the new day.
    assert.equal(getAuraDateKey(new Date("2026-08-12T00:00:00Z")), "2026-08-12");
    assert.equal(
        getAuraDateKey(new Date("2026-08-11T23:59:59.999Z")),
        "2026-08-11"
    );
});

test("the monthly Aura window opens at 00:00 UTC on the 1st", () => {
    const mid = getLeaderboardWindow("monthly", new Date("2026-08-11T13:45:00Z"));

    assert.equal(mid.start.toISOString(), "2026-08-01T00:00:00.000Z");
    assert.equal(mid.end.toISOString(), "2026-09-01T00:00:00.000Z");
    assert.equal(mid.startDateKey, "2026-08-01");
});

test("everyone's monthly Aura is zero at the reset instant", () => {
    // Nothing stores a running monthly total: totals are recomputed from the
    // event list on every read (see buildAuraEventsSql), so the reset is the
    // window moving, not a column being cleared. This asserts that the moment
    // September opens, no August event can fall inside the window -- which is
    // what "reset to 0 for all users" means here.
    const septemberOpen = getLeaderboardWindow(
        "monthly",
        new Date("2026-09-01T00:00:00Z")
    );

    assert.equal(septemberOpen.start.toISOString(), "2026-09-01T00:00:00.000Z");

    const lastAugustInstant = new Date("2026-08-31T23:59:59.999Z");
    assert.ok(
        lastAugustInstant < septemberOpen.start,
        "an event from the final moment of August must fall outside September's window"
    );

    // The window is half-open, so the boundary instant counts once and only
    // toward the new month.
    const augustWindow = getLeaderboardWindow(
        "monthly",
        new Date("2026-08-31T23:59:59Z")
    );
    assert.equal(
        augustWindow.end.toISOString(),
        septemberOpen.start.toISOString(),
        "August's exclusive end must be exactly September's inclusive start"
    );
});

test("December rolls into the next year rather than month 13", () => {
    const december = getLeaderboardWindow(
        "monthly",
        new Date("2026-12-20T09:00:00Z")
    );

    assert.equal(december.start.toISOString(), "2026-12-01T00:00:00.000Z");
    assert.equal(december.end.toISOString(), "2027-01-01T00:00:00.000Z");
});
