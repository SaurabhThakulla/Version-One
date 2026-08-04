import assert from "node:assert/strict";
import test from "node:test";

import {
    OFFLINE_GRACE_MS,
    evaluateCachedAccess,
} from "../subscriptionAccessCachePolicy.ts";

const now = new Date("2026-08-03T12:00:00.000Z");
const minutesAgo = (m) => new Date(now.getTime() - m * 60_000).toISOString();
const hoursAgo = (h) => new Date(now.getTime() - h * 3_600_000).toISOString();

const grant = (overrides = {}) => ({
    access: {
        authorized: true,
        tier: "premium",
        source: "revenuecat",
        status: "active",
        expiresAt: null,
        store: "PLAY_STORE",
        productId: "premium_monthly",
        ...overrides.access,
    },
    verifiedAt: overrides.verifiedAt ?? minutesAgo(5),
});

test("a recently verified grant stands in for an unreachable server", () => {
    const result = evaluateCachedAccess(grant(), now);
    assert.ok(result);
    assert.equal(result.access.tier, "premium");
});

test("the cache never outlives the subscription's own expiry", () => {
    // Still inside the grace window, but the subscription itself has ended.
    assert.equal(
        evaluateCachedAccess(
            grant({ access: { expiresAt: "2026-08-03T11:59:00.000Z" } }),
            now
        ),
        null
    );

    // An expiry still in the future is honoured.
    assert.ok(
        evaluateCachedAccess(
            grant({ access: { expiresAt: "2026-09-01T00:00:00.000Z" } }),
            now
        )
    );
});

test("a stale grant expires so revocation cannot be ridden out offline", () => {
    assert.ok(evaluateCachedAccess(grant({ verifiedAt: hoursAgo(71) }), now));
    assert.equal(
        evaluateCachedAccess(grant({ verifiedAt: hoursAgo(73) }), now),
        null
    );
    assert.equal(OFFLINE_GRACE_MS, 72 * 60 * 60 * 1000);
});

test("only a positive grant is ever replayed", () => {
    assert.equal(
        evaluateCachedAccess(
            grant({ access: { authorized: false, tier: "none", source: "none" } }),
            now
        ),
        null
    );
});

test("unusable timestamps fail closed", () => {
    // A clock moved backwards must not extend the window.
    assert.equal(
        evaluateCachedAccess(
            grant({ verifiedAt: new Date(now.getTime() + 60_000).toISOString() }),
            now
        ),
        null
    );
    assert.equal(evaluateCachedAccess(grant({ verifiedAt: "not-a-date" }), now), null);
    assert.equal(
        evaluateCachedAccess(grant({ access: { expiresAt: "not-a-date" } }), now),
        null
    );
});
