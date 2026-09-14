import { and, count, eq, gte, lt, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { aiTextScans, mealScans } from "../db/food.schema.js";
import { users } from "../db/schema.js";
import { coinTransactions, userWallets } from "../db/shop.schema.js";
import { aiUsageUnlocks, barcodeLookups } from "../db/usage-credits.schema.js";
import { ne } from "drizzle-orm";

/**
 * Paying coins for one more use of a daily-capped food-logging feature.
 *
 * The free tier's daily allowances are deliberately small, and running out used
 * to be a dead end: the only way forward was to wait for midnight or buy a
 * membership. This module is the third option -- spend coins the user already
 * has for exactly one more use, priced by how expensive the call actually is.
 *
 * Nothing here bypasses a cap. An unlock raises the day's limit by one, and the
 * ordinary quota check still runs; a user with no coins sees exactly the same
 * limit they saw before this existed.
 */

export type UsageFeature = "meal_scan" | "text_scan" | "barcode_scan";

/**
 * Coin price per extra use.
 *
 * Photo scanning is dearer than the other two because it is the only one that
 * ships an image to a vision model; text scanning and a barcode lookup are both
 * cheap round trips.
 */
export const FEATURE_COIN_PRICES: Record<UsageFeature, number> = {
    meal_scan: 10,
    text_scan: 5,
    barcode_scan: 5,
};

export const USAGE_FEATURES: UsageFeature[] = [
    "meal_scan",
    "text_scan",
    "barcode_scan",
];

const FEATURE_LABELS: Record<UsageFeature, string> = {
    meal_scan: "photo meal scan",
    text_scan: "text meal scan",
    barcode_scan: "barcode scan",
};

export class UsageCreditsError extends Error {
    constructor(message: string, public readonly status = 400) {
        super(message);
    }
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The UTC day every quota in this app is counted against. */
export const getUsageWindow = () => {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + MS_PER_DAY);

    return { start, end, dayKey: start.toISOString().slice(0, 10) };
};

type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Extra uses this user has bought for `feature` today.
 *
 * Takes an executor so a quota check can count unlocks inside the same
 * transaction (and behind the same advisory lock) that counts usage -- reading
 * them on a separate connection would let two concurrent requests both see the
 * same single unlock.
 */
export const countUnlocks = async (
    executor: Executor,
    userId: string,
    feature: UsageFeature,
    dayKey: string
): Promise<number> => {
    const [row] = await executor
        .select({ value: count() })
        .from(aiUsageUnlocks)
        .where(
            and(
                eq(aiUsageUnlocks.userId, userId),
                eq(aiUsageUnlocks.feature, feature),
                eq(aiUsageUnlocks.dayKey, dayKey)
            )
        );

    return Number(row?.value ?? 0);
};

/** Today's usage count for a feature, using that feature's own table. */
const countUsage = async (
    executor: Executor,
    userId: string,
    feature: UsageFeature,
    window: { start: Date; end: Date }
): Promise<number> => {
    if (feature === "meal_scan") {
        const [row] = await executor
            .select({ value: count() })
            .from(mealScans)
            .where(
                and(
                    eq(mealScans.userId, userId),
                    // A scan the provider never completed is not the user's
                    // fault and must not consume the day's allowance.
                    ne(mealScans.status, "failed"),
                    gte(mealScans.createdAt, window.start),
                    lt(mealScans.createdAt, window.end)
                )
            );
        return Number(row?.value ?? 0);
    }

    if (feature === "text_scan") {
        const [row] = await executor
            .select({ value: count() })
            .from(aiTextScans)
            .where(
                and(
                    eq(aiTextScans.userId, userId),
                    gte(aiTextScans.createdAt, window.start),
                    lt(aiTextScans.createdAt, window.end)
                )
            );
        return Number(row?.value ?? 0);
    }

    const [row] = await executor
        .select({ value: count() })
        .from(barcodeLookups)
        .where(
            and(
                eq(barcodeLookups.userId, userId),
                gte(barcodeLookups.createdAt, window.start),
                lt(barcodeLookups.createdAt, window.end)
            )
        );
    return Number(row?.value ?? 0);
};

const getConfiguredPositiveInt = (value: string | undefined, fallback: number) => {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

/**
 * Barcode daily caps.
 *
 * Barcode lookup was uncapped before coins could pay for extra uses, so these
 * defaults are set well above what ordinary logging needs -- the cap exists to
 * give the coin option something to unlock and to stop scripted scraping of
 * Open Food Facts through this endpoint, not to ration normal use.
 */
const DEFAULT_BARCODE_DAILY_LIMIT = 100;
const DEFAULT_BARCODE_FREEMIUM_DAILY_LIMIT = 25;

export const getBarcodeDailyLimit = (role: string) =>
    role === "freemium"
        ? getConfiguredPositiveInt(
            process.env.BARCODE_FREEMIUM_DAILY_LIMIT,
            DEFAULT_BARCODE_FREEMIUM_DAILY_LIMIT
        )
        : getConfiguredPositiveInt(
            process.env.BARCODE_DAILY_LIMIT,
            DEFAULT_BARCODE_DAILY_LIMIT
        );

export type FeatureCredits = {
    feature: UsageFeature;
    used: number;
    /** Base allowance plus everything bought today. */
    limit: number;
    baseLimit: number;
    unlocksPurchased: number;
    remaining: number;
    coinPrice: number;
    /** False when the user is not out of free uses yet, or cannot afford one. */
    canUnlockWithCoins: boolean;
    resetAt: string;
};

export type UsageCredits = {
    coinBalance: number;
    features: FeatureCredits[];
};

export class BarcodeLimitError extends Error {
    constructor(public readonly limit: number, public readonly resetAt: string) {
        super(`Daily limit reached. You can scan up to ${limit} barcodes per day.`);
    }
}

/**
 * Takes one barcode lookup off the day's allowance, before the lookup runs.
 *
 * Reserved rather than recorded afterwards for the same reason the text scan
 * reserves its slot: counting and inserting under one advisory lock is what
 * stops two concurrent requests from both passing the same last check. The
 * caller releases the reservation if the lookup fails, so a bad barcode or an
 * Open Food Facts outage costs the user nothing.
 */
export const reserveBarcodeLookup = async (userId: string, barcode: string) => {
    const window = getUsageWindow();

    return db.transaction(async (tx) => {
        await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtextextended(${`barcode:${userId}:${window.dayKey}`}, 0))`
        );

        const [user] = await tx
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        const limit =
            getBarcodeDailyLimit(user?.role ?? "freemium") +
            (await countUnlocks(tx, userId, "barcode_scan", window.dayKey));

        const used = await countUsage(tx, userId, "barcode_scan", window);
        if (used >= limit) {
            throw new BarcodeLimitError(limit, window.end.toISOString());
        }

        const [reservation] = await tx
            .insert(barcodeLookups)
            .values({ userId, barcode, source: "pending" })
            .returning({ id: barcodeLookups.id });

        if (!reservation) {
            throw new UsageCreditsError("Could not reserve a barcode lookup", 500);
        }

        return { reservationId: reservation.id };
    });
};

/** Marks a reserved lookup with where the product actually came from. */
export const settleBarcodeLookup = async (
    reservationId: string,
    source: "local" | "open_food_facts"
) => {
    await db
        .update(barcodeLookups)
        .set({ source })
        .where(eq(barcodeLookups.id, reservationId));
};

/** Gives a reserved lookup back when the product could not be resolved. */
export const releaseBarcodeLookup = async (reservationId: string) => {
    await db
        .delete(barcodeLookups)
        .where(eq(barcodeLookups.id, reservationId))
        .catch(() => undefined);
};

const getWalletBalance = async (executor: Executor, userId: string) => {
    const [wallet] = await executor
        .select({ balance: userWallets.balance })
        .from(userWallets)
        .where(eq(userWallets.userId, userId))
        .limit(1);

    return wallet?.balance ?? 0;
};

/**
 * Everything the client needs to render the "out of scans" state for all three
 * features at once: where the user stands, what an extra use costs, and whether
 * they can afford it.
 */
export const getUsageCredits = async (
    userId: string,
    baseLimits: Record<UsageFeature, number>
): Promise<UsageCredits> => {
    const window = getUsageWindow();
    const coinBalance = await getWalletBalance(db, userId);

    const features = await Promise.all(
        USAGE_FEATURES.map(async (feature): Promise<FeatureCredits> => {
            const [used, unlocksPurchased] = await Promise.all([
                countUsage(db, userId, feature, window),
                countUnlocks(db, userId, feature, window.dayKey),
            ]);

            const baseLimit = baseLimits[feature];
            const limit = baseLimit + unlocksPurchased;
            const remaining = Math.max(0, limit - used);
            const coinPrice = FEATURE_COIN_PRICES[feature];

            return {
                feature,
                used,
                limit,
                baseLimit,
                unlocksPurchased,
                remaining,
                coinPrice,
                canUnlockWithCoins: remaining === 0 && coinBalance >= coinPrice,
                resetAt: window.end.toISOString(),
            };
        })
    );

    return { coinBalance, features };
};

export type UnlockResult = {
    feature: UsageFeature;
    coinsSpent: number;
    coinBalance: number;
    unlocksPurchased: number;
    resetAt: string;
};

/**
 * Buys one extra use of `feature` for today.
 *
 * Runs as a single transaction that locks the wallet row, so two taps of the
 * same button cannot both debit; `idempotencyKey` makes a retried request
 * return the original purchase instead of buying a second one. The unlock row
 * and the ledger row are written together -- a debit without an unlock would
 * take coins for nothing, and an unlock without a debit would be free.
 */
export const purchaseUsageUnlock = async (
    userId: string,
    feature: UsageFeature,
    idempotencyKey: string
): Promise<UnlockResult> => {
    const price = FEATURE_COIN_PRICES[feature];
    const window = getUsageWindow();

    return db.transaction(async (tx) => {
        const [user] = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            throw new UsageCreditsError("User not found", 404);
        }

        await tx.insert(userWallets).values({ userId }).onConflictDoNothing();

        const [wallet] = await tx
            .select()
            .from(userWallets)
            .where(eq(userWallets.userId, userId))
            .for("update");

        if (!wallet) {
            throw new UsageCreditsError("Wallet could not be created", 500);
        }

        // A replayed request returns the purchase it already made. Reusing the
        // key for a different feature is a client bug, not a retry.
        const [existing] = await tx
            .select({
                id: coinTransactions.id,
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

        if (existing) {
            if (
                existing.type !== "scan_unlock" ||
                existing.referenceId !== `${feature}:${window.dayKey}`
            ) {
                throw new UsageCreditsError(
                    "Idempotency key was already used for another action",
                    409
                );
            }

            return {
                feature,
                coinsSpent: 0,
                coinBalance: wallet.balance,
                unlocksPurchased: await countUnlocks(
                    tx,
                    userId,
                    feature,
                    window.dayKey
                ),
                resetAt: window.end.toISOString(),
            };
        }

        if (wallet.balance < price) {
            throw new UsageCreditsError(
                `You need ${price} coins for one more ${FEATURE_LABELS[feature]}.`,
                409
            );
        }

        const [updatedWallet] = await tx
            .update(userWallets)
            .set({
                balance: sql`${userWallets.balance} - ${price}`,
                updatedAt: new Date(),
            })
            .where(eq(userWallets.userId, userId))
            .returning({ balance: userWallets.balance });

        if (!updatedWallet) {
            throw new UsageCreditsError("Wallet could not be updated", 500);
        }

        const [transaction] = await tx
            .insert(coinTransactions)
            .values({
                userId,
                type: "scan_unlock",
                amount: -price,
                balanceAfter: updatedWallet.balance,
                referenceId: `${feature}:${window.dayKey}`,
                idempotencyKey,
            })
            .returning({ id: coinTransactions.id });

        if (!transaction) {
            throw new UsageCreditsError("Coin transaction could not be recorded", 500);
        }

        await tx.insert(aiUsageUnlocks).values({
            userId,
            feature,
            dayKey: window.dayKey,
            coinsSpent: price,
            transactionId: transaction.id,
        });

        return {
            feature,
            coinsSpent: price,
            coinBalance: updatedWallet.balance,
            unlocksPurchased: await countUnlocks(
                tx,
                userId,
                feature,
                window.dayKey
            ),
            resetAt: window.end.toISOString(),
        };
    });
};
