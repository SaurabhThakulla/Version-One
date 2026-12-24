import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import {
    adRewardClaims,
    coinTransactions,
    membershipOrders,
    membershipPlans,
    paddleCoinOrders,
    shopBanners,
    users,
    userBanners,
    userSubscriptions,
    userWallets,
} from "../db/schema.js";
import { getAdRewardVerificationMode } from "./admob-ssv.service.js";
import {
    syncUserMembershipRole,
    syncUserMembershipRoleWithDatabase,
} from "./membership.service.js";
import {
    applyLivePrice,
    getLivePaddlePrices,
} from "./paddle-catalog.service.js";
import { resolveMembershipPriceId } from "./paddle-pricing.utils.js";
import { computeMembershipPeriodEnd } from "./membership-period.utils.js";
import {
    cancelPaddleSubscription,
    createPaddleMembershipCheckout,
    getPublicCoinPacks,
    type PaddleMembershipPayment,
    type PaddleSubscriptionLifecycle,
} from "./paddle.service.js";
import { UPI_PRICES_MINOR } from "./upi.utils.js";

const readPositiveIntEnv = (name: string, fallback: number) => {
    const parsed = Number(process.env[name]);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const AD_REWARD_COINS = readPositiveIntEnv("AD_REWARD_COINS", 5);
const DAILY_AD_LIMIT = readPositiveIntEnv("DAILY_AD_REWARD_LIMIT", 5);
const MONTHLY_LIMITED_WEEKLY_PLAN_ID = "weekly-membership";
// The 3-Day Premium pass (the repurposed 'weekly' plan) bought with coins is
// limited to one purchase per calendar month, resetting on the 1st.
const MONTHLY_LIMITED_COIN_PASS_ID = "weekly";
const XP_REWARD_TRANSACTION_TYPE = "admin_adjustment";
const XP_REWARD_TIERS = [
    { id: "level-2", level: 2, rewardCoins: 300 },
    { id: "level-5", level: 5, rewardCoins: 100 },
    { id: "level-10", level: 10, rewardCoins: 100 },
    { id: "level-15", level: 15, rewardCoins: 100 },
    { id: "level-20", level: 20, rewardCoins: 100 },
] as const;

export class ShopServiceError extends Error {
    constructor(
        message: string,
        readonly statusCode: number
    ) {
        super(message);
    }
}

const getTodayKey = () => new Date().toISOString().slice(0, 10);

const getNextResetAt = () => {
    const resetAt = new Date();
    resetAt.setUTCHours(24, 0, 0, 0);
    return resetAt.toISOString();
};

const getXpRewardReferenceId = (level: number) => `xp_reward:level-${level}`;

const buildXpRewardState = (
    currentLevel: number,
    claimedRows: Array<{ referenceId: string | null; createdAt: Date }>
) => {
    const claimedAtByReference = new Map(
        claimedRows
            .filter((row) => row.referenceId)
            .map((row) => [row.referenceId as string, row.createdAt])
    );

    return {
        currentLevel,
        rewards: XP_REWARD_TIERS.map((tier) => {
            const referenceId = getXpRewardReferenceId(tier.level);
            const claimedAt = claimedAtByReference.get(referenceId) ?? null;

            return {
                ...tier,
                status: claimedAt
                    ? "claimed"
                    : currentLevel >= tier.level
                      ? "claimable"
                      : "locked",
                claimedAt: claimedAt?.toISOString() ?? null,
            };
        }),
    };
};

const getCalendarMonthWindow = (date = new Date()) => {
    const monthStart = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
    );
    const nextMonthStart = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
    );

    return { monthStart, nextMonthStart };
};

const getAdClaimsToday = async (userId: string) => {
    const [result] = await db
        .select({ count: sql<number>`count(*)` })
        .from(adRewardClaims)
        .where(
            and(
                eq(adRewardClaims.userId, userId),
                eq(adRewardClaims.claimDate, getTodayKey())
            )
        );

    return Number(result?.count ?? 0);
};

/**
 * The membership catalogue on its own, for the one audience that cannot call
 * getShop: a signed-in user who has not paid yet.
 *
 * The rest of /shop sits behind requirePaidAccess, which is right for coin
 * spending and rewards but would make the paywall unbuyable on Android --
 * Paddle checkout needs the server, unlike iOS where RevenueCat's SDK handles
 * the purchase in-process. So this returns only what the paywall renders:
 * plans, prices, and whether cash checkout is switched on. No wallet, no
 * rewards, no banners, and nothing that spends.
 */
export const getMembershipCatalogue = async (
    userId: string,
    options: { customerIp?: string | undefined } = {}
) => {
    const [user] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

    if (!user) {
        throw new ShopServiceError("User not found", 404);
    }

    const planRows = await db
        .select({
            id: membershipPlans.id,
            title: membershipPlans.title,
            tier: membershipPlans.tier,
            priceMinor: membershipPlans.priceMinor,
            currency: membershipPlans.currency,
            priceCoins: membershipPlans.priceCoins,
            durationDays: membershipPlans.durationDays,
            benefits: membershipPlans.benefits,
            badge: membershipPlans.badge,
            paddlePriceId: membershipPlans.paddlePriceId,
        })
        .from(membershipPlans)
        .where(eq(membershipPlans.active, true))
        .orderBy(asc(membershipPlans.sortOrder));

    const cashPlans = planRows.filter((plan) => plan.currency !== "COIN");
    const livePrices = await getLivePaddlePrices(
        cashPlans.map((plan) => resolveMembershipPriceId(plan)),
        options
    );

    return {
        userRole: user.role,
        cashCheckoutEnabled: process.env.PAYMENT_CHECKOUT_ENABLED === "true",
        membershipPlans: cashPlans.map((plan) =>
            applyLivePrice(
                {
                    id: plan.id,
                    title: plan.title,
                    tier: plan.tier,
                    priceMinor: plan.priceMinor,
                    currency: plan.currency,
                    priceCoins: plan.priceCoins,
                    durationDays: plan.durationDays,
                    benefits: plan.benefits,
                    badge: plan.badge,
                    /** What buyers in India pay over UPI. Older apps ignore it. */
                    upiPriceMinor: UPI_PRICES_MINOR[plan.id] ?? null,
                    // Only meaningful alongside a user's purchase history, which
                    // this endpoint deliberately does not load.
                    monthlyPurchaseLimit: null,
                },
                livePrices.get(resolveMembershipPriceId(plan))
            )
        ),
    };
};

