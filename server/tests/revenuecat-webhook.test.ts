import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import {
    canApplyRevenueCatTransfer,
    canApplyRevenueCatProjection,
    eventIncludesEntitlement,
    eventShouldGrantAccess,
    getRevenueCatEntitlementConfigs,
    getRevenueCatEffectiveEventProductId,
    getRevenueCatUserCandidates,
    isRevenueCatEnvironmentAllowed,
    parseRevenueCatAllowedEnvironments,
    parseRevenueCatWebhookPayload,
    resolveRevenueCatProductMapping,
    resolveRevenueCatEventLifecycle,
    resolveRevenueCatSubscriberLifecycle,
    shouldPersistRevenueCatEntitlementSnapshot,
    validateRevenueCatLifecycleProductMappings,
    validateRevenueCatProductEntitlementMatch,
    verifyRevenueCatAuthorization,
    verifyRevenueCatHmacSignature,
} from "../src/services/revenuecat-webhook.utils.js";
import {
    membershipTierSatisfies,
    resolveHighestMembershipTier,
    resolveSubscriptionAccessProjection,
} from "../src/services/membership-tier.utils.js";

const userId = "11111111-1111-4111-8111-111111111111";
const aliasUserId = "22222222-2222-4222-8222-222222222222";

const buildPayload = (overrides: Record<string, unknown> = {}) => ({
    api_version: "1.0",
    event: {
        id: "event-1",
        type: "INITIAL_PURCHASE",
        event_timestamp_ms: 1_788_000_000_000,
        app_id: "app_test",
        app_user_id: userId,
        original_app_user_id: "$RCAnonymousID:ignored",
        aliases: [aliasUserId],
        entitlement_id: "aurax_fit_pro",
        entitlement_ids: ["aurax_fit_pro"],
        product_id: "premium_monthly",
        transaction_id: "transaction-1",
        original_transaction_id: "transaction-1",
        purchased_at_ms: 1_788_000_000_000,
        expiration_at_ms: 1_788_604_800_000,
        environment: "SANDBOX",
        store: "TEST_STORE",
        ...overrides,
    },
});

test("RevenueCat Authorization matching is exact and timing-safe", () => {
    const expected = "Bearer test-only-random-webhook-secret";

    assert.equal(verifyRevenueCatAuthorization(expected, expected), true);
    assert.equal(
        verifyRevenueCatAuthorization("Bearer wrong-secret", expected),
        false
    );
    assert.equal(verifyRevenueCatAuthorization(undefined, expected), false);
});

test("RevenueCat HMAC validates the raw body and timestamp", () => {
    const body = Buffer.from(JSON.stringify(buildPayload()));
    const secret = "test-only-signing-secret";
    const timestamp = 1_788_000_000;
    const signature = createHmac("sha256", secret)
        .update(`${timestamp}.`, "utf8")
        .update(body)
        .digest("hex");
    const signatureHeader = `t=${timestamp},v1=${signature}`;

    assert.equal(
        verifyRevenueCatHmacSignature({
            rawBody: body,
            signatureHeader,
            signingSecret: secret,
            nowMs: timestamp * 1_000,
        }),
        true
    );
    assert.equal(
        verifyRevenueCatHmacSignature({
            rawBody: Buffer.from(`${body.toString("utf8")} `),
            signatureHeader,
            signingSecret: secret,
            nowMs: timestamp * 1_000,
        }),
        false
    );
    assert.equal(
        verifyRevenueCatHmacSignature({
            rawBody: body,
            signatureHeader,
            signingSecret: secret,
            nowMs: (timestamp + 301) * 1_000,
        }),
        false
    );
});

test("RevenueCat payload parsing rejects malformed bodies", () => {
    const parsed = parseRevenueCatWebhookPayload(
        Buffer.from(JSON.stringify(buildPayload()))
    );
    assert.equal(parsed.event.id, "event-1");

    assert.throws(() => parseRevenueCatWebhookPayload(Buffer.from("{")));
    assert.throws(() =>
        parseRevenueCatWebhookPayload(
            Buffer.from(JSON.stringify({ api_version: "1.0", event: {} }))
        )
    );
});

