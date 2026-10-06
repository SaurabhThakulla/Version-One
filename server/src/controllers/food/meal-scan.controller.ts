import express from "express";
import type { Request, Response } from "express";
import { z, ZodError } from "zod";

import {
    DailyScanLimitError,
    MealScanProviderError,
    getDailyScanUsage,
    getMealScanHistory,
    scanMeal,
} from "../../services/meal-scan.service.js";

export const mealScanRouter = express.Router();

// Accepts a base64-encoded image (optionally as a `data:` URL). `imageUrl` is an
// optional reference to where the client already stored the photo.
const mealScanSchema = z.object({
    image: z.string().trim().min(1, "Image is required"),
    mimeType: z.string().trim().max(100).optional(),
    imageUrl: z.string().trim().url().max(2048).optional(),
    userHint: z.string().trim().max(500).optional(),
    usageDate: z.string().date().optional(),
    timezoneOffsetMinutes: z.number().int().min(-840).max(840).optional(),
});

const mealScanUsageQuerySchema = z.object({
    date: z.string().date().optional(),
    timezoneOffsetMinutes: z.coerce.number().int().min(-840).max(840).optional(),
});

mealScanRouter.post("/meal-scan", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        const parsed = mealScanSchema.parse(req.body);
        const clientTimeoutMs = Number(req.headers["x-client-timeout-ms"]);
        const result = await scanMeal(userId, {
            ...parsed,
            clientTimeoutMs: Number.isFinite(clientTimeoutMs) ? clientTimeoutMs : undefined,
        });

        return res.status(201).json({
            success: true,
            message: "Meal scanned",
            data: {
                scanId: result.scan.id,
                status: result.scan.status,
                provider: result.provider,
                result: result.result,
                usage: result.usage,
            },
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid meal scan request" });
        }

        if (error instanceof DailyScanLimitError) {
            return res.status(429).json({
                success: false,
                message: error.canEarnWithAd
                    ? "Watch a short ad to unlock a meal scan."
                    : `Daily meal scan limit reached. You can scan up to ${error.limit} meals per day.`,
                limit: error.limit,
                resetAt: error.resetAt,
                // The client shows a "watch ad" action when this is true.
                canEarnWithAd: error.canEarnWithAd,
            });
        }

        if (error instanceof MealScanProviderError) {
            return res.status(502).json({
                success: false,
                message: "Could not analyse the meal image. Please try again.",
            });
        }

        console.error("Failed to scan meal:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to scan meal",
        });
    }
});

mealScanRouter.get("/meal-scan/usage", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        const parsed = mealScanUsageQuerySchema.parse(req.query);

        return res.status(200).json({
            success: true,
            message: "Fetched meal scan usage",
            data: await getDailyScanUsage(userId, parsed.date, parsed.timezoneOffsetMinutes),
        });
    } catch (error) {
        console.error("Failed to fetch meal scan usage:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch meal scan usage",
        });
    }
});

mealScanRouter.get("/meal-scan/history", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        return res.status(200).json({
            success: true,
            message: "Fetched meal scan history",
            data: await getMealScanHistory(userId),
        });
    } catch (error) {
        console.error("Failed to fetch meal scan history:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch meal scan history",
        });
    }
});
