import { and, asc, desc, eq, gt, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import {
    adRewardClaims,
    coinTransactions,
    membershipOrders,
    membershipPlans,
    shopBanners,
    users,
    userBanners,
    userSubscriptions,
    userWallets,
} from "../db/schema.js";

const AD_REWARD_COINS = 30;
const DAILY_AD_LIMIT = 7;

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

const ensureWallet = async (userId: string) => {
    await db
        .insert(userWallets)
        .values({ userId })
        .onConflictDoNothing();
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

export const getShop = async (userId: string) => {
    await ensureWallet(userId);

    const now = new Date();
    const [walletRows, planRows, bannerRows, ownedRows, claimsToday, subscriptions] =
        await Promise.all([
            db
                .select({ balance: userWallets.balance })
                .from(userWallets)
                .where(eq(userWallets.userId, userId))
                .limit(1),
            db
                .select()
                .from(membershipPlans)
                .where(eq(membershipPlans.active, true))
                .orderBy(asc(membershipPlans.sortOrder)),
            db
                .select()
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
        ]);

    const ownedBannerIds = new Set(ownedRows.map((row) => row.bannerId));

    return {
        wallet: {
            balance: walletRows[0]?.balance ?? 0,
        },
        adReward: {
            rewardCoins: AD_REWARD_COINS,
            dailyLimit: DAILY_AD_LIMIT,
            watchedToday: claimsToday,
            remainingToday: Math.max(DAILY_AD_LIMIT - claimsToday, 0),
            resetAt: getNextResetAt(),
        },
        membershipPlans: planRows.map((plan) => ({
            id: plan.id,
            title: plan.title,
            priceMinor: plan.priceMinor,
            currency: plan.currency,
            durationDays: plan.durationDays,
            benefits: plan.benefits,
            badge: plan.badge,
        })),
        banners: bannerRows.map((banner) => ({
            id: banner.id,
            title: banner.title,
            subtitle: banner.subtitle,
            priceCoins: banner.priceCoins,
            assetKey: banner.assetKey,
            owned: ownedBannerIds.has(banner.id),
        })),
        activeSubscription: subscriptions[0] ?? null,
    };
};

export const claimAdReward = async (userId: string, idempotencyKey: string) => {
    await db.transaction(async (tx) => {
        const [user] = await tx
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            throw new ShopServiceError("User not found", 404);
        }

        if (user.role !== "freemium") {
            throw new ShopServiceError(
                "Ad rewards are available only to free users",
                403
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
                    eq(adRewardClaims.claimDate, getTodayKey())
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
            claimDate: getTodayKey(),
            rewardCoins: AD_REWARD_COINS,
            idempotencyKey,
        });

        await tx.insert(coinTransactions).values({
            userId,
            type: "ad_reward",
            amount: AD_REWARD_COINS,
            balanceAfter: updatedWallet.balance,
            referenceId: getTodayKey(),
            idempotencyKey,
        });
    });

    return getShop(userId);
};

export const purchaseBanner = async (
    userId: string,
    bannerId: string,
    idempotencyKey: string
) => {
    await db.transaction(async (tx) => {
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

export const createMembershipOrder = async (
    userId: string,
    planId: string,
    idempotencyKey: string
) => {
    const order = await db.transaction(async (tx) => {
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

            return existingOrder;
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

        const [createdOrder] = await tx
            .insert(membershipOrders)
            .values({
                userId,
                planId: plan.id,
                amountMinor: plan.priceMinor,
                currency: plan.currency,
                idempotencyKey,
            })
            .returning();

        if (!createdOrder) {
            throw new ShopServiceError("Membership order could not be created", 500);
        }

        return createdOrder;
    });

    return {
        id: order.id,
        planId: order.planId,
        status: order.status,
        amountMinor: order.amountMinor,
        currency: order.currency,
        createdAt: order.createdAt,
    };
};