const revenueCatMappingEnvNames = [
    "REVENUECAT_STARTER_ENTITLEMENT_ID",
    "REVENUECAT_PREMIUM_ENTITLEMENT_ID",
    "REVENUECAT_ENTITLEMENT_ID",
    "REVENUECAT_STARTER_MONTHLY_PRODUCT_IDS",
    "REVENUECAT_STARTER_YEARLY_PRODUCT_IDS",
    "REVENUECAT_PREMIUM_MONTHLY_PRODUCT_IDS",
    "REVENUECAT_PREMIUM_YEARLY_PRODUCT_IDS",
    "REVENUECAT_MONTHLY_PRODUCT_IDS",
    "REVENUECAT_YEARLY_PRODUCT_IDS",
] as const;

const withCleanRevenueCatMappingEnv = (run: () => void) => {
    const original = new Map(
        revenueCatMappingEnvNames.map((name) => [name, process.env[name]])
    );

    try {
        for (const name of revenueCatMappingEnvNames) {
            delete process.env[name];
        }
        run();
    } finally {
        for (const [name, value] of original) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
    }
};

test("RevenueCat products map to distinct tiers and exact billing periods", () => {
    withCleanRevenueCatMappingEnv(() => {
        assert.deepEqual(
            resolveRevenueCatProductMapping("starter_monthly"),
            {
                tier: "starter",
                entitlementId: "aurax_fit_starter",
                period: "monthly",
                identifiers: new Set(["starter_monthly"]),
                planId: "monthly",
            }
        );
        assert.equal(
            resolveRevenueCatProductMapping("premium_monthly")?.tier,
            "premium"
        );
        assert.equal(
            resolveRevenueCatProductMapping("premium_yearly")?.planId,
            "yearly"
        );
        assert.equal(resolveRevenueCatProductMapping("unknown"), null);

        // Weekly billing is retired: a leftover weekly product must not resolve.
        assert.equal(resolveRevenueCatProductMapping("starter_weekly"), null);
        assert.equal(resolveRevenueCatProductMapping("premium_weekly"), null);

        process.env.REVENUECAT_STARTER_MONTHLY_PRODUCT_IDS =
            "starter_subscription:monthly";
        process.env.REVENUECAT_STARTER_YEARLY_PRODUCT_IDS =
            "starter_subscription:yearly";
        assert.equal(
            resolveRevenueCatProductMapping(
                "starter_subscription:monthly"
            )?.period,
            "monthly"
        );
        assert.equal(
            resolveRevenueCatProductMapping("starter_subscription"),
            null
        );
    });
});

test("RevenueCat mapping rejects duplicate products and entitlement IDs", () => {
    withCleanRevenueCatMappingEnv(() => {
        process.env.REVENUECAT_STARTER_MONTHLY_PRODUCT_IDS = "same_product";
        process.env.REVENUECAT_PREMIUM_MONTHLY_PRODUCT_IDS = "same_product";
        assert.throws(() =>
            resolveRevenueCatProductMapping("configuration_check")
        );

        process.env.REVENUECAT_PREMIUM_MONTHLY_PRODUCT_IDS =
            "premium_monthly";
        process.env.REVENUECAT_STARTER_ENTITLEMENT_ID = "same_entitlement";
        process.env.REVENUECAT_PREMIUM_ENTITLEMENT_ID = "same_entitlement";
        assert.throws(() => getRevenueCatEntitlementConfigs());
    });
});

