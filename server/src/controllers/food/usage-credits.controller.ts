import express from "express";
import type { Request, Response } from "express";
import { z, ZodError } from "zod";
import { eq } from "drizzle-orm";

import { db } from "../../db/index.js";
import { users } from "../../db/schema.js";
import { getMealScanBaseLimit } from "../../services/meal-scan.service.js";
import { getTextScanBaseLimit } from "../../services/text-food-scan.service.js";
import {
    getBarcodeDailyLimit,
    getUsageCredits,
    purchaseUsageUnlock,
    UsageCreditsError,
    USAGE_FEATURES,
    type UsageFeature,
} from "../../services/usage-credits.service.js";

export const usageCreditsRouter = express.Router();

const unlockSchema = z.object({
    feature: z.enum(["meal_scan", "text_scan", "barcode_scan"]),
    // Supplied by the client so a retried request cannot debit twice.
    idempotencyKey: z.string().trim().min(8).max(128),
});

/**
 * Each feature's base allowance lives with the feature, not here -- this only
 * gathers them so one request can answer "where do I stand on all three".
 */
const getBaseLimits = async (userId: string): Promise<Record<UsageFeature, number>> => {
    const [user] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

    const role = user?.role ?? "freemium";

    return {
        meal_scan: getMealScanBaseLimit(role),
        text_scan: getTextScanBaseLimit(role),
        barcode_scan: getBarcodeDailyLimit(role),
    };
};

usageCreditsRouter.get("/usage-credits", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        return res.status(200).json({
            success: true,
            message: "Fetched usage credits",
            data: await getUsageCredits(userId, await getBaseLimits(userId)),
        });
    } catch (error) {
        console.error("Failed to fetch usage credits:", error);
        return res.status(500).json({
            success: false,
            message: "Could not load your daily usage",
        });
    }
});

usageCreditsRouter.post("/usage-credits/unlock", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        const parsed = unlockSchema.parse(req.body);
        const unlock = await purchaseUsageUnlock(
            userId,
            parsed.feature,
            parsed.idempotencyKey
        );

        // The refreshed standing goes back with the purchase so the screen can
        // re-enable its action without a second round trip.
        const credits = await getUsageCredits(userId, await getBaseLimits(userId));

        return res.status(200).json({
            success: true,
            message: `Unlocked one more ${parsed.feature.replace("_", " ")}`,
            data: { unlock, credits },
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: `Feature must be one of ${USAGE_FEATURES.join(", ")}`,
            });
        }

        if (error instanceof UsageCreditsError) {
            return res.status(error.status).json({
                success: false,
                message: error.message,
            });
        }

        console.error("Failed to unlock extra usage:", error);
        return res.status(500).json({
            success: false,
            message: "Could not unlock another use",
        });
    }
});
