import type { Request, Response } from "express";

import { db } from "../db/index.js";
import {
    getTodayHydration,
    toHydrationPayload,
} from "./hydration/hydration.controller.js";
import { getNutritionSummaryPayload } from "./food/diary.controller.js";
import { getOwnProfilePayload } from "./profile.controller.js";
import { getTaskSummary } from "../services/task-summary.service.js";
import { getTodayKey, resolveDateKey } from "../utils/date.js";
import { awardDailyXpReward } from "../services/daily-xp-reward.service.js";
import { resetDailyTasksIfNeeded } from "../services/daily-task-reset.service.js";
import { getRequestDateKey } from "../utils/task-security.js";

export const getStartupSync = async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const requestedDate = resolveDateKey(req.query.date);
        const today = getRequestDateKey(req.headers["x-timezone-offset"]);

        const dailyTasksReset = await resetDailyTasksIfNeeded(userId, today);
        const xpReward = await awardDailyXpReward(db, userId, "daily_login", today);

        const [profile, hydration, nutritionSummary, taskSummary] = await Promise.all([
            getOwnProfilePayload(userId, requestedDate),
            getTodayHydration(userId, requestedDate),
            getNutritionSummaryPayload(userId, requestedDate),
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
