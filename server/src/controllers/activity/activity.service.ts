import type { Request, Response } from "express";
import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "../../db/index.js";
import {
    activityStartCharges,
    gpsActivities,
    gpsActivitySplits,
} from "../../db/activity.schema.js";
import { users } from "../../db/schema.js";
import { coinTransactions, userWallets } from "../../db/shop.schema.js";

export type GpsActivityRow = typeof gpsActivities.$inferSelect;
export type GpsActivitySplitRow = typeof gpsActivitySplits.$inferSelect;

export type ActivityAchievement = {
    key: string;
    label: string;
    description: string;
};

export const toNumber = (value: string | number | null | undefined) =>
    Number(value ?? 0);

export const toOptionalNumber = (value: string | number | null | undefined) =>
    value === null || value === undefined ? null : Number(value);

export const toDecimalString = (value: number, fractionDigits = 2) =>
    (Math.round(value * 10 ** fractionDigits) / 10 ** fractionDigits).toString();

export const toOptionalDecimalString = (
    value: number | null | undefined,
    fractionDigits = 2
) =>
    value === null || value === undefined
        ? null
        : toDecimalString(value, fractionDigits);

export const getUserId = (req: Request, res: Response) => {
    const userId = req.userId?.id;

    if (!userId) {
        res.status(401).json({ success: false, message: "Unauthenticated" });
        return null;
    }

    return userId;
};

/**
 * Average speed in m/s and pace in seconds per kilometre, derived from what was
 * actually recorded rather than from what the device claimed.
 *
 * Both are null when there is no moving time or no distance. A run that never
 * moved has no pace, and printing "0:00 /km" for it would be a fabricated
 * number dressed up as a measurement.
 */
export const deriveSpeedAndPace = (
    distanceMeters: number,
    movingSeconds: number
) => {
    if (movingSeconds <= 0 || distanceMeters <= 0) {
        return { averageSpeed: 0, averagePaceSecondsPerKm: null as number | null };
    }

    const averageSpeed = distanceMeters / movingSeconds;

    return {
        averageSpeed,
        averagePaceSecondsPerKm: Math.round(movingSeconds / (distanceMeters / 1000)),
    };
};

export const serializeSplit = (split: GpsActivitySplitRow) => {
    const distanceMeters = toNumber(split.distanceMeters);
    const { averageSpeed, averagePaceSecondsPerKm } = deriveSpeedAndPace(
        distanceMeters,
        split.movingSeconds
    );

    return {
        splitIndex: split.splitIndex,
        distanceMeters,
        movingSeconds: split.movingSeconds,
        averageSpeed,
        paceSecondsPerKm: averagePaceSecondsPerKm,
        elevationGainMeters: toOptionalNumber(split.elevationGainMeters),
    };
};

export const serializeActivity = (
    activity: GpsActivityRow,
    splits: GpsActivitySplitRow[] = []
) => {
    const distanceMeters = toNumber(activity.distanceMeters);
    const { averagePaceSecondsPerKm } = deriveSpeedAndPace(
        distanceMeters,
        activity.movingSeconds
    );
    const bounds =
        activity.boundsMinLatitude !== null &&
        activity.boundsMinLongitude !== null &&
        activity.boundsMaxLatitude !== null &&
        activity.boundsMaxLongitude !== null
            ? {
                minLatitude: toNumber(activity.boundsMinLatitude),
                minLongitude: toNumber(activity.boundsMinLongitude),
                maxLatitude: toNumber(activity.boundsMaxLatitude),
                maxLongitude: toNumber(activity.boundsMaxLongitude),
            }
            : null;

    return {
        id: activity.id,
        userId: activity.userId,
        type: activity.type,
        title: activity.title,
        startedAt: activity.startedAt.toISOString(),
        endedAt: activity.endedAt.toISOString(),
        elapsedSeconds: activity.elapsedSeconds,
        movingSeconds: activity.movingSeconds,
        distanceMeters,
        calories: toNumber(activity.calories),
        averageSpeed: toNumber(activity.averageSpeed),
        averagePaceSecondsPerKm,
        maxSpeed: toNumber(activity.maxSpeed),
        elevationGainMeters: toOptionalNumber(activity.elevationGainMeters),
        elevationLossMeters: toOptionalNumber(activity.elevationLossMeters),
        startCoordinate:
            activity.startLatitude !== null && activity.startLongitude !== null
                ? {
                    latitude: toNumber(activity.startLatitude),
                    longitude: toNumber(activity.startLongitude),
                }
                : null,
        endCoordinate:
            activity.endLatitude !== null && activity.endLongitude !== null
                ? {
                    latitude: toNumber(activity.endLatitude),
                    longitude: toNumber(activity.endLongitude),
                }
                : null,
        routePolyline: activity.routePolyline,
        routePointCount: activity.routePointCount,
        sampleCount: activity.sampleCount,
        bounds,
        activityDate: activity.activityDate,
        createdAt: activity.createdAt.toISOString(),
        // Returned so the client can cut `routePolyline` back into segments at
        // its recording gaps; the encoded format cannot carry the breaks.
        metadata: activity.metadata ?? null,
        splits: splits
            .slice()
            .sort((left, right) => left.splitIndex - right.splitIndex)
            .map(serializeSplit),
    };
};