export const getShop = async (
    userId: string,
    options: { customerIp?: string | undefined } = {}
) => {
    const userRole = await syncUserMembershipRole(userId);

    if (!userRole) {
        throw new ShopServiceError("User not found", 404);
    }

    const now = new Date();
    const { monthStart, nextMonthStart } = getCalendarMonthWindow(now);
    const [
        walletRows,
        planRows,
        bannerRows,
        ownedRows,
        claimsToday,
        subscriptions,
        monthlyLimitedOrderRows,
        monthlyCoinPassOrderRows,
        userRows,
        xpRewardRows,
    ] = await Promise.all([
            db
                .select({ balance: userWallets.balance })
                .from(userWallets)
                .where(eq(userWallets.userId, userId))
                .limit(1),
            db
                .select({
                    id: membershipPlans.id,
                    title: membershipPlans.title,
                    tier: membershipPlans.tier,
                    priceMinor: membershipPlans.priceMinor,
                    currency: membershipPlans.currency,
                    priceCoins: membershipPlans.priceCoins,
                    durationDays: membershipPlans.durationDays,
                    benefits: membershipPlans.benefits,
                    badge: membershipPlans.badge,
                    paddlePriceId: membershipPlans.paddlePriceId,
                })
                .from(membershipPlans)
                .where(eq(membershipPlans.active, true))
                .orderBy(asc(membershipPlans.sortOrder)),
            db
                .select({
                    id: shopBanners.id,
                    title: shopBanners.title,
                    subtitle: shopBanners.subtitle,
                    priceCoins: shopBanners.priceCoins,
                    assetKey: shopBanners.assetKey,
                    imageUrl: shopBanners.imageUrl,
                })
                .from(shopBanners)
                .where(eq(shopBanners.active, true))
                .orderBy(asc(shopBanners.sortOrder)),
            db
                .select({ bannerId: userBanners.bannerId })
                .from(userBanners)
                .where(eq(userBanners.userId, userId)),
            getAdClaimsToday(userId),
            db
                .select({
                    id: userSubscriptions.id,
                    planId: userSubscriptions.planId,
                    status: userSubscriptions.status,
                    startsAt: userSubscriptions.startsAt,
                    endsAt: userSubscriptions.endsAt,
                    autoRenew: userSubscriptions.autoRenew,
                })
                .from(userSubscriptions)
                .where(
                    and(
                        eq(userSubscriptions.userId, userId),
                        eq(userSubscriptions.status, "active"),
                        gt(userSubscriptions.endsAt, now)
                    )
                )
                .orderBy(desc(userSubscriptions.endsAt))
                .limit(1),
            db
                .select({
                    status: membershipOrders.status,
                    createdAt: membershipOrders.createdAt,
                })
                .from(membershipOrders)
                .where(
                    and(
                        eq(membershipOrders.userId, userId),
                        eq(membershipOrders.planId, MONTHLY_LIMITED_WEEKLY_PLAN_ID),
                        gte(membershipOrders.createdAt, monthStart),
                        lt(membershipOrders.createdAt, nextMonthStart),
                        sql`${membershipOrders.status} in ('pending', 'paid')`
                    )
                )
                .orderBy(desc(membershipOrders.createdAt))
                .limit(1),
            db
                .select({
                    status: membershipOrders.status,
                    createdAt: membershipOrders.createdAt,
                })
                .from(membershipOrders)
                .where(
                    and(
                        eq(membershipOrders.userId, userId),
                        eq(membershipOrders.planId, MONTHLY_LIMITED_COIN_PASS_ID),
                        eq(membershipOrders.provider, "coins"),
                        gte(membershipOrders.createdAt, monthStart),
                        lt(membershipOrders.createdAt, nextMonthStart),
                        eq(membershipOrders.status, "paid")
                    )
                )
                .orderBy(desc(membershipOrders.createdAt))
                .limit(1),
            db
                .select({ level: users.level })
                .from(users)
                .where(eq(users.id, userId))
                .limit(1),
            db
                .select({
                    referenceId: coinTransactions.referenceId,
                    createdAt: coinTransactions.createdAt,
                })
                .from(coinTransactions)
                .where(
                    and(
                        eq(coinTransactions.userId, userId),
                        eq(coinTransactions.type, XP_REWARD_TRANSACTION_TYPE),
                        inArray(
                            coinTransactions.referenceId,
                            XP_REWARD_TIERS.map((tier) =>
                                getXpRewardReferenceId(tier.level)
                            )
                        )
                    )
                ),
        ]);

    const ownedBannerIds = new Set(ownedRows.map((row) => row.bannerId));
    const monthlyLimitedOrder = monthlyLimitedOrderRows[0] ?? null;
    const monthlyCoinPassOrder = monthlyCoinPassOrderRows[0] ?? null;
    const currentLevel = Math.max(1, Number(userRows[0]?.level ?? 1));

    const cashPlans = planRows.filter((plan) => plan.currency !== "COIN");
    const [livePlanPrices, coinPacks] = await Promise.all([
        getLivePaddlePrices(
            cashPlans.map((plan) => resolveMembershipPriceId(plan)),
            options
        ),
        getPublicCoinPacks(options),
    ]);

    return {
        userRole,
        cashCheckoutEnabled:
            process.env.PAYMENT_CHECKOUT_ENABLED === "true",
        wallet: {
            balance: walletRows[0]?.balance ?? 0,
        },
        adReward: {
            rewardCoins: AD_REWARD_COINS,
            dailyLimit: DAILY_AD_LIMIT,
            watchedToday: claimsToday,
            remainingToday: Math.max(DAILY_AD_LIMIT - claimsToday, 0),
            resetAt: getNextResetAt(),
            verificationMode: getAdRewardVerificationMode(userId),
        },
        xpRewards: buildXpRewardState(currentLevel, xpRewardRows),
        membershipPlans: cashPlans.map((plan) =>
            applyLivePrice(
                {
                    id: plan.id,
                    title: plan.title,
                    tier: plan.tier,
                    priceMinor: plan.priceMinor,
                    currency: plan.currency,
                    priceCoins: plan.priceCoins,
                    durationDays: plan.durationDays,
                    benefits: plan.benefits,
                    badge: plan.badge,
                    monthlyPurchaseLimit:
                        plan.id === MONTHLY_LIMITED_WEEKLY_PLAN_ID
                            ? {
                                  allowed: !monthlyLimitedOrder,
                                  status: monthlyLimitedOrder
                                      ? monthlyLimitedOrder.status === "paid"
                                          ? "purchased"
                                          : "pending"
                                      : "available",
                                  resetAt: nextMonthStart.toISOString(),
                                  usedAt: monthlyLimitedOrder?.createdAt.toISOString() ?? null,
                              }
                            : null,
                },
                livePlanPrices.get(resolveMembershipPriceId(plan))
            )
        ),
        coinPacks,
        // The only "buy with coins" membership is the 3-Day Premium pass (the
        // repurposed 'weekly' plan). Title/duration come straight from the row.
        coinPasses: planRows
            .filter((plan) => plan.id === "weekly")
            .map((plan) => ({
                id: plan.id,
                title: plan.title,
                priceCoins: plan.priceCoins,
                durationDays: plan.durationDays,
                monthlyPurchaseLimit: {
                    allowed: !monthlyCoinPassOrder,
                    status: monthlyCoinPassOrder ? "purchased" : "available",
                    resetAt: nextMonthStart.toISOString(),
                    usedAt: monthlyCoinPassOrder?.createdAt.toISOString() ?? null,
                },
            })),
        banners: bannerRows.map((banner) => ({
            id: banner.id,
            title: banner.title,
            subtitle: banner.subtitle,
            priceCoins: banner.priceCoins,
            assetKey: banner.assetKey,
            imageUrl: banner.imageUrl,
            owned: ownedBannerIds.has(banner.id),
        })),
        activeSubscription: subscriptions[0] ?? null,
    };
};