test("legacy cadence aliases remain Premium-only when explicitly configured", () => {
    withCleanRevenueCatMappingEnv(() => {
        process.env.REVENUECAT_PREMIUM_MONTHLY_PRODUCT_IDS =
            "premium_monthly";
        process.env.REVENUECAT_MONTHLY_PRODUCT_IDS = "monthly";
        assert.equal(
            resolveRevenueCatProductMapping("monthly")?.tier,
            "premium"
        );
        assert.equal(
            resolveRevenueCatProductMapping("monthly")?.period,
            "monthly"
        );
        assert.equal(
            resolveRevenueCatProductMapping("premium_monthly")?.tier,
            "premium"
        );
    });
});

test("RevenueCat environment allowlists fail closed in production", () => {
    assert.deepEqual(
        [...parseRevenueCatAllowedEnvironments(undefined, false)],
        ["SANDBOX"]
    );
    assert.deepEqual(
        [...parseRevenueCatAllowedEnvironments(undefined, true)],
        ["PRODUCTION"]
    );
    assert.deepEqual(
        [...parseRevenueCatAllowedEnvironments("sandbox", false)],
        ["SANDBOX"]
    );

    assert.throws(() => parseRevenueCatAllowedEnvironments("", false));
    assert.throws(() => parseRevenueCatAllowedEnvironments("staging", false));
    assert.throws(() =>
        parseRevenueCatAllowedEnvironments("SANDBOX,PRODUCTION", false)
    );
    assert.throws(() =>
        parseRevenueCatAllowedEnvironments("PRODUCTION", false)
    );
    assert.throws(() =>
        parseRevenueCatAllowedEnvironments("SANDBOX,PRODUCTION", true)
    );
    assert.throws(() => parseRevenueCatAllowedEnvironments("SANDBOX", true));
});

test("RevenueCat access requires a known allowed environment", () => {
    const productionOnly = new Set(["PRODUCTION"]);

    assert.equal(
        isRevenueCatEnvironmentAllowed("PRODUCTION", productionOnly),
        true
    );
    assert.equal(
        isRevenueCatEnvironmentAllowed("production", productionOnly),
        true
    );
    assert.equal(
        isRevenueCatEnvironmentAllowed("SANDBOX", productionOnly),
        false
    );
    assert.equal(isRevenueCatEnvironmentAllowed(null, productionOnly), false);
    assert.equal(
        isRevenueCatEnvironmentAllowed(undefined, productionOnly),
        false
    );
});

test("RevenueCat identity resolution prefers app_user_id and accepts UUID aliases", () => {
    const event = parseRevenueCatWebhookPayload(
        Buffer.from(JSON.stringify(buildPayload()))
    ).event;

    assert.deepEqual(getRevenueCatUserCandidates(event), [userId, aliasUserId]);
    assert.equal(eventIncludesEntitlement(event, "aurax_fit_pro"), true);
    assert.equal(eventIncludesEntitlement(event, "another_entitlement"), false);
});

test("RevenueCat product and entitlement tiers fail closed on mismatch", () => {
    withCleanRevenueCatMappingEnv(() => {
        const starterEvent = parseRevenueCatWebhookPayload(
            Buffer.from(
                JSON.stringify(
                    buildPayload({
                        entitlement_id: "aurax_fit_starter",
                        entitlement_ids: ["aurax_fit_starter"],
                        product_id: "starter_monthly",
                    })
                )
            )
        ).event;
        assert.equal(
            validateRevenueCatProductEntitlementMatch(
                starterEvent,
                starterEvent.product_id
            ).productMapping?.tier,
            "starter"
        );

        const bothEntitlements = {
            ...starterEvent,
            entitlement_ids: ["aurax_fit_starter", "aurax_fit_pro"],
        };
        assert.throws(
            () =>
                validateRevenueCatProductEntitlementMatch(
                    bothEntitlements,
                    bothEntitlements.product_id
                )
        );

        const unexpectedExtraEntitlement = {
            ...starterEvent,
            entitlement_ids: ["aurax_fit_starter", "unrelated_access"],
        };
        assert.throws(() =>
            validateRevenueCatProductEntitlementMatch(
                unexpectedExtraEntitlement,
                unexpectedExtraEntitlement.product_id
            )
        );

        const mismatched = {
            ...starterEvent,
            entitlement_id: "aurax_fit_pro",
            entitlement_ids: ["aurax_fit_pro"],
        };
        assert.throws(() =>
            validateRevenueCatProductEntitlementMatch(
                mismatched,
                mismatched.product_id
            )
        );
    });
});