export type SerializedActivity = ReturnType<typeof serializeActivity>;

export const getOwnedActivity = async (userId: string, activityId: string) => {
    const [activity] = await db
        .select()
        .from(gpsActivities)
        .where(and(eq(gpsActivities.id, activityId), eq(gpsActivities.userId, userId)))
        .limit(1);

    return activity ?? null;
};

export const getSplitsForActivities = async (
    userId: string,
    activityIds: string[]
) => {
    if (activityIds.length === 0) {
        return new Map<string, GpsActivitySplitRow[]>();
    }

    const rows = await db
        .select()
        .from(gpsActivitySplits)
        .where(and(
            eq(gpsActivitySplits.userId, userId),
            inArray(gpsActivitySplits.activityId, activityIds)
        ));

    const byActivityId = new Map<string, GpsActivitySplitRow[]>();
    rows.forEach((row) => {
        const current = byActivityId.get(row.activityId) ?? [];
        current.push(row);
        byActivityId.set(row.activityId, current);
    });

    return byActivityId;
};

const startOfIsoWeek = (date: Date) => {
    const start = new Date(Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate()
    ));
    // Monday-first, matching the rest of the app's weekly windows.
    const weekday = (start.getUTCDay() + 6) % 7;
    start.setUTCDate(start.getUTCDate() - weekday);
    return start;
};

/**
 * Achievements for a newly saved activity, judged against everything the user
 * had recorded *before* it.
 *
 * Every entry has to be literally true of this activity, so each one is a
 * comparison against the prior history rather than a threshold someone picked
 * to make the completion screen feel busier.
 */
export const resolveAchievements = async (
    userId: string,
    activity: GpsActivityRow
): Promise<ActivityAchievement[]> => {
    const typeLabel = activity.type === "run" ? "Run" : "Ride";
    const distanceMeters = toNumber(activity.distanceMeters);
    const averageSpeed = toNumber(activity.averageSpeed);

    const [priorTotals] = await db
        .select({
            count: sql<number>`count(*)::int`,
            maxDistance: sql<number>`coalesce(max(${gpsActivities.distanceMeters}), 0)::float8`,
            maxSpeed: sql<number>`coalesce(max(${gpsActivities.averageSpeed}), 0)::float8`,
        })
        .from(gpsActivities)
        .where(and(
            eq(gpsActivities.userId, userId),
            eq(gpsActivities.type, activity.type),
            sql`${gpsActivities.id} <> ${activity.id}`
        ));

    const achievements: ActivityAchievement[] = [];
    const priorCount = priorTotals?.count ?? 0;

    if (priorCount === 0) {
        achievements.push({
            key: activity.type === "run" ? "first_run" : "first_ride",
            label: `First ${typeLabel}`,
            description: `Your first recorded ${activity.type} on Aurax.`,
        });
    }

    if (distanceMeters > 0 && distanceMeters > (priorTotals?.maxDistance ?? 0)) {
        achievements.push({
            key: activity.type === "run" ? "longest_run" : "longest_ride",
            label: `Longest ${typeLabel}`,
            description: `${(distanceMeters / 1000).toFixed(2)} km, further than any ${activity.type} before it.`,
        });
    }

    if (averageSpeed > 0 && averageSpeed > (priorTotals?.maxSpeed ?? 0)) {
        achievements.push({
            key: activity.type === "run" ? "fastest_pace" : "highest_speed",
            label: activity.type === "run" ? "Fastest Pace" : "Highest Average Speed",
            description: activity.type === "run"
                ? "Your quickest average pace over a full run."
                : "Your quickest average speed over a full ride.",
        });
    }

    // Weekly distance record, counting runs and rides together: the week is a
    // training week, not a per-discipline one.
    const weekStart = startOfIsoWeek(activity.startedAt);
    const [weekTotals] = await db
        .select({
            total: sql<number>`coalesce(sum(${gpsActivities.distanceMeters}), 0)::float8`,
        })
        .from(gpsActivities)
        .where(and(
            eq(gpsActivities.userId, userId),
            sql`${gpsActivities.startedAt} >= ${weekStart.toISOString()}`
        ));

    const previousWeeks = await db.execute<{ best: number }>(sql`
        SELECT COALESCE(MAX(week_total), 0)::float8 AS best
        FROM (
            SELECT SUM(${gpsActivities.distanceMeters}) AS week_total
            FROM ${gpsActivities}
            WHERE ${gpsActivities.userId} = ${userId}
              AND ${gpsActivities.startedAt} < ${weekStart.toISOString()}
            GROUP BY date_trunc('week', ${gpsActivities.startedAt})
        ) AS weeks
    `);

    const thisWeekTotal = weekTotals?.total ?? 0;
    const bestPreviousWeek = Number(previousWeeks.rows[0]?.best ?? 0);

    if (thisWeekTotal > 0 && bestPreviousWeek > 0 && thisWeekTotal > bestPreviousWeek) {
        achievements.push({
            key: "weekly_distance_record",
            label: "Weekly Distance Record",
            description: `${(thisWeekTotal / 1000).toFixed(1)} km this week, your best week yet.`,
        });
    }

    return achievements;
};

