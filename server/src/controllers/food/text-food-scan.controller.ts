import express from "express";
import type { Request, Response } from "express";
import { z, ZodError } from "zod";

import {
    getTextScanUsage,
    scanFoodDescription,
    TextFoodScanLimitError,
    TextFoodScanProviderError,
} from "../../services/text-food-scan.service.js";

export const textFoodScanRouter = express.Router();

const textFoodScanSchema = z.object({
    description: z.string().trim().min(1, "Description is required").max(300),
});

textFoodScanRouter.post("/text-scan", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        const parsed = textFoodScanSchema.parse(req.body);
        const scan = await scanFoodDescription(userId, parsed.description);

        return res.status(200).json({
            success: true,
            message: "Food description analysed",
            data: {
                provider: scan.provider,
                result: scan.result,
                usage: scan.usage,
            },
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Please describe what you ate" });
        }

        if (error instanceof TextFoodScanLimitError) {
            return res.status(429).json({
                success: false,
                message: `Daily limit reached. You can analyse up to ${error.limit} descriptions per day.`,
                limit: error.limit,
                resetAt: error.resetAt,
            });
        }

        if (error instanceof TextFoodScanProviderError) {
            return res.status(502).json({
                success: false,
                message: "Could not analyse that description. Please try again.",
            });
        }

        console.error("Failed to analyse food description:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to analyse food description",
        });
    }
});

textFoodScanRouter.get("/text-scan/usage", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        return res.status(200).json({
            success: true,
            message: "Fetched text scan usage",
            data: await getTextScanUsage(userId),
        });
    } catch (error) {
        console.error("Failed to fetch text scan usage:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch text scan usage" });
    }
});