const creditAdReward = async (
    userId: string,
    idempotencyKey: string,
    providerTransactionId?: string
) => {
    const claimDate = getTodayKey();

    await db.transaction(async (tx) => {
        const [user] = await tx
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            throw new ShopServiceError("User not found", 404);
        }

        if (providerTransactionId) {
            const [existingProviderClaim] = await tx
                .select({ userId: adRewardClaims.userId })
                .from(adRewardClaims)
                .where(
                    eq(
                        adRewardClaims.providerTransactionId,
                        providerTransactionId
                    )
                )
                .limit(1);

            if (existingProviderClaim) {
                if (existingProviderClaim.userId === userId) {
                    return;
                }

                throw new ShopServiceError(
                    "Ad reward transaction was already processed",
                    409
                );
            }
        }

        await tx
            .insert(userWallets)
            .values({ userId })
            .onConflictDoNothing();

        const [wallet] = await tx
            .select()
            .from(userWallets)
            .where(eq(userWallets.userId, userId))
            .for("update");

        if (!wallet) {
            throw new ShopServiceError("Wallet could not be created", 500);
        }

        const [existingTransaction] = await tx
            .select({
                type: coinTransactions.type,
            })
            .from(coinTransactions)
            .where(
                and(
                    eq(coinTransactions.userId, userId),
                    eq(coinTransactions.idempotencyKey, idempotencyKey)
                )
            )
            .limit(1);

        if (existingTransaction) {
            if (existingTransaction.type === "ad_reward") {
                return;
            }

            throw new ShopServiceError(
                "Idempotency key was already used for another shop action",
                409
            );
        }

        const [claimCount] = await tx
            .select({ count: sql<number>`count(*)` })
            .from(adRewardClaims)
            .where(
                and(
                    eq(adRewardClaims.userId, userId),
                    eq(adRewardClaims.claimDate, claimDate)
                )
            );

        if (Number(claimCount?.count ?? 0) >= DAILY_AD_LIMIT) {
            throw new ShopServiceError("Daily ad reward limit reached", 409);
        }

        const [updatedWallet] = await tx
            .update(userWallets)
            .set({
                balance: sql`${userWallets.balance} + ${AD_REWARD_COINS}`,
                updatedAt: new Date(),
            })
            .where(eq(userWallets.userId, userId))
            .returning({ balance: userWallets.balance });

        if (!updatedWallet) {
            throw new ShopServiceError("Wallet could not be updated", 500);
        }

        await tx.insert(adRewardClaims).values({
            userId,
            claimDate,
            rewardCoins: AD_REWARD_COINS,
            idempotencyKey,
            providerTransactionId,
        });

        await tx.insert(coinTransactions).values({
            userId,
            type: "ad_reward",
            amount: AD_REWARD_COINS,
            balanceAfter: updatedWallet.balance,
            referenceId: providerTransactionId ?? claimDate,
            idempotencyKey,
        });
    });
};

export const claimAdReward = async (userId: string, idempotencyKey: string) => {
    if (getAdRewardVerificationMode(userId) !== "client") {
        throw new ShopServiceError(
            "Ad rewards require server-side verification",
            403
        );
    }

    await creditAdReward(userId, idempotencyKey);
    return getShop(userId);
};

