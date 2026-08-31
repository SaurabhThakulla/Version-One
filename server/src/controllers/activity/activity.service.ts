import type { Request, Response } from "express";
import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "../../db/index.js";
import {
    gpsActivities,
    gpsActivitySplits,
} from "../../db/activity.schema.js";
import { users } from "../../db/schema.js";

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
    /** The gate is switched on for this deployment at all. */
    enabled: boolean;
    /** This caller must watch a rewarded ad before starting. */
    requiresAd: boolean;
};

export const isActivityAdGateEnabled = () =>
    process.env.ACTIVITY_AD_GATE_ENABLED?.trim().toLowerCase() === "true";

export const getActivityStartGate = async (
    userId: string
): Promise<ActivityStartGate> => {
    if (!isActivityAdGateEnabled()) {
        return { enabled: false, requiresAd: false };
    }

    // `users.role` rather than the RevenueCat projection, because it is the
    // same source the meal and text scan quotas already gate on -- one answer
    // to "is this account paying", not two that can disagree.
    const [user] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

    return {
        enabled: true,
        requiresAd: (user?.role ?? "freemium") === "freemium",
    };
};