export const listActivityRows = async (
    userId: string,
    options: { type?: "run" | "ride" | undefined; limit: number; offset: number }
) => {
    const filters = [eq(gpsActivities.userId, userId)];
    if (options.type) {
        filters.push(eq(gpsActivities.type, options.type));
    }

    return db
        .select()
        .from(gpsActivities)
        .where(and(...filters))
        .orderBy(desc(gpsActivities.startedAt))
        .limit(options.limit)
        .offset(options.offset);
};

/**
 * Whether the caller has to watch a rewarded ad before starting a run or ride.
 *
 * Server-driven so the gate can be switched off without shipping a build --
 * it is a monetisation lever, and the useful property of a lever is being able
 * to pull it back. `ACTIVITY_AD_GATE_ENABLED` is the switch; anything other
 * than "true" leaves the gate open, so deploying this changes nothing until it
 * is turned on deliberately.
 *
 * Paid members are never gated. Ad-free is part of what a membership is sold
 * on, and charging someone for that and then showing them an ad anyway is the
 * kind of thing that gets refunded.
 */
export type ActivityStartGate = {
    /** A gate is switched on for this deployment at all. */
    enabled: boolean;
    /** This caller must watch a rewarded ad before starting. */
    requiresAd: boolean;
    /** Coins this caller is charged per start. Zero when they are not charged. */
    coinCost: number;
    /** Their wallet, so the client can decide what to offer without a second call. */
    coinBalance: number;
    /** Whether that balance covers `coinCost`. */
    canAfford: boolean;
};

export const isActivityAdGateEnabled = () =>
    process.env.ACTIVITY_AD_GATE_ENABLED?.trim().toLowerCase() === "true";

export const isActivityCoinGateEnabled = () =>
    process.env.ACTIVITY_COIN_GATE_ENABLED?.trim().toLowerCase() !== "false";

/**
 * The toll, in coins.
 *
 * Configurable because it is a price, and a price that needs a deploy to change
 * is a price nobody tunes. Anything unparseable or non-positive falls back to
 * the default rather than accidentally making runs free.
 */
export const ACTIVITY_START_COIN_COST_DEFAULT = 10;

export const getActivityStartCoinCost = () => {
    const configured = Number(process.env.ACTIVITY_COIN_COST?.trim());

    return Number.isFinite(configured) && configured > 0
        ? Math.floor(configured)
        : ACTIVITY_START_COIN_COST_DEFAULT;
};

const OPEN_GATE: ActivityStartGate = {
    enabled: false,
    requiresAd: false,
    coinCost: 0,
    coinBalance: 0,
    canAfford: true,
};

const getWalletBalance = async (userId: string) => {
    const [wallet] = await db
        .select({ balance: userWallets.balance })
        .from(userWallets)
        .where(eq(userWallets.userId, userId))
        .limit(1);

    return wallet?.balance ?? 0;
};

/**
 * What a caller has to do before they may start a run or a ride.
 *
 * Two levers, and never both at once. The coin toll is the one to reach for --
 * it costs the user something they can also earn, and a run is not interrupted
 * by a video. The ad gate is the older, blunter lever, kept because turning the
 * coin one off should not mean turning monetisation off with it. If both env
 * switches are on, coins win: charging someone coins *and* making them watch an
 * ad for the same run is the kind of thing that gets an app uninstalled.
 *
 * Paid members are never gated either way. Ad-free and unlimited are part of
 * what a membership is sold on, and taking a toll after selling that is the kind
 * of thing that gets refunded.
 */