export const claimXpReward = async (
    userId: string,
    level: number,
    idempotencyKey: string
) => {
    const tier = XP_REWARD_TIERS.find((reward) => reward.level === level);

    if (!tier) {
        throw new ShopServiceError("Aura reward not found", 404);
    }

    const referenceId = getXpRewardReferenceId(tier.level);

    await db.transaction(async (tx) => {
        const [user] = await tx
            .select({ id: users.id, level: users.level })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            throw new ShopServiceError("User not found", 404);
        }

        if (Number(user.level) < tier.level) {
            throw new ShopServiceError(
                `Reach level ${tier.level} to collect this reward`,
                409
            );
        }

        await tx
            .insert(userWallets)
            .values({ userId })
            .onConflictDoNothing();

        const [wallet] = await tx
            .select()
            .from(userWallets)
            .where(eq(userWallets.userId, userId))
            .for("update");

        if (!wallet) {
            throw new ShopServiceError("Wallet could not be created", 500);
        }

        const [existingTransaction] = await tx
            .select({
                type: coinTransactions.type,
                referenceId: coinTransactions.referenceId,
            })
            .from(coinTransactions)
            .where(
                and(
                    eq(coinTransactions.userId, userId),
                    eq(coinTransactions.idempotencyKey, idempotencyKey)
                )
            )
            .limit(1);

        if (existingTransaction) {
            if (
                existingTransaction.type === XP_REWARD_TRANSACTION_TYPE &&
                existingTransaction.referenceId === referenceId
            ) {
                return;
            }

            throw new ShopServiceError(
                "Idempotency key was already used for another shop action",
                409
            );
        }

        const [existingReward] = await tx
            .select({ id: coinTransactions.id })
            .from(coinTransactions)
            .where(
                and(
                    eq(coinTransactions.userId, userId),
                    eq(coinTransactions.type, XP_REWARD_TRANSACTION_TYPE),
                    eq(coinTransactions.referenceId, referenceId)
                )
            )
            .limit(1);

        if (existingReward) {
            throw new ShopServiceError("Aura reward already claimed", 409);
        }

        const [updatedWallet] = await tx
            .update(userWallets)
            .set({
                balance: sql`${userWallets.balance} + ${tier.rewardCoins}`,
                updatedAt: new Date(),
            })
            .where(eq(userWallets.userId, userId))
            .returning({ balance: userWallets.balance });

        if (!updatedWallet) {
            throw new ShopServiceError("Wallet could not be updated", 500);
        }

        await tx.insert(coinTransactions).values({
            userId,
            type: XP_REWARD_TRANSACTION_TYPE,
            amount: tier.rewardCoins,
            balanceAfter: updatedWallet.balance,
            referenceId,
            idempotencyKey,
        });
    });

    return getShop(userId);
};

export const processVerifiedAdmobReward = async (
    userId: string,
    transactionId: string
) => {
    await creditAdReward(
        userId,
        `admob:${transactionId}`,
        transactionId
    );
};

export const purchaseBanner = async (
    userId: string,
    bannerId: string,
    idempotencyKey: string
) => {
    await db.transaction(async (tx) => {
        const [user] = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            throw new ShopServiceError("User not found", 404);
        }

        const [banner] = await tx
            .select()
            .from(shopBanners)
            .where(and(eq(shopBanners.id, bannerId), eq(shopBanners.active, true)))
            .limit(1);

        if (!banner) {
            throw new ShopServiceError("Banner not found", 404);
        }

        await tx
            .insert(userWallets)
            .values({ userId })
            .onConflictDoNothing();

        const [wallet] = await tx
            .select()
            .from(userWallets)
            .where(eq(userWallets.userId, userId))
            .for("update");

        if (!wallet) {
            throw new ShopServiceError("Wallet could not be created", 500);
        }

        const [existingPurchase] = await tx
            .select({
                type: coinTransactions.type,
                referenceId: coinTransactions.referenceId,
            })
            .from(coinTransactions)
            .where(
                and(
                    eq(coinTransactions.userId, userId),
                    eq(coinTransactions.idempotencyKey, idempotencyKey)
                )
            )
            .limit(1);

        if (existingPurchase) {
            if (
                existingPurchase.type === "banner_purchase" &&
                existingPurchase.referenceId === bannerId
            ) {
                return;
            }

            throw new ShopServiceError(
                "Idempotency key was already used for another shop action",
                409
            );
        }

        const [ownedBanner] = await tx
            .select({ id: userBanners.id })
            .from(userBanners)
            .where(
                and(
                    eq(userBanners.userId, userId),
                    eq(userBanners.bannerId, bannerId)
                )
            )
            .limit(1);

        if (ownedBanner) {
            throw new ShopServiceError("You already own this banner", 409);
        }

        if (wallet.balance < banner.priceCoins) {
            throw new ShopServiceError("You do not have enough coins", 409);
        }

        const [updatedWallet] = await tx
            .update(userWallets)
            .set({
                balance: sql`${userWallets.balance} - ${banner.priceCoins}`,
                updatedAt: new Date(),
            })
            .where(eq(userWallets.userId, userId))
            .returning({ balance: userWallets.balance });

        if (!updatedWallet) {
            throw new ShopServiceError("Wallet could not be updated", 500);
        }

        const [transaction] = await tx
            .insert(coinTransactions)
            .values({
                userId,
                type: "banner_purchase",
                amount: -banner.priceCoins,
                balanceAfter: updatedWallet.balance,
                referenceId: banner.id,
                idempotencyKey,
            })
            .returning({ id: coinTransactions.id });

        if (!transaction) {
            throw new ShopServiceError("Purchase could not be recorded", 500);
        }

        await tx.insert(userBanners).values({
            userId,
            bannerId: banner.id,
            purchaseTransactionId: transaction.id,
        });
    });

    return getShop(userId);
};

/** Refuses a second purchase while Paddle still bills the first one by itself. */
export const assertNoRenewingPlan = async (userId: string) => {
    const renewing = await getActivePaddleSubscription(userId);
    if (renewing?.autoRenew) {
        throw new ShopServiceError(
            "Your plan already renews automatically. To switch plans, cancel it in Settings first -- you keep the time you've already paid for -- then choose the new plan.",
            409
        );
    }
};

