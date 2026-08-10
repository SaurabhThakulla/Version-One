import { and, desc, eq, gt, inArray, lte } from "drizzle-orm";

import { db } from "../db/index.js";
import {
    membershipPlans,
    revenueCatEntitlements,
    users,
    userSubscriptions,
} from "../db/schema.js";
import {
    createFreeModeAccess,
    resolveSubscriptionAccessProjection,
    type MembershipTier,
    type SubscriptionAccess,
    type SubscriptionAccessCandidate,
} from "./membership-tier.utils.js";
import { resolveActiveFreeAccessGrantWithDatabase } from "./free-access-resolver.service.js";
import {
    getRevenueCatEntitlementConfigs,
    parseRevenueCatAllowedEnvironments,
} from "./revenuecat-webhook.utils.js";

export type MembershipDatabase = Pick<typeof db, "select" | "update">;

/**
 * The hard paywall is on unless PAYWALL_ENABLED is the exact string "false", so
 * a missing, empty or misspelt value keeps it on rather than silently opening
 * every gated route.
 */
export const isPaywallEnabled = () => process.env.PAYWALL_ENABLED !== "false";

export type ActiveAccessOverride = {
    tier: Exclude<MembershipTier, "none">;
    expiresAt: Date | null;
    source?: "access_code" | "admin_override";
};

export type AccessOverrideResolver = (
    database: MembershipDatabase,
    userId: string,
    now: Date
) => Promise<ActiveAccessOverride | null>;

export const resolveDefaultAccessOverride: AccessOverrideResolver = async (
    database,
    userId,
    now
) => {
    const grant = await resolveActiveFreeAccessGrantWithDatabase(
        database,
        userId,
        { now }
    );
    return grant
        ? {
              tier: grant.tier,
              expiresAt: grant.expiresAt,
              source: grant.source,
          }
        : null;
};

/**
 * Reads the longest-running unexpired Paddle/coin membership. These rows are
 * written by the shop (Paddle checkout and coin purchases) and are the only
 * paid access that exists for customers who bought before RevenueCat, or who
 * buy through Paddle on Android where RevenueCat/Play Billing is unavailable.
 * Joined to membershipPlans so the caller gets the plan's real tier rather
 * than assuming every legacy purchase is Premium.
 */
const selectActiveLegacySubscription = async (
    database: MembershipDatabase,
    userId: string,
    now: Date
) => {
    const [subscription] = await database
        .select({
            planId: userSubscriptions.planId,
            endsAt: userSubscriptions.endsAt,
            tier: membershipPlans.tier,
        })
        .from(userSubscriptions)
        .innerJoin(
            membershipPlans,
            eq(membershipPlans.id, userSubscriptions.planId)
        )
        .where(
            and(
                eq(userSubscriptions.userId, userId),
                eq(userSubscriptions.status, "active"),
                lte(userSubscriptions.startsAt, now),
                gt(userSubscriptions.endsAt, now)
            )
        )
        .orderBy(desc(userSubscriptions.endsAt))
        .limit(1);

    return subscription
        ? { ...subscription, tier: subscription.tier as MembershipTier }
        : null;
};

/**
 * Reconciles the durable membership tier and compatibility user role from
 * every server-owned access source.
 * The optional database executor lets webhook processing keep entitlement state,
 * event idempotency, and the role update in one transaction.
 */
