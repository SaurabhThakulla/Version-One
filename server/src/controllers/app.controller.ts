import type { Request, Response } from "express";
import { and, eq, isNull, ne, or } from "drizzle-orm";

import { db } from "../db/index.js";
import { tasks, users } from "../db/schema.js";
import {
    getTodayHydration,
    toHydrationPayload,
} from "./hydration/hydration.controller.js";
import { getNutritionSummaryPayload } from "./food/diary.controller.js";
import { getOwnProfilePayload } from "./profile.controller.js";
import { getTaskSummary } from "../services/task-summary.service.js";
import { resolveDateKey } from "../utils/date.js";
import { awardDailyXpReward } from "../services/daily-xp-reward.service.js";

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

export const getStartupSync = async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const today = resolveDateKey(req.query.date);

        const dailyTasksReset = await resetDailyTasksIfNeeded(userId, today);
        const xpReward = await awardDailyXpReward(db, userId, "daily_login", today);

        const [profile, hydration, nutritionSummary, taskSummary] = await Promise.all([
            getOwnProfilePayload(userId, today),
            getTodayHydration(userId, today),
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
            xpReward,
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