export const createMembershipOrder = async (
    userId: string,
    planId: string,
    idempotencyKey: string,
    options: { successUrl?: string | undefined; cancelUrl?: string | undefined } = {}
) => {
    if (process.env.PAYMENT_CHECKOUT_ENABLED !== "true" && process.env.PADDLE_DEMO_MODE !== "true") {
        throw new ShopServiceError(
            "Payment checkout is not available yet",
            503
        );
    }

    // Premium plans renew on their own. A second checkout while one is still
    // renewing would open a second Paddle subscription and bill the user twice
    // every period, so switching goes through cancel first -- which keeps the
    // time already paid for (see cancelOwnPaddleSubscription).
    if (process.env.PADDLE_DEMO_MODE !== "true") {
        await assertNoRenewingPlan(userId);
    }

    const { order, plan } = await db.transaction(async (tx) => {
        const [existingOrder] = await tx
            .select()
            .from(membershipOrders)
            .where(
                and(
                    eq(membershipOrders.userId, userId),
                    eq(membershipOrders.idempotencyKey, idempotencyKey)
                )
            )
            .limit(1);

        if (existingOrder) {
            if (existingOrder.planId !== planId) {
                throw new ShopServiceError(
                    "Idempotency key was already used for another membership plan",
                    409
                );
            }

            const [existingPlan] = await tx
                .select()
                .from(membershipPlans)
                .where(eq(membershipPlans.id, existingOrder.planId))
                .limit(1);

            if (!existingPlan) {
                throw new ShopServiceError("Membership plan not found", 404);
            }

            return { order: existingOrder, plan: existingPlan };
        }

        const [user] = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            throw new ShopServiceError("User not found", 404);
        }

        const [plan] = await tx
            .select()
            .from(membershipPlans)
            .where(
                and(
                    eq(membershipPlans.id, planId),
                    eq(membershipPlans.active, true),
                    sql`${membershipPlans.currency} <> 'COIN'`
                )
            )
            .limit(1);

        if (!plan) {
            throw new ShopServiceError("Membership plan not found", 404);
        }

        if (plan.id === MONTHLY_LIMITED_WEEKLY_PLAN_ID) {
            const { monthStart, nextMonthStart } = getCalendarMonthWindow();
            const [monthlyOrder] = await tx
                .select({ id: membershipOrders.id })
                .from(membershipOrders)
                .where(
                    and(
                        eq(membershipOrders.userId, userId),
                        eq(membershipOrders.planId, plan.id),
                        gte(membershipOrders.createdAt, monthStart),
                        lt(membershipOrders.createdAt, nextMonthStart),
                        sql`${membershipOrders.status} in ('pending', 'paid')`
                    )
                )
                .limit(1);

            if (monthlyOrder) {
                throw new ShopServiceError(
                    `You can buy this weekly membership once per month. It resets on ${nextMonthStart.toISOString().slice(0, 10)}.`,
                    409
                );
            }
        }

        const [createdOrder] = await tx
            .insert(membershipOrders)
            .values({
                userId,
                planId: plan.id,
                amountMinor: plan.priceMinor,
                currency: plan.currency,
                idempotencyKey,
                provider: "paddle",
            })
            .onConflictDoNothing({
                target: [
                    membershipOrders.userId,
                    membershipOrders.idempotencyKey,
                ],
            })
            .returning();

        if (createdOrder) {
            return { order: createdOrder, plan };
        }

        const [concurrentOrder] = await tx
            .select()
            .from(membershipOrders)
            .where(
                and(
                    eq(membershipOrders.userId, userId),
                    eq(membershipOrders.idempotencyKey, idempotencyKey)
                )
            )
            .limit(1);

        if (!concurrentOrder) {
            throw new ShopServiceError(
                "Membership order could not be created",
                500
            );
        }

        if (concurrentOrder.planId !== planId) {
            throw new ShopServiceError(
                "Idempotency key was already used for another membership plan",
                409
            );
        }

        return { order: concurrentOrder, plan };
    });

    const checkout = await createPaddleMembershipCheckout({
        userId,
        plan: {
            id: plan.id,
            title: plan.title,
            priceMinor: plan.priceMinor,
            currency: plan.currency,
            durationDays: plan.durationDays,
            paddlePriceId: plan.paddlePriceId,
        },
        idempotencyKey,
        successUrl: options.successUrl,
        cancelUrl: options.cancelUrl,
    });

    await db
        .update(membershipOrders)
        .set({
            provider: "paddle",
            providerOrderId: checkout.transactionId,
            updatedAt: new Date(),
        })
        .where(eq(membershipOrders.id, order.id));

    return {
        id: order.id,
        planId: order.planId,
        status: order.status,
        amountMinor: order.amountMinor,
        currency: order.currency,
        createdAt: order.createdAt,
        checkoutUrl: checkout.checkoutUrl,
        transactionId: checkout.transactionId,
        mode: checkout.mode,
        demoPayment: checkout.demoPayment,
    };
};

/**
 * The user's current auto-renewing Paddle subscription, if they have one.
 *
 * Reads the access period that runs longest into the future, because that is the
 * one still being renewed -- an older stacked period may carry a subscription id
 * that Paddle has already closed.
 */
export const getActivePaddleSubscription = async (userId: string) => {
    const now = new Date();

    const [row] = await db
        .select({
            paddleSubscriptionId: userSubscriptions.paddleSubscriptionId,
            planId: userSubscriptions.planId,
            endsAt: userSubscriptions.endsAt,
            autoRenew: userSubscriptions.autoRenew,
        })
        .from(userSubscriptions)
        .where(
            and(
                eq(userSubscriptions.userId, userId),
                eq(userSubscriptions.status, "active"),
                gt(userSubscriptions.endsAt, now),
                isNotNull(userSubscriptions.paddleSubscriptionId)
            )
        )
        .orderBy(desc(userSubscriptions.endsAt))
        .limit(1);

    return row ?? null;
};

/**
 * Turns off auto-renewal for the caller's subscription.
 *
 * Access is deliberately untouched: the current period was paid for and runs to
 * its end. Paddle is the source of truth for billing, so it is cancelled there
 * first -- flipping the local flag without that would show "cancelled" in the app
 * while the customer kept getting charged.
 */
export const cancelOwnPaddleSubscription = async (userId: string) => {
    const subscription = await getActivePaddleSubscription(userId);

    if (!subscription?.paddleSubscriptionId) {
        throw new ShopServiceError(
            "You do not have an auto-renewing subscription to cancel.",
            404
        );
    }

    if (!subscription.autoRenew) {
        return {
            alreadyCancelled: true,
            accessEndsAt: subscription.endsAt,
        };
    }

    await cancelPaddleSubscription(subscription.paddleSubscriptionId);

    await db
        .update(userSubscriptions)
        .set({ autoRenew: false, updatedAt: new Date() })
        .where(
            eq(
                userSubscriptions.paddleSubscriptionId,
                subscription.paddleSubscriptionId
            )
        );

    return {
        alreadyCancelled: false,
        accessEndsAt: subscription.endsAt,
    };
};

/**
 * Records that a Paddle subscription stopped (or resumed) renewing.
 *
 * Access is deliberately NOT revoked. Periods already paid for were credited as
 * fixed spans, so cancelling mid-period leaves the buyer with exactly what they
 * bought -- which is what they are owed, and avoids refund disputes. All this
 * changes is whether the app says another charge is coming.
 */
