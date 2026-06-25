import type { Request, Response } from "express";
import { and, eq, isNull, ne, or, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { tasks, users } from "../db/schema.js";
import {
    getTodayHydration,
    toHydrationPayload,
} from "./hydration/hydration.controller.js";
import { getNutritionSummaryPayload } from "./food/diary.controller.js";
import { getOwnProfilePayload } from "./profile.controller.js";

const getTodayKey = () => new Date().toISOString().slice(0, 10);

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// The client sends its local calendar date so the daily reset lands on the
// user's own midnight rather than UTC. Fall back to UTC when it's missing or
// malformed (older clients, tampering, non-string query values).
const resolveTodayKey = (rawDate: unknown): string => {
    if (typeof rawDate === "string" && ISO_DATE_PATTERN.test(rawDate)) {
        const parsed = new Date(`${rawDate}T00:00:00Z`);
        if (
            !Number.isNaN(parsed.getTime()) &&
            parsed.toISOString().slice(0, 10) === rawDate
        ) {
            return rawDate;
        }
    }

    return getTodayKey();
};

const resetDailyTasksIfNeeded = async (userId: string, today: string) => db.transaction(
    async (tx) => {
        const [resetUser] = await tx
            .update(users)
            .set({ lastTaskResetDate: today })
            .where(and(
                eq(users.id, userId),
                or(
                    isNull(users.lastTaskResetDate),
                    ne(users.lastTaskResetDate, today)
                )
            ))
            .returning({ id: users.id });

        if (!resetUser) {
            return false;
        }

        await tx
            .update(tasks)
            .set({ status: false })
            .where(eq(tasks.userId, userId));

        return true;
    }
);

const getTaskSummary = async (userId: string) => {
    const [summary] = await db
        .select({
            total: sql<number>`count(*)`,
            completed: sql<number>`COALESCE(SUM(CASE WHEN ${tasks.status} THEN 1 ELSE 0 END), 0)`,
        })
        .from(tasks)
        .where(eq(tasks.userId, userId));

    return {
        total: Number(summary?.total ?? 0),
        completed: Number(summary?.completed ?? 0),
    };
};

export const getStartupSync = async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const today = resolveTodayKey(req.query.date);

        const dailyTasksReset = await resetDailyTasksIfNeeded(userId, today);

        const [profile, hydration, nutritionSummary, taskSummary] = await Promise.all([
            getOwnProfilePayload(userId),
            getTodayHydration(userId),
            getNutritionSummaryPayload(userId, today),
            getTaskSummary(userId),
        ]);

        if (!profile) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({
            success: true,
            message: dailyTasksReset ? "Tasks reset for the day" : "Startup sync complete",
            dailyTasksReset,
            profile,
            hydration: toHydrationPayload(hydration),
            nutritionSummary,
            taskSummary,
        });
    } catch (error) {
        console.error("Failed to run startup sync:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to run startup sync",
        });
    }
};
