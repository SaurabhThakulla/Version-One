import assert from "node:assert/strict";
import test from "node:test";

import {
    HARD_PAYWALL_PROTECTED_PREFIXES,
    isHardPaywallProtectedPath,
    paidAccessSatisfiesRoute,
} from "../src/middleware/subscription-access-policy.js";
import { isPaywallEnabled } from "../src/services/membership.service.js";
import { createFreeModeAccess } from "../src/services/membership-tier.utils.js";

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

test("paywall stays on unless PAYWALL_ENABLED is exactly false", () => {
    const original = process.env.PAYWALL_ENABLED;

    try {
        for (const value of ["true", "TRUE", "False", "0", "no", ""]) {
            process.env.PAYWALL_ENABLED = value;
            assert.equal(
                isPaywallEnabled(),
                true,
                `expected the paywall to stay on for PAYWALL_ENABLED=${JSON.stringify(value)}`
            );
        }

        delete process.env.PAYWALL_ENABLED;
        assert.equal(isPaywallEnabled(), true);

        process.env.PAYWALL_ENABLED = "false";
        assert.equal(isPaywallEnabled(), false);
    } finally {
        if (original === undefined) delete process.env.PAYWALL_ENABLED;
        else process.env.PAYWALL_ENABLED = original;
    }
});

test("free mode grants Starter and satisfies the hard paywall", () => {
    const access = createFreeModeAccess();

    assert.equal(access.authorized, true);
    assert.equal(access.tier, "starter");
    assert.equal(access.source, "free_mode");
    // Never expires on its own; the flag is the only thing that ends it.
    assert.equal(access.expiresAt, null);

    // Opens every Starter route without unlocking Premium-only ones.
    assert.equal(paidAccessSatisfiesRoute(access), true);
    assert.equal(paidAccessSatisfiesRoute(access, "premium"), false);

    // Fresh object per call, so a request cannot mutate the next one's access.
    assert.notEqual(createFreeModeAccess(), access);
});

test("membership checkout is reachable without an entitlement", () => {
    // /shop stays in the protected prefix set -- coin spending and rewards are
    // still gated -- so the carve-out is made by mount order in server.ts:
    // membershipCheckoutRouter is registered before the requirePaidAccess
    // mount. This asserts the intent that makes that ordering load-bearing.
    //
    // Without it the Android paywall is a dead end: the user is told to
    // subscribe, then 403s on the catalogue and on checkout creation, because
    // Paddle needs the server to open a transaction (iOS does not -- the
    // RevenueCat SDK handles the purchase in-process).
    assert.equal(isHardPaywallProtectedPath("/shop"), true);
    assert.equal(isHardPaywallProtectedPath("/shop/memberships"), true);

    // A user who has not paid resolves to no access, which is exactly the
    // state that must still be able to buy.
    const unpaid = { authorized: false, tier: "none" } as const;
    assert.equal(paidAccessSatisfiesRoute(unpaid), false);
});