export const applyPaddleSubscriptionLifecycle = async (
    input: PaddleSubscriptionLifecycle
) => {
    const autoRenew = input.state === "resumed";

    await db
        .update(userSubscriptions)
        .set({ autoRenew, updatedAt: new Date() })
        .where(eq(userSubscriptions.paddleSubscriptionId, input.paddleSubscriptionId));
};

/**
 * Turns a paid order into access. Shared by every cash payment method, so they
 * all queue behind the time a buyer already has.
 */
export const grantPaidPeriod = async (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    input: {
        userId: string;
        role: string;
        plan: { id: string; durationDays: number };
        orderId: string;
        /** Set when Paddle will bill again by itself. */
        paddleSubscriptionId?: string | undefined;
    }
) => {
    const now = new Date();
    // FIFO queue, deliberately not scoped to this plan: whatever the user is
    // already running -- any plan -- is used up first, and this purchase
    // joins the back of the line regardless of whether it matches. Matching
    // on userId alone (ignoring plan) finds the tail of that queue, since
    // every queued row is inserted with status "active" even though its
    // startsAt is in the future; ordering by endsAt desc walks to the last
    // one in the chain, however many are already stacked up.
    //
    // selectActiveLegacySubscription() in membership.service.ts requires
    // startsAt <= now, so a future-dated row like this one grants nothing
    // until its turn comes -- that delay is the intended behavior, not a bug:
    // the buyer keeps the time they already paid for on the current plan, and
    // this purchase does not start until it is actually used.
    const [latestSubscription] = await tx
        .select({ endsAt: userSubscriptions.endsAt })
        .from(userSubscriptions)
        .where(
            and(
                eq(userSubscriptions.userId, input.userId),
                eq(userSubscriptions.status, "active"),
                gt(userSubscriptions.endsAt, now)
            )
        )
        .orderBy(desc(userSubscriptions.endsAt))
        .limit(1);

    const startsFresh = !(latestSubscription && latestSubscription.endsAt > now);
    const startsAt = startsFresh ? now : latestSubscription!.endsAt;
    // Subscriptions follow Paddle's calendar billing, not a fixed day count;
    // see computeMembershipPeriodEnd.
    const endsAt = computeMembershipPeriodEnd(startsAt, input.plan.durationDays, {
        recurring: Boolean(input.paddleSubscriptionId),
        startsFresh,
    });

    await tx.insert(userSubscriptions).values({
        userId: input.userId,
        planId: input.plan.id,
        orderId: input.orderId,
        status: "active",
        startsAt,
        endsAt,
        // True whenever Paddle will bill again by itself. Purely informational
        // here -- access is these stacked fixed periods, not a live status --
        // but it is what tells the user whether to expect another charge.
        autoRenew: Boolean(input.paddleSubscriptionId),
        paddleSubscriptionId: input.paddleSubscriptionId,
    });

    // Recompute role *and* membershipTier from the subscription just
    // inserted, rather than hand-setting role. A hand-set role only ever
    // knew how to say "premium", so a Starter purchase left both columns
    // untouched and the buyer looked unsubscribed until some unrelated sync
    // ran. This also keeps admins intact and expires cleanly on its own.
    if (input.role !== "admin") {
        await syncUserMembershipRoleWithDatabase(tx, input.userId);
    }
};

export const creditPaddleMembershipPurchase = async (input: PaddleMembershipPayment) => {
    await db.transaction(async (tx) => {
        let [order] = await tx
            .select()
            .from(membershipOrders)
            .where(eq(membershipOrders.providerOrderId, input.providerTransactionId))
            .limit(1);

        if (!order && input.isRenewal) {
            // Renewals have no order waiting for them: the checkout that made one
            // ran on the first billing cycle. Create it here so the rest of this
            // function -- which extends access from the current period's end --
            // works unchanged.
            //
            // onConflictDoNothing on provider_order_id makes a redelivered webhook
            // a no-op rather than a second period of access; the re-select below
            // then picks up whichever row won.
            await tx
                .insert(membershipOrders)
                .values({
                    userId: input.userId,
                    planId: input.planId,
                    status: "pending",
                    amountMinor: input.amountMinor,
                    currency: input.currency,
                    idempotencyKey: input.idempotencyKey,
                    provider: "paddle",
                    providerOrderId: input.providerTransactionId,
                    paddleSubscriptionId: input.paddleSubscriptionId,
                })
                .onConflictDoNothing({ target: membershipOrders.providerOrderId });

            [order] = await tx
                .select()
                .from(membershipOrders)
                .where(eq(membershipOrders.providerOrderId, input.providerTransactionId))
                .limit(1);
        }

        if (!order) {
            throw new ShopServiceError("Membership order was not found for this Paddle transaction", 404);
        }

        if (order.userId !== input.userId) {
            throw new ShopServiceError("Paddle membership transaction belongs to another user", 409);
        }

        if (order.planId !== input.planId) {
            throw new ShopServiceError("Paddle membership transaction plan mismatch", 409);
        }

        if (order.status === "paid") {
            await tx
                .update(membershipOrders)
                .set({
                    amountMinor: input.amountMinor,
                    currency: input.currency,
                    paddleSubscriptionId:
                        order.paddleSubscriptionId ??
                        input.paddleSubscriptionId ??
                        null,
                    updatedAt: new Date(),
                })
                .where(eq(membershipOrders.id, order.id));

            // The order was already credited by the other path -- usually the
            // app's post-checkout sync, which reaches Paddle before the webhook
            // does. If that path did not know the subscription id, the access
            // period it wrote says nothing renews, and the buyer is left with no
            // cancel button for a subscription that keeps billing. A webhook
            // arriving later carries the id, so adopt it rather than discarding
            // the whole event as a duplicate.
            if (input.paddleSubscriptionId) {
                await tx
                    .update(userSubscriptions)
                    .set({
                        paddleSubscriptionId: input.paddleSubscriptionId,
                        autoRenew: true,
                        updatedAt: new Date(),
                    })
                    .where(
                        and(
                            eq(userSubscriptions.orderId, order.id),
                            isNull(userSubscriptions.paddleSubscriptionId)
                        )
                    );
            }
            return;
        }

        const [user] = await tx
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, input.userId))
            .for("update");

        if (!user) {
            throw new ShopServiceError("User not found", 404);
        }

        // A renewal is honoured even if the plan has since been retired. Paddle
        // keeps billing an existing subscriber until they cancel, so requiring
        // active=true here would take the renewal payment and then refuse to
        // credit it -- exactly the grandfathering 0067 promised when it
        // deactivated 'weekly-membership'. New purchases still require an active
        // plan; that gate is in createMembershipOrder, before checkout opens.
        const [plan] = await tx
            .select()
            .from(membershipPlans)
            .where(
                input.isRenewal
                    ? eq(membershipPlans.id, input.planId)
                    : and(
                          eq(membershipPlans.id, input.planId),
                          eq(membershipPlans.active, true)
                      )
            )
            .limit(1);

        if (!plan) {
            throw new ShopServiceError("Membership plan not found", 404);
        }

        // A cash transaction must never credit a coin-priced plan: the 3-Day pass
        // is bought with the wallet, and letting a card payment satisfy it would
        // hand out a pass nobody paid money for.
        if (plan.currency === "COIN") {
            throw new ShopServiceError(
                "This plan is not sold for cash",
                409
            );
        }

        // The charged currency is deliberately NOT compared against
        // plan.currency. Prices are localized by Paddle -- a buyer outside India
        // is quoted and charged in their own currency while the plan row still
        // says INR -- so an equality check here rejected every foreign payment
        // *after* Paddle had taken the money. What was actually charged is
        // recorded on the order below instead.
        //
        // The amount is not equality-checked either: input.amountMinor is the
        // tax-inclusive grand total, and price_minor is only the offline display
        // fallback. Paddle is the authority on both.
        if (input.amountMinor <= 0) {
            // Zero-amount transactions reach here from a free trial or a 100%
            // discount. Crediting one grants a full paid period for nothing, so
            // it fails closed rather than guessing the intent.
            throw new ShopServiceError(
                "Paddle membership transaction has no payable amount",
                409
            );
        }

        await tx
            .update(membershipOrders)
            .set({
                status: "paid",
                amountMinor: input.amountMinor,
                currency: input.currency,
                provider: "paddle",
                providerPaymentId: input.providerTransactionId,
                updatedAt: new Date(),
            })
            .where(eq(membershipOrders.id, order.id));

        await grantPaidPeriod(tx, {
            userId: input.userId,
            role: user.role,
            plan,
            orderId: order.id,
            paddleSubscriptionId: input.paddleSubscriptionId,
        });
    });

    return getShop(input.userId);
};