test("Product changes validate the current and replacement products separately", () => {
    withCleanRevenueCatMappingEnv(() => {
        const changeEvent = parseRevenueCatWebhookPayload(
            Buffer.from(
                JSON.stringify(
                    buildPayload({
                        type: "PRODUCT_CHANGE",
                        entitlement_id: "aurax_fit_pro",
                        entitlement_ids: ["aurax_fit_pro"],
                        product_id: "premium_monthly",
                        new_product_id: "starter_monthly",
                    })
                )
            )
        ).event;

        const mappings = validateRevenueCatLifecycleProductMappings(
            changeEvent
        );
        assert.equal(mappings.productMapping?.tier, "premium");
        assert.equal(mappings.nextProductMapping?.tier, "starter");
        assert.equal(
            getRevenueCatEffectiveEventProductId(changeEvent),
            "premium_monthly",
            "scheduled downgrade must not revoke Premium before RevenueCat makes it effective"
        );

        assert.throws(() =>
            validateRevenueCatLifecycleProductMappings({
                ...changeEvent,
                new_product_id: "unmapped_replacement",
            })
        );
        assert.equal(
            validateRevenueCatLifecycleProductMappings({
                ...changeEvent,
                new_product_id: null,
            }).nextProductMapping,
            null
        );
    });
});

test("membership tier hierarchy keeps Starter below Premium", () => {
    assert.equal(
        resolveHighestMembershipTier({
            hasLegacyPremium: false,
            hasRevenueCatStarter: false,
            hasRevenueCatPremium: false,
        }),
        "none"
    );
    assert.equal(
        resolveHighestMembershipTier({
            hasLegacyPremium: false,
            hasRevenueCatStarter: true,
            hasRevenueCatPremium: false,
        }),
        "starter"
    );
    assert.equal(
        resolveHighestMembershipTier({
            hasLegacyPremium: false,
            hasRevenueCatStarter: true,
            hasRevenueCatPremium: true,
        }),
        "premium"
    );
    assert.equal(
        resolveHighestMembershipTier({
            hasLegacyPremium: true,
            hasRevenueCatStarter: true,
            hasRevenueCatPremium: false,
        }),
        "premium"
    );
});

test("missing never-owned entitlements do not create false tier history", () => {
    assert.equal(
        shouldPersistRevenueCatEntitlementSnapshot({
            hasExistingRow: false,
            status: "expired",
            productId: null,
        }),
        false
    );
    assert.equal(
        shouldPersistRevenueCatEntitlementSnapshot({
            hasExistingRow: true,
            status: "expired",
            productId: null,
        }),
        true
    );
    assert.equal(
        shouldPersistRevenueCatEntitlementSnapshot({
            hasExistingRow: false,
            status: "expired",
            productId: "premium_monthly",
        }),
        true
    );
});

test("RevenueCat access survives cancellation until expiry but not expiration", () => {
    const now = 1_788_000_000_000;
    const future = now + 60_000;

    const cancelled = parseRevenueCatWebhookPayload(
        Buffer.from(
            JSON.stringify(
                buildPayload({
                    type: "CANCELLATION",
                    expiration_at_ms: future,
                })
            )
        )
    ).event;
    assert.equal(eventShouldGrantAccess(cancelled, now), true);

    const refunded = { ...cancelled, cancel_reason: "CUSTOMER_SUPPORT" };
    assert.equal(eventShouldGrantAccess(refunded, now), false);

    const expired = { ...cancelled, type: "EXPIRATION" };
    assert.equal(eventShouldGrantAccess(expired, now), false);
});

