import assert from "node:assert/strict";
import test from "node:test";

import { applyLivePrice } from "../src/services/paddle-catalog.service.js";
import {
    getMembershipFallbackPriceEnvName,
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

test("a live Paddle price replaces the stored amount and currency", () => {
    // The point of the rewrite: what the paywall shows comes from Paddle, so a
    // dashboard reprice reaches users without a migration or a deploy.
    const shown = applyLivePrice(
        { priceMinor: PREMIUM_YEARLY.priceMinor, currency: "INR" },
        {
            priceId: "pri_premium_yearly",
            amountMinor: 59900,
            currency: "INR",
            formatted: "₹599.00",
        }
    );

    assert.equal(shown.priceMinor, 59900);
    assert.equal(shown.currency, "INR");
    assert.equal(shown.priceFormatted, "₹599.00");
    assert.equal(shown.priceSource, "paddle");
});

test("a localized Paddle price overrides the seeded currency, not just the amount", () => {
    // A buyer outside India is quoted in their own currency. Carrying the
    // stored INR through with a USD amount would misprice by ~85x.
    const shown = applyLivePrice(
        { priceMinor: STARTER_MONTHLY.priceMinor, currency: "INR" },
        {
            priceId: "pri_starter_monthly",
            amountMinor: 99,
            currency: "USD",
            formatted: "$0.99",
        }
    );

    assert.equal(shown.priceMinor, 99);
    assert.equal(shown.currency, "USD");
});

test("a plan with no live price keeps its stored amount rather than showing zero", () => {
    // Paddle being unreachable must degrade to the seeded price, not blank the
    // paywall and not render a free plan.
    const shown = applyLivePrice(
        { priceMinor: STARTER_YEARLY.priceMinor, currency: "INR" },
        undefined
    );

    assert.equal(shown.priceMinor, 29900);
    assert.equal(shown.currency, "INR");
    assert.equal(shown.priceFormatted, null);
    assert.equal(shown.priceSource, "stored");
});
