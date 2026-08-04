export type MembershipTier = "none" | "starter" | "premium";

export type SubscriptionAccessSource =
    | "admin"
    | "access_code"
    | "revenuecat"
    // Granted to everyone while the paywall is switched off (PAYWALL_ENABLED).
    | "free_mode"
    | "legacy"
    | "none";

export type SubscriptionAccess = {
    authorized: boolean;
    tier: MembershipTier;
    source: SubscriptionAccessSource;
    status: string;
    expiresAt: Date | null;
    store: string | null;
    productId: string | null;
};

export type SubscriptionAccessCandidate = Omit<
    SubscriptionAccess,
    "authorized" | "source"
>;

const tierRank: Record<MembershipTier, number> = {
    none: 0,
    starter: 1,
    premium: 2,
};

export const membershipTierSatisfies = (
    actual: MembershipTier,
    required: Exclude<MembershipTier, "none">
) => tierRank[actual] >= tierRank[required];

/**
 * Access handed to anyone who would otherwise be turned away while the paywall
 * is switched off. Starter is the deliberate ceiling: premium-only features
 * stay gated, so switching the paywall back on cannot take away something a
 * user had been using. A real entitlement always wins over this, so a paying
 * premium member is never downgraded by free mode.
 *
 * Returned fresh each call because callers hang it off the request.
 */
export const createFreeModeAccess = (): SubscriptionAccess => ({
    authorized: true,
    tier: "starter",
    source: "free_mode",
    status: "free_mode",
    expiresAt: null,
    store: null,
    productId: null,
});

/**
 * Resolves server access without trusting a client claim or the compatibility
 * `users.role` value. Grants are additive: a Starter grant can never mask a
 * valid Premium RevenueCat entitlement.
 */
export const resolveSubscriptionAccessProjection = (input: {
    isAdmin: boolean;
    activeGrant?: SubscriptionAccessCandidate | null;
    activeGrantSource?: "admin" | "access_code";
    activeRevenueCat?: SubscriptionAccessCandidate | null;
    /**
     * An unexpired Paddle or coin membership from `user_subscriptions`. These
     * predate RevenueCat and are honoured until they run out so the hard
     * paywall never strands someone who already paid.
     */
    activeLegacy?: SubscriptionAccessCandidate | null;
    inactiveRevenueCat?: SubscriptionAccessCandidate | null;
}): SubscriptionAccess => {
    if (input.isAdmin) {
        return {
            authorized: true,
            tier: "premium",
            source: "admin",
            status: "active",
            expiresAt: null,
            store: null,
            productId: null,
        };
    }

    // Highest tier wins. Listed in tie-break order: an explicit grant outranks
    // a store entitlement, which outranks a legacy membership.
    const candidates: Array<{
        candidate: SubscriptionAccessCandidate;
        source: SubscriptionAccessSource;
    }> = [];
    if (input.activeGrant) {
        candidates.push({
            candidate: input.activeGrant,
            source: input.activeGrantSource ?? "access_code",
        });
    }
    if (input.activeRevenueCat) {
        candidates.push({
            candidate: input.activeRevenueCat,
            source: "revenuecat",
        });
    }
    if (input.activeLegacy) {
        candidates.push({ candidate: input.activeLegacy, source: "legacy" });
    }

    const selected = candidates.reduce<(typeof candidates)[number] | null>(
        (best, entry) =>
            !best ||
            tierRank[entry.candidate.tier] > tierRank[best.candidate.tier]
                ? entry
                : best,
        null
    );
    if (selected) {
        return {
            authorized: selected.candidate.tier !== "none",
            ...selected.candidate,
            source: selected.source,
        };
    }

    const inactiveRevenueCat = input.inactiveRevenueCat ?? null;
    return {
        authorized: false,
        tier: "none",
        source: "none",
        status: inactiveRevenueCat?.status ?? "none",
        expiresAt: inactiveRevenueCat?.expiresAt ?? null,
        store: inactiveRevenueCat?.store ?? null,
        productId: inactiveRevenueCat?.productId ?? null,
    };
};

export const resolveHighestMembershipTier = (input: {
    hasLegacyPremium: boolean;
    hasRevenueCatStarter: boolean;
    hasRevenueCatPremium: boolean;
}): MembershipTier => {
    if (input.hasLegacyPremium || input.hasRevenueCatPremium) {
        return "premium";
    }
    if (input.hasRevenueCatStarter) {
        return "starter";
    }
    return "none";
};