test("delayed RevenueCat transfers cannot mutate newer source or destination rows", () => {
    const transferAt = new Date("2026-08-01T12:00:00.000Z");
    const olderRow = new Date("2026-08-01T11:59:59.999Z");
    const sameTimestamp = new Date("2026-08-01T12:00:00.000Z");
    const newerRow = new Date("2026-08-01T12:00:00.001Z");

    // The same rule is applied before source revocation and destination upsert.
    assert.equal(canApplyRevenueCatTransfer(transferAt, null), true);
    assert.equal(canApplyRevenueCatTransfer(transferAt, olderRow), true);
    assert.equal(canApplyRevenueCatTransfer(transferAt, sameTimestamp), true);
    assert.equal(canApplyRevenueCatTransfer(transferAt, newerRow), false);
});

test("cancelled subscriptions keep access through their paid expiry", () => {
    const now = 1_800_000_000_000;
    const lifecycle = resolveRevenueCatEventLifecycle(
        parseRevenueCatWebhookPayload(
            Buffer.from(JSON.stringify(buildPayload({
                type: "CANCELLATION",
                cancel_reason: "UNSUBSCRIBE",
                expiration_at_ms: now + 60_000,
            })))
        ).event,
        now
    );

    assert.deepEqual(lifecycle, {
        status: "active",
        subscriptionStatus: "cancelled",
        willRenew: false,
    });
});

test("grace period extends access beyond the normal entitlement expiry", () => {
    const now = 1_800_000_000_000;
    assert.deepEqual(
        resolveRevenueCatSubscriberLifecycle({
            observedAtMs: now,
            expiresAtMs: now - 1,
            gracePeriodExpiresAtMs: now + 60_000,
            billingIssueDetectedAt: "2027-01-15T08:00:00.000Z",
        }),
        {
            status: "active",
            subscriptionStatus: "grace_period",
            willRenew: true,
            effectiveExpiresAtMs: now + 60_000,
        }
    );
});

test("billing issue preserves unexpired access then becomes account hold", () => {
    const now = 1_800_000_000_000;
    assert.equal(
        resolveRevenueCatSubscriberLifecycle({
            observedAtMs: now,
            expiresAtMs: now + 60_000,
            billingIssueDetectedAt: "2027-01-15T08:00:00.000Z",
        }).subscriptionStatus,
        "billing_issue"
    );
    assert.deepEqual(
        resolveRevenueCatSubscriberLifecycle({
            observedAtMs: now,
            expiresAtMs: now - 1,
            billingIssueDetectedAt: "2027-01-15T08:00:00.000Z",
        }),
        {
            status: "expired",
            subscriptionStatus: "account_hold",
            willRenew: false,
            effectiveExpiresAtMs: now - 1,
        }
    );
});

test("out-of-order billing cancellation cannot erase a known active grace period", () => {
    const now = 1_800_000_000_000;
    const cancellation = parseRevenueCatWebhookPayload(
        Buffer.from(JSON.stringify(buildPayload({
            type: "CANCELLATION",
            cancel_reason: "BILLING_ERROR",
            expiration_at_ms: now - 1,
        })))
    ).event;

    assert.deepEqual(
        resolveRevenueCatEventLifecycle(cancellation, now, {
            expiresAtMs: now + 60_000,
            subscriptionStatus: "grace_period",
        }),
        {
            status: "active",
            subscriptionStatus: "grace_period",
            willRenew: false,
        }
    );
});

test("customer-support cancellation revokes refunded access immediately", () => {
    const now = 1_800_000_000_000;
    const lifecycle = resolveRevenueCatEventLifecycle(
        parseRevenueCatWebhookPayload(
            Buffer.from(JSON.stringify(buildPayload({
                type: "CANCELLATION",
                cancel_reason: "CUSTOMER_SUPPORT",
                expiration_at_ms: now + 60_000,
            })))
        ).event,
        now
    );

    assert.equal(lifecycle.status, "expired");
    assert.equal(lifecycle.subscriptionStatus, "refunded");
});

