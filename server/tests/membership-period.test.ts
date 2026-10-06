import assert from "node:assert/strict";
import test from "node:test";

import {
    RENEWAL_GRACE_DAYS,
    computeMembershipPeriodEnd,
} from "../src/services/membership-period.utils.js";

const day = (iso: string) => new Date(`${iso}T10:00:00.000Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

test("one-time passes run exactly durationDays", () => {
    const end = computeMembershipPeriodEnd(day("2026-01-01"), 30, {
        recurring: false,
        startsFresh: true,
    });
    assert.equal(iso(end), "2026-01-31");
});

test("monthly subscription never ends before the next calendar-month charge", () => {
    // A 31-day month: 30 days would end on Jul 31, the charge is Aug 1.
    const start = day("2026-07-01");
    const end = computeMembershipPeriodEnd(start, 30, {
        recurring: true,
        startsFresh: true,
    });
    assert.equal(iso(end), `2026-08-0${1 + RENEWAL_GRACE_DAYS}`);
    assert.ok(end >= day("2026-08-01"));
});

test("yearly subscription covers a leap-year renewal", () => {
    const end = computeMembershipPeriodEnd(day("2027-03-01"), 365, {
        recurring: true,
        startsFresh: true,
    });
    // 365 days would be 2028-02-29; Paddle charges on 2028-03-01.
    assert.ok(end >= day("2028-03-01"));
});

test("renewals stack without growing the grace lead", () => {
    let end = computeMembershipPeriodEnd(day("2026-01-15"), 30, {
        recurring: true,
        startsFresh: true,
    });
    for (let cycle = 1; cycle <= 12; cycle += 1) {
        const charge = new Date(day("2026-01-15"));
        charge.setUTCMonth(charge.getUTCMonth() + cycle);
        assert.ok(end >= charge, `access lapsed before charge ${cycle}`);
        end = computeMembershipPeriodEnd(end, 30, {
            recurring: true,
            startsFresh: false,
        });
    }
    // After 13 periods the lead over the 13th charge is still just the grace.
    assert.equal(iso(end), "2027-02-17");
});
