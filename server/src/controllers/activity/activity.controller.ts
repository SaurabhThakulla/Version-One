import express from "express";
import type { Request, Response } from "express";
import { and, eq, sql } from "drizzle-orm";
import { ZodError } from "zod";

import { db } from "../../db/index.js";
import { gpsActivities, gpsActivitySplits } from "../../db/activity.schema.js";
import { parseUuidParam } from "../../utils/params.zod.js";
import {
    activityCreateSchema,
    activityListQuerySchema,
} from "../../utils/activity.zod.js";
import {
    getTimezoneOffsetMinutes,
    getTrustedTaskDateKey,
} from "../../utils/task-security.js";
import {
    deriveSpeedAndPace,
    ActivityStartChargeError,
    chargeActivityStart,
    getActivityStartGate,
    getOwnedActivity,
    getSplitsForActivities,
    getUserId,
    listActivityRows,
    resolveAchievements,
    serializeActivity,
    toDecimalString,
    toOptionalDecimalString,
} from "./activity.service.js";

export const activityRouter = express.Router();

type ActivityParams = {
    activityId: string;
};

type ActivityTypeSummary = {
    count: number;
    totalDistanceMeters: number;
    totalMovingSeconds: number;
    totalCalories: number;
    longestDistanceMeters: number;
    bestAverageSpeed: number;
    bestPaceSecondsPerKm: number | null;
    lastActivityAt: string | null;
};

const EMPTY_TYPE_SUMMARY: ActivityTypeSummary = {
    count: 0,
    totalDistanceMeters: 0,
    totalMovingSeconds: 0,
    totalCalories: 0,
    longestDistanceMeters: 0,
    bestAverageSpeed: 0,
    bestPaceSecondsPerKm: null,
    lastActivityAt: null,
};

activityRouter.get("/", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const query = activityListQuerySchema.parse(req.query);
        const activities = await listActivityRows(userId, query);
        const splitsByActivityId = await getSplitsForActivities(
            userId,
            activities.map((activity) => activity.id)
        );

        return res.status(200).json({
            success: true,
            message: "Fetched activities",
            activities: activities.map((activity) =>
                serializeActivity(activity, splitsByActivityId.get(activity.id) ?? [])
            ),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to fetch activities:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch activities" });
    }
});

/**
 * Lifetime totals and personal bests per activity type. The activity dashboard
 * reads this rather than downloading a whole history in order to add it up, and
 * the completion screen uses it to caption an achievement.
 */
activityRouter.get("/summary", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const rows = await db
            .select({
                type: gpsActivities.type,
                count: sql<number>`count(*)::int`,
                totalDistanceMeters: sql<number>`coalesce(sum(${gpsActivities.distanceMeters}), 0)::float8`,
                totalMovingSeconds: sql<number>`coalesce(sum(${gpsActivities.movingSeconds}), 0)::int`,
                totalCalories: sql<number>`coalesce(sum(${gpsActivities.calories}), 0)::float8`,
                longestDistanceMeters: sql<number>`coalesce(max(${gpsActivities.distanceMeters}), 0)::float8`,
                bestAverageSpeed: sql<number>`coalesce(max(${gpsActivities.averageSpeed}), 0)::float8`,
                lastActivityAt: sql<string | null>`max(${gpsActivities.startedAt})`,
            })
            .from(gpsActivities)
            .where(eq(gpsActivities.userId, userId))
            .groupBy(gpsActivities.type);

        const byType = new Map<string, ActivityTypeSummary>(
            rows.map((row) => [row.type, {
                count: row.count,
                totalDistanceMeters: row.totalDistanceMeters,
                totalMovingSeconds: row.totalMovingSeconds,
                totalCalories: row.totalCalories,
                longestDistanceMeters: row.longestDistanceMeters,
                bestAverageSpeed: row.bestAverageSpeed,
                // Best pace is the inverse of the best average speed over a
                // whole activity, not a per-kilometre record: the splits table
                // holds the finer grain when a client wants it.
                bestPaceSecondsPerKm: row.bestAverageSpeed > 0
                    ? Math.round(1000 / row.bestAverageSpeed)
                    : null,
                lastActivityAt: row.lastActivityAt
                    ? new Date(row.lastActivityAt).toISOString()
                    : null,
            }])
        );

        return res.status(200).json({
            success: true,
            message: "Fetched activity summary",
            summary: {
                run: byType.get("run") ?? EMPTY_TYPE_SUMMARY,
                ride: byType.get("ride") ?? EMPTY_TYPE_SUMMARY,
            },
        });
    } catch (error) {
        console.error("Failed to fetch activity summary:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch activity summary" });
    }
});