test("subscription projection rejects out-of-order observations", () => {
    const current = new Date("2027-01-15T10:00:00.000Z");
    assert.equal(
        canApplyRevenueCatProjection(
            new Date("2027-01-15T09:59:59.999Z"),
            current
        ),
        false
    );
    assert.equal(canApplyRevenueCatProjection(current, current), true);
    assert.equal(
        canApplyRevenueCatProjection(
            new Date("2027-01-15T10:00:00.001Z"),
            current
        ),
        true
    );
});

test("Premium inherits Starter access and additive grants never downgrade", () => {
    assert.equal(membershipTierSatisfies("premium", "starter"), true);
    assert.equal(membershipTierSatisfies("starter", "premium"), false);

    const premiumRevenueCat = resolveSubscriptionAccessProjection({
        isAdmin: false,
        activeGrant: {
            tier: "starter",
            status: "active",
            expiresAt: null,
            store: null,
            productId: null,
        },
        activeRevenueCat: {
            tier: "premium",
            status: "active",
            expiresAt: new Date("2028-01-01T00:00:00.000Z"),
            store: "APP_STORE",
            productId: "premium_yearly",
        },
    });
    assert.equal(premiumRevenueCat.tier, "premium");
    assert.equal(premiumRevenueCat.source, "revenuecat");

    const premiumGrant = resolveSubscriptionAccessProjection({
        isAdmin: false,
        activeGrant: {
            tier: "premium",
            status: "active",
            expiresAt: null,
            store: null,
            productId: null,
        },
        activeRevenueCat: {
            tier: "starter",
            status: "active",
            expiresAt: new Date("2028-01-01T00:00:00.000Z"),
            store: "PLAY_STORE",
            productId: "starter_monthly",
        },
    });
    assert.equal(premiumGrant.tier, "premium");
    assert.equal(premiumGrant.source, "access_code");
});

test("legacy Paddle and coin memberships keep Premium until they expire", () => {
    const legacyExpiry = new Date("2028-01-01T00:00:00.000Z");
    const legacyOnly = resolveSubscriptionAccessProjection({
        isAdmin: false,
        activeLegacy: {
            tier: "premium",
            status: "active",
            expiresAt: legacyExpiry,
            store: null,
            productId: "monthly",
        },
    });
    assert.equal(legacyOnly.authorized, true);
    assert.equal(legacyOnly.tier, "premium");
    assert.equal(legacyOnly.source, "legacy");
    assert.equal(legacyOnly.expiresAt, legacyExpiry);

    // A live RevenueCat entitlement is the preferred source at the same tier.
    const withRevenueCat = resolveSubscriptionAccessProjection({
        isAdmin: false,
        activeRevenueCat: {
            tier: "premium",
            status: "active",
            expiresAt: new Date("2029-01-01T00:00:00.000Z"),
            store: "PLAY_STORE",
            productId: "premium_monthly",
        },
        activeLegacy: {
            tier: "premium",
            status: "active",
            expiresAt: legacyExpiry,
            store: null,
            productId: "monthly",
        },
    });
    assert.equal(withRevenueCat.source, "revenuecat");

    // A legacy Premium membership still outranks a lower RevenueCat tier.
    const legacyBeatsStarter = resolveSubscriptionAccessProjection({
        isAdmin: false,
        activeRevenueCat: {
            tier: "starter",
            status: "active",
            expiresAt: new Date("2029-01-01T00:00:00.000Z"),
            store: "PLAY_STORE",
            productId: "starter_monthly",
        },
        activeLegacy: {
            tier: "premium",
            status: "active",
            expiresAt: legacyExpiry,
            store: null,
            productId: "yearly",
        },
    });
    assert.equal(legacyBeatsStarter.tier, "premium");
    assert.equal(legacyBeatsStarter.source, "legacy");

    // Nothing active at all still fails closed.
    const noAccess = resolveSubscriptionAccessProjection({ isAdmin: false });
    assert.equal(noAccess.authorized, false);
    assert.equal(noAccess.source, "none");
});