export const getActivityStartGate = async (
    userId: string
): Promise<ActivityStartGate> => {
    const coinGate = isActivityCoinGateEnabled();
    const adGate = isActivityAdGateEnabled();

    if (!coinGate && !adGate) {
        return OPEN_GATE;
    }

    // `users.role` rather than the RevenueCat projection, because it is the
    // same source the meal and text scan quotas already gate on -- one answer
    // to "is this account paying", not two that can disagree. A coin pass
    // bought in the shop moves this off "freemium", which is exactly how buying
    // one stops the toll.
    const [user] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

    const isFreemium = (user?.role ?? "freemium") === "freemium";

    if (!isFreemium) {
        return { ...OPEN_GATE, enabled: true };
    }

    if (coinGate) {
        const coinCost = getActivityStartCoinCost();
        const coinBalance = await getWalletBalance(userId);

        return {
            enabled: true,
            requiresAd: false,
            coinCost,
            coinBalance,
            canAfford: coinBalance >= coinCost,
        };
    }

    return { ...OPEN_GATE, enabled: true, requiresAd: true };
};

export class ActivityStartChargeError extends Error {
    constructor(message: string, public readonly status = 400) {
        super(message);
    }
}

export type ActivityStartCharge = {
    chargeId: string;
    coinsSpent: number;
    coinBalance: number;
};

/**
 * Takes the coin toll for one start of a run or a ride.
 *
 * One transaction that locks the wallet row, so two taps of START cannot both
 * debit, and `idempotencyKey` makes a retry after a dropped response return the
 * original charge instead of taking the toll twice. The ledger row and the
 * charge row are written together; either alone would be a bug that costs
 * somebody something.
 *
 * Deliberately charges before the run rather than after it. A toll collected on
 * finish would have to be refused sometimes -- an empty wallet at the end of an
 * hour outdoors -- and refusing to save a run somebody has already run is not a
 * monetisation strategy, it is a way to lose them.
 */
export const chargeActivityStart = async (
    userId: string,
    activityType: "run" | "ride",
    idempotencyKey: string
): Promise<ActivityStartCharge> => {
    const gate = await getActivityStartGate(userId);

    if (gate.coinCost <= 0) {
        throw new ActivityStartChargeError(
            "This account is not charged for starting an activity",
            409
        );
    }

    const price = gate.coinCost;

    return db.transaction(async (tx) => {
        const [user] = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            throw new ActivityStartChargeError("User not found", 404);
        }

        await tx.insert(userWallets).values({ userId }).onConflictDoNothing();

        const [wallet] = await tx
            .select()
            .from(userWallets)
            .where(eq(userWallets.userId, userId))
            .for("update");

        if (!wallet) {
            throw new ActivityStartChargeError("Wallet could not be created", 500);
        }

        // A replayed request returns the charge it already made. Reusing the key
        // for a different action is a client bug, not a retry.
        const [existing] = await tx
            .select({
                id: coinTransactions.id,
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

        if (existing) {
            if (existing.type !== "activity_start") {
                throw new ActivityStartChargeError(
                    "Idempotency key was already used for another action",
                    409
                );
            }

            const [charge] = await tx
                .select({ id: activityStartCharges.id })
                .from(activityStartCharges)
                .where(eq(activityStartCharges.transactionId, existing.id))
                .limit(1);

            return {
                chargeId: charge?.id ?? existing.id,
                coinsSpent: 0,
                coinBalance: wallet.balance,
            };
        }

        if (wallet.balance < price) {
            throw new ActivityStartChargeError(
                `You need ${price} coins to start a ${activityType}.`,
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
            throw new ActivityStartChargeError("Wallet could not be updated", 500);
        }

        const [transaction] = await tx
            .insert(coinTransactions)
            .values({
                userId,
                type: "activity_start",
                amount: -price,
                balanceAfter: updatedWallet.balance,
                referenceId: activityType,
                idempotencyKey,
            })
            .returning({ id: coinTransactions.id });

        if (!transaction) {
            throw new ActivityStartChargeError(
                "Coin transaction could not be recorded",
                500
            );
        }

        const [charge] = await tx
            .insert(activityStartCharges)
            .values({
                userId,
                activityType,
                coinsSpent: price,
                transactionId: transaction.id,
            })
            .returning({ id: activityStartCharges.id });

        if (!charge) {
            throw new ActivityStartChargeError(
                "Activity start charge could not be recorded",
                500
            );
        }

        return {
            chargeId: charge.id,
            coinsSpent: price,
            coinBalance: updatedWallet.balance,
        };
    });
};