export const purchaseMembershipWithCoins = async (
    userId: string,
    planId: string,
    idempotencyKey: string
) => {
    await db.transaction(async (tx) => {
        if (planId !== "weekly") {
            throw new ShopServiceError(
                "This membership is not available for coins",
                409
            );
        }

        const [user] = await tx
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, userId))
            .for("update");

        if (!user) {
            throw new ShopServiceError("User not found", 404);
        }

        const [plan] = await tx
            .select()
            .from(membershipPlans)
            .where(
                and(
                    eq(membershipPlans.id, planId),
                    eq(membershipPlans.active, true)
                )
            )
            .limit(1);

        if (!plan) {
            throw new ShopServiceError("Membership plan not found", 404);
        }

        if (plan.priceCoins <= 0) {
            throw new ShopServiceError(
                "This membership plan cannot be purchased with coins",
                409
            );
        }

        await tx
            .insert(userWallets)
            .values({ userId })
            .onConflictDoNothing();

        const [wallet] = await tx
            .select()
            .from(userWallets)
            .where(eq(userWallets.userId, userId))
            .for("update");

        if (!wallet) {
            throw new ShopServiceError("Wallet could not be created", 500);
        }

        const [existingTransaction] = await tx
            .select({
                type: coinTransactions.type,
                referenceId: coinTransactions.referenceId,
            })
            .from(coinTransactions)
            .where(
                and(
                    eq(coinTransactions.userId, userId),
                    eq(coinTransactions.idempotencyKey, idempotencyKey)
                )
            )
            .limit(1);

        if (existingTransaction) {
            if (
                existingTransaction.type === "membership_purchase" &&
                existingTransaction.referenceId === planId
            ) {
                return;
            }

            throw new ShopServiceError(
                "Idempotency key was already used for another shop action",
                409
            );
        }

        const [existingOrder] = await tx
            .select({
                planId: membershipOrders.planId,
                status: membershipOrders.status,
                provider: membershipOrders.provider,
            })
            .from(membershipOrders)
            .where(
                and(
                    eq(membershipOrders.userId, userId),
                    eq(membershipOrders.idempotencyKey, idempotencyKey)
                )
            )
            .limit(1);

        if (existingOrder) {
            if (
                existingOrder.planId === planId &&
                existingOrder.status === "paid" &&
                existingOrder.provider === "coins"
            ) {
                return;
            }

            throw new ShopServiceError(
                "Idempotency key was already used for another membership purchase",
                409
            );
        }

        if (plan.id === MONTHLY_LIMITED_COIN_PASS_ID) {
            const { monthStart, nextMonthStart } = getCalendarMonthWindow();
            const [monthlyPassOrder] = await tx
                .select({ id: membershipOrders.id })
                .from(membershipOrders)
                .where(
                    and(
                        eq(membershipOrders.userId, userId),
                        eq(membershipOrders.planId, plan.id),
                        eq(membershipOrders.provider, "coins"),
                        gte(membershipOrders.createdAt, monthStart),
                        lt(membershipOrders.createdAt, nextMonthStart),
                        eq(membershipOrders.status, "paid")
                    )
                )
                .limit(1);

            if (monthlyPassOrder) {
                throw new ShopServiceError(
                    `You can buy this pass once per month. It resets on ${nextMonthStart.toISOString().slice(0, 10)}.`,
                    409
                );
            }
        }

        if (wallet.balance < plan.priceCoins) {
            throw new ShopServiceError("You do not have enough coins", 409);
        }

        const [updatedWallet] = await tx
            .update(userWallets)
            .set({
                balance: sql`${userWallets.balance} - ${plan.priceCoins}`,
                updatedAt: new Date(),
            })
            .where(eq(userWallets.userId, userId))
            .returning({ balance: userWallets.balance });

        if (!updatedWallet) {
            throw new ShopServiceError("Wallet could not be updated", 500);
        }

        await tx.insert(coinTransactions).values({
            userId,
            type: "membership_purchase",
            amount: -plan.priceCoins,
            balanceAfter: updatedWallet.balance,
            referenceId: plan.id,
            idempotencyKey,
        });

        const [createdOrder] = await tx
            .insert(membershipOrders)
            .values({
                userId,
                planId: plan.id,
                status: "paid",
                amountMinor: plan.priceCoins,
                currency: "COIN",
                idempotencyKey,
                provider: "coins",
            })
            .returning({ id: membershipOrders.id });

        if (!createdOrder) {
            throw new ShopServiceError("Membership order could not be created", 500);
        }

        const now = new Date();
        // FIFO queue -- see the identical comment in
        // creditPaddleMembershipPurchase. Not scoped to this plan: whatever the
        // user is already running finishes first, and this purchase joins the
        // back of the queue behind it, same plan or not.
        const [latestSubscription] = await tx
            .select({ endsAt: userSubscriptions.endsAt })
            .from(userSubscriptions)
            .where(
                and(
                    eq(userSubscriptions.userId, userId),
                    eq(userSubscriptions.status, "active"),
                    gt(userSubscriptions.endsAt, now)
                )
            )
            .orderBy(desc(userSubscriptions.endsAt))
            .limit(1);

        const startsAt =
            latestSubscription && latestSubscription.endsAt > now
                ? latestSubscription.endsAt
                : now;
        const endsAt = new Date(startsAt);
        endsAt.setUTCDate(endsAt.getUTCDate() + plan.durationDays);

        await tx.insert(userSubscriptions).values({
            userId,
            planId: plan.id,
            orderId: createdOrder.id,
            status: "active",
            startsAt,
            endsAt,
            autoRenew: false,
        });

        if (user.role !== "admin") {
            await tx
                .update(users)
                .set({ role: "premium" })
                .where(eq(users.id, userId));
        }
    });

    return getShop(userId);
};

