import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, gte } from "drizzle-orm";
import { ZodError } from "zod";

import { db } from "../../db/index.js";
import { muscleGroups, workoutMuscleImpacts, workoutSessions } from "../../db/workout.schema.js";
import { workoutRangeQuerySchema } from "../../utils/workout.zod.js";
import {
    getCalendarMonthStartKey,
    getCalendarWeekStartKey,
    getDailySummaryRows,
    getRangeStartDate,
    getSessionDetails,
    getUserId,
    round2,
    summarizeDailyRows,
    toDateKey,
    toNumber,
} from "./workout.service.js";

export const workoutSummariesRouter = express.Router();

workoutSummariesRouter.get("/muscle-summary", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const query = workoutRangeQuerySchema.parse(req.query);
        const rangeStart = getRangeStartDate(query.range);
        const allMuscles = await db.select().from(muscleGroups);
        const musclesBySlug = new Map(allMuscles.map((muscle) => [muscle.slug, muscle]));
        const impactRows = await db
            .select({
                muscleGroupId: workoutMuscleImpacts.muscleGroupId,
                sets: workoutMuscleImpacts.sets,
                reps: workoutMuscleImpacts.reps,
                volume: workoutMuscleImpacts.volume,
                name: muscleGroups.name,
                slug: muscleGroups.slug,
                parentSlug: muscleGroups.parentSlug,
                level: muscleGroups.level,
            })
            .from(workoutMuscleImpacts)
            .innerJoin(muscleGroups, eq(workoutMuscleImpacts.muscleGroupId, muscleGroups.id))
            .where(and(
                eq(workoutMuscleImpacts.userId, userId),
                gte(workoutMuscleImpacts.createdAt, rangeStart)
            ));
        const grouped = new Map<string, {
            muscleGroupId: string;
            name: string;
            slug: string;
            parentSlug: string | null;
            level: string;
            sets: number;
            reps: number;
            volume: number;
        }>();

        impactRows.forEach((impact) => {
            const parent = impact.parentSlug ? musclesBySlug.get(impact.parentSlug) : null;
            const key = parent?.id ?? impact.muscleGroupId;
            const current = grouped.get(key) ?? {
                muscleGroupId: key,
                name: parent?.name ?? impact.name,
                slug: parent?.slug ?? impact.slug,
                parentSlug: parent?.parentSlug ?? null,
                level: parent?.level ?? impact.level,
                sets: 0,
                reps: 0,
                volume: 0,
            };

            current.sets += toNumber(impact.sets);
            current.reps += toNumber(impact.reps);
            current.volume += toNumber(impact.volume);
            grouped.set(key, current);
        });

        const totalVolume = Array.from(grouped.values()).reduce((sum, muscle) => sum + muscle.volume, 0);
        const muscles = Array.from(grouped.values())
            .map((muscle) => ({
                ...muscle,
                sets: round2(muscle.sets),
                reps: round2(muscle.reps),
                volume: round2(muscle.volume),
                percentage: totalVolume > 0 ? Math.round((muscle.volume / totalVolume) * 100) : 0,
            }))
            .sort((left, right) => right.volume - left.volume);

        return res.status(200).json({
            success: true,
            range: query.range,
            totalVolume: round2(totalVolume),
            muscles,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid range" });
        }

        console.error("Failed to fetch muscle summary:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch muscle summary" });
    }
});

workoutSummariesRouter.get("/daily-summary", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const query = workoutRangeQuerySchema.parse(req.query);
        const rangeStart = toDateKey(getRangeStartDate(query.range));
        const summaries = await getDailySummaryRows(userId, rangeStart);

        return res.status(200).json({
            success: true,
            range: query.range,
            summaries: summaries.map((summary) => ({
                id: summary.id,
                date: summary.summaryDate,
                totalSessions: summary.totalSessions,
                totalDurationMinutes: summary.totalDurationMinutes,
                totalCaloriesBurned: toNumber(summary.totalCaloriesBurned),
                totalSets: summary.totalSets,
                totalReps: summary.totalReps,
                totalVolume: toNumber(summary.totalVolume),
                createdAt: summary.createdAt,
                updatedAt: summary.updatedAt,
            })),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid range" });
        }

        console.error("Failed to fetch daily summary:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch daily summary" });
    }
});

workoutSummariesRouter.get("/profile-summary", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const todayKey = toDateKey(new Date());
        const [todayRows, weekRows, monthRows, lifetimeRows, lastSessions] = await Promise.all([
            getDailySummaryRows(userId, todayKey),
            getDailySummaryRows(userId, getCalendarWeekStartKey()),
            getDailySummaryRows(userId, getCalendarMonthStartKey()),
            getDailySummaryRows(userId),
            db
                .select()
                .from(workoutSessions)
                .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.status, "completed")))
                .orderBy(desc(workoutSessions.finishedAt), desc(workoutSessions.startedAt))
                .limit(1),
        ]);
        const lifetimeTotal = summarizeDailyRows(lifetimeRows);
        const lastWorkout = lastSessions[0]
            ? (await getSessionDetails(userId, [lastSessions[0]]))[0] ?? null
            : null;

        return res.status(200).json({
            success: true,
            message: "Fetched workout profile summary",
            todayTotal: summarizeDailyRows(todayRows),
            thisWeekTotal: summarizeDailyRows(weekRows),
            thisMonthTotal: summarizeDailyRows(monthRows),
            lifetimeTotal,
            lastWorkout,
            totalSessions: lifetimeTotal.sessions,
            totalVolume: round2(lifetimeTotal.volume),
            totalSets: lifetimeTotal.sets,
            totalReps: lifetimeTotal.reps,
            totalDuration: lifetimeTotal.durationMinutes,
        });
    } catch (error) {
        console.error("Failed to fetch workout profile summary:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout profile summary" });
    }
});