/**
 * Whether this caller has to watch a rewarded ad before starting an activity.
 *
 * Registered above "/:activityId" deliberately: Express matches in order, and
 * the param route would otherwise treat "start-gate" as an activity id.
 */
activityRouter.get("/start-gate", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        return res.status(200).json({
            success: true,
            message: "Fetched activity start gate",
            data: await getActivityStartGate(userId),
        });
    } catch (error) {
        console.error("Failed to fetch activity start gate:", error);
        // A gate that cannot be read must not block starting a run: the worst
        // case of failing open is a missed ad impression or an uncollected
        // toll, and the worst case of failing closed is an app that will not
        // record.
        return res.status(200).json({
            success: true,
            message: "Activity start gate unavailable",
            data: {
                enabled: false,
                requiresAd: false,
                coinCost: 0,
                coinBalance: 0,
                canAfford: true,
            },
        });
    }
});

/**
 * Takes the coin toll for one start of a run or a ride.
 *
 * Registered above "/:activityId" for the same reason as the gate: Express
 * matches in order, and the param route would otherwise read "start-charge" as
 * an activity id.
 *
 * Unlike the gate this one fails closed. A charge that cannot be recorded has
 * to be refused -- the alternative is letting a start through that nobody was
 * billed for, which is the same as having no toll at all.
 */
activityRouter.post("/start-charge", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const { activityType, idempotencyKey } = req.body ?? {};

        if (activityType !== "run" && activityType !== "ride") {
            return res.status(400).json({
                success: false,
                message: "activityType must be run or ride",
            });
        }

        if (typeof idempotencyKey !== "string" || idempotencyKey.length < 8) {
            return res.status(400).json({
                success: false,
                message: "idempotencyKey is required",
            });
        }

        const charge = await chargeActivityStart(
            userId,
            activityType,
            idempotencyKey
        );

        return res.status(200).json({
            success: true,
            message: "Activity start charged",
            data: {
                charge,
                gate: await getActivityStartGate(userId),
            },
        });
    } catch (error) {
        if (error instanceof ActivityStartChargeError) {
            return res
                .status(error.status)
                .json({ success: false, message: error.message });
        }

        console.error("Failed to charge activity start:", error);
        return res.status(500).json({
            success: false,
            message: "Could not start this activity. Please try again.",
        });
    }
});

activityRouter.get("/:activityId", async (req: Request<ActivityParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const activityId = parseUuidParam(req.params.activityId);
        if (!activityId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const activity = await getOwnedActivity(userId, activityId);
        if (!activity) {
            return res.status(404).json({ success: false, message: "Activity not found" });
        }

        const splits = await db
            .select()
            .from(gpsActivitySplits)
            .where(and(
                eq(gpsActivitySplits.activityId, activityId),
                eq(gpsActivitySplits.userId, userId)
            ))
            .orderBy(gpsActivitySplits.splitIndex);

        return res.status(200).json({
            success: true,
            message: "Fetched activity",
            activity: serializeActivity(activity, splits),
        });
    } catch (error) {
        console.error("Failed to fetch activity:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch activity" });
    }
});

