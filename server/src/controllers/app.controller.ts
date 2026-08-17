import type { Request, Response } from "express";

import { db } from "../db/index.js";
import { getNutritionSummaryPayload } from "./food/diary.controller.js";
import { getOwnProfilePayload } from "./profile.controller.js";
import { getTodayKey, resolveDateKey } from "../utils/date.js";

// Startup sync deliberately awards no Aura. The daily_login challenge is the
// user's to collect from the challenges screen, and sweepUncollectedAura()
// settles it for them once the day closes. Awarding here settled the period
// silently, so the challenge was already "claimed" before it was ever offered.
export const getStartupSync = async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const requestedDate = resolveDateKey(req.query.date);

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
