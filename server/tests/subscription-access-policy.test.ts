import assert from "node:assert/strict";
import test from "node:test";

import {
    HARD_PAYWALL_PROTECTED_PREFIXES,
    isHardPaywallProtectedPath,
    paidAccessSatisfiesRoute,
} from "../src/middleware/subscription-access-policy.js";

test("hard paywall protects every main application route family", () => {
    for (const prefix of HARD_PAYWALL_PROTECTED_PREFIXES) {
        assert.equal(isHardPaywallProtectedPath(prefix), true);
        assert.equal(isHardPaywallProtectedPath(`${prefix}/example`), true);
    }
});

test("hard paywall denies no-access users and enforces Premium above Starter", () => {
    assert.equal(paidAccessSatisfiesRoute(null), false);
    assert.equal(
        paidAccessSatisfiesRoute({ authorized: false, tier: "premium" }),
        false
    );
    assert.equal(
        paidAccessSatisfiesRoute({ authorized: true, tier: "starter" }),
        true
    );
    assert.equal(
        paidAccessSatisfiesRoute(
            { authorized: true, tier: "starter" },
            "premium"
        ),
        false
    );
    assert.equal(
        paidAccessSatisfiesRoute(
            { authorized: true, tier: "premium" },
            "starter"
        ),
        true
    );
});

test("hard paywall leaves login, onboarding, subscription, admin, and health routes outside the global paid prefix set", () => {
    for (const path of [
        "/login",
        "/signup",
        "/auth/complete-onboarding",
        "/subscription/access",
        "/subscription/redeem",
        "/payments/revenuecat/webhook",
        "/admin/access-codes",
        "/docs",
        "/health",
    ]) {
        assert.equal(isHardPaywallProtectedPath(path), false, path);
    }

    assert.equal(isHardPaywallProtectedPath("/apple"), false);
    assert.equal(isHardPaywallProtectedPath("/foodie"), false);
});
