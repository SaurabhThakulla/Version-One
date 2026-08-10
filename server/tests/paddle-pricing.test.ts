import assert from "node:assert/strict";
import test from "node:test";

import {
    getMembershipFallbackPriceEnvName,
    membershipPriceMatchesPlan,
    resolveMembershipPriceId,
} from "../src/services/paddle-pricing.utils.js";

// The catalogue as migration 0072 leaves it: Starter and Premium share the
// 30/365 day durations, and only the plan id tells them apart.
const PREMIUM_MONTHLY = { id: "monthly", priceMinor: 9900, currency: "INR" };
const PREMIUM_YEARLY = { id: "yearly", priceMinor: 79900, currency: "INR" };
const STARTER_MONTHLY = {
    id: "starter-monthly",
    priceMinor: 3900,
    currency: "INR",
};
const STARTER_YEARLY = {
    id: "starter-yearly",
    priceMinor: 29900,
    currency: "INR",
};

test("Starter plans never resolve to a Premium price id", () => {
    // The regression this guards: the fallback used to match on durationDays,
    // so starter-monthly (30 days) picked up PADDLE_MONTHLY_PRICE_ID and
    // starter-yearly (365 days) picked up PADDLE_YEARLY_PRICE_ID -- the
    // Premium price objects. Starter buyers were charged Premium money.
    assert.equal(
        getMembershipFallbackPriceEnvName(STARTER_MONTHLY.id),
        "PADDLE_STARTER_MONTHLY_PRICE_ID"
    );
    assert.equal(
        getMembershipFallbackPriceEnvName(STARTER_YEARLY.id),
        "PADDLE_STARTER_YEARLY_PRICE_ID"
    );

    const premiumEnv = {
        PADDLE_MONTHLY_PRICE_ID: "pri_premium_monthly",
        PADDLE_YEARLY_PRICE_ID: "pri_premium_yearly",
    } as NodeJS.ProcessEnv;

    // With only the Premium ids configured, Starter must resolve to nothing
    // rather than borrowing one of them.
    assert.equal(resolveMembershipPriceId(STARTER_MONTHLY, premiumEnv), "");
    assert.equal(resolveMembershipPriceId(STARTER_YEARLY, premiumEnv), "");
});

test("an unmapped plan id resolves to no price id, so checkout fails closed", () => {
    assert.equal(getMembershipFallbackPriceEnvName("some-new-plan"), "");
    assert.equal(
        resolveMembershipPriceId(
            { id: "some-new-plan" },
            { PADDLE_YEARLY_PRICE_ID: "pri_premium_yearly" } as NodeJS.ProcessEnv
        ),
        ""
    );
});

test("the plan's own paddle_price_id wins over the env fallback", () => {
    assert.equal(
        resolveMembershipPriceId(
            { ...PREMIUM_YEARLY, paddlePriceId: "  pri_from_db  " },
            { PADDLE_YEARLY_PRICE_ID: "pri_from_env" } as NodeJS.ProcessEnv
        ),
        "pri_from_db"
    );

    // Blank/whitespace is treated as unset, not as a deliberate empty id.
    assert.equal(
        resolveMembershipPriceId(
            { ...PREMIUM_YEARLY, paddlePriceId: "   " },
            { PADDLE_YEARLY_PRICE_ID: "pri_from_env" } as NodeJS.ProcessEnv
        ),
        "pri_from_env"
    );
});

test("Premium plans keep their existing env fallbacks", () => {
    const env = {
        PADDLE_WEEKLY_PRICE_ID: "pri_weekly",
        PADDLE_MONTHLY_PRICE_ID: "pri_monthly",
        PADDLE_YEARLY_PRICE_ID: "pri_yearly",
    } as NodeJS.ProcessEnv;

    assert.equal(resolveMembershipPriceId(PREMIUM_MONTHLY, env), "pri_monthly");
    assert.equal(resolveMembershipPriceId(PREMIUM_YEARLY, env), "pri_yearly");
    assert.equal(resolveMembershipPriceId({ id: "weekly" }, env), "pri_weekly");
    assert.equal(
        resolveMembershipPriceId({ id: "weekly-membership" }, env),
        "pri_weekly"
    );
});

test("a Paddle price that disagrees with the displayed price is rejected", () => {
    // Migration 0072 reprices yearly Premium to INR 799 while the Paddle price
    // object still says INR 948. Opening that checkout would charge 948 for a
    // 799 listing, so it must not match.
    assert.equal(
        membershipPriceMatchesPlan(
            { amountMinor: 94800, currency: "INR" },
            PREMIUM_YEARLY
        ),
        false
    );

    assert.equal(
        membershipPriceMatchesPlan(
            { amountMinor: 79900, currency: "INR" },
            PREMIUM_YEARLY
        ),
        true
    );
});

test("an unreadable or foreign-currency Paddle price is rejected", () => {
    // A malformed payload must fail closed rather than pass by coincidence.
    assert.equal(
        membershipPriceMatchesPlan(
            { amountMinor: undefined, currency: undefined },
            STARTER_MONTHLY
        ),
        false
    );

    // Right number, wrong currency: INR 39 is not USD 39.
    assert.equal(
        membershipPriceMatchesPlan(
            { amountMinor: 3900, currency: "USD" },
            STARTER_MONTHLY
        ),
        false
    );
});