export const creditPaddleCoinPackPurchase = async (input: {
    userId: string;
    coinPackId: string;
    coins: number;
    amountMinor: number;
    currency: string;
    providerTransactionId: string;
    idempotencyKey: string;
}) => {
    await db.transaction(async (tx) => {
        const [user] = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, input.userId))
            .limit(1);

        if (!user) {
            throw new ShopServiceError("User not found", 404);
        }

        const [existingOrderForProvider] = await tx
            .select({
                userId: paddleCoinOrders.userId,
                status: paddleCoinOrders.status,
            })
            .from(paddleCoinOrders)
            .where(eq(paddleCoinOrders.providerTransactionId, input.providerTransactionId))
            .limit(1);

        if (existingOrderForProvider) {
            if (existingOrderForProvider.userId !== input.userId) {
                throw new ShopServiceError("Paddle transaction belongs to another user", 409);
            }

            if (existingOrderForProvider.status === "paid") {
                return;
            }
        }

        await tx
            .insert(userWallets)
            .values({ userId: input.userId })
            .onConflictDoNothing();

        const [wallet] = await tx
            .select()
            .from(userWallets)
            .where(eq(userWallets.userId, input.userId))
            .for("update");

        if (!wallet) {
            throw new ShopServiceError("Wallet could not be created", 500);
        }

        const [existingTransaction] = await tx
            .select({ type: coinTransactions.type })
            .from(coinTransactions)
            .where(
                and(
                    eq(coinTransactions.userId, input.userId),
                    eq(coinTransactions.idempotencyKey, input.idempotencyKey)
                )
            )
            .limit(1);

        if (existingTransaction) {
            if (existingTransaction.type === "coin_purchase") {
                await tx
                    .update(paddleCoinOrders)
                    .set({
                        status: "paid",
                        amountMinor: input.amountMinor,
                        currency: input.currency,
                        paidAt: new Date(),
                        updatedAt: new Date(),
                    })
                    .where(eq(paddleCoinOrders.providerTransactionId, input.providerTransactionId));
                return;
            }

            throw new ShopServiceError(
                "Idempotency key was already used for another shop action",
                409
            );
        }

        await tx
            .insert(paddleCoinOrders)
            .values({
                userId: input.userId,
                coinPackId: input.coinPackId,
                coins: input.coins,
                amountMinor: input.amountMinor,
                currency: input.currency,
                status: "pending",
                idempotencyKey: input.idempotencyKey,
                providerTransactionId: input.providerTransactionId,
            })
            .onConflictDoNothing({
                target: [paddleCoinOrders.userId, paddleCoinOrders.idempotencyKey],
            });

        const [order] = await tx
            .select()
            .from(paddleCoinOrders)
            .where(
                and(
                    eq(paddleCoinOrders.userId, input.userId),
                    eq(paddleCoinOrders.idempotencyKey, input.idempotencyKey)
                )
            )
            .for("update");

        if (!order) {
            throw new ShopServiceError("Coin order could not be created", 500);
        }

        if (order.status === "paid") {
            return;
        }

        if (order.coinPackId !== input.coinPackId || order.coins !== input.coins) {
            throw new ShopServiceError(
                "Idempotency key was already used for another coin pack",
                409
            );
        }

        const [updatedWallet] = await tx
            .update(userWallets)
            .set({
                balance: sql`${userWallets.balance} + ${input.coins}`,
                updatedAt: new Date(),
            })
            .where(eq(userWallets.userId, input.userId))
            .returning({ balance: userWallets.balance });

        if (!updatedWallet) {
            throw new ShopServiceError("Wallet could not be updated", 500);
        }

        await tx.insert(coinTransactions).values({
            userId: input.userId,
            type: "coin_purchase",
            amount: input.coins,
            balanceAfter: updatedWallet.balance,
            referenceId: input.providerTransactionId,
            idempotencyKey: input.idempotencyKey,
        });

        await tx
            .update(paddleCoinOrders)
            .set({
                status: "paid",
                amountMinor: input.amountMinor,
                currency: input.currency,
                providerTransactionId: input.providerTransactionId,
                paidAt: new Date(),
                updatedAt: new Date(),
            })
            .where(eq(paddleCoinOrders.id, order.id));
    });

    return getShop(input.userId);
};