activityRouter.post("/", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const payload = activityCreateSchema.parse(req.body);
        const startedAt = new Date(payload.startedAt);
        const endedAt = new Date(payload.endedAt);

        // A device clock running ahead would otherwise file the activity on a
        // day that has not happened yet, which history grouping and anything
        // built on it would then have to unpick.
        if (startedAt.getTime() > Date.now() + 10 * 60 * 1000) {
            return res.status(400).json({
                success: false,
                message: "Activity start time is in the future",
            });
        }

        const timezoneOffset = getTimezoneOffsetMinutes(req.headers["x-timezone-offset"]);
        const activityDate = getTrustedTaskDateKey(startedAt, timezoneOffset);
        // Recomputed here rather than trusted from the payload: these are the
        // numbers every screen and share card reads, and they have to agree with
        // the distance and moving time stored alongside them.
        const { averageSpeed } = deriveSpeedAndPace(
            payload.distanceMeters,
            payload.movingSeconds
        );

        // Activity and splits are written together. Apart, a splits failure
        // after a successful activity insert would be unrecoverable: the retry
        // hits the unique index, takes the "already saved" path, and never
        // inserts the splits it was carrying.
        const created = await db.transaction(async (tx) => {
            const inserted = await tx
                .insert(gpsActivities)
                .values({
                    userId,
                    type: payload.type,
                    title: payload.title ?? "",
                    clientMutationId: payload.clientMutationId,
                    startedAt,
                    endedAt,
                    elapsedSeconds: payload.elapsedSeconds,
                    movingSeconds: payload.movingSeconds,
                    distanceMeters: toDecimalString(payload.distanceMeters),
                    calories: toDecimalString(payload.calories ?? 0),
                    averageSpeed: toDecimalString(averageSpeed, 3),
                    maxSpeed: toDecimalString(payload.maxSpeed ?? 0, 3),
                    elevationGainMeters: toOptionalDecimalString(payload.elevationGainMeters, 1),
                    elevationLossMeters: toOptionalDecimalString(payload.elevationLossMeters, 1),
                    startLatitude: toOptionalDecimalString(payload.startCoordinate?.latitude, 6),
                    startLongitude: toOptionalDecimalString(payload.startCoordinate?.longitude, 6),
                    endLatitude: toOptionalDecimalString(payload.endCoordinate?.latitude, 6),
                    endLongitude: toOptionalDecimalString(payload.endCoordinate?.longitude, 6),
                    routePolyline: payload.routePolyline ?? "",
                    routePointCount: payload.routePointCount ?? 0,
                    sampleCount: payload.sampleCount ?? 0,
                    boundsMinLatitude: toOptionalDecimalString(payload.bounds?.minLatitude, 6),
                    boundsMinLongitude: toOptionalDecimalString(payload.bounds?.minLongitude, 6),
                    boundsMaxLatitude: toOptionalDecimalString(payload.bounds?.maxLatitude, 6),
                    boundsMaxLongitude: toOptionalDecimalString(payload.bounds?.maxLongitude, 6),
                    metadata: payload.metadata ?? null,
                    activityDate,
                })
                // The unique (user, clientMutationId) index turns a retried
                // upload into a no-op instead of a duplicate run in the history.
                .onConflictDoNothing({
                    target: [gpsActivities.userId, gpsActivities.clientMutationId],
                })
                .returning();

            const activity = inserted[0];
            if (!activity) {
                return null;
            }

            if (payload.splits.length > 0) {
                await tx.insert(gpsActivitySplits).values(
                    payload.splits.map((split) => ({
                        activityId: activity.id,
                        userId,
                        splitIndex: split.splitIndex,
                        distanceMeters: toDecimalString(split.distanceMeters),
                        movingSeconds: split.movingSeconds,
                        elevationGainMeters: toOptionalDecimalString(
                            split.elevationGainMeters,
                            1
                        ),
                    }))
                );
            }

            return activity;
        });

        // No row came back, so this upload has been seen before. Answer with the
        // activity that was stored the first time: the client needs its real id
        // to finish the flow, and a bare "already processed" would strand it.
        if (!created) {
            const [existing] = await db
                .select()
                .from(gpsActivities)
                .where(and(
                    eq(gpsActivities.userId, userId),
                    eq(gpsActivities.clientMutationId, payload.clientMutationId)
                ))
                .limit(1);

            if (!existing) {
                return res.status(500).json({ success: false, message: "Failed to save activity" });
            }

            const existingSplits = await db
                .select()
                .from(gpsActivitySplits)
                .where(eq(gpsActivitySplits.activityId, existing.id));

            return res.status(200).json({
                success: true,
                message: "Activity was already saved",
                activity: serializeActivity(existing, existingSplits),
                achievements: [],
                replayed: true,
            });
        }

        const splits = await db
            .select()
            .from(gpsActivitySplits)
            .where(eq(gpsActivitySplits.activityId, created.id));
        const achievements = await resolveAchievements(userId, created);

        return res.status(201).json({
            success: true,
            message: "Activity saved",
            activity: serializeActivity(created, splits),
            achievements,
            replayed: false,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to save activity:", error);
        return res.status(500).json({ success: false, message: "Failed to save activity" });
    }
});

activityRouter.delete("/:activityId", async (req: Request<ActivityParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const activityId = parseUuidParam(req.params.activityId);
        if (!activityId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const activity = await getOwnedActivity(userId, activityId);
        if (!activity) {
            return res.status(404).json({ success: false, message: "Activity not found" });
        }

        // Splits cascade with the activity row.
        await db
            .delete(gpsActivities)
            .where(and(eq(gpsActivities.id, activityId), eq(gpsActivities.userId, userId)));

        return res.status(200).json({ success: true, message: "Activity deleted" });
    } catch (error) {
        console.error("Failed to delete activity:", error);
        return res.status(500).json({ success: false, message: "Failed to delete activity" });
    }
});
