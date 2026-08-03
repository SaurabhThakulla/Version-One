import type { Request, Response } from "express";

import { db } from "../db/index.js";
import { getNutritionSummaryPayload } from "./food/diary.controller.js";
import { getOwnProfilePayload } from "./profile.controller.js";
import { getTodayKey, resolveDateKey } from "../utils/date.js";
import { awardDailyXpReward } from "../services/daily-xp-reward.service.js";
import { getRequestDateKey } from "../utils/task-security.js";

export const getStartupSync = async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const requestedDate = resolveDateKey(req.query.date);
        const today = getRequestDateKey(req.headers["x-timezone-offset"]);

        const xpReward = await awardDailyXpReward(db, userId, "daily_login", today);

        const [profile, nutritionSummary] = await Promise.all([
            getOwnProfilePayload(userId, requestedDate),
            getNutritionSummaryPayload(userId, requestedDate),
        ]);

        if (!profile) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({
            success: true,
            message: "Startup sync complete",
            xpReward,
            profile,
            nutritionSummary,
        });
    } catch (error) {
        console.error("Failed to run startup sync:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to run startup sync",
        });
    }
};