export const syncUserMembershipRoleWithDatabase = async (
    database: MembershipDatabase,
    userId: string
) => {
    const [user] = await database
        .select({
            role: users.role,
            membershipTier: users.membershipTier,
            subscriptionStatus: users.subscriptionStatus,
            entitlementExpiresAt: users.entitlementExpiresAt,
            store: users.store,
            productId: users.productId,
            originalAppUserId: users.originalAppUserId,
            lastRevenueCatEventAt: users.lastRevenueCatEventAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .for("update")
        .limit(1);

    if (!user) {
        return null;
    }

    const now = new Date();
    const allowedRevenueCatEnvironments = [
        ...parseRevenueCatAllowedEnvironments(
            process.env.REVENUECAT_ALLOWED_ENVIRONMENTS,
            process.env.NODE_ENV === "production"
        ),
    ];

    await database
        .update(userSubscriptions)
        .set({
            status: "expired",
            updatedAt: now,
        })
        .where(
            and(
                eq(userSubscriptions.userId, userId),
                eq(userSubscriptions.status, "active"),
                lte(userSubscriptions.endsAt, now)
            )
        );

    await database
        .update(revenueCatEntitlements)
        .set({
            status: "expired",
            subscriptionStatus: "expired",
            willRenew: false,
            updatedAt: now,
        })
        .where(
            and(
                eq(revenueCatEntitlements.userId, userId),
                eq(revenueCatEntitlements.status, "active"),
                lte(revenueCatEntitlements.expiresAt, now)
            )
        );

    const [starterConfig, premiumConfig] =
        getRevenueCatEntitlementConfigs();
    const activeRevenueCatEntitlements = await database
        .select({
            entitlementId: revenueCatEntitlements.entitlementId,
            subscriptionStatus: revenueCatEntitlements.subscriptionStatus,
            expiresAt: revenueCatEntitlements.expiresAt,
            store: revenueCatEntitlements.store,
            productId: revenueCatEntitlements.productId,
            originalAppUserId: revenueCatEntitlements.originalAppUserId,
            lastEventAt: revenueCatEntitlements.lastEventAt,
        })
        .from(revenueCatEntitlements)
        .where(
            and(
                eq(revenueCatEntitlements.userId, userId),
                eq(revenueCatEntitlements.status, "active"),
                inArray(
                    revenueCatEntitlements.environment,
                    allowedRevenueCatEnvironments
                ),
                gt(revenueCatEntitlements.expiresAt, now)
            )
        );

    const [latestRevenueCatEntitlement] = await database
        .select({
            entitlementId: revenueCatEntitlements.entitlementId,
            subscriptionStatus: revenueCatEntitlements.subscriptionStatus,
            expiresAt: revenueCatEntitlements.expiresAt,
            store: revenueCatEntitlements.store,
            productId: revenueCatEntitlements.productId,
            originalAppUserId: revenueCatEntitlements.originalAppUserId,
            lastEventAt: revenueCatEntitlements.lastEventAt,
        })
        .from(revenueCatEntitlements)
        .where(
            and(
                eq(revenueCatEntitlements.userId, userId),
                inArray(
                    revenueCatEntitlements.entitlementId,
                    [
                        starterConfig!.entitlementId,
                        premiumConfig!.entitlementId,
                    ]
                ),
                inArray(
                    revenueCatEntitlements.environment,
                    allowedRevenueCatEnvironments
                )
            )
        )
        .orderBy(desc(revenueCatEntitlements.lastEventAt))
        .limit(1);

    const activeRevenueCatIds = new Set(
        activeRevenueCatEntitlements.map((row) => row.entitlementId)
    );
    const activeOverride = await resolveDefaultAccessOverride(
        database,
        userId,
        now
    );
    const hasRevenueCatPremium = activeRevenueCatIds.has(
        premiumConfig!.entitlementId
    );
    const hasRevenueCatStarter = activeRevenueCatIds.has(
        starterConfig!.entitlementId
    );
    // Paddle and coin memberships predate RevenueCat, and Paddle also covers
    // Android where RevenueCat/Play Billing is unavailable. They must keep
    // their purchased tier until they expire, otherwise the hard paywall
    // locks out — and this sync permanently demotes — customers who already
    // paid.
    const activeLegacySubscription = await selectActiveLegacySubscription(
        database,
        userId,
        now
    );
    const nextMembershipTier: MembershipTier =
        user.role === "admin" ||
        hasRevenueCatPremium ||
        activeLegacySubscription?.tier === "premium" ||
        activeOverride?.tier === "premium"
            ? "premium"
            : hasRevenueCatStarter ||
                activeLegacySubscription?.tier === "starter" ||
                activeOverride?.tier === "starter"
              ? "starter"
              : "none";
    const activeByEntitlementId = new Map(
        activeRevenueCatEntitlements.map((row) => [row.entitlementId, row])
    );
    const projectedRevenueCatEntitlement =
        activeByEntitlementId.get(premiumConfig!.entitlementId) ??
        activeByEntitlementId.get(starterConfig!.entitlementId) ??
        latestRevenueCatEntitlement ??
        null;

    // `role` is compatibility UI context, never the access authority. Demote
    // stale/manual Premium roles when no verified Premium grant remains.
    const nextRole =
        user.role === "admin"
            ? "admin"
            : nextMembershipTier === "premium"
              ? "premium"
              : "freemium";

    await database
        .update(users)
        .set({
            role: nextRole,
            membershipTier: nextMembershipTier,
            subscriptionStatus:
                projectedRevenueCatEntitlement?.subscriptionStatus ?? "none",
            entitlementExpiresAt:
                projectedRevenueCatEntitlement?.expiresAt ?? null,
            store: projectedRevenueCatEntitlement?.store ?? null,
            productId: projectedRevenueCatEntitlement?.productId ?? null,
            originalAppUserId:
                projectedRevenueCatEntitlement?.originalAppUserId ?? null,
            lastRevenueCatEventAt:
                projectedRevenueCatEntitlement?.lastEventAt ?? null,
        })
        .where(eq(users.id, userId));

    return nextRole;
};

export const syncUserMembershipRole = async (userId: string) =>
    db.transaction((tx) => syncUserMembershipRoleWithDatabase(tx, userId));

const toAccessCandidate = (
    row: {
        
        entitlementId: string;
        subscriptionStatus: string;
        expiresAt: Date | null;
        store: string | null;
        productId: string | null;
    },
    starterEntitlementId: string
): SubscriptionAccessCandidate => ({
    tier: row.entitlementId === starterEntitlementId ? "starter" : "premium",
    status: row.subscriptionStatus,
    expiresAt: row.expiresAt,
    store: row.store,
    productId: row.productId,
});

/**
 * Server-authoritative access resolution. It intentionally ignores
 * `users.membershipTier`, `users.role === premium`, Paddle rows, AsyncStorage,
 * and request bodies; those are not proof of current RevenueCat access.
 */
export const resolveSubscriptionAccessWithDatabase = async (
    database: MembershipDatabase,
    userId: string,
    options: {
        now?: Date;
        resolveOverride?: AccessOverrideResolver;
    } = {}
): Promise<SubscriptionAccess | null> => {
    const now = options.now ?? new Date();
    const [user] = await database
        .select({ role: users.role, paywallExempt: users.paywallExempt })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
    if (!user) return null;

    if (user.role === "admin") {
        return resolveSubscriptionAccessProjection({ isAdmin: true });
    }

    const allowedEnvironments = [
        ...parseRevenueCatAllowedEnvironments(
            process.env.REVENUECAT_ALLOWED_ENVIRONMENTS,
            process.env.NODE_ENV === "production"
        ),
    ];
    const [starterConfig, premiumConfig] =
        getRevenueCatEntitlementConfigs();
    const activeRows = await database
        .select({
            entitlementId: revenueCatEntitlements.entitlementId,
            subscriptionStatus: revenueCatEntitlements.subscriptionStatus,
            expiresAt: revenueCatEntitlements.expiresAt,
            store: revenueCatEntitlements.store,
            productId: revenueCatEntitlements.productId,
        })
        .from(revenueCatEntitlements)
        .where(
            and(
                eq(revenueCatEntitlements.userId, userId),
                eq(revenueCatEntitlements.status, "active"),
                inArray(
                    revenueCatEntitlements.entitlementId,
                    [
                        starterConfig!.entitlementId,
                        premiumConfig!.entitlementId,
                    ]
                ),
                inArray(
                    revenueCatEntitlements.environment,
                    allowedEnvironments
                ),
                gt(revenueCatEntitlements.expiresAt, now)
            )
        );
    const activeByEntitlementId = new Map(
        activeRows.map((row) => [row.entitlementId, row])
    );
    const activeRevenueCatRow =
        activeByEntitlementId.get(premiumConfig!.entitlementId) ??
        activeByEntitlementId.get(starterConfig!.entitlementId) ??
        null;
    const activeRevenueCat = activeRevenueCatRow
        ? toAccessCandidate(
              activeRevenueCatRow,
              starterConfig!.entitlementId
          )
        : null;

    const [latestRevenueCatRow] = activeRevenueCat
        ? []
        : await database
              .select({
                  entitlementId: revenueCatEntitlements.entitlementId,
                  subscriptionStatus:
                      revenueCatEntitlements.subscriptionStatus,
                  expiresAt: revenueCatEntitlements.expiresAt,
                  store: revenueCatEntitlements.store,
                  productId: revenueCatEntitlements.productId,
              })
              .from(revenueCatEntitlements)
              .where(
                  and(
                      eq(revenueCatEntitlements.userId, userId),
                      inArray(
                          revenueCatEntitlements.entitlementId,
                          [
                              starterConfig!.entitlementId,
                              premiumConfig!.entitlementId,
                          ]
                      ),
                      inArray(
                          revenueCatEntitlements.environment,
                          allowedEnvironments
                      )
                  )
              )
              .orderBy(desc(revenueCatEntitlements.lastEventAt))
              .limit(1);
    const inactiveRevenueCat = latestRevenueCatRow
        ? {
              ...toAccessCandidate(
                  latestRevenueCatRow,
                  starterConfig!.entitlementId
              ),
              status:
                  latestRevenueCatRow.expiresAt &&
                  latestRevenueCatRow.expiresAt <= now
                      ? latestRevenueCatRow.subscriptionStatus ===
                            "billing_issue" ||
                        latestRevenueCatRow.subscriptionStatus ===
                            "grace_period"
                          ? "account_hold"
                          : latestRevenueCatRow.subscriptionStatus ===
                                  "active" ||
                              latestRevenueCatRow.subscriptionStatus ===
                                  "cancelled"
                            ? "expired"
                            : latestRevenueCatRow.subscriptionStatus
                      : latestRevenueCatRow.subscriptionStatus,
          }
        : null;

    const activeOverride = await (
        options.resolveOverride ?? resolveDefaultAccessOverride
    )(database, userId, now);
    const activeGrant: SubscriptionAccessCandidate | null = activeOverride
        ? {
              tier: activeOverride.tier,
              status: "active",
              expiresAt: activeOverride.expiresAt,
              store: null,
              productId: null,
          }
        : null;

    const activeLegacySubscription = await selectActiveLegacySubscription(
        database,
        userId,
        now
    );
    const activeLegacy: SubscriptionAccessCandidate | null =
        activeLegacySubscription
            ? {
                  tier: activeLegacySubscription.tier,
                  status: "active",
                  expiresAt: activeLegacySubscription.endsAt,
                  store: null,
                  productId: activeLegacySubscription.planId,
              }
            : null;

    const access = resolveSubscriptionAccessProjection({
        isAdmin: false,
        activeGrant,
        activeGrantSource:
            activeOverride?.source === "admin_override"
                ? "admin"
                : "access_code",
        activeRevenueCat,
        activeLegacy,
        inactiveRevenueCat,
    });

    // Free mode is applied last, to the unauthorized result only, so a real
    // entitlement keeps its own tier and expiry rather than being flattened to
    // Starter.
    //
    // Two things can put a user in free mode:
    //   - PAYWALL_ENABLED=false, the global kill switch, which covers everyone;
    //   - users.paywall_exempt, set for every account that already existed when
    //     the paywall was switched on. Those users keep the free access they
    //     signed up under, unchanged. Accounts created afterwards default to
    //     false and hit the paywall, where Starter and Premium are sold and
    //     expire on their own end dates.
    return access.authorized || (isPaywallEnabled() && !user.paywallExempt)
        ? access
        : createFreeModeAccess();
};

export const resolveSubscriptionAccess = (
    userId: string,
    options?: {
        now?: Date;
        resolveOverride?: AccessOverrideResolver;
    }
) => resolveSubscriptionAccessWithDatabase(db, userId, options);
